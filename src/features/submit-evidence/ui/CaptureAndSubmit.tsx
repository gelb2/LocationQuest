'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { LocationAnswer } from '@/entities/account/contract'
import { LocationQuestion } from '@/entities/account/location-question'
import { approvalRadius, metersBetween, type Spot } from '@/entities/quest/distance'
import { followPosition, positionNow } from '@/entities/quest/position'
import type { CaptureView, SubmissionReceipt } from '@/entities/evidence/contract'
import { formatQuestTime } from '@/shared/ui/quest-time'
import { tooMany } from '@/shared/ui/too-many'
import { within } from '@/shared/ui/within'

const widestError = 30

function approach(coords: GeolocationCoordinates, spot: Spot) {
  if (coords.accuracy > widestError) return `위치 오차가 약 ${Math.round(coords.accuracy)}m입니다. 하늘이 보이는 곳에서 잠시 기다리세요.`
  const distance = metersBetween(coords, spot)
  return distance <= approvalRadius ? '촬영 지점 안입니다.' : `촬영 지점까지 약 ${Math.round(distance).toLocaleString('ko-KR')}m`
}

function cameraProblem(error: unknown) {
  if (!navigator.onLine || error instanceof TypeError && navigator.mediaDevices || error instanceof DOMException && error.name === 'TimeoutError') return '인터넷 연결을 확인하고 다시 누르세요.'
  if (error instanceof DOMException && error.name === 'NotAllowedError') return '카메라 권한이 꺼져 있습니다. 브라우저 설정에서 카메라를 켜세요.'
  if (!navigator.mediaDevices) return '이 브라우저에서는 카메라를 열 수 없습니다. Safari나 Chrome에서 여세요.'
  return '카메라를 열 수 없습니다. 카메라를 쓰는 다른 앱을 닫고 다시 누르세요.'
}

const unlocated = '위치 없이 찍습니다. 사진을 제출하면 운영자가 확인합니다.'

/** `answer` is what the participant said about sending the position. A first camera waits for that answer. */
export function CaptureAndSubmit({ issueId, spot, action, answer: saved }: { issueId: string; spot: Spot; action: string; answer: LocationAnswer }) {
  const router = useRouter()
  const answer = useRef(saved)
  const source = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const active = useRef(true)
  const session = useRef<CaptureView | null>(null)
  const startKey = useRef<string | null>(null)
  const submitKey = useRef<string | null>(null)
  const sentFile = useRef(false)
  const stopFollowing = useRef<(() => void) | null>(null)
  const location = useRef<Promise<GeolocationCoordinates | null> | null>(null)
  const [place, setPlace] = useState('')
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [camera, setCamera] = useState(false)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [receipt, setReceipt] = useState<SubmissionReceipt | null>(null)
  const endpoint = '/api/quests/' + issueId

  useEffect(() => {
    active.current = true
    if (window.location.hash === '#camera') {
      window.history.replaceState(null, '', window.location.pathname)
      if (answer.current !== 'ask') void openCamera()
    }
    return () => {
      active.current = false
      stopLocating()
      stream.current?.getTracks().forEach(track => track.stop())
    }
  }, [])

  useEffect(() => {
    if (!photo) return
    const url = URL.createObjectURL(photo)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])

  function locate() {
    stopLocating()
    if (answer.current === 'no') return setPlace(unlocated)
    stopFollowing.current = followPosition(reading => setPlace(reading === 'denied' ? '위치 권한이 꺼져 있습니다. 이대로 제출하면 운영자가 확인합니다.'
      : reading === 'lost' ? '위치를 찾지 못했습니다. 하늘이 보이는 곳에서 기다리세요.' : approach(reading.coords, spot)))
  }

  function stopLocating() {
    stopFollowing.current?.()
    stopFollowing.current = null
  }

  async function keepLocation() {
    if (answer.current === 'no') return
    setPlace('위치를 확인하는 중입니다.')
    const coords = await (location.current = positionNow())
    stopLocating()
    if (!coords) return setPlace('위치를 확인하지 못했습니다. 사진을 제출하면 운영자가 확인합니다.')
    const distance = metersBetween(coords, spot)
    setPlace(distance <= approvalRadius ? '촬영 지점 안에서 찍었습니다.'
      : `촬영 지점까지 약 ${Math.round(distance).toLocaleString('ko-KR')}m입니다. ${approvalRadius}m 안에서 찍으면 바로 확인됩니다.`)
  }

  function closeCamera() {
    stream.current?.getTracks().forEach(track => track.stop())
    stream.current = null
    setCamera(false)
  }

  async function openCamera() {
    setPending(true)
    setMessage('')
    setPlace('')
    locate()
    // The permission prompt and the server request run together so the camera opens sooner.
    const opening = Promise.resolve().then(() => navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment' } }))
    opening.catch(() => undefined)
    let kept = false
    try {
      startKey.current ??= crypto.randomUUID()
      const response = await fetch(endpoint + '/capture-sessions', {
        method: 'POST', headers: { 'Idempotency-Key': startKey.current }, signal: within(15),
      })
      if (!response.ok) {
        const body = await response.json()
        setMessage(body.code === 'DEADLINE_PASSED' ? '제출 시간이 지났습니다.' : response.status === 429 ? tooMany : '카메라를 준비하지 못했습니다. 다시 누르세요.')
        return
      }
      const current = await response.json() as CaptureView
      if (!current.uploadPath) {
        session.current = null
        startKey.current = null
        setMessage('촬영 시간이 지났습니다. 카메라를 다시 여세요.')
        return
      }
      session.current = current
      const media = await opening
      if (!active.current) return
      kept = true
      stream.current = media
      if (!source.current) throw new Error('Video unavailable')
      source.current.srcObject = media
      await source.current.play()
      setCamera(true)
    } catch (error) {
      closeCamera()
      setMessage(cameraProblem(error))
    } finally {
      if (!kept) void opening.then(media => media.getTracks().forEach(track => track.stop()), () => undefined)
      setPending(false)
    }
  }

  async function takePhoto() {
    if (!source.current || !source.current.videoWidth) return
    const canvas = document.createElement('canvas')
    const ratio = Math.min(1, 1920 / Math.max(source.current.videoWidth, source.current.videoHeight))
    canvas.width = Math.round(source.current.videoWidth * ratio)
    canvas.height = Math.round(source.current.videoHeight * ratio)
    canvas.getContext('2d')?.drawImage(source.current, 0, 0, canvas.width, canvas.height)
    const captured = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.88))
    if (!captured || !active.current) return
    void keepLocation()
    setPhoto(captured)
    setCamera(false)
  }

  /** The stream stays open behind the preview, so the next shot is ready at once. */
  function retake() {
    setPhoto(null)
    setPreview(null)
    setMessage('')
    if (message || !stream.current?.active) return closeCamera()
    locate()
    setCamera(true)
    void source.current?.play()
  }

  async function uploadPhoto(file: Blob) {
    const path = session.current?.uploadPath
    if (!path) throw new Error('Capture expired')
    const response = await fetch(path, { method: 'PUT', body: file, signal: within(60) })
    if (!response.ok) throw new Error((await response.json()).code)
  }

  async function replaceSession(sessionId: string) {
    const discarded = await fetch(endpoint + '/capture-sessions/' + sessionId, { method: 'DELETE' })
    if (!discarded.ok) throw new Error((await discarded.json()).code)
    startKey.current = crypto.randomUUID()
    const response = await fetch(endpoint + '/capture-sessions', {
      method: 'POST', headers: { 'Idempotency-Key': startKey.current },
    })
    const body = await response.json()
    if (!response.ok) throw new Error(body.code)
    session.current = body as CaptureView
  }

  async function submit() {
    if (!photo || !session.current) return
    setPending(true)
    setMessage('')
    try {
      if (!sentFile.current) {
        try {
          await uploadPhoto(photo)
        } catch (error) {
          if (!(error instanceof Error) || error.message !== 'OBJECT_ALREADY_UPLOADED') throw error
          await replaceSession(session.current.sessionId)
          await uploadPhoto(photo)
        }
        sentFile.current = true
      }
      const { sessionId } = session.current
      const coords = await location.current
      submitKey.current ??= crypto.randomUUID()
      const response = await fetch(endpoint + '/submissions', {
        method: 'POST',
        signal: within(15),
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': submitKey.current },
        body: JSON.stringify({ sessionId, location: coords ? { latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy } : undefined }),
      })
      if (!response.ok) {
        const body = await response.json()
        throw new Error(body.code)
      }
      setReceipt(await response.json() as SubmissionReceipt)
      closeCamera()
      setPhoto(null)
      router.refresh()
    } catch (error) {
      const code = error instanceof Error ? error.message : ''
      if (code === 'DEADLINE_PASSED') setMessage('제출 시간이 지났습니다.')
      else if (code === 'TOO_MANY_REQUESTS') setMessage(tooMany)
      else if (code === 'CAPTURE_EXPIRED' || code === 'Capture expired') {
        session.current = null
        startKey.current = null
        submitKey.current = null
        sentFile.current = false
        setPhoto(null)
        setPreview(null)
        closeCamera()
        setMessage('촬영 시간이 지났습니다. 다시 찍으세요.')
      } else setMessage('제출 상태를 확인하지 못했습니다. 다시 시도하세요.')
    } finally {
      setPending(false)
    }
  }

  if (receipt) return <p role="status">
    기한 내 사진 접수 · <time dateTime={receipt.acceptedAt}>{formatQuestTime(receipt.acceptedAt)}</time>
  </p>
  return <section className={camera || photo ? 'capture shooting' : 'capture'} aria-label="사진 인증">
    {(camera || photo) && <p className="order">{action}</p>}
    <video ref={source} hidden={!camera} muted playsInline />
    {photo && preview && <img src={preview} alt="찍은 사진" />}
    {!photo && !camera && (answer.current === 'ask' ? <LocationQuestion agree="동의하고 카메라 열기" decline="동의하지 않고 카메라 열기" onAnswer={agreed => {
      answer.current = agreed ? 'yes' : 'no'
      void openCamera()
    }} /> : <button type="button" disabled={pending} onClick={openCamera}>{pending ? '카메라 여는 중' : '카메라 열기'}</button>)}
    {(camera || photo) && <p className="whereabouts">{place || '위치를 확인하는 중입니다.'}</p>}
    {message && <p role="status">{message}</p>}
    {camera && <div className="actions">
      <button type="button" onClick={takePhoto}>사진 찍기</button>
      <button type="button" className="secondary" onClick={() => {
        stopLocating()
        closeCamera()
      }}>카메라 닫기</button>
    </div>}
    {photo && <div className="actions">
      <button type="button" disabled={pending} onClick={submit}>{pending ? '제출 확인 중' : '사진 제출'}</button>
      {!sentFile.current && <button type="button" className="secondary" disabled={pending} onClick={retake}>다시 찍기</button>}
    </div>}
  </section>
}

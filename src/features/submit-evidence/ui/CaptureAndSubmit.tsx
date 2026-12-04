'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { CaptureView, SubmissionReceipt } from '@/entities/evidence/contract'
import { formatQuestTime } from '@/shared/ui/quest-time'

export function CaptureAndSubmit({ issueId }: { issueId: string }) {
  const router = useRouter()
  const source = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const active = useRef(true)
  const session = useRef<CaptureView | null>(null)
  const startKey = useRef<string | null>(null)
  const submitKey = useRef<string | null>(null)
  const sentFile = useRef(false)
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [camera, setCamera] = useState(false)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [receipt, setReceipt] = useState<SubmissionReceipt | null>(null)
  const endpoint = '/api/quests/' + issueId

  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
      stream.current?.getTracks().forEach(track => track.stop())
    }
  }, [])

  useEffect(() => {
    if (!photo) return
    const url = URL.createObjectURL(photo)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])

  function closeCamera() {
    stream.current?.getTracks().forEach(track => track.stop())
    stream.current = null
    setCamera(false)
  }

  async function openCamera() {
    setPending(true)
    setMessage('')
    try {
      startKey.current ??= crypto.randomUUID()
      const response = await fetch(endpoint + '/capture-sessions', {
        method: 'POST', headers: { 'Idempotency-Key': startKey.current },
      })
      if (!response.ok) {
        const body = await response.json()
        setMessage(body.code === 'DEADLINE_PASSED' ? '제출 시간이 지났습니다.' : '촬영 요청을 다시 시도하세요.')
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
      const media = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment' } })
      if (!active.current) {
        media.getTracks().forEach(track => track.stop())
        return
      }
      stream.current = media
      if (!source.current) throw new Error('Video unavailable')
      source.current.srcObject = media
      await source.current.play()
      setCamera(true)
    } catch {
      closeCamera()
      setMessage('카메라를 열 수 없습니다. 브라우저에서 카메라 권한을 확인하세요.')
    } finally {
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
    setPhoto(captured)
    closeCamera()
  }

  async function uploadPhoto(file: Blob) {
    const path = session.current?.uploadPath
    if (!path) throw new Error('Capture expired')
    const response = await fetch(path, { method: 'PUT', body: file })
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
      submitKey.current ??= crypto.randomUUID()
      const response = await fetch(endpoint + '/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': submitKey.current },
        body: JSON.stringify({ sessionId }),
      })
      if (!response.ok) {
        const body = await response.json()
        throw new Error(body.code)
      }
      setReceipt(await response.json() as SubmissionReceipt)
      setPhoto(null)
      router.refresh()
    } catch (error) {
      const code = error instanceof Error ? error.message : ''
      if (code === 'DEADLINE_PASSED') setMessage('제출 시간이 지났습니다.')
      else if (code === 'CAPTURE_EXPIRED' || code === 'Capture expired') {
        session.current = null
        startKey.current = null
        submitKey.current = null
        sentFile.current = false
        setPhoto(null)
        setPreview(null)
        setMessage('촬영 시간이 지났습니다. 다시 찍으세요.')
      } else setMessage('제출 상태를 확인하지 못했습니다. 다시 시도하세요.')
    } finally {
      setPending(false)
    }
  }

  if (receipt) return <p role="status">
    기한 내 사진 접수 · <time dateTime={receipt.acceptedAt}>{formatQuestTime(receipt.acceptedAt)}</time>
  </p>
  return <section className="capture" aria-label="사진 인증">
    <video ref={source} hidden={!camera} muted playsInline />
    {photo && preview && <img src={preview} alt="찍은 사진" />}
    {!photo && !camera && <button type="button" disabled={pending} onClick={openCamera}>카메라 열기</button>}
    {camera && <div className="actions">
      <button type="button" onClick={takePhoto}>사진 찍기</button>
      <button type="button" className="secondary" onClick={closeCamera}>카메라 닫기</button>
    </div>}
    {photo && <div className="actions">
      <button type="button" disabled={pending} onClick={submit}>{pending ? '제출 확인 중' : '사진 제출'}</button>
      {!sentFile.current && <button type="button" className="secondary" disabled={pending} onClick={() => {
        setPhoto(null)
        setPreview(null)
        setMessage('')
      }}>다시 찍기</button>}
    </div>}
    {message && <p role="status">{message}</p>}
  </section>
}

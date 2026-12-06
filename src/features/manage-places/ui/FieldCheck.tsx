'use client'

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import { cameraProblem, openBackCamera, photoFrom } from '@/entities/evidence/camera'
import { approvalRadius, metersBetween, type Spot } from '@/entities/quest/distance'
import { followPosition, positionNow } from '@/entities/quest/position'
import { answerOf, requestProblem } from '@/shared/ui/request-problem'
import { tooMany } from '@/shared/ui/too-many'
import { within } from '@/shared/ui/within'

/** The server refuses a reading less precise than this, as it does for a participant's automatic approval. */
const widestError = 30

const errors: Record<string, string> = {
  INVALID_FEATURE_CHECK: '결과를 고르고, 다름이면 현장에서 본 값과 사유를, 없음이면 사유를 적으세요.',
  LOCATION_REQUIRED: '위치를 확인하지 못했습니다. 브라우저 설정에서 위치를 켜고 다시 찍으세요.',
  LOCATION_INACCURATE: `위치 오차가 ${widestError}m보다 큽니다. 하늘이 보이는 곳에서 다시 찍으세요.`,
  NO_SHOT_POINT: '이 장소에 검수한 입구가 없습니다. 장소 수정에서 입구를 먼저 공개하세요.',
  FEATURE_CHANGED: '다른 담당자가 먼저 바꿨습니다. 새로고침하세요.',
  FEATURE_DECIDED: '이미 확인 결과가 저장된 특징입니다. 새로고침하세요.',
  FEATURE_EXISTS: '이미 있는 특징입니다.',
  PHOTO_REQUIRED: '사진을 찍은 뒤 저장하세요.',
  BLANK_PHOTO: '사진 전체가 한 가지 색입니다. 렌즈를 가리지 말고 다시 찍으세요.',
  UNSUPPORTED_MEDIA: '사진을 읽지 못했습니다. 다시 찍으세요.',
  BODY_TOO_LARGE: '사진이 4MB보다 큽니다. 다시 찍으세요.',
  STORAGE_UNAVAILABLE: '사진 저장소에 연결하지 못했습니다. 잠시 뒤 다시 누르세요.',
  PLACE_ADMIN_REQUIRED: '장소 관리자 권한이 없습니다.',
  OPERATOR_AUTH_REQUIRED: '운영 로그인을 다시 하세요.',
  NOT_FOUND: '장소나 특징을 찾지 못했습니다.',
  TOO_MANY_REQUESTS: tooMany,
}

const saved = {
  confirmed: '현장 확인으로 저장했습니다. 이 특징은 미션 후보에 나옵니다.',
  mismatch: '현장과 다름으로 저장했습니다. 미션 후보에서 빠지고 원천 차이에 남습니다.',
  absent: '현장에 없음으로 저장했습니다. 미션 후보에서 빠지고 원천 차이에 남습니다.',
  added: '특징을 더했습니다. 이 특징은 미션 후보에 나옵니다.',
} as const

/** A refusal the server explained. Anything else thrown is a connection problem. */
class Refusal extends Error {}

const nearest = (coords: GeolocationCoordinates, spots: Spot[]) => Math.min(...spots.map(spot => metersBetween(coords, spot)))
const meters = (value: number) => Math.round(value).toLocaleString('ko-KR') + 'm'

/** Whether a reading at the moment of the photo is one the server takes, and what to tell. */
function judge(coords: GeolocationCoordinates | null, spots: Spot[]) {
  if (!coords) return { ok: false, text: errors.LOCATION_REQUIRED }
  if (coords.accuracy > widestError) return { ok: false, text: `위치 오차가 약 ${meters(coords.accuracy)}입니다. 하늘이 보이는 곳에서 다시 찍으세요.` }
  const distance = nearest(coords, spots)
  if (distance > approvalRadius) return { ok: false, text: `촬영 지점에서 약 ${meters(distance)} 떨어져 있습니다. ${approvalRadius}m 안에서 다시 찍으세요.` }
  return { ok: true, text: `촬영 지점 ${meters(distance)} 안에서 찍었습니다.` }
}

/**
 * The live camera and position at the photo point. `children` are the fields shown with the photo; `send` gets the photo and the
 * reading and returns what to tell, or throws an Error whose message is the problem.
 */
function FieldCamera({ spots, open, children, send }: {
  spots: Spot[]; open: string; children: ReactNode; send: (photo: Blob, coords: GeolocationCoordinates, form: FormData) => Promise<string>
}) {
  const router = useRouter()
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const stopFollowing = useRef<(() => void) | null>(null)
  const coords = useRef<GeolocationCoordinates | null>(null)
  const [camera, setCamera] = useState(false)
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [where, setWhere] = useState({ ok: false, text: '' })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [done, setDone] = useState('')

  useEffect(() => () => {
    stopFollowing.current?.()
    stream.current?.getTracks().forEach(track => track.stop())
  }, [])

  useEffect(() => {
    if (!photo) return
    const url = URL.createObjectURL(photo)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])

  function follow() {
    stopFollowing.current?.()
    stopFollowing.current = followPosition(reading => setWhere(reading === 'denied' ? { ok: false, text: '위치 권한이 꺼져 있습니다. 브라우저 설정에서 위치를 켜세요.' }
      : reading === 'lost' ? { ok: false, text: '위치를 찾는 중입니다. 하늘이 보이는 곳에서 기다리세요.' }
        : reading.coords.accuracy > widestError ? { ok: false, text: `위치 오차가 약 ${meters(reading.coords.accuracy)}입니다. 하늘이 보이는 곳에서 잠시 기다리세요.` }
          : { ok: true, text: nearest(reading.coords, spots) <= approvalRadius ? '촬영 지점 안입니다.' : `촬영 지점까지 약 ${meters(nearest(reading.coords, spots))}` }))
  }

  function close() {
    stopFollowing.current?.()
    stopFollowing.current = null
    stream.current?.getTracks().forEach(track => track.stop())
    stream.current = null
    setCamera(false)
  }

  async function start() {
    setMessage('')
    setDone('')
    setWhere({ ok: false, text: '' })
    follow()
    try {
      stream.current = await openBackCamera()
      if (!video.current) throw new Error('Video unavailable')
      video.current.srcObject = stream.current
      await video.current.play()
      setCamera(true)
    } catch (error) {
      close()
      setMessage(cameraProblem(error))
    }
  }

  async function take() {
    if (!video.current?.videoWidth) return
    const shot = await photoFrom(video.current)
    if (!shot) return
    setPhoto(shot)
    setCamera(false)
    setWhere({ ok: false, text: '위치를 확인하는 중입니다.' })
    coords.current = await positionNow()
    stopFollowing.current?.()
    setWhere(judge(coords.current, spots))
  }

  function retake() {
    setPhoto(null)
    setPreview(null)
    setMessage('')
    if (!stream.current?.active) return void start()
    follow()
    setCamera(true)
    void video.current?.play()
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!photo || !coords.current) return
    setBusy(true)
    setMessage('')
    try {
      setDone(await send(photo, coords.current, new FormData(event.currentTarget)))
      close()
      setPhoto(null)
      router.refresh()
    } catch (error) {
      setMessage(error instanceof Refusal && error.message ? error.message : requestProblem(error))
    } finally {
      setBusy(false)
    }
  }

  if (done) return <p role="status" className="state approved">{done}</p>
  return <div className="capture">
    <video ref={video} hidden={!camera} muted playsInline aria-label="카메라 화면" />
    {photo && preview && <img src={preview} alt="찍은 사진" />}
    {(camera || photo) && <p className="whereabouts">{where.text || '위치를 확인하는 중입니다.'}</p>}
    {!camera && !photo && <button type="button" onClick={start}>{open}</button>}
    {camera && <div className="actions">
      <button type="button" onClick={take}>사진 찍기</button>
      <button type="button" className="secondary" onClick={close}>카메라 닫기</button>
    </div>}
    {photo && <form className="review-form operator-form" onSubmit={submit}>
      {children}
      <div className="actions">
        <button type="submit" disabled={busy || !where.ok}>{busy ? '저장 확인 중' : '확인 결과 저장'}</button>
        <button type="button" className="secondary" disabled={busy} onClick={retake}>다시 찍기</button>
      </div>
    </form>}
    {message && <p role="status">{message}</p>}
  </div>
}

async function post(path: string, photo: Blob, coords: GeolocationCoordinates, fields: Record<string, string>) {
  const body = new FormData()
  for (const [name, value] of Object.entries(fields)) body.set(name, value)
  body.set('latitude', String(coords.latitude))
  body.set('longitude', String(coords.longitude))
  body.set('accuracy', String(coords.accuracy))
  body.set('photo', photo, 'field-check.jpg')
  const response = await fetch(path, { method: 'POST', body, signal: within(60) })
  const answer = await answerOf(response) as { code?: string; outcome?: keyof typeof saved; distanceM?: number }
  if (response.ok && answer.outcome) return saved[answer.outcome]
  if (answer.code === 'TOO_FAR') throw new Refusal(`촬영 지점에서 약 ${meters(answer.distanceM ?? 0)} 떨어진 곳에서 찍었습니다. ${approvalRadius}m 안에서 다시 찍으세요.`)
  throw new Refusal(errors[answer.code ?? ''] ?? (response.status >= 500 ? '' : '저장 결과를 확인하지 못했습니다. 다시 누르세요.'))
}

/** Checks a feature waiting for it: a photo at the photo point and one of three outcomes. */
export function FieldCheckForm({ place, feature, revision, spots }: { place: string; feature: string; revision: number; spots: Spot[] }) {
  const [outcome, setOutcome] = useState('')
  return <FieldCamera spots={spots} open="사진 찍고 확인하기" send={(photo, coords, form) => post(
    `/api/admin/places/${place}/features/${feature}`, photo, coords, {
      revision: String(revision), outcome, seen: String(form.get('seen') ?? ''), note: String(form.get('note') ?? '') })}>
    <div className="tries"><fieldset>
      <legend>확인 결과</legend>
      <div>{([['confirmed', '맞음'], ['mismatch', '다름'], ['absent', '현장에 없음']] as const).map(([value, label]) =>
        <label key={value}><input type="radio" name="outcome" value={value} required checked={outcome === value}
          onChange={() => setOutcome(value)} />{label}</label>)}</div>
    </fieldset></div>
    {outcome === 'mismatch' && <label>현장에서 본 값<input name="seen" required maxLength={60} /></label>}
    {outcome && <label>{outcome === 'confirmed' ? '메모(선택)' : '사유'}<textarea name="note" required={outcome !== 'confirmed'} maxLength={500} rows={2} /></label>}
  </FieldCamera>
}

/** Adds a feature seen at the photo point that no file listed. */
export function AddFeatureForm({ place, spots }: { place: string; spots: Spot[] }) {
  return <FieldCamera spots={spots} open="사진 찍고 특징 더하기" send={(photo, coords, form) => post(`/api/admin/places/${place}/features`, photo, coords, {
    kind: String(form.get('kind') ?? ''), value: String(form.get('value') ?? ''), note: String(form.get('note') ?? '') })}>
    <label>종류<select name="kind" required defaultValue="facility">
      <option value="facility">시설</option><option value="stream">옆을 흐르는 하천</option><option value="stop_number">정류장 표지 번호</option>
    </select></label>
    <label>이름<input name="value" required maxLength={60} /></label>
    <label>메모(선택)<textarea name="note" maxLength={500} rows={2} /></label>
  </FieldCamera>
}

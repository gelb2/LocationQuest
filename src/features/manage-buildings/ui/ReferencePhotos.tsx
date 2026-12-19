'use client'

import { useState, type FormEvent } from 'react'
import { referenceFaceLabel, referenceFaces, type Camera, type ItemView, type ReferenceView } from '../contract'
import { buildingMessage, buildingRequest } from './building-request'

function CameraForm({ reference, onSaved }: { reference: ReferenceView; onSaved: (camera: Camera) => void }) {
  const [message, setMessage] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const number = (name: string) => Number(form.get(name))
    const camera: Camera = { bearing: number('bearing'), away: number('away'), eye: number('eye'), aim: number('aim'), fov: number('fov'), target: null }
    try {
      await buildingRequest('/api/admin/buildings/reference', 'POST', { referenceId: reference.id, camera })
      setMessage('카메라 값을 저장했습니다.')
      onSaved(camera)
    } catch (error) { setMessage(buildingMessage(error)) }
  }
  return <form className="bld-camera" onSubmit={submit}>
    <label>방위 °<input name="bearing" type="number" min={0} max={359} defaultValue={180} required /></label>
    <label>거리 m<input name="away" type="number" min={5} max={800} defaultValue={90} required /></label>
    <label>눈높이 m<input name="eye" type="number" min={0.5} max={300} step={0.1} defaultValue={1.6} required /></label>
    <label>보는 높이 m<input name="aim" type="number" min={0} max={560} step={0.1} defaultValue={8} required /></label>
    <label>화각 °<input name="fov" type="number" min={20} max={110} defaultValue={62} required /></label>
    <button type="submit">카메라 값 저장</button>
    {message && <p role="status">{message}</p>}
  </form>
}

function UnusedForm({ reference, onChanged }: { reference: ReferenceView; onChanged: () => void }) {
  const [message, setMessage] = useState('')
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const unusedReason = String(new FormData(event.currentTarget).get('reason') ?? '').trim()
    try {
      await buildingRequest('/api/admin/buildings/reference', 'POST', { referenceId: reference.id, unusedReason })
      setMessage('안 쓰는 자료로 기록했습니다.')
      onChanged()
    } catch (error) { setMessage(buildingMessage(error)) }
  }
  return <form className="bld-camera" onSubmit={submit}>
    <label>안 쓰는 이유<input name="reason" required maxLength={200} defaultValue={reference.unusedReason ?? ''} /></label>
    <button type="submit">안 쓰는 자료로 기록</button>
    {message && <p role="status">{message}</p>}
  </form>
}

/** Pictures by face: the source and the date under each, an empty face with the next search step, and the camera of the photo. */
export function ReferencePhotos({ item, onLook, onChanged }: { item: ItemView; onLook: (camera: Camera) => void; onChanged: () => void }) {
  const [cameras, setCameras] = useState<Record<string, Camera>>({})
  return <div className="bld-photos">{referenceFaces.map(face => {
    const list = item.references.filter(reference => reference.faces.includes(face))
    const missing = item.missing.find(each => each.face === face)
    const label = referenceFaceLabel[face]
    return <section key={face} aria-label={label}>
      <h3>{label}</h3>
      {list.map(reference => {
        const camera = cameras[reference.id] ?? reference.camera
        return <figure key={reference.id}>
          {reference.src /* eslint-disable-next-line @next/next/no-img-element */ ? <img src={reference.src} alt={`${label} 사진: ${reference.title}`} />
            : reference.url ? <a href={reference.url} rel="noreferrer noopener" target="_blank">사진 원문 열기</a> : null}
          <figcaption>{reference.title}<br /><small>{reference.credit} · {reference.takenOn}{reference.oldLook ? ' · 옛 모습' : ''}{reference.state === 'unused' ? ` · 안 쓰는 자료: ${reference.unusedReason}` : ''}</small></figcaption>
          {camera ? <button type="button" onClick={() => onLook(camera)}>같은 방향으로 보기</button>
            : <details className="bld-disclose"><summary>카메라 값 적기</summary><CameraForm reference={reference} onSaved={saved => setCameras(before => ({ ...before, [reference.id]: saved }))} /></details>}
          {reference.state === 'pending' && <UseButton reference={reference} onChanged={onChanged} />}
          {reference.state !== 'unused' && <details className="bld-disclose"><summary>안 쓰는 자료로 두기</summary><UnusedForm reference={reference} onChanged={onChanged} /></details>}
        </figure>
      })}
      {!list.length && <p className="bld-missing">{label} 자료 없음{missing ? ` · 다음에 찾을 단계: ${missing.nextStep}` : ''}</p>}
    </section>
  })}</div>
}

function UseButton({ reference, onChanged }: { reference: ReferenceView; onChanged: () => void }) {
  const [message, setMessage] = useState('')
  async function use() {
    try {
      await buildingRequest('/api/admin/buildings/reference', 'POST', { referenceId: reference.id, used: true })
      onChanged()
    } catch (error) { setMessage(buildingMessage(error)) }
  }
  return <><button type="button" onClick={use}>이 자료 쓰기</button>{message && <p role="status">{message}</p>}</>
}

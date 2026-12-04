'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { placeTime, type PlaceDetails, type PlaceTarget } from '../contract'
import { placeMessage, placeRequest } from './place-request'

const entrance = { id: undefined as string | undefined, label: '', position: '' }
const item = { id: undefined as string | undefined, name: '', unit: '', price: '', observedAt: '', validUntil: '' }

function position(value: string) {
  const [latitude, longitude, extra] = value.split(',').map(part => part.trim())
  return extra === undefined && latitude && longitude ? { latitude: Number(latitude), longitude: Number(longitude) } : undefined
}

const koreanTime = (value: string) => new Date(value + ':00+09:00').toISOString()

export function PlaceForm({ initial, target, publish, next }: {
  initial?: PlaceDetails; target?: PlaceTarget; publish: boolean; next: string
}) {
  const router = useRouter()
  const [entrances, setEntrances] = useState(initial?.entrances.map(value => ({
    id: value.id, label: value.label, position: value.latitude + ', ' + value.longitude })) ?? [entrance])
  const [items, setItems] = useState(initial?.items?.map(value => ({ id: value.id, name: value.name, unit: value.unit,
    price: String(value.priceKrw), observedAt: placeTime(value.observedAt), validUntil: placeTime(value.validUntil) })) ?? [])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  function change<T>(list: T[], index: number, value: Partial<T>) {
    return list.map((row, current) => current === index ? { ...row, ...value } : row)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '').trim()
    const points = entrances.map(row => ({ id: row.id, label: row.label, ...position(row.position) }))
    if (points.some(point => !Number.isFinite(point.latitude) || !Number.isFinite(point.longitude))) {
      setMessage('입구 좌표를 "위도, 경도"로 적으세요.')
      return
    }
    setBusy(true)
    setMessage('')
    try {
      await placeRequest('/api/place-submissions', 'POST', {
        operation: target ? 'update' : 'create', ...target,
        ...(publish ? { publishReason: text('reason') } : {}),
        details: {
          name: text('name'), kind: text('kind'), areaCode: text('areaCode'), address: text('address'),
          source: { provider: text('provider'), reuseScope: text('reuseScope'), url: text('url') || undefined,
            externalId: initial?.source.externalId ?? undefined },
          entrances: points,
          items: items.map(row => ({ id: row.id, name: row.name, unit: row.unit, priceKrw: Number(row.price),
            observedAt: koreanTime(row.observedAt), validUntil: koreanTime(row.validUntil) })),
        },
      })
      router.push(next)
      router.refresh()
    } catch (error) {
      setMessage(placeMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return <form className="review-form operator-form" onSubmit={save}>
    <label>장소 이름<input name="name" required maxLength={120} defaultValue={initial?.name} /></label>
    <label>장소 유형<input name="kind" required maxLength={60} defaultValue={initial?.kind} placeholder="시장, 공원, 상점" /></label>
    <label>지역 코드<input name="areaCode" required maxLength={40} defaultValue={initial?.areaCode} /></label>
    <label>주소<input name="address" required maxLength={240} defaultValue={initial?.address} /></label>
    {entrances.map((row, index) => <fieldset className="mission-fields" key={index}>
      <legend>입구 {index + 1}</legend>
      <label>입구 이름<input required maxLength={120} value={row.label}
        onChange={event => setEntrances(change(entrances, index, { label: event.target.value }))} /></label>
      <label>좌표(위도, 경도)<input required maxLength={60} value={row.position} placeholder="37.4100, 127.2570"
        onChange={event => setEntrances(change(entrances, index, { position: event.target.value }))} /></label>
      {entrances.length > 1 && <button className="secondary" type="button"
        onClick={() => setEntrances(entrances.filter((_, current) => current !== index))}>입구 삭제</button>}
    </fieldset>)}
    <button className="secondary" type="button" disabled={entrances.length >= 20}
      onClick={() => setEntrances([...entrances, entrance])}>입구 추가</button>
    {items.map((row, index) => <fieldset className="mission-fields" key={index}>
      <legend>상품 {index + 1}</legend>
      <label>상품 이름<input required maxLength={120} value={row.name}
        onChange={event => setItems(change(items, index, { name: event.target.value }))} /></label>
      <label>판매 단위<input required maxLength={60} value={row.unit} placeholder="1병"
        onChange={event => setItems(change(items, index, { unit: event.target.value }))} /></label>
      <label>가격(원)<input required type="number" min={0} max={2147483647} value={row.price}
        onChange={event => setItems(change(items, index, { price: event.target.value }))} /></label>
      <label>가격을 확인한 시각<input required type="datetime-local" value={row.observedAt}
        onChange={event => setItems(change(items, index, { observedAt: event.target.value }))} /></label>
      <label>이 가격을 쓸 기한<input required type="datetime-local" min={row.observedAt} value={row.validUntil}
        onChange={event => setItems(change(items, index, { validUntil: event.target.value }))} /></label>
      <button className="secondary" type="button"
        onClick={() => setItems(items.filter((_, current) => current !== index))}>상품 삭제</button>
    </fieldset>)}
    <button className="secondary" type="button" disabled={items.length >= 20}
      onClick={() => setItems([...items, item])}>상품 추가</button>
    <label>정보 출처<input name="provider" required maxLength={120} defaultValue={initial?.source.provider} placeholder="현장 확인" /></label>
    <label>자료 이용 범위<input name="reuseScope" required maxLength={240} defaultValue={initial?.source.reuseScope}
      placeholder="직접 확인한 정보" /></label>
    <label>출처 주소(선택)<input name="url" type="url" maxLength={500} defaultValue={initial?.source.url} /></label>
    {publish && <label>공개 사유<textarea name="reason" required maxLength={500} rows={2} /></label>}
    <button type="submit" disabled={busy}>{publish ? '장소 공개' : '장소 제보'}</button>
    {message && <p role="status">{message}</p>}
  </form>
}

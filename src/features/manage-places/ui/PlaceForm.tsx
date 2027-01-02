'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { forgetInput, forgetOthers, keepInput, keptKey, readKept } from '@/shared/ui/kept-input'
import { placeTime, type PlaceDetails, type PlaceTarget } from '../contract'
import { placeMessage, placeRequest } from './place-request'
import { PointPicker } from './PointPicker'
import { Say, useSay, useTongue } from '@/shared/ui/Say'

const entrance = { id: undefined as string | undefined, label: '', position: '' }
const item = { id: undefined as string | undefined, name: '', unit: '', price: '', observedAt: '', validUntil: '' }
const pilotArea = 'gyeongan'
const checked = { site: ['현장 확인', '직접 확인한 정보'], published: ['공개 자료', '링크한 자료의 이용 조건'] } as const

function position(value: string) {
  const [latitude, longitude, extra] = value.split(',').map(part => part.trim())
  return extra === undefined && latitude && longitude ? { latitude: Number(latitude), longitude: Number(longitude) } : undefined
}

const koreanTime = (value: string) => new Date(value + ':00+09:00').toISOString()

const typed = ['name', 'kind', 'areaCode', 'address', 'provider', 'reuseScope', 'url', 'reason']
type Kept = { savedAt: number; value: { fields: Record<string, string>; entrances: typeof entrance[]; items: typeof item[] } }

export function PlaceForm({ initial, target, publish, next, owner }: {
  initial?: PlaceDetails; target?: PlaceTarget; publish: boolean; next: string; owner?: string
}) {
  const router = useRouter()
  const say = useSay()
  const tongue = useTongue()
  const [entrances, setEntrances] = useState(initial?.entrances.map(value => ({
    id: value.id, label: value.label, position: value.latitude + ', ' + value.longitude })) ?? [entrance])
  const [items, setItems] = useState(initial?.items?.map(value => ({ id: value.id, name: value.name, unit: value.unit,
    price: String(value.priceKrw), observedAt: placeTime(value.observedAt), validUntil: placeTime(value.validUntil) })) ?? [])
  const [proof, setProof] = useState<keyof typeof checked>('site')
  const [located, setLocated] = useState<{ index: number; text: string; metres?: number }>({ index: -1, text: '' })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [offer, setOffer] = useState<Kept>()
  const element = useRef<HTMLFormElement>(null)
  const thing = 'place:' + (target?.placeId ?? 'new')
  const kept = owner ? keptKey(owner, thing, target?.baseVersionId ?? 'new') : undefined

  useEffect(() => {
    if (!owner || !kept) return
    forgetOthers(owner, thing, kept)
    setOffer(readKept<Kept['value']>(kept))
  }, [owner, thing, kept])

  function restore(value: Kept['value']) {
    for (const [name, text] of Object.entries(value.fields)) {
      const field = element.current?.elements.namedItem(name)
      if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.value = text
    }
    setEntrances(value.entrances)
    setItems(value.items)
    setOffer(undefined)
  }

  function change<T>(list: T[], index: number, value: Partial<T>) {
    return list.map((row, current) => current === index ? { ...row, ...value } : row)
  }

  function fillPosition(index: number) {
    const told = (text: string, metres?: number) => setLocated({ index, text, metres })
    if (!('geolocation' in navigator)) return told('이 브라우저에서는 위치를 볼 수 없습니다. 좌표를 적으세요.')
    told('현재 위치를 찾는 중입니다.')
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      setEntrances(rows => change(rows, index, { position: coords.latitude.toFixed(6) + ', ' + coords.longitude.toFixed(6) }))
      told('현재 위치를 넣었습니다. 오차는 약 {METRES}m입니다.', Math.round(coords.accuracy))
    }, () => told('위치 권한이 꺼져 있습니다. 권한을 켜거나 좌표를 적으세요.'), { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 })
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const text = (name: string) => String(form.get(name) ?? '').trim()
    const points = entrances.map(row => ({ id: row.id, label: row.label, ...position(row.position) }))
    if (points.some(point => !Number.isFinite(point.latitude) || !Number.isFinite(point.longitude))) {
      setMessage(publish ? '입구 좌표를 "위도, 경도"로 적으세요.' : '입구 위치를 현재 위치나 지도에서 고르세요.')
      return
    }
    setBusy(true)
    setMessage('')
    const fields = Object.fromEntries(typed.flatMap(name => form.has(name) ? [[name, String(form.get(name))]] : []))
    try {
      await placeRequest('/api/place-submissions', 'POST', {
        operation: target ? 'update' : 'create', ...target,
        ...(publish ? { publishReason: text('reason') } : {}),
        details: {
          name: text('name'), kind: text('kind'), address: text('address') || '경기도 광주시',
          areaCode: publish ? text('areaCode') : initial?.areaCode ?? pilotArea,
          source: publish ? { provider: text('provider'), reuseScope: text('reuseScope'), url: text('url') || undefined,
            externalId: initial?.source.externalId ?? undefined }
            : { provider: checked[proof][0], reuseScope: checked[proof][1], url: text('url') || undefined },
          entrances: points,
          items: items.map(row => ({ id: row.id, name: row.name, unit: row.unit, priceKrw: Number(row.price),
            observedAt: koreanTime(row.observedAt), validUntil: koreanTime(row.validUntil) })),
        },
      })
      if (kept) forgetInput(kept)
      router.push(next)
      router.refresh()
      scrollTo(0, 0)
    } catch (error) {
      if (kept) keepInput(kept, { fields, entrances, items })
      setMessage(placeMessage(error))
    } finally {
      setBusy(false)
    }
  }

  return <form ref={element} className="review-form operator-form" onSubmit={save}>
    {offer && <div role="status" className="state">
      <p><Say text="저장하지 못한 입력이 이 탭에 있습니다({TIME})." values={{ TIME: new Date(offer.savedAt).toLocaleTimeString(tongue === 'ko' ? 'ko-KR' : tongue, { timeZone: 'Asia/Seoul' }) }} /></p>
      <div className="operator-actions">
        <button type="button" className="secondary" onClick={() => restore(offer.value)}><Say text="입력 복원" /></button>
        <button type="button" className="secondary" onClick={() => { if (kept) forgetInput(kept); setOffer(undefined) }}><Say text="버리기" /></button>
      </div>
    </div>}
    <label><Say text="장소 이름" /><input name="name" required maxLength={120} defaultValue={initial?.name} /></label>
    <label><Say text="장소 유형" /><input name="kind" required maxLength={60} defaultValue={initial?.kind} placeholder={say('시장, 공원, 상점')} /></label>
    {publish && <label>지역 코드<input name="areaCode" required maxLength={40} defaultValue={initial?.areaCode} /></label>}
    <label><Say text={publish ? '주소' : '주소(선택)'} /><input name="address" required={publish} maxLength={240} defaultValue={initial?.address} /></label>
    {entrances.map((row, index) => <fieldset className="mission-fields" key={index}>
      <legend><Say text="입구 {N}" values={{ N: index + 1 }} /></legend>
      <label><Say text="입구나 찍을 것" /><input required maxLength={120} value={row.label} placeholder={say('정문, 안에서 정자가 보이게')}
        onChange={event => setEntrances(change(entrances, index, { label: event.target.value }))} /></label>
      {publish ? <>
        <label>좌표(위도, 경도)<input required maxLength={60} value={row.position} placeholder="37.4100, 127.2570"
          onChange={event => setEntrances(change(entrances, index, { position: event.target.value }))} /></label>
        <button className="secondary" type="button" onClick={() => fillPosition(index)}>현재 위치 넣기</button>
        {located.index === index && <p role="status">{say(located.text, { METRES: located.metres ?? 0 })}</p>}
      </> : <PointPicker value={position(row.position)} onChange={spot => setEntrances(rows => change(rows, index, {
        position: spot.latitude.toFixed(6) + ', ' + spot.longitude.toFixed(6) }))} />}
      {entrances.length > 1 && <button className="secondary" type="button"
        onClick={() => setEntrances(entrances.filter((_, current) => current !== index))}><Say text="입구 삭제" /></button>}
    </fieldset>)}
    {items.map((row, index) => <fieldset className="mission-fields" key={index}>
      <legend><Say text="상품 {N}" values={{ N: index + 1 }} /></legend>
      <label><Say text="상품 이름" /><input required maxLength={120} value={row.name}
        onChange={event => setItems(change(items, index, { name: event.target.value }))} /></label>
      <label><Say text="판매 단위" /><input required maxLength={60} value={row.unit} placeholder={say('1병')}
        onChange={event => setItems(change(items, index, { unit: event.target.value }))} /></label>
      <label><Say text="가격(원)" /><input required type="number" min={0} max={2147483647} value={row.price}
        onChange={event => setItems(change(items, index, { price: event.target.value }))} /></label>
      <label><Say text="가격을 확인한 시각" /><input required type="datetime-local" value={row.observedAt}
        onChange={event => setItems(change(items, index, { observedAt: event.target.value }))} /></label>
      <label><Say text="이 가격을 쓸 기한" /><input required type="datetime-local" min={row.observedAt} value={row.validUntil}
        onChange={event => setItems(change(items, index, { validUntil: event.target.value }))} /></label>
      <button className="secondary" type="button"
        onClick={() => setItems(items.filter((_, current) => current !== index))}><Say text="상품 삭제" /></button>
    </fieldset>)}
    <details open={publish}><summary><Say text="입구나 상품 더 적기" /></summary><div className="operator-actions">
      <button className="secondary" type="button" disabled={entrances.length >= 20}
        onClick={() => setEntrances([...entrances, entrance])}><Say text="입구 추가" /></button>
      <button className="secondary" type="button" disabled={items.length >= 20}
        onClick={() => setItems([...items, item])}><Say text="상품 추가" /></button>
    </div></details>
    {publish ? <>
      <label>정보 출처<input name="provider" required maxLength={120} defaultValue={initial?.source.provider} placeholder="현장 확인" /></label>
      <label>자료 이용 범위<input name="reuseScope" required maxLength={240} defaultValue={initial?.source.reuseScope}
        placeholder="직접 확인한 정보" /></label>
      <label>출처 주소(선택)<input name="url" type="url" maxLength={500} defaultValue={initial?.source.url} /></label>
    </> : <>
      <label><Say text="확인한 방법" /><select value={proof} onChange={event => setProof(event.target.value as keyof typeof checked)}>
        <option value="site">{say('현장에서 봤습니다')}</option>
        <option value="published">{say('공개 자료를 봤습니다')}</option>
      </select></label>
      {proof === 'published' && <label><Say text="자료 주소" /><input name="url" type="url" required maxLength={500} /></label>}
    </>}
    {publish && <label>공개 사유<textarea name="reason" required maxLength={500} rows={2} /></label>}
    <button type="submit" disabled={busy}><Say text={publish ? '장소 공개' : '장소 제보'} /></button>
    {message && <p role="status">{say(message)}</p>}
  </form>
}

'use client'
import { kinds, limits, tongues, type SightList, type Tongue } from '@/shared/seoul-sights/contract.mjs'
import { wordsOf, type SightGroup, type Words } from '@/shared/seoul-sights/overlay.mjs'
import { removed, restored, saidOf, setHidden, setSaid, setValue, valueOf, type Item } from './draft'

export const kindLabel: Record<string, string> = {
  festival: '축제', exhibition: '전시', performance: '공연', event: '행사', sight: '명소', nature: '자연', culture: '문화시설', market: '시장', luggage: '짐 보관',
}
const tongueLabel: Record<Tongue, string> = { ko: '한국어', en: '영어', ja: '일본어', de: '독일어' }
/** 네 언어로 적는 칸. */
const spoken: Record<SightGroup, { field: string; label: string; most: number }[]> = {
  events: [{ field: 'title', label: '이름', most: limits.name }, { field: 'place', label: '장소', most: limits.place }],
  places: [{ field: 'name', label: '이름', most: limits.name }, { field: 'hours', label: '여는 시간', most: limits.guide }, { field: 'closed', label: '쉬는 날', most: limits.guide }, { field: 'link', label: '링크', most: limits.link }],
}
const won = (value: number) => Number.isFinite(value) ? String(value) : ''
const wonOf = (text: string) => { const digits = text.replace(/\D/gu, ''); return digits ? Number(digits) : NaN }
const feeWord = (fee: unknown) => fee === null ? '유료' : !Array.isArray(fee) ? '적지 않음' : fee.length ? `${fee[0]}원부터 ${fee[1]}원까지` : '무료'

interface Props { item: Item; list: SightList; onChange: (list: SightList) => void; wrong: (field: string) => string | undefined }

export function SightForm({ item, list, onChange, wrong }: Props) {
  const { group, id, entry, row, own, edited, hidden } = item
  const collected = entry as Record<string, unknown> | undefined
  const problem = (field: string) => { const said = wrong(`${group}.${id}.${field}`); return said && <span className="course-wrong" role="alert">{said}</span> }
  const bad = (field: string) => Boolean(wrong(`${group}.${id}.${field}`))
  const text = (field: string) => String(valueOf(item, field))
  const put = (field: string, value: unknown) => onChange(setValue(list, item, field, value))
  /** 고친 칸 밑에 모은 값을 적는다. */
  const before = (field: string, said: string) => edited && row?.set[field] !== undefined && entry && <span className="course-note">{`모은 값: ${said || '없음'}`}</span>
  const plain = (field: string, label: string, type: string, most?: number) => <label>{label}
    <input type={type} value={text(field)} maxLength={most} aria-invalid={bad(field)} onChange={event => put(field, event.target.value)} />
    {problem(field)}{before(field, String(collected?.[field] ?? ''))}</label>

  const at = valueOf(item, 'at'), fee = valueOf(item, 'fee')
  const prices: number[] | undefined = Array.isArray(fee) && fee.length === 2 ? fee : undefined
  const fees = [['적지 않음', '', fee === ''], ['무료', [], Array.isArray(fee) && !fee.length], ['유료', null, fee === null], ['금액 적기', [NaN, NaN], Boolean(prices)]] as const
  return <div className="sight-form">
    <div><span className="sight-label">종류</span>
      <div className="course-choices" role="group" aria-label="종류">{kinds[group].map(kind =>
        <button type="button" key={kind} aria-pressed={text('kind') === kind} onClick={() => put('kind', kind)}>{kindLabel[kind]}</button>)}</div>
      {problem('kind')}{before('kind', kindLabel[String(collected?.kind)])}</div>
    <p className="course-note">한국어만 적어도 됩니다. 비운 언어에는 한국어가 나옵니다.</p>
    {spoken[group].map(({ field, label, most }) => <fieldset key={field}><legend>{label}</legend>
      <div className="sight-tongues">{tongues.map(tongue => <label key={tongue}>{tongueLabel[tongue]}
        <input type="text" value={saidOf(item, field, tongue)} maxLength={most} aria-label={`${label} ${tongueLabel[tongue]}`} aria-invalid={bad(field)} onChange={event => onChange(setSaid(list, item, field, tongue, event.target.value))} />
        {(row?.set[field] as Words | undefined)?.[tongue] !== undefined && before(field, wordsOf(collected?.[field])[tongue] ?? '')}</label>)}</div>
      {problem(field)}</fieldset>)}
    {group === 'events' && <>
      <div className="sight-tongues">{plain('start', '시작일', 'date')}{plain('end', '종료일', 'date')}{plain('hours', '시간', 'text', limits.hours)}{plain('link', '링크', 'text', limits.link)}</div>
      <div><span className="sight-label">요금</span>
        <div className="course-choices" role="group" aria-label="요금">{fees.map(([label, value, on]) =>
          <button type="button" key={label} aria-pressed={on} onClick={() => { if (!on) put('fee', value) }}>{label}</button>)}</div>
        {prices && <div className="sight-tongues">{['낮은 금액', '높은 금액'].map((label, i) => <label key={label}>{`${label}(원)`}
          <input type="text" inputMode="numeric" value={won(prices[i])} aria-invalid={bad('fee')} onChange={event => put('fee', prices.map((one, index) => index === i ? wonOf(event.target.value) : one))} /></label>)}</div>}
        {prices && <span className="course-note">높은 금액을 비우면 낮은 금액 하나로 나옵니다.</span>}
        {problem('fee')}{before('fee', feeWord(collected?.fee))}</div>
    </>}
    <label>위도와 경도
      <input type="text" value={Array.isArray(at) ? at.join(', ') : String(at)} aria-invalid={bad('at')} onChange={event => put('at', event.target.value)} />
      {problem('at')}{before('at', entry?.at?.join(', ') ?? '')}</label>
    <div className="course-choices">
      <button type="button" onClick={() => onChange(setHidden(list, item, !hidden))}>{hidden ? '다시 보이기' : '숨기기'}</button>
      {own && <button type="button" onClick={() => onChange(removed(list, item))}>지우기</button>}
      {edited && <button type="button" onClick={() => onChange(restored(list, item))}>모은 값으로 되돌리기</button>}
    </div>
  </div>
}

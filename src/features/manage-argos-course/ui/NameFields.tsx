'use client'
import { limits, tongues } from '@/shared/argos-course/own.mjs'
import type { Tongue, Words } from '../contract'

const tongueLabel: Record<Tongue, string> = { en: '영어', ja: '일본어', de: '독일어' }

/** 코스와 새 장소의 이름. 비운 언어에는 한국어가 나온다. */
export function NameFields({ id, name, words, wrong, onChange }: { id: string; name: string; words?: Words; wrong: (field: string) => string | undefined; onChange: (next: { name?: string; words?: Words }) => void }) {
  const error = wrong(id + '.name'), foreign = wrong(id + '.words')
  return <>
    <label>한국어 이름<input type="text" value={name} maxLength={limits.name} aria-invalid={Boolean(error)} onChange={event => onChange({ name: event.target.value })} />
      {error && <span className="course-wrong" role="alert">{error}</span>}</label>
    <details className="course-places"><summary>{'다른 언어' + (tongues.some(tongue => words?.[tongue]) ? ' · 적음' : '')}</summary>
      <p className="course-note">비운 언어에는 한국어가 나옵니다.</p>
      <div className="argos-tongues">{tongues.map(tongue => <label key={tongue}>{`${tongueLabel[tongue]} 이름`}<input type="text" lang={tongue} value={words?.[tongue] ?? ''} maxLength={limits.name * 2} onChange={event => onChange({ words: { ...words, [tongue]: event.target.value } })} /></label>)}</div>
      {foreign && <span className="course-wrong" role="alert">{foreign}</span>}
    </details>
  </>
}

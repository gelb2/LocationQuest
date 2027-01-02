'use client'
// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
// 서버는 한국어로 그리고 브라우저가 고른 언어로 바꾼다. 미리 만든 /licenses 와 404 도 같은 방법을 쓰며 캐시와 CSP 는 그대로다.
import { createContext, Fragment, useContext, useEffect, useSyncExternalStore, type ReactNode } from 'react'
import { browserTongue, tongueKey, tongueNames, type Tongue } from './tongue'
import { count, fill, moment, parts, translate } from './translate'

const listeners = new Set<() => void>()
// 저장소를 쓸 수 없는 브라우저에서도 고른 언어가 이 탭에 남는다.
let chosen: Tongue | undefined

function read() {
  if (chosen) return chosen
  let saved: string | null = null
  try { saved = localStorage.getItem(tongueKey) } catch { /* 브라우저 언어로 연다 */ }
  return browserTongue(saved, navigator.languages ?? [navigator.language])
}

function subscribe(listener: () => void) {
  const stored = () => { chosen = undefined; listener() }
  listeners.add(listener)
  addEventListener('storage', stored)
  return () => { listeners.delete(listener); removeEventListener('storage', stored) }
}

/** 참가자 서비스 화면 안에서만 바뀐다. 운영 화면과 멈춘 게임 화면은 한국어다. */
const Shown = createContext<Tongue>('ko')

export function TongueProvider({ children }: { children: ReactNode }) {
  const tongue = useSyncExternalStore(subscribe, read, () => 'ko' as Tongue)
  useEffect(() => {
    document.documentElement.lang = tongue
    return () => { document.documentElement.lang = 'ko' }
  }, [tongue])
  return <Shown.Provider value={tongue}>{children}</Shown.Provider>
}

export const useTongue = () => useContext(Shown)

/** 속성처럼 글자만 쓸 수 있는 자리의 문구. 값의 수는 고른 언어의 방식으로 적는다. */
export function useSay() {
  const tongue = useTongue()
  return (text: string, values?: Record<string, string | number>) => {
    const said = translate(tongue, text)
    return values ? fill(said, Object.fromEntries(Object.entries(values).map(([name, value]) => [name, typeof value === 'number' ? count(tongue, value) : value]))) : said
  }
}

/** 화면 문구. 굵은 글과 링크처럼 문장 안에 든 것은 `{NAME}` 자리에 값으로 넣는다. */
export function Say({ text, values }: { text: string; values?: Record<string, ReactNode> }) {
  const tongue = useTongue()
  const said = translate(tongue, text)
  if (!values) return said
  return parts(said).map((part, at) => <Fragment key={at}>{at % 2 ? typeof values[part] === 'number' ? count(tongue, values[part]) : values[part] : part}</Fragment>)
}

/** 한국 시각의 날짜, `time` 이면 시각까지 고른 언어의 방식으로 적는다. */
export function When({ iso, time }: { iso: string; time?: boolean }) {
  return <time dateTime={iso}>{moment(useTongue(), iso, time)}</time>
}

/** 창 제목. 서버의 metadata 는 한국어다. */
export function SayTitle({ text }: { text: string }) {
  const tongue = useTongue()
  useEffect(() => { document.title = translate(tongue, text) + ' · LocationQuest' }, [tongue, text])
  return null
}

/** 이름표가 있는 줄 묶음. 서버 화면이 속성의 글을 바꿀 때 쓴다. */
export function SayNav({ label, children }: { label: string; children: ReactNode }) {
  return <nav className="s-links" aria-label={useSay()(label)}>{children}</nav>
}

export function SayList({ label, children }: { label: string; children: ReactNode }) {
  return <ul className="rows filtered" tabIndex={0} aria-label={useSay()(label)}>{children}</ul>
}

/** 화면 하단의 언어 네 칸. */
export function TongueKeys() {
  const tongue = useTongue()
  const say = useSay()
  return <div className="s-tongues" role="group" aria-label={say('언어')}>
    {(Object.keys(tongueNames) as Tongue[]).map(value => <button key={value} type="button" lang={value} aria-pressed={value === tongue} onClick={() => {
      chosen = value
      try { localStorage.setItem(tongueKey, value) } catch { /* 이 탭에만 남긴다 */ }
      listeners.forEach(listener => listener())
    }}>{tongueNames[value]}</button>)}
  </div>
}

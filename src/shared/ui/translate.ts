// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
// 한국어 문장이 찾는 말이다. 사전에 없으면 한국어를 그대로 보인다.
import de from './copy/de'
import en from './copy/en'
import ja from './copy/ja'
import type { Tongue } from './tongue'

export const copy: Record<Exclude<Tongue, 'ko'>, Record<string, string>> = { en, ja, de }
const locales: Record<Tongue, string> = { ko: 'ko-KR', en: 'en-GB', ja: 'ja-JP', de: 'de-DE' }

export const translate = (tongue: Tongue, text: string) => tongue === 'ko' ? text : copy[tongue][text] ?? text
/** `{NAME}` 자리에서 나눈다. 홀수 번째 조각이 자리 이름이다. */
export const parts = (text: string) => text.split(/\{([A-Z][A-Z0-9]*)\}/u)
export const fill = (text: string, values: Record<string, string | number>) => parts(text).map((part, at) => at % 2 ? values[part] ?? `{${part}}` : part).join('')
export const count = (tongue: Tongue, value: number) => value.toLocaleString(locales[tongue])
/** 한국 시각의 날짜, `time` 이면 시각까지. */
export const moment = (tongue: Tongue, iso: string, time?: boolean) => new Intl.DateTimeFormat(locales[tongue],
  { dateStyle: 'medium', ...(time && { timeStyle: 'short' }), timeZone: 'Asia/Seoul' }).format(new Date(iso))

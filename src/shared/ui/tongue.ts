// 정본: [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
// 저장 키와 언어를 정하는 규칙은 게임의 game-map/src/shared/copy/tongue.js 와 같다.
export const tongueNames = { ko: '한국어', en: 'English', ja: '日本語', de: 'Deutsch' }
export type Tongue = keyof typeof tongueNames
export const tongueKey = 'lq-language'

/** 앞서 고른 언어, 없으면 브라우저 언어로 연다. 네 언어가 아니면 영어다. */
export function browserTongue(saved: string | null | undefined, languages: readonly string[]): Tongue {
  if (saved && Object.hasOwn(tongueNames, saved)) return saved as Tongue
  for (const name of languages) {
    const short = name.slice(0, 2).toLowerCase()
    if (Object.hasOwn(tongueNames, short)) return short as Tongue
  }
  return 'en'
}

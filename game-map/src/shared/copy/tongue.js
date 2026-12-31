// 정본: [네 언어](../../../../design/BATTLE-CANON.md#네-언어)
export const tongues = { ko: '한국어', en: 'English', ja: '日本語', de: 'Deutsch' };
export const key = 'lq-language';

/** 앞서 고른 언어, 없으면 브라우저 언어로 연다. 네 언어가 아니면 영어다. */
export function browserTongue(saved, languages) {
  if (Object.hasOwn(tongues, saved ?? '')) return saved;
  for (const name of languages) { const short = name.slice(0, 2).toLowerCase(); if (Object.hasOwn(tongues, short)) return short; }
  return 'en';
}
/** 전투가 열릴 언어. 문구를 받기 전에도 안다. */
export function battleTongue() {
  let saved;
  try { saved = localStorage.getItem(key); } catch { /* 브라우저 언어로 연다 */ }
  return browserTongue(saved, navigator.languages ?? [navigator.language ?? 'ko']);
}

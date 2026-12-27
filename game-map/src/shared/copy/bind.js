// 정본: [네 언어](../../../../design/BATTLE-CANON.md#네-언어)
import { language } from './index.js';

export const joiner = '\u2060';
const inside = /(\S)(?=\S)/gu;
/** 한국어를 낱말 사이에서만 줄바꿈하게 낱말 안의 글자를 폭 없는 이음 글자로 묶는다.
 * iOS 사파리의 `word-break: keep-all`은 '3,|500원'처럼 숫자 속 쉼표와 여는 괄호 뒤에서 줄을 끊는다(2026-12-24). */
export const bindWords = text => language() === 'ko' ? text.replace(inside, '$1' + joiner) : text;
/** `said` 뒤에 이어질 글. 낱말 중간에서 나뉘면 앞에도 이음 글자를 둔다. */
export const bindRest = (said, rest) => language() === 'ko' && /\S$/.test(said) && /^\S/.test(rest) ? joiner + bindWords(rest) : bindWords(rest);

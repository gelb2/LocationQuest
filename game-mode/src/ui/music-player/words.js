// 정본: [음악 플레이어](../../../README.md#음악-플레이어)
// 플레이어의 글과 이름. 언어를 바꾸면 다시 적는다.
import { sayBoth as word } from '../../../../game-map/src/shared/copy/index.js';

/** 화면의 글과 이름. 한국어를 표지로 남겨 언어를 바꿀 때 다시 적는다(shared/copy/index.js relabel). */
export const write = (element, text) => { element.dataset.both = ''; element.dataset.say = text; element.textContent = word(text); };
export const label = (element, text) => { element.dataset.both = ''; element.dataset.sayLabel = text; element.setAttribute('aria-label', word(text)); };
/** 마크업에 적는 이름. */
export const named = text => `aria-label="${word(text)}" data-say-label="${text}" data-both`;
/** 목록과 제목에 적는 곡 이름. 정해 둔 이름만 옮기고 곡에 붙은 제목은 그대로 둔다. */
export const titled = ({ own, kind, named, title }) => kind === 'playlist' ? word('YouTube 재생목록') + (named ? ' · ' + named : '')
  : own === 'youtube' ? named || word('YouTube 영상') : title === '음악 파일' ? word('음악 파일') : title;
export { word };

// 정본: [계절](../../../design/GRAPHICS-RENDERING-CANON.md#계절)
/** 지도에 보이는 날씨: `clear`, `cloudy`, `rain`. 주소의 `sky=` 로 고르고, 없으면 맑음이다. 계절(season.js)과 같은 꼴이다. */
export const weathers = ['clear', 'cloudy', 'rain'];
const asked = new URLSearchParams(globalThis.location?.search).get('sky');
let sky = weathers.includes(asked) ? asked : 'clear';
const listeners = new Set();

/** 지금 그릴 날씨. 전투는 늘 맑다. */
export const skyNow = () => globalThis.document?.body?.hasAttribute?.('data-battle') ? 'clear' : sky;

/** 날씨가 바뀔 때마다 `fn(sky)` 를 부른다. 그만 받는 함수를 돌려준다. */
export function onSky(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setSky(next) {
  if (!weathers.includes(next) || next === sky) return;
  sky = next;
  for (const fn of listeners) fn(next);
}

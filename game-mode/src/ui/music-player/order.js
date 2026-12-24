// 정본: [음악 플레이어](../../../README.md#음악-플레이어)
// 곡이 끝난 뒤의 이어 듣기 방식과 그 단추.
import { keep } from './keep.js';
import { MODE, modes, musicNext } from './values.js';

const icon = { all: '<path d="M7 7h10v3l4-4-4-4v3H5v6h2zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2z"/>', one: '<path d="M7 7h10v3l4-4-4-4v3H5v6h2zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2zm-4-2V9h-1l-2 1v1h1.5v4z"/>', once: '<path d="M4 6h13v2H4zm0 4h13v2H4zm0 4h8v2H4zm10 0v7l6-3.5z"/>' };

/** `brief` 는 고른 방식의 이름을 잠깐 적는다. */
export function playerOrder(modeKey, brief) {
  let mode = modes.some(([id]) => id === keep.get(MODE)) ? keep.get(MODE) : 'all';
  function setMode(id, tell) {
    mode = id; const label = modes.find(each => each[0] === id)[1];
    modeKey.querySelector('svg').innerHTML = icon[id]; modeKey.setAttribute('aria-label', '이어 듣기: ' + label);
    if (!tell) return;
    keep.set(MODE, id); brief(label);
  }
  return {
    draw: () => setMode(mode),
    turn: () => setMode(modes[(modes.findIndex(([id]) => id === mode) + 1) % modes.length][0], true),
    /** 같은 곡을 되풀이하는가. */
    again: () => mode === 'one',
    next: (track, count) => musicNext(mode, track, count),
    /** 틀 수 없는 곡을 건너뛸 때는 한 곡 반복이어도 다음 곡으로 간다. */
    past: (track, count) => musicNext(mode === 'one' ? 'all' : mode, track, count),
  };
}

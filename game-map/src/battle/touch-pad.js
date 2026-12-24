// 정본: [전투 단추](../../../design/BATTLE-CANON.md#전투-단추)
// 지도 전투의 조작 단추. 둘레의 호가 장전과 남은 미사일을 보이고, 전투는 단추의 속성과 호의 길이만 바꾼다.
import { icon } from '../shared/icons.js';

/** 호 하나는 단추 둘레를 `count` 로 나눈 칸이다. 둘레는 360으로 재고 칸 사이를 띈다. */
export const arcGap = 9;
const ring = (count, name) => {
  const part = 360 / count, long = part - arcGap;
  const arc = (kind, i) => `<circle class="${kind}" cx="50" cy="50" r="46" pathLength="360" stroke-dasharray="${long} 360" transform="rotate(${-90 + arcGap / 2 + part * i} 50 50)"/>`;
  return `<svg class="pad-ring ${name}" viewBox="0 0 100 100" aria-hidden="true">${['pad-track', 'pad-arc'].map(kind => Array.from({ length: count }, (_, i) => arc(kind, i)).join('')).join('')}</svg>`;
};

export const touchPad = `
    <button type="button" class="tbtn tbtn-main" data-touch="main" data-say-label="주포" aria-label="주포">${ring(3, 'pad-barrels')}${icon('main')}</button>
    <button type="button" class="tbtn" data-touch="pod" data-say-label="미사일" aria-label="미사일" aria-describedby="battle-missiles">${ring(4, 'pad-tubes')}${icon('missile')}${icon('off', 'pad-off')}<span id="battle-missiles"></span></button>
    <button type="button" class="tbtn" data-touch="target" data-say-label="표적" aria-label="표적" aria-disabled="true">${icon('target')}${icon('lock', 'pad-lock')}${icon('next', 'pad-next')}</button>
    <button type="button" class="tbtn tbtn-command" data-touch="command" data-say-label="명령" aria-label="명령">${icon('command')}</button>`;

/** 주포의 장전 호와 남은 미사일. 바뀐 값만 적는다. */
export function padState() {
  const main = document.querySelector('[data-touch=main]'), pod = document.querySelector('[data-touch=pod]');
  const missiles = document.getElementById('battle-missiles');
  const barrelArcs = main.querySelectorAll('.pad-arc'), tubeArcs = pod.querySelectorAll('.pad-arc');
  const shown = new Int8Array(barrelArcs.length + tubeArcs.length).fill(-1);
  let waiting, count = -1;
  // 열 칸으로 나눠 채운다. 다 차기 전에는 열이 되지 않는다.
  function fill(arcs, i, at, share) {
    const tenth = Math.max(0, Math.min(10, Math.floor(10 * share + 1e-6)));
    if (shown[at] === tenth) return tenth;
    shown[at] = tenth;
    arcs[i].setAttribute('stroke-dasharray', `${(360 / arcs.length - arcGap) * tenth / 10} 360`);
    return tenth;
  }
  return (barrels, gauge) => {
    let wait = false;
    for (let i = 0; i < barrelArcs.length; i++) wait = fill(barrelArcs, i, i, barrels[i].recoil > 0 ? Math.min(.99, 1 - barrels[i].recoil) : 1) < 10 || wait;
    if (waiting !== wait) main.toggleAttribute('data-wait', waiting = wait);
    for (let i = 0; i < tubeArcs.length; i++) fill(tubeArcs, i, barrelArcs.length + i, gauge - i);
    const ready = Math.floor(gauge + 1e-6);
    if (count === ready) return;
    missiles.textContent = count = ready;
    pod.toggleAttribute('data-empty', ready === 0);
    pod.setAttribute('aria-disabled', String(ready === 0));
  };
}

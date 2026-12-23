// 정본: [터치 단추 아이콘](../../../design/BATTLE-CANON.md#터치-단추-아이콘)
// 지도 전투의 조작 단추. 그림에는 상태를 겹칠 자리가 처음부터 있고, 전투는 단추의 속성만 바꾼다.
import { icon } from './icons.js';

export const touchPad = `
    <button type="button" class="tbtn tbtn-main" data-touch="main" data-say-label="주포" aria-label="주포">${icon('main')}<span class="pad-load"><i></i><i></i><i></i></span></button>
    <button type="button" class="tbtn" data-touch="pod" data-say-label="미사일" aria-label="미사일" aria-describedby="battle-missiles">${icon('missile')}${icon('off', 'pad-off')}<span id="battle-missiles"></span></button>
    <button type="button" class="tbtn" data-touch="target" data-say-label="표적" aria-label="표적" aria-disabled="true">${icon('target')}${icon('lock', 'pad-lock')}${icon('next', 'pad-next')}</button>
    <button type="button" class="tbtn tbtn-command" data-touch="command" data-say-label="명령" aria-label="명령">${icon('command')}</button>`;

/** 주포의 장전 막대와 남은 미사일. 바뀐 값만 적는다. */
export function padState() {
  const main = document.querySelector('[data-touch=main]'), pod = document.querySelector('[data-touch=pod]');
  const missiles = document.getElementById('battle-missiles'), bars = main.querySelectorAll('.pad-load i');
  const shown = new Int8Array(bars.length).fill(-1);
  let waiting, count = -1;
  return (barrels, ready) => {
    let wait = false;
    for (let i = 0; i < bars.length; i++) {
      // 열 칸으로 나눠 채운다. 다 차기 전에는 100이 되지 않는다.
      const tenth = Math.floor(10 * (1 - barrels[i].recoil));
      wait ||= tenth < 10;
      if (shown[i] === tenth) continue;
      shown[i] = tenth;
      bars[i].style.setProperty('--load', tenth / 10);
    }
    if (waiting !== wait) main.toggleAttribute('data-wait', waiting = wait);
    if (count === ready) return;
    missiles.textContent = count = ready;
    pod.toggleAttribute('data-empty', ready === 0);
    pod.setAttribute('aria-disabled', String(ready === 0));
  };
}

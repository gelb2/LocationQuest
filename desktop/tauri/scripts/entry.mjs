// 정본: [치트 검증판](../../../design/BATTLE-CANON.md#치트-검증판)
// 검사 대본이 여는 첫 주소와 페이지에 넣는 글. 어느 대본이든 첫 화면부터 연다. 스스로 투입을 누르지 않는 대본에는 함께 쓰는 입장(verification/cheat/home-entry.js)을 앞에 붙인다.
import { entryScript, homeAddress } from '../../../verification/cheat/home-entry.mjs';

/** 치트 전투를 열린 채로 받는 대본. 나머지는 probe.enter() 로 첫 화면의 단추를 누르거나 첫 화면에 머문다. */
export const entered = ['arsenal', 'moves'];
/** `__battle` 이 없는 측정판에서도 도는 대본. */
export const measured = ['explore', 'sandbox'];
/** 이 대본들이 재던 시각. 옛 주소의 `light=day` 가 가리키던 13:51이다. */
export const daylight = '13:51';

export const firstPage = (script, poses = false) => homeAddress() + (script === 'explore' || script === 'home' && poses ? '&measure=1' : '');

/** 브라우저 안에서 돈다. 대본이 도는 앞에 입장을 끼운다. 회차를 바꾸며 게임이 다시 연 전투에서는 단추를 누르지 않는다. */
export function enterFirst(clock) {
  const { run } = window.__probe, mark = 'probe-entered';
  window.__probe.run = work => run(async probe => {
    await probe.until('입장 허가', () => document.body?.hasAttribute('data-entry-ready'), 120);
    const home = ['/', '/game-map/home.html'].includes(location.pathname);
    if (!sessionStorage.getItem(mark)) {
      const entered = await window.lqEntry.run({ at: null, clock });
      if (!entered) return;
      await probe.tell('entered', entered);
      sessionStorage.setItem(mark, '1');
    } else if (home) throw new Error('다시 연 전투가 첫 화면으로 돌아왔습니다.');
    await work(probe);
  });
}

/** `code(이름)` 은 대본의 글, `ground` 는 탐색 대본에만 넣는 함수의 글이다. */
export const pageText = (script, code, ground) => [code('common'), ground ? `__probe.bareGround = ${ground};` : '', entered.includes(script) ? `${entryScript()}(${enterFirst})('${daylight}');` : '', code(script)].join('\n');

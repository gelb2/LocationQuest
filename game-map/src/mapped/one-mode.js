// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { touch } from '../world-real/picture-size.js';

/** 터치 기기는 2D 지도, 3D 지도, 전투를 한꺼번에 들고 있지 않는다. 전투는 다른 기기처럼 첫 화면의 로딩에서 준비한다. */
export const oneMode = () => touch;

/** 모드를 바꿀 때 페이지를 새로 열어 메모리를 모두 놓아야 하는 경우. `tiled` 는 지금 보는 지도가 3D 조각 지도인지다.
 * `outdated` 는 켜 둔 사이 새 판이 나온 것, `broken` 은 이 페이지에서 전투 준비가 실패했던 것, `closed` 는 이 탭이 전투를 준비하다 닫혔던 것이다. */
export const reopensFor = ({ touch, next, tiled, broken, closed, outdated }) =>
  Boolean(outdated || next && broken || touch && (closed || next && !tiled));

/** 터치 기기는 2D 지도를 3D 지도와 전투 위에 겹쳐 두지 않는다. */
export const reopensFor2d = ({ touch, battleReady }) => Boolean(touch && battleReady);

const preparing = 'lq:battle-preparing';

/** 전투를 준비하는 동안 탭에 표시를 남긴다. 메모리가 넘쳐 Safari가 탭을 닫으면 `pagehide` 없이, 그래픽 연결이 끊기면 `keep` 으로 표시가 남아 다음에는 새 페이지로 연다. */
export function preparationGuard(storage, page) {
  let closed = false, kept = false;
  try { closed = storage?.getItem(preparing) === '1'; } catch { /* 저장을 거부해도 지도는 연다. */ }
  const write = work => { try { work(); } catch { /* 저장을 거부해도 전투는 준비한다. */ } };
  return {
    get closed() { return closed; },
    /** 새로 연 페이지가 전투까지 준비했다. 남은 표시를 지우고, 그 뒤로는 이 페이지에서 모드를 바꾼다. */
    ready() { closed = false; write(() => storage.removeItem(preparing)); },
    /** 준비 중에 그래픽 연결이 끊겨 다시 열 때 표시를 남긴다. */
    keep() { kept = true; },
    async run(work) {
      kept = false;
      const clear = () => { if (!kept) write(() => storage.removeItem(preparing)); };
      write(() => storage.setItem(preparing, '1'));
      page.addEventListener('pagehide', clear);
      try { return await work(); }
      finally { page.removeEventListener('pagehide', clear); clear(); }
    },
  };
}

/** 세워 둔 3D 지도를 다시 켠다. 그동안 2D 지도에서 바꾼 시각의 빛을 먼저 넣는다. */
export function wake(renderer, light) {
  renderer.light(light);
  renderer.suspend(false);
}

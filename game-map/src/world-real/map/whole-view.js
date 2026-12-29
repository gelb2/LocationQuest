// 정본: [이어진 지도](../../../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import { whileLoading } from '../../shared/while-loading.js';
import { firstPicture } from './first-picture.js';

/** 탐색의 로딩 막을 걷기 전에 지금 카메라에 보이는 조각을 모두 세우고 보이지 않는 곳에 한 번 그린다.
 * 다 서 있으면 바로 끝나고, 기다릴 것이 있으면 나아갈 때마다 `waits` 에 남은 조각의 수를 주고, 다 그렸으면 -1 을 준 뒤 한 프레임을 보인다. `until` 로 그만두면 뒤이어 부른 쪽이 막을 이어받는다. */
export function wholeView({ world, renderer, cameras, flight, warm, veil, schedule, signal, mode }) {
  let turn = 0;
  return async (waits, until = signal, town) => {
    if (mode()?.now || flight.now || world.board) return;
    const { camera, target } = cameras;
    const mine = ++turn;
    veil(true);
    try {
      await whileLoading(async progress => {
        const waited = await world.prepareExploreView(camera, target, cameras.flying, schedule, left => {
          progress();
          waits?.(left);
        }, until, ...(town ? [town] : []));
        if (!waited) return;
        await firstPicture(renderer, world, camera);
        progress();
        await warm.uploads(progress);
        waits?.(-1);
        if (waits) await new Promise(requestAnimationFrame);
      }, until);
    } finally { if (mine === turn) veil(false); }
  };
}

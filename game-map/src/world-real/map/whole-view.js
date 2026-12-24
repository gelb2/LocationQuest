// 정본: [이어진 지도](../../../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import { whileLoading } from '../../shared/while-loading.js';
import { firstPicture } from './first-picture.js';

/** 탐색의 로딩 막을 걷기 전에 지금 카메라에 보이는 조각을 모두 세우고 보이지 않는 곳에 한 번 그린다.
 * 다 서 있으면 바로 끝나고, 기다릴 것이 있으면 `waits` 를 한 번 부른다. */
export function wholeView({ world, renderer, cameras, flight, warm, veil, schedule, signal, mode }) {
  return async waits => {
    if (mode()?.now || flight.now || world.board) return;
    const { camera, target } = cameras;
    let told = false;
    veil(true);
    try {
      await whileLoading(async progress => {
        const waited = await world.prepareExploreView(camera, target, cameras.flying, schedule, () => {
          progress();
          if (!told) waits?.();
          told = true;
        });
        if (!waited) return;
        await firstPicture(renderer, world, camera);
        progress();
        await warm.uploads(progress);
      }, signal);
    } finally { veil(false); }
  };
}

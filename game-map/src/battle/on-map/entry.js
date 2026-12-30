// 정본: [서비스 화면](../../../../design/UI-CANON.md#서비스-화면)
import { Vector3 } from 'three';
import { touch } from '../../world-real/picture-size.js';
import { previewStages } from '../../world-real/stage-pick.js';

/** 서울 비행으로 여는 첫 화면이 준비할 때 함께 싣는 전투. 작전 화면을 열면 볼 출발지도 미리 만든다.
 * 돌려주는 것은 비행 준비(world-real/map/flight-entry.js)가 정한 차례대로 부르는 함수다. */
export function battleRider({ world, tiles, prepare, session, spots, warmth, warm, loadOperation }) {
  const origin = new Vector3();
  let assets;
  return operationPromise => {
    const together = tiles.battleReady, start = together && spots.site();
    let operation;
    const wished = () => together && operation?.origin && spots.point(operation.origin, origin);
    return {
      phase: together ? 'battle' : 'map',
      spot: () => start && { x: start.at[0], z: start.at[1] },
      async load(progress) { [operation] = await Promise.all([operationPromise ?? loadOperation(), session.prepared || together && warmth.load(start, undefined, progress)]); },
      assets: phase => assets ??= session.prepared?.prepareEntry(phase),
      wish: () => [wished(), operation?.defaults],
      async draw(progress) {
        const { prepared } = session;
        if (!prepared) return;
        await world.prepareBattleDetails(prepared.view.tank, prepare, progress);
        if (operation?.origin) await world.prepareBattleDetails(spots.point(operation.origin, origin), prepare, progress);
        await world.prepareBattlePlans(prepared.camera, prepared.target, prepare, progress, wished());
        prepared.previewLights(true);
        try { await world.warmBattleScene(prepared.camera, warm.output, work => prepare(() => previewStages(prepared.camera, { battle: true, touch }, work)), false, progress); }
        finally { prepared.previewLights(false); }
      },
      drawn() { if (session.prepared) world.film.prepareBattle(); },
    };
  };
}

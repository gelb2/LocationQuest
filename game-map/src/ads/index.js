// 정본: [하늘 광고 매체](../../../SKY-ADS-CANON.md#하늘-광고-매체) · [지상 광고판 자리](../../../SKY-ADS-CANON.md#지상-광고판-자리)
// 지도의 광고: 하늘 광고(비행선·견인 플래카드)와 지상 광고판·전광판·트럭. 일반모드와 전투가 함께 쓴다. 지도(world-real/map/billboards.js)가 동적으로 읽는다.
import { adSheets } from './art.js';
import { exposureLog } from './exposure.js';
import { prepareGroundAds, siteFile } from './ground.js';
import { idPass } from './id-pass.js';
import { prepareSkyAds, skyFile } from './sky.js';

export { prepareSkyAds } from './sky.js';
export { prepareGroundAds } from './ground.js';
export { skyAdsEnabled } from './enabled.js';

/** 준비하다 만 광고를 장면에서 뺀다. */
function drop(scene, names) {
  for (const group of scene.children.filter(({ name }) => names.includes(name))) {
    group.removeFromParent();
    group.traverse(object => { object.geometry?.dispose(); if (object.isInstancedMesh) object.dispose(); });
  }
}

/**
 * 하늘 광고와 지상 광고판을 준비한다. 노출 판정 그리기와 노출 기록(탭 안)은 둘이 함께 쓴다.
 * 한쪽이 실패해도 다른 쪽은 연다. `world`: 이어진 지도(buildTileWorld의 결과). `places`: 서울의 광고판 자리를 쓰는가. `slice`: 일을 나눠 맡길 차례.
 */
export async function prepareAds({ renderer, scene, base, world, places = true, signal, slice }) {
  // 파일은 모두 한꺼번에 받기 시작한다. 실패는 그 파일을 쓰는 쪽이 아래에서 다룬다.
  const file = skyFile(base, signal), received = places ? siteFile(base, signal) : undefined;
  for (const early of [file, received]) early?.catch(() => {});
  // 그림은 하늘 광고와 지상 광고판이 함께 쓴다. 받지 못하면 광고를 열지 않는다.
  const sheets = await adSheets(renderer, base, { signal, slice });
  const id = idPass(renderer), log = exposureLog();
  let sky = null, ground = null;
  const dispose = () => { sky?.dispose(); ground?.dispose(); id.dispose(); sheets.userData.argos?.dispose(); sheets.dispose(); };
  const settle = async (names, make) => {
    try { return await make(); } catch (error) {
      drop(scene, names);
      if (signal?.aborted) throw error;
      console.error(error);
      return null;
    }
  };
  try {
    signal?.throwIfAborted();
    // 차례로 준비한다: 둘 다 셰이더를 미리 컴파일하며 판정 메쉬를 잠시 빌린다.
    sky = await settle(['Sky ads'], () => prepareSkyAds({ renderer, scene, base, world, sheets, signal, file, id, log }));
    signal?.throwIfAborted();
    ground = await settle(['Ground ads', 'Ad traffic'], () => prepareGroundAds({ renderer, scene, base, world, sheets, places, signal, received, id, log, slice }));
    signal?.throwIfAborted();
  } catch (error) {
    dispose();
    throw error;
  }
  return {
    sky, ground, log: log.entries,
    /** 그리기 전. 움직임 줄이기를 켠 화면에는 하늘 광고를 띄우지 않는다. `held`: 게임을 멈췄다. */
    update(now, camera, reduced, held) {
      if (reduced) sky?.hide(); else sky?.update(now, camera, held);
      ground?.update(now, camera, reduced || held);
    },
    /** 그린 뒤 노출 판정. */
    measure(now, camera, depthTexture) {
      sky?.measure(now, camera, depthTexture);
      ground?.measure(now, camera, depthTexture);
    },
    /** 일반모드와 전투가 바뀌었다. 앞 모드의 카메라 앞에 띄운 매체를 거두고, 세던 연속 시간을 처음으로 돌린다. 화면 위의 버튼과 패널도 바뀐다. */
    changeMode() { id.forget(); sky?.hide(); ground?.changeMode(); },
    /** 첫 화면의 비행이 시작됐다. 하늘의 매체를 거두고 광고판과 차의 광고를 숨긴다. 다음 `update` 가 다시 보인다. */
    rest() { id.forget(); sky?.hide(); ground?.rest(); },
    light(level) { ground?.light(level); },
    dispose,
  };
}

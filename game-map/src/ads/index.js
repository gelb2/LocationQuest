// 정본: [하늘 광고 매체](../../../SKY-ADS-CANON.md#하늘-광고-매체) · [지상 광고판 자리](../../../SKY-ADS-CANON.md#지상-광고판-자리)
// 지도의 광고: 하늘 광고(비행선·견인 플래카드)와 지상 광고판·전광판. 서울 지도에서 주소에 `ads=1`이 있거나 도시 설정의 `ads`가 true일 때만 불러온다(map.js가 동적으로 읽는다).
// 광주와 광고를 끈 서울은 켜는 조건(enabled.js)만 읽고 광고 모듈과 모형·그림·자리 파일은 받지 않는다.
import { adSheets } from './art.js';
import { exposureLog } from './exposure.js';
import { prepareGroundAds } from './ground.js';
import { idPass } from './id-pass.js';
import { prepareSkyAds } from './sky.js';

export { prepareSkyAds } from './sky.js';
export { prepareGroundAds } from './ground.js';
export { skyAdsEnabled } from './enabled.js';

/**
 * 하늘 광고와 지상 광고판을 준비한다. 노출 판정 그리기와 노출 기록(탭 안)은 둘이 함께 쓴다.
 * 한쪽이 실패해도 다른 쪽은 연다. `world`: 이어진 지도(buildTileWorld의 결과). `slice`: 일을 나눠 맡길 차례.
 */
export async function prepareAds({ renderer, scene, base, world, signal, slice }) {
  // 그림은 하늘 광고와 지상 광고판이 함께 쓴다. 받지 못하면 광고를 열지 않는다.
  const sheets = await adSheets(renderer, base, { signal, slice });
  signal?.throwIfAborted();
  const id = idPass(renderer), log = exposureLog();
  const settle = async make => { try { return await make(); } catch (error) { if (signal?.aborted) throw error; console.error(error); return null; } };
  // 차례로 준비한다: 둘 다 셰이더를 미리 컴파일하며 판정 메쉬를 잠시 빌린다.
  const sky = await settle(() => prepareSkyAds({ renderer, scene, base, world, sheets, signal, id, log }));
  const ground = await settle(() => prepareGroundAds({ renderer, scene, base, world, sheets, signal, id, log, slice }));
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
    /** 전투를 열거나 닫았다. 화면 위의 버튼과 패널이 바뀐다. */
    changeMode() { id.forget(); },
    light(level) { ground?.light(level); },
    dispose() { sky?.dispose(); ground?.dispose(); id.dispose(); sheets.dispose(); },
  };
}

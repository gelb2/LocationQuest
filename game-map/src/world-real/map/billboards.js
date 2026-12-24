// 정본: [하늘 광고와 지상 광고판](../../../../SKY-ADS-CANON.md#하늘-광고-매체)
import { skyAdsEnabled } from '../../ads/enabled.js';

/** 서울 지도의 하늘 광고와 지상 광고판. 켜졌을 때만 광고 모듈을 받아 모형·그림·자리·셰이더를 준비한다. 실패해도 지도는 연다. */
export function billboards({ renderer, world, tiles, view, signal, lifetime, prepare }) {
  let ads, glow = 0;
  return {
    wanted: tiles && !world.board && skyAdsEnabled(tiles.city, view),
    async open(ready) {
      try {
        const opened = await (await import('../../ads/index.js')).prepareAds({ renderer, scene: world.scene, base: import.meta.env.BASE_URL, world, signal, slice: prepare });
        lifetime.defer(() => opened.dispose());
        opened.light(glow);
        ads = opened;
        ready?.(ads.ground?.field);
      } catch (error) {
        if (signal?.aborted) throw error;
        console.error(error);
      }
    },
    get opened() { return ads; },
    /** 지상 광고판의 자리. */
    get field() { return ads?.ground?.field; },
    light(next) { glow = next; ads?.light(glow); },
    changeMode() { ads?.changeMode(); },
    update(now, camera, reduced, held) { ads?.update(now, camera, reduced, held); },
    measure(now, camera, depth) { ads?.measure(now, camera, depth); },
  };
}

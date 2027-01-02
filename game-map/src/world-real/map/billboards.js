// 정본: [하늘 광고와 지상 광고판](../../../../SKY-ADS-CANON.md#하늘-광고-매체)
import { skyAdsEnabled } from '../../ads/enabled.js';

const prepareAll = async options => (await import('../../ads/index.js')).prepareAds({ ...options, base: import.meta.env.BASE_URL });

/** 서울과 광주 지도의 하늘 광고, 광고판, 트럭 광고. 광주에는 서울의 광고판 자리를 쓰지 않는다.
 * 준비에 실패하거나 `limitMs` 를 넘기면 광고 없이 지도를 연다. `load` 는 광고 모듈을 받아 준비하는 함수다. */
export function billboards({ renderer, world, tiles, signal, lifetime, prepare, load = prepareAll, limitMs = 30_000 }) {
  const city = tiles?.city, places = skyAdsEnabled(city);
  let ads, glow = 0;
  return {
    wanted: Boolean(tiles) && !world.board && (places || city?.id === 'gwangju'),
    async open(ready) {
      signal?.throwIfAborted();
      const own = new AbortController(), stop = () => own.abort(signal.reason);
      const timer = setTimeout(() => own.abort(new Error('광고 준비가 늦어 광고 없이 지도를 엽니다.')), limitMs);
      signal?.addEventListener('abort', stop, { once: true });
      // 셰이더를 엮는 일은 끊을 수 없다. 기다리기만 그만두고, 늦게 끝난 광고는 ads/index.js 가 스스로 치운다.
      const halted = new Promise((_, reject) => { own.signal.addEventListener('abort', () => reject(own.signal.reason), { once: true }); });
      try {
        const opened = await Promise.race([load({ renderer, scene: world.scene, world, places, signal: own.signal, slice: prepare }), halted]);
        lifetime.defer(() => opened.dispose());
        opened.light(glow);
        ads = opened;
        ready?.(ads.ground?.field);
      } catch (error) {
        if (signal?.aborted) throw error;
        console.error(error);
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', stop);
      }
    },
    get opened() { return ads; },
    /** 지상 광고판의 자리. */
    get field() { return ads?.ground?.field; },
    light(next) { glow = next; ads?.light(glow); },
    changeMode() { ads?.changeMode(); },
    /** 첫 화면의 비행이 시작될 때 광고를 모두 숨기고 판정을 멈춘다. 다음 `update` 가 다시 보인다. */
    rest() { ads?.rest(); },
    update(now, camera, reduced, held) { ads?.update(now, camera, reduced, held); },
    /** 노출 판정. 집계를 쓰는 기능이 생길 때까지 부르지 않는다. 다시 켤 때는 picture.js 가 필름을 그린 뒤에 부른다. */
    measure(now, camera, depth) { ads?.measure(now, camera, depth); },
  };
}

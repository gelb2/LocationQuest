// 정본: [메모리와 끊김](../../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { fetchAgain } from '../../../../game-mode/src/fetch-again.js';
import { mapPacks } from '../../mapped/map-shelf.js';
import { waitWithShelf } from '../../mapped/shelf-wait.js';

/** 투입할 때 쓸 파일을 첫 로딩에서 모두 받는다. 단추를 누른 뒤에는 새로 받지 않는다. 받지 못해도 지도는 연다. */
export function battlePrefetch({ allowed, base, files, shelf, plan }) {
  const untilReady = waitWithShelf(shelf);
  let modules;
  /** 배경 소리는 첫 손짓에 켜진다. 그때 스크립트를 받거나 소리를 만들지 않게 로딩에서 끝낸다. */
  const ambience = () => import('../../sound/ambience-synth.js').then(module => module.prepareAmbience()).catch(console.error);
  /** 전투가 쓰는 스크립트를 모두 받는다. 못 받으면 투입할 때 다시 받는다. 개발 서버에는 파일 목록이 없다. */
  function battle(signal) {
    if (!allowed || import.meta.env.DEV) return undefined;
    return modules ??= untilReady(async progress => (await import('../../world-real/launch-files.js')).receiveModules(import.meta.env.BASE_URL, { signal, progress }), signal)
      .catch(error => { modules = undefined; if (!signal?.aborted) console.error(error); });
  }
  /** 기본 출발지와 앞길의 조각, 거기서 전투가 쓰는 파일. 출발지 묶음에 든 파일은 저장소에서 꺼낸다. */
  async function around(index, region, ready, signal) {
    const { launchTiles, receiveTiles } = await import('../../world-real/launch-files.js');
    const ids = launchTiles(index, region, ready), origin = index.regions[region], [x, z] = ready.defaults.snapped;
    const fetcher = (url, options) => fetchAgain(url, { ...options, fetcher: shelf.fetch });
    // 한쪽을 못 받아도 다른 쪽은 끝까지 받은 뒤에 막을 걷는다.
    const done = await untilReady(progress => Promise.allSettled([
      receiveTiles(base, index, ids, { signal, progress, fetcher }),
      (async () => {
        const [{ receiveSurroundings }, { loadBuildingSettings, publishedSettings }] = await Promise.all([import('../launch-surroundings.js'), import('../../mapped/building-settings.js')]);
        const settings = await loadBuildingSettings({ base, signal, fetcher, published: publishedSettings });
        await receiveSurroundings(base, { origin, aim: { x: x + index.grid.west - origin[0], z: z + origin[1] - index.grid.north }, ids, settings, signal, progress, fetcher });
      })(),
    ]), signal);
    const missed = done.find(({ status }) => status === 'rejected');
    if (missed) throw missed.reason;
  }
  return {
    ambience, battle,
    /** 첫 화면이 이미 모두 받았다. */
    done() { modules = Promise.resolve(); },
    /** 출발지 12곳의 조각을 묶음으로 받아 브라우저 저장소에 둔다. 묶음이 없는 개발 서버에서는 고를 때 받는다. */
    async starts(signal) {
      try {
        const { packs, known } = mapPacks(await files.index());
        await untilReady(() => shelf.receive(base, packs, { known, signal }), signal);
      } catch (error) { if (!signal.aborted) console.error(error); }
    },
    /** 터치 기기는 2D 지도에서 투입할 때 페이지를 새로 연다. 그 페이지가 쓸 파일을 2D 지도의 로딩에서 받아 둔다. 조각 목록이 없는 도시는 전투 스크립트만 받는다. */
    async launch(signal, region, seoul) {
      const tiles = async () => {
        const index = seoul && await files.index(), ready = index && await plan.ready(index, signal);
        if (ready) await around(index, region, ready, signal);
      };
      await Promise.all([tiles().catch(error => { if (!signal.aborted) console.error(error); }), battle(signal), ambience()]);
    },
  };
}

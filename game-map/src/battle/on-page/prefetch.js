// 정본: [메모리와 끊김](../../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { fetchAgain } from '../../../../game-mode/src/fetch-again.js';
import { isLocalApp, mapPacks } from '../../mapped/map-shelf.js';
import { waitWithShelf } from '../../mapped/shelf-wait.js';

/** 투입할 때 쓸 파일을 첫 로딩에서 모두 받는다. 단추를 누른 뒤에는 새로 받지 않는다. 받지 못해도 지도는 연다. */
export function battlePrefetch({ allowed, base, files, shelf, plan, intro }) {
  const untilReady = waitWithShelf(shelf);
  let modules, picked;
  /** 배경 소리는 첫 손짓에 켜진다. 그때 스크립트를 받거나 소리를 만들지 않게 로딩에서 끝낸다. */
  const ambience = () => import('../../sound/ambience-synth.js').then(module => module.prepareAmbience()).catch(console.error);
  /** 3D와 2D 지도, 전투가 쓰는 스크립트를 모두 받는다. 못 받으면 투입할 때 다시 받는다. 개발 서버에는 파일 목록이 없다. */
  function battle(signal) {
    if (!allowed) return undefined;
    return Promise.all([scripts(signal), intro?.receive(signal)]);
  }
  function scripts(signal) {
    // 로컬 앱 묶음(tauri://)은 Cache-Control: no-cache 이고 파일이 기기에 있어 150여 개 모듈을 미리 읽지 않는다.
    if (import.meta.env.DEV || isLocalApp()) return undefined;
    return modules ??= untilReady(async progress => (await import('../../world-real/launch-files.js')).receiveModules(import.meta.env.BASE_URL, { signal, progress }), signal)
      .catch(error => { modules = undefined; if (!signal?.aborted) console.error(error); });
  }
  /** 기본 출발지와 앞길의 조각, 거기서 전투가 쓰는 파일. 출발지 묶음에 든 파일은 저장소에서 꺼낸다. */
  async function around(index, region, ready, signal) {
    const { launchTiles, receiveTiles } = await import('../../world-real/launch-files.js');
    const ids = launchTiles(index, region, ready);
    const fetcher = (url, options) => fetchAgain(url, { ...options, fetcher: shelf.fetch });
    // 한쪽을 못 받아도 다른 쪽은 끝까지 받은 뒤에 막을 걷는다.
    const done = await untilReady(progress => Promise.allSettled([
      receiveTiles(base, index, ids, { signal, progress, fetcher }),
      (async () => {
        const [{ receiveSurroundings }, { loadBuildingSettings, publishedSettings }] = await Promise.all([import('../launch-surroundings.js'), import('../../mapped/building-settings.js')]);
        const settings = await loadBuildingSettings({ base, signal, fetcher, published: publishedSettings });
        await receiveSurroundings(base, { ids, settings, signal, progress, fetcher });
      })(),
    ]), signal);
    const missed = done.find(({ status }) => status === 'rejected');
    if (missed) throw missed.reason;
  }
  /** 운영 화면에서 더하거나 고친 코스의 출발지와 앞길 조각. 못 고르면 비워 두고, 그 조각은 달리며 받는다. */
  const chosen = (index, signal) => picked ??= import('./course-tiles.js').then(({ courseTiles }) => courseTiles(index, base, signal))
    .catch(error => { picked = undefined; if (!signal.aborted) console.error(error); return []; });
  const added = (ids, signal) => untilReady(() => shelf.more(base, ids, signal), signal);
  return {
    ambience, battle,
    /** 첫 화면은 구운 묶음을 비행이 이미 받고 있다. 그 뒤에 더한 코스의 조각을 받는다. */
    async courses(index, signal) {
      try { await added(await chosen(index, signal), signal); } catch (error) { if (!signal.aborted) console.error(error); }
    },
    /** 출발지 13곳의 조각을 묶음으로 받아 브라우저 저장소에 둔다. 묶음이 없는 개발 서버에서는 고를 때 받는다. */
    async starts(signal) {
      try {
        const index = await files.index(), { packs, known } = mapPacks(index), more = chosen(index, signal);
        await untilReady(() => shelf.receive(base, packs, { known, signal }), signal);
        await added(await more, signal);
      } catch (error) { if (!signal.aborted) console.error(error); }
    },
    /** 터치 기기는 2D 지도에서 투입할 때 페이지를 새로 연다. 그 페이지가 쓸 파일을 2D 지도의 로딩에서 받아 둔다. 조각 목록이 없는 도시는 전투 스크립트만 받는다. */
    async launch(signal, region, seoul) {
      // 로컬 앱 묶음(tauri://)은 Cache-Control: no-cache 이고 파일이 기기에 있어 2D 페이지에서 3D 파일을 미리 읽지 않는다.
      if (isLocalApp()) return;
      const tiles = async () => {
        const index = seoul && await files.index(), ready = index && await plan.ready(index, signal);
        if (ready) await around(index, region, ready, signal);
      };
      await Promise.all([tiles().catch(error => { if (!signal.aborted) console.error(error); }), battle(signal), ambience()]);
    },
  };
}

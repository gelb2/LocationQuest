// 정본: [메모리와 끊김](../../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { isLocalApp, mapPacks } from '../../mapped/map-shelf.js';
import { waitWithShelf } from '../../mapped/shelf-wait.js';

/** 전투 문서가 열리고 작전을 고르는 동안 투입할 파일을 받는다. */
export function battlePrefetch({ base, files, shelf, intro }) {
  const untilReady = waitWithShelf(shelf);
  let modules, picked;
  /** 전투와 3D 지도가 쓰는 스크립트와 투입 소리를 받는다. */
  function battle(signal) {
    return Promise.all([scripts(signal), intro?.receive(signal)]);
  }
  function scripts(signal) {
    // 로컬 앱 묶음(tauri://)은 Cache-Control: no-cache 이고 파일이 기기에 있어 150여 개 모듈을 미리 읽지 않는다.
    if (import.meta.env.DEV || isLocalApp()) return undefined;
    return modules ??= untilReady(async progress => (await import('../../world-real/launch-files.js')).receiveModules(import.meta.env.BASE_URL, { signal, progress }), signal)
      .catch(error => { modules = undefined; if (!signal?.aborted) console.error(error); });
  }
  /** 운영 화면에서 더하거나 고친 코스의 출발지와 앞길 조각. 못 고르면 비워 두고, 그 조각은 달리며 받는다. */
  const chosen = (index, signal) => picked ??= import('./course-tiles.js').then(({ courseTiles }) => courseTiles(index, base, signal))
    .catch(error => { picked = undefined; if (!signal.aborted) console.error(error); return []; });
  const added = (ids, signal) => untilReady(() => shelf.more(base, ids, signal), signal);
  return {
    battle,
    /** 작전의 출발점과 앞길에 쓰는 조각을 받는다. */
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
  };
}

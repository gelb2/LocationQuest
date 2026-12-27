// 정본: [서울 관광코스](../../../../QUEST-COURSE-CANON.md#서울-관광코스)
// 관광코스 편집 화면의 지도(editor=tours)만 여는 작업 스레드. 게임이 로딩에서 받는 목록은 이름에 `-worker-` 가 든 파일을 담으므로(vite.config.js) 그 이름을 쓰지 않는다.
import { fetchAgain } from '../../../../game-mode/src/fetch-again.js';
import { courseLegs, walkScene } from '../../mapped/course-legs.js';
import { readJson } from '../../mapped/load-scene.js';
import { loadTile, tileNames, tileScene } from '../../mapped/load-tiles.js';
import { tileFrame } from '../../mapped/tile-index.js';
import { withViaducts } from '../../mapped/viaducts.js';

/** 들고 있는 조각. 넘으면 먼저 받은 것부터 놓는다. */
const most = 40;

/** `decks` 는 조각마다의 고가와 다리다. 큰 자료라 지도 페이지가 받아 둔 것을 넘겨받는다. */
function open({ base, index, decks }) {
  const names = tileNames(base, index), kept = new Map();
  async function read(id) {
    const { bytes } = await names(id, entry => loadTile(base, { tiles: { [id]: entry } }, id, { fetcher: fetchAgain }));
    return walkScene(withViaducts(tileScene(index, id, Object.fromEntries(Object.entries(bytes).map(([name, layer]) => [name, readJson(layer)]))), decks[id]));
  }
  function sceneOf(id) {
    const found = kept.get(id) ?? read(id).catch(error => { kept.delete(id); throw error; });
    kept.delete(id); kept.set(id, found);
    return found;
  }
  // 길을 미리 만드는 도구와 같은 틀에서 잰다.
  const legs = courseLegs(tileFrame(index, 'jongno'), sceneOf);
  return {
    ...legs,
    trim() { for (const id of kept.keys()) { if (kept.size <= most) break; kept.delete(id); } },
  };
}

let legs, line = Promise.resolve();
async function answer({ seq, spot, leg }) {
  let found;
  try { found = spot ? await legs.stand(spot) : await legs.leg(...leg); } catch (error) { console.error(error); found = { reason: 'lost' }; }
  legs.trim();
  postMessage({ seq, found });
}
// 한 번에 하나씩 찾는다. 칸 판 둘을 함께 들지 않는다.
onmessage = ({ data }) => {
  if (data.base !== undefined) legs = open(data);
  else line = line.then(() => answer(data));
};

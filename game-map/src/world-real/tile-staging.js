// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { landingTiles } from './flyover.js';
import { outOfReach, streamRequests } from './tile-stream.js';

/** 지도가 가려져 그릴 것이 없을 때 한 번에 짓는 시간과 쉬는 틈(ms). veil: 로딩 막이 덮었다. panel: 작전 화면이 덮었다. calm: 움직이는 오프닝이 덮었다. */
const paces = { veil: { work: 12, rest: 1 }, panel: { work: 8, rest: 8 }, calm: { work: 3, rest: 16 } }, seen = { work: 5, rest: 45 };
/** 지도가 가려진 채 첫 시야를 지을 때. 움직이는 오프닝(`calm`)은 매 화면 갱신마다 짧게 짓고, 멈춘 막은 5ms씩 짓고 자리를 내준다. */
const opening = { work: 5, rest: 1 }, calmOpening = { work: 3 };
const rest = ms => new Promise(resolve => setTimeout(resolve, ms));

/** 전투가 시작할 자리의 조각을 미리 받아 짓는다. 짓는 자리와 붙들어 둔 조각의 이름을 혼자 갖는다.
 * `eye` 는 지금 보는 자리, `reach` 는 짓는 거리, `fetching` 은 함께 받는 수다. `direct` 는 전투로 바로 연 지도인지다.
 * `ground` 는 조각 지도가 맡는 일이다. far: 먼 땅을 그 자리에 맞춘다 / details·plans: 거리 소품과 고운 평면도 / renew: 짓지 못한 조각을 처음부터 받게 한다. */
export function tileStaging({ index, frame, tiles, slots, eye, reach, fetching, direct, gaze, signal, closed, ground }) {
  const { open, close, renew, requestTile, grow, arrive, queuePieces, busy } = ground;
  let at, turn = 0, ids = [], viewing = false, owner;
  const around = point => frame.around(point.x, point.z, reach).map(({ id }) => id);
  /** 한 번 받고 짓는다. 다 된 조각의 수를 돌려준다. */
  function work(wanted, target, pace) {
    streamRequests(tiles, wanted, fetching, open, requestTile);
    queuePieces();
    grow(performance.now() + (pace?.work ?? (direct ? 5 : 2)), true, true);
    arrive();
    queuePieces();
    let ready = 0;
    for (const id of wanted) {
      const tile = tiles.get(id);
      if (outOfReach(tile) || tile?.broken && id === frame.at(target.x, target.z)) throw new Error('전투 지도를 열 수 없습니다. ' + id);
      // 자료를 읽지 못한 둘레의 조각은 먼 땅이 대신한다. 더 기다려도 오지 않는다.
      if (tile?.broken) ready++;
      else if (tile?.planned && tile.state === 'built' && !tile.arriving && !busy(tile, gaze.inView(tile))) ready++;
    }
    return ready;
  }
  /** 칸이 없으면 보는 자리에서 가장 먼 조각을 놓고 연다. 모두 가까워도 하나는 놓는다. 놓지 않으면 출발지가 끝내 열리지 않는다. */
  function openAt(id) {
    if (tiles.has(id) || open(id)) return;
    let farthest, distance = -1;
    for (const tile of tiles.values()) {
      if (ids.includes(tile.id)) continue;
      const away = Math.hypot(tile.offset[0] - eye.x, tile.offset[1] - eye.z);
      if (away > distance) { farthest = tile; distance = away; }
    }
    if (farthest) { close(farthest); open(id); }
  }
  return {
    /** 지금 짓는 출발지. */
    get at() { return at; },
    /** 붙들어 둔 조각. */
    get ids() { return ids; },
    /** 첫 카메라의 둘레를 짓는 중이다. */
    get viewing() { return viewing; },
    /** 가려진 지도의 첫 시야를 여기서 짓는 중이다. 화면 갱신은 그동안 조각을 짓지 않는다. 그만두거나 막이 걷히면 다음 몫을 기다리지 않고 바로 돌려준다. */
    get owning() { return Boolean(owner && !closed() && !owner.until?.aborted && owner.covered()); },
    /** 준비만 하고 탐색에 머무르면 출발지 조각을 더 붙들지 않는다. */
    release() { if (ids.length) ids = []; },
    /** 로딩 막 뒤에서 전투 코드와 소리를 준비하는 동안 첫 시야의 조각을 받아 짓는다. 카메라가 정해지면 `view` 가 나머지를 마친다. */
    async grow([x, z], until) {
      const wanted = ids = landingTiles(index, around(eye), around({ x, z }), slots.length);
      const settled = tile => tile?.broken || outOfReach(tile) || tile?.planned && tile.state === 'built' && !tile.arriving && !busy(tile, false);
      while (!until.aborted && !closed() && !wanted.every(id => settled(tiles.get(id)))) {
        streamRequests(tiles, wanted, fetching, open, requestTile);
        grow(performance.now() + 8, true, true);
        arrive();
        await new Promise(resolve => setTimeout(resolve, 4));
      }
      if (!until.aborted) performance.mark('전투 첫 시야 조각 미리 준비');
    },
    /** 직접 진입과 복구 때 첫 카메라의 통상 범위만 같은 순서·슬롯으로 마저 올린다. `covered()` 는 지금 지도를 덮은 것(`veil`, `panel`)이고 지도가 보이면 비어 있다. 짓는 도중에 막을 덮을 수 있어 몫마다 묻는다. */
    async view(camera, target, schedule, progress, tank = target, until = signal, covered = () => undefined) {
      await ground.far();
      ids = landingTiles(index, around(eye), around(target), slots.length);
      const wanted = ids, ahead = gaze.through(camera);
      const choosing = covered.choosing?.() && covered.choosing;
      const center = choosing && frame.at(target.x, target.z);
      let first;
      // 탐색이 받기를 그만둔 둘레의 조각은 처음부터 다시 받는다. 두면 다시 받을 차례가 오기 전에 투입이 실패한다.
      for (const id of wanted) if (outOfReach(tiles.get(id))) renew(id);
      viewing = direct;
      const own = { until, covered }, free = () => { if (owner === own) owner = undefined; };
      try {
        let completed = 0;
        while (completed < wanted.length) {
          until?.throwIfAborted();
          if (closed()) throw new DOMException('지도 준비 중단', 'AbortError');
          owner = own;
          const cover = covered();
          const count = await schedule(() => ahead(() => {
            const ready = work(wanted, target, cover === 'calm' ? calmOpening : cover && opening);
            // 둘레를 더 기다려야 하는 동안에만, 다 지어 이미 올린 중심 한 장의 계산을 먼저 맡긴다.
            if (!first && ready < wanted.length && until && !until.aborted && choosing && choosing() && wanted.includes(center)) {
              const tile = tiles.get(center);
              if (tile?.planned && tile.state === 'built' && !tile.arriving && !busy(tile, gaze.inView(tile))) {
                first = ground.firstPlan(camera, target, tile, until, () => choosing() && tiles.get(center) === tile);
              }
            }
            return ready;
          }));
          if (count > completed) progress();
          completed = count;
          if (completed === wanted.length) break;
          const nextCover = covered();
          if (nextCover && nextCover !== 'calm') await rest(opening.rest);
          else await new Promise(requestAnimationFrame);
        }
        free(); // 소품과 평면도는 조각을 짓지 않는다. 그동안 나머지 조각은 화면 갱신이 다시 짓는다.
        performance.mark('전투 둘레 조각 준비');
        await ground.details(tank, schedule, progress);
        performance.mark('전투 소품 준비');
        if (first) until.throwIfAborted();
        await ground.plans(camera, target, schedule, progress, undefined, first);
        performance.mark('전투 평면도 준비');
        return tiles.get(frame.at(target.x, target.z));
      } catch (error) {
        ids = [];
        throw error;
      } finally { first?.cancel(); free(); viewing = false; }
    },
    /** 전차가 설 조각 하나를 연다. `covered()` 는 `view` 와 같다. */
    async stand([x, z], progress, until = signal, covered = () => undefined) {
      const id = at = frame.at(x, z), own = ++turn;
      // 다른 출발지를 고르면 앞자리의 둘레는 더 붙들지 않는다.
      if (!ids.includes(id)) ids = [];
      renew(id);
      try {
        while (!tiles.get(id)?.buildingAt || busy(tiles.get(id))) {
          until?.throwIfAborted();
          openAt(id);
          const tile = tiles.get(id);
          if (outOfReach(tile) || tile?.broken || !index.tiles[id]) throw new Error('전투 시작 자리를 열 수 없습니다.');
          if (tile?.state === 'failed') streamRequests(tiles, [id], fetching, open, requestTile);
          progress(tile?.terrainAt ? .55 : .3);
          const cover = covered(), pace = paces[cover] ?? seen;
          grow(performance.now() + pace.work, true, pace !== seen);
          if (cover === 'calm' && typeof requestAnimationFrame === 'function') await new Promise(requestAnimationFrame);
          else await rest(pace.rest);
        }
      } finally { if (own === turn) at = undefined; } // 늦게 끝난 앞자리는 뒤에 고른 출발지를 놓지 않는다.
    },
  };
}

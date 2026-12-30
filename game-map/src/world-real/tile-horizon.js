// 정본: [메모리와 끊김](../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { coversFar, farCells } from './tile-stream.js';

// 첫 화면은 겨눈 곳에서 이 거리까지 조각을 그린다. 화면의 가장 먼 모서리가 이 안에 있다.
export const flightReach = 1800;

/** 지도 한 장이 차지한 자리와 안개의 끝. 두 모드는 각자 그리는 거리의 최솟값과 최댓값을 건넨다. */
export function tileHorizon(frame, tiles) {
  const { half } = frame;
  /** 안개가 다 덮는 끝. 땅에서 볼 때와, 먼 땅이 와서 조각 밖을 메우는 동안에는 `reach.far` 다(shared/draw-rules.js).
   * 먼 땅이 아직 없는데 위에서 볼 때(`bare`)만 보는 곳 둘레에 조각이 다 선 데까지 늘어나고 `reach.longest` 를 넘지 않는다. */
  function reachAt(target, bare, { far: shortest, longest }) {
    let end = bare ? longest : shortest;
    if (end > shortest) for (const { id, away } of frame.around(target.x, target.z, longest + 1)) if (tiles.get(id)?.state !== 'built') end = Math.min(end, away);
    return Math.max(shortest, end);
  }

  /** 조각의 지면이 보인 장부터 그 자리의 먼 땅과 건물을 뺀다. 도시 밖에는 계속 먼 땅을 그린다. */
  const cellView = { cells: 0, corner: [0, 0] }, wallView = { cells: 0, corner: cellView.corner }, result = { cells: 0, wallCells: 0, corner: cellView.corner };
  const cellStands = (x, z) => coversFar(tiles.get(frame.at(x, z)));
  const wallStands = (x, z) => { const tile = tiles.get(frame.at(x, z)); return coversFar(tile) && !tile?.deferredBuildings; };
  function builtCells(target) {
    const [mx, mz] = frame.middle(frame.at(target.x, target.z));
    cellView.corner[0] = mx - half - 2 * frame.size;
    cellView.corner[1] = mz - half - 2 * frame.size;
    result.cells = farCells(cellView, frame.size, cellStands).cells;
    result.wallCells = farCells(wallView, frame.size, wallStands).cells;
    return result;
  }

  /** 첫 화면이 그리는 거리 안의 조각인가. 내려가는 동안 뒤로 벗어난 조각은 숨고, 숨은 조각부터 칸을 내준다. */
  const inFlightReach = (tile, { x, z }) => Math.abs(tile.offset[0] - x) < flightReach + half && Math.abs(tile.offset[1] - z) < flightReach + half;
  return { reachAt, builtCells, inFlightReach };
}

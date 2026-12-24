// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
import { battleStart } from '../entry.js';
import { operationStart, roadGrid } from '../operation-plan.js';

/** 전차를 내려놓을 자리. 작전의 좌표를 지금 연 지도의 좌표로 바꾼다. */
export function battleSpots(tiles, frame) {
  /** 정한 자리가 없을 때 가까운 구역의 출발 자리. */
  const site = center => battleStart(frame, { ...tiles, center });
  const planned = operation => operationStart(operation, tiles.index, tiles.region);
  return {
    site, planned,
    /** 작전 화면의 좌표를 `into`에 적는다. */
    point(at, into) {
      const [dx, dz] = roadGrid(tiles.index, tiles.region);
      return into.set(at[0] + dx, 0, at[1] + dz);
    },
    /** 전투로 바로 연 지도의 첫 자리. 이어서 여는 전투는 남긴 자리에서 시작한다. */
    first() {
      if (!tiles.battle) return;
      const start = tiles.recovery?.start ?? (tiles.operation ? planned(tiles.operation) : site(tiles.at));
      if (!tiles.recovery?.start || tiles.recovery.region === tiles.region) return start;
      const [dx, dz] = frame.shift(tiles.recovery.region), [x, z] = start.at;
      return { ...start, at: [x + dx, z + dz] };
    },
  };
}

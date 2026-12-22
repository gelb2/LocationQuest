// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
import { Vector2 } from 'three';
import { ReusePool } from '../../../game-mode/src/reuse-pool.js';
import { ownership } from '../world-real/geometry.js';

// 절단면을 동기로 조립하는 동안에만 쓴다. 조립이 끝나면 좌표는 정점 배열에 복사돼 있다.
const points = new ReusePool(16384, () => new Vector2());
export const cutPointCounts = () => points.counts();

export function withCutPoints(run) {
  const { on, id, cutPoints } = ownership;
  ownership.on = false;
  ownership.cutPoints = points;
  try { return run(); }
  finally {
    ownership.on = on;
    ownership.id = id;
    ownership.cutPoints = cutPoints;
    if (!cutPoints) points.clear();
  }
}

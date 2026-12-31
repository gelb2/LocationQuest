// 정본: [들이받기와 무너짐](../../../design/BATTLE-CANON.md#들이받기와-무너짐)
// 건물 윤곽에서 자리를 뽑는다. 벽의 둘레와 넓이는 건물 기록에 한 번만 적는다. 상태는 없다.
import { containsPoint } from '../mapped/polygon-coverage.js';
import { turned } from './building-record.js';

/** 먼지와 조각의 자리·크기·빠르기를 뽑는 난수. */
export const r = Math.random;
export const spread = n => (r() - .5) * n, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// 부르는 곳은 받은 배열을 바로 풀어 읽는다. 배열은 하나를 계속 쓴다.
const onEdge = [0, 0, 0, 0], inside = [0, 0];
const outlines = new WeakMap();
function outline(ring) {
  let saved = outlines.get(ring);
  if (saved) return saved;
  const edges = [];
  let round = 0;
  for (let i = 1; i < ring.length; i++) {
    const [ax, az] = ring[i - 1], [bx, bz] = ring[i];
    const dx = bx - ax, dz = bz - az, length = Math.hypot(dx, dz), divisor = length || 1;
    round += length;
    edges.push({ ax, az, dx, dz, length, end: round, nx: dz / divisor, nz: -dx / divisor });
  }
  saved = { edges, round };
  outlines.set(ring, saved);
  return saved;
}
/** 윤곽선 위의 한 점과 바깥 방향. 변의 길이만큼 자주 뽑힌다. */
export function edge(b) {
  const { edges, round } = outline(b.ring);
  if (b.round !== round) b.round = round;
  const want = r() * round;
  let found = 0;
  while (found < edges.length - 1 && edges[found].end < want) found++;
  const { ax, az, dx, dz, nx, nz } = edges[found], t = r();
  onEdge[0] = ax + dx * t; onEdge[1] = az + dz * t; onEdge[2] = nx; onEdge[3] = nz;
  return onEdge;
}
/** 윤곽 안의 한 점. */
export const within = b => {
  for (let i = 0; i < 6; i++) { const at = turned(b, spread(b.w), spread(b.d)); if (containsPoint(b, at)) return at; }
  inside[0] = b.x; inside[1] = b.z;
  return inside;
};
export const wallOf = b => { if (!b.round) edge(b); return b.round * b.h; };
export const footing = b => Math.max(40, b.w * b.d), puffOf = b => Math.min(19, 5.5 + Math.sqrt(footing(b)) * .22);
/** 둘레를 빈틈없이 돈다. 간격마다 자리를 흩뜨려 한 줄로 보이지 않게 한다. */
export function around(b, gap, each) {
  for (const { ax, az, dx, dz, length, nx, nz } of outline(b.ring).edges) {
    // 곱한 뒤 나누는 차례를 지켜 반올림도 같다.
    for (let u = gap * r(); u < length; u += gap * (.6 + r() * .8)) each(ax + dx * u / length, az + dz * u / length, nx, nz);
  }
}

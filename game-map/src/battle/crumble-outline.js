// 정본: [들이받기와 무너짐](../../../design/BATTLE-CANON.md#들이받기와-무너짐)
// 건물 윤곽에서 자리를 뽑는다. 벽의 둘레와 넓이는 건물 기록에 한 번만 적는다. 상태는 없다.
import { containsPoint } from '../mapped/polygon-coverage.js';
import { turned } from './building-record.js';

/** 먼지와 조각의 자리·크기·빠르기를 뽑는 난수. */
export const r = Math.random;
export const spread = n => (r() - .5) * n, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// 부르는 곳은 받은 배열을 바로 풀어 읽는다. 배열은 하나를 계속 쓴다.
const onEdge = [0, 0, 0, 0], inside = [0, 0];
/** 윤곽선 위의 한 점과 바깥 방향. 변의 길이만큼 자주 뽑힌다. */
export function edge(b) {
  if (!b.edges) { let sum = 0; b.edges = b.ring.slice(1).map((p, i) => [sum += Math.hypot(p[0] - b.ring[i][0], p[1] - b.ring[i][1]), i]); b.round = sum; }
  const want = r() * b.round, { edges } = b;
  let found = 0;
  while (found < edges.length - 1 && edges[found][0] < want) found++;
  const i = edges[found][1], ax = b.ring[i][0], az = b.ring[i][1], bx = b.ring[i + 1][0], bz = b.ring[i + 1][1], t = r(), length = Math.hypot(bx - ax, bz - az) || 1;
  onEdge[0] = ax + (bx - ax) * t; onEdge[1] = az + (bz - az) * t; onEdge[2] = (bz - az) / length; onEdge[3] = -(bx - ax) / length;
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
  for (let i = 1; i < b.ring.length; i++) {
    const [ax, az] = b.ring[i - 1], [bx, bz] = b.ring[i], length = Math.hypot(bx - ax, bz - az);
    for (let u = gap * r(); u < length; u += gap * (.6 + r() * .8)) each(ax + (bx - ax) * u / length, az + (bz - az) * u / length, (bz - az) / length, -(bx - ax) / length);
  }
}

// 정본: [고가도로와 다리](../../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
/** 다리의 길이 방향으로 `s`, 오른쪽으로 `off` m 떨어진 자리를 찾는 함수. `origin`은 조각 가운데의 자리다. */
export const along = ({ from: [x, z], way: [ux, uz] }, [ox, oz] = [0, 0]) => (s, off) => [x + ox + ux * s - uz * off, z + oz + uz * s + ux * off];
/** 점의 길이 방향과 오른쪽 거리. */
export const measure = ({ from: [x, z], way: [ux, uz] }, [ox, oz] = [0, 0]) => ([px, pz]) => { const dx = px - ox - x, dz = pz - oz - z; return [dx * ux + dz * uz, dz * ux - dx * uz]; };
/** 거리 → 값의 꺾은선. [[거리, 값], …] */
export function lineValue(rows, s) {
  if (s <= rows[0][0]) return rows[0][1];
  for (let i = 1; i < rows.length; i++) if (s <= rows[i][0]) { const [a, u] = rows[i - 1], [b, v] = rows[i]; return u + (v - u) * (s - a) / (b - a); }
  return rows.at(-1)[1];
}

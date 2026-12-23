// 정본: [지형 데이터와 렌더러 인계 · 블록 골목](../../../design/TERRAIN-DATA-CANON.md#블록-골목)
import lanes from './lane-paving.json' with { type: 'json' };

/** 조각 id에 적힌 블록 골목. 없으면 undefined. */
export const lanePavingOf = id => lanes[id];

/** 중심선 양옆으로 width의 반씩 벌린 닫힌 윤곽. */
export function ribbon(line, width) {
  const normals = line.slice(1).map(([x, z], i) => { const [a, b] = line[i], length = Math.hypot(x - a, z - b); return [(b - z) / length, (x - a) / length]; });
  const side = sign => line.map(([x, z], i) => {
    const [p, q] = [normals[Math.max(0, i - 1)], normals[Math.min(i, normals.length - 1)]], scale = sign * width / 2 / (1 + p[0] * q[0] + p[1] * q[1]);
    return [x + (p[0] + q[0]) * scale, z + (p[1] + q[1]) * scale].map(v => Math.round(v * 100) / 100);
  });
  const left = side(1);
  return [...left, ...side(-1).reverse(), left[0]];
}

/** 적힌 길의 노면 표시를 지우고 블록 포장으로 표시한다. 중심선, 폭 값, 길 종류는 그대로다. 두 번 걸어도 결과가 같다. */
export function withLanePaving(data, laid) {
  if (!laid) return data;
  for (const road of data.mobility.roads) {
    const lane = laid[road.id];
    if (!lane) continue;
    road.block = true;
    road.markings = [];
    if (lane.ringWidthM) { road.ring = ribbon(road.centerlines[0], lane.ringWidthM); road.holes = []; }
  }
  return data;
}

// 지도 조각의 땅 높이와 길 폭(있을 때만). 없으면 null을 돌려주고 규칙은 그 항목을 0으로 둔다.
import { distanceToPolygon } from './geometry.mjs';
import { fileHash, readJson } from './io.mjs';
import { layerFile } from './paths.mjs';

const ROAD_WIDE_M = 12;
const ROAD_REACH_M = 10;

export function loadGround(tile, inputs) {
  const out = { sample: null, roads: [] };
  const elevation = layerFile(tile, 'elevation');
  if (elevation) {
    const grid = readJson(elevation).data;
    inputs[`map/${tile}/elevation`] = fileHash(elevation);
    out.sample = (x, z) => {
      const u = Math.max(0, Math.min(grid.cols - 1, (x - grid.origin[0]) / grid.pitch));
      const v = Math.max(0, Math.min(grid.rows - 1, (z - grid.origin[1]) / grid.pitch));
      const c = Math.min(grid.cols - 2, Math.floor(u)), r = Math.min(grid.rows - 2, Math.floor(v));
      const o = r * grid.cols + c, a = u - c, b = v - r, h = grid.heights;
      return a + b <= 1 ? h[o] + a * (h[o + 1] - h[o]) + b * (h[o + grid.cols] - h[o]) : h[o + grid.cols + 1] + (1 - a) * (h[o + grid.cols] - h[o + grid.cols + 1]) + (1 - b) * (h[o + 1] - h[o + grid.cols + 1]);
    };
  }
  const mobility = layerFile(tile, 'mobility');
  if (mobility) {
    inputs[`map/${tile}/mobility`] = fileHash(mobility);
    for (const road of readJson(mobility).data.roads ?? []) {
      if ((road.widthM ?? 0) < ROAD_WIDE_M || !road.ring?.length) continue;
      const xs = road.ring.map((p) => p[0]), zs = road.ring.map((p) => p[1]);
      out.roads.push({ ring: road.ring, box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] });
    }
  }
  return out;
}

/** 폭 12m 이상인 길의 10m 안인가(7.3의 길계수). 길 자료가 없으면 null. */
export function nearWideRoad(ground, parts) {
  if (!ground.roads.length) return null;
  const points = parts.flatMap((ring) => ring);
  for (const road of ground.roads) {
    const [x0, z0, x1, z1] = road.box;
    if (points.every(([x, z]) => x < x0 - ROAD_REACH_M || x > x1 + ROAD_REACH_M || z < z0 - ROAD_REACH_M || z > z1 + ROAD_REACH_M)) continue;
    if (points.some((p) => distanceToPolygon(p, road.ring) <= ROAD_REACH_M)) return true;
  }
  return false;
}

/** 윤곽 꼭짓점 땅 높이의 최고와 최저의 차. 땅 자료가 없으면 null. */
export function groundDrop(ground, parts) {
  if (!ground.sample) return null;
  const values = parts.flatMap((ring) => ring).map(([x, z]) => ground.sample(x, z));
  return values.length ? Math.max(...values) - Math.min(...values) : null;
}

/** 입구 자리의 땅이 윤곽의 가장 높은 땅보다 낮은 만큼(바닥이 높은 쪽에 맞춰 앉는다고 보고 계단으로 메운다). 땅 자료가 없으면 null. */
export function entranceRise(ground, parts, point) {
  if (!ground.sample || !point) return null;
  const top = Math.max(...parts.flatMap((ring) => ring).map(([x, z]) => ground.sample(x, z)));
  return Math.max(0, top - ground.sample(point[0], point[1]));
}

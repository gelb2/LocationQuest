// 정본: [지상 광고판 자리](../../../SKY-ADS-CANON.md#지상-광고판-자리)
// 홀로 서는 광고(기둥 광고판·기둥 전광판·미디어폴·광고탑)와 바닥 현수막이 위에서 본 네모 전체로 건물이나 차도와 겹치는지 잰다. 자리 도구와 시험이 함께 쓴다.
import { overRoad } from '../../src/battle/over-road.js';
import { roadIsFootpath } from '../../src/mapped/road-roles.js';
import { containsAt } from '../../src/mapped/polygon-coverage.js';
import { backGap, poleSide } from '../../src/ads/ground-parts.js';

/** 홀로 서는 종류. 뒷면·옆면 줄은 앞 줄의 네모에 들어 있다. */
export const standsAlone = kind => kind === 'pole-board' || kind === 'pole-screen' || kind === 'media-pole' || kind === 'column';

/** 차와 자전거가 다니는 면: 보행로를 뺀 길(자전거길은 넣는다)과 도로대장의 차도 면. */
export const carriageways = ({ mobility, street }) => [...mobility.roads.filter(road => road.ring?.length > 2 && (!roadIsFootpath(road) || road.role === 'cycleway')), ...street.roadSurfaces.filter(shape => shape.ring?.length > 2 && shape.role !== 'sidewalk')];
/** 지도가 그리는 건물: 길 위를 덮은 땅속 상가와 역(over-road.js)은 지도에 서지 않으므로 뺀다. `sceneAt(조각)`: 이웃 조각의 자료. 이웃에서 온 낮은 건물이 있을 때만 읽는다. */
export function drawnBuildings(data, sceneAt, id) {
  const away = new Set(overRoad(data)), near = data.edge?.buildings ?? [];
  if (near.some(item => item.heightM <= 12)) { const [i, j] = id.split('_').map(Number); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const scene = (a || b) && sceneAt(`${i + a}_${j + b}`); if (scene) for (const hidden of overRoad(scene)) away.add(hidden); } }
  return [...data.structures.buildings, ...near].filter(item => item.ring?.length > 2 && !away.has(item.id));
}
/** 도형마다 상자를 붙여 둔다. 네모에서 먼 도형은 상자만 보고 넘긴다. */
export const boxed = shapes => shapes.map(shape => { let [w, n, e, s] = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, z] of shape.ring) { w = Math.min(w, x); e = Math.max(e, x); n = Math.min(n, z); s = Math.max(s, z); } return { shape, box: [w, n, e, s] }; });

/** 위에서 본 네모: 가운데, 가로 방향, 앞 방향, 가로·앞뒤 반 길이(m). 기둥 판은 앞뒤 면과 뼈대, 미디어폴은 세 면 기둥, 광고탑은 둥근 몸통을 담는다. */
export function footOf({ kind, at: [x, , z], facing, size: [w, h] }) {
  if (kind === 'plaza-cloth') { const up = [Math.sin(facing), Math.cos(facing)]; return { x, z, along: [up[1], -up[0]], n: up, a: w / 2, b: h / 2 }; }
  const n = [Math.sin(facing), Math.cos(facing)], along = [n[1], -n[0]], gap = backGap[kind];
  // 미디어폴의 판 가운데에서 기둥 축까지는 변 / (2√3)이다.
  // 기둥 판은 앞으로 .65m 나온 점검 발판까지, 광고탑은 받침 상자까지 담는다.
  const back = gap ? (gap - .5) / 2 : kind === 'media-pole' ? poleSide / (2 * Math.sqrt(3)) : .25;
  const radius = poleSide / Math.sqrt(3) * 1.12, [a, b] = gap ? [w / 2 + .15, (gap + .8) / 2] : kind === 'media-pole' ? [radius, radius] : [w * 2 / 3, .4];
  return { x: x - n[0] * back, z: z - n[1] * back, along, n, a, b };
}

const local = ({ x, z, along, n }, [px, pz]) => [(px - x) * along[0] + (pz - z) * along[1], (px - x) * n[0] + (pz - z) * n[1]];
/** 네모가 도형의 윤곽선을 지나는가. */
function crosses({ ring }, foot, grow) {
  const half = [foot.a + grow, foot.b + grow];
  for (let i = 0, from = local(foot, ring[ring.length - 1]); i < ring.length; i++) {
    const to = local(foot, ring[i]);
    let t0 = 0, t1 = 1;
    for (let k = 0; k < 2 && t0 <= t1; k++) {
      const d = to[k] - from[k];
      if (Math.abs(d) < 1e-9) { if (Math.abs(from[k]) > half[k]) t1 = -1; continue; }
      const m = (-half[k] - from[k]) / d, q = (half[k] - from[k]) / d;
      t0 = Math.max(t0, Math.min(m, q)); t1 = Math.min(t1, Math.max(m, q));
    }
    if (t0 <= t1) return true;
    from = to;
  }
  return false;
}
/** 네모(사방으로 `grow`m 키움)와 겹치는 도형들. `list`는 `boxed`가 만든 것이다. */
export function hits(list, foot, grow = 0) {
  const { x, z } = foot, far = foot.a + foot.b + 2 * grow;
  return list.filter(({ shape, box: [w, n, e, s] }) => w < x + far && e > x - far && n < z + far && s > z - far && (containsAt({ ring: shape.ring, holes: shape.holes ?? [] }, x, z) || crosses(shape, foot, grow))).map(({ shape }) => shape);
}
/** 판 가로 가운데 건물 안에 든 몫(0~1). 보고용으로 가로를 5cm마다 짚는다. */
export function buried(list, { x, z, along, a }) {
  const steps = Math.max(1, Math.round(a / .025));
  let inside = 0;
  for (let i = 0; i < steps; i++) { const u = ((i + .5) / steps * 2 - 1) * a; if (list.some(({ shape }) => containsAt({ ring: shape.ring, holes: shape.holes ?? [] }, x + along[0] * u, z + along[1] * u))) inside++; }
  return inside / steps;
}

// 시험장의 지면: 지도 자료의 고도·다리 진입 경사·물 바닥을 1.5m 격자로 굽고, 그 위에 다리 상판과 잔해를 더해 높이를 답한다.
import { areaIndex, boxIndex, boxOf } from '../../../game-map/src/mapped/area-index.js';
import { edgeDistance } from '../../../game-map/src/mapped/bridge-grade.js';
import { containsPoint } from '../../../game-map/src/mapped/polygon-coverage.js';
import { waterLevel } from '../../../game-map/src/mapped/water-level.js';
import { tileGrounds } from '../../../game-map/src/world-real/tile-grounds.js';
import { field } from './hook.js';

export const pitch = 1.5;
// 강바닥 깊이는 자료에 없다. 화면과 낙하에 쓰는 표현값이다.
const riverDepth = 1.6, brookDepth = 0.5;
// 이보다 넓은 개울(목현천 등)은 강처럼 건널 수 없는 물이다. 좁은 도랑은 넘어간다.
const wideBrook = 5000;
// 상판보다 이만큼 넘게 낮은 물체는 다리 밑에 있는 것으로 본다.
const underDeck = 2;

export function* makeGround(data, margin = 60) {
  const [west, north, east, south] = data.manifest.focus, { elevation } = data;
  const { plain, terrainAt, approach } = tileGrounds(data);
  const start = [0, 1].map(axis => elevation.origin[axis] + Math.floor(((axis ? north : west) - margin - elevation.origin[axis]) / elevation.pitch) * elevation.pitch);
  const cols = Math.ceil((east + margin - start[0]) / pitch) + 1, rows = Math.ceil((south + margin - start[1]) / pitch) + 1;
  const heights = new Float32Array(cols * rows), wet = new Uint8Array(cols * rows);
  const level = waterLevel(data), waterAt = areaIndex(data.surface.water);
  const areas = new Map(data.surface.water.map(({ ring }) => ring.slice(1).reduce((sum, p, i) => sum + ring[i][0] * p[1] - p[0] * ring[i][1], 0)).map((sum, i) => [data.surface.water[i], Math.abs(sum) / 2]));
  const inBox = (x, z) => approach.boxes.some(([w, n, e, s]) => x >= w && x <= e && z >= n && z <= s);
  for (let row = 0; row < rows; row++) {
    if (row % 4 === 0) yield;
    for (let col = 0; col < cols; col++) {
      const x = start[0] + col * pitch, z = start[1] + row * pitch, at = row * cols + col;
      let h = inBox(x, z) ? terrainAt(x, z) : plain(x, z);
      const water = waterAt(x, z);
      if (water) {
        const river = water.role === 'surface';
        wet[at] = river || areas.get(water) > wideBrook ? 1 : 2;
        h = Math.min(h, level(x, z) - (river ? riverDepth : brookDepth));
      }
      heights[at] = h;
    }
  }
  const inside = (x, z) => x >= start[0] && z >= start[1] && x < start[0] + (cols - 1) * pitch && z < start[1] + (rows - 1) * pitch;
  const land = (x, z) => {
    if (!inside(x, z)) return plain(x, z);
    const u = (x - start[0]) / pitch, v = (z - start[1]) / pitch, col = Math.floor(u), row = Math.floor(v), a = u - col, b = v - row, at = row * cols + col;
    return (heights[at] * (1 - a) + heights[at + 1] * a) * (1 - b) + (heights[at + cols] * (1 - a) + heights[at + cols + 1] * a) * b;
  };
  /** 0 마른 땅, 1 건널 수 없는 물, 2 좁은 도랑. */
  const water = (x, z) => inside(x, z) ? wet[Math.round((z - start[1]) / pitch) * cols + Math.round((x - start[0]) / pitch)] : 0;
  // 물가와 다리 둘레의 12m 칸만 1.5m로 잘게 나눈다.
  const boxes = [...approach.boxes], cell = elevation.pitch, per = cell / pitch;
  for (let row = 0; row + per < rows; row += per) for (let col = 0; col + per < cols; col += per) {
    let any = false;
    for (let v = 0; v <= per && !any; v++) for (let u = 0; u <= per; u++) if (wet[(row + v) * cols + col + u]) { any = true; break; }
    if (any) boxes.push([start[0] + col * pitch + .1, start[1] + row * pitch + .1, start[0] + (col + per) * pitch - .1, start[1] + (row + per) * pitch - .1]);
  }
  return { land, water, level, boxes, plain, bounds: [west, north, east, south] };
}

/** 윤곽까지의 수평 거리. 안이면 0. */
export function gap(b, x, z) {
  const [w, n, e, s] = b.box, out = Math.hypot(Math.max(0, w - x, x - e), Math.max(0, n - z, z - s));
  if (out > 20) return out;
  return containsPoint(b, [x, z]) ? 0 : edgeDistance(b, x, z);
}

/** 윤곽에서 가장 가까운 점. 안에 있으면 그 점 자신이다. */
export function touch(b, x, z) {
  if (containsPoint(b, [x, z])) return [x, z];
  let best = [x, z], least = Infinity;
  for (let i = 1; i < b.ring.length; i++) {
    const [ax, az] = b.ring[i - 1], dx = b.ring[i][0] - ax, dz = b.ring[i][1] - az, length = dx * dx + dz * dz;
    const part = length ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / length)) : 0, px = ax + dx * part, pz = az + dz * part;
    const away = Math.hypot(px - x, pz - z);
    if (away < least) { least = away; best = [px, pz]; }
  }
  return best;
}

/** 건물·다리 칸·잔해를 찾는 함수들을 field 에 올린다. */
export function wireGround({ land, water }, records, decks) {
  const cellOf = boxIndex([...records, ...decks].map(b => [...boxOf(b, 3), b]));
  const step = 24;
  field.near = (x, z, reach = 2) => {
    if (reach <= 3) return cellOf(x, z).map(box => box[4]);
    const found = new Set(), n = Math.ceil(reach / step);
    for (let v = -n; v <= n; v++) for (let u = -n; u <= n; u++) for (const box of cellOf(x + u * step, z + v * step)) {
      const b = box[4], [w, no, e, s] = b.box;
      if (Math.max(0, w - x, x - e) <= reach && Math.max(0, no - z, z - s) <= reach) found.add(b);
    }
    return [...found];
  };
  field.gap = gap;
  field.touch = touch;
  field.land = land;
  field.water = water;
  field.deckAt = (x, z) => {
    for (const d of decks) { const [w, n, e, s] = d.box; if (d.state === 'intact' && x >= w && x <= e && z >= n && z <= s && containsPoint(d, [x, z])) return d; }
    return undefined;
  };
  field.slabs = [];   // 끊겨 내려앉은 상판
  field.ruins = [];   // 무너진 건물
  field.height = (x, z, y) => {
    const deck = field.deckAt(x, z);
    if (deck && (y === undefined || y > deck.deckY - underDeck)) return deck.deckY;
    let h = land(x, z);
    for (const slab of field.slabs) { const top = slab.top(x, z); if (top > h) h = top; }
    for (const b of field.ruins) {
      const [w, n, e, s] = b.box;
      if (x < w || x > e || z < n || z > s || !containsPoint(b, [x, z])) continue;
      h += b.ruinH * Math.min(1, edgeDistance(b, x, z) / 2.5);
      break;
    }
    return h;
  };
  /** 선이 처음 막히는 거리. 땅, 서 있는 건물, 다리 상판이 막는다. */
  const solid = (x, y, z) => {
    if (y < land(x, z)) return true;
    for (const box of cellOf(x, z)) {
      const b = box[4];
      if (b.state !== 'intact' || y < b.baseY - 1 || y > b.baseY + b.h) continue;
      const [w, n, e, s] = b.box;
      if (x >= w && x <= e && z >= n && z <= s && containsPoint(b, [x, z])) return true;
    }
    return false;
  };
  field.march = (o, d, reach, stride = 2, from = 0) => {
    for (let t = from; t <= reach; t += stride) {
      if (!solid(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t)) continue;
      let low = Math.max(from, t - stride), high = t;
      for (let k = 0; k < 6; k++) { const mid = (low + high) / 2; if (solid(o.x + d.x * mid, o.y + d.y * mid, o.z + d.z * mid)) high = mid; else low = mid; }
      return high;
    }
    return Infinity;
  };
  field.hits = ray => {
    const t = field.march(ray.origin, ray.direction, 320, 2);
    return t < Infinity ? [{ point: ray.origin.clone().addScaledVector(ray.direction, t), distance: t }] : [];
  };
  /** 급강하 길 위에서 가장 높은 지붕. */
  field.skyline = (x, z, dx, dz) => {
    let top = 0;
    for (let p = -80; p <= 70; p += 8) for (const b of field.near(x + dx * p, z + dz * p, 12)) if (b.state === 'intact') top = Math.max(top, b.baseY + b.h);
    return top;
  };
}

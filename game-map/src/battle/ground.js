// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 전투가 밟는 땅. 지도 조각의 고도·다리 진입 경사·물을 1.5m 격자로 물을 때마다 적어 두고, 그 위에 다리 상판과 잔해를 더한다.
import { Vector3 } from 'three';
import { shoreline } from '../mapped/shoreline.js';
import { areaIndex, boxIndex } from '../mapped/area-index.js';
import { edgeDistance } from '../mapped/bridge-grade.js';
import { containsAt } from '../mapped/polygon-coverage.js';
import { waterLevel } from '../mapped/water-level.js';
import { river } from './han.js';
import { groundGrid } from './ground-grid.js';
import { underDeck } from './deck-gap.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';

const pitch = 1.5;
// 땅 높이를 미리 적는 조각의 한 변(칸 수)과 m. 적이 나오는 190m까지 덮는다.
const patch = 8, wide = patch * pitch, afar = 204;
const patches = [];
for (let x = -afar; x <= afar; x += wide) for (let z = -afar; z <= afar; z += wide) if (Math.hypot(x, z) <= afar) patches.push([x, z]);
patches.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
// 강바닥 깊이는 자료에 없다. 화면과 낙하에 쓰는 표현값이다.
const riverDepth = 1.6, brookDepth = .5;
/** 진입로의 길 면은 상판을 이만큼까지 덮는다(m). 그 자리는 여전히 상판이다. */
const thinCover = .5;
// 이보다 넓은 개울(목현천 등)은 강처럼 건널 수 없는 물이다. 좁은 도랑은 넘어간다.
const wideBrook = 5000;
const areaOf = ring => Math.abs(ring.slice(1).reduce((sum, p, i) => sum + ring[i][0] * p[1] - p[0] * ring[i][1], 0)) / 2;

const { place, unplace, cellOf, near } = groundGrid();
export { place, unplace };

/** 잔해를 밀어 가루로 만든 2m 칸. 건물 기록(`b.cleared`)에 남아 조각을 다시 지어도 그대로다. */
export const clearedKey = (x, z) => Math.floor(x / 2) * 65536 + Math.floor(z / 2);

/** 윤곽까지의 수평 거리. 안이면 0. */
export function gap(b, x, z) {
  const [w, n, e, s] = b.box, dx = Math.max(0, w - x, x - e), dz = Math.max(0, n - z, z - s), out = Math.hypot(dx, dz);
  if (out > 20) return out;
  return containsAt(b, x, z) ? 0 : edgeDistance(b, x, z);
}
/** 윤곽에서 가장 가까운 점. 안에 있으면 그 점 자신이다. */
export function touch(b, x, z) {
  if (containsAt(b, x, z)) return [x, z];
  let best = [x, z], least = Infinity;
  for (let i = 1; i < b.ring.length; i++) {
    const [ax, az] = b.ring[i - 1], dx = b.ring[i][0] - ax, dz = b.ring[i][1] - az, length = dx * dx + dz * dz;
    const part = length ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / length)) : 0, px = ax + dx * part, pz = az + dz * part;
    const away = Math.hypot(px - x, pz - z);
    if (away < least) { least = away; best = [px, pz]; }
  }
  return best;
}

export function wireGround(world) {
  const { frame } = world, { half } = frame, count = Math.round(frame.size / pitch) + 1;
  const grids = new WeakMap(), tiles = () => field.tiles;
  function gridOf(tile) {
    let grid = grids.get(tile);
    if (!grid) {
      const { water } = tile.data.surface, areas = new Map(water.map(item => [item, areaOf(item.ring)])), at = areaIndex(water);
      let level, shore;
      grids.set(tile, grid = {
        heights: new Float32Array(count * count).fill(NaN), wet: new Uint8Array(count * count).fill(255), known: new Uint8Array(Math.ceil(count / patch) ** 2),
        at,
        bank(x, z) {
          shore ??= boxIndex(shoreline(water, tile.data.manifest.bounds).map(({ a, b }) =>
            [Math.min(a[0], b[0]) - 6, Math.min(a[1], b[1]) - 6, Math.max(a[0], b[0]) + 6, Math.max(a[1], b[1]) + 6, a, b]));
          let nearest = 36;
          for (const [, , , , a, b] of shore(x, z)) {
            const dx = b[0] - a[0], dz = b[1] - a[1], length = dx * dx + dz * dz;
            const along = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (length || 1)));
            nearest = Math.min(nearest, (x - a[0] - dx * along) ** 2 + (z - a[1] - dz * along) ** 2);
          }
          return Math.sqrt(nearest);
        },
        hanAt(x, z) { return at(x, z)?.sourceId === river; },
        wetAt(x, z) { const item = at(x, z); return !item ? 0 : item.role === 'surface' || item.sourceId === river || areas.get(item) > wideBrook ? 1 : 2; },
        level(x, z) { level ??= waterLevel(tile.data, tile.riverLevel, tile.water); return level(x, z); },
      });
    }
    return grid;
  }
  function corner(tile, grid, col, row) {
    const at = row * count + col;
    let h = grid.heights[at];
    if (h === h) return h;
    const x = col * pitch - half, z = row * pitch - half, wet = grid.wet[at] = grid.wetAt(x, z);
    h = tile.roadAt(x, z);
    if (wet) h = Math.min(h, (grid.hanAt(x, z) ? tile.water(x, z) : grid.level(x, z)) - (wet === 1 ? riverDepth : brookDepth));
    return grid.heights[at] = h;
  }
  /** 지금 서 있는 조각, 없으면 지도가 아는 가장 가까운 땅. */
  let last;
  function tileAt(x, z) {
    if (last?.ground && Math.abs(x - last.offset[0]) < half && Math.abs(z - last.offset[1]) < half && last.state !== 'gone') return last;
    const tile = tiles().get(frame.at(x, z));
    return tile?.roadAt ? last = tile : undefined;
  }
  const land = (x, z) => {
    const tile = tileAt(x, z);
    if (!tile) return world.ground(x, z);
    const grid = gridOf(tile), u = (x - tile.offset[0] + half) / pitch, v = (z - tile.offset[1] + half) / pitch, col = Math.min(count - 2, Math.max(0, Math.floor(u))), row = Math.min(count - 2, Math.max(0, Math.floor(v))), a = u - col, b = v - row;
    return (corner(tile, grid, col, row) * (1 - a) + corner(tile, grid, col + 1, row) * a) * (1 - b) + (corner(tile, grid, col, row + 1) * (1 - a) + corner(tile, grid, col + 1, row + 1) * a) * b;
  };
  /** 도랑 벽처럼 선 땅인지. 격자 한 칸에 1.2m 넘게 오르내리면 길이 아니다. */
  const steep = (x, z, h) => Math.abs(land(x + pitch, z) - h) > 1.2 || Math.abs(land(x - pitch, z) - h) > 1.2 || Math.abs(land(x, z + pitch) - h) > 1.2 || Math.abs(land(x, z - pitch) - h) > 1.2;
  let turn = 0, midX = Infinity, midZ = Infinity, facing = Infinity;
  /**
   * 전차 둘레의 화면에 드는 쪽에서 아직 재지 않은 가장 가까운 조각 하나의 땅 높이를 적어 둔다. 한가한 프레임에 부른다.
   * 처음 보는 길의 시야선을 재면 한 프레임에 1,000칸을 새로 계산한다. 적어 두는 값은 언제 재도 같다.
   */
  function readyLand({ x, z }, yaw = 0, seen) {
    if (Math.hypot(x - midX, z - midZ) > wide || Math.cos(yaw - facing) < .995 || facing === Infinity) { midX = x; midZ = z; facing = yaw; turn = 0; }
    for (let n = 0; n < 200 && turn < patches.length; n++) {
      const [dx, dz] = patches[turn++], px = midX + dx, pz = midZ + dz;
      if (seen && !seen(px, pz)) continue;
      const tile = tiles().get(frame.at(px, pz));
      if (!tile?.buildingAt) continue;
      const grid = gridOf(tile), left = Math.floor((px - tile.offset[0] + half) / wide), top = Math.floor((pz - tile.offset[1] + half) / wide), at = top * Math.ceil(count / patch) + left;
      if (left < 0 || top < 0 || grid.known[at]) continue;
      grid.known[at] = 1;
      for (let row = top * patch; row <= Math.min(count - 1, (top + 1) * patch); row++) for (let col = left * patch; col <= Math.min(count - 1, (left + 1) * patch); col++) corner(tile, grid, col, row);
      return;
    }
  }
  Object.assign(field, {
    readyLand, land, gap, touch, cellOf, slabs: [], ruins: [],
    /** 조각이 다 서기 전의 땅에는 들어가지 않는다. */
    ready2(x, z) { return Boolean(tileAt(x, z)?.buildingAt); },
    hanAt(x, z) {
      const tile = tileAt(x, z);
      return tile && gridOf(tile).hanAt(x - tile.offset[0], z - tile.offset[1]);
    },
    // 이동 경계와 차체 높이는 같은 물 외곽을 쓴다. 1.5m 격자의 가장 가까운 칸은
    // 강 가장자리에서 실제 수면과 다를 수 있다.
    waterBody(x, z) {
      const tile = tileAt(x, z);
      if (!tile) return 0;
      const grid = gridOf(tile), a = x - tile.offset[0], b = z - tile.offset[1];
      return grid.wetAt(a, b) === 1 ? grid.hanAt(a, b) ? 2 : 1 : 0;
    },
    waterY(x, z) {
      const tile = tileAt(x, z);
      if (!tile) return undefined;
      const a = x - tile.offset[0], b = z - tile.offset[1], grid = gridOf(tile);
      return grid.hanAt(a, b) ? tile.water?.(a, b) ?? grid.level(a, b) : grid.level(a, b);
    },
    waterDepth(x, z) {
      const tile = tileAt(x, z);
      if (!tile) return -1;
      const grid = gridOf(tile), a = x - tile.offset[0], b = z - tile.offset[1], body = grid.at(a, b);
      if (!body) return -1;
      const level = body.sourceId === river ? tile.water?.(a, b) ?? grid.level(a, b) : grid.level(a, b);
      if (field.deckAt(x, z, level + .15)) return -1;
      return Math.max(0, Math.min(level - land(x, z), grid.bank(a, b) * .38));
    },
    /** 0 마른 땅, 1 강, 2 좁은 도랑. */
    water(x, z) {
      const tile = tileAt(x, z);
      if (!tile) return 0;
      const grid = gridOf(tile), col = Math.min(count - 1, Math.max(0, Math.round((x - tile.offset[0] + half) / pitch))), row = Math.min(count - 1, Math.max(0, Math.round((z - tile.offset[1] + half) / pitch)));
      if (grid.wet[row * count + col] === 255) corner(tile, grid, col, row);
      return grid.wet[row * count + col];
    },
    near,
    /** (x, z) 위의 다리 칸. `y` 를 주면 그 높이에서 밟을 수 있는 것 가운데 가장 높은 칸이다: 다리 밑에 있는 물체는 그 다리를 밟지 않는다.
     * 땅이 상판을 덮은 곳에서는 땅도 한 층이다. 발이 땅에 닿는 높이면 땅을 밟고, 터널 속 상판에 있으면 상판에 남는다.
     * 땅이 벽처럼 솟은 자리에서는 층을 바꾸지 않는다: 상판 높이로 판 도랑의 벽을 타고 언덕에 오르지 않는다. */
    deckAt(x, z, y) {
      let best, top = -Infinity, reach = y;
      for (const b of cellOf(x, z)) {
        if (!b.isDeck || b.state !== 'intact') continue;
        const [w, n, e, s] = b.box;
        if (x < w || x > e || z < n || z > s || !containsAt(b, x, z)) continue;
        // 서울의 고가는 길 위를 겹쳐 지나간다. 높이를 묻지 않으면 탱크가 있는 높이에서 본다.
        const high = b.topAt ? b.topAt(x, z) : b.deckY, from = y ?? (b.topAt ? tankRoot.position.y + 3 : undefined);
        if (high > top && (from === undefined || from > high - underDeck)) { best = b; top = high; reach = from; }
      }
      if (best) {
        const ground = best.bridge?.dug ? -Infinity : land(x, z);
        if (ground > top && (reach === undefined || reach > ground - underDeck) && (reach === undefined || !steep(x, z, ground) || reach - .5 > (ground + top) / 2)) {
          // 개울 위 상판을 덮은 흙은 물이 아니다. 높이만 땅을 따르고 상판 위로 친다.
          if (ground > top + thinCover && !field.water(x, z)) best = undefined;
          top = ground;
        }
      }
      field.deckTop = top;
      return best;
    },
    height(x, z, y) {
      if (field.deckAt(x, z, y)) return field.deckTop;
      let h = land(x, z);
      for (const slab of field.slabs) { const top = slab.top(x, z); if (top > h) h = top; }
      for (const b of cellOf(x, z)) {
        if (b.isDeck || b.state === 'intact') continue;
        const [w, n, e, s] = b.box;
        if (x < w || x > e || z < n || z > s || !containsAt(b, x, z)) continue;
        if (b.rubbleMesh && !b.cleared?.has(clearedKey(x, z))) h += b.ruinH * Math.min(1, edgeDistance(b, x, z) / 2.5);
        break;
      }
      return h;
    },
  });
  /** 점을 막는 것. 땅이면 `'ground'`, 서 있는 건물이나 다리 상판이면 그 기록, 없으면 null. */
  const blocker = (x, y, z, skip, floor = land) => {
    if (y < floor(x, z)) return 'ground';
    for (const b of cellOf(x, z)) {
      if (b === skip || b.state !== 'intact' || y < b.baseY - 1 || y > b.baseY + b.h) continue;
      const [w, n, e, s] = b.box;
      if (x >= w && x <= e && z >= n && z <= s && containsAt(b, x, z) && (!b.topAt || Math.abs(b.topAt(x, z) - b.depth / 2 - y) < b.depth / 2)) return b;
    }
    return null;
  };
  /** 땅, 서 있는 건물, 다리 상판이 선을 막는다. */
  const solid = (x, y, z, skip, floor) => blocker(x, y, z, skip, floor) !== null;
  field.solid = solid;
  field.blocker = blocker;
  /** 선이 처음 막히는 거리. */
  field.march = (o, d, reach, stride = 2, from = 0) => {
    for (let t = from; t <= reach; t += stride) {
      if (!solid(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t)) continue;
      let low = Math.max(from, t - stride), high = t;
      for (let k = 0; k < 6; k++) { const mid = (low + high) / 2; if (solid(o.x + d.x * mid, o.y + d.y * mid, o.z + d.z * mid)) high = mid; else low = mid; }
      return high;
    }
    return Infinity;
  };
  /** 땅 높이. 전투가 밟은 적 없는 조각에는 높이 칸(1.6MB)을 새로 만들지 않고 조각의 땅을 바로 잰다. */
  field.floor = (x, z) => {
    const tile = tileAt(x, z);
    return !tile ? world.ground(x, z) : grids.has(tile) ? land(x, z) : tile.roadAt(x - tile.offset[0], z - tile.offset[1]);
  };
  /** 눈에서 뻗은 선이 처음 닿는 거리. 멀수록 성기게 걷는다: 걸음은 거리의 1/80 이라 1.6km까지 270걸음쯤이다. */
  field.sight = (o, d, reach) => {
    for (let t = 0, stride = 2; t <= reach; t += stride) {
      stride = Math.max(2, t / 80);
      if (!solid(o.x + d.x * t, o.y + d.y * t, o.z + d.z * t, undefined, field.floor)) continue;
      let low = Math.max(0, t - stride), high = t;
      for (let k = 0; k < 7; k++) { const mid = (low + high) / 2; if (solid(o.x + d.x * mid, o.y + d.y * mid, o.z + d.z * mid, undefined, field.floor)) high = mid; else low = mid; }
      return high;
    }
    return Infinity;
  };
  const contact = { point: new Vector3(), distance: 0 }, found = [contact], missed = [];
  field.hits = ray => {
    const t = field.march(ray.origin, ray.direction, 320, 2);
    if (!(t < Infinity)) return missed;
    contact.point.copy(ray.origin).addScaledVector(ray.direction, t);
    contact.distance = t;
    return found;
  };
  /** 급강하 길 위에서 가장 높은 지붕. */
  field.skyline = (x, z, dx, dz) => {
    let top = -Infinity;
    for (let p = -80; p <= 70; p += 8) for (const b of field.near(x + dx * p, z + dz * p, 12)) if (b.state === 'intact') top = Math.max(top, b.baseY + b.h);
    return top;
  };
}

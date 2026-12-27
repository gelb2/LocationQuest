// 평지붕 위의 물건을 어디에 얼마나 크게 놓을지 건물에서 정한다. 정본: [화면에 드는 것](../../../design/RENDERING-STRATEGY-CANON.md)
// 가까운 인스턴스, 합친 도형, 먼 상자, 무너질 때, 광고 자리 도구가 모두 이 자리를 읽는다.
import { Color } from 'three';
import { containsAt } from '../mapped/polygon-coverage.js';
import { hashId, hashMore, hashNumber, isTower } from '../mapped/spatial.js';
import { paletteOf, presets } from './factory/exterior.js';
import wallLook from './factory/wall-look.json' with { type: 'json' };

/** 인스턴스에 곱하는 색. 외벽 목록의 벽 색을 외벽 셰이더와 같은 밝기 한계로 눌러 둔다. 0번은 흰색이고, 그다음 셋은 물탱크의 노란 통, 흡출기의 강판, 천막의 파랑이다. */
export const roofTints = [new Color(0xffffff), new Color('#c49b58'), new Color('#b8bec1'), new Color('#2c5f9e')];
// 통의 재료를 적은 자료가 없어 색은 건물 번호로 고른다. 넷 가운데 둘이 강판이다.
const tankTints = [2, 1, 2, 3], numbers = new Map(), luminance = ({ r, g, b }) => r * .2126 + g * .7152 + b * .0722;
const bytes = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const walls = presets.map(({ wall }) => [wall, bytes(wall)]);

// 외벽 셰이더는 벽을 한계 밝기로 누른 뒤 낡음과 때로 잿빛을 섞고 어둡게 한다. 서울 건물의 가운데쯤인 값으로 같은 일을 한다.
const aged = { grey: .16, shade: .9 };
function dimmed(hex, limit) {
  const color = new Color(hex);
  if (limit === 1) return color;
  color.multiplyScalar(Math.min(1, limit / Math.max(luminance(color), .001)));
  const grey = luminance(color);
  return color.setRGB(...[color.r, color.g, color.b].map(value => (value + (grey - value) * aged.grey) * aged.shade));
}
function tintNumber(hex, limit) {
  const key = hex + limit;
  if (!numbers.has(key)) {
    numbers.set(key, roofTints.push(dimmed(hex, limit)) - 1);
  }
  return numbers.get(key);
}
// 자리마다 색이 늦게 늘지 않게 처음에 모두 적는다: 보통 벽, 더 밝게 두는 아파트 벽, 밝기를 누르지 않는 옛 재질의 열두 벽.
for (const [wall] of walls) for (const limit of [wallLook.limit, wallLook.limit * 1.8]) tintNumber(wall, limit);
for (const [wall] of walls.slice(0, 12)) tintNumber(wall, 1);

/** 외벽 셰이더가 벽 색을 누르는 밝기. 제작기의 설정이 없는 건물의 옛 재질은 누르지 않는다. */
const limitOf = item => !item.settings?.facade ? 1 : /공동주택/.test(item.use ?? '') && (item.floors ?? 1) >= 4 ? wallLook.limit * 1.8 : wallLook.limit;
/** 화면에 보이는 벽 색. 갓돌이 읽는다. */
export const wallColor = item => dimmed(paletteOf(item).facade, limitOf(item));

/** 건물 벽 색에 가장 가까운 외벽 목록 색의 번호. */
export function wallTint(item) {
  const color = bytes(paletteOf(item).facade);
  let best, away = Infinity;
  for (const [wall, own] of walls) {
    const gap = (own[0] - color[0]) ** 2 + (own[1] - color[1]) ** 2 + (own[2] - color[2]) ** 2;
    if (gap < away) { away = gap; best = wall; }
  }
  return tintNumber(best, limitOf(item));
}

const floorsOf = item => item.floors ?? Math.max(1, Math.round(item.heightM / 3.2));
export function ringArea(ring) {
  let twice = 0;
  for (let i = 1; i < ring.length; i++) twice += ring[i - 1][0] * ring[i][1] - ring[i][0] * ring[i - 1][1];
  return twice / 2;
}

/** 옥상 물탱크를 둔 건물: 2000년 전에 지은 4~12층 주택·상가·숙박·의료·교육·업무 건물(표현값). */
const tanked = (item, floors) => item.year > 1800 && item.year < 2000 && floors >= 4 && floors <= 12 && /주택|근린|판매|숙박|의료|교육|업무/.test(item.use ?? '');

/** 윤곽의 변. `t` 는 변을 따라, `n` 은 지붕 안쪽이다. */
function edgesOf(ring) {
  const inward = Math.sign(ringArea(ring)) || 1, edges = [];
  for (let i = 1; i < ring.length; i++) {
    const [x, z] = ring[i - 1], dx = ring[i][0] - x, dz = ring[i][1] - z, length = Math.hypot(dx, dz);
    if (length < 2.4) continue;
    const t = [dx / length, dz / length];
    edges.push({ index: i, x, z, length, t, n: [-t[1] * inward, t[0] * inward], inward });
  }
  return edges;
}
const spot = ({ x, z, t, n }, s, d) => [x + t[0] * s + n[0] * d, z + t[1] * s + n[1] * d];
/** 인스턴스의 x 축이 `[x, z]` 를 보는 각도. */
const facing = ([x, z]) => Math.atan2(x, -z);

/** 네모(가운데 x, z, 축 ax·az, 반폭 w·d)의 모서리와 변의 가운데, 네모의 가운데 아홉 점이 모두 지붕 안인지. 조각마다 수만 번 물으므로 배열을 만들지 않는다. */
function insideRoof(item, x, z, ax, az, w, d) {
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (!containsAt(item, x + ax * w * i - az * d * j, z + az * w * i + ax * d * j)) return false;
  return true;
}
/** 놓은 네모 `taken` 이 모두 `radius` 밖인지. */
function clearOf(taken, x, z, radius) {
  for (let i = 0; i < taken.length; i++) {
    const own = taken[i], u = own[0], v = own[1], ax = own[2][0], az = own[2][1];
    if (!(Math.hypot(Math.max(0, Math.abs((x - u) * ax + (z - v) * az) - own[3]), Math.max(0, Math.abs((z - v) * ax - (x - u) * az) - own[4])) >= radius)) return false;
  }
  return true;
}

const edgeGap = .22, stairDepth = 2.4, towerDepth = 4.6;

/**
 * 옥상 물건의 자리. `put(kind, x, z, angle, sx, sy, lift, tint)` 로 알리고, 소품을 놓을 수 있게 남은 자리를 찾는 도구를 돌려준다.
 * 계단실과 승강기탑은 입구 반대쪽 모서리부터 윤곽에 붙이고, 바닥 넓이와 층수로 길이와 개수를 정한다.
 */
export function planRoof(item, seed, put, { home = false, fill = true } = {}) {
  const edges = edgesOf(item.ring), area = Math.abs(ringArea(item.ring)), floors = floorsOf(item), tint = wallTint(item);
  const taken = [];
  const inside = (x, z, axis, w, d) => insideRoof(item, x, z, axis[0], axis[1], w, d);
  // 놓은 것은 방향이 있는 네모(반폭 w, d)로 적고, 그 네모에서 `radius` 안에는 다시 놓지 않는다.
  const free = (x, z, radius) => clearOf(taken, x, z, radius);
  const claim = (...own) => taken.push(own);
  const plan = { area, edges, housing: undefined, tint };
  if (!edges.length) return plan;
  // 입구가 있는 벽의 반대쪽을 먼저 본다. 입구를 모르면 벽을 번호로 고른다.
  const door = item.settings?.entrance?.wall, front = edges.find(({ index }) => index === door + 1) ?? edges[(seed >>> 3) % edges.length];
  const order = [], own = hashMore(hashId(item.id), ':roof');
  for (const edge of edges) {
    const away = -(edge.n[0] * front.n[0] + edge.n[1] * front.n[1]), number = hashNumber(own, edge.index), chance = k => (hashMore(number, k) % 100) / 100;
    order.push({ edge, side: 1, score: away + chance('a') * .8 }, { edge, side: -1, score: away + chance('b') * .8 }, { edge, side: 0, score: away + chance('c') * .8 - .7 });
  }
  order.sort((a, b) => b.score - a.score);
  /** 벽에 붙는 상자의 가운데와 x 축. `side` 1은 변의 처음, -1은 끝, 0은 가운데다. */
  function against({ edge, side }, long, deep) {
    if (edge.length < long + 2 * edgeGap) return;
    const s = side === 0 ? edge.length / 2 : side > 0 ? long / 2 + edgeGap : edge.length - long / 2 - edgeGap;
    const { t, n } = edge, back = deep / 2 + edgeGap, x = edge.x + t[0] * s + n[0] * back, z = edge.z + t[1] * s + n[1] * back, turn = side < 0 ? -1 : 1;
    if (insideRoof(item, x, z, t[0] * turn, t[1] * turn, long / 2, deep / 2) && clearOf(taken, x, z, Math.min(long, deep) / 2)) return { x, z, axis: side < 0 ? t.map(v => -v) : t, edge, side, long, deep, s };
  }
  function stand(kind, long, deep, model, sy, apart = 0) {
    for (const choice of order) {
      const at = against(choice, long, deep);
      if (!at || apart && !taken.every(([u, v]) => (u - at.x) ** 2 + (v - at.z) ** 2 > apart * apart)) continue;
      put(kind, at.x, at.z, facing(at.axis), long / model, sy, 0, tint);
      claim(at.x, at.z, at.axis, long / 2, deep / 2);
      return at;
    }
  }

  const tall = !home && (isTower(item) || item.heightM > 40);
  if (tall && isTower(item)) {
    // 아파트는 계단실마다 승강기탑 하나가 긴 벽을 따라 고르게 선다.
    const edge = edges.reduce((a, b) => b.length > a.length ? b : a), count = Math.max(1, Math.min(4, Math.round(edge.length / 26)));
    const long = Math.min(6.4, Math.max(4.2, edge.length / count * .3));
    for (let i = 0; i < count; i++) {
      const s = edge.length * (i + .5) / count, [x, z] = spot(edge, s, towerDepth / 2 + .6);
      if (!inside(x, z, edge.t, long / 2, towerDepth / 2)) continue;
      put('tower', x, z, facing(edge.t), long / 6.4, 1, 0, tint);
      claim(x, z, edge.t, long / 2, towerDepth / 2);
      plan.housing ??= { x, z, axis: edge.t, edge, side: 0, long, deep: towerDepth, s, top: 4.75 };
    }
  } else if (tall && fill) {
    const long = Math.min(15, Math.max(4.6, Math.sqrt(area) * .3)), sy = Math.min(1.4, .9 + floors / 80);
    const at = stand('tower', long, towerDepth, 6.4, sy) ?? stand('tower', 4.6, towerDepth, 6.4, sy);
    if (at) plan.housing = { ...at, top: 4.75 * sy };
    if (at && area > 1600) stand('tower', long * .6, towerDepth, 6.4, sy * .8, 14);
  } else if (!tall && floors >= 2 && area >= 40) {
    const long = Math.min(home ? 4.4 : 6.6, 1.9 + .19 * Math.sqrt(area)), sy = 1 + Math.min(5, floors) * .04;
    const at = stand('stair', long, stairDepth, 3, sy) ?? stand('stair', 2.6, stairDepth, 3, sy);
    if (at) plan.housing = { ...at, top: 2.43 * sy };
    // 6층부터는 승강기가 있다. 승강기탑은 계단실 옆에 붙어 더 높이 솟는다.
    if (at && (floors >= 6 || item.settings?.roof?.props?.includes('lift')) && area >= 90) {
      const wide = area > 500 ? 4.6 : 3.2, off = at.long / 2 + wide / 2, [x, z] = [at.x + at.axis[0] * off + at.edge.n[0] * (towerDepth - stairDepth) / 2, at.z + at.axis[1] * off + at.edge.n[1] * (towerDepth - stairDepth) / 2];
      if (inside(x, z, at.axis, wide / 2, towerDepth / 2)) {
        put('tower', x, z, facing(at.axis), wide / 6.4, .85, 0, tint);
        claim(x, z, at.axis, wide / 2, towerDepth / 2);
        plan.housing.reach = wide;
      }
    }
    // 넓은 바닥에는 계단이 둘 이상이다.
    if (at) for (const more of [700, 2000, 4500]) if (area > more) stand('stair', long * .8, stairDepth, 3, sy, 14);
  }

  const { housing } = plan;
  if (tanked(item, floors)) {
    const color = tankTints[hashId(item.id + ':tank') % tankTints.length];
    // 5층까지는 계단실 위에, 더 높으면 계단실 옆 지붕에 놓는다.
    if (housing && floors <= 5) put('cistern', housing.x, housing.z, facing(housing.axis), 1, 1, housing.top, color);
    else {
      const spots = housing ? [[0, housing.deep / 2 + 1.3], [-housing.long / 2 + 1, housing.deep / 2 + 1.3]].map(([a, d]) => [housing.x + housing.axis[0] * a + housing.edge.n[0] * d, housing.z + housing.axis[1] * a + housing.edge.n[1] * d])
        : order.filter(({ side }) => side).slice(0, 8).map(({ edge, side }) => spot(edge, side > 0 ? 1.5 : edge.length - 1.5, 1.5));
      for (const [x, z] of spots) if (inside(x, z, [1, 0], 1, 1) && free(x, z, .9)) {
        put('cistern', x, z, facing(housing?.axis ?? edges[0].t), 1, 1, 0, color);
        claim(x, z, [1, 0], 1, 1);
        break;
      }
    }
  }

  /** 벽 뒤에 한 줄로 `count` 개를 놓는다. 계단실이 있는 벽부터 차례로 빈자리를 찾는다. */
  let lines;
  plan.row = (count, step, back, radius, place) => {
    let left = count;
    lines ??= [...new Set([housing?.edge ?? order[0].edge, ...order.map(({ edge }) => edge)])];
    for (const edge of lines) {
      const reverse = housing?.side === -1 && edge === lines[0], { t, n } = edge;
      for (let s = radius + .5; s <= edge.length - radius - .5 && left; s += step) {
        const along = reverse ? edge.length - s : s, x = edge.x + t[0] * along + n[0] * back, z = edge.z + t[1] * along + n[1] * back;
        if (!insideRoof(item, x, z, t[0], t[1], radius, Math.min(radius, back - .1)) || !clearOf(taken, x, z, radius)) continue;
        place(x, z, edge.inward > 0 ? edge.t : edge.t.map(v => -v), edge);
        claim(x, z, edge.t, step / 2 - radius, .2);
        left--;
      }
      if (!left || left < count) break;
    }
    return count - left;
  };
  return plan;
}

/** 실외기의 수: 좁은 옥상은 한두 대, 넓은 옥상은 바닥 120㎡마다 한 대와 가게 넷마다 한 대씩 열 대까지다. */
export function unitCount(item, area) {
  const shops = item.shops?.length ?? 0;
  if (area < 150) return shops > 1 ? 2 : 1;
  return Math.min(10, 1 + Math.floor(area / 120) + Math.floor(shops / 4));
}

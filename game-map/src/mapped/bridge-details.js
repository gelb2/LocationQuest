import { areaIndex, boxIndex, boxOf } from './area-index.js';
import { deckLanes } from './deck-roads.js';
import { containsPoint } from './polygon-coverage.js';
import { roadIsFootpath } from './road-roles.js';
import { sections } from './viaducts.js';

export const railTop = 1.155;
export const deckThickness = .82;
const reach = 3, step = 1; // 고가 끝을 뻗는 길이와 상판과의 높이 차(m)
const slab = .35, covered = .3; // 나란히 붙는 램프를 같은 바닥으로 보는 높이 차와, 난간을 덮은 것으로 보는 깊이(m)

/** The level of the underside of the lowest bridge deck over a point, or undefined in the open. */
export function deckUndersides(bridges) {
  const near = boxIndex(bridges.filter(bridge => Number.isFinite(bridge.deckY)).map(bridge => [...boxOf(bridge), bridge]));
  return (x, z) => {
    let low;
    for (const [, , , , bridge] of near(x, z)) if (!(bridge.deckY - deckThickness >= low) && containsPoint(bridge, [x, z])) low = bridge.deckY - deckThickness;
    return low;
  };
}

/** Takes away the trees whose crown reaches a deck: `undersides` give the level of the underside over a point. */
export function clearDecks(rows, ...undersides) {
  for (let at = rows.length; at--;) {
    const row = rows[at];
    if (undersides.some(under => under(row.x, row.z) < row.y + row.height + .4)) rows.splice(at, 1);
  }
}

const pointAt = (a, b, fraction) => [
  a[0] + (b[0] - a[0]) * fraction,
  a[1] + (b[1] - a[1]) * fraction,
];

export function bridgePavingRing(links) {
  if (links.length !== 2) return [];
  const [[a, b], [c, d]] = links.map(({ hits }) => hits.map(hit => hit.point));
  const distance = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2;
  const ring = distance(a, c) + distance(b, d) < distance(a, d) + distance(b, c) ? [a, b, d, c] : [a, b, c, d];
  const area = ring.reduce((sum, [x, z], i) => {
    const [nextX, nextZ] = ring[(i + 1) % ring.length];
    return sum + x * nextZ - nextX * z;
  }, 0);
  if (area < 0) ring.reverse();
  return [...ring, ring[0]];
}

/** 차도의 중심선과 난간을 비울 폭의 절반. 상판에 붙는 고가는 양 끝에서 안쪽으로 단면을 차례로 적는다. */
export const drivingLines = (roads, strips = []) => [...roads.filter(road => !roadIsFootpath(road)).flatMap(({ centerlines, widthM }) =>
  (centerlines ?? []).filter(line => line.length > 1).map(line => ({ line, half: (widthM ?? 6) / 2 + .5 }))), ...strips.filter(strip => !strip.foot && !strip.rail && strip.p.length > 1).flatMap(strip => {
  const rows = sections(strip);
  return [{ rows }, { rows: [...rows].reverse() }];
})];

/** `start`에서 `u`로 `length`만큼 간 선이 두 단면 사이의 사각형에 든 구간. `cover`만큼 좌우 가장자리 안쪽만 본다. */
function covering(a, b, start, [ux, uz], length, cover = 0) {
  const ring = [a.l, a.r, b.r, b.l], turn = Math.sign((a.r[0] - a.l[0]) * (b.r[1] - a.l[1]) - (a.r[1] - a.l[1]) * (b.r[0] - a.l[0]));
  let low = 0, high = length;
  for (let i = 0; i < 4; i++) {
    const [px, pz] = ring[i], ex = ring[(i + 1) % 4][0] - px, ez = ring[(i + 1) % 4][1] - pz;
    const at = turn * (ex * (start[1] - pz) - ez * (start[0] - px)) - (i % 2 ? cover * Math.hypot(ex, ez) : 0), grow = turn * (ex * uz - ez * ux);
    if (Math.abs(grow) < 1e-9) { if (at < 0) return []; } else if (grow > 0) low = Math.max(low, -at / grow); else high = Math.min(high, -at / grow);
  }
  return high - low > .05 ? [[low, high]] : [];
}

/** 난간에서 고가 끝이 차지하는 구간들. 상판과 높이가 같은 끝쪽 단면만 보고, 끝이 상판 밖이면 3m 안의 상판까지 뻗는다. 옆 난간과 나란히 스치는 단면은 난간을 열지 않는다. */
function stripGaps(bridge, rows, start, [ux, uz], length, across) {
  const gaps = [], level = ({ y }) => Math.abs(y - bridge.deckY) <= step, [end, before] = rows;
  const clip = (a, b, cover) => gaps.push(...covering(a, b, start, [ux, uz], length, cover));
  const flush = ({ y }) => Math.abs(y - bridge.deckY) <= slab;
  // 비스듬히 20° 안쪽으로 붙는 램프도 단면이 난간을 덮고 높이가 같으면 연다. 아래의 끝단 규칙은 상판에 끝이 닿는 고가만 본다.
  if (!across) for (let i = 1; i < rows.length; i++) if (flush(rows[i - 1]) && flush(rows[i])) clip(rows[i - 1], rows[i], covered);
  if (!level(end)) return gaps;
  const from = pointAt(before.l, before.r, .5), to = pointAt(end.l, end.r, .5), long = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
  if (!containsPoint(bridge, to) && (across || Math.abs((to[0] - from[0]) * uz - (to[1] - from[1]) * ux) >= .35 * long)) {
    const far = ([x, z]) => [x + (to[0] - from[0]) / long * reach, z + (to[1] - from[1]) / long * reach];
    clip(end, { l: far(end.l), r: far(end.r) });
  }
  for (let i = 1; i < rows.length && level(rows[i - 1]); i++) {
    const [ax, az] = pointAt(rows[i - 1].l, rows[i - 1].r, .5), [bx, bz] = pointAt(rows[i].l, rows[i].r, .5);
    if (!across && Math.abs((bx - ax) * uz - (bz - az) * ux) < .35 * Math.hypot(bx - ax, bz - az)) break;
    clip(rows[i - 1], rows[i]);
  }
  return gaps;
}

/** `from`에서 `end`로 가던 길을 더 뻗은 점. 조각(960m) 경계에서 잘린 길은 경계 밖의 난간까지 20m, 그 밖에는 3m다. */
const beyond = (from, end) => {
  const long = Math.hypot(end[0] - from[0], end[1] - from[1]) || 1, far = end.some(value => Math.abs(Math.abs(value) - 480) < 1) ? 20 : 3;
  return [end[0] + (end[0] - from[0]) / long * far, end[1] + (end[1] - from[1]) / long * far];
};

/** 길마다 끝에서 더 뻗은 데까지 두른 상자. 뻗는 길이는 20m를 넘지 않는다. */
const spans = new WeakMap(), longest = 20.1;

/** 다리로 이어지는 차도가 지나는 자리를 비운 난간. 다리 끝을 가로막은 난간과, 상판 위에서 끝나는 길이 지나는 난간만 연다.
 * 상판을 가로질러 나가는 길은 다리 밑을 지나므로 옆 난간을 그대로 둔다. */
export function openRails(bridge, runs, all) {
  if (!all.length || !runs.length) return runs;
  // 난간을 여는 길은 난간과 만나는 길뿐이다. 다리의 난간을 두른 상자에서 벗어난 길은 재지 않는다.
  const [west, north, east, south] = boxOf({ ring: runs.flatMap(({ start, end }) => [start, end]) }), lines = all.filter(item => {
    if (item.rows) return true;
    if (!spans.has(item)) spans.set(item, boxOf({ ring: item.line }, longest));
    const box = spans.get(item);
    return box[0] <= east && box[2] >= west && box[1] <= south && box[3] >= north;
  });
  const size = ({ start, end }) => Math.hypot(end[0] - start[0], end[1] - start[1]);
  const main = runs.reduce((a, b) => size(b) > size(a) ? b : a), long = size(main), axis = [(main.end[0] - main.start[0]) / long, (main.end[1] - main.start[1]) / long];
  return runs.flatMap(run => {
    const { start, end } = run, length = size(run), ux = (end[0] - start[0]) / length, uz = (end[1] - start[1]) / length;
    const across = Math.abs(ux * axis[0] + uz * axis[1]) < .6, gaps = [];
    for (const { line, half, rows } of lines) {
      if (rows) { gaps.push(...stripGaps(bridge, rows, start, [ux, uz], length, across)); continue; }
      const ends = containsPoint(bridge, line[0]) || containsPoint(bridge, line.at(-1));
      // 상판 끝 바로 앞에서 끊겨 적힌 차도도 그 끝의 난간을 연다.
      const path = across || line.some(point => point.some(value => Math.abs(Math.abs(value) - 480) < 1)) ? [beyond(line[1], line[0]), ...line, beyond(line.at(-2), line.at(-1))] : line;
      for (let i = 1; i < path.length; i++) {
        const [ax, az] = path[i - 1], [bx, bz] = path[i], a = (ax - start[0]) * uz - (az - start[1]) * ux, b = (bx - start[0]) * uz - (bz - start[1]) * ux;
        if (a > 0 === b > 0) continue;
        // 다리를 따라 달리는 길은 비스듬히 놓인 끝 난간도 연다. 다리를 가로지르는 밑길은 옆 난간을 그대로 둔다.
        if (!across && !ends && Math.abs((bx - ax) * axis[0] + (bz - az) * axis[1]) < .8 * Math.hypot(bx - ax, bz - az)) continue;
        const t = a / (a - b), along = (ax + (bx - ax) * t - start[0]) * ux + (az + (bz - az) * t - start[1]) * uz;
        // 비스듬히 지나는 길은 난간 위에서 더 넓은 자리를 차지한다. 옆 난간과 나란히 스치는 길은 다리를 따라 달리는 길이다.
        const turn = Math.abs(a - b) / Math.hypot(bx - ax, bz - az), lean = Math.max(.35, turn);
        if (!across && turn < .35) continue;
        if (along > 0 && along < length) gaps.push([along - half / lean, along + half / lean]);
      }
    }
    if (!gaps.length) return [run];
    const left = [];
    let from = 0;
    for (const [low, high] of [...gaps.sort((a, b) => a[0] - b[0]), [length, length]]) {
      if (low - from >= 1) left.push([from, low]);
      from = Math.max(from, high);
    }
    return left.map(([low, high]) => {
      const at = distance => [start[0] + ux * distance, start[1] + uz * distance];
      return { ...run, start: at(low), end: at(high), posts: run.posts.filter(([x, z]) => { const along = (x - start[0]) * ux + (z - start[1]) * uz; return along >= low && along <= high; }) };
    });
  });
}

/** 난간 옆 보도(폭 `wide`)에서 같은 높이의 고가가 덮는 구간을 뺀 토막들. `cut`은 잘려서 생긴 끝이다(0 시작, 1 끝). */
export function footwayRuns(bridge, { start, end }, lines, [nx, nz], wide) {
  const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
  if (!length) return [];
  const u = [(end[0] - start[0]) / length, (end[1] - start[1]) / length], gaps = [];
  for (const { rows } of lines) {
    if (!rows) continue;
    for (let depth = 0; ; depth = Math.min(wide, depth + .7)) {
      const from = [start[0] + nx * depth, start[1] + nz * depth];
      for (let i = 1; i < rows.length; i++) if (Math.abs(rows[i - 1].y - bridge.deckY) <= step && Math.abs(rows[i].y - bridge.deckY) <= step) gaps.push(...covering(rows[i - 1], rows[i], from, u, length));
      if (depth >= wide) break;
    }
  }
  const left = [];
  let from = 0;
  for (const [low, high] of [...gaps.sort((a, b) => a[0] - b[0]), [length, length]]) {
    if (low - from >= 1) left.push([from, low]);
    from = Math.max(from, high);
  }
  const at = distance => [start[0] + u[0] * distance, start[1] + u[1] * distance];
  return left.map(([low, high]) => ({ start: at(low), end: at(high), cut: [low > 0, high < length] }));
}

const boxesOf = new WeakMap();
/** 외곽을 두른 상자. 물 수백 곳을 다리마다 다시 재지 않는다. */
function boxOnce(body) {
  if (!boxesOf.has(body.ring)) boxesOf.set(body.ring, boxOf(body));
  return boxesOf.get(body.ring);
}

/** 난간을 세울 변. 가장 긴 변의 18%보다 짧은 변은 버리고, 물 위에 걸친 변이 있으면 그 변만 쓴다. */
function railEdges(bridge, water) {
  const edges = bridge.ring.slice(1).map((b, index) => {
    const a = bridge.ring[index];
    return { a, b, length: Math.hypot(b[0] - a[0], b[1] - a[1]) };
  });
  const longest = Math.max(...edges.map(edge => edge.length));
  const eligible = edges.filter(edge => edge.length >= Math.max(2.5, longest * .18));
  const [west, north, east, south] = boxOf(bridge, .01), below = water.filter(body => { const box = boxOnce(body); return box[0] <= east && box[2] >= west && box[1] <= south && box[3] >= north; });
  const crossing = !below.length ? [] : eligible.filter(({ a, b }) => [.17, .36, .5, .64, .83].some(fraction =>
    below.some(body => containsPoint(body, pointAt(a, b, fraction))),
  ));
  const threshold = Math.max(3.5, Math.min(bridge.widthM * 1.16, longest * .7));
  return crossing.length ? crossing : eligible.filter(({ length }) => length >= threshold);
}
const postStep = 4.5;
const railRun = ({ a, b, length }) => {
  const inset = Math.min(.25 / length, .09);
  const posts = Array.from({ length: Math.max(1, Math.ceil(length / postStep)) }, (_, index) =>
    pointAt(a, b, (2 + index * postStep) / (length + 4)));
  return { start: pointAt(a, b, inset), end: pointAt(a, b, 1 - inset), posts, normal: [(b[1]-a[1])/length, (a[0]-b[0])/length] };
};

export const bridgeRails = (bridge, water = []) => railEdges(bridge, water).map(railRun);

const straight = Math.cos(Math.PI / 6);
/** 물을 건너는 큰 찻길 다리. 둘레를 여러 점으로 적어 한 변이 다리의 한 토막뿐이다. */
export function bigDeck(deck) {
  if (!deck.crossesWater || !(deck.widthM >= 8) || !(deck.ring?.length > 5)) return false;
  const [west, north, east, south] = boxOf(deck);
  return Math.hypot(east - west, south - north) > 260;
}

/** 둘레와 구멍의 변을 30도 안에서 이어지는 줄로 묶는다. 다리 끝을 가로막는 변처럼 상판 폭의 1.5배보다 짧은 줄은 뺀다. */
export function deckSides({ ring, holes = [] }) {
  const rows = [ring, ...holes].map(points => points.slice(1).map((b, i) => {
    const a = points[i], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return { a, b, length, way: [(b[0] - a[0]) / length, (b[1] - a[1]) / length] };
  }).filter(({ length }) => length > .01));
  const long = edges => edges.reduce((sum, { length }) => sum + length, 0), area = points => Math.abs(points.slice(1).reduce((sum, [x, z], i) => sum + points[i][0] * z - x * points[i][1], 0)) / 2;
  const wide = 2 * (area(ring) - holes.reduce((sum, hole) => sum + area(hole), 0)) / rows.reduce((sum, edges) => sum + long(edges), 0);
  return rows.flatMap(edges => {
    const turns = i => { const a = edges.at(i - 1).way, b = edges[i].way; return a[0] * b[0] + a[1] * b[1] < straight; };
    const first = Math.max(0, edges.findIndex((_, i) => turns(i))), sides = [];
    for (let k = 0; k < edges.length; k++) {
      const i = (first + k) % edges.length;
      if (!k || turns(i)) sides.push([]);
      sides.at(-1).push(edges[i]);
    }
    return sides;
  }).filter(side => long(side) > wide * 1.5);
}

/** 상판 바깥의 점에 같은 높이(1m 안)의 다른 상판이나 고가, 차선이 이어지는지 묻는 함수. `lines`는 `drivingLines`의 목록이다. */
export function besideDeck(deck, bridges, lines) {
  const level = y => Math.abs(y - deck.deckY) <= 1, near = bridges.filter(other => other.ring?.length > 3 && level(other.deckY));
  const strips = lines.flatMap(({ rows = [] }) => rows.slice(1).flatMap((b, i) => { const a = rows[i]; return level(a.y) || level(b.y) ? [{ ring: [a.l, b.l, b.r, a.r, a.l], holes: [] }] : []; }));
  // 옆 상판으로 갈라져 나가는 차선의 가운데 토막. 폭 전체로 보면 상판이 좁아지는 자리에서 난간이 빠진다.
  const lanes = near.flatMap(other => deckLanes(other).flatMap(({ path, widthM }) => path.slice(1).map((b, i) => {
    const a = path[i], long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (b[1] - a[1]) / long * widthM * .35, z = (a[0] - b[0]) / long * widthM * .35;
    return { ring: [[a[0] + x, a[1] + z], [b[0] + x, b[1] + z], [b[0] - x, b[1] - z], [a[0] - x, a[1] - z], [a[0] + x, a[1] + z]], holes: [] };
  })));
  const on = areaIndex([...near.filter(other => other !== deck), ...strips, ...lanes]);
  return (x, z) => Boolean(on(x, z));
}

/** 그릴 난간. `bridgeRails`는 가장 긴 변의 18%보다 짧은 변을 버리므로 둘레를 여러 점으로 적은 큰 다리는 한두 토막에만 난간이 남는다. 큰 다리는 이어지는 변을 한 줄로 보고 줄마다 세운다.
 * `joined(x, z)`는 상판 바깥의 그 자리에 같은 높이의 상판이나 고가가 이어지는지이다. 이어지는 자리에는 세우지 않는다.
 * 땅의 높이와 전투의 칸은 `bridgeRails`를 그대로 쓴다. */
export function deckRails(bridge, water, joined = () => false) {
  const chosen = railEdges(bridge, water), runs = chosen.map(railRun);
  if (!bigDeck(bridge)) return runs;
  for (const side of deckSides(bridge)) {
    let travelled = 0;
    side.forEach(({ a, b, length, way: [ux, uz] }, index) => {
      const from = travelled;
      travelled += length;
      const known = chosen.findIndex(edge => edge.a === a && edge.b === b);
      // 줄이 이어지는 모서리에서는 난간과 보도를 끊지 않는다.
      if (known >= 0) return void Object.assign(runs[known], index && { start: a }, index < side.length - 1 && { end: b });
      const normal = [uz, -ux], middle = pointAt(a, b, .5), out = [1, -1].find(sign => !containsPoint(bridge, [middle[0] + normal[0] * sign * .5, middle[1] + normal[1] * sign * .5])) ?? 1;
      const at = distance => [a[0] + ux * distance, a[1] + uz * distance], parts = Math.ceil(length / 4);
      const free = i => i < parts && [.05, .5, .95].every(t => { const [x, z] = at((i + t) * length / parts); return !joined(x + normal[0] * out * .8, z + normal[1] * out * .8); });
      for (let i = 0; i < parts; i++) {
        if (!free(i)) continue;
        const low = i * length / parts, posts = [];
        while (free(i + 1)) i++;
        const high = (i + 1) * length / parts;
        for (let post = Math.ceil((from + low) / postStep) * postStep - from; post <= high; post += postStep) posts.push(at(post));
        runs.push({ start: at(low), end: at(high), posts, normal });
      }
    });
  }
  return runs;
}

import { areaIndex, boxIndex } from './area-index.js';
import { bridgeSites } from './bridge-sites.js';
import { recordedRoles } from './water-walls.js';
import { groundSampler } from './spatial.js';
import { drain } from '../world-real/steps.js';
import lakes from './lake-levels.json' with { type: 'json' };
import mouths from './water-mouths.json' with { type: 'json' };
import seams from './water-seams.json' with { type: 'json' };

const wall = 2.1, bank = .7, opening = 3, reach = [[10, 0], [7, 7], [0, 10], [-7, 7], [-10, 0], [-7, -7], [0, -10], [7, -7]];
// As tools/geography/brooks.py: water wider than this lies level. A sliver smaller than `sliver` at a tile's corner follows its brook.
const wideWidth = 18, sliver = 1000;
// A wide water lies this far below the low ground of its own shore.
const below = .2;
// A brook rises to the river it meets over this last stretch.
const mouth = 60;
// 서울의 개울은 벽 기록이 `walled` 안에 있으면 벽 높이만큼, `open` 밖이면 둑 깊이만큼 낮고 그 사이는 거리에 따라 잇는다(m).
const walled = 7, open = 22;

export const hanRiver = 'streams/water/434';
const paldangLake = 'streams/water/21';

/** 조각의 네 변(서, 북, 동, 남)에서 이웃 조각의 물과 함께 쓰는 수면. 선 하나는 `[자리, 높이, 자리, 높이, …]` 다.
 * 조각은 저마다 제 땅만 보고 수면을 정하므로, 두 조각을 함께 열어 정한 높이(tools/geography/water-seams.mjs)를 서울의 조각이 읽는다. */
function seamsOf({ seams: given, manifest: { id, recordedWalls } }) {
  if (given || !recordedWalls || !id) return given ?? [];
  const [east, south] = id.split('_').map(Number);
  return [seams[`${east - 1}_${south}`]?.e, seams[`${east}_${south - 1}`]?.s, seams[id]?.e, seams[id]?.s];
}

/** 변 위의 자리 `at` 에서 선의 높이. 선 밖은 가까운 끝의 높이다. */
function along(line, at) {
  let i = 2;
  while (i < line.length - 2 && line[i] < at) i += 2;
  const [a, ya, b, yb] = line.length > 2 ? line.slice(i - 2, i + 2) : [line[0], line[1], line[0], line[1]];
  return b > a ? ya + (yb - ya) * Math.max(0, Math.min(1, (at - a) / (b - a))) : ya;
}

// 조각의 한강 기록은 잠실 수중보 양쪽의 수면을 각각 4m와 9m로 둔다.
export function hanWaterY(east) {
  const part = Math.max(0, Math.min(1, (east - 208200) / 240));
  return 4 + 5 * part;
}

/** The river lies level. A brook runs down with the land: low between grass banks in a river zone, and a wall's height below the street elsewhere.
 * Below a photographed bridge it runs deeper, so the opening shows. The contours do not record its bed.
 * Wide water of the city's stream records and of the satellite cover lies at the level of its own shore (`wideLevels`).
 * `river(x, z)` is the level a tile draws its rivers at and `han(x)` the Han. Without them they lie at the scene's `waterY`.
 * `waterY` is one number for a whole tile and may lie above its valleys, so away from a river it does not hold a brook up. */
export function waterLevel(data, river = () => data.elevation.waterY, han = river) {
  const { elevation, surface } = data, ground = groundSampler(elevation), zone = areaIndex(surface.riverZone ?? []), sites = bridgeSites(data).map(({ deck }) => [...deck.point, deck.deckY - opening]);
  const rivers = surface.water.filter(water => water.role !== 'stream' || water.sourceId === hanRiver), inRiver = areaIndex(rivers);
  const levelOf = item => item.mouth ? wideLevels(data)(item) : item.level !== undefined ? () => item.level : item.sourceId === hanRiver ? han : river;
  const mouths = boxIndex(rivers.flatMap(item => edgesOf(item, data.manifest.bounds).map(([a, b]) => [Math.min(a[0], b[0]) - mouth, Math.min(a[1], b[1]) - mouth, Math.max(a[0], b[0]) + mouth, Math.max(a[1], b[1]) + mouth, a, b, item])));
  const walling = data.manifest.recordedWalls ? wallShare(data, sites) : () => 1;
  const { bounds } = data.manifest, seam = seamsOf(data);
  /** 60m 안에 있는 변마다, 가장 가까운 자리와 그 자리의 함께 쓰는 수면. */
  function shared(x, z) {
    const points = [];
    seam.forEach((lines, side) => {
      const axis = side % 2, edge = bounds?.[side], at = axis ? x : z;
      if (lines && Math.abs((axis ? z : x) - edge) < mouth) for (const line of lines) {
        const near = Math.max(line[0], Math.min(line.at(-2), at));
        if (Math.abs(near - at) < mouth) points.push(axis ? [near, edge, along(line, near)] : [edge, near, along(line, near)]);
      }
    });
    return points;
  }
  const brook = (x, z) => {
    const low = Math.min(...reach.map(([dx, dz]) => ground(x + dx, z + dz)));
    let level = low - (zone(x, z) ? bank : bank + (wall - bank) * walling(x, z));
    for (const [px, pz, under] of sites) {
      const away = Math.hypot(px - x, pz - z);
      if (away < 90 && level > under) level += (under - level) * (1 - Math.max(0, away - 35) / 55);
    }
    let away = mouth, met;
    for (const [, , , , a, b, item] of mouths(x, z)) {
      const distance = distanceToSegment(x, z, a, b);
      if (distance < away) [away, met] = [distance, item];
    }
    if (met) level += Math.max(0, Math.min(levelOf(met)(x, z), low - below) - level) * (1 - away / mouth);
    // 조각 변에서는 이웃 조각의 물과 같은 높이가 되고, 차이에 따라 22~60m 안쪽에서 제 높이로 돌아온다.
    let turn = 0, weight = 0;
    for (const [px, pz, y] of shared(x, z)) {
      const gap = Math.hypot(px - x, pz - z), near = 1 - gap / Math.max(open, Math.min(mouth, Math.abs(y - level) * 20));
      if (near <= 0) continue;
      const w = near / (gap * gap + 1e-6);
      turn += (y - level) * near * w;
      weight += w;
    }
    return weight ? Math.min(level + turn / weight, low - below) : level;
  };
  const openWater = (x, z) => { const item = inRiver(x, z); return item ? levelOf(item)(x, z) : brook(x, z); };
  const wide = surface.water.filter(isWide);
  if (!wide.length) return rivers.length ? openWater : brook;
  const levels = wideLevels(data), inside = areaIndex(wide), shores = boxIndex(wide.flatMap(item => edgesOf(item, data.manifest.bounds).map(([a, b]) => [Math.min(a[0], b[0]) - 6, Math.min(a[1], b[1]) - 6, Math.max(a[0], b[0]) + 6, Math.max(a[1], b[1]) + 6, a, b, item])));
  return (x, z) => {
    const item = inside(x, z) ?? shores(x, z).find(([, , , , a, b]) => distanceToSegment(x, z, a, b) < 6)?.[6];
    return item ? levels(item)(x, z) : openWater(x, z);
  };
}

/** How much of a wall's depth a brook takes at a point: 1 beside a recorded wall or a photographed bridge, 0 away from both. */
function wallShare(data, sites) {
  const near = boxIndex((data.street.fences ?? []).filter(row => recordedRoles.has(row.role)).flatMap(row => row.path.slice(1).map((b, index) => {
    const a = row.path[index];
    return [Math.min(a[0], b[0]) - open, Math.min(a[1], b[1]) - open, Math.max(a[0], b[0]) + open, Math.max(a[1], b[1]) + open, a, b];
  })));
  return (x, z) => {
    let away = open;
    for (const [, , , , a, b] of near(x, z)) away = Math.min(away, distanceToSegment(x, z, a, b));
    // 촬영하는 다리 옆 60m 에는 벽이 선다(`embanked`).
    for (const [px, pz] of sites) away = Math.min(away, walled + Math.max(0, Math.hypot(px - x, pz - z) - 60));
    return Math.max(0, Math.min(1, (open - away) / (open - walled)));
  };
}

/** Whether masonry holds both sides of a brook, as it does beside a photographed bridge. */
export const embanked = data => (x, z) => bridgeSites(data).some(({ deck: { point } }) => Math.hypot(point[0] - x, point[1] - z) < 60);

export const isWide = water => water.role === 'stream' && water.wide === true;
export const isBrook = water => water.role === 'stream' && !water.wide;
/** 수면 높이가 하나로 정해진 호수(lake-levels.json). `settleWideWater` 뒤에 읽는다. */
export const isLake = water => water.level !== undefined && !water.mouth;

function distanceToSegment(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], length = dx * dx + dz * dz;
  const part = length ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / length)) : 0;
  return Math.hypot(x - a[0] - dx * part, z - a[1] - dz * part);
}

const signedArea = ring => ring.slice(1).reduce((sum, b, index) => sum + ring[index][0] * b[1] - b[0] * ring[index][1], 0) / 2;

/** The edges of an area that are its shore: not those the tile or region cut, as in shoreline.js. */
function edgesOf(item, bounds) {
  const cut = (a, b) => bounds.some((edge, index) => Math.abs(a[index % 2] - edge) < 7 && Math.abs(b[index % 2] - edge) < 7);
  return [item.ring, ...item.holes].flatMap(ring => ring.slice(1).map((b, index) => [ring[index], b]).filter(([a, b]) => !cut(a, b)));
}

/** The cells of a square grid `step` metres apart over `bounds` that lie inside any of `areas`, row by row. Edges are crossed along each row. */
function rasterize(areas, [west, north, east, south], step) {
  const cols = Math.round((east - west) / step) + 1, rows = Math.round((south - north) / step) + 1, inside = new Uint8Array(cols * rows);
  // The rows on the edges are read just inside, where a neighbour's outline that ends at the edge is read alike.
  const lines = Float64Array.from({ length: rows }, (_, row) => Math.min(south - .01, Math.max(north + .01, north + row * step)));
  for (const { ring, holes } of areas) {
    const met = new Map();
    // 변마다 닿는 줄만 본다. 줄마다 모든 변을 보면 물가가 긴 조각에서 5ms가 걸린다.
    for (const each of [ring, ...holes]) for (let i = 1; i < each.length; i++) {
      const [ax, az] = each[i - 1], [bx, bz] = each[i];
      const from = Math.max(0, Math.floor((Math.min(az, bz) - north) / step) - 1), to = Math.min(rows - 1, Math.ceil((Math.max(az, bz) - north) / step) + 1);
      for (let row = from; row <= to; row++) {
        const z = lines[row];
        if ((az > z) === (bz > z)) continue;
        const crossing = ax + (bx - ax) * (z - az) / (bz - az), here = met.get(row);
        if (here) here.push(crossing); else met.set(row, [crossing]);
      }
    }
    for (const [row, crossings] of met) {
      crossings.sort((p, q) => p - q);
      for (let k = 0; k + 1 < crossings.length; k += 2) {
        const from = Math.max(0, Math.ceil((crossings[k] - west) / step - 1e-6)), to = Math.min(cols - 1, Math.floor((crossings[k + 1] - west) / step + 1e-6));
        for (let col = from; col <= to; col++) inside[row * cols + col] ^= 1;
      }
    }
  }
  return { inside, cols, rows };
}

/** Closed outlines where `field` (values on the grid's points, row by row) crosses one half, by marching squares.
 * Points outside the grid count as dry, so water that reaches the edge is closed along it. Outlines keep water on the same side as the data's outer rings. */
function outlines(field, cols, rows, [west, north, east, south], step) {
  const value = (col, row) => col < 0 || row < 0 || col >= cols || row >= rows ? 0 : field[row * cols + col];
  const point = (col, row) => [Math.min(east, Math.max(west, west + col * step)), Math.min(south, Math.max(north, north + row * step))];
  // Where the outline crosses the side between two grid points.
  const cross = (c0, r0, c1, r1) => {
    // Never on a grid point itself, where two outlines would meet.
    const a = value(c0, r0), b = value(c1, r1), part = Math.min(.999, Math.max(.001, Math.abs(b - a) < 1e-9 ? .5 : (.5 - a) / (b - a)));
    return point(c0 + (c1 - c0) * part, r0 + (r1 - r0) * part);
  };
  const next = new Map(), key = ([x, z]) => x.toFixed(3) + ',' + z.toFixed(3);
  const link = (a, b) => { if (key(a) !== key(b)) next.set(key(a), [a, b]); };
  for (let row = -1; row < rows; row++) for (let col = -1; col < cols; col++) {
    const nw = value(col, row) > .5, ne = value(col + 1, row) > .5, se = value(col + 1, row + 1) > .5, sw = value(col, row + 1) > .5;
    if (nw === ne && ne === se && se === sw) continue;
    const n = () => cross(col, row, col + 1, row), e = () => cross(col + 1, row, col + 1, row + 1), s = () => cross(col, row + 1, col + 1, row + 1), w = () => cross(col, row, col, row + 1);
    // Each segment runs with the water on its right as the grid is drawn (x east, z south); the rings come out with a positive area.
    switch (nw | ne << 1 | se << 2 | sw << 3) {
      case 1: link(n(), w()); break;
      case 2: link(e(), n()); break;
      case 3: link(e(), w()); break;
      case 4: link(s(), e()); break;
      case 5: if ((value(col, row) + value(col + 1, row) + value(col + 1, row + 1) + value(col, row + 1)) / 4 > .5) { link(s(), w()); link(n(), e()); } else { link(n(), w()); link(s(), e()); } break;
      case 6: link(s(), n()); break;
      case 7: link(s(), w()); break;
      case 8: link(w(), s()); break;
      case 9: link(n(), s()); break;
      case 10: if ((value(col, row) + value(col + 1, row) + value(col + 1, row + 1) + value(col, row + 1)) / 4 > .5) { link(w(), n()); link(e(), s()); } else { link(e(), n()); link(w(), s()); } break;
      case 11: link(e(), s()); break;
      case 12: link(w(), e()); break;
      case 13: link(n(), e()); break;
      case 14: link(w(), n()); break;
    }
  }
  const rings = [];
  for (const start of [...next.keys()]) {
    if (!next.has(start)) continue;
    const ring = [];
    let at = start;
    while (next.has(at)) {
      const [a, b] = next.get(at);
      next.delete(at);
      ring.push(a);
      at = key(b);
    }
    if (ring.length > 2) rings.push(simplify([...ring, ring[0]], .6));
  }
  return rings;
}

/** Douglas–Peucker over a closed ring, keeping its first point. */
function simplify(ring, tolerance) {
  const keep = new Uint8Array(ring.length);
  keep[0] = keep[ring.length - 1] = 1;
  const stack = [[0, ring.length - 1]];
  // A closed ring's two ends are one point: its farthest point splits it first.
  let far = 0, most = -1;
  for (let i = 1; i < ring.length - 1; i++) { const d = Math.hypot(ring[i][0] - ring[0][0], ring[i][1] - ring[0][1]); if (d > most) [far, most] = [i, d]; }
  if (far) { keep[far] = 1; stack.splice(0, 1, [0, far], [far, ring.length - 1]); }
  while (stack.length) {
    const [from, to] = stack.pop();
    let index = 0, distance = tolerance;
    for (let i = from + 1; i < to; i++) {
      const d = distanceToSegment(ring[i][0], ring[i][1], ring[from], ring[to]);
      if (d > distance) [index, distance] = [i, d];
    }
    if (index) { keep[index] = 1; stack.push([from, index], [index, to]); }
  }
  return ring.filter((_, i) => keep[i]).map(([x, z]) => [Math.round(x * 100) / 100, Math.round(z * 100) / 100]);
}

/** Points within `clear` of one that is set, along lines of `count` points `next` apart. */
function spread(from, lines, count, line, next, clear) {
  const into = new Uint8Array(from.length), sums = new Int32Array(count + 1);
  for (let a = 0; a < lines; a++) {
    const first = a * line;
    for (let b = 0; b < count; b++) sums[b + 1] = sums[b] + from[first + b * next];
    if (!sums[count]) continue;
    for (let b = 0; b < count; b++) into[first + b * next] = sums[Math.min(count, b + clear + 1)] - sums[Math.max(0, b - clear)] > 0 ? 1 : 0;
  }
  return into;
}

/** Open water of the cover, read between its 10 m cells, away from the river and brooks the map already has: `field` on the grid's points, and how many of them no outline holds. */
function openWater(cover, grid, others, [west, north], step) {
  const { cols, rows, inside } = grid, open = new Uint8Array(cover.rows * cover.cols);
  for (let i = 0; i < open.length; i++) open[i] = cover.cells[i] === '7' ? 1 : 0;
  const at = (col, row) => col >= 0 && row >= 0 && col < cover.cols && row < cover.rows ? open[row * cover.cols + col] : 0;
  const wet = (x, z) => {
    const u = (x - cover.origin[0]) / cover.pitch, v = (z - cover.origin[1]) / cover.pitch, c = Math.floor(u), r = Math.floor(v), a = u - c, b = v - r;
    return at(c, r) * (1 - a) * (1 - b) + at(c + 1, r) * a * (1 - b) + at(c, r + 1) * (1 - a) * b + at(c + 1, r + 1) * a * b;
  };
  // Within 3 points of the other water, along the row and then along the column.
  const near = spread(spread(others.inside, rows, cols, cols, 1, 3), cols, rows, 1, cols, 3), field = new Float32Array(cols * rows);
  let missing = 0;
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const index = row * cols + col, water = near[index] ? 0 : wet(west + col * step, north + row * step);
    if (water > .5 && !inside[index]) missing++;
    field[index] = Math.max(water, inside[index] && !others.inside[index] ? 1 : 0);
  }
  return { field, missing };
}

/** Marks the stream outlines wide enough to lie level: twice the area over the shore, as tools/geography/brooks.py measures,
 * where the edges the tile cut are not shore. A tile at the city's edge has its lake or river only where the city's records reach;
 * where the satellite cover (ESA WorldCover 2021, class 80) shows open water no outline holds, the tile's wide water is drawn again
 * from both at `step` metres. Runs alike on the page and in the worker, so the ground's water mask and the water meet. */
export function settleWideWater(data, step = 6) {
  const { bounds, id } = data.manifest, water = data.surface.water, still = lakes[id] ?? {}, falling = mouths[id] ?? {};
  // 광주시 하천 기록이 끊긴 팔당호 경계. 잘린 물은 작아도 호수에 넣고, 위성 물 칸으로 빈 부분을 잇는다.
  const paldangEdge = id === '16_5' || id === '16_6';
  const completePaldang = paldangEdge && water.some(item => item.role === 'stream' && item.sourceId === paldangLake);
  for (const item of water) {
    // 여러 조각에 걸친 호수도 수면은 하나다(tools/geography/lake-levels.mjs).
    if (still[item.id] !== undefined) item.level = still[item.id];
    // 큰 강으로 흘러드는 하구는 `level` 에서 강 수면까지 기울어 내려간다.
    if (falling[item.id]) item.mouth = falling[item.id];
    if (item.role !== 'stream') continue;
    // 이웃 조각에서 잘려 온 작은 조각도 호수의 일부라 넓은 물로 그린다.
    if (item.level !== undefined || completePaldang && item.sourceId === paldangLake) { item.wide = true; continue; }
    const area = Math.abs(signedArea(item.ring)) - item.holes.reduce((sum, hole) => sum + Math.abs(signedArea(hole)), 0);
    const shore = edgesOf(item, bounds).reduce((sum, [a, b]) => sum + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
    if (area >= sliver && (!shore || 2 * area / shore >= wideWidth)) item.wide = true;
  }
  const cover = data.elevation.cover;
  if (!cover?.cells) return data;
  let cells = 0;
  for (let row = 0; row < cover.rows; row++) for (let col = 0; col < cover.cols; col++) {
    const x = cover.origin[0] + col * cover.pitch, z = cover.origin[1] + row * cover.pitch;
    if (cover.cells[row * cover.cols + col] === '7' && x >= bounds[0] && x <= bounds[2] && z >= bounds[1] && z <= bounds[3]) cells++;
  }
  if (cells * cover.pitch * cover.pitch < 20000) return data;
  const grid = rasterize(water, bounds, step), others = rasterize(water.filter(item => !isWide(item)), bounds, step), { cols, rows } = grid;
  const { field, missing } = openWater(cover, grid, others, bounds, step);
  // Fewer than 2 ha of open water the outlines leave out keeps the tile's own outlines.
  if (!missing || !completePaldang && missing * step * step < 20000) return data;
  const wide = water.filter(isWide), rings = outlines(field, cols, rows, bounds, step);
  const outer = rings.filter(ring => signedArea(ring) > 0 && signedArea(ring) > sliver), holes = rings.filter(ring => signedArea(ring) < 0);
  const made = outer.map((ring, index) => ({ id: 'cover/water:' + data.manifest.id + ':' + index, source: 'cover', sourceId: 'esa-worldcover-2021', role: 'stream', wide: true, ring, holes: [],
    flows: wide.flatMap(item => item.flows ?? []), weirs: index ? [] : wide.flatMap(item => item.weirs ?? []) }));
  for (const hole of holes) made.find(item => insideRing(hole[0], item.ring))?.holes.push(hole);
  for (const item of made) item.point = interiorPoint(item);
  data.surface.water = [...water.filter(item => !isWide(item)), ...made];
  return data;
}

function insideRing([x, z], ring) {
  let inside = false;
  for (let i = 1; i < ring.length; i++) {
    const [ax, az] = ring[i - 1], [bx, bz] = ring[i];
    if ((az > z) !== (bz > z) && x < ax + (bx - ax) * (z - az) / (bz - az)) inside = !inside;
  }
  return inside;
}

/** A point inside an area: the middle of the longest run across it along the row through its middle. */
function interiorPoint({ ring, holes }) {
  const zs = ring.map(([, z]) => z), z = (Math.min(...zs) + Math.max(...zs)) / 2 + .013, crossings = [];
  for (const each of [ring, ...holes]) for (let i = 1; i < each.length; i++) {
    const [ax, az] = each[i - 1], [bx, bz] = each[i];
    if ((az > z) !== (bz > z)) crossings.push(ax + (bx - ax) * (z - az) / (bz - az));
  }
  crossings.sort((p, q) => p - q);
  let best = [ring[0][0], ring[0][1]], longest = -1;
  for (let k = 0; k + 1 < crossings.length; k += 2) if (crossings[k + 1] - crossings[k] > longest) [best, longest] = [[(crossings[k] + crossings[k + 1]) / 2, z], crossings[k + 1] - crossings[k]];
  return best.map(value => Math.round(value * 100) / 100);
}

const settled = new WeakMap();
/** The level of each wide water: the low ground of its own shore, carried across it. Each shore point takes the lowest shore ground
 * within 300 m, and the water between them the average of these weighted by the inverse square of the distance, so a lake lies flat
 * and a river runs down with its banks without standing above them. Without shore it lies on the middle of its ground.
 * Within 120 m of the tile's edge it turns to the lowest ground where it crosses the edge, which the tile beyond reads alike.
 * 서울에서 이웃 조각의 물과 수면이 어긋나는 변은 두 조각을 함께 보고 정한 높이를 쓴다(`seamsOf`). */
export const wideLevels = data => shoreLevels(data).levels;

/** 물가의 점 `from` 부터 `to` 까지, 300m 안의 물가에서 가장 낮은 땅을 `low` 에 적는다. */
function lowestShore(samples, low, from, to) {
  for (let at = from; at < to; at++) {
    const [x, z, y] = samples[at];
    let least = y;
    for (const [sx, sz, sy] of samples) if (sy < least && (sx - x) ** 2 + (sz - z) ** 2 < 90000) least = sy;
    low.push([x, z, least]);
  }
}
/** 격자의 한 줄에 물가의 높이를 거리의 제곱으로 나눠 고르게 편다. */
function spreadLevel(used, grid, cols, row, west, z, span) {
  for (let col = 0; col < cols; col++) {
    const x = west + col * span;
    let sum = 0, weight = 0;
    for (const [sx, sz, sy] of used) {
      const w = 1 / ((sx - x) ** 2 + (sz - z) ** 2 + 1);
      sum += sy * w;
      weight += w;
    }
    grid[row * cols + col] = sum / weight - below;
  }
}

function shoreLevels(data) {
  if (settled.has(data)) return settled.get(data);
  const ground = groundSampler(data.elevation), bounds = data.manifest.bounds, made = new Map(), blend = 120, seam = seamsOf(data);
  /** 물 하나의 높이를 셈한다. 물가가 긴 호수 하나에 9ms가 걸려 물가의 점과 격자의 줄 사이에서 쉰다. */
  function* levelSteps(item) {
    if (made.has(item)) return made.get(item);
    const met = item.mouth && data.surface.water.find(other => other.id === item.mouth.meets);
    if (met) {
      // 만나는 강의 물가에서는 그 수면이고, `runM` 만큼 떨어지면 제 높이 `level` 이 된다.
      const low = yield* levelSteps(met), edges = [met.ring, ...met.holes].flatMap(ring => ring.slice(1).map((b, index) => [ring[index], b]));
      const sloped = (x, z) => {
        let away = item.mouth.runM;
        for (const [a, b] of edges) away = Math.min(away, distanceToSegment(x, z, a, b));
        const from = low(x, z);
        return from + (item.level - from) * away / item.mouth.runM;
      };
      made.set(item, sloped);
      return sloped;
    }
    if (item.level !== undefined) { const still = () => item.level; made.set(item, still); return still; }
    const samples = [];
    for (const [a, b] of edgesOf(item, bounds)) {
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (let along = 0; along < length; along += 8) {
        const x = a[0] + (b[0] - a[0]) * along / length, z = a[1] + (b[1] - a[1]) * along / length;
        samples.push([x, z, ground(x, z)]);
      }
    }
    let base;
    if (!samples.length) {
      const [west, north, east, south] = bounds, heights = [];
      for (let z = north + 12; z < south; z += 24) for (let x = west + 12; x < east; x += 24) if (insideRing([x, z], item.ring)) heights.push(ground(x, z));
      const middle = (heights.sort((p, q) => p - q)[heights.length >> 1] ?? data.elevation.waterY) - below;
      base = () => middle;
    } else {
      yield;
      const low = [];
      for (let from = 0; from < samples.length; from += 250) { lowestShore(samples, low, from, Math.min(samples.length, from + 250)); yield; }
      // The average is worked out on a grid 32 m apart over the water from at most 400 of the shore points, and read between its points.
      const used = low.filter((_, index) => index % Math.ceil(low.length / 400) === 0);
      const xs = item.ring.map(([x]) => x), zs = item.ring.map(([, z]) => z), west = Math.min(...xs), north = Math.min(...zs), span = 32;
      const cols = Math.ceil((Math.max(...xs) - west) / span) + 2, rows = Math.ceil((Math.max(...zs) - north) / span) + 2, grid = new Float32Array(cols * rows);
      for (let row = 0; row < rows; row++) {
        spreadLevel(used, grid, cols, row, west, north + row * span, span);
        if (row % 8 === 7) yield;
      }
      base = (x, z) => {
        const u = Math.max(0, Math.min(cols - 1.001, (x - west) / span)), v = Math.max(0, Math.min(rows - 1.001, (z - north) / span)), c = Math.floor(u), r = Math.floor(v), a = u - c, b = v - r;
        return grid[r * cols + c] * (1 - a) * (1 - b) + grid[r * cols + c + 1] * a * (1 - b) + grid[(r + 1) * cols + c] * (1 - a) * b + grid[(r + 1) * cols + c + 1] * a * b;
      };
    }
    // Where the water crosses each edge of the tile: runs along the edge, each with the lowest ground on it.
    const crossings = bounds.map((edge, side) => {
      const axis = side % 2, runs = [];
      for (const ring of [item.ring, ...item.holes]) for (let i = 1; i < ring.length; i++) {
        const a = ring[i - 1], b = ring[i];
        if (Math.abs(a[axis] - edge) < .05 && Math.abs(b[axis] - edge) < .05) runs.push([Math.min(a[1 - axis], b[1 - axis]), Math.max(a[1 - axis], b[1 - axis])]);
      }
      runs.sort((p, q) => p[0] - q[0]);
      const merged = [];
      for (const run of runs) merged.length && run[0] - merged.at(-1)[1] < .5 ? merged.at(-1)[1] = Math.max(merged.at(-1)[1], run[1]) : merged.push([...run]);
      return merged.map(([from, to]) => {
        let least = Infinity;
        for (let at = from; at <= to + 1e-6; at += Math.max(.5, Math.min(6, (to - from) / 2))) least = Math.min(least, axis ? ground(at, edge) : ground(edge, at));
        // 이웃 조각과 함께 쓰는 수면이 있으면 그 높이다. 한강의 수면은 `han` 이 정한다.
        const lines = item.sourceId !== hanRiver && seam[side]?.filter(line => line[0] <= to && line.at(-2) >= from) || [];
        return [from, to, at => {
          let near = Infinity, y = least - below;
          for (const line of lines) {
            const gap = Math.max(0, line[0] - at, at - line.at(-2));
            if (gap < near) [near, y] = [gap, along(line, at)];
          }
          return y;
        }];
      });
    });
    const level = (x, z) => {
      let side = -1, away = blend;
      bounds.forEach((edge, index) => { const d = Math.abs((index % 2 ? z : x) - edge); if (d < away && crossings[index].length) [side, away] = [index, d]; });
      if (side < 0) return base(x, z);
      const at = side % 2 ? x : z, run = crossings[side].reduce((best, each) => {
        const gap = Math.max(0, each[0] - at, at - each[1]);
        return gap < best[1] ? [each, gap] : best;
      }, [null, Infinity])[0], t = 1 - away / blend, smooth = t * t * (3 - 2 * t);
      return base(x, z) + (run[2](Math.max(run[0], Math.min(run[1], at))) - base(x, z)) * smooth;
    };
    made.set(item, level);
    return level;
  }
  const found = { levels: item => made.get(item) ?? drain(levelSteps(item)), levelSteps };
  settled.set(data, found);
  return found;
}

/** How far down the ground gives way to water: under the scene's `waterY`, and under every brook, wide water and stretch of the Han that lies lower.
 * A tile with a hill beside the Han has a `waterY` above the river, and the river bed would cover the water. */
export const lowestWater = (...args) => drain(lowestWaterSteps(...args));

export function* lowestWaterSteps(data, river, han) {
  const level = waterLevel(data, river, han), { levels, levelSteps } = shoreLevels(data);
  yield;
  for (const item of data.surface.water) if (isWide(item)) yield* levelSteps(item);
  let low = data.elevation.waterY;
  for (const item of data.surface.water) if (item.mouth) for (const [x, z] of item.ring) low = Math.min(low, levels(item)(x, z) - .6);
  else if (item.level !== undefined) low = Math.min(low, item.level - .6);
  for (const item of data.surface.water) if (item.role === 'stream' || item.sourceId === hanRiver) {
    const at = item.sourceId === hanRiver ? han : isWide(item) ? levels(item) : level;
    for (const [x, z] of isWide(item) ? [item.point, ...item.ring] : item.ring) low = Math.min(low, at(x, z) - .6);
  }
  return low;
}

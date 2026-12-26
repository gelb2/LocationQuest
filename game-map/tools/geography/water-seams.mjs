// 서울의 이웃한 두 조각이 조각 변에서 함께 쓰는 수면을 표로 적는다. 정본: design/TERRAIN-DATA-CANON.md#맞닿은-물-면
//
//   node game-map/tools/geography/water-seams.mjs            game-map/src/mapped/water-seams.json 을 다시 쓴다
//   node game-map/tools/geography/water-seams.mjs --check    지금 표가 조각과 맞는지 본다
//   node game-map/tools/geography/water-seams.mjs --only 조각,…  그 조각에 닿는 변만 다시 적는다
//
// 개울과 넓은 물은 저마다 제 조각의 땅과 벽 기록만 보고 수면을 정해, 조각이 바뀌는 자리에서 높이가 어긋난다. 두 조각을 함께 열어 변의 2m 마다 높이 하나를 고른다.
// 한쪽이 강·한강·호수면 그 수면이다. 아니면 두 조각 가운데 낮은 쪽이고, 넓은 물은 변에서 40m 안의 제 물 자리 땅보다 높이 두지 않는다. 새 높이를 만들지 않는다.
import { readFileSync, writeFileSync } from 'node:fs';
import { index, sceneOf } from '../battle-starts.mjs';
import { groundSampler } from '../../src/mapped/spatial.js';
import { tileFrame } from '../../src/mapped/tile-index.js';
import { levelsOf } from '../../src/mapped/water-falls.js';
import { hanRiver, hanWaterY, isWide } from '../../src/mapped/water-level.js';

const table = new URL('../../src/mapped/water-seams.json', import.meta.url), half = index.grid.size / 2, step = 2, inset = .02;
// 물가의 땅과 수면의 차(water-level.js `below`), 강 자리의 땅을 수면보다 낮춘 깊이(elevation.py clear_surface).
const below = .2, dug = .55;
// 두 수면이 이만큼 어긋나거나, 넓은 물이 변에서 `band` 안의 제 땅보다 `float` 넘게 높으면 적는다.
const apart = .05, float = 1, band = 40;
// 변을 따라 수면이 이보다 가파르게 바뀌지 않는다. 선을 줄일 때 버리는 차이.
const slope = .05, loose = .02;
// 개울이 변의 수면을 따라 움직이는 거리(water-level.js `mouth`).
const reach = 60;
const frame = tileFrame(index, Object.keys(index.regions)[0]);

/** 조각 하나의 물 면과, 표를 읽지 않은 수면. */
export function opened(id) {
  const data = sceneOf(id), [ox, oz] = frame.middle(id);
  data.seams = [];
  return { water: data.surface.water, ground: groundSampler(data.elevation), levelOf: levelsOf(data, (x, z) => frame.level(x + ox, z + oz) ?? data.elevation.waterY, x => hanWaterY(frame.easting(ox + x))) };
}

/** 그 자리의 물 면. */
const waterAt = ({ water }, x, z) => water.find(({ ring, holes }) => {
  let inside = false;
  for (const each of [ring, ...holes]) for (let i = 1; i < each.length; i++) {
    const [ax, az] = each[i - 1], [bx, bz] = each[i];
    if ((az > z) !== (bz > z) && x < ax + (bx - ax) * (z - az) / (bz - az)) inside = !inside;
  }
  return inside;
});
/** 이웃에 맞추지 않고 제 높이를 지키는 물. */
const steady = item => item.sourceId === hanRiver || item.role !== 'stream' || item.level !== undefined || Boolean(item.mouth);

/** 한 조각의 한 변에서 자리 `at` 의 물과 높이. `face` 는 그 변이 x(0)인지 z(1)인지와 그 값, 안쪽 방향. */
function reading(tile, { axis, edge }, at) {
  const point = depth => axis ? [at, edge - Math.sign(edge) * depth] : [edge - Math.sign(edge) * depth, at], item = waterAt(tile, ...point(inset));
  if (!item) return;
  const [x, z] = point(0), y = tile.levelOf(item)(x, z);
  if (steady(item)) return { item, y, steady: true };
  // 넓은 물의 물가에서 6m 안에 든 개울은 그 물의 수면을 따르고 혼자 움직이지 않는다(water-level.js waterLevel).
  if (!isWide(item) && tile.water.some(other => isWide(other) && tile.levelOf(other)(x, z) === y)) return { item, y, steady: true };
  if (!isWide(item)) {
    // 개울은 10m 안의 가장 낮은 땅보다 0.2m 낮은 데까지 올라간다(water-level.js brook).
    const low = Math.min(...[[10, 0], [7, 7], [0, 10], [-7, 7], [-10, 0], [-7, -7], [0, -10], [7, -7]].map(([dx, dz]) => tile.ground(x + dx, z + dz)));
    return { item, y, most: low - below, own: y };
  }
  // 넓은 물의 변 높이는 변을 건너는 구간의 가장 낮은 땅보다 0.2m 낮다. 강 자리로 파 둔 땅이면 강의 수면까지 올라간다.
  let least = y + below;
  for (let depth = 0; depth <= band; depth += 5) if (waterAt(tile, ...point(Math.max(inset, depth))) === item) least = Math.min(least, tile.ground(...point(depth)));
  return { item, y, most: y + below + dug, own: y, least: least - below };
}

/** 변 하나에서 두 조각이 함께 물인 구간들. 자리마다 함께 쓰는 높이 `y` 와, 이웃에 맞추지 않는 물이 정한 높이인지(`held`). `off` 는 지금 수면이 그 높이와 다르다는 표시. */
export function seamRuns(here, there, side) {
  const axis = side === 'e' ? 0 : 1, runs = [];
  let rows, off = false;
  for (let at = -half + 1; at < half; at += step) {
    const a = reading(here, { axis, edge: half }, at), b = a && reading(there, { axis, edge: -half }, at);
    if (!a || !b) { rows = undefined; continue; }
    if (rows) rows.push({ at, a, b }); else runs.push(rows = [{ at, a, b }]);
  }
  const made = runs.map(rows => {
    // 넓은 물은 한 구간에서 한 높이다. 구간 안의 가장 낮은 값을 쓴다.
    for (const key of ['a', 'b']) {
      const least = new Map();
      for (const row of rows) if (row[key].least !== undefined) least.set(row[key].item, Math.min(least.get(row[key].item) ?? Infinity, row[key].least));
      for (const row of rows) if (row[key].least !== undefined) row[key].floor = least.get(row[key].item);
    }
    return rows.flatMap(({ at, a, b }) => {
      if (a.steady && b.steady) return [];
      if (a.steady || b.steady) return { at, a, b, held: true, y: Math.min((a.steady ? a : b).y, (a.steady ? b : a).most) };
      const wides = [a, b].filter(({ floor }) => floor !== undefined), brooks = [a, b].filter(({ floor }) => floor === undefined);
      const low = Math.min(...wides.map(({ own, floor }) => own - floor > float ? floor : own));
      return { at, a, b, y: wides.length ? Math.min(low, ...brooks.map(({ most }) => most)) : Math.min(a.own, b.own) };
    });
  }).filter(run => run.length);
  for (const { a, b, y } of made.flat()) for (const each of [a, b]) if (!each.steady && Math.abs(each.y - y) > apart) off = true;
  return { runs: made, off };
}

/** 이웃한 두 자리의 높이가 갑자기 바뀌지 않게 낮은 쪽으로 눕힌다. */
function ease(run) {
  for (const order of [run, run.toReversed()]) for (let k = 1; k < order.length; k++) if (!order[k].held) order[k].y = Math.min(order[k].y, order[k - 1].y + slope * step);
}

/** 곧은 자리의 점을 줄인다(Douglas–Peucker, 높이의 차로 잰다). */
function thin(line) {
  const keep = new Set([0, line.length - 1]), stack = [[0, line.length - 1]];
  while (stack.length) {
    const [from, to] = stack.pop();
    let worst = loose, at;
    for (let i = from + 1; i < to; i++) {
      const off = Math.abs(line[i][1] - (line[from][1] + (line[to][1] - line[from][1]) * (line[i][0] - line[from][0]) / (line[to][0] - line[from][0])));
      if (off > worst) [worst, at] = [off, i];
    }
    if (at) { keep.add(at); stack.push([from, at], [at, to]); }
  }
  const kept = line.filter((_, i) => keep.has(i));
  return kept.every(([, y]) => Math.abs(y - kept[0][1]) <= loose) ? [[kept[0][0], Math.min(...kept.map(([, y]) => y))], [kept.at(-1)[0], Math.min(...kept.map(([, y]) => y))]] : kept;
}

/** 모든 변(또는 `only` 조각에 닿는 변)의 표 `{ 조각: { e: [선, …], s: [선, …] } }`. 선은 `[자리, 높이, 자리, 높이, …]`. */
export function seamTable(only) {
  const cells = Object.keys(index.tiles).map(id => id.split('_').map(Number)).sort((a, b) => a[1] - b[1] || a[0] - b[0]), kept = new Map(), edges = new Map();
  const tile = id => { if (!kept.has(id)) kept.set(id, opened(id)); return kept.get(id); };
  // 모서리의 높이는 네 조각이 함께 정하므로 둘레의 조각까지 읽고, 적는 것은 `only` 에 닿는 변이다.
  const around = only && new Set([...only].flatMap(id => { const [east, south] = id.split('_').map(Number); return [-1, 0, 1].flatMap(dx => [-1, 0, 1].map(dz => `${east + dx}_${south + dz}`)); }));
  for (const [east, south] of cells) {
    const id = `${east}_${south}`;
    for (const [side, other] of [['e', `${east + 1}_${south}`], ['s', `${east}_${south + 1}`]]) {
      if (!index.tiles[other] || only && !(around.has(id) && around.has(other))) continue;
      if (!tile(id).water.length || !tile(other).water.length) continue;
      const edge = seamRuns(tile(id), tile(other), side);
      if (edge.runs.length) edges.set(`${id}${side}`, { id, other, side, east, south, ...edge });
    }
    for (const other of kept.keys()) if (Number(other.split('_')[1]) < south) kept.delete(other);
  }
  for (const { runs } of edges.values()) runs.forEach(ease);
  // 네 조각이 만나는 모서리를 물이 덮으면 그 모서리에 닿는 변들도 한 높이다. 어긋난 변과 모서리에서 만나는 변은 맞아 있어도 적는다.
  for (const { east, south } of [...edges.values()]) for (const [x, z] of [[east, south], [east, south - 1], [east - 1, south]]) {
    const meeting = [[`${x}_${z}e`, -1], [`${x}_${z + 1}e`, 0], [`${x}_${z}s`, -1], [`${x + 1}_${z}s`, 0]].flatMap(([key, end]) => {
      const edge = edges.get(key), run = edge?.runs.at(end), row = run?.at(end);
      return row && Math.abs(Math.abs(row.at) - half) < reach ? { edge, run, row, corner: Math.abs(Math.abs(row.at) - half) <= step } : [];
    });
    const touching = meeting.filter(({ corner }) => corner), y = Math.min(...touching.map(({ row }) => row.y));
    for (const { edge, run, row } of touching) if (!row.held && row.y > y + apart / 2) { row.y = y; edge.off = true; ease(run); }
    if (meeting.some(({ edge }) => edge.off)) for (const { edge } of meeting) edge.beside = true;
  }
  const made = {};
  for (const { id, other, side, runs, off, beside } of edges.values()) if ((off || beside) && (!only || only.has(id) || only.has(other))) (made[id] ??= {})[side] = runs.map(run => thin(run.map(({ at, y }) => [at, y])).flatMap(([at, y]) => [at, Math.round(y * 100) / 100]));
  return made;
}

if (process.argv[1]?.endsWith('water-seams.mjs')) {
  const only = process.argv.includes('--only') && new Set(process.argv[process.argv.indexOf('--only') + 1].split(','));
  const old = JSON.parse(readFileSync(table, 'utf8')), made = seamTable(only || undefined);
  if (only) for (const [id, sides] of Object.entries(old)) for (const [side, lines] of Object.entries(sides)) {
    const [east, south] = id.split('_').map(Number);
    if (!only.has(id) && !only.has(side === 'e' ? `${east + 1}_${south}` : `${east}_${south + 1}`)) (made[id] ??= {})[side] = lines;
  }
  const sorted = Object.fromEntries(Object.entries(made).sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true })).map(([id, { e, s }]) => [id, { ...e && { e }, ...s && { s } }]));
  const sides = Object.values(sorted).flatMap(row => Object.values(row));
  if (process.argv.includes('--check')) {
    const wrong = [...new Set([...Object.keys(old), ...Object.keys(sorted)])].filter(id => JSON.stringify(old[id]) !== JSON.stringify(sorted[id]));
    if (wrong.length) { console.error(`조각 변의 수면이 표와 다르다: ${wrong.slice(0, 20).join(' ')}`); process.exit(1); }
  } else writeFileSync(table, JSON.stringify(sorted) + '\n');
  console.log(`수면을 함께 쓰는 변 ${sides.length}곳, 구간 ${sides.flat().length}개`);
}

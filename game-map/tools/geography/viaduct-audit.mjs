// 발행한 고가의 상판과 교각을 센다: 꼬인 사각형, 뒤로 가는 가장자리, 사각형 하나에서 2m 넘게 바뀌는 폭, 차도에 선 교각.
// 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리
//
// 그리고 상판 차로를 막는 방호벽, 램프 안에 남은 다리 난간, 폭이 어긋난 이음, 뜬 보행 끝, 고가에 닿는 보행 이음을 센다.
//
//   node game-map/tools/geography/viaduct-audit.mjs [--list]     (저장소 어디서든)
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { areaIndex, boxOf } from '../../src/mapped/area-index.js';
import { deckKey, withBridges } from '../../src/mapped/bridge-grade.js';
import { deckRails, drivingLines, openRails } from '../../src/mapped/bridge-details.js';
import { containsPoint } from '../../src/mapped/polygon-coverage.js';
import { groundSampler } from '../../src/mapped/spatial.js';
import { tileLayers, tileScene } from '../../src/mapped/load-tiles.js';
import { roadIsFootpath } from '../../src/mapped/road-roles.js';
import { withTunnels } from '../../src/mapped/tunnel-mouths.js';
import { sections, withViaducts } from '../../src/mapped/viaducts.js';
import { blocks, samples } from './deck-open.mjs';
import { deckQuads, footEnds, footLink, isFoot, linkClashes, touches } from './deck-foot.mjs';
import { linkStrips } from './deck-links.mjs';

const real = new URL('../../src/world-real/', import.meta.url), tiles = new URL('../../public/cities/seoul/tiles/', import.meta.url);
const json = url => JSON.parse(readFileSync(url));
const viaductTiles = () => readdirSync(new URL('viaducts/', real)).filter(name => name.endsWith('.json')).map(name => name.slice(0, -5)).sort();

const turnOf = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
const cross = (a, b, c, d) => turnOf(a, b, c) * turnOf(a, b, d) < 0 && turnOf(c, d, a) * turnOf(c, d, b) < 0;

/** 상판의 모든 사각형. `jump`는 이웃 단면의 폭 차이(m)다. */
export function stripStats() {
  const out = { strips: 0, quads: 0, bowties: [], reversed: [], jumps: [], big: 0, widest: 0 };
  for (const tile of viaductTiles()) for (const strip of json(new URL(`viaducts/${tile}.json`, real)).strips) {
    out.strips++;
    const rows = sections(strip);
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1], b = rows[i], where = `${tile}/${strip.id}#${i}`;
      out.quads++;
      if (cross(a.l, b.l, b.r, a.r) || cross(b.l, b.r, a.r, a.l)) out.bowties.push(where);
      const ahead = [(b.l[0] + b.r[0] - a.l[0] - a.r[0]) / 2, (b.l[1] + b.r[1] - a.l[1] - a.r[1]) / 2];
      // 단면은 cm로 반올림해 적는다. 그보다 작은 후퇴는 세지 않는다.
      const long = Math.hypot(...ahead) || 1;
      if (['l', 'r'].some(side => ((b[side][0] - a[side][0]) * ahead[0] + (b[side][1] - a[side][1]) * ahead[1]) / long < -.02)) out.reversed.push(where);
      const wide = row => Math.hypot(row.r[0] - row.l[0], row.r[1] - row.l[1]), jump = Math.abs(wide(b) - wide(a));
      if (jump >= 2) out.jumps.push({ where, jump: +jump.toFixed(2) });
      if (jump > 5) out.big++;
      out.widest = Math.max(out.widest, +jump.toFixed(2));
    }
  }
  return out;
}

const away = (x, z, line) => line.slice(1).reduce((least, b, i) => {
  const a = line[i], u = b[0] - a[0], v = b[1] - a[1], long = u * u + v * v, t = long ? Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / long)) : 0;
  return Math.min(least, Math.hypot(x - a[0] - u * t, z - a[1] - v * t));
}, Infinity);

/** 조각과 그 둘레 여덟 조각의 차도를 가운데 조각의 자리로 옮겨 모은다. 문형 기둥은 상판 가운데에서 30m까지 벌어져 이웃 조각의 길에 설 수 있다. `roadsOf(id)`는 그 조각의 길이다. */
export function nearRoads(id, size, roadsOf) {
  const [east, south] = id.split('_').map(Number);
  return [-1, 0, 1].flatMap(x => [-1, 0, 1].flatMap(z => {
    const roads = (roadsOf((east + x) + '_' + (south + z)) ?? []).filter(road => !roadIsFootpath(road));
    if (!x && !z) return roads;
    const move = line => line.map(point => [point[0] + x * size, point[1] + z * size]);
    return roads.map(road => ({ ...road, ring: move(road.ring), holes: road.holes?.map(move), centerlines: road.centerlines?.map(move) }));
  }));
}

/** 발행한 고가 교각(`bridges.json`의 수정까지 적용)의 기둥 자리. `paved`는 차도 면 안, `running`은 그 가운데 중심선에서 반폭(5.5m까지) 안이다. `pier-spots.mjs`의 같은 이름과 같은 기준이다. */
export function pierStats() {
  const index = json(new URL('index.json', tiles)), bridges = json(new URL('bridges.json', real));
  const paving = json(new URL('tunnel-paving.json', real)), tunnels = json(new URL('tunnel-records.json', real));
  const out = { generated: 0, standing: 0, removed: 0, gates: 0, widestGate: 0, paved: [], running: [] };
  const loaded = new Map();
  /** 조각의 길. 고가와 굴을 적용한 것이고, 목록에 없는 조각은 없다. */
  const roadsOf = id => {
    if (!index.tiles[id]) return undefined;
    if (!loaded.has(id)) {
      const read = name => {
        const path = new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`, tiles), packed = new URL(path.href + '.gz');
        return JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(path));
      };
      const data = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, read(name)]))), viaducts = new URL(`viaducts/${id}.json`, real);
      if (existsSync(viaducts)) withViaducts(data, json(viaducts));
      withTunnels(data, paving[id], tunnels[id]);
      loaded.set(id, data.mobility.roads);
    }
    return loaded.get(id);
  };
  for (const id of viaductTiles()) {
    const made = json(new URL(`viaducts/${id}.json`, real));
    if (!made.piers.length) continue;
    const driven = nearRoads(id, index.grid.size, roadsOf), roads = areaIndex(driven);
    const running = (x, z) => driven.some(road => road.centerlines?.some(line => line.length > 1 && away(x, z, line) < Math.min(road.widthM / 2, 5.5)));
    made.piers.forEach((row, at) => {
      out.generated++;
      const fix = bridges[id]?.piers?.[at];
      if (fix === 0) { out.removed++; return; }
      const [x, z, , turn] = fix ?? row, wide = row[4], single = fix?.[5], gate = fix?.[6];
      out.standing++;
      if (gate) { out.gates++; out.widestGate = Math.max(out.widestGate, gate / 50); }
      const half = gate ? gate / 100 : wide > 2400 && !single ? wide * .0024 : 0, angle = turn * Math.PI / 180;
      const feet = (half ? [-half, half] : [0]).map(u => [x / 100 + Math.cos(angle) * u, z / 100 + Math.sin(angle) * u]);
      const on = feet.filter(foot => roads(...foot));
      if (on.length) out.paved.push(`${id}#${at}`);
      if (on.some(foot => running(...foot))) out.running.push(`${id}#${at}`);
    });
  }
  return out;
}

/** 발행한 상판 정리(`bridges.json`)까지 적용한 조각. 조각 좌표를 도시 좌표(격자 북서 모서리의 동·남)로 바꾸는 `out`을 함께 준다. */
function settledTiles() {
  const index = json(new URL('index.json', tiles)), bridges = json(new URL('bridges.json', real)), paving = json(new URL('tunnel-paving.json', real)), tunnels = json(new URL('tunnel-records.json', real));
  const size = index.grid.size, loaded = new Map();
  const open = id => {
    if (!index.tiles[id]) return undefined;
    if (!loaded.has(id)) {
      const read = name => {
        const path = new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`, tiles), packed = new URL(path.href + '.gz');
        return JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(path));
      };
      const data = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, read(name)]))), viaducts = new URL(`viaducts/${id}.json`, real);
      if (existsSync(viaducts)) withViaducts(data, json(viaducts));
      withTunnels(data, paving[id], tunnels[id]);
      withBridges(data, { ...bridges[id], roads: undefined });
      data.structures = { buildings: [] }; data.vegetation = { trees: [] };
      const [east, south] = id.split('_').map(Number), out = ([x, z]) => [x + (east + .5) * size, z + (south + .5) * size];
      loaded.set(id, { id, data, out });
    }
    return loaded.get(id);
  };
  const around = ({ id }) => { const [east, south] = id.split('_').map(Number); return [-1, 0, 1].flatMap(x => [-1, 0, 1].map(z => open((east + x) + '_' + (south + z)))).filter(Boolean); };
  return { index, bridges, open, around, ids: Object.keys(index.tiles) };
}

const shapeOf = (ring, holes, out, y) => { const shape = { ring: ring.map(out), holes: holes.map(hole => hole.map(out)), y }; return { ...shape, box: boxOf(shape) }; };
const officialOf = tile => tile.data.mobility.bridges.filter(deck => deck.role === 'official_deck_outline').map(deck => ({ ...shapeOf(deck.ring, deck.holes ?? [], tile.out, deck.deckY), id: deckKey(deck) }));

/** 상판 차로 위에 선 고가 방호벽(m)과, 같은 높이의 램프 안에 남은 다리 난간(m). */
export function mergeStats() {
  const { open, around, ids } = settledTiles(), out = { parapet: 0, rails: 0, parapets: [], railed: [] };
  for (const id of ids) {
    const tile = open(id), near = around(tile);
    const decks = near.flatMap(officialOf);
    (tile.data.viaducts?.strips ?? []).forEach(strip => {
      if (strip.foot || strip.rail) return;
      for (const side of [0, 1]) for (const item of samples(strip, side)) if (item.stands && blocks(decks, tile.out(item.edge), item.out, item.y)) { out.parapet += .25; out.parapets.push(`${id}/${strip.id}`); }
    });
    const lines = drivingLines(tile.data.mobility.roads, tile.data.viaducts?.strips);
    const ramps = lines.flatMap(({ rows }) => rows ? rows.slice(1).map((b, i) => ({ a: rows[i], b })) : []);
    for (const deck of tile.data.mobility.bridges.filter(item => item.role === 'official_deck_outline' && item.widthM >= 8)) {
      for (const run of openRails(deck, deckRails(deck, tile.data.surface.water), lines)) {
        const long = Math.hypot(run.end[0] - run.start[0], run.end[1] - run.start[1]), u = [(run.end[0] - run.start[0]) / long, (run.end[1] - run.start[1]) / long];
        for (let s = .25; s < long; s += .5) {
          const p = [run.start[0] + u[0] * s, run.start[1] + u[1] * s];
          // 단면의 좌우 가장자리에서 0.5m 넘게 안쪽이면 램프의 차로를 가로막은 것이다.
          const inRamp = ramps.some(({ a, b }) => Math.abs(a.y - deck.deckY) <= .35 && Math.abs(b.y - deck.deckY) <= .35 && containsPoint({ ring: [a.l, b.l, b.r, a.r, a.l], holes: [] }, p)
            && [[a.l, b.l], [a.r, b.r]].every(([f, t]) => { const dx = t[0] - f[0], dz = t[1] - f[1]; return Math.abs((p[0] - f[0]) * dz - (p[1] - f[1]) * dx) / (Math.hypot(dx, dz) || 1) >= .5; }));
          if (inRamp) { out.rails += .5; out.railed.push(`${id}/${deckKey(deck)}`); }
        }
      }
    }
  }
  out.parapets = [...new Set(out.parapets)]; out.railed = [...new Set(out.railed)];
  return out;
}

/** 두 고가만 끝에서 이어지는 이음 가운데 폭이 0.5m 넘게 어긋난 곳. */
export function jointStats() {
  const size = json(new URL('index.json', tiles)).grid.size, ends = [];
  for (const tile of viaductTiles()) {
    const [east, south] = tile.split('_').map(Number), out = ([x, z]) => [x + (east + .5) * size, z + (south + .5) * size];
    for (const strip of json(new URL(`viaducts/${tile}.json`, real)).strips) {
      const rows = sections(strip), mid = ({ l, r }) => out([(l[0] + r[0]) / 2, (l[1] + r[1]) / 2]);
      for (const [row, next] of [[rows[0], rows[1]], [rows.at(-1), rows.at(-2)]]) {
        const p = mid(row), q = mid(next), long = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
        ends.push({ id: strip.id, tile, p, y: row.y, inward: [(q[0] - p[0]) / long, (q[1] - p[1]) / long], wide: Math.hypot(row.r[0] - row.l[0], row.r[1] - row.l[1]) });
      }
    }
  }
  const cell = new Map(), key = (x, z) => x + ',' + z;
  for (const end of ends) { const k = key(Math.floor(end.p[0] / 2), Math.floor(end.p[1] / 2)); (cell.get(k) ?? cell.set(k, []).get(k)).push(end); }
  const out = { joints: 0, uneven: [] };
  for (const a of ends) {
    const [x, z] = [Math.floor(a.p[0] / 2), Math.floor(a.p[1] / 2)];
    const around = [-3, -2, -1, 0, 1, 2, 3].flatMap(i => [-3, -2, -1, 0, 1, 2, 3].flatMap(j => cell.get(key(x + i, z + j)) ?? [])).filter(b => b !== a && Math.abs(b.y - a.y) < .1);
    const met = around.filter(b => Math.hypot(b.p[0] - a.p[0], b.p[1] - a.p[1]) < .3);
    if (met.length !== 1 || met[0].id === a.id || String(a.id) > String(met[0].id)) continue;
    const [b] = met;
    // 셋째 갈래의 끝이 6m 안에 있으면 갈림길이다. 폭이 좌우로 다른 단면의 가운데는 마디에서 몇 m 비껴 있다.
    if (around.some(c => c !== b && c.id !== a.id && c.id !== b.id && Math.hypot(c.p[0] - a.p[0], c.p[1] - a.p[1]) < 6)) continue;
    if (a.inward[0] * b.inward[0] + a.inward[1] * b.inward[1] > -.7) continue;
    out.joints++;
    if (Math.abs(a.wide - b.wide) > .5) out.uneven.push([`${a.tile}/${a.id}`, `${b.tile}/${b.id}`, +a.wide.toFixed(2), +b.wide.toFixed(2)]);
  }
  return out;
}

/** 조각(`tile`)과 둘레의 고가 사각형. 보행 상판은 뺀다. */
const roadQuads = (tile, around) => around(tile).flatMap(other => (other.data.viaducts?.strips ?? []).filter(strip => !strip.foot).flatMap(strip => deckQuads(strip, other.out)));

/** 발행한 보행 이음(`bridges.json`의 `links`) 가운데 고가와 위아래 틈이 모자란 것. */
export function linkStats() {
  const { open, around, bridges } = settledTiles(), out = { links: 0, clashing: [] };
  for (const [id, row] of Object.entries(bridges)) for (const link of row.links ?? []) {
    if (!link.foot) continue;
    const tile = open(id);
    out.links++;
    if (linkClashes(deckQuads(link, tile.out), roadQuads(tile, around))) out.clashing.push(`${id}/${link.id}`);
  }
  return out;
}

/** 이어지는 데 없이 떠 있는데 막지 않은 보행 상판 끝과, 이을 수 있는데 끊긴 연결 상판. */
export function footStats() {
  const { open, around, ids, bridges } = settledTiles(), walks = new Map();
  for (const id of ids) {
    const tile = open(id);
    for (const deck of tile.data.mobility.bridges.filter(isFoot)) {
      const key = deckKey(deck), row = walks.get(key) ?? walks.set(key, { id: key, y: deck.deckY, name: deck.name, width: deck.widthM, ends: deck.endpoints.map(tile.out), copies: [] }).get(key);
      row.copies.push({ tile, ring: deck.ring, ends: deck.endpoints, out: tile.out });
    }
  }
  const index = json(new URL('index.json', tiles)), size = index.grid.size, at = ([x, z]) => open(Math.floor(x / size) + '_' + Math.floor(z / size));
  const samplers = new Map();
  const ground = p => { const tile = at(p); if (!tile) return undefined; if (!samplers.has(tile.id)) samplers.set(tile.id, groundSampler(tile.data.elevation)); const [ox, oz] = tile.out([0, 0]); return samplers.get(tile.id)(p[0] - ox, p[1] - oz); };
  const surfaces = tile => [...officialOf(tile), ...(tile.data.viaducts?.strips ?? []).flatMap(strip => { const rows = sections(strip); return rows.slice(1).map((b, i) => { const a = rows[i]; return shapeOf([a.l, b.l, b.r, a.r, a.l], [], tile.out, (a.y + b.y) / 2); }); })];
  const capped = new Set(Object.values(bridges).flatMap(row => Object.entries(row.caps ?? {}).flatMap(([id, edges]) => edges.map(edge => id + ' ' + edge.join()))));
  const found = footEnds([...walks.values()], { ground, covered: (p, y, id) => { const tile = at(p); return !!tile && touches(around(tile).flatMap(surfaces).filter(deck => deck.id !== id), p, y); },
    blocked: link => Object.entries(linkStrips(index.grid, [footLink(link, index.grid)])).some(([id, strips]) => strips.some(strip => linkClashes(deckQuads(strip, open(id).out), roadQuads(open(id), around)))) });
  const edge = ({ edge: points }) => points.flatMap(([x, z]) => [Math.round(x * 100), Math.round(z * 100)]).join();
  return { decks: walks.size, capped: capped.size, loose: found.caps.filter(cap => !capped.has(cap.id + ' ' + edge(cap))).map(cap => `${cap.tile.id}/${cap.id}`), broken: found.links.map(({ id }) => id) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const strips = stripStats(), piers = pierStats();
  console.log(`상판 ${strips.strips}구간, 사각형 ${strips.quads}개: 자기교차 ${strips.bowties.length}, 가장자리 후퇴 ${strips.reversed.length}, 폭 2m 이상 변화 ${strips.jumps.length}(5m 초과 ${strips.big}, 최대 ${strips.widest}m)`);
  console.log(`교각 ${piers.generated}개 중 선 것 ${piers.standing}, 뺀 것 ${piers.removed}, 문형 ${piers.gates}(최대 기둥 간격 ${piers.widestGate.toFixed(1)}m): 차도 면 안 ${piers.paved.length}, 그 가운데 차로 안(중심선에서 반폭, 5.5m까지) ${piers.running.length}`);
  const merge = mergeStats(), joints = jointStats(), foot = footStats(), links = linkStats();
  console.log(`상판 차로를 막는 방호벽 ${merge.parapet.toFixed(0)}m(${merge.parapets.length}개 고가), 램프 안의 다리 난간 ${merge.rails.toFixed(0)}m(${merge.railed.length}개 상판)`);
  console.log(`두 고가가 잇는 이음 ${joints.joints}곳 가운데 폭이 0.5m 넘게 어긋난 곳 ${joints.uneven.length}. 보행 상판 ${foot.decks}개: 난간으로 막은 끝 ${foot.capped}, 막지 않은 뜬 끝 ${foot.loose.length}, 끊긴 연결 ${foot.broken.length}`);
  console.log(`보행 경사 이음 ${links.links}개 가운데 고가와 위아래 틈이 모자란 것 ${links.clashing.length}`);
  if (process.argv.includes('--list')) console.log(JSON.stringify({ bowties: strips.bowties, reversed: strips.reversed, jumps: strips.jumps, running: piers.running, parapets: merge.parapets, railed: merge.railed, uneven: joints.uneven, loose: foot.loose, broken: foot.broken, clashing: links.clashing }, null, 1));
}

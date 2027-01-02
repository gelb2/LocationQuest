// 고가 교각의 높이와 자리. 올린 상판 밑의 교각은 상판까지 올리고, 차도나 아래층 상판을 뚫는 교각은 고가를 따라 16m까지 옮기고, 자리가 없으면 빼거나 차도 양옆에 두 기둥을 세운다.
// 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리
//
//   node game-map/tools/geography/pier-spots.mjs          (bridge-decks.mjs를 돌린 다음에)
//   node game-map/tools/geography/pier-spots.mjs --rail   (rail_decks.py를 돌린 다음에. 고가 선로의 교각만 rail-decks에 고쳐 쓴다)
//
// 읽는 자료: 서울 지도 조각, 고가도로 목록, bridges.json. 쓰는 곳: bridges.json의 조각별 piers(고가 교각 번호 → [x, z, 윗면, 방향], cm와 도)와 linkPiers(긴 이음 상판의 교각, 고가 교각과 같은 꼴).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { areaIndex, boxOf } from '../../src/mapped/area-index.js';
import { withBridges } from '../../src/mapped/bridge-grade.js';
import { tileLayers, tileScene } from '../../src/mapped/load-tiles.js';
import { containsPoint } from '../../src/mapped/polygon-coverage.js';
import { roadIsFootpath } from '../../src/mapped/road-roles.js';
import { withTunnels } from '../../src/mapped/tunnel-mouths.js';
import { deckDepth, sections, withRailDecks, withViaducts } from '../../src/mapped/viaducts.js';
import { tileGrounds } from '../../src/world-real/tile-grounds.js';
import { nearRoads } from './viaduct-audit.mjs';

// `gate`는 상판 가운데에서 차도 밖 기둥까지의 한도다. `carriage`는 한 방향 차도의 반폭(3차로)이다. 지도의 차도 폭이 겹쳐 두 방향 사이가 덮인 큰길은 중심선에서 이만큼 떨어진 곳을 중앙 분리대로 본다.
const reach = 16, apart = 16, span = 72, carriage = 5.5, gate = 22, widest = 30;
const away = (x, z, line) => line.slice(1).reduce((least, b, i) => {
  const a = line[i], u = b[0] - a[0], v = b[1] - a[1], long = u * u + v * v, t = long ? Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / long)) : 0;
  return Math.min(least, Math.hypot(x - a[0] - u * t, z - a[1] - v * t));
}, Infinity);
/** 기둥 하나의 반폭과 머리보가 닿는 반폭(`world-real/viaducts.js`의 교각 모양). 머리보 안에서 기둥을 옆으로 옮길 수 있는 거리를 낸다. */
const sideways = (wide, single) => {
  const two = wide > 24 && !single, half = two ? 1.25 : Math.max(.8, Math.min(1.9, wide * .105)), cap = Math.max(half + .3, wide * .5 - Math.min(2.2, wide * .17));
  return Math.max(0, Math.floor(two ? cap * .86 - wide * .24 - half : cap - half));
};
/** 옮길 자리 후보 [고가를 따라, 옆으로]. 가까운 것부터. */
const moves = side => {
  const list = [];
  for (let along = -reach; along <= reach; along++) for (let off = -side; off <= side; off++) if (along || off) list.push([along, off]);
  return list.sort((a, b) => Math.hypot(a[0], a[1] * 1.5) - Math.hypot(b[0], b[1] * 1.5));
};

/** `made`는 손대기 전의 고가 자료, `rise`는 올린 값(고가 번호 → 단면마다 cm), `pierced(x, z, top)`은 아래층 상판을 뚫는 자리.
 * 고친 교각만 `{ 번호: [x, z, 윗면, 방향, 머리보가 비켜난 거리, 기둥 하나로 세움] }`(cm, 도, cm)로 낸다. 빼는 교각은 `{ 번호: 0 }`이다. */
function pierSpots(data, driven, made, rise, pierced, linked = false) {
  const lanes = areaIndex(driven);
  /** 두 방향 차도의 가운데를 뺀 달리는 폭. */
  const running = (x, z) => driven.some(road => road.centerlines?.some(line => line.length > 1 && away(x, z, line) < Math.min(road.widthM / 2, carriage)));
  const pavement = areaIndex(data.street.roadSurfaces.filter(item => item.role !== 'sidewalk'));
  const water = areaIndex(data.surface.water), house = areaIndex(data.structures.buildings);
  const lines = made.strips.map((strip, index) => {
    let run = 0;
    const rows = sections(strip).map(({ l, r, y }, at, all) => {
      const mid = [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2];
      if (at) run += Math.hypot(mid[0] - (all[at - 1].l[0] + all[at - 1].r[0]) / 2, mid[1] - (all[at - 1].l[1] + all[at - 1].r[1]) / 2);
      const wide = Math.hypot(r[0] - l[0], r[1] - l[1]) || 1;
      return { mid, y, s: run, across: [(r[0] - l[0]) / wide, (r[1] - l[1]) / wide], lift: (rise?.[index]?.[at] ?? 0) / 100 };
    });
    return { rows, depth: deckDepth[strip.kind] };
  });
  /** 고가의 `s`m 자리의 단면. */
  const at = ({ rows }, s) => {
    let i = 1;
    while (i < rows.length - 1 && rows[i].s < s) i++;
    const a = rows[i - 1], b = rows[i], t = Math.max(0, Math.min(1, (s - a.s) / (b.s - a.s || 1))), mix = (p, q) => p + (q - p) * t;
    const across = [mix(a.across[0], b.across[0]), mix(a.across[1], b.across[1])], long = Math.hypot(...across) || 1;
    return { mid: [mix(a.mid[0], b.mid[0]), mix(a.mid[1], b.mid[1])], y: mix(a.y, b.y), lift: mix(a.lift, b.lift), across: across.map(v => v / long) };
  };
  const stands = made.piers.map(([x, z]) => [x / 100, z / 100]), out = {}, count = { raised: 0, moved: 0, removed: 0, gates: 0, left: 0 }, gated = new Map();
  const rows = [], blocked = [];
  /** 차도 양옆에 세우는 두 기둥: [x, z, 윗면, 방향, 상판 가운데의 자리, 0, 두 기둥 사이의 반]. `x`, `z`는 두 기둥의 가운데다.
   * `road`는 기둥이 피할 차도, `limit`는 상판 가운데에서 기둥까지의 한도다. */
  const gates = (line, s0, road = lanes, limit = gate) => {
    for (const along of [0, 2, -2, 4, -4, 6, -6, 8, -8, 10, -10, 12, -12, 14, -14, 16, -16]) {
      const s = s0 + along;
      if (s <= 1 || s >= line.rows.at(-1).s - 1) continue;
      const to = at(line, s), height = to.y + to.lift - line.depth, clear = u => [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].every(([du, dv]) => {
        const q = [to.mid[0] + to.across[0] * u + du, to.mid[1] + to.across[1] * u + dv];
        return !road(...q) && !house(...q) && !water(...q) && !pierced(...q, height);
      });
      const foot = sign => { for (let u = 3; u <= limit; u += .5) if (clear(sign * u)) return sign * u; };
      const a = foot(-1), b = foot(1);
      if (a === undefined || b === undefined) continue;
      const mid = (a + b) / 2, angle = ((Math.atan2(to.across[1], to.across[0]) * 180 / Math.PI % 180) + 180) % 180, turned = Math.cos(angle * Math.PI / 180) * to.across[0] + Math.sin(angle * Math.PI / 180) * to.across[1];
      return [Math.round((to.mid[0] + to.across[0] * mid) * 100), Math.round((to.mid[1] + to.across[1] * mid) * 100), Math.round(height * 100), Math.round(angle * 10) / 10, Math.round(-mid * turned * 100), 0, Math.round((b - a) * 50)];
    }
  };
  made.piers.forEach(([px, pz, high, turn, width], index) => {
    const p = [px / 100, pz / 100], top = high / 100, wide = width / 100;
    // 이 교각을 얹은 고가: 바닥 높이가 교각 윗면과 같고 가장 가까운 것.
    let own;
    for (const line of lines) for (let i = 1; i < line.rows.length; i++) {
      const a = line.rows[i - 1], b = line.rows[i], dx = b.mid[0] - a.mid[0], dz = b.mid[1] - a.mid[1], long = dx * dx + dz * dz;
      const t = long ? Math.max(0, Math.min(1, ((p[0] - a.mid[0]) * dx + (p[1] - a.mid[1]) * dz) / long)) : 0;
      const away = Math.hypot(p[0] - a.mid[0] - dx * t, p[1] - a.mid[1] - dz * t), fit = Math.abs(a.y + (b.y - a.y) * t - line.depth - top);
      if (fit < 1 && away < 25 && (!own || away + fit < own.score)) own = { line, s: a.s + (b.s - a.s) * t, score: away + fit };
    }
    if (!own) return;
    rows[index] = { line: own.line, s: own.s };
    const here = at(own.line, own.s), side = (p[0] - here.mid[0]) * here.across[0] + (p[1] - here.mid[1]) * here.across[1];
    const feet = wide > 24 ? [-wide * .24, wide * .24] : [0];
    const tried = (s, off, paved, single, median) => {
      const to = at(own.line, s), stay = s === own.s && !off && !single, spot = stay ? p : [to.mid[0] + to.across[0] * (side + off), to.mid[1] + to.across[1] * (side + off)];
      const angle = turn + (Math.atan2(to.across[1], to.across[0]) - Math.atan2(here.across[1], here.across[0])) * 180 / Math.PI;
      const way = [Math.cos(angle * Math.PI / 180), Math.sin(angle * Math.PI / 180)], height = top + (to.y - here.y) + to.lift;
      const bad = (single ? [0] : feet).some(u => [[0, 0], [1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]].some(([du, dv], edge) => {
        const q = [spot[0] + way[0] * u + du, spot[1] + way[1] * u + dv];
        if (pierced(q[0], q[1], height)) return true;
        if (water(...q)) return false;
        // 지금 자리는 기둥 가운데가 차도인지로, 옮길 자리는 기둥 둘레까지 본다.
        if (stay && edge) return false;
        return Boolean((median ? running(...q) : lanes(...q)) || paved && (pavement(...q) || house(...q)));
      }));
      const turned = ((angle % 180) + 180) % 180, unit = [Math.cos(turned * Math.PI / 180), Math.sin(turned * Math.PI / 180)];
      // 머리보는 상판 가운데에 남는다.
      return { bad, spot, height, angle: turned, cap: -(single ? side + off : off) * (unit[0] * to.across[0] + unit[1] * to.across[1]), s, single };
    };
    let found = tried(own.s, 0, false);
    /** 고른 자리를 적는다. */
    const put = () => {
      if (found.spot === p && Math.abs(found.height - top) < .3) return;
      if (found.height - top >= .3 && !out[index]) count.raised++;
      stands[index] = found.spot;
      out[index] = [Math.round(found.spot[0] * 100), Math.round(found.spot[1] * 100), Math.round(found.height * 100), Math.round(found.angle * 10) / 10];
      if (found.single) out[index].push(Math.round(found.cap * 100), 1);
      else if (Math.abs(found.cap ?? 0) > .05) out[index].push(Math.round(found.cap * 100));
    };
    if (found.bad) {
      // 두 기둥 자리가 없으면 상판 가운데 쪽의 기둥 하나로 세운다.
      const free = (paved, single, median) => {
        for (const [along, off] of single ? [[0, 0], ...moves(sideways(wide, true))] : moves(sideways(wide))) {
          const s = own.s + along;
          if (s <= 1 || s >= own.line.rows.at(-1).s - 1) continue;
          // 기둥 하나는 상판 가운데에서부터 잰다.
          const next = tried(s, single ? off - side : off, paved, single, median);
          if (!next.bad && !stands.some((q, i) => i !== index && Math.hypot(q[0] - next.spot[0], q[1] - next.spot[1]) < Math.min(apart, Math.hypot(q[0] - p[0], q[1] - p[1])))) return next;
        }
      };
      const two = feet.length > 1;
      const clear = () => free(true) ?? free(false) ?? (two ? free(true, true) ?? free(false, true) : undefined);
      // 두 방향 차도의 가운데(중앙 분리대)에 세우는 자리.
      const median = () => free(false, false, true) ?? (two ? free(false, true, true) : undefined);
      const settle = next => { if (!next) return false; found = next; count.moved++; rows[index].s = next.s; return true; };
      // 도로 고가는 중앙 분리대보다 문형을 먼저 본다. 고가 선로의 차례는 옮기기, 중앙 분리대, 빼기, 문형이다.
      if (!settle(clear() ?? (rail || linked ? median() : undefined))) {
        blocked.push(index);
        gated.set(index, { gates: (road, limit) => gates(own.line, own.s, road, limit), median: () => { if (!settle(median())) return false; put(); return true; } });
      }
    }
    put();
  });
  // 자리를 찾지 못한 교각은 앞뒤 교각 사이가 `span` 안이면 뺀다. 고가의 끝을 받치는 것은 남긴다.
  for (const index of blocked) {
    const { line, s } = rows[index];
    let before = -Infinity, after = Infinity;
    rows.forEach((other, i) => {
      if (!other || i === index || other.line !== line || out[i] === 0) return;
      if (other.s <= s) before = Math.max(before, other.s);
      if (other.s >= s) after = Math.min(after, other.s);
    });
    if (after - before <= span) { out[index] = 0; count.removed++; continue; }
    // 차도 양옆에 두 기둥을 세우고 머리보를 걸친다.
    // 이음 상판에는 문형을 세우지 않는다. 문형은 가운데 자리가 차도 위라 이음의 교각 기록과 맞지 않는다.
    if (linked) { count.left++; continue; }
    const { gates: portal, median } = gated.get(index);
    let found = portal();
    if (!found && !rail) {
      if (median()) continue;
      found = portal(lanes, widest) ?? portal(running, widest);
    }
    if (found) { out[index] = found; stands[index] = [found[0] / 100, found[1] / 100]; count.gates++; } else count.left++;
  }
  return { piers: out, count };
}

/** 난간과 교각을 세우는 긴 이음(deck-links.mjs). */
const longLinks = (links = []) => links.filter(strip => strip.p.some(row => row[5] === 0));
/** 긴 이음 밑에 32m 간격으로 놓는 교각의 첫 자리: [x, z, 윗면, 방향, 폭](cm, 도). */
function linkPiers(strip) {
  const rows = sections(strip).map(({ l, r, y }) => ({ mid: [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2], y, across: [r[0] - l[0], r[1] - l[1]] })), run = [0];
  rows.slice(1).forEach((row, i) => run.push(run[i] + Math.hypot(row.mid[0] - rows[i].mid[0], row.mid[1] - rows[i].mid[1])));
  const long = run.at(-1), count = Math.max(1, Math.round(long / 32));
  return Array.from({ length: count - 1 }, (_, k) => {
    const s = long * (k + 1) / count, i = Math.max(1, run.findIndex(at => at >= s)), a = rows[i - 1], b = rows[i], t = (s - run[i - 1]) / (run[i] - run[i - 1] || 1), mix = (p, q) => p + (q - p) * t;
    const across = [mix(a.across[0], b.across[0]), mix(a.across[1], b.across[1])], turn = ((Math.atan2(across[1], across[0]) * 180 / Math.PI % 180) + 180) % 180;
    return [Math.round(mix(a.mid[0], b.mid[0]) * 100), Math.round(mix(a.mid[1], b.mid[1]) * 100), Math.round((mix(a.y, b.y) - deckDepth[strip.kind]) * 100), Math.round(turn * 10) / 10, Math.round(Math.hypot(...across) * 100)];
  });
}

const real = new URL('../../src/world-real/', import.meta.url), tiles = new URL('../../public/cities/seoul/tiles/', import.meta.url);
const json = url => JSON.parse(readFileSync(url)), index = json(new URL('index.json', tiles)), size = index.grid.size;
const read = (id, name) => {
  const path = new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`, tiles), packed = new URL(path.href + '.gz');
  return existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(path);
};
const paving = json(new URL('tunnel-paving.json', real)), tunnels = json(new URL('tunnel-records.json', real)), bridges = json(new URL('bridges.json', real));
const baked = (kind, id) => { const path = new URL(`${kind}/${id}.json`, real); return existsSync(path) ? json(path) : undefined; };
const rail = process.argv.includes('--rail'), made = id => rail ? withRailDecks(baked('viaducts', id), baked('rail-decks', id)) : baked('viaducts', id);
// 도시 좌표: 조각 번호 × 960m + 조각 안의 자리.
const city = new Map();
for (const id of Object.keys(index.tiles)) {
  const data = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, JSON.parse(read(id, name))])));
  const viaducts = made(id);
  if (viaducts) withViaducts(data, viaducts);
  withTunnels(data, paving[id], tunnels[id]);
  // 762조각을 한꺼번에 쥔다. 교각의 자리에 쓰지 않는 나무·가로 시설과 건물의 외곽 밖의 값을 버린다.
  data.structures = { buildings: data.structures.buildings.map(({ ring, holes, id }) => ({ ring, holes, id })) }; data.vegetation = { trees: [] }; data.street = { roadSurfaces: data.street.roadSurfaces };
  const { piers, linkPiers, ...row } = bridges[id] ?? {};
  withBridges(data, row);
  const [east, south] = id.split('_').map(Number), origin = [(east + .5) * size, (south + .5) * size], out = ([x, z]) => [x + origin[0], z + origin[1]];
  const shapes = data.mobility.bridges.filter(deck => !deck.stones).map(deck => ({ ring: deck.ring.map(out), holes: (deck.holes ?? []).map(hole => hole.map(out)), y: deck.deckY }));
  for (const strip of data.viaducts?.strips ?? []) {
    const rows = sections(strip);
    rows.slice(1).forEach((b, at) => { const a = rows[at]; shapes.push({ ring: [a.l, b.l, b.r, a.r, a.l].map(out), holes: [], y: (a.y + b.y) / 2 }); });
  }
  city.set(id, { id, data, origin, rise: row.rise, decks: shapes.map(shape => ({ ...shape, box: boxOf(shape, 1) })), ground: tileGrounds(data).roadAt });
}
const total = { links: 0, raised: 0, moved: 0, removed: 0, gates: 0, left: 0 };
for (const tile of city.values()) {
  if (!rail && bridges[tile.id]) { delete bridges[tile.id].piers; delete bridges[tile.id].linkPiers; }
  const viaducts = rail ? baked('rail-decks', tile.id) : made(tile.id), long = rail ? [] : longLinks(bridges[tile.id]?.links);
  if (!viaducts && !long.length) continue;
  const [east, south] = tile.id.split('_').map(Number), [ox, oz] = tile.origin;
  const decks = [-1, 0, 1].flatMap(x => [-1, 0, 1].flatMap(z => city.get((east + x) + '_' + (south + z))?.decks ?? []));
  const pierced = (x, z, top) => { const p = [x + ox, z + oz]; return decks.some(deck => deck.y < top - 3 && p[0] >= deck.box[0] && p[0] <= deck.box[2] && p[1] >= deck.box[1] && p[1] <= deck.box[3] && containsPoint(deck, p) && deck.y > tile.ground(x, z) + 2); };
  const driven = nearRoads(tile.id, size, id => city.get(id)?.data.mobility.roads);
  if (long.length) {
    // 이웃 조각에는 긴 이음이 싣는 길이 지상의 길로 남아 있다. 그 길은 상판 위의 길이라 교각이 피하지 않는다.
    const carried = new Set(long.map(strip => strip.id.replace('link/', 'osm/way/'))), own = new Set(tile.data.mobility.roads);
    const linked = driven.filter(road => own.has(road) || !carried.has(road.id.split(':')[0]));
    const first = long.flatMap(linkPiers), { piers, count } = pierSpots(tile.data, linked, { strips: long, piers: first }, undefined, pierced, true);
    // 땅에 닿은 끝에서는 기둥이 설 틈이 없다.
    bridges[tile.id].linkPiers = first.flatMap((row, i) => { const fix = piers[i], [x, z, top, turn, cap = 0, single = 0] = fix || row; return fix === 0 || top / 100 - tile.ground(x / 100, z / 100) < 1.5 ? [] : [[x, z, top, turn, row[4], ...fix ? [cap, single] : []]]; });
    total.links += bridges[tile.id].linkPiers.length;
    for (const key in count) total[key] += count[key];
  }
  if (!viaducts) continue;
  const spots = pierSpots(tile.data, driven, viaducts, rail ? undefined : tile.rise, pierced);
  if (rail) writeFileSync(new URL(`rail-decks/${tile.id}.json`, real), JSON.stringify({ ...viaducts, piers: viaducts.piers.flatMap((row, i) => spots.piers[i] === 0 ? [] : [spots.piers[i] ? [...spots.piers[i].slice(0, 4), row[4], ...spots.piers[i].slice(4)] : row]) }));
  else if (Object.keys(spots.piers).length) (bridges[tile.id] ??= {}).piers = spots.piers;
  for (const key in spots.count) total[key] += spots.count[key];
}
if (!rail) writeFileSync(new URL('bridges.json', real), JSON.stringify(bridges) + '\n');
console.log(`교각: 올린 상판까지 ${total.raised}개를 올리고, 차도·아래층 상판에서 ${total.moved}개를 옮기고 ${total.removed}개를 뺐다. 차도 양옆에 두 기둥으로 세운 것 ${total.gates}개. 남은 것 ${total.left}개. 이음 상판의 교각 ${total.links}개.`);

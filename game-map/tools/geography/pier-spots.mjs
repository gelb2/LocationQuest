// 고가 교각의 높이와 자리. 올린 상판 밑의 교각은 상판까지 올리고, 차도나 아래층 상판을 뚫는 교각은 고가를 따라 8m까지 옮긴다.
// 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리
//
//   node game-map/tools/geography/pier-spots.mjs   (bridge-decks.mjs를 돌린 다음에)
//
// 읽는 자료: 서울 지도 조각, 고가도로 목록, bridges.json. 쓰는 곳: bridges.json의 조각별 piers(고가 교각 번호 → [x, z, 윗면, 방향], cm와 도).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { areaIndex, boxOf } from '../../src/mapped/area-index.js';
import { withBridges } from '../../src/mapped/bridge-grade.js';
import { tileLayers, tileScene } from '../../src/mapped/load-tiles.js';
import { containsPoint } from '../../src/mapped/polygon-coverage.js';
import { roadIsFootpath } from '../../src/mapped/road-roles.js';
import { withTunnels } from '../../src/mapped/tunnel-mouths.js';
import { deckDepth, sections, withViaducts } from '../../src/mapped/viaducts.js';
import { tileGrounds } from '../../src/world-real/tile-grounds.js';

const reach = 8, apart = 16, shifts = Array.from({ length: reach * 2 }, (_, i) => (i % 2 ? -1 : 1) * (Math.floor(i / 2) + 1));

/** `made`는 손대기 전의 고가 자료, `rise`는 올린 값(고가 번호 → 단면마다 cm), `pierced(x, z, top)`은 아래층 상판을 뚫는 자리.
 * 고친 교각만 `{ 번호: [x, z, 윗면, 방향] }`(cm, 도)로 낸다. */
function pierSpots(data, made, rise, pierced) {
  const lanes = areaIndex(data.mobility.roads.filter(road => !roadIsFootpath(road)));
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
  const stands = made.piers.map(([x, z]) => [x / 100, z / 100]), out = {}, count = { raised: 0, moved: 0, left: 0 };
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
    const here = at(own.line, own.s), side = (p[0] - here.mid[0]) * here.across[0] + (p[1] - here.mid[1]) * here.across[1];
    const feet = wide > 24 ? [-wide * .24, wide * .24] : [0];
    const tried = (s, paved) => {
      const to = at(own.line, s), spot = s === own.s ? p : [to.mid[0] + to.across[0] * side, to.mid[1] + to.across[1] * side];
      const angle = turn + (Math.atan2(to.across[1], to.across[0]) - Math.atan2(here.across[1], here.across[0])) * 180 / Math.PI;
      const way = [Math.cos(angle * Math.PI / 180), Math.sin(angle * Math.PI / 180)], height = top + (to.y - here.y) + to.lift;
      const bad = feet.some(u => [[0, 0], [1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]].some(([du, dv], edge) => {
        const q = [spot[0] + way[0] * u + du, spot[1] + way[1] * u + dv];
        if (pierced(q[0], q[1], height)) return true;
        if (water(...q)) return false;
        // 지금 자리는 기둥 가운데가 차도인지로, 옮길 자리는 기둥 둘레까지 본다.
        if (s === own.s && edge) return false;
        return Boolean(lanes(...q) || paved && (pavement(...q) || house(...q)));
      }));
      return { bad, spot, height, angle: ((angle % 180) + 180) % 180 };
    };
    let found = tried(own.s, false);
    if (found.bad) {
      const free = paved => shifts.map(shift => own.s + shift).filter(s => s > 1 && s < own.line.rows.at(-1).s - 1).map(s => tried(s, paved))
        .find(next => !next.bad && !stands.some((q, i) => i !== index && Math.hypot(q[0] - next.spot[0], q[1] - next.spot[1]) < Math.min(apart, Math.hypot(q[0] - p[0], q[1] - p[1]))));
      const next = free(true) ?? free(false);
      if (next) { found = next; count.moved++; } else count.left++;
    }
    if (found.spot === p && Math.abs(found.height - top) < .3) return;
    if (found.height - top >= .3) count.raised++;
    stands[index] = found.spot;
    out[index] = [Math.round(found.spot[0] * 100), Math.round(found.spot[1] * 100), Math.round(found.height * 100), Math.round(found.angle * 10) / 10];
  });
  return { piers: out, count };
}

const real = new URL('../../src/world-real/', import.meta.url), tiles = new URL('../../public/cities/seoul/tiles/', import.meta.url);
const json = url => JSON.parse(readFileSync(url)), index = json(new URL('index.json', tiles)), size = index.grid.size;
const read = (id, name) => {
  const path = new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`, tiles), packed = new URL(path.href + '.gz');
  return existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(path);
};
const paving = json(new URL('tunnel-paving.json', real)), tunnels = json(new URL('tunnel-records.json', real)), bridges = json(new URL('bridges.json', real));
const made = id => { const path = new URL(`viaducts/${id}.json`, real); return existsSync(path) ? json(path) : undefined; };
// 도시 좌표: 조각 번호 × 960m + 조각 안의 자리.
const city = new Map();
for (const id of Object.keys(index.tiles)) {
  const data = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, JSON.parse(read(id, name))])));
  const viaducts = made(id);
  if (viaducts) withViaducts(data, viaducts);
  withTunnels(data, paving[id], tunnels[id]);
  const { piers, ...row } = bridges[id] ?? {};
  withBridges(data, row);
  const [east, south] = id.split('_').map(Number), origin = [(east + .5) * size, (south + .5) * size], out = ([x, z]) => [x + origin[0], z + origin[1]];
  const shapes = data.mobility.bridges.filter(deck => !deck.stones).map(deck => ({ ring: deck.ring.map(out), holes: (deck.holes ?? []).map(hole => hole.map(out)), y: deck.deckY }));
  for (const strip of data.viaducts?.strips ?? []) {
    const rows = sections(strip);
    rows.slice(1).forEach((b, at) => { const a = rows[at]; shapes.push({ ring: [a.l, b.l, b.r, a.r, a.l].map(out), holes: [], y: (a.y + b.y) / 2 }); });
  }
  city.set(id, { id, data, origin, rise: row.rise, decks: shapes.map(shape => ({ ...shape, box: boxOf(shape, 1) })), ground: tileGrounds(data).roadAt });
}
const total = { raised: 0, moved: 0, left: 0 };
for (const tile of city.values()) {
  if (bridges[tile.id]) delete bridges[tile.id].piers;
  const viaducts = made(tile.id);
  if (!viaducts) continue;
  const [east, south] = tile.id.split('_').map(Number), [ox, oz] = tile.origin;
  const decks = [-1, 0, 1].flatMap(x => [-1, 0, 1].flatMap(z => city.get((east + x) + '_' + (south + z))?.decks ?? []));
  const pierced = (x, z, top) => { const p = [x + ox, z + oz]; return decks.some(deck => deck.y < top - 3 && p[0] >= deck.box[0] && p[0] <= deck.box[2] && p[1] >= deck.box[1] && p[1] <= deck.box[3] && containsPoint(deck, p) && deck.y > tile.ground(x, z) + 2); };
  const spots = pierSpots(tile.data, viaducts, tile.rise, pierced);
  if (Object.keys(spots.piers).length) (bridges[tile.id] ??= {}).piers = spots.piers;
  for (const key in total) total[key] += spots.count[key];
}
writeFileSync(new URL('bridges.json', real), JSON.stringify(bridges) + '\n');
console.log(`교각: 올린 상판까지 ${total.raised}개를 올리고, 차도·아래층 상판에서 ${total.moved}개를 옮겼다. 8m 안에 자리가 없는 것 ${total.left}개.`);

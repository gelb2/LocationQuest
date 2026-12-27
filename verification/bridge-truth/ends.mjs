// 찻길 다리를 게임의 땅과 상판 높이로 걸어 끝이 뜬 자리, 길보다 낮은 끝, 위아래 틈이 4.5m에 못 미치는 곳을 적는다.
// 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리
//
//   node verification/bridge-truth/ends.mjs <ways.py 결과.json> <쓸 파일.json>
//
// 다리 길의 가운데에서 양쪽으로 2m씩 걸으며 지금 높이에 가장 가까운 바닥(상판, 고가, 땅의 길)을 딛는다. 다리를 지나면 이어진 길을 200m까지 따라간다.
// 한 걸음에 1.2m 넘게 내려가면 `drop`, 올라가면 `rise`다. 옆 3m 안에 이어지는 바닥이 있으면 선과 상판이 어긋난 것으로 보고 건너간다.
// 좌표는 EPSG:5186(동, 북), 높이는 해발 m.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { deckKey, withBridges } from '../../game-map/src/mapped/bridge-grade.js';
import { tileLayers, tileScene } from '../../game-map/src/mapped/load-tiles.js';
import { withTunnels } from '../../game-map/src/mapped/tunnel-mouths.js';
import { deckDepth, sections, withViaducts } from '../../game-map/src/mapped/viaducts.js';
import { areaIndex, boxOf } from '../../game-map/src/mapped/area-index.js';
import { tileGrounds } from '../../game-map/src/world-real/tile-grounds.js';

const base = new URL('../../game-map/', import.meta.url), tiles = new URL('public/cities/seoul/tiles/', base);
const json = path => JSON.parse(readFileSync(new URL(path, base)));
const index = JSON.parse(readFileSync(new URL('index.json', tiles))), { size, west, north } = index.grid;
const paving = json('src/world-real/tunnel-paving.json'), tunnels = json('src/world-real/tunnel-records.json'), settled = json('src/world-real/bridges.json');
const STEP = 2, JUMP = 1.2, BEYOND = 200, LOW = 4.5;
const read = (id, name) => {
  const path = new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`, tiles), packed = new URL(path.href + '.gz');
  return JSON.parse(existsSync(packed) ? gunzipSync(readFileSync(packed)) : readFileSync(path));
};
const middle = id => { const [east, south] = id.split('_').map(Number); return [west + (east + .5) * size, north - (south + .5) * size]; };
const load = id => {
  const data = tileScene(index, id, Object.fromEntries(tileLayers.map(name => [name, read(id, name)])));
  const made = new URL(`src/world-real/viaducts/${id}.json`, base);
  if (existsSync(made)) withViaducts(data, JSON.parse(readFileSync(made)));
  withTunnels(data, paving[id], tunnels[id]);
  withBridges(data, { ...settled[id], roads: undefined });
  return data;
};

// 첫 번째: 모든 조각의 상판과 고가를 도시 좌표로 모은다.
const cell = 64, grid = new Map(), strips = [];
const put = (box, item) => { for (let i = Math.floor(box[0] / cell); i <= Math.floor(box[2] / cell); i++) for (let k = Math.floor(box[1] / cell); k <= Math.floor(box[3] / cell); k++) { const key = i + ',' + k; if (!grid.has(key)) grid.set(key, []); grid.get(key).push(item); } };
for (const id of Object.keys(index.tiles)) {
  const data = load(id), [x0, y0] = middle(id), place = ([x, z]) => [x0 + x, y0 - z];
  for (const deck of data.mobility.bridges) {
    if (!Number.isFinite(deck.deckY)) continue;
    const shape = { ring: deck.ring.map(place), holes: deck.holes.map(hole => hole.map(place)) }, has = areaIndex([shape]);
    put(boxOf(shape), { key: String(deckKey(deck)), tile: id, name: deck.name, kind: 'bridge', at: (x, y) => has(x, y) ? deck.deckY : undefined });
  }
  for (const strip of data.viaducts?.strips ?? []) {
    const rows = sections(strip).map(row => ({ ...row, l: place(row.l), r: place(row.r) })), key = 'strip/' + strip.id, part = strips.length;
    strips.push({ key, part, tile: id, name: strip.name, kind: strip.kind, rows });
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1], b = rows[i], shape = { ring: [a.l, b.l, b.r, a.r, a.l], holes: [] }, has = areaIndex([shape]);
      const from = [(a.l[0] + a.r[0]) / 2, (a.l[1] + a.r[1]) / 2], dx = (b.l[0] + b.r[0]) / 2 - from[0], dy = (b.l[1] + b.r[1]) / 2 - from[1], long = dx * dx + dy * dy || 1;
      put(boxOf(shape), { key, part, tile: id, name: strip.name, kind: strip.kind, at: (x, y) => has(x, y) ? a.y + (b.y - a.y) * Math.max(0, Math.min(1, ((x - from[0]) * dx + (y - from[1]) * dy) / long)) : undefined });
    }
  }
}
const decksAt = (x, y) => (grid.get(Math.floor(x / cell) + ',' + Math.floor(y / cell)) ?? []).flatMap(deck => { const top = deck.at(x, y); return top === undefined ? [] : [{ y: top, deck }]; });

// 땅의 길 높이는 게임과 같은 함수로 조각마다 만든다. 쓴 지 오래된 조각은 버린다.
const grounds = new Map();
const tileAt = (x, y) => `${Math.floor((x - west) / size)}_${Math.floor((north - y) / size)}`;
const groundAt = (x, y) => {
  const id = tileAt(x, y);
  if (!index.tiles[id]) return undefined;
  let at = grounds.get(id);
  if (at) grounds.delete(id); else at = tileGrounds(load(id)).roadAt;
  grounds.set(id, at);
  if (grounds.size > 40) grounds.delete(grounds.keys().next().value);
  const [x0, y0] = middle(id);
  return at(x - x0, y0 - y);
};
const surfaces = (x, y) => { const ground = groundAt(x, y); return ground === undefined ? decksAt(x, y) : [...decksAt(x, y), { y: ground }]; };
const nearest = (list, h) => list.reduce((best, item) => !best || Math.abs(item.y - h) < Math.abs(best.y - h) ? item : best, undefined);

// 두 번째: 다리 길을 걷는다.
// 다른 길이 가운데에 붙는 자리에서도 이어지도록 함께 쓰는 점에서 길을 나눈다. 점의 좌표가 노드 번호를 대신한다.
const recorded = JSON.parse(readFileSync(process.argv[2])), used = new Map(), byNode = new Map();
for (const way of recorded) for (const point of way[5]) used.set(String(point), (used.get(String(point)) ?? 0) + 1);
const ways = recorded.flatMap(([id, over, layer, , , line]) => {
  const parts = [];
  let from = 0;
  for (let i = 1; i < line.length; i++) if (i === line.length - 1 || used.get(String(line[i])) > 1) { const part = line.slice(from, i + 1); parts.push([id, over, layer, String(part[0]), String(part.at(-1)), part]); from = i; }
  return parts;
});
for (const way of ways) for (const node of [way[3], way[4]]) { if (!byNode.has(node)) byNode.set(node, []); byNode.get(node).push(way); }
const lengths = line => line.slice(1).map((b, i) => Math.hypot(b[0] - line[i][0], b[1] - line[i][1]));
const along = (line, at) => {
  const each = lengths(line);
  let left = at;
  for (let i = 0; i < each.length; i++) {
    if (left <= each[i] || i === each.length - 1) { const t = each[i] ? Math.min(1, left / each[i]) : 0, [ax, ay] = line[i], [bx, by] = line[i + 1]; return { p: [ax + (bx - ax) * t, ay + (by - ay) * t], d: [(bx - ax) / (each[i] || 1), (by - ay) / (each[i] || 1)] }; }
    left -= each[i];
  }
};
const total = line => lengths(line).reduce((a, b) => a + b, 0);
/** 끝 노드에서 가장 곧게 이어지는 길. 60도 넘게 꺾이면 이어진 것으로 보지 않는다. */
const onward = (way, node, dir) => {
  let best, most = .5;
  for (const next of byNode.get(node) ?? []) {
    if (next === way) continue;
    const line = next[3] === node ? next[5] : next[5].toReversed(), { d } = along(line, Math.min(6, total(line))), straight = d[0] * dir[0] + d[1] * dir[1];
    if (straight > most) { most = straight; best = { way: next, line, end: next[3] === node ? next[4] : next[3] }; }
  }
  return best;
};

const breaks = [], low = new Map(), bare = [];
const seen = new Set();
for (const way of ways) {
  const [id, over, layer, first, last, coords] = way;
  if (!over || layer < 0) continue;
  const length = total(coords), start = along(coords, length / 2), decks = decksAt(...start.p).sort((a, b) => a.y - b.y);
  if (!decks.length) { if (groundAt(...start.p) !== undefined) bare.push({ way: id, at: start.p.map(Math.round), length: Math.round(length) }); continue; }
  // 고가가 된 다리 길은 제 고가에서 출발한다. 밑에 다른 상판이 있으면 층 번호만으로는 그 상판을 고른다.
  const from = decks.find(({ deck }) => deck.key === 'strip/' + id || deck.key.startsWith(`strip/part/${id}/`) || deck.key === 'strip/link/' + id) ?? decks[Math.min(Math.max(layer, 1), decks.length) - 1];
  for (const sign of [1, -1]) {
    let h = from.y, on = from.deck, line = sign > 0 ? coords : coords.toReversed(), node = sign > 0 ? last : first, current = way, at = length / 2, beyond = 0, flat = 0;
    while (true) {
      at += STEP;
      if (at > total(line)) {
        const next = onward(current, node, along(line, total(line)).d);
        if (!next) {
          const end = line.at(-1), ground = groundAt(...end);
          if (on && ground !== undefined && h - ground > JUMP && (byNode.get(node) ?? []).length < 2) breaks.push({ kind: 'stop', way: id, at: end.map(Math.round), from: h, to: ground, deck: on.key, tile: tileAt(...end), name: on.name, cause: '길 끝' });
          break;
        }
        at -= total(line); current = next.way; line = next.line; node = next.end;
      }
      const { p, d } = along(line, at), bridged = current[1];
      if (!bridged) beyond += STEP;
      const list = surfaces(...p);
      let best = nearest(list, h);
      if (!best) break;
      if (Math.abs(best.y - h) > JUMP) {
        const side = [1.5, -1.5, 3, -3].map(off => nearest(surfaces(p[0] - d[1] * off, p[1] + d[0] * off), h)).find(item => item && Math.abs(item.y - h) <= JUMP);
        // 2m 앞이나 4m 앞에서 같은 높이로 이어지면 이음새의 실금이다. 전차는 건너간다.
        const past = !side && [2, 4].map(more => at + more <= total(line) ? nearest(surfaces(...along(line, at + more).p), h) : undefined).find(item => item && Math.abs(item.y - h) <= JUMP);
        if (side) best = side;
        else if (past) best = past;
        else {
          const kind = best.y < h ? 'drop' : 'rise', ahead = [];
          for (let more = 0; more <= 40; more += STEP) if (at + more <= total(line)) ahead.push(...decksAt(...along(line, at + more).p));
          const [x0, y0] = middle(tileAt(...p)), edge = size / 2 - Math.max(Math.abs(p[0] - x0), Math.abs(p[1] - y0));
          const cause = edge < 4 ? '조각 가장자리' : ahead.some(item => Math.abs(item.y - h) <= JUMP) ? '상판 사이 틈' : ahead.some(item => Math.abs(item.y - h) < 8) ? '높이 어긋남(상판끼리)' : bridged ? '이어지는 상판 없음' : '높이 어긋남(땅의 길)';
          const spot = p.map(Math.round), key = kind + spot.map(v => Math.round(v / 12)).join() + ':' + Math.round(h / 2);
          // 끊긴 자리부터 OpenStreetMap에 다리로 적힌 길이 이어지는 동안, 경사 8% 안에서 닿는 상판이나 다리가 끝나는 땅을 찾는다.
          let span;
          // 시작점은 떠나는 상판이 실제로 덮는 자리여야 한다. 옆으로 3m 비켜 건넌 걸음은 최대 8m 뒤에서 그 자리를 찾는다.
          const start = on ? [0, 2, 4, 6, 8].map(back => at - STEP - back).find(s => s >= 0 && decksAt(...along(line, s).p).some(item => item.deck.key === on.key && Math.abs(item.y - h) < .3)) : undefined;
          if (kind === 'drop' && current[1] && start !== undefined) {
            let w = current, l = line, n = node, s = start, path = [along(line, start).p];
            for (s = start; s + STEP < at - .01;) path.push(along(line, s += STEP).p);
            s = at - STEP;
            for (let gone = STEP; gone <= 600; gone += STEP) {
              s += STEP;
              if (s > total(l)) { const next = onward(w, n, along(l, total(l)).d); if (!next) break; s -= total(l); w = next.way; l = next.line; n = next.end; }
              const q = along(l, s).p;
              path.push(q);
              const ground = groundAt(...q), far = w[1] ? decksAt(...q) : ground === undefined ? [] : [{ y: ground }];
              const hit = far.find(item => Math.abs(item.y - h) <= Math.max(.3, gone * .075) && (!item.deck || item.deck.key !== on?.key));
              if (hit) { span = { length: gone + at - STEP - start, to: +hit.y.toFixed(2), deck: hit.deck?.key, path: path.map(v => v.map(c => +c.toFixed(2))) }; break; }
              if (!w[1]) break;
            }
          }
          if ((on || decksAt(...p).length) && !seen.has(key)) { seen.add(key); breaks.push({ span, kind, way: id, onto: current[0], at: spot, dir: d.map(v => +v.toFixed(2)), from: +h.toFixed(2), to: +best.y.toFixed(2), deck: on?.key, next: best.deck?.key, tile: tileAt(...p), name: on?.name, cause }); }
          break;
        }
      }
      h = best.y; on = best.deck;
      if (on) for (const item of list) {
        if (!item.deck || item.deck.key === on.key || item.y - h <= JUMP) continue;
        const gap = item.y - deckDepth[item.deck.kind] - h, key = on.key + '>' + item.deck.key;
        if (gap < LOW && !(low.get(key)?.gap <= gap)) low.set(key, { lower: on.key, upper: item.deck.key, gap: +gap.toFixed(2), at: p.map(Math.round), tile: tileAt(...p), name: on.name, over: item.deck.name, way: id });
      }
      if (!bridged) { const ground = groundAt(...p); flat = ground !== undefined && Math.abs(h - ground) < .3 ? flat + STEP : 0; if (flat >= 10 || beyond >= BEYOND) break; }
    }
  }
}

// 고가의 끝: 끝 밖 1.5m에 1.2m 안의 바닥이 하나도 없으면 공중에서 끝난 것이다.
const open = [];
for (const strip of strips) for (const [row, prior] of [[strip.rows[0], strip.rows[1]], [strip.rows.at(-1), strip.rows.at(-2)]]) {
  if (!prior) continue;
  const mid = r => [(r.l[0] + r.r[0]) / 2, (r.l[1] + r.r[1]) / 2], a = mid(prior), b = mid(row), long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  const probes = [.15, .5, .85].flatMap(t => [.5, 1.5, 3].map(out => [row.l[0] + (row.r[0] - row.l[0]) * t + d[0] * out, row.l[1] + (row.r[1] - row.l[1]) * t + d[1] * out]));
  if (probes.some(p => surfaces(...p).some(item => item.deck?.part !== strip.part && Math.abs(item.y - row.y) <= JUMP))) continue;
  const ground = groundAt(...b);
  if (ground === undefined || row.y - ground <= JUMP) continue;
  open.push({ deck: strip.key, tile: strip.tile, name: strip.name, kind: strip.kind, at: b.map(Math.round), dir: d.map(v => +v.toFixed(2)), y: +row.y.toFixed(2), ground: +ground.toFixed(2) });
}
writeFileSync(process.argv[3], JSON.stringify({ breaks, open, low: [...low.values()], bare }));
const count = rows => rows.reduce((sum, r) => (sum[r] = (sum[r] ?? 0) + 1, sum), {});
console.log('걸음이 끊긴 곳', count(breaks.map(b => b.kind + ' ' + b.cause)));
console.log('바닥 없이 끝나는 고가 끝', open.length, '틈이 4.5m 아래', low.size, '상판 없는 다리 길', bare.length, bare.reduce((a, b) => a + b.length, 0), 'm');

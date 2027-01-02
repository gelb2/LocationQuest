// 정본: design/TERRAIN-DATA-CANON.md#고가도로와-다리
// 부술 수 없는 큰 다리를, 밑을 지나는 간선도로로 전차가 다닐 수 있는 높이까지 올린다.
import { containsPoint } from '../../src/mapped/polygon-coverage.js';
import { edgeDistance } from '../../src/mapped/bridge-grade.js';
import { deckDepth, sections } from '../../src/mapped/viaducts.js';

/** 차도에서 상판 윗면까지: 전차 8.9m, 상판 두께 0.82m와 여유. */
export const passing = 10;
const most = 7.5, arterial = 4.5, spread = 150, sunken = 4;
// 서울교는 짧아서 올리면 옆의 노들로와 여의대로가 비탈에 묻힌다. 밑의 올림픽대로를 낮춘다.
const kept = new Set(['bridges/603']);
// 밑을 수직으로 파면 상판 옆 길에서 상판으로 드는 자리에 2.5m 턱이 생기는 상판(-5_6).
const unwalled = new Set(['bridges/613']);
const smooth = t => t * t * (3 - 2 * t), gapOf = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** 상판 밑을 끝에서 끝까지 가로지르는 간선도로마다 가장 좁은 간격. 상판과 나란한 길은 그 다리의 진입로다. */
function clearances(deck, roads, height) {
  const out = [];
  for (const { line, half } of roads) {
    if (half < arterial) continue;
    let run, outside = false;
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]], length = gapOf(a, b), pieces = Math.ceil(length / 2);
      if (!pieces || Math.abs((b[0] - a[0]) * deck.axis[0] + (b[1] - a[1]) * deck.axis[1]) / length > .85) { run = undefined; outside = false; continue; }
      for (let j = 0; j < pieces; j++) {
        const p = [a[0] + (b[0] - a[0]) * j / pieces, a[1] + (b[1] - a[1]) * j / pieces];
        if (containsPoint(deck, p)) { if (outside || run !== undefined) run = Math.min(run ?? Infinity, deck.y - height(p)); }
        else { if (run !== undefined) out.push(run); run = undefined; outside = true; }
      }
    }
  }
  return out;
}

/**
 * `tiles`의 상판(`decks`)과 고가(`data.viaducts`)를 고친다. `banks`는 상판 번호마다 이어진 땅이 상판보다 높은 만큼(m)이고 가장 낮은 끝의 값이다. 닿아 있는 공식 상판은 함께 올리고, 이어진 고가는 150m에 걸쳐 원래 높이로 내린다.
 * 조각마다 `own.level`(상판 높이)과 `own.rise`(고가 번호 → 단면마다 올린 값, cm)를 적는다.
 */
export function liftDecks(tiles, { height, lasting, whole, links, roofs, banks = new Map() }) {
  const official = new Map(), lifted = new Map(), dug = new Set();
  // 길 위를 가로지르는 고가 밑으로도 전차가 지나가야 한다.
  const allowed = (id, rise) => Math.min(most, rise, Math.max(0, (roofs.get(id) ?? Infinity) - passing + .8));
  for (const tile of tiles) for (const deck of tile.decks) if (deck.official) (official.get(deck.id) ?? official.set(deck.id, []).get(deck.id)).push({ tile, deck });
  for (const [id, pieces] of official) {
    if (kept.has(id) || !pieces.some(({ deck }) => lasting(deck) && !/철교|철도/.test(deck.name ?? ''))) continue;
    const lows = pieces.flatMap(({ tile, deck }) => clearances(deck, tile.roads, height)).filter(gap => gap > 2.2);
    const rise = allowed(id, passing - Math.min(...lows, passing));
    if (rise > .5) lifted.set(id, rise);
    // 양쪽 길이 상판보다 한참 높은 땅에서 들어오면 상판 높이가 잘못 적힌 것이다. 그 땅에 맞춘다.
    const bank = banks.get(id) ?? 0;
    if (bank > sunken && bank > rise) { lifted.set(id, bank); dug.add(id); }
  }
  const near = (a, b) => a.box[0] <= b.box[2] && a.box[2] >= b.box[0] && a.box[1] <= b.box[3] && a.box[3] >= b.box[1]
    && (a.ring.some(([x, z]) => containsPoint(b, [x, z]) || edgeDistance(b, x, z) < 2) || b.ring.some(([x, z]) => containsPoint(a, [x, z])));
  const queue = [...lifted.keys()];
  while (queue.length) {
    const id = queue.pop(), rise = lifted.get(id);
    for (const [other, pieces] of official) {
      if (other === id || kept.has(other) || (lifted.get(other) ?? 0) >= rise) continue;
      const linked = links.some(({ deck, next }) => !next.strip && (deck.id === id && next.id === other || deck.id === other && next.id === id));
      const touches = linked || pieces.some(({ deck }) => !/철교|철도/.test(deck.name ?? '') && official.get(id).some(mine => Math.abs(mine.deck.y - deck.y) < 2 && near(mine.deck, deck)));
      const share = touches ? allowed(other, rise) : 0;
      if (share > .5 && share > (lifted.get(other) ?? 0)) { lifted.set(other, share); queue.push(other); }
    }
  }

  const strips = tiles.flatMap(tile => (tile.data.viaducts?.strips ?? []).map((strip, index) => {
    const rows = sections(strip).map(({ l, r, y }) => { const a = tile.out(l), b = tile.out(r); return { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], y }; });
    return { tile, index, rows, name: strip.name ?? strip.kind };
  })), joins = [], reached = new Set(), work = [];
  const decks = [...lifted].flatMap(([id, rise]) => official.get(id).map(({ deck }) => ({ deck, rise, slack: dug.has(id) ? 3.2 : 1.7, top: dug.has(id) ? deck.y + rise : Infinity })));
  for (const strip of strips) for (const [at, { p, y }] of strip.rows.entries()) for (const { deck, rise, slack, top } of decks) {
    // 땅에 내려앉은 고가 끝이 상판 가장자리에 걸친 것은 이어진 것이 아니다. 올리면 이어진 차도와 턱이 생긴다.
    if (top < Infinity && (at === 0 || at === strip.rows.length - 1) && Math.abs(y - height(p)) < 1.2 && edgeDistance(deck, ...p) < 4) continue;
    if (p[0] < deck.box[0] || p[0] > deck.box[2] || p[1] < deck.box[1] || p[1] > deck.box[3] || Math.abs(y - deck.y) > slack) continue;
    if (!containsPoint(deck, p) && edgeDistance(deck, ...p) > 4) continue;
    joins.push({ p, rise, top });
    if (!reached.has(strip)) { reached.add(strip); work.push(strip); }
  }
  for (const { deck, next, p } of links) if (next.strip && lifted.has(deck.id)) for (const strip of strips) if (strip.rows.some(row => gapOf(row.p, p) < 30 && Math.abs(row.y - next.y) < 1.5)) {
    joins.push({ p, rise: lifted.get(deck.id), top: dug.has(deck.id) ? deck.y + lifted.get(deck.id) : Infinity });
    if (!reached.has(strip)) { reached.add(strip); work.push(strip); }
  }
  const ends = strip => [strip.rows[0], strip.rows.at(-1)];
  while (work.length) {
    const strip = work.pop();
    for (const other of strips) if (!reached.has(other) && ends(strip).some(a => other.rows.some(b => gapOf(a.p, b.p) < 4 && Math.abs(a.y - b.y) < 1.5)) ) { reached.add(other); work.push(other); }
  }
  const landings = [...reached].flatMap(ends).filter(({ p, y }) => { const ground = height(p); return ground !== undefined && y - ground < 1.2 && !joins.some(join => join.top < Infinity && gapOf(join.p, p) < 4); }).map(({ p }) => p);
  let raised = 0;
  for (const { tile, index, rows } of reached) {
    const own = rows.map(({ p, y }) => {
      let best = 0;
      const land = Math.min(...landings.map(end => gapOf(end, p)), Infinity);
      for (const { p: at, rise, top } of joins) {
        const away = gapOf(at, p), share = Math.min(1 - away / spread, land / (land + away || 1));
        // 높이가 잘못 적힌 상판에 맞춰 내려와 있던 고가는 바로잡은 상판보다 높이지 않는다.
        if (share > 0) best = Math.max(best, Math.min(rise * smooth(Number.isNaN(share) ? 1 : share), Math.max(0, top - y)));
      }
      return Math.round(best * 100);
    });
    if (own.some(Boolean)) { (tile.own.rise ??= {})[index] = own; raised++; }
  }
  const report = [];
  for (const [id, rise] of lifted) {
    const row = whole.get(id), before = row.y;
    row.y = Math.round((row.y + rise) * 100) / 100;
    report.push([official.get(id)[0].deck.name ?? '이름 없음', id, +before.toFixed(1), +row.y.toFixed(1)]);
    for (const { tile, deck } of official.get(id)) deck.y = tile.own.level[id] = row.y;
  }
  return { report, raised };
}

/**
 * 고가를 만들 때 끝을 붙인 상판(`tile.made`)의 높이가 그 뒤에 바뀌었거나 그 상판을 뺐으면, 그 자리를 덮는 남은 상판의 높이에 고가 끝을 맞춘다.
 * 이어진 고가도 함께 150m(높이 차가 크면 6% 경사가 되는 거리)에 걸쳐 원래 높이로 내린다.
 * `pins`는 상판에 닿지 않고 끝나 높이를 따로 적은 고가 끝이다(deck-fixes.mjs).
 * `soft`는 땅의 길과 만나는데 둑 자리가 없는 끝(고가 번호 → `[{ at, top }]`)이고 `pins`가 앞선다. 상판에 얹힌 고가를 떼거나 밑을 지나는 길의 틈을 4.5m 아래로 줄이면 내리지 않고 `refused`에 넣는다.
 */
export function pinStrips(tiles, { height, pins = new Map(), soft = new Map(), refused = new Set() }) {
  const covers = (deck, p, near) => p[0] >= deck.box[0] - near && p[0] <= deck.box[2] + near && p[1] >= deck.box[1] - near && p[1] <= deck.box[3] + near && (containsPoint(deck, p) || edgeDistance(deck, ...p) < near);
  const made = tiles.flatMap(tile => tile.made), kept = tiles.flatMap(tile => tile.decks.filter(deck => deck.official));
  const strips = tiles.flatMap(tile => (tile.data.viaducts?.strips ?? []).map((strip, index) => {
    const lifted = tile.own.rise?.[index];
    const rows = sections(strip).map(({ l, r, y }, at) => { const a = tile.out(l), b = tile.out(r); return { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], y, now: y + (lifted?.[at] ?? 0) / 100 }; });
    return { tile, index, rows, id: String(strip.id), depth: deckDepth[strip.kind] ?? 1.2 };
  }));
  const ends = strip => [strip.rows[0], strip.rows.at(-1)], more = new Map();
  const roads = tiles.flatMap(tile => tile.roads ?? []);
  /** `p`에서 `way` 방향의 고가 밑을 가로지르는 차도가 있는지. */
  const crossing = (p, way) => roads.some(({ line, half }) => line.slice(1).some((b, i) => {
    const a = line[i], u = b[0] - a[0], v = b[1] - a[1], long = Math.hypot(u, v) || 1;
    if (Math.abs(u * way[0] + v * way[1]) / long > .85) return false;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * u + (p[1] - a[1]) * v) / (long * long)));
    return Math.hypot(p[0] - a[0] - u * t, p[1] - a[1] - v * t) < half;
  }));
  /** 고가를 `own`만큼 옮길 때 단면마다 실제로 바뀌는 높이. 이미 올린 단면은 내리지 않는다. */
  const shift = ({ tile, index, rows }, own) => {
    const lifted = tile.own.rise?.[index];
    return rows.map((row, at) => { const before = (lifted?.[at] ?? 0) / 100, pin = own[at]; return row.y + (pin > 0 ? Math.max(before, pin) : before || pin) - row.now; });
  };
  /** 옮기면 이어져 있던 고가끼리나 고가 끝과 땅 사이에 1.2m 넘는 턱이 생기는지. */
  const parts = drafts => {
    const moves = new Map(drafts.map(([one, own]) => [one, shift(one, own)])), by = (one, at) => moves.get(one)?.[at] ?? 0;
    return drafts.some(([one]) => strips.some(other => other !== one && [[one, other], [other, one]].some(([a, b]) => [0, a.rows.length - 1].some(tip => {
      const end = a.rows[tip];
      return b.rows.some((row, at) => {
        const gap = Math.abs(end.now - row.now);
        return gap <= 1.2 && gapOf(end.p, row.p) < 8 && Math.abs(end.now + by(a, tip) - row.now - by(b, at)) > 1.2;
      });
    })))) || drafts.some(([one]) => [0, one.rows.length - 1].some(tip => {
      // 끝과 끝 밖 3m의 땅을 본다. 길은 고가 끝 너머에서 이어받는다.
      const end = one.rows[tip], prior = one.rows[tip ? tip - 1 : 1] ?? end, long = gapOf(prior.p, end.p) || 1;
      return [0, 3].some(out => {
        const ground = height([end.p[0] + (end.p[0] - prior.p[0]) / long * out, end.p[1] + (end.p[1] - prior.p[1]) / long * out]);
        return ground !== undefined && Math.abs(end.now - ground) <= 1.2 && Math.abs(end.now + by(one, tip) - ground) > 1.2;
      });
    }));
  };
  /** 고가를 `own`만큼 옮기면 얹혀 있던 상판에서 떨어지거나 밑의 길 틈이 4.5m 아래로 줄어드는지. */
  const harms = (one, own, decks, crossed) => {
    const { rows, depth } = one, moved = shift(one, own);
    // 끝이 같은 높이로 이어지던 옆 상판에서 떨어지는지.
    const apart = [0, rows.length - 1].some(at => decks.some(deck => Math.abs(deck.y - rows[at].now) <= 1.2 && Math.abs(deck.y - rows[at].now - moved[at]) > 1.2 && covers(deck, rows[at].p, 8)));
    return apart || rows.some((row, at) => {
      if (Math.abs(moved[at]) > .3 && decks.some(deck => Math.abs(deck.y - row.now) < 1 && Math.abs(deck.y - row.now - moved[at]) > .5 && covers(deck, row.p, 0))) return true;
      const next = rows[at + 1];
      if (!next || moved[at] >= -.01 && moved[at + 1] >= -.01) return false;
      const long = gapOf(row.p, next.p) || 1, way = [(next.p[0] - row.p[0]) / long, (next.p[1] - row.p[1]) / long];
      for (let step = 0, pieces = Math.ceil(long / 2); step <= pieces; step++) {
        const t = step / pieces, p = [row.p[0] + way[0] * long * t, row.p[1] + way[1] * long * t], ground = height(p), now = row.now + (next.now - row.now) * t - depth;
        if (ground !== undefined && now - ground >= 4.5 && now + moved[at] + (moved[at + 1] - moved[at]) * t - ground < 4.5 && crossed(p, way)) return true;
      }
      return false;
    });
  };
  for (const strip of strips) for (const end of ends(strip)) {
    const pin = pins.get(strip.id), explicit = pin && gapOf(pin.at, end.p) < 3 ? pin.top : undefined;
    const wish = explicit === undefined ? soft.get(strip.id)?.find(item => gapOf(item.at, end.p) < 3) : undefined;
    const told = explicit ?? wish?.top;
    const held = told === undefined && made.some(deck => Math.abs(deck.y - end.y) < .6 && covers(deck, end.p, 6));
    // 큰 다리의 상판 안에서 끊긴 고가는 그 상판에서 갈라진 길이다. 다른 고가가 그 자리를 이어받으면 아니다.
    const over = kept.filter(deck => held ? covers(deck, end.p, 4) : deck.lasting && Math.abs(deck.y - end.now) < 4 && covers(deck, end.p, 0));
    if ((told === undefined && !held || wish) && strips.some(other => other !== strip && other.rows.slice(1, -1).some(row => Math.hypot(row.p[0] - end.p[0], row.p[1] - end.p[1]) < 4 && Math.abs(row.now - end.now) < 1.5))) continue;
    // 붙인 높이의 상판이 그대로 있으면 둔다.
    if (told === undefined && (!over.length || over.some(deck => Math.abs(deck.y - end.now) < 1))) continue;
    const top = told ?? Math.min(...over.map(deck => deck.y)), delta = top - end.y;
    // 상판이 고가보다 낮게 맞춰졌으면 12m까지 고가 끝을 내린다.
    if (Math.abs(top - end.now) < 1 || delta > 20 || delta < -12) continue;
    const spread = Math.max(150, delta * 1.5 / .06), reached = [strip], queue = [strip];
    while (queue.length) {
      const one = queue.pop();
      const meets = (a, b) => ends(a).some(tip => Math.hypot(tip.p[0] - end.p[0], tip.p[1] - end.p[1]) < spread && b.rows.some(row => Math.hypot(tip.p[0] - row.p[0], tip.p[1] - row.p[1]) < 4 && Math.abs(tip.y - row.y) < 1.5));
      for (const other of strips) if (!reached.includes(other) && (meets(one, other) || meets(other, one))) { reached.push(other); queue.push(other); }
    }
    // 내린 고가가 그 자리의 땅에 묻히면 내리지 않는다.
    if (delta < 0 && reached.some(one => one.rows.some(row => {
      const away = Math.hypot(row.p[0] - end.p[0], row.p[1] - end.p[1]), ground = height(row.p);
      return away < 60 && ground !== undefined && ground > row.now + delta * smooth(1 - away / spread) + .15;
    }))) continue;
    const drafts = reached.map(one => {
      const own = one.rows.map(() => 0);
      one.rows.forEach((row, at) => {
        const away = Math.hypot(row.p[0] - end.p[0], row.p[1] - end.p[1]), share = 1 - away / spread, ground = height(row.p);
        // 이어 붙이는 끝에서 먼 곳의 땅에 닿은 자리는 그대로 둔다.
        if (share > 0 && !(away > 20 && ground !== undefined && Math.abs(row.now - ground) < .5)) own[at] = delta * smooth(share);
      });
      return [one, own];
    });
    if (wish && (parts(drafts) || drafts.some(([one, own]) => harms(one, own, kept, crossing)))) { refused.add(wish); continue; }
    for (const [one, draft] of drafts) {
      const own = more.get(one) ?? more.set(one, one.rows.map(() => 0)).get(one);
      draft.forEach((value, at) => { if (Math.abs(value) > Math.abs(own[at])) own[at] = value; });
    }
  }
  let count = 0;
  for (const [{ tile, index, rows }, own] of more) {
    if (!own.some(Boolean)) continue;
    const before = tile.own.rise?.[index];
    (tile.own.rise ??= {})[index] = rows.map((_, at) => { const lifted = before?.[at] ?? 0, pin = Math.round(own[at] * 100); return pin > 0 ? Math.max(lifted, pin) : lifted || pin; });
    count++;
  }
  return count;
}

/**
 * 올릴 수 없는 큰 다리(철교, 위로 고가가 지나는 다리) 밑의 간선도로를 완만하게 낮춘다. 길은 끝이 맞닿은 다음 차도로 이어 가며 10% 아래의 경사로 내렸다 올린다.
 * 진입로와 같은 꼴의 줄(`{ half, points }`)로 돌려준다.
 */
export function dipRoads(tiles, { height, lasting }) {
  const lines = tiles.flatMap(tile => tile.roads.filter(({ half }) => half >= arterial)), at = new Map(), key = (x, z) => x + ',' + z;
  for (const road of lines) for (const p of [road.line[0], road.line.at(-1)]) {
    const k = key(Math.floor(p[0] / 4), Math.floor(p[1] / 4));
    (at.get(k) ?? at.set(k, []).get(k)).push(road);
  }
  /** `line`을 따라 `i`번째 토막에서 앞으로 `reach`m 까지 1m 간격의 점. */
  function follow(road, from, i, way, reach) {
    const points = [];
    let last = from, next = i, line = road.line, own = road, dir = way, seen = new Set([road]);
    while (points.length < reach) {
      const to = line[next];
      if (!to) {
        const x = Math.floor(last[0] / 4), z = Math.floor(last[1] / 4), back = points.at(-9) ?? from, heading = Math.atan2(last[1] - back[1], last[0] - back[0]);
        let best, least = .6;
        for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const other of at.get(key(x + u, z + v)) ?? []) if (!seen.has(other)) for (const step of [1, -1]) {
          const path = other.line, start = step === 1 ? 0 : path.length - 1;
          if (gapOf(path[start], last) > 3) continue;
          const turn = Math.abs(Math.atan2(Math.sin(Math.atan2(path[start + step][1] - path[start][1], path[start + step][0] - path[start][0]) - heading), Math.cos(Math.atan2(path[start + step][1] - path[start][1], path[start + step][0] - path[start][0]) - heading)));
          if (turn < least) { least = turn; best = { other, step, start }; }
        }
        if (!best) break;
        own = best.other; seen.add(own); line = own.line; dir = best.step; next = best.start + dir;
        continue;
      }
      const length = gapOf(last, to), pieces = Math.max(1, Math.round(length));
      for (let j = 1; j <= pieces && points.length < reach; j++) points.push([last[0] + (to[0] - last[0]) * j / pieces, last[1] + (to[1] - last[1]) * j / pieces]);
      last = to; next += dir;
    }
    return points;
  }
  const out = [], seen = new Set();
  for (const tile of tiles) for (const deck of tile.decks) if (deck.official && lasting(deck)) for (const road of tile.roads) {
    if (road.half < arterial) continue;
    // 상판 밑에 이어서 놓인 점들이 한 구간이다. 꺾인 점이 다리 밑에 있어도 한 번만 낮춘다.
    const runs = [];
    let run;
    for (let i = 1; i < road.line.length; i++) {
      const [a, b] = [road.line[i - 1], road.line[i]], length = gapOf(a, b), pieces = Math.ceil(length);
      if (!pieces) continue;
      const along = Math.abs((b[0] - a[0]) * deck.axis[0] + (b[1] - a[1]) * deck.axis[1]) / length > .85;
      for (let j = i === 1 ? 0 : 1; j <= pieces; j++) {
        const p = [a[0] + (b[0] - a[0]) * j / pieces, a[1] + (b[1] - a[1]) * j / pieces];
        if (along || !containsPoint(deck, p)) { run = undefined; continue; }
        if (!run) runs.push(run = { spots: [], deep: 0 });
        run.spots.push({ p, i });
        const gap = deck.y - height(p);
        if (gap > 2.2 && passing - gap > .8) run.deep = Math.max(run.deep, passing - gap);
      }
    }
    for (const { spots, deep } of runs) {
      if (!deep) continue;
      const { p: middle, i } = spots[spots.length >> 1], first = spots[0].p, final = spots.at(-1).p;
      const id = key(Math.round(middle[0] / 6), Math.round(middle[1] / 6));
      if (seen.has(id)) continue;
      seen.add(id);
      const flat = Math.ceil(gapOf(first, final) / 2) + 6, reach = flat + Math.ceil(deep * 1.5 / .1);
      const ahead = follow(road, middle, i, 1, reach), behind = follow(road, middle, i - 1, -1, reach), floor = Math.max(deck.y - passing, (tile.data.elevation.waterY ?? -Infinity) - 2);
      const side = path => path.filter((_, j) => (j + 1) % 4 === 0 || j === path.length - 1).map(p => {
        const away = gapOf(p, middle), ground = height(p);
        // 길이 먼저 끊기면 그 자리에서 원래 높이가 되게 줄인다.
        const t = Math.max(0, Math.min(1, (away - flat) / Math.max(1, Math.min(reach, gapOf(path.at(-1), middle)) - flat)));
        return ground === undefined ? undefined : [...p, Math.min(ground, floor) * (1 - smooth(t)) + ground * smooth(t)];
      }).filter(Boolean);
      const points = [...side(behind).reverse(), [...middle, floor], ...side(ahead)];
      if (points.length > 6) out.push({ half: road.half + .8, points, deep, name: deck.name });
    }
  }
  return out;
}

/**
 * 상판을 뚫고 솟은 땅을 상판 밑으로 낮추는 구간. 등고선만으로 이은 땅은 물길 위와 입체교차 옆에서 부풀어 오른다.
 * 상판의 길이 방향으로 중심선을 놓고 양 끝 `inset`m는 이어진 길을 위해 그대로 둔다. 다리 밖의 차도를 `spared`m 넘게 낮추는 자리는 하지 않는다.
 * 그런 상판에서 솟은 높이가 `cover`m 이하면 양 끝 `inset`m를 뺀 외곽만 수직으로 파는 `well`(`{ floor, ring }`)을 붙인다. 외곽 밖의 땅은 그대로다.
 */
export function clearDecks(tiles, { height, roadsNear, inset = 6, depths = [1.3, .7, .3], widest = 45, spared = .4, cover = 3 }) {
  const out = [], seen = new Set();
  for (const tile of tiles) for (const deck of tile.decks) {
    if (!deck.official || !deck.axis || seen.has(deck.id)) continue;
    const [ax, az] = deck.axis, flat = deck.ring.map(([x, z]) => [x * ax + z * az, -x * az + z * ax]), along = flat.map(p => p[0]), across = flat.map(p => p[1]);
    const from = Math.min(...along), to = Math.max(...along), low = Math.min(...across), high = Math.max(...across), long = to - from;
    if (long < 2 * inset + 6) continue;
    const spot = (s, t) => [s * ax - t * az, s * az + t * ax], bumps = [], lefts = [], rights = [];
    let above = 0;
    for (let s = from + inset; s <= to - inset; s += 1) {
      let top = -Infinity, left, right;
      for (let t = low; t <= high; t += 1) {
        const p = spot(s, t);
        if (!containsPoint(deck, p)) continue;
        left ??= t; right = t;
        const y = height(p);
        if (y > top) top = y;
      }
      if (top > deck.y + .1) { bumps.push(s); lefts.push(left); rights.push(right); above = Math.max(above, top - deck.y); }
    }
    if (!bumps.length) continue;
    // 진입로 쪽으로 벌어진 자리는 폭에 넣지 않는다.
    const typical = list => list.toSorted((a, b) => a - b)[list.length >> 1], left = typical(lefts) - .5, right = typical(rights) + .5, wide = right - left;
    if (wide < 6 || wide > widest) continue;
    seen.add(deck.id);
    const start = Math.max(from + inset, bumps[0] - 6), end = Math.min(to - inset, bumps.at(-1) + 6), middle = (left + right) / 2, half = wide / 2;
    let best;
    // 곁의 차도가 함께 꺼지면 덜 낮춘다. 가장 얕게 낮춰도 꺼지면 손대지 않는다.
    for (const under of depths) {
      const points = [], floor = deck.y - under;
      for (let s = start; ; s = Math.min(end, s + 4)) {
        // 양 끝에서 상판 바로 밑까지 6m에 걸쳐 내려간다.
        points.push([...spot(s, middle), deck.y - .1 - (under - .1) * smooth(Math.min(1, Math.min(s - start, end - s) / 6))]);
        if (s >= end) break;
      }
      const hurt = Math.max(0, ...roadsNear(tile, points, half + 30).filter(p => !containsPoint(deck, p)).map(p => {
        const ground = height(p), away = Math.max(0, Math.min(...points.map(q => gapOf(p, q))) - half), reach = Math.min(30, 1.5 + Math.abs(ground - floor) * 3.5);
        return ground > floor ? (ground - floor) * (1 - smooth(Math.min(1, away / reach))) : 0;
      }));
      best = { id: deck.id, name: deck.name, tile: tile.id, half, points, hurt, under, bump: bumps.length, kept: hurt > spared };
      if (!best.kept) break;
    }
    if (best.kept && above <= cover && !unwalled.has(deck.id)) {
      // 상판 외곽을 길이 방향 두 선에서 자른다.
      const clip = (ring, inner) => ring.flatMap((p, i) => {
        const q = ring[(i + 1) % ring.length], a = inner(p), b = inner(q), t = a / (a - b);
        return [...a >= 0 ? [p] : [], ...(a >= 0) !== (b >= 0) ? [[p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]] : []];
      }), s = ([x, z]) => x * ax + z * az;
      const open = deck.ring.slice(0, -1), ring = clip(clip(open, p => s(p) - from - inset), p => to - inset - s(p));
      if (ring.length > 2) best.well = { floor: deck.y - .3, ring: [...ring, ring[0]] };
    }
    out.push(best);
  }
  return out;
}

// 조각 하나(와 60m 안의 이웃 조각)를 읽어 건물마다 설정을 정한다.
// 건물의 설정은 그 건물이 속한 조각(윤곽 상자의 가운데가 든 조각)에서 한 번 정하고, 이웃 조각에 걸친 건물에는 같은 설정을 복사한다.
import { join } from 'node:path';
import { complexNames, structureText } from './classify.mjs';
import { decideBuilding, fallbackFacade, groundOrder, primaryFacade, readFacts } from './decide.mjs';
import { FAMILY_OF_FINISH, neighbourVote } from './facade.mjs';
import { hashId } from '../../../src/mapped/spatial.js';
import { FACADE_PRESETS } from './shared.mjs';
import { pointInRing } from './geometry.mjs';
import { loadGround } from './ground.mjs';
import { isPavilion, loadHeritage, woodenZones } from './heritage.mjs';
import { loadMapRings } from './mapring.mjs';
import { loadRoofColors, roofColorOf } from './roofcolor.mjs';
import { fileHash, readJson, writeJson } from './io.mjs';
import { OUT, factsFile, hasFacts, parseTile, tileBounds, tileId } from './paths.mjs';

const BAND_M = 60;
const NEAR_COUNT = 8;
const CELL = 60;
const GROUND_NEAR_M = 18;

class Union {
  constructor() { this.parent = new Map(); }
  find(x) { let r = x; while (this.parent.get(r) !== r) r = this.parent.get(r); this.parent.set(x, r); return r; }
  add(x) { if (!this.parent.has(x)) this.parent.set(x, x); }
  join(a, b) { this.add(a); this.add(b); const ra = this.find(a), rb = this.find(b); if (ra !== rb) { const [lo, hi] = ra < rb ? [ra, rb] : [rb, ra]; this.parent.set(hi, lo); } }
}

export function neighbourTiles(tile) {
  const [col, row] = parseTile(tile);
  const out = [];
  for (let dc = -1; dc <= 1; dc += 1) for (let dr = -1; dr <= 1; dr += 1) {
    if (dc === 0 && dr === 0) continue;
    const id = tileId(col + dc, row + dr);
    if (hasFacts(id)) out.push(id);
  }
  return out;
}

function inBand(center, tile) {
  if (!center) return false;
  const [col, row] = parseTile(tile);
  const b = tileBounds(col, row);
  return center[0] >= b.west - BAND_M && center[0] <= b.east + BAND_M && center[1] >= b.south - BAND_M && center[1] <= b.north + BAND_M;
}

const byKey = ([a], [b]) => (a < b ? -1 : 1);

/** 조각 좌표 윤곽을 EPSG:5186 좌표로. */
export function absoluteParts(tile, parts) {
  const [col, row] = parseTile(tile);
  const b = tileBounds(col, row);
  const cx = (b.west + b.east) / 2, cy = (b.north + b.south) / 2;
  return parts.map((ring) => ring.map(([x, z]) => [cx + x, cy - z]));
}

// 윤곽이 조각의 네모에 닿는가: 꼭짓점이 안에 있거나, 선분이 네모를 지나거나, 네모가 윤곽 안에 있다.
export function touchesRect(parts, rect) {
  const inside = ([x, y]) => x >= rect.west && x <= rect.east && y >= rect.south && y <= rect.north;
  for (const ring of parts) {
    for (const p of ring) if (inside(p)) return true;
    for (let i = 1; i < ring.length; i += 1) if (segmentHitsRect(ring[i - 1], ring[i], rect)) return true;
  }
  const corner = [rect.west, rect.south];
  return parts.some((ring) => pointInRing(corner, ring));
}
function segmentHitsRect(a, b, r) {
  let t0 = 0, t1 = 1;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  for (const [p, q] of [[-dx, a[0] - r.west], [dx, r.east - a[0]], [-dy, a[1] - r.south], [dy, r.north - a[1]]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return true;
}

/** 한 번의 제작에서 가까운 이웃만 재사용한다. 서울 전체의 건물별 판정과 근거를 쌓아 두지 않는다. */
export function shapeCache() {
  const recent = new Map();
  return {
    get(tile) {
      const found = recent.get(tile);
      if (found) { recent.delete(tile); recent.set(tile, found); }
      return found;
    },
    set(tile, result) {
      recent.delete(tile);
      if (recent.size >= 16) recent.delete(recent.keys().next().value);
      recent.set(tile, result);
    },
  };
}

/**
 * 건물마다 고른 1층 마감(건물 번호 → 이름). 가운데가 18m 안에 있는 이웃과 마감이 같으면 번호가 뒤인 쪽이 이웃이 가장 적게 쓴 후보로 넘긴다.
 * 세 번 되풀이하므로 54m 안의 건물만 결과에 닿는다. 이웃 조각을 60m까지 읽어 경계의 양쪽에서 같은 값이 나온다.
 * 이웃에서 옮긴 외벽(14번)과 단지마다 고르는 공동주택의 외벽은 읽어 들인 범위에 따라 다를 수 있어 벽 마감을 모르는 것으로 둔다.
 */
export function groundChoices(pool) {
  const cells = new Map(), cellOf = ([x, y]) => [Math.floor(x / GROUND_NEAR_M), Math.floor(y / GROUND_NEAR_M)], rows = [];
  for (const item of pool) {
    const center = item.entry.id?.center;
    if (!center || item.c.floors < 2) continue;
    const finish = item.facade && item.c.cls !== 'apartment' ? item.facade.osmFinish ?? FACADE_PRESETS[item.facade.index].finish : undefined;
    const order = groundOrder(item.c, finish, (what) => hashId(`${item.key}:${what}`), structureText(item.entry)), row = { key: item.key, center, order, name: order[0], near: [] }, k = cellOf(center).join();
    rows.push(row);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(row);
  }
  for (const row of rows) {
    const [a, b] = cellOf(row.center);
    for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) for (const other of cells.get(`${a + dx},${b + dy}`) ?? []) {
      if (other !== row && Math.hypot(other.center[0] - row.center[0], other.center[1] - row.center[1]) <= GROUND_NEAR_M) row.near.push(other);
    }
  }
  for (let round = 0; round < 3; round += 1) {
    const next = rows.map(({ key, name, order, near }) => {
      if (!near.some((other) => other.name === name && other.key < key)) return name;
      const used = (each) => near.reduce((n, other) => n + (other.name === each), 0);
      return order.reduce((best, each) => (used(each) < used(best) ? each : best));
    });
    rows.forEach((row, i) => { row.name = next[i]; });
  }
  return new Map(rows.map(({ key, name }) => [key, name]));
}

/** 조각에 속한 건물의 설정(이웃 복사본은 넣지 않는다). */
export function decideTile(tile, env) {
  const cached = env.cache?.get(tile);
  if (cached) return cached;
  const inputs = {};
  const facts = readJson(factsFile(tile));
  inputs[`facts/${tile}`] = fileHash(factsFile(tile));
  const own = Object.entries(facts.buildings).sort(byKey);
  const pool = own.map(([key, entry]) => ({ key, entry, own: true }));
  const heritage = loadHeritage(tile, inputs), around = heritage.zones.length ? Object.values(facts.buildings) : null;
  for (const other of neighbourTiles(tile)) {
    const nf = readJson(factsFile(other));
    inputs[`facts/${other}`] = fileHash(factsFile(other));
    around?.push(...Object.values(nf.buildings));
    for (const [key, entry] of Object.entries(nf.buildings).sort(byKey)) {
      if (inBand(entry.id?.center, tile)) pool.push({ key, entry, own: false });
    }
  }
  for (const item of pool) item.c = readFacts(item.key, item.entry);

  // 단지: 공동주택이 같은 필지이거나 대장 건물명이 같으면 한 단지(같은 외벽).
  const union = new Union();
  for (const item of pool) {
    if (item.c.cls !== 'apartment') continue;
    const nodes = [item.entry.id?.pnu ? `p:${item.entry.id.pnu}` : null, ...complexNames(item.entry).map((n) => `n:${n}`)].filter(Boolean);
    nodes.forEach((n) => union.add(n));
    nodes.slice(1).forEach((n) => union.join(nodes[0], n));
    item.nodes = nodes;
  }
  const seedOf = (item) => (item.c.cls === 'apartment' && item.nodes?.length ? `complex:${union.find(item.nodes[0])}` : item.key);

  // 1~13번, 15번
  for (const item of pool) {
    item.seed = seedOf(item);
    item.facade = primaryFacade(item.entry, item.c, item.seed);
  }

  const grounds = groundChoices(pool);

  // 14번: 정해진 건물만 칸 색인에 넣는다.
  const cells = new Map();
  for (const item of pool) {
    const center = item.entry.id?.center;
    if (!item.facade || !center) continue;
    const k = `${Math.floor(center[0] / CELL)},${Math.floor(center[1] / CELL)}`;
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(item);
  }
  const nearest = (item) => {
    const [x, y] = item.entry.id.center;
    const found = [];
    for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) {
      for (const other of cells.get(`${Math.floor(x / CELL) + dx},${Math.floor(y / CELL) + dy}`) ?? []) {
        if (other === item) continue;
        const d = Math.hypot(other.entry.id.center[0] - x, other.entry.id.center[1] - y);
        if (d <= BAND_M) found.push({ d, key: other.key, family: FAMILY_OF_FINISH[FACADE_PRESETS[other.facade.index].finish], floors: other.c.floors });
      }
    }
    found.sort((a, b) => a.d - b.d || (a.key < b.key ? -1 : 1));
    return found.slice(0, NEAR_COUNT);
  };
  for (const item of pool) {
    if (!item.own || item.facade) continue;
    const near = item.entry.id?.center ? nearest(item) : [];
    item.facade = fallbackFacade(item.c, neighbourVote(item.c.floors, near), item.seed);
    if (item.facade.rule === '14a') item.facade.position = near.length;
  }

  const pavilions = around ? woodenZones(heritage.zones, around) : [];
  const ground = loadGround(tile, inputs);
  const mapRings = loadMapRings(tile, neighbourTiles(tile), inputs);
  const roofs = loadRoofColors(tile, inputs);
  const [col, row] = parseTile(tile);
  const home = tileBounds(col, row);
  const entries = new Map(), stats = [], edge = [];
  for (const item of pool) {
    if (!item.own) continue;
    const out = decideBuilding(item.entry, { key: item.key, groundChoice: grounds.get(item.key), landmarkKeys: env.landmarkKeys, ground, mapRings: mapRings?.get(item.key) ?? null, roofColor: roofColorOf(roofs, item.entry, item.key), facade: item.facade, pavilion: isPavilion(item.key, item.entry, pavilions, heritage.tags) });
    entries.set(item.key, { settings: out.settings, why: out.why });
    stats.push({ key: item.key, preset: out.settings.facade.preset, ok: out.check.ok, errors: out.check.errors, cls: out.cls, floors: out.floors, rule: item.facade.rule, awning: out.why.awning, sign: out.why.sign, flags: out.why.flags, find: out.why.find });
    const parts = absoluteParts(tile, item.c.parts);
    const pts = parts.flat();
    if (pts.some(([x, y]) => x < home.west || x > home.east || y < home.south || y > home.north)) edge.push({ key: item.key, parts });
  }
  if (env.landmarkHash) inputs['landmarks/list'] = env.landmarkHash;
  if (env.factsHash) inputs['LQ_FACTS_HASH'] = env.factsHash;
  const result = { tile, inputs, entries, stats, edge };
  env.cache?.set(tile, result);
  return result;
}

/** 조각의 설정 파일 내용: 이 조각에 속한 건물과 이웃에서 걸쳐 들어온 건물(같은 설정). */
export function shapeTile(tile, env) {
  const own = decideTile(tile, env);
  const [col, row] = parseTile(tile);
  const rect = tileBounds(col, row);
  const buildings = {}, why = {}, inputs = { ...own.inputs };
  const copies = [];
  for (const [key, e] of own.entries) { buildings[key] = e.settings; why[key] = e.why; }
  for (const other of neighbourTiles(tile)) {
    const n = decideTile(other, env);
    let used = false;
    for (const b of n.edge) {
      if (buildings[b.key] || !touchesRect(b.parts, rect)) continue;
      const e = n.entries.get(b.key);
      buildings[b.key] = e.settings; why[b.key] = e.why;
      copies.push({ key: b.key, from: other });
      used = true;
    }
    if (used) Object.assign(inputs, n.inputs);
  }
  return { tile, inputs, buildings, why, stats: own.stats, ownKeys: [...own.entries.keys()], copies };
}

export function writeTile(result, out = OUT) {
  const settingsHash = writeJson(join(out, `${result.tile}.json.gz`), { v: 1, tile: result.tile, inputs: result.inputs, buildings: result.buildings });
  const whyHash = writeJson(join(out, `${result.tile}.why.json.gz`), result.why);
  return { settingsHash, whyHash };
}

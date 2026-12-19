// 지붕의 실제 색: sources의 지붕 영상 읽기(F/sources/roofs/<구역>.ndjson.gz)에서 건물마다 사진에서 잰 평균색을 쓴다.
// 그 건물을 못 찾으면 같은 구역의 평지붕 색 종류(녹색 방수, 회색, 흰색 …) 비율대로 건물마다 나눠 준다.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { hashId } from '../../../src/mapped/spatial.js';
import { fileHash } from './io.mjs';
import { F, PLACES, zoneTiles } from './paths.mjs';

let zoneIndex = null;
/** 조각이 든 구역 이름(장소 목록의 구역 범위). LQ_ZONE이 조각을 포함하면 그 구역을 먼저 쓴다. */
export function zoneOfTile(tile) {
  if (!zoneIndex) {
    zoneIndex = new Map();
    for (const name of readdirSync(PLACES).filter((n) => n.endsWith('-manifest.json')).map((n) => n.replace('-manifest.json', ''))) {
      try { for (const t of zoneTiles(name)) if (!zoneIndex.has(t)) zoneIndex.set(t, name); } catch { /* 목록이 깨진 구역은 건너뛴다 */ }
    }
  }
  const env = process.env.LQ_ZONE;
  if (env) { try { if (zoneTiles(env).includes(tile)) return env; } catch { /* 환경 변수의 구역이 없으면 목록에서 찾는다 */ } }
  return zoneIndex.get(tile) ?? null;
}

const cache = new Map();

export function loadRoofColors(tile, inputs) {
  // 조각마다 항공 사진에서 잰 색(sources/rooftone.py)이 먼저다. 못 잰 건물은 같은 조각에서 잰 색 가운데 하나를 나눠 받는다.
  const measured = join(F, 'sources', 'roofs', 'tiles', `${tile}.json.gz`);
  if (existsSync(measured)) {
    const { roofs } = JSON.parse(gunzipSync(readFileSync(measured)).toString('utf8'));
    // 아주 어두운 값은 그늘에 든 지붕이다.
    const bright = Object.entries(roofs).filter(([, hex]) => Math.max(...[1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))) >= 64);
    if (bright.length) {
      const all = bright.map(([, hex]) => hex).sort();
      inputs[`roofs/${tile}`] = fileHash(measured);
      return { zone: tile, hash: inputs[`roofs/${tile}`], byKey: new Map(bright), grid: new Map(), kinds: all.map((rgb) => ({ name: '둘레', n: 1, rgb })), total: all.length, rows: all.length };
    }
  }
  const zone = zoneOfTile(tile);
  if (!zone) return null;
  if (cache.has(zone)) { const hit = cache.get(zone); if (hit) inputs[`roofs/${zone}`] = hit.hash; return hit; }
  const path = join(F, 'sources', 'roofs', `${zone}.ndjson.gz`);
  if (!existsSync(path)) { cache.set(zone, null); return null; }
  const rows = gunzipSync(readFileSync(path)).toString('utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  // 건물마다 자세한 값(키, 보정한 대표색, 믿을 만한가): 있으면 키로 바로 찾는다.
  const byKey = new Map();
  const detail = join(F, 'sources', 'roofs', `${zone}-colors.ndjson.gz`);
  let detailHash = null;
  if (existsSync(detail)) {
    detailHash = fileHash(detail);
    for (const line of gunzipSync(readFileSync(detail)).toString('utf8').split('\n')) {
      if (!line) continue;
      const d = JSON.parse(line);
      if (d.key && d.usable && /^#[0-9a-f]{6}$/.test(d.dominant?.hex ?? '')) byKey.set(d.key, d.dominant.hex);
    }
  }
  const trusted = (row) => row.rgbConfidence === undefined || row.rgbConfidence >= 0.35;
  const grid = new Map();
  const cell = (x, y) => `${Math.floor(x / 10)},${Math.floor(y / 10)}`;
  const bySub = new Map();
  for (const r of rows) {
    if (!r.center || !/^#[0-9a-f]{6}$/.test(r.rgb ?? '') || !trusted(r)) continue;
    const k = cell(r.center[0], r.center[1]);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push(r);
    if (r.kind === '평지붕') {
      const s = r.subtype ?? '기타';
      if (!bySub.has(s)) bySub.set(s, []);
      bySub.get(s).push(r.rgb);
    }
  }
  // 종류마다 가운데 색: 빨강·초록·파랑 각각의 중앙값
  const median = (list, i) => { const v = list.map((c) => Number.parseInt(c.slice(1 + 2 * i, 3 + 2 * i), 16)).sort((a, b) => a - b); return v[v.length >> 1]; };
  const kinds = [...bySub.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([name, list]) => ({ name, n: list.length, rgb: `#${[0, 1, 2].map((i) => median(list, i).toString(16).padStart(2, '0')).join('')}` }));
  const total = kinds.reduce((s, k) => s + k.n, 0);
  const out = { zone, hash: fileHash(path) + (detailHash ? `+${detailHash}` : ''), byKey, grid, kinds, total, rows: rows.length };
  cache.set(zone, out);
  inputs[`roofs/${zone}`] = out.hash;
  return out;
}

/** 건물 한 채의 지붕 색. 사진에서 잰 색이 있으면 { rgb, measured: true }, 없으면 구역의 평지붕 색 비율대로 { rgb, measured: false, subtype }. */
export function roofColorOf(roofs, entry, key) {
  if (!roofs) return null;
  const direct = roofs.byKey?.get(key);
  if (direct) return { rgb: direct, measured: true, subtype: null, kind: null };
  const c = entry.id?.center;
  if (Array.isArray(c)) {
    let best = null;
    for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) {
      for (const r of roofs.grid.get(`${Math.floor(c[0] / 10) + dx},${Math.floor(c[1] / 10) + dy}`) ?? []) {
        const d = Math.hypot(r.center[0] - c[0], r.center[1] - c[1]);
        const samePnu = !entry.id?.pnu || !r.pnu || r.pnu === entry.id.pnu;
        if (d <= 3 && samePnu && (!best || d < best.d)) best = { d, r };
      }
    }
    if (best) return { rgb: best.r.rgb, measured: true, subtype: best.r.subtype ?? null, kind: best.r.kind };
  }
  if (!roofs.total) return null;
  let pick = hashId(`${key}:roofcolor`) % roofs.total;
  for (const k of roofs.kinds) { if (pick < k.n) return { rgb: k.rgb, measured: false, subtype: k.name }; pick -= k.n; }
  return null;
}

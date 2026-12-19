#!/usr/bin/env node
// 뒤로 보낸 건물을 확인 번호와 원인(조립 코드, 윤곽 모양, 설정, 대조표, 조각, 명소)으로 나누고 담당별 건물키 파일을 쓴다.
//   node triage.mjs --dir <검증 결과 폴더> [--out <폴더>]
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { F } from './paths.mjs';
import { closed, nearestEdge, overlapRatio, ringSegments } from './geom.mjs';
import { readJson } from './io.mjs';
import { loadLandmarks, loadScene, loadTileInputs } from './source.mjs';

const args = process.argv.slice(2), take = n => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const alsoDir = take('--also');   // 같은 건물키가 있으면 이 폴더의 결과가 앞선다(일부 건물만 다시 돌린 결과)
const dir = take('--dir') ?? join(F, 'verify'), out = take('--out') ?? join(F, 'verify', 'triage');
mkdirSync(out, { recursive: true });
const OWNER = { 조립코드: 'materials', 윤곽모양: 'materials', 설정: 'shape', 대조표: 'facts', 조각: 'run', 명소: 'agents' };
const landmarks = loadLandmarks();
const table = new Map(), perOwner = {}, seen = new Set();
const put = (check, cause, key) => {
  const t = table.get(check + '|' + cause) ?? table.set(check + '|' + cause, new Set()).get(check + '|' + cause);
  t.add(key);
  ((perOwner[OWNER[cause]] ??= {})[check] ??= {})[cause] ??= [];
  perOwner[OWNER[cause]][check][cause].push(key);
};
let total = 0, back = 0, backKeys = new Set();
const gates = [];
for (const name of readdirSync(dir).filter(n => /^-?\d+_-?\d+\.json\.gz$/.test(n))) {
  const tile = name.slice(0, -8), data = readJson(join(dir, name)).buildings;
  if (alsoDir) { try { Object.assign(data, readJson(join(alsoDir, name)).buildings); } catch { /* 이 조각을 다시 돌리지 않았다 */ } }
  const bad = Object.entries(data).filter(([, b]) => b.state === '뒤로 보냄');
  total += Object.keys(data).length; back += bad.length;
  if (!bad.length) continue;
  const scene = loadScene(tile), inputs = loadTileInputs(tile), by = new Map();
  if (!scene.error) for (const b of scene.scene.structures.buildings) (by.get(b.sourceId) ?? by.set(b.sourceId, []).get(b.sourceId)).push(b);
  for (const [key, b] of bad) {
    backKeys.add(key);
    const entry = inputs.facts.buildings[key], settings = inputs.shape?.buildings?.[key] ?? {}, items = by.get(key) ?? [], ring = items[0]?.ring;
    if (b.returned === 'facts') { put('F213', '대조표', key); gates.push({ key, tile, gate: (b.gate ?? []).map(g => ({ field: g.field, from: g.from, v: g.seen?.[1], reason: g.reason ?? g.seen?.[3] ?? null })) }); continue; }
    for (const [id, c] of Object.entries(b.checks)) {
      if (c?.ok !== false) continue;
      let cause;
      if (id === 'V0') cause = '조각';
      else if (id === 'V8') cause = '명소';
      else if (id === 'V7') cause = '설정';
      else if (id === 'V4') {
        const roofWant = c.want, set = settings.roof?.shape;
        cause = items.length > 1 || (ring && !convex(ring)) ? '윤곽모양' : set && set !== roofWant ? '설정' : '조립코드';
      } else if (id === 'V5') {
        const e = entry?.entrance?.use, far = e?.point && ring ? nearestEdge(e.point, ring).d : 0;
        const wallLen = e?.point && ring ? wallLength(ring, e.point) : 99;
        cause = far > 3 ? '대조표' : wallLen < 1.6 ? '윤곽모양' : '조립코드';
      } else if (id === 'V3') {
        const ref = entry?.x?.ring?.[0], iou = ref && ring ? overlapRatio(ringSegments([ring]), ringSegments([ref])) : 1;
        cause = iou < .98 ? '조각' : items.length > 1 ? '윤곽모양' : '조립코드';
      } else if (id === 'V2') {
        const f = entry?.floors?.use, h = entry?.height?.use;
        cause = f && h && h / f < 2.4 ? '대조표' : '조립코드';
      } else cause = '조립코드';
      put(id, cause, key);
    }
  }
}
function convex(r) { let s = 0; for (let i = 0; i + 2 < r.length; i++) { const c = (r[i + 1][0] - r[i][0]) * (r[i + 2][1] - r[i + 1][1]) - (r[i + 1][1] - r[i][1]) * (r[i + 2][0] - r[i + 1][0]); if (Math.abs(c) > 1e-6) { if (!s) s = Math.sign(c); else if (Math.sign(c) !== s) return false; } } return true; }
function wallLength(ring, p) { const r = closed(ring), e = nearestEdge(p, r); return Math.hypot(r[e.i + 1][0] - r[e.i][0], r[e.i + 1][1] - r[e.i][1]); }

const rows = [...table.entries()].map(([k, set]) => { const [check, cause] = k.split('|'); return { check, cause, owner: OWNER[cause], buildings: set.size }; }).sort((a, b) => b.buildings - a.buildings);
for (const [owner, v] of Object.entries(perOwner)) writeFileSync(join(out, `handoff-${owner}.json`), JSON.stringify(v, null, 1));
writeFileSync(join(out, 'facts-gate-details.json'), JSON.stringify(gates, null, 1));
writeFileSync(join(out, 'triage.json'), JSON.stringify({ v: 1, dir, total, back: back, rows }, null, 1));
console.log(JSON.stringify({ total, back, rows, files: Object.keys(perOwner).map(o => join(out, `handoff-${o}.json`)) }, null, 1));

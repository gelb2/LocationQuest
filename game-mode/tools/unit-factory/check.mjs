// 정본: [적 기종과 3면도](../../../design/BATTLE-CANON.md#적-기종과-3면도)
// 7. 검사와 8. 보고서 그림: 치수·부품·삼각형·움직이는 부분을 세고, 실물 사진과 같은 자리에서 모형을 찍는다.
// node check.mjs <작업 JSON> <결과 JSON>
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { raise } from '../../src/enemies/factory/skeletons.js';
import { airCheck, airLimits, airMinimum } from './air-check.mjs';
import { openBench } from './camera.mjs';
const [, , from, to] = process.argv, { spec, views, box, out } = JSON.parse(readFileSync(from, 'utf8')), rad = Math.PI / 180;

const size = { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }, yards = [0, 1, 2].map(tier => raise(spec.kind, spec, tier)), yard = yards[0], where = name => { const at = [0, 0, 0]; for (let f = name; f; f = yard.frames[f].parent) yard.frames[f].at.forEach((v, i) => { at[i] += v; }); return at; };
const hullOnly = { lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] };
for (const part of yard.parts) { if (part.thin || part.loose) continue; const p = part.geo.attributes.position, o = where(part.frame); for (let i = 0; i < p.count; i++) [p.getX(i), p.getY(i), p.getZ(i)].forEach((v, a) => { const q = v + o[a]; size.lo[a] = Math.min(size.lo[a], q); size.hi[a] = Math.max(size.hi[a], q); if (part.frame === 'body' && part.plate) { hullOnly.lo[a] = Math.min(hullOnly.lo[a], q); hullOnly.hi[a] = Math.max(hullOnly.hi[a], q); } }); }
const triangles = yards.map((y, tier) => Math.round(y.parts.reduce((n, p) => n + p.geo.attributes.position.count / 3, 0) + (y.bands ?? []).reduce((n, b) => n + b.index.count / 3, 0) + (tier || !y.track ? 0 : Math.round(y.track.loop.length / y.track.pitch) * 2 * y.track.shoe.attributes.position.count / 3)));
let broken = 0; for (const y of yards) for (const p of y.parts) for (const v of p.geo.attributes.position.array) if (!Number.isFinite(v)) { broken++; break; }
const result = { real: yard.real, parts: yards.map(y => y.parts.length), triangles, broken, made: { length: +(size.hi[2] - size.lo[2]).toFixed(3), hull: +(hullOnly.hi[2] - hullOnly.lo[2]).toFixed(3), width: +(size.hi[0] - size.lo[0]).toFixed(3), height: +(size.hi[1] - size.lo[1]).toFixed(3) }, moving: Object.keys(yard.frames).filter(f => f !== 'root'), wheels: new Set(yard.parts.filter(p => p.wheel).map(p => p.wheel.z.toFixed(2) + Math.sign(p.geo.attributes.position.getX(0)))).size };

if (spec.form && airLimits[spec.kind]) {
  result.air = { ...airCheck(spec, yards), limits: airLimits[spec.kind], minimum: airMinimum[spec.kind] };
  Object.assign(result.made, Object.fromEntries(Object.entries(result.air.made).map(([k, v]) => [k, +v.toFixed(3)])));
  if (spec.kind === 'jet') result.made.width = result.made.span;
}

const bench = await openBench(), { page, save } = bench;
try {
  const span = Math.max(box.hi[0] - box.lo[0], box.hi[2] - box.lo[2]), look = box.lo.map((v, i) => (v + box.hi[i]) / 2), big = 3;
  result.views = [];
  for (const [i, v] of views.entries()) {
    const D = v.pose.far * span, [url] = await page.evaluate(job => window.shoot(job), { spec, ground: false, hideRotor: false, turn: v.pose, shots: [{ az: v.pose.az, el: v.pose.el, roll: v.pose.roll ?? 0, far: D, look, w: v.w * big, h: v.h * big, focal: D * v.k * big, centre: [v.tx * big, v.ty * big] }] });
    save(url, join(out, `view-${i}.png`)); result.views.push({ ...v, shot: `view-${i}.png` });
  }
  const long = Math.max(span, 7), shots = [[40, 13], [90, 4], [142, 16], [20, 72]].map(([az, el]) => ({ az: az * rad, el: el * rad, far: long * 2.35, w: 1100, h: 720 }));
  (await page.evaluate(job => window.shoot(job), { spec, shots })).forEach((url, i) => save(url, join(out, `studio-${i}.png`)));
  const reach = spec.kind === 'jet' ? 48 : spec.kind === 'heli' ? 44 : 33, [beside] = await page.evaluate(job => window.shoot(job), { spec, player: true, shots: [{ az: 28 * rad, el: 12 * rad, far: reach, look: [spec.kind === 'tank' || spec.kind === 'carrier' ? -4.4 : -3, 1.8, 0], w: 1500, h: 760 }] }); save(beside, join(out, 'beside.png'));
  const sheets = await page.evaluate(s => window.sheets(s, 700), spec); for (const [name, url] of Object.entries(sheets)) save(url, join(out, `sheet-${name}.png`));
  result.tally = await page.evaluate(s => window.tally(s), spec); result.errors = bench.errors;
} finally { await bench.close(); }
writeFileSync(to, JSON.stringify(result, null, 1)); process.exit(0);

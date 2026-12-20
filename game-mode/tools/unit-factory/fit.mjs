// 5. 맞추기: 사진마다 카메라를 찾고, 모형의 외곽선이 사진과 겹치는 비율이 오르도록 뼈대의 값을 고친다.
// node fit.mjs pose|fit <작업 JSON> <결과 JSON>
import { readFileSync, writeFileSync } from 'node:fs';
import { knobsOf, raise, skeletons } from '../../src/enemies/factory/skeletons.js';
import { outlineOnly } from '../../src/enemies/factory/kit.js';
import { bounds, boxes, fill, flatten, inside, overlap, posed, project, shade } from './raster.mjs';

const { PI, abs, cos, hypot, max, min } = Math, rad = PI / 180;
const [, , mode, from, to] = process.argv, job = JSON.parse(readFileSync(from, 'utf8')), { kind, spec } = job, skeleton = { ...skeletons[kind], knobs: knobsOf(kind, spec) }, flying = kind === 'heli' || kind === 'jet';

outlineOnly(true);
// ── 사진의 외곽선 판 ──
const shrink = (bits, w, h, k) => { const W = Math.round(w * k), H = Math.round(h * k), out = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let q = Math.floor(y / k); q < min(h, (y + 1) / k); q++) for (let p = Math.floor(x / k); p < min(w, (x + 1) / k); p++) { s += bits[q * w + p]; n++; } out[y * W + x] = s * 2 > n ? 1 : 0; } return { bits: out, w: W, h: H, k }; };
/** 외곽선에서 떨어진 거리(화소). 두 번 훑는 근사다. */
function distance({ bits, w, h }) {
  const d = new Float32Array(w * h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { const v = bits[i]; d[i] = v !== (x < w - 1 ? bits[i + 1] : 0) || v !== (y < h - 1 ? bits[i + w] : 0) || v !== (x ? bits[i - 1] : 0) || v !== (y ? bits[i - w] : 0) ? 0 : 1e3; }
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { let v = d[i]; if (v === 0) continue; if (x) v = min(v, d[i - 1] + 1); if (y) { v = min(v, d[i - w] + 1); if (x) v = min(v, d[i - w - 1] + 1.41); if (x < w - 1) v = min(v, d[i - w + 1] + 1.41); } d[i] = v; }
  for (let y = h - 1, i = w * h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--, i--) { let v = d[i]; if (v === 0) continue; if (x < w - 1) v = min(v, d[i + 1] + 1); if (y < h - 1) { v = min(v, d[i + w] + 1); if (x < w - 1) v = min(v, d[i + w + 1] + 1.41); if (x) v = min(v, d[i + w - 1] + 1.41); } d[i] = v; }
  return d;
}
const boards = job.boards.map(b => {
  const bits = new Uint8Array(readFileSync(b.path)), full = { bits, w: b.w, h: b.h, k: 1 }, long = max(b.w, b.h), sets = [96, 176].map(size => shrink(bits, b.w, b.h, size / long)), gray = new Uint8Array(readFileSync(b.path.replace(/\.bin$/, '.gray')));
  { const { w, h, k } = sets[1], light = sets[1].gray = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let q = Math.floor(y / k); q < min(b.h, (y + 1) / k); q++) for (let p = Math.floor(x / k); p < min(b.w, (x + 1) / k); p++) { s += gray[q * b.w + p]; n++; } light[y * w + x] = s / n / 255; } }
  for (const s of [...sets, full]) { s.far = distance(s); s.rim = []; for (let i = 0; i < s.bits.length; i++) if (s.bits[i] && !s.far[i]) s.rim.push(i); let a = 1e9, c = 1e9, d = 0, e = 0; for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.bits[y * s.w + x]) { a = min(a, x); c = min(c, y); d = max(d, x + 1); e = max(e, y + 1); } s.box = [a, c, d, e]; }
  // 해치로 몸을 내민 사람과 곁에 선 사람은 병기가 아니므로 겹침을 셈할 때 그 자리를 뺀다.
  for (const s of [...sets, full]) { s.skip = new Uint8Array(s.w * s.h); let out = 0; for (const [x, y, w, h] of b.people ?? []) { const k = b.place.k * s.k, x0 = max(0, Math.floor((x - b.place.x) * k)), y0 = max(0, Math.floor((y - b.place.y) * k)), x1 = min(s.w, Math.ceil((x + w - b.place.x) * k)), y1 = min(s.h, Math.ceil((y + h - b.place.y) * k)); for (let q = y0; q < y1; q++) for (let p = x0; p < x1; p++) s.skip[q * s.w + p] = 1; } for (const v of s.skip) out += v; if (out > s.w * s.h * .12) s.skip.fill(0); s.rim = s.rim.filter(i => !s.skip[i]); }
  return { ...b, sets: [...sets, full] };
});

// ── 모형 ──
const modelOf = (values, tier = 2) => {
  const yard = raise(kind, { ...spec, k: values }, tier), full = { flat: flatten(yard) }, body = { flat: flatten(yard, { skip: part => part.thin || part.loose }) }, free = { flat: boxes(yard) }; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const one of [full, body, free]) one.all = posed(one.flat);
  for (let i = 0; i < full.all.length; i++) { const a = i % 3; lo[a] = min(lo[a], full.all[i]); hi[a] = max(hi[a], full.all[i]); }
  return { values, full, body, free, middle: lo.map((v, i) => (v + hi[i]) / 2), span: max(hi[0] - lo[0], hi[2] - lo[2]), lo, hi };
};
const bendy = Object.keys(skeleton.poses ?? {});
const bent = (one, pose) => bendy.some(name => pose[name]) ? posed(one.flat, pose) : one.all;

/** 사진의 판에서 회전날개를 깎은 것과 똑같이 모형의 판도 깎는다(pick.py 의 trim). 깎는 폭은 물체 긴 변의 3%. */
function opened(bits, w, h, r) {
  const pass = (from, want) => { const mid = new Uint8Array(w * h), out = new Uint8Array(w * h); for (let y = 0; y < h; y++) { let run = 0; for (let x = -r; x < w + r; x++) { if (x + r < w && from[y * w + x + r] === want) run = 2 * r + 1; else run--; if (x >= 0 && x < w && run > 0) mid[y * w + x] = 1; } } for (let x = 0; x < w; x++) { let run = 0; for (let y = -r; y < h + r; y++) { if (y + r < h && mid[(y + r) * w + x]) run = 2 * r + 1; else run--; if (y >= 0 && y < h && run > 0) out[y * w + x] = 1; } } return out; };
  const hole = pass(bits, 0), kept = hole.map(v => 1 - v); return pass(kept, 1);
}
/** 이 자세로 그린 외곽선과 사진의 겹침. 가장자리가 어긋난 거리도 함께 깎는다. 지붕 무장·승무원·짐처럼 사진마다 다른 것이 놓이는 자리는 몸통에 가리지 않은 만큼 빼고 셈한다. */
function score(model, set, pose, keep) {
  const { w, h } = set, L = max(w, h), whole = project(bent(model.full, pose), pose, model.middle, model.span), b = bounds(whole), [x0, y0, x1, y1] = set.box;
  const k = ((x1 - x0) / (b[2] - b[0]) + (y1 - y0) / (b[3] - b[1])) / 2 * (1 + (pose.grow ?? 0)), tx = (x0 + x1) / 2 - (b[0] + b[2]) / 2 * k + (pose.dx ?? 0) * L, ty = (y0 + y1) / 2 - (b[1] + b[3]) / 2 * k + (pose.dy ?? 0) * L;
  const trim = raw => kind === 'heli' ? opened(raw, w, h, Math.max(1, Math.round(L * .0125))) : raw, got = trim(fill(project(bent(model.body, pose), pose, model.middle, model.span), k, tx, ty, w, h)), free = fill(project(bent(model.free, pose), pose, model.middle, model.span), k, tx, ty, w, h);
  for (let i = 0; i < free.length; i++) free[i] = free[i] & (1 - got[i]) | set.skip[i];
  const same = overlap(got, set.bits, free);
  let off = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (got[i] && !free[i] && !(got[i - 1] & got[i + 1] & got[i - w] & got[i + w]) && !(free[i - 1] | free[i + 1] | free[i - w] | free[i + w])) { off += min(set.far[i], L * .08); n++; } }
  off = n ? off / n / L : 1;
  // 거꾸로 사진의 가장자리가 모형에서 떨어진 거리. 포처럼 가는 것이 빠지면 넓이로는 거의 드러나지 않는다.
  const back = distance({ bits: got, w, h }); let miss = 0, rim = 0; for (const i of set.rim) if (!free[i]) { miss += min(back[i], L * .2); rim++; } miss = rim ? miss / (rim * L) : 0; off = (off + miss) / 2;
  if (keep) { const all = trim(fill(whole, k, tx, ty, w, h)); return { iou: same, whole: overlap(all, set.bits, set.skip), off, got, all, free, k, tx, ty }; }
  return same - 3 * off - .03 * abs(Math.sin((pose.turret ?? 0) / 2)) - (flying ? .03 * abs(Math.sin(pose.el)) ** 2 + .015 * abs(Math.sin((pose.roll ?? 0) / 2)) : 0);
}

/** 값 몇 개를 조금씩 흔들어 가장 좋은 자리를 찾는다. */
function climb(f, x, steps, { rounds = 24, shrinkBy = .55, least = .04 } = {}) {
  const names = Object.keys(steps); let best = f(x), size = 1; x = { ...x };
  for (let r = 0; r < rounds && size > least; r++) {
    let moved = false;
    for (const name of names) for (const s of [1, -1]) { const y = { ...x, [name]: (x[name] ?? 0) + s * steps[name] * size }, v = f(y); if (v > best + 1e-5) { best = v; x = y; moved = true; for (;;) { const z = { ...x, [name]: x[name] + s * steps[name] * size }, u = f(z); if (u > best + 1e-5) { best = u; x = z; } else break; } break; } }
    if (!moved) size *= shrinkBy;
  }
  return [best, x];
}
// 땅 위의 병기는 사람 눈높이보다 낮은 곳에서 거의 찍지 않는다.
const limit = pose => abs(pose.el) > 1.5 || pose.far < 1.8 || pose.far > 40 || abs(pose.roll ?? 0) > (flying ? PI : .35) || !flying && pose.el < -.07 || abs(pose.gun ?? 0) > .32 || abs(pose.grow ?? 0) > .14 || abs(pose.dx ?? 0) > .12 || abs(pose.dy ?? 0) > .12;
const poseSteps = { az: 7 * rad, el: 5 * rad, roll: 2.5 * rad, far: 2, grow: .02, dx: .012, dy: .012 };

// 앞뒤를 아는 사진 112장(tests/facing.json)에서 고른 무게. 병기 사진은 앞에서 찍은 것이 훨씬 많아 앞쪽에 조금 더 준다.
/** 사람이 사진을 보고 앞뒤를 적어 둔 것(facing)은 그쪽 자세만 찾고, 포탑은 앞을 본 채로 둔다. */
const outside = (pose, board) => Boolean(board.facing) && ((board.facing === '뒤' ? -1 : 1) * cos(pose.az) < -.05 || abs(wrap(pose.turret ?? 0)) > .5);
const INNER = { light: .25, line: .25, front: .05 };
function findPose(model, board) {
  const small = board.sets[0], tries = [], els = flying ? [-70, -45, -22, -8, 4, 18, 40, 70] : board.drawn ? [0, 12, 85] : [1, 9, 24];
  const rolls = flying ? [0, 40, -40, 90, -90] : [0];
  for (let a = 0; a < 360; a += 15) for (const e of els) for (const q of rolls) for (const far of flying ? [7] : [3, 9]) { const pose = { az: a * rad, el: e * rad, roll: q * rad, far }; if (!outside(pose, board)) tries.push([score(model, small, pose), pose]); }
  if (bendy.includes('turret')) {
    tries.sort((p, q) => q[0] - p[0]);
    for (const [, pose] of tries.slice(0, 14)) for (const t of [-150, -110, -70, -35, 35, 70, 110, 150, 180]) { const bend = { ...pose, turret: t * rad }; if (!outside(bend, board)) tries.push([score(model, small, bend), bend]); }
  }
  tries.sort((p, q) => q[0] - p[0]);
  // 포탑이 앞을 보는 자세도 몇 개는 반드시 겨룬다.
  const kept = []; for (const t of [...tries.filter(([, p]) => !p.turret).slice(0, 9), ...tries]) { if (kept.length >= (flying ? 7 : 9)) break; if (kept.every(([, p]) => abs(Math.sin((p.az - t[1].az) / 2)) > .12 || abs(p.el - t[1].el) > .3 || abs((p.turret ?? 0) - (t[1].turret ?? 0)) > .4 || abs(p.roll - t[1].roll) > .5)) kept.push(t); }
  const steps = { ...poseSteps, ...(bendy.includes('turret') ? { turret: 8 * rad, gun: 2 * rad } : {}) }, at = (p, set) => limit(p) || outside(p, board) ? -9 : score(model, set, p), pool = [];
  for (const [, pose] of kept) pool.push(climb(p => at(p, small), pose, steps, { rounds: 14, least: .12 }));
  // 외곽선은 앞에서 본 것과 뒤에서 본 것이 같다. 가장 나은 자세들의 앞뒤를 뒤집은 것을 늘 함께 겨룬다.
  pool.sort((p, q) => q[0] - p[0]); const mid = board.sets[1], rivals = [];
  for (const [, pose] of pool.slice(0, 3)) { const flip = { ...pose, az: PI - pose.az }; rivals.push(pose, { ...flip, ...(pose.turret !== undefined ? { turret: -pose.turret } : {}) }); if (bendy.includes('turret')) rivals.push({ ...flip, turret: PI - (pose.turret ?? 0) }, { ...flip, turret: 0 }); }
  const judged = rivals.map(p => climb(q => at(q, mid), p, steps, { rounds: 9, least: .2 })).sort((p, q) => q[0] - p[0]).filter((r, i, all) => r[0] > all[0][0] - .07).map(([outline, pose]) => ({ outline, pose, inner: innerOf(model, board, pose) })).map(r => ({ ...r, all: r.outline + INNER.light * r.inner[0] + INNER.line * r.inner[1] + (cos(r.pose.az) > 0 && !flying ? INNER.front : 0) })).sort((p, q) => q.all - p.all);
  if (process.env.LQ_UNIT_RIVALS) board.rivals = judged.map(r => [+r.outline.toFixed(4), ...r.inner.map(v => +v.toFixed(3)), +cos(r.pose.az).toFixed(2), +Math.sin(r.pose.az).toFixed(2), +(r.pose.turret ?? 0).toFixed(2)]);
  const best = judged[0], other = judged.find(r => cos(r.pose.az) * cos(best.pose.az) < 0 && abs(cos(best.pose.az)) > .15); // 앞뒤가 반대인 것 가운데 가장 나은 것
  let pick = best; const doubt = Boolean(other && best.all - other.all < .015); if (doubt && cos(best.pose.az) < 0) pick = other; // 애매하면 앞에서 찍은 것으로 본다
  return Object.assign(climb(p => at(p, mid), pick.pose, steps, { rounds: 12 }), { doubt, margin: other ? +(best.all - other.all).toFixed(4) : null });
}
/** 안쪽을 견줄 때는 격자·등·해치까지 있는 중간 단계 모형을 쓴다. 앞뒤를 가르는 것은 그런 작은 것들이다. */
const fineOf = model => model.fine ??= modelOf(model.values, 1).full;
/** 안쪽 밝기와 선이 사진과 얼마나 닮았나. */
function innerOf(model, board, pose) {
  const set = board.sets[1], { got, k, tx, ty } = score(model, set, pose, true), both = new Uint8Array(got.length); for (let i = 0; i < both.length; i++) both[i] = got[i] & set.bits[i];
  return inside(shade(bent(fineOf(model), pose), fineOf(model).flat.tones, pose, model.middle, model.span, k, tx, ty, set.w, set.h), set.gray, both, set.w, set.h);
}
const tidy = pose => Object.fromEntries(Object.entries(pose).map(([k, v]) => [k, +v.toFixed(4)]));
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
/** 어느 쪽에서 본 그림인가. */
function viewOf(pose) { const e = pose.el / rad, a = abs(wrap(pose.az)) / rad; if (e > 55) return '위'; if (e < -55) return '아래'; return a < 22 ? '앞' : a < 62 ? '앞비스듬' : a < 118 ? '옆' : a < 158 ? '뒤비스듬' : '뒤'; }
const report = (model, board, pose) => { const { iou, whole, off, k, tx, ty } = score(model, board.sets[2], pose, true); return { k, tx, ty, board: board.board, photo: board.photo, title: board.title, own: board.own, rivals: board.rivals, doubt: board.doubt, margin: board.margin, drawn: board.drawn, view: viewOf(pose), fit: +(iou - 3 * off).toFixed(4), iou: +iou.toFixed(4), whole: +whole.toFixed(4), off: +off.toFixed(5), pose: tidy(pose) }; };

if (spec.size.hull && spec.size.length > spec.size.hull * 1.04) spec.k = { over: (spec.size.length - spec.size.hull) / spec.size.hull, ...spec.k };
const start = Object.fromEntries(Object.entries(skeleton.knobs).map(([name, [v, lo, hi]]) => [name, min(hi, max(lo, spec.k?.[name] ?? v))]));
// 처음 값을 조금씩 흔들어 놓고 시작한다. 그래도 제자리에 남은 값은 사진이 움직이지 못한 것이다.
if (mode === 'fit' && job.jolt !== false) { let n = 1; for (const [name, [, lo, hi]] of Object.entries(skeleton.knobs)) if (hi > lo && !(job.hold ?? []).includes(name)) start[name] = min(hi, max(lo, start[name] + (((n++ * .618034) % 1) - .5) * .18 * (hi - lo))); }
let values = start, model = modelOf(values), poses = job.poses ? boards.map(b => job.poses[b.board]) : boards.map(() => undefined);
const look = (b, i) => { const got = findPose(model, b); poses[i] = got[1]; b.doubt = got.doubt; b.margin = got.margin; };
boards.forEach((b, i) => { if (!poses[i]) look(b, i); });

if (process.env.LQ_UNIT_TIME) { const t = performance.now(); for (let i = 0; i < 400; i++) score(model, boards[0].sets[1], poses[0]); const u = performance.now(); for (let i = 0; i < 60; i++) modelOf(values); console.error('한 번 셈', ((u - t) / 400).toFixed(3), 'ms, 짓기', ((performance.now() - u) / 60).toFixed(2), 'ms, 삼각형', model.full.all.length / 9); }
if (mode === 'fit') {
  const held = new Set([...job.hold ?? [], ...(spec.size.hull ? ['long'] : []), ...(spec.size.hull && spec.size.length > spec.size.hull * 1.04 ? ['over'] : [])]), names = Object.keys(skeleton.knobs).filter(name => !held.has(name) && skeleton.knobs[name][2] > skeleton.knobs[name][1]);
  const quota = { 옆: 6, 앞비스듬: 4, 뒤비스듬: 3, 앞: 2, 뒤: 2, 위: 3, 아래: 2 };
  for (let round = 0; round < (job.rounds ?? 4); round++) {
    const rows = boards.map((b, i) => ({ i, ...report(model, b, poses[i]) })), count = {}, want = [.74, .79, .82][round] ?? .82;
    rows.sort((p, q) => q.fit - p.fit);
    const floor = min(want, rows[min(rows.length - 1, 7)].fit - .001); // 처음 모양이 멀어 문턱을 넘는 사진이 적으면 가장 나은 여덟 장으로 시작한다
    const own = rows.filter(r => boards[r.i].own && r.fit > floor).length, used = rows.filter(r => (boards[r.i].own || own < 4) && r.fit > floor && abs(wrap(r.pose.turret ?? 0)) < ([.7, 1.2][round] ?? 4) && (count[r.view] = (count[r.view] ?? 0) + 1) <= quota[r.view]);
    if (!used.length) break;
    const weight = r => (boards[r.i].own ? 1 : .25) * (boards[r.i].doubt ? .4 : 1) * (r.view === '옆' || r.drawn ? 1.6 : 1) * (r.fit - .5);
    let total = used.reduce((s, r) => s + weight(r), 0);
    const judge = v => {
      const m = modelOf(v); let sum = 0; for (const r of used) sum += weight(r) * score(m, boards[r.i].sets[1], poses[r.i]);
      let cost = 0; for (const name of names) { const [d, lo, hi] = skeleton.knobs[name]; cost += ((v[name] - (spec.k?.[name] ?? d)) / (hi - lo)) ** 2; }
      // 제원표의 너비·길이를 벗어나면 깎는다.
      const want = kind === 'jet' ? [[0, spec.size.span], [2, spec.size.length]] : kind === 'heli' ? [] : [[0, spec.size.width], ...(spec.size.hull && spec.size.length > spec.size.hull * 1.04 ? [[2, spec.size.length]] : [])]; for (const [a, v] of want) if (v) cost += 400 * max(0, abs(m.hi[a] - m.lo[a] - v) / v - .012);
      return sum / total - .016 * cost / names.length * 6 * max(1, 10 / used.length); // 사진이 적으면 처음 모양에 더 머문다
    };
    let size = [.16, .1, .06][round] ?? .05, best = judge(values);
    for (let turn = 0; turn < 14; turn++) {
      let gained = 0;
      for (const name of names) { const [, lo, hi] = skeleton.knobs[name]; for (const s of [1, -1]) { let hit = false; for (;;) { const next = min(hi, max(lo, values[name] + s * size * (hi - lo))); if (next === values[name]) break; const y = { ...values, [name]: next }, v = judge(y); if (v > best + 2e-5) { gained += v - best; best = v; values = y; hit = true; } else break; } if (hit) break; } }
      // 값이 달라졌으니 카메라도 다시 맞춘다.
      model = modelOf(values);
      for (const r of used) { const steps = { ...poseSteps, ...(bendy.includes('turret') ? { turret: 5 * rad, gun: 1.5 * rad } : {}) }; poses[r.i] = climb(p => limit(p) ? -9 : score(model, boards[r.i].sets[1], p), poses[r.i], Object.fromEntries(Object.entries(steps).map(([k, v]) => [k, v * .35])), { rounds: 5, least: .3 })[1]; }
      best = judge(values);
      size *= gained < .0015 ? .5 : .8; if (size < .006) break; // 성공해도 걸음을 줄여 작은 차이까지 맞춘다
    }
    console.error(`  맞추기 ${round + 1}번째: 사진 ${used.length}장, 겹침 ${(used.reduce((s, r) => s + score(model, boards[r.i].sets[2], poses[r.i], true).iou, 0) / used.length).toFixed(4)}`);
    const busy = new Set(used.map(r => r.i));
    if (round < (job.rounds ?? 4) - 1) boards.forEach((b, i) => { if (!busy.has(i) || round === 0) look(b, i); });
  }
}
// 범위 끝에 붙은 값과 안 움직인 값. 조금 움직여도 겹침이 그대로인 값은 사진에 드러나지 않는 것이라 따로 적는다.
const signs = { edge: [], still: [], unseen: [] };
if (mode === 'fit') {
  const picked = boards.map((b, i) => ({ i, ...report(model, b, poses[i]) })).sort((p, q) => q.fit - p.fit).slice(0, 10), sum = v => { const m = modelOf(v); return picked.reduce((s, r) => s + score(m, boards[r.i].sets[1], poses[r.i]), 0) / picked.length; }, now = sum(values), held = new Set([...job.hold ?? [], 'long', 'over', 'high']);
  for (const [name, [, lo, hi]] of Object.entries(skeleton.knobs)) { if (hi <= lo || held.has(name)) continue; const step = (hi - lo) * .2, felt = Math.max(...[-1, 1].map(s => now - sum({ ...values, [name]: min(hi, max(lo, values[name] + s * step)) }))), at = values[name]; if (felt < .0012) signs.unseen.push(name); else if (at - lo < (hi - lo) * .01 || hi - at < (hi - lo) * .01) signs.edge.push(name); else if (abs(at - start[name]) < (hi - lo) * .004) signs.still.push(name); }
}
// 겹친 그림: 사진의 외곽선과 모형의 외곽선 판을 나란히 남긴다.
if (job.draw) boards.forEach((b, i) => { const { got, free } = score(model, b.sets[2], poses[i], true); writeFileSync(b.path.replace(/\.bin$/, '.model.bin'), got.map((v, n) => v | free[n] << 1)); });
writeFileSync(to, JSON.stringify({ values: Object.fromEntries(Object.entries(values).map(([k, v]) => [k, +v.toFixed(4)])), signs, box: { lo: model.lo, hi: model.hi }, views: boards.map((b, i) => report(model, b, poses[i])).sort((p, q) => q.fit - p.fit) }, null, 1));

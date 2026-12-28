// 정본: [적 기종과 3면도](../../../../design/BATTLE-CANON.md#적-기종과-3면도) · 안내: [줄인 모형](../../../README.md#줄인-모형)
// 여러 방향의 윤곽. 앞면이 덮은 칸을 세고, 기준의 윤곽에서 `r` 칸 넘게 벗어난 칸의 수(`bad`)를 늘 쥐고 있는다.
import { mapsOf, twoSided } from './soup.mjs';
const discOf = r => { const out = [], k = Math.ceil(r); for (let y = -k; y <= k; y++) for (let x = -k; x <= k; x++) if (x * x + y * y <= r * r + .01) out.push([x, y]); return out; };
const wide = bins => bins.map(twoSided);
/** `goal` 은 기준 모형, `own` 은 줄일 모형. 둘은 묶음의 목록이 다르다. */
export function coverOf(goal, own, stands, scale, fine, loose = 1) {
  const r = loose * fine, disc = discOf(r), pad = Math.ceil(r) * 3 + 6, views = []; let both = wide(goal.bins), bad = 0, wrong = 0;
  for (const s of stands) {
    const maps = mapsOf(goal.bins, s.frames, s.axes, scale * fine, s.roll, s.hidden), next = mapsOf(own.bins, s.frames, s.axes, scale * fine, s.roll, s.hidden), { bin, pos, n } = goal;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let t = 0; t < n; t++) { const m = maps[bin[t]]; if (m) for (let k = t * 9; k < t * 9 + 9; k += 3) { const X = m[0] * pos[k] + m[1] * pos[k + 1] + m[2] * pos[k + 2] + m[3], Y = m[4] * pos[k] + m[5] * pos[k + 1] + m[6] * pos[k + 2] + m[7]; if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y; } }
    x0 = Math.floor(x0) - pad; y0 = Math.floor(y0) - pad; const W = Math.ceil(x1) + pad - x0, H = Math.ceil(y1) + pad - y0;
    for (const list of [maps, next]) for (const m of list) if (m) { m[3] -= x0; m[7] -= y0; }
    views.push({ maps, next, W, H, count: new Int16Array(W * H), note: new Uint8Array(W * H), near: new Uint8Array(W * H), steps: Int32Array.from(disc, ([x, y]) => y * W + x) });
  }
  const px = new Float64Array(3), py = new Float64Array(3);
  function fill(view, b, q, by) {
    const m = view.maps[b]; if (!m) return;
    const ax = m[0] * q[0] + m[1] * q[1] + m[2] * q[2] + m[3], ay = m[4] * q[0] + m[5] * q[1] + m[6] * q[2] + m[7], bx = m[0] * q[3] + m[1] * q[4] + m[2] * q[5] + m[3], y2 = m[4] * q[3] + m[5] * q[4] + m[6] * q[5] + m[7], cx = m[0] * q[6] + m[1] * q[7] + m[2] * q[8] + m[3], cy = m[4] * q[6] + m[5] * q[7] + m[6] * q[8] + m[7];
    const area = (bx - ax) * (cy - ay) - (y2 - ay) * (cx - ax);
    if (area <= 1e-9 && (!both[b] || area > -1e-9)) return;
    const flip = area < 0, { W, H, count, note, near, steps } = view;
    px[0] = ax; py[0] = ay; if (flip) { px[1] = cx; py[1] = cy; px[2] = bx; py[2] = y2; } else { px[1] = bx; py[1] = y2; px[2] = cx; py[2] = cy; }
    const lo = Math.max(pad - 3, Math.ceil(Math.min(ay, y2, cy) - .5)), hi = Math.min(H - pad + 3, Math.floor(Math.max(ay, y2, cy) - .5));
    for (let y = lo; y <= hi; y++) {
      const Y = y + .5; let l = -Infinity, r = Infinity;
      for (let e = 0; e < 3; e++) { const f = e === 2 ? 0 : e + 1, dy = py[f] - py[e]; if (dy === 0) continue; const s = px[e] + (Y - py[e]) / dy * (px[f] - px[e]); if (dy > 0) { if (s < r) r = s; } else if (s > l) l = s; }
      const a = Math.max(pad - 3, Math.ceil(l - .5)), z = Math.min(W - pad + 3, Math.ceil(r - .5) - 1);
      for (let i = y * W + a, end = y * W + z; i <= end; i++) {
        const c = count[i] += by, k = note[i];
        if (by > 0 ? c !== 1 : c !== 0) continue;
        if (k & 16) wrong -= by; else wrong += by;
        if (!(k & 15)) continue;
        if (k & 1) bad -= by; else if (k & 2) bad += by;
        if (k & 8) for (let s = 0; s < steps.length; s++) { const j = i + steps[s]; if (note[j] & 4) { const was = near[j]; near[j] += by; if (!was) bad--; else if (!near[j]) bad++; } }
      }
    }
  }
  for (const view of views) {
    const { W, H, count, note, steps } = view, N = W * H;
    for (let t = 0; t < goal.n; t++) fill(view, goal.bin[t], goal.pos.subarray(t * 9, t * 9 + 9), 1);
    const want = new Uint8Array(N); for (let i = 0; i < N; i++) want[i] = count[i] > 0 ? 1 : 0;
    note.fill(2); const p = Math.ceil(r) * 2 + 1;
    for (let y = p; y < H - p; y++) for (let i = y * W + p, e = y * W + W - p; i < e; i++) if (want[i]) { let all = true; for (const s of steps) { note[i + s] &= ~2; if (!want[i + s]) all = false; } if (all) note[i] |= 1; }
    for (let y = p; y < H - p; y++) for (let i = y * W + p, e = y * W + W - p; i < e; i++) if (want[i] && !(note[i] & 1)) { let any = false; for (const s of steps) if (note[i + s] & 1) { any = true; break; } if (!any) { note[i] |= 4; for (const s of steps) note[i + s] |= 8; } }
    for (let i = 0; i < N; i++) if (want[i]) note[i] |= 16;
    count.fill(0); view.maps = view.next;
  }
  both = wide(own.bins);
  bad = wrong = 0; for (const { note } of views) for (let i = 0; i < note.length; i++) { if (note[i] & 1 || note[i] & 4) bad++; if (note[i] & 16) wrong++; }
  for (const view of views) { view.bad = 0; for (const k of view.note) if (k & 5) view.bad++; }
  const paint = (view, out, into, sign) => { const was = bad; for (const [b, q] of sign > 0 ? into : out) fill(view, b, q, 1); for (const [b, q] of sign > 0 ? out : into) fill(view, b, q, -1); view.bad += bad - was; };
  const undo = (list, out, into) => { for (const view of list) paint(view, out, into, -1); };
  const done = [], line = [...views];
  return {
    views, get bad() { return bad; }, get wrong() { return wrong; },
    draw(b, q, by) { const one = [[b, q]]; for (const view of views) paint(view, by > 0 ? [] : one, by > 0 ? one : [], 1); },
    /** 세모들을 갈아 끼운다. 어긋난 칸이 `limit` 를 넘으면 되돌리고 false. */
    swap(out, into, limit = bad, slip = 4) {
      done.length = 0;
      for (let i = 0; i < line.length; i++) { const view = line[i]; paint(view, out, into, 1); done.push(view); if (bad > limit + slip) { line.splice(i, 1); line.splice(i >> 2, 0, view); break; } }
      if (bad <= limit) return true;
      undo(done, out, into); return false;
    },
    /** 어긋난 칸과 다른 칸이 줄면 남긴다. `hot` 이 있으면 그 방향들에서 먼저 줄어야 한다. */
    better(out, into, hot) {
      const was = bad * 8 + wrong, before = bad; done.length = 0;
      if (hot) { for (const view of hot) { paint(view, out, into, 1); done.push(view); } if (bad >= before) { undo(done, out, into); return false; } }
      for (let i = 0; i < line.length; i++) { const view = line[i]; if (hot?.includes(view)) continue; paint(view, out, into, 1); done.push(view); if (hot ? bad >= before : bad * 8 + wrong > was + 24) { line.splice(i, 1); line.splice(i >> 2, 0, view); break; } }
      if (hot ? bad < before : bad * 8 + wrong < was) return true;
      undo(done, out, into); return false;
    },
  };
}

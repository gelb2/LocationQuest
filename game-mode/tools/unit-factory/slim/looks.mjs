// 정본: [적 기종과 3면도](../../../../design/BATTLE-CANON.md#적-기종과-3면도) · 안내: [줄인 모형](../../../README.md#줄인-모형)
// 같은 방향에서 두 모형을 그려 견준다. 카메라를 향한 삼각형 하나의 평균 넓이(화소), 윤곽의 가장 큰 어긋남(화소)과 허용치 `loose` 를 넘은 몫(%), 넘은 자리, 안쪽에서 재질이 바뀐 몫, 앞뒤로 두 화소 넘게 옮겨 간 몫, 면의 밝기가 달라진 정도.
import { mapsOf } from './soup.mjs';
const paints = new Set(['paint', 'framePaint']);
/** 화소마다 [깊이, 재질, 빛의 밝기]. */
function shot(soup, s, scale, x0, y0, W, H) {
  const { n, pos, nor, bin, bins } = soup, maps = mapsOf(bins, s.frames, s.axes, scale, s.roll, s.hidden), depth = new Float32Array(W * H).fill(-Infinity), id = new Int32Array(W * H).fill(-1);
  for (let t = 0; t < n; t++) {
    const m = maps[bin[t]]; if (!m) continue;
    const p = []; for (let k = t * 9; k < t * 9 + 9; k += 3) p.push(m[0] * pos[k] + m[1] * pos[k + 1] + m[2] * pos[k + 2] + m[3] - x0, m[4] * pos[k] + m[5] * pos[k + 1] + m[6] * pos[k + 2] + m[7] - y0, m[8] * pos[k] + m[9] * pos[k + 1] + m[10] * pos[k + 2] + m[11]);
    let area = (p[3] - p[0]) * (p[7] - p[1]) - (p[4] - p[1]) * (p[6] - p[0]);
    if (area <= 1e-9) { if (bins[bin[t]].mat !== 'ductWall' || area > -1e-9) continue; for (let i = 0; i < 3; i++) { const a = p[3 + i]; p[3 + i] = p[6 + i]; p[6 + i] = a; } area = -area; }
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = p, zx = ((by - cy) * az + (cy - ay) * bz + (ay - by) * cz) / area, zy = ((cx - bx) * az + (ax - cx) * bz + (bx - ax) * cz) / area, z0 = az - zx * ax - zy * ay;
    for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy) - .5)); y <= Math.min(H - 1, Math.floor(Math.max(ay, by, cy) - .5)); y++) {
      const Y = y + .5; let l = -Infinity, r = Infinity;
      for (const [px, py, qx, qy] of [[ax, ay, bx, by], [bx, by, cx, cy], [cx, cy, ax, ay]]) { const dy = qy - py; if (!dy) continue; const v = px + (Y - py) / dy * (qx - px); if (dy > 0) r = Math.min(r, v); else l = Math.max(l, v); }
      for (let x = Math.max(0, Math.ceil(l - .5)), i = y * W + x, e = Math.min(W - 1, Math.ceil(r - .5) - 1); x <= e; x++, i++) { const z = z0 + zx * (x + .5) + zy * Y; if (z > depth[i]) { depth[i] = z; id[i] = t; } }
    }
  }
  // 재질과, 법선이 비스듬한 해를 받는 정도
  const light = new Float32Array(W * H), turn = maps.map((m, i) => m && bins[i] && m.map(v => v / scale)), sun = [.45, .8, .4];
  for (let i = 0; i < id.length; i++) if (id[i] >= 0) { const k = id[i] * 9, m = turn[bin[id[i]]], v = [0, 1, 2].map(j => (nor[k + j] + nor[k + 3 + j] + nor[k + 6 + j]) / 3), e = [0, 1, 2].map(j => m[j * 4] * v[0] + m[j * 4 + 1] * v[1] + m[j * 4 + 2] * v[2]), l = Math.hypot(...e) || 1; light[i] = Math.max(0, (e[0] * sun[0] + e[1] * sun[1] + e[2] * sun[2]) / l); }
  return { depth, id, light, mat: i => bins[bin[id[i]]].mat };
}
export function looks(goal, own, stands, scale, loose = 1, fine = 2) {
  const over = new Map();
  let front = 0, cover = 0, border = 0, far1 = 0, worst = 0, inside = 0, mats = 0, deep = 0, lit = 0;
  for (const s of stands) {
    const q = scale * fine; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const soup of [goal, own]) { const maps = mapsOf(soup.bins, s.frames, s.axes, q, s.roll, s.hidden); for (let t = 0; t < soup.n; t++) { const m = maps[soup.bin[t]]; if (m) for (let k = t * 9; k < t * 9 + 9; k += 3) { const X = m[0] * soup.pos[k] + m[1] * soup.pos[k + 1] + m[2] * soup.pos[k + 2] + m[3], Y = m[4] * soup.pos[k] + m[5] * soup.pos[k + 1] + m[6] * soup.pos[k + 2] + m[7]; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); } } }
    x0 = Math.floor(x0) - 4; y0 = Math.floor(y0) - 4; const W = Math.ceil(x1) + 4 - x0, H = Math.ceil(y1) + 4 - y0, a = shot(goal, s, q, x0, y0, W, H), b = shot(own, s, q, x0, y0, W, H);
    { const maps = mapsOf(own.bins, s.frames, s.axes, scale, s.roll, s.hidden), q = own.pos; for (let t = 0; t < own.n; t++) { const m = maps[own.bin[t]]; if (!m) continue; const p = [0, 3, 6].flatMap(k => [0, 4].map(j => m[j] * q[t * 9 + k] + m[j + 1] * q[t * 9 + k + 1] + m[j + 2] * q[t * 9 + k + 2])), area = (p[2] - p[0]) * (p[5] - p[1]) - (p[3] - p[1]) * (p[4] - p[0]); if (area > 0) { front++; cover += area / 2; } } }
    const near = (id, i, most) => { const x = i % W, y = i / W | 0; for (let r = 1; r <= most; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (dx * dx + dy * dy > r * r + .01 || dx * dx + dy * dy <= (r - 1) ** 2 + .01) continue; const X = x + dx, Y = y + dy; if (X >= 0 && X < W && Y >= 0 && Y < H && id[Y * W + X] >= 0) return Math.hypot(dx, dy); } return most + 1; };
    for (let i = 0; i < a.id.length; i++) {
      const A = a.id[i] >= 0, B = b.id[i] >= 0;
      if (A && (a.id[i - 1] < 0 || a.id[i + 1] < 0 || a.id[i - W] < 0 || a.id[i + W] < 0)) border++;
      if (A && B) { inside++; const m = a.mat(i), k = b.mat(i); if (m !== k && !(paints.has(m) && paints.has(k))) mats++; if (Math.abs(a.depth[i] - b.depth[i]) > 2 * fine) deep++; lit += Math.abs(a.light[i] - b.light[i]); }
      else if (A !== B) { const d = near(A ? b.id : a.id, i, fine * 6) / fine; if (d > worst) worst = d; if (d > loose + .12) { far1++; const { key } = A ? goal.bins[goal.bin[a.id[i]]] : own.bins[own.bin[b.id[i]]], name = (A ? '모자람 ' : '넘침 ') + key.split('|').slice(0, 2).join(' '); over.set(name, (over.get(name) ?? 0) + 1); } }
    }
  }
  return { 넓이: +(cover / front).toFixed(1), 가장큰: +worst.toFixed(2), 허용넘음: +(100 * far1 / border).toFixed(2), 자리: [...over].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name, count]) => `${name} ${Math.round(count / far1 * 100)}%`).join(', '), 재질: +(100 * mats / inside).toFixed(1), 앞뒤: +(100 * deep / inside).toFixed(1), 밝기: +(100 * lit / inside).toFixed(1) };
}

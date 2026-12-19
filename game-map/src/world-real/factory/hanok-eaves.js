// 한옥 처마(설계 1.6 roof.shape = hanok): 벽 위 지붕선에서 0.9~1.2 m 바깥으로 빠지는 기와 골의 처마, 서까래 밑면, 부연 띠.
// buildings.js가 그리는 지붕 면(벽 끝에서 시작)에 이어 붙는 장식이라 building-details.js의 부속 묶음(색 꼭짓점 재질)에 넣는다.
import { wallFrame } from '../street-buildings/exterior-geometry.js';

export const hanokEave = item => item.settings?.roof?.shape === 'hanok';

/** 한 건물의 처마. batch는 PaintedBatch(trims)이고 roofY는 벽 끝 높이다. */
export function drawHanokEaves(batch, item, roofY) {
  const ring = item.ring, xs = ring.map(p => p[0]), zs = ring.map(p => p[1]), span = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
  const rise = Math.min(2.6, span * .28), slope = rise / Math.max(1, span / 2), d = Math.min(1.2, .9 + (item.heightM > 6 ? .15 : 0) + (span > 9 ? .15 : 0));
  const tile = ['#3b3b3f', '#4a4a4f'].map(c => batch.in(c)), wood = ['#5e4330', '#7a5a40'].map(c => batch.in(c)), fascia = batch.in('#4f3626'), tip = batch.in('#2e2e32');
  const yE = roofY - slope * d - .12;
  for (let i = 1; i < ring.length; i++) {
    const wall = wallFrame(ring[i - 1], ring[i]), L = wall.length;
    if (L < 1) continue;
    const a = -d * .7, b = L + d * .7, strips = Math.max(2, Math.ceil((b - a) / .3));
    for (let s = 0; s < strips; s++) {
      const u0 = a + (b - a) * s / strips, u1 = a + (b - a) * (s + 1) / strips, k = s % 2, ends = u => Math.max(0, Math.min(1, u < 0 ? 1 + u / (d * .7) : u > L ? 1 - (u - L) / (d * .7) : 1));
      // 기와 골: 위 면은 벽 끝(안쪽 깊이 0)에서 처마 끝까지 내려가고, 모서리 쪽은 d가 줄어든다.
      const reach = u => d * ends(u);
      const top = [wall.at(u0, roofY + .02, 0), wall.at(u1, roofY + .02, 0), wall.at(u1, roofY - slope * reach(u1) - .12 * ends(u1), reach(u1)), wall.at(u0, roofY - slope * reach(u0) - .12 * ends(u0), reach(u0))];
      tile[k].triangle(top[0], top[2], top[3]); tile[k].triangle(top[0], top[1], top[2]);
      // 서까래 밑면.
      const low = [wall.at(u0, roofY - .2, 0), wall.at(u1, roofY - .2, 0), wall.at(u1, roofY - slope * reach(u1) - .3 * ends(u1), reach(u1) - .04), wall.at(u0, roofY - slope * reach(u0) - .3 * ends(u0), reach(u0) - .04)];
      wood[k].triangle(low[0], low[3], low[2]); wood[k].triangle(low[0], low[2], low[1]);
    }
    // 처마 끝의 부연 띠와 막새 줄.
    for (const [u0, u1] of [[a, b]]) {
      const n = Math.ceil((u1 - u0) / .6);
      for (let s = 0; s < n; s++) {
        const p = u0 + (u1 - u0) * s / n, q = u0 + (u1 - u0) * (s + 1) / n, rp = d * Math.max(0, Math.min(1, p < 0 ? 1 + p / (d * .7) : p > L ? 1 - (p - L) / (d * .7) : 1)), rq = d * Math.max(0, Math.min(1, q < 0 ? 1 + q / (d * .7) : q > L ? 1 - (q - L) / (d * .7) : 1));
        const P = [wall.at(p, yE + .02 + (slope * (d - rp)), rp), wall.at(q, yE + .02 + (slope * (d - rq)), rq), wall.at(q, yE - .2 + (slope * (d - rq)), rq), wall.at(p, yE - .2 + (slope * (d - rp)), rp)];
        fascia.triangle(P[0], P[2], P[3]); fascia.triangle(P[0], P[1], P[2]);
        const tipLine = [wall.at(p + .04, yE + .06 + slope * (d - rp), rp + .02), wall.at(q - .04, yE + .06 + slope * (d - rq), rq + .02), wall.at(q - .04, yE - .02 + slope * (d - rq), rq + .02), wall.at(p + .04, yE - .02 + slope * (d - rp), rp + .02)];
        tip.triangle(tipLine[0], tipLine[2], tipLine[3]); tip.triangle(tipLine[0], tipLine[1], tipLine[2]);
      }
    }
  }
}

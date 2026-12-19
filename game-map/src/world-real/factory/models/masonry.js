// 정본: [3D 에셋 생성·적층·조립](../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 석조 건물에 되풀이되는 부위: 줄띠로 나뉜 기둥과 부벽, 벽을 가로지르는 줄띠, 동자가 선 난간.
import { face } from './mason.js';

export const grow = ([a, b, c, d], k) => [a - k, b + k, c - k, d + k];

/** m = Mason, body = 기둥의 마감, trim = 줄띠와 난간의 마감. */
export function masonry(m, { body, trim }) {
  /** 줄띠로 나뉘어 위로 갈수록 물러나는 기둥이나 부벽. rect(i)는 i번째 층의 [x0, x1, z0, z1], ys는 줄띠의 높이, sides는 보이는 면. */
  const stack = (rect, ys, sides, finish = body, from = 0) => {
    for (let i = from; i < ys.length - 1; i++) {
      const r = rect(i), y0 = ys[i], y1 = ys[i + 1], next = i === ys.length - 2 ? r : rect(i + 1);
      if (!m.fine) { m.block(r, y0, next, y1, finish, sides); m.block(grow(r, .15), y1 - .42, next, y1 + .12, trim, sides, { eaves: null }); continue; }
      m.block(r, y0, r, y1 - .42, finish, sides);
      m.block(grow(r, .15), y1 - .42, grow(r, .15), y1 - .18, trim, sides + 'u', { shade: .84 });
      m.block(grow(r, .15), y1 - .18, next, y1 + .12, trim, sides, { eaves: null, shade: .94 });
    }
  };
  /** 벽면을 가로지르는 줄띠. 윗면은 빗물이 흐르게 기운다. */
  const string = (f, u0, u1, y, w, out = .22, h = .36) => {
    if (!m.fine) { m.slab(f, u0, u1, y - h, y, w, w + out, trim, 'f'); return; }
    m.slab(f, u0, u1, y - h, y - h * .35, w, w + out, trim, 'fu');
    m.sheet(f, [[u0, y - h * .35, w + out], [u1, y - h * .35, w + out], [u1, y + .06, w], [u0, y + .06, w]], trim, [0, 1, .6]);
  };
  /** 바닥이 a에서 b로 ya에서 yb까지 기우는 돌난간: 밑돌, 동자, 윗돌. a와 b는 [x, z]. */
  const rail = (a, b, ya, yb) => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), f = face(a[0], a[1], -(b[1] - a[1]) / len, (b[0] - a[0]) / len), up = t => ya + (yb - ya) * t, count = Math.round(len / .42);
    const beam = (h0, h1, d) => { for (const k of [-1, 1]) m.sheet(f, [[0, ya + h0, k * d], [len, yb + h0, k * d], [len, yb + h1, k * d], [0, ya + h1, k * d]], trim, [0, 0, k]); m.sheet(f, [[0, ya + h1, -d], [len, yb + h1, -d], [len, yb + h1, d], [0, ya + h1, d]], trim, [0, 1, 0]); };
    beam(-.1, .2, .2); beam(.78, 1.0, .18);
    if (m.fine) for (let i = 0; i < count; i++) { const t = (i + .5) / count; m.slab(f, len * t - .09, len * t + .09, up(t) + .2, up(t) + .78, -.09, .09, trim, 'flr'); }
  };
  return { stack, string, rail };
}

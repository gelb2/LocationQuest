// 정본: [3D 에셋 생성·적층·조립](../../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
import { opening } from '../gothic.js';
import { front } from '../mason.js';

/** 문 위 부조. 바탕의 빛살, 불꽃 오른 성화대, 왼쪽 월계관, 오른쪽 인물과 책. 높이는 사진 c0fd2c82의 덩어리를 옮긴 것이다. */
export function relief(kit, u, h, y0, spring, rise, w, seed, large) {
  const { m } = kit;
  const path = opening(u, h, y0, Math.max(y0 + .05, spring), rise, 6), top = Math.max(y0 + .05, spring) + rise, H = top - y0, nu = large ? 26 : 18, nv = large ? 22 : 15;
  const bump = (x, y, cx, cy, rx, ry, k, a = 0) => { const c = Math.cos(a), s = Math.sin(a), p = ((x - cx) * c + (y - cy) * s) / rx, q = (-(x - cx) * s + (y - cy) * c) / ry, d = p * p + q * q; return d < 1 ? k * Math.sqrt(1 - d) : 0; };
  const heightAt = (x, y) => {
    let v = .03 * Math.max(0, Math.cos(Math.atan2(y - .45, x) * 18)) * (y > .45 ? 1 : 0);
    const take = k => { v = Math.max(v, k); };
    take(bump(x, y, 0, .42, .24, .1, .26)); take(bump(x, y, 0, .34, .07, .12, .2)); take(bump(x, y, .0, .58, .1, .17, .24, .25)); take(bump(x, y, .03, .68, .05, .12, .2, -.3));
    for (let i = 0; i < 9; i++) { const a = 2.2 + i * .42; take(bump(x, y, -.46 + .2 * Math.cos(a), .26 + .17 * Math.sin(a), .075, .04, .16, a + 1)); }
    take(bump(x, y, .44, .4, .1, .1, .26)); take(bump(x, y, .5, .22, .17, .15, .22, .4)); take(bump(x, y, .3, .24, .16, .05, .2, .5)); take(bump(x, y, .3, .1, .2, .06, .15, -.2));
    take(bump(x, y, -.12, .12, .2, .06, .14, .25)); take(bump(x, y, -.56, .42, .08, .08, .2)); take(bump(x, y, -.3, .5, .12, .04, .12, .7)); take(bump(x, y, .22, .52, .13, .04, .12, -.8));
    return v * (large ? 2 : 1.4);
  };
  // 안쪽 경계 안의 점만 남긴 격자: 줄마다 아치의 폭에 맞춰 좁힌다.
  const width = y => { for (let i = 1; i < path.length; i++) { const [a, b] = [path[i - 1], path[i]]; if (a[0] <= u && b[0] <= u + 1e-6 && y >= a[1] && y <= b[1] && b[1] > a[1]) return u - (a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])); } return .02; };
  const grid = [];
  for (let j = 0; j <= nv; j++) {
    const y = y0 + H * .995 * j / nv, ww = Math.max(.02, width(y)), row = [];
    for (let i = 0; i <= nu; i++) { const x = -ww + 2 * ww * i / nu; row.push(m.place(m.on(front, u + x, y, w + heightAt(x / h, (y - y0) / H) * (i && i < nu ? 1 : 0)))); }
    grid.push(row);
  }
  m.parts.skin(grid, '#b6aa9a', { rough: .85 });
  void seed;
}

// 정본: [3D 에셋 생성·적층·조립](../../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
import { panelled, quatrefoil } from '../gothic.js';
import { face } from '../mason.js';
import { foot, wingLevels } from './sizes.js';

/** 앞에서 탑 옆으로 나온 낮은 날개와 옆벽 열 칸. */
export function wing(kit, s) {
  const { m, ashlar, rough, trim, carved, paving, stack, string, lancet, bay, hole } = kit;
  const X = (a, b) => s > 0 ? [a, b] : [-b, -a], o = s > 0 ? 'r' : 'l', i_ = s > 0 ? 'l' : 'r', z0 = -10.6, f = face(0, z0, 0, 1), cu = s * 26.2;
  const r = k => .16 * k;
  // 앞벽
  const rows = [[foot, 8.2], [8.2, 19.5], [19.5, 28.9]], wins = [null, [9.4, 15.6, 1.9], [20.8, 25.1, 1.9]];
  rows.forEach(([a, b], k) => {
    const [p, q] = X(22.3, 30); bay(f, p, q, a, b, 0, wins[k] ? [hole(cu, 1.02, ...wins[k], .34)] : []);
    if (wins[k]) lancet(f, cu, 1.02, ...wins[k], 0, { lights: 2, rows: 5, plain: true, tones: 'aisle', seed: 90 + k + s });
    string(f, p, q, b + .12, 0, .25); if (k === 1) string(f, p, q, 20.5, 0, .35);
  });
  if (m.fine) { const g = [4.2, 7.0]; m.plate(f, [[cu - 1.25, g[0]], [cu + 1.25, g[0]], [cu + 1.25, g[1]], [cu - 1.25, g[1]]], [[[cu - 1.05, g[0] + .2], [cu + 1.05, g[0] + .2], [cu + 1.05, g[1] - .2], [cu - 1.05, g[1] - .2]]], .22, trim, { depth: .2, rim: .22 });
    // 5872567a의 부조: 한 사람은 위에서 몸을 숙이고 둘은 아래에서 떠받친다.
    const blobs = [[-.3, .55, .17, .2, .42, 0], [-.22, .2, .26, .4, .36, -.5], [.3, .35, .16, .18, .44, 0], [.36, -.05, .24, .42, .38, .3], [-.5, -.15, .16, .18, .4, 0], [-.5, -.55, .24, .36, .34, .2], [.1, -.5, .16, .5, .3, -.7], [.5, -.65, .15, .4, .3, .5], [0, .02, .5, .09, .34, .5], [-.62, .3, .34, .08, .28, 1.1], [.66, .3, .3, .08, .28, -1.2], [.05, .78, .4, .08, .24, -.2], [0, -.85, .85, .1, .22, 0]];
    const high = (x, y) => Math.max(0, ...blobs.map(([cx, cy, rx, ry, k, a]) => { const c = Math.cos(a), s = Math.sin(a), q = (((x - cx) * c + (y - cy) * s) / rx) ** 2 + ((-(x - cx) * s + (y - cy) * c) / ry) ** 2; return q < 1 ? k * Math.sqrt(1 - q) : 0; }));
    const grid = []; for (let j = 0; j <= 20; j++) grid.push(Array.from({ length: 21 }, (_, i) => { const x = i / 10 - 1, y = j / 10 - 1; return m.place(m.on(f, cu + x * 1.05, 5.6 + y * 1.2, .02 + high(x, y))); }));
    m.parts.skin(grid, '#b8ac9c', { rough: .85 }); }
  const corner = k => [...X(28.3, 30.75 - r(k)), z0 - 2.4, z0 + .85 - r(k)], inner = k => [...X(22.7, 24.1), z0 - .5, z0 + .85 - r(k)];
  stack(corner, wingLevels, 'f' + o + i_ + 'b'); stack(inner, wingLevels, 'flr');
  const pin = (x, zz, half, y1, tip) => { m.box(x - half, x + half, 28.9, y1, zz - half, zz + half, ashlar, 'fblr'); m.box(x - half - .1, x + half + .1, y1 - .3, y1, zz - half - .1, zz + half + .1, trim, 'fblru'); m.spire([x, y1, zz], half * .9, tip - y1, carved, { crockets: 1 }); };
  for (const x of [22.95, 23.9, 28.75, 30.0]) pin(s * x, z0 + .1, .38, 33.6, 35.9);
  pin(s * 30.0, z0 - 1.8, .38, 33.6, 35.9);
  if (m.fine) { const [p, q] = X(24.3, 28.3); m.plate(f, [[p, 28.9], [q, 28.9], [q, 31.2], [p, 31.2]], Array.from({ length: 5 }, (_, k) => quatrefoil(p + .4 + k * .8, 30.4, .33, 3)), .35, trim, { depth: .3, rim: .3, back: true }); m.slab(f, p, q, 31.1, 31.35, 0, .45, trim, 'ftu'); m.slab(f, p, q, 29.75, 29.95, 0, .43, trim, 'ft'); }
  if (m.fine) for (let k = 0; k < 4; k++) { const y1 = wingLevels[k + 1] - .55; for (const [a, b] of [[28.4, 30.65 - r(k)], [22.75, 24.05]]) panelled(m, face(0, z0 + .85 - r(k), 0, 1), ...X(a, b), y1, 0, trim); }
  // 옆벽: 깊은 부벽 사이에 좁은 창 두 층, 칸마다 뚫린 박공.
  const wallX = 29.55, side = face(s * wallX, 0, s, 0), U = zz => s > 0 ? -zz : zz, start = z0 - 2.4, pitch = (63.3 + start) / 10, far = start - pitch * 10;
  for (let k = 0; k < 10; k++) {
    const a = start - pitch * k, c = a - pitch / 2, [p, q] = [U(a), U(a - pitch)].sort((x, y) => x - y), u = U(c);
    bay(side, p, q, foot, 19.5, 0, [hole(u, .92, 9.4, 15.4, 1.8, .34, 3)]); bay(side, p, q, 19.5, 28.9, 0, [hole(u, .92, 20.8, 25.2, 1.8, .34, 3)]);
    for (const [j, [y0, sp]] of [[9.4, 15.4], [20.8, 25.2]].entries()) lancet(side, u, .92, y0, sp, 1.8, 0, { rows: 4, plain: true, tones: 'shade', seed: 200 + k * 3 + j + s, n: m.fine ? 3 : 2 });
    string(side, p, q, 20.4, 0, .5, .5); string(side, p, q, 8.3, 0, .4, .4);
    // 칸 위의 뚫린 박공.
    const g = face(s * 30.15, 0, s, 0), holes = m.fine ? [quatrefoil(u, 30.3, .5, 2, 3, Math.PI / 2), quatrefoil(u - .95, 29.75, .34, 2, 3, Math.PI / 2), quatrefoil(u + .95, 29.75, .34, 2, 3, Math.PI / 2), quatrefoil(u, 31.6, .28, 2, 3, Math.PI / 2)] : [];
    m.plate(g, [[p + .5, 28.9], [q - .5, 28.9], [u + .2, 33.6], [u - .2, 33.6]], holes, 0, trim, { depth: .32, rim: .42, back: true });
    m.slab(g, u - .14, u + .14, 33.4, 34.3, -.3, 0, carved, 'flrt');
    if (m.fine) for (const t of [-1, 1]) for (const h of [.3, .55, .8]) { const x = u + t * (pitch / 2 - .5 - .2) * (1 - h) + t * .25, y = 28.9 + 4.7 * h; m.sheet(g, [[x - .16, y - .1, -.1], [x + .2, y - .1, -.1], [x + .05, y + .45, -.1]], carved); }
  }
  string(face(s * 30.0, 0, s, 0), ...[U(start), U(far)].sort((a, b) => a - b), 29.05, 0, .35, .5);
  m.box(...X(wallX, 30), 28.2, 28.9, far, start, rough, 'u' + o);
  for (let k = 1; k <= 10; k++) {
    const c = start - pitch * k, ys = [foot, 8.2, 14.1, 18.6, 24.4, 28.9];
    stack(j => [...X(wallX - .1, 30.85 - .1 * j), c - .62, c + .62], ys, 'fb' + o);
    pin(s * 30.1, c, .42, 33.2, 35.8);
    // 본채 처마의 작은 뿔.
    m.box(s * 24 - .22, s * 24 + .22, 29.2, 32.2, c - .22, c + .22, ashlar, 'fblr'); m.spire([s * 24, 32.2, c], .25, .8, carved, { crockets: 0, finial: false });
  }
  m.box(...X(23.9, 29.9), 28.9, 29.25, -63.5, z0, paving, 't'); m.box(...X(23, 24), 29, 31.3, -63.5, -12, rough, o);
  // 옆 날개 앞쪽의 지붕 난간 뒤 벽.
  m.box(...X(22.4, 24), 28.9, 31.4, -12.4, z0 - .3, rough, 'f');
}

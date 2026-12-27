// 정본: [이화장](../../../../../../design/landmarks/MODERN-CANON.md#이화장)
// gate-shapes의 한옥 지붕 곡선을 쓴다. 각 면은 이웃 면과 같은 추녀와 골을 공유한다.
import { roofShape } from '../../../gate-shapes.js';
import { sheet } from './parts-modern.js';

const dull = { rough: .86, metal: .03 };
const mix = (a, b, t) => a + t * (b - a);
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const slide = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
const lift = ([x, y, z], h) => [x, y + h, z];

/**
 * 처마 끝에서 마루까지 높이 비율 t를 쓴다. 팔작지붕 합각 밑은 t가 .5에서 끝난다.
 * 팔작의 양쪽 면을 위로 이어 올릴 때 t가 .5를 지나면 지붕 길이가 더 줄지 않는다.
 */
export function tileRoofer(m, y, rise, { curl = .31, tile = '#545967', wood = '#684931', edge = '#482f22', roll = '#555a62', ridge = '#585d65', paintedEdge = false } = {}) {
  const { level } = roofShape(1, 1, y, { rise, curl, sweep: 3.2 });
  const face = m.finish('roof-tile', tile, .32, .3);
  const board = paintedEdge ? 'stucco' : 'wood';
  const under = m.finish(board, wood, .3, .37), end = m.finish(board, edge, .19, .23);
  const bar = (a, b, r, col, sides) => m.parts.bar(m.place(a), m.place(b), r, col, { sides, ...dull });
  const pt = ([x, z], s, t, h) => [x, level(s, t) + h, z];
  const bands = m.fine ? 4 : 2;
  const mark = (a, b) => {
    if (m.fine) bar(lift(a, .04), lift(b, .04), .115, ridge, 5);
  };
  function pitch(a, b, p, q, { stop = 1, bendA, bendB, lipA = 1, lipB = 1, hip = false } = {}) {
    const len0 = len(a, b), along = m.fine ? Math.max(4, Math.round(len0 / 1.05)) : 3;
    const nx = (a[1] - b[1]) / len0, nz = (b[0] - a[0]) / len0;
    const path = (a, mid, top, t) => mid ? (t < .5 ? slide(a, mid, t * 2) : slide(mid, top, t * 2 - 1)) : slide(a, top, t / stop);
    const at = (u, t, h = 0) => pt(slide(path(a, bendA, p, t), path(b, bendB, q, t), u), (u * 2 - 1) * (u < .5 ? lipA : lipB), t, h);
    for (let i = 0; i < along; i++) {
      const u = i / along, v = (i + 1) / along;
      for (let j = 0; j < stop * bands; j++) {
        const t = j / bands, s = (j + 1) / bands;
        const ring = [at(u, t), at(v, t), at(v, s)];
        if (s !== stop || len(p, q) > .001) ring.push(at(u, s));
        m.poly(ring, face, [0, 1, 0], { eaves: y + rise });
        if (!j || m.fine) {
          const low = ring.map(v => lift(v, -.18));
          m.poly(low, under, [0, -1, 0]);
        }
      }
      const A = at(u, 0), B = at(v, 0), low = -.195;
      m.poly([A, B, lift(B, low), lift(A, low)], end, [nx, 0, nz]);
      if (m.fine) sheet(m, [A, B, lift(B, -.08), lift(A, -.08)].map(([x, y, z]) => [x + nx * .012, y, z + nz * .012]), roll, dull, [nx, 0, nz]);
    }
    if (m.fine) {
      const rolls = Math.floor(len0 / .335);
      for (let k = 0; k < rolls; k++) {
        const u = (k + .5) / rolls, du = .079 / len0;
        // 수키와 한 골의 양 옆. 기와를 낱장으로 쌓지 않고 줄을 이어 한 번에 그린다.
        for (const s of [-1, 1]) for (let j = 0; j < stop * bands; j++) {
          const t0 = j / bands, t1 = (j + 1) / bands;
          sheet(m, [at(u, t0, .081), at(u + du * s, t0, .014), at(u + du * s, t1, .014), at(u, t1, .081)], roll, dull);
        }
        // 막새를 삼각형 두 옆면 사이에 끼운다. 처마 아래 서까래의 흰 끝과 따로 보인다.
        const tip = (v, h) => {
          const [x, y, z] = at(v, 0, h);
          return [x + nx * .014, y, z + nz * .014];
        };
        sheet(m, [tip(u - du, .014), tip(u - du * .55, .072), tip(u, .093), tip(u + du * .55, .072),
          tip(u + du, .014), tip(u, -.024)], '#e5e0cf', dull, [nx, 0, nz]);
        if (!(k % 2)) {
          const foot = at(u, 0, -.252), heel = at(u, Math.min(stop, .32), -.248);
          bar(foot, heel, .083, wood, 4);
          const disc = Array.from({ length: 6 }, (_, i) => {
            const theta = i * Math.PI / 3, ds = .082 * Math.cos(theta);
            return [foot[0] + nz * ds + nx * .012, foot[1] + .082 * Math.sin(theta), foot[2] - nx * ds + nz * .012];
          });
          sheet(m, disc, '#faf7ec', dull, [nx, 0, nz]);
        }
      }
    }
    if (hip) for (const u of [0, 1]) for (let i = 0; i < stop * bands; i++) mark(at(u, i / bands), at(u, (i + 1) / bands));
    return at;
  }

  function crest(p, q, endLift = 0) {
    const n = m.fine ? 6 : 1;
    const top = t => pt(slide(p, q, t), 0, 1, .08 + endLift * t ** 4);
    for (let i = 0; i < n; i++) bar(top(i / n), top((i + 1) / n), .153, ridge, m.fine ? 6 : 4);
  }
  return { pitch, crest, mark, pt };
}

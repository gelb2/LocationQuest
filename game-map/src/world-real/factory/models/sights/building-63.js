// 정본: [서울 명소 큰 건물 전용 모형](../../../../../../design/landmarks/LARGE-SIGHTS-CANON.md#63빌딩)
// 63빌딩(249.6m). 금빛 반사 유리의 판 모양 탑으로, 아래가 벌어지고 위로 갈수록 좁아진다. 윤곽은 브이월드 11560000073990.
// 원점은 긴 정면 가운데 아래, x는 정면을 보고 오른쪽, z는 바깥.
import { Mason, face } from '../mason.js';
import { crate } from '../curtain.js';
import { letters } from '../letters.js';
import { solid } from './parts-large.js';

// 높이마다 [y, 반폭, 앞 z, 뒤 z]. 아래 벌어짐과 위의 좁아짐.
const profile = [[0, 29, 0, -26], [12, 28.4, -.6, -25.6], [30, 27.8, -1.4, -25], [60, 27, -2.2, -24.2], [110, 26.3, -2.8, -23.6], [170, 25.8, -3, -23.4], [246, 25.4, -3.1, -23.3]];
const at = y => {
  let i = 1; while (i < profile.length - 1 && profile[i][0] < y) i++;
  const [a, b] = [profile[i - 1], profile[i]], t = (y - a[0]) / (b[0] - a[0]);
  return a.map((v, k) => v + (b[k] - v) * t);
};

export function building63(lib, place = {}) {
  const m = new Mason(lib, place);
  const granite = m.finish('concrete', '#a98d72', .2, .25), cap = m.finish('metal-cassette', '#8d6c45', .2, .2);
  const gold = ['#dcae68', '#e3b772', '#d4a560', '#dfb26c'], look = { rough: .22, metal: .55, glow: -.12 }, mull = '#8a6838';
  const floors = m.fine ? 60 : 6, bays = m.fine ? 14 : 2, top = 246, y0 = 6;
  for (let j = 0; j < floors; j++) {
    const a = y0 + (top - y0) * j / floors, b = y0 + (top - y0) * (j + 1) / floors, [, wa, fa, ba] = at(a), [, wb, fb, bb] = at(b);
    for (const [za, zb, out] of [[fa, fb, 1], [ba, bb, -1]]) for (let i = 0; i < bays; i++) {
      const u = k => -1 + 2 * k / bays;
      solid(m, [[u(i) * wa, a, za], [u(i + 1) * wa, a, za], [u(i + 1) * wb, b, zb], [u(i) * wb, b, zb]], gold[m.fine ? (i * 7 + j * 3 + (out > 0 ? 0 : 1)) % 4 : 0], look, [0, 0, out]);
    }
    for (const s of [-1, 1]) solid(m, [[s * wa, a, ba], [s * wa, a, fa], [s * wb, b, fb], [s * wb, b, bb]], gold[m.fine ? (j + 2) % 4 : 2], look, [s, 0, 0]);
  }
  // 층 사이의 띠(두 층마다)와 모서리의 선, 세로 나눔.
  if (m.fine) {
    for (let j = 1; j < floors; j += 2) {
      const y = y0 + (top - y0) * j / floors, [, w, f, b] = at(y);
      solid(m, [[-w, y - .2, f + .08], [w, y - .2, f + .08], [w, y + .2, f + .08], [-w, y + .2, f + .08]], mull, { rough: .4, metal: .6 }, [0, 0, 1]);
      solid(m, [[-w, y - .2, b - .08], [w, y - .2, b - .08], [w, y + .2, b - .08], [-w, y + .2, b - .08]], mull, { rough: .4, metal: .6 }, [0, 0, -1]);
    }
    for (let i = 1; i < profile.length; i++) {
      const [ya, wa, fa, ba] = i === 1 ? at(y0) : profile[i - 1], [yb, wb, fb, bb] = profile[i];
      for (const s of [-1, 1]) for (const [za, zb, o] of [[fa, fb, 1], [ba, bb, -1]]) solid(m, [[s * wa, ya, za + o * .25], [s * (wa - .7), ya, za + o * .25], [s * (wb - .7), yb, zb + o * .25], [s * wb, yb, zb + o * .25]], '#d9b374', { rough: .3, metal: .7 }, [0, 0, o]);
    }
  }
  // 1~2층: 화강석 기둥과 유리.
  m.box(-29.2, 29.2, 0, y0, -26.2, -.4, granite, 'blr');
  const [, , f0] = at(y0);
  solid(m, [[-29, 0, -.5], [29, 0, -.5], [29, y0, f0], [-29, y0, f0]], '#3c4650', { rough: .1, metal: .5 }, [0, 0, 1]);
  for (let x = -29; x <= 29; x += m.fine ? 5.8 : 29) m.box(x - .7, x + .7, 0, y0, -1.2, .1, granite, 'flr');
  // 옥상 관.
  const [, w, f, b] = at(top);
  m.box(-w, w, top, top + 3.6, b, f, cap, 'fblrt');
  crate(m, -w * .55, w * .55, top + 3.6, top + 6, b + 4, f - 4, '#7e6444', { rough: .5, metal: .4 });
  crate(m, 6.85, 7.15, top + 6, top + 20, -13.3, -13, '#c9ccd0', { rough: .4, metal: .6 }, null);
  // 옥상 아래의 어두운 띠에 이름과 주황 표지.
  for (const [o, z] of [[1, f], [-1, b]]) {
    const sign = face(0, z, 0, o);
    m.leaf(sign, [[-w, top - 10, .3], [w, top - 10, .3], [w, top, .3], [-w, top, .3]], '#4a3a2a', { rough: .5, metal: .4 });
    m.leaf(sign, [[-16, top - 8, .4], [-11.5, top - 8, .4], [-11.5, top - 2.5, .4], [-16, top - 2.5, .4]], '#e8661f', { rough: .5, glow: .4 });
    if (m.fine) letters(m, sign, '한화생명', -9, top - 8, .45, 5.2, '#f2f0ea', { thick: .14 });
  }
  return m.build('63 Building');
}

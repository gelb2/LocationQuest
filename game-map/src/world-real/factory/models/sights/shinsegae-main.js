// 정본: [근대 건물과 관광코스의 곳](../../../../../../design/landmarks/MODERN-CANON.md#신세계백화점-본점-본관)
// 신세계백화점 본점 본관(옛 미쓰코시 경성점, 1930). 분수대를 보는 비스듬한 정면과 둥근 모서리, 회백색 돌 5층과 물러앉은 꼭대기 층.
// 윤곽은 대장 11140000000450, 정면은 위키미디어 공용 Shinsegae Department Store in Seoul.jpg·Main Store at night 01.JPG, 옥상은 브이월드 항공 사진. 뒷면은 사진 없음.
import { Mason } from '../mason.js';
import { chillers } from '../curtain.js';
import { letters } from '../letters.js';
import { balusters, belt, cover, edges, holesAt, sheet, spread, wall } from './parts-modern.js';

const ring = [[60.8, -41.3], [58.3, -18.1], [55.9, -.6], [55, 0], [29.7, -2.6], [22, -3.6], [19.1, -4.9], [17.4, -6.9], [.5, -41.1], [.1, -43.5], [1.3, -45.1], [2.3, -52.2], [57.6, -45.5]];
const attic = [[58, -42], [53.5, -4], [30, -5], [22.5, -6.2], [20.2, -8], [3.8, -41.8], [5, -49], [55, -43.5]];
// 비스듬한 정면(분수대 쪽).
const slant = e => e.nx < -.7 && e.nz > .3 && e.length > 25;

export function shinsegaeMain(lib, place = {}) {
  const m = new Mason(lib, place);
  const stone = m.finish('stone-large', '#bcbab3', .2, .35), base = m.finish('stone', '#8d8a84', .25, .4), trim = m.finish('concrete', '#cfcbc0', .2, .3);
  const gold = { rough: .5, metal: .2, glow: 1.1 };
  const upper = [{ y0: 6.2, y1: 9.3, w: 2.3, bars: [2, 1] }, { y0: 10.4, y1: 13.4, w: 2.3, bars: [2, 1] }, { y0: 14.6, y1: 17.3, w: 2.3, bars: [2, 1] }, { y0: 19, y1: 21.2, w: 2.3, bars: [2, 0] }];
  for (const e of edges(ring)) {
    if (e.length < 3) { m.slab(e.f, 0, e.length, -1, 22.4, 0, 0, stone, 'f'); continue; }
    const at = spread(0, e.length, 3.9, .7);
    const shop = at.map(u => ({ u0: u - 1.6, u1: u + 1.6, y0: .3, y1: 4.2, bars: [2, 0], tone: '#59636a' }));
    wall(m, e.f, 0, e.length, -1, 22.4, stone, [...shop, ...holesAt(at, upper)], { depth: .3, frame: '#55534c', seed: e.i * 5 + 2 });
    // 창 사이의 납작한 기둥.
    if (m.fine) for (let i = 0; i <= at.length; i++) {
      const u = i === 0 ? .25 : i === at.length ? e.length - .25 : (at[i - 1] + at[i]) / 2;
      m.slab(e.f, u - .25, u + .25, 5.4, 17.8, 0, .18, trim, 'flr');
    }
  }
  belt(m, ring, -1, .3, .15, base); belt(m, ring, 4.8, 5.5, .45, trim); belt(m, ring, 13.8, 14.1, .15, trim); belt(m, ring, 17.8, 18.35, .65, trim); belt(m, ring, 22.4, 22.9, .5, trim);
  // 처마 밑 금빛 조명 띠.
  for (const e of edges(ring, 3)) if (e.nz > -.5) for (const y of [17.72, 22.32]) m.leaf(e.f, [[0, y, .3], [e.length, y, .3], [e.length, y + .09, .3], [0, y + .09, .3]], '#e7c978', gold);
  // 정면 가운데: 발코니 둘, 시계, 현관, 이름.
  const e = edges(ring).find(slant), f = e.f, c = e.length / 2;
  for (const [y, half] of [[13.9, 9.5], [18.3, 8]]) {
    m.slab(f, c - half, c + half, y - .35, y, 0, 1.15, trim, 'flrtu');
    balusters(m, f, c - half, c + half, y, 1.05, trim, { pitch: .42, w0: .85, w1: 1.15 });
    if (m.fine) for (let u = c - half + 1; u <= c + half - 1; u += 3.9) m.slab(f, u - .2, u + .2, y - 1, y - .35, 0, .7, trim, 'flru');
  }
  const circle = (r, w, color, n = m.fine ? 20 : 8) => m.leaf(f, Array.from({ length: n }, (_, i) => [c + Math.cos(i * 2 * Math.PI / n) * r, 9.8 + Math.sin(i * 2 * Math.PI / n) * r, w]), color, { rough: .4, metal: .2 });
  m.slab(f, c - 1.7, c + 1.7, 8.1, 11.5, 0, .45, trim, 'flrtu');
  circle(1.35, .47, '#2b2d2c'); circle(1.1, .49, '#ece8da');
  if (m.fine) for (const [a, l] of [[Math.PI / 2, .9], [-.4, .65]]) m.leaf(f, [[c - Math.sin(a) * .05, 9.8 + Math.cos(a) * .05, .52], [c + Math.sin(a) * .05, 9.8 - Math.cos(a) * .05, .52], [c + Math.cos(a) * l, 9.8 + Math.sin(a) * l, .52]], '#1d1f20', { rough: .5 });
  m.slab(f, c - 3, c + 3, 4.3, 4.75, 0, 2.2, trim, 'flrtu');
  if (m.fine) { letters(m, f, 'SHINSEGAE', c - 3.4, 23.9, -1.1, .95, '#d9c48a', { gap: .15, finish: gold }); letters(m, f, 'SHINSEGAE', c - 2.2, 5.75, .25, .6, '#2d2b26', { gap: .15 }); }
  // 물러앉은 꼭대기 층과 옥상.
  for (const t of edges(attic)) wall(m, t.f, 0, t.length, 22.4, 26.3, stone, holesAt(t.length > 4 ? spread(0, t.length, 3.2, .5) : [], [{ y0: 23.2, y1: 24.8, w: 1.5 }]), { depth: .2, seed: 41 + t.i });
  belt(m, attic, 26.3, 26.7, .25, trim);
  cover(m, ring, 22.45, '#8a8d86'); cover(m, attic, 26.35, '#6f8474');
  chillers(m, 18, 34, -34, -28, 26.35, 1.5); chillers(m, 38, 50, -22, -16, 26.35, 1.3);
  return m.build('Shinsegae Main Store');
}

// 정본: [3D 에셋 생성·적층·조립](../../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 탑의 정면 칸과 발코니, 문.
import { applied, arcade, jambs, mullions, opening, quatrefoil, stained, tracery } from '../gothic.js';
import { front } from '../mason.js';
import { portal } from './portal.js';
import { rose } from './rose.js';
import { foot } from './sizes.js';

export function towerFront(kit, s, X) {
  const { m, ashlar, trim, string, pane, lancet, bay, hole } = kit;
  // 정면 칸: 아래부터 문, 발코니 뒤 창, 장미창 달린 네 줄 창, 쌍창 두 층.
  const u = s * 12, [b0, b1] = X(8.5, 15.5), w = -1.4, upper = -1.75;
  bay(front, b0, b1, foot, 8.2, w, []);
  bay(front, b0, b1, 8.2, 20.2, w, [hole(u, 2.0, 9.9, 13.3, 2.8, .45)]);
  bay(front, b0, b1, 20.2, 34.1, w, [hole(u, 1.78, 20.8, 26.9, 3.1, .85)]);
  string(front, b0, b1, 8.4, w, .3); string(front, b0, b1, 20.7, w, .45, .42); string(front, b0, b1, 34.3, w, .5, .5);
  arcade(m, front, b0, b1, 33.8, .75, .68, w, w + .34, trim);
  lancet(front, u, 2.0, 9.9, 13.3, 2.8, w, { lights: 4, rows: 3, plain: true, tones: 'aisle', seed: 40 + s, pier: .45 });
  // 네 줄 창과 작은 장미창.
  if (!m.fine) pane(front, u, 1.78, 20.8, 26.9, 3.1, w, '#6f938f');
  else {
    const h = 1.78, y0 = 20.8, spring = 26.9, rise = 3.1, n = 6, g = w - .75, steps = [[.85, 0], [.62, -.06], [.56, -.3], [.34, -.36], [.28, -.6], [0, -.75]];
    jambs(m, front, { u, h, y0, spring, rise, n }, steps.map(([a, b]) => [a, w + b]), trim);
    const cols = [0, 1, 2, 3, 4, 5, 6].map(k => u - h + h * k / 3), rows = [0, 1, 2, 3, 4].map(k => y0 + (26.1 - y0) * k / 4);
    stained(m, front, opening(u, h, y0, spring, rise, n), g, cols, [...rows, 27.4, 28.6, 30], { tones: 'tower', seed: 50 + s });
    if (m.fine) {
      mullions(m, front, cols.slice(1, -1), y0, 26.1, rows.slice(1, -1), u - h, u + h, g, g + .24, .14, trim);
      tracery(m, front, u, h, 27.1, 0, { lights: 6, y: 26.0, top: [[u - h, 27.15], [u + h, 27.15]], finish: trim, w: g + .26, foil: 0, extra: [-1.19, 0, 1.19].map(c => quatrefoil(u + c, 26.8, .25, 3)) });
      rose(kit, u, 28.45, .98, g + .26, 12, 'small');
    }
  }
  for (const [y0, spring, rise, yb, yt, gable] of [[35.2, 42.4, 1.75, 34.1, 46.3, 0], [47.4, 54.3, 1.75, 46.3, 59.2, 1]]) {
    const us = [s * 10.35, s * 13.75];
    bay(front, b0, b1, yb, yt, upper, us.map(c => hole(c, .86, y0, spring, rise, .42)));
    for (const c of us) {
      lancet(front, c, .86, y0, spring, rise, upper, { rows: 5, reveal: .6, seed: Math.round(c * 7 + y0), pier: .42 });
      if (gable && m.fine) { const apex = spring + rise; m.plate(front, [[c - 1.35, apex - .9], [c, apex + .55], [c + 1.35, apex - .9], [c + 1.25, apex - .35], [c + .16, apex + 1.75], [c - .16, apex + 1.75], [c - 1.25, apex - .35]].reverse(), [], upper + .2, trim, { rim: .2 }); }
    }
    string(front, b0, b1, y0 - .1, upper, .5, .5);
    m.slab(front, u - .42, u + .42, yb, yt, upper, -1.2, ashlar, 'flr');
    if (m.fine) applied(m, front, u, .34, yb + .2, yt - 4.4, yt - 1.2, -1.2, -.85, trim);
  }
  string(front, b0, b1, 46.5, upper, .7, .5); string(front, b0, b1, 59.4, upper, 1.0, .5);

  // 발코니와 문간.
  const balcony = w + 1.15;
  for (const [a, b] of [[b0, u - 1.0], [u + 1.0, b1]]) {
    const count = 4, p = (b - a) / count;
    m.slab(front, a, b, 9.3, 9.75, w, balcony + .12, trim, 'ftu'); m.slab(front, a, b, 11.35, 11.6, balcony - .16, balcony + .04, trim, 'ftu');
    if (m.fine) {
      for (let k = 0; k <= count; k++) m.slab(front, a + p * k - .1, a + p * k + .1, 9.75, 13.1, balcony - .2, balcony, trim, 'flr');
      for (const y of [11.35, 13.6]) arcade(m, front, a, b, y, .45, p, balcony - .18, balcony, trim);
      for (let k = 0; k < count * 2; k++) m.sheet(front, [[a + p * k / 2, 14.05, balcony], [a + p * (k + 1) / 2, 14.05, balcony], [a + p * (k + .5) / 2, 14.6, balcony]], trim);
    } else m.slab(front, a, b, 9.75, 13.2, balcony - .2, balcony - .15, trim, 'f');
    m.slab(front, a, b, 13.6, 14.05, balcony - .3, balcony + .12, trim, 'ftu');
  }
  m.slab(front, b0, b1, 9.0, 9.3, w, balcony, trim, 'fu');
  portal(kit, u, w, 1.3, [[2.45, foot], [2.45, 4.8], [2.26, 6.4], [1.85, 7.8], [1.4, 9.1], [.85, 10.7], [.38, 12.1], [.16, 12.8]], { h: 1.55, spring: 5.3, rise: 2.7 }, [[u, 1.4]], 15.2, 60 + s);
}

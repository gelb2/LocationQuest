// 정본: [3D 에셋 생성·적층·조립](../../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 두 탑 사이 가운데 칸의 큰 창과 박공 문.
import { arcade, circle, jambs, mullions, opening, quatrefoil, stained, tracery } from '../gothic.js';
import { front } from '../mason.js';
import { portal } from './portal.js';
import { rose } from './rose.js';
import { foot } from './sizes.js';

export function center(kit) {
  const { m, trim, carved, string, pane, bay } = kit;
  const w = -1.8, great = { u: 0, h: 3.95, y0: 15.6, spring: 25.2, rise: 5.3 }, n = m.fine ? 9 : 3;
  bay(front, -6.8, 6.8, foot, 8.3, w, []);
  bay(front, -6.8, 6.8, 8.3, 34.1, w, [opening(0, great.h, great.y0, great.spring, great.rise, n, .95)]);
  string(front, -6.8, 6.8, 8.5, w, .3); string(front, -6.8, 6.8, 15.5, w, .75, .5); string(front, -6.8, 6.8, 34.3, w, .6, .55);
  arcade(m, front, -6.75, 6.75, 33.7, .8, .68, w, w + .36, trim);
  for (const x of [-6, -5.55, 5.55, 6]) if (m.fine) m.slab(front, x - .07, x + .07, 15.6, 32.8, w, w + .14, trim, 'flr');
  if (!m.fine) { pane(front, 0, 3.95, 15.6, 25.2, 5.3, w, '#3d88a2'); m.leaf(front, circle(0, 27.75, 2.15, 10).map(([a, b]) => [a, b, w + .08]), '#8a8464', { rough: .8 }); }
  else {
    const g = w - .95, steps = [[.95, .05], [.72, 0], [.66, -.3], [.42, -.36], [.36, -.66], [.1, -.72], [0, -.95]], { h, y0, spring, rise } = great;
    jambs(m, front, { ...great, n }, steps.map(([a, b]) => [a, w + b]), trim);
    const cols = Array.from({ length: 9 }, (_, i) => -h + h * i / 4), rows = Array.from({ length: 7 }, (_, i) => y0 + (24.2 - y0) * i / 6);
    // 아래는 꽃밭과 붉은 언덕, 위는 바다와 하늘, 가운데 노란 원, 장미창 옆은 꽃무늬다.
    stained(m, front, opening(0, h, y0, spring, rise, n), g, cols, [...rows, 25.4, 27, 28.6, 30.5], { tones: 'sea', split: [2, 3], seed: 3, pick: (x, y) => y > 25.5 ? 'flower' : y < 18.2 ? 'field' : Math.hypot(x, y - 20.6) < 1.1 ? 'aisle' : 'sea' });
    if (m.fine) {
      mullions(m, front, cols.slice(1, -1), y0, 24.2, rows.slice(1, -1), -h, h, g, g + .3, .16, trim);
      tracery(m, front, 0, h, 25.3, 0, { lights: 8, y: 23.95, top: [[-h, 25.3], [h, 25.3]], finish: trim, w: g + .34, foil: 0, extra: [-2.96, -.99, .99, 2.96].map(c => quatrefoil(c, 24.82, .36, 3)) });
      m.slab(front, -h, h, 25.3, 25.62, g, g + .5, trim, 'ftu');
      for (const s of [-1, 1]) { const path = Array.from({ length: 7 }, (_, i) => { const t = i / 6; return [s * (h - .1 - 2.15 * t), 25.6 + 1.5 * t * t + .35 * t]; }); for (const k of [0, .2]) m.band(front, path, g + .36, path.map(([a, b]) => [a, b + .2]), g + .36, trim); }
      rose(kit, 0, 27.75, 2.15, g + .36, 20, 'great');
    }
  }

  // 빈 아케이드와 네잎 띠, 박공 문 양옆의 돌판 무늬.
  const gable = [[4.25, foot], [4.25, 6.0], [4.08, 7.4], [3.65, 8.8], [2.95, 10.1], [2.15, 11.5], [1.3, 13.2], [.6, 15.0], [.24, 16.0]];
  const gableAt = y => { for (let i = 1; i < gable.length; i++) if (y <= gable[i][1]) { const [a, b] = [gable[i - 1], gable[i]]; return a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]); } return 0; };
  for (const s of [-1, 1]) {
    const X = (a, b) => s > 0 ? [a, b] : [-b, -a], g = w + .75, [a, b] = X(1.9, 6.8);
    m.slab(front, ...X(3.2, 6.8), 8.3, 8.6, w, g + .1, trim, 'ft');
    m.slab(front, a, b, 12.45, 12.75, w, g + .08, trim, 'ftu'); m.slab(front, a, b, 13.95, 14.25, w, g + .14, trim, 'ftu');
    if (!m.fine) { m.slab(front, a, b, 12.7, 14, w, g, trim, 'f'); continue; }
    const pitch = .61;
    m.plate(front, [[a, 12.7], [b, 12.7], [b, 13.98], [a, 13.98]], Array.from({ length: 6 }, (_, i) => quatrefoil(s * (2.5 + i * .76), 13.34, .33, 3)), g, trim, { depth: .25 });
    for (let x = 6.55; x > 2; x -= pitch) {
      let y0 = 8.6; while (y0 < 12.4 && gableAt(y0) > x - .15) y0 += .2;
      if (y0 < 12) m.slab(front, s * x - .09, s * x + .09, y0, 12.45, g - .2, g, trim, 'flr');
    }
    arcade(m, front, ...X(2.3, 6.6), 12.5, .5, pitch, g - .16, g - .02, trim);
    for (let x = 2; x < 6.6; x += .42) m.sheet(front, [[s * (x + .21) - .21, 14.25, g], [s * (x + .21) + .21, 14.25, g], [s * (x + .21), 14.95, g]], trim);
    // 돌판과 세로 살이 엇갈린 벽.
    for (const x of [4.75, 5.05, 5.65, 5.95, 6.5]) m.slab(front, s * x - .06, s * x + .06, 0, 8, w, w + .22, trim, 'flr');
    for (let y = .3; y < 7.8; y += .62) for (const [p, q] of [[5.1, 5.6], [6.0, 6.45]]) m.slab(front, ...X(p, q), y, y + .34, w, w + .14, carved, 'ft');
  }
  portal(kit, 0, w, 1.75, gable, { h: 3.0, spring: 5.6, rise: 4.1 }, [[-1.9, 1.1], [1.9, 1.1]], 18.2, 70);
}

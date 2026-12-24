// 정본: [3D 에셋 생성·적층·조립](../../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 평화의전당의 마감과 창, 벽 한 칸. 부위마다 이 도구로 짓는다.
import { arc, jambs, mullions, opening, stained, tracery } from '../gothic.js';
import { masonry } from '../masonry.js';

export function hallKit(m) {
  const ashlar = m.finish('stucco-line', '#b8ac9c', .35, 1), rough = m.finish('stone-large', '#b1a594', .6, 1), trim = m.finish('stucco', '#b9ad9d', .35, .95);
  const carved = m.finish('stucco', '#bdb2a2', .3, .8), dark = m.finish('stucco', '#4a463f', .2, .3), roofing = m.finish('metal-roof', '#70827d', .5, .5), paving = m.finish('stone-large', '#b4b0a8', .3, .4), treads = m.finish('stucco', '#b3afa6', .3, .08);
  const frame = { rough: .5, metal: .2 };

  const { stack, string, rail } = masonry(m, { body: ashlar, trim });

  /** 멀리서 보는 창: 벽 앞의 색유리 한 장. */
  const pane = (f, u, h, y0, spring, rise, w, color) => m.leaf(f, opening(u, h, y0, spring, rise, 2).map(([a, b]) => [a, b, w + .04]), color, { rough: .2, metal: .2, glow: .5 });
  /** 창 하나: 쇠시리 창틀, 색유리, 살, 돌 장식판. */
  const lancet = (f, u, h, y0, spring, rise, w, { lights = 2, rows = 5, reveal = .5, tones = 'tower', plain = false, split = [1, 2], foil = h * .42, seed = 1, pier = .34, n } = {}) => {
    n ??= m.fine ? 5 : 2;
    if (!m.fine) return pane(f, u, h, y0, spring, rise, w, tones === 'sea' ? '#4d8ba3' : tones === 'shade' ? '#2c3a40' : tones === 'aisle' ? '#4c6a78' : '#6f938f');
    const steps = [[pier, 0], [pier * .62, -.06], [pier * .55, -reveal * .45], [pier * .12, -reveal * .55], [0, -reveal]];
    jambs(m, f, { u, h, y0, spring, rise, n }, steps.map(([a, b]) => [a, w + b]), trim);
    const sill = [[u - h - pier, y0, w + .1], [u + h + pier, y0, w + .1], [u + h, y0 + .22, w - reveal], [u - h, y0 + .22, w - reveal]];
    m.sheet(f, sill, trim, [0, 1, .4]);
    const inside = opening(u, h, y0, spring, rise, n), cols = Array.from({ length: lights + 1 }, (_, i) => u - h + 2 * h * i / lights), top = spring + rise, ys = Array.from({ length: rows + 1 }, (_, i) => y0 + (spring - y0) * i / rows);
    stained(m, f, inside, w - reveal, cols, [...ys, (spring + top) / 2, top], { tones, seed, split: tones === 'shade' ? [1, 1] : plain ? [2, 3] : split });
    const bar = plain ? .09 : .13;
    const came = (a, b, c, d) => m.leaf(f, [[a, c, w - reveal + .06], [b, c, w - reveal + .06], [b, d, w - reveal + .06], [a, d, w - reveal + .06]], '#3a2b27', frame);
    if (plain) for (const x of cols.slice(1, -1)) came(x - bar / 2, x + bar / 2, y0, spring + rise * .6);
    else mullions(m, f, cols.slice(1, -1), y0, spring, [], u - h, u + h, w - reveal, w - reveal + .2, bar, trim);
    if (plain && tones !== 'shade') for (const k of [-1, 1]) { // 가운데 살에서 양쪽으로 휘어 만나는 살
      const curve = arc(u + k * h * .5, h * .5, spring, rise * .62, 3); m.band(f, curve, w - reveal + .07, curve.map(([a, b]) => [a, b + .1]), w - reveal + .07, dark);
    }
    for (const y of ys.slice(1)) came(u - h, u + h, y - .05, y + .05);
    if (!plain) tracery(m, f, u, h, spring, rise, { lights, y: spring - .1, finish: trim, w: w - reveal + .22, depth: .18, foil, n });
  };
  /** 개구부를 뚫은 벽 한 칸. */
  const bay = (f, u0, u1, y0, y1, w, holes, finish = rough) => m.plate(f, [[u0, y0], [u1, y0], [u1, y1], [u0, y1]], m.fine ? holes : [], w, finish, { eaves: y1 });
  const hole = (u, h, y0, spring, rise, pier = .34, n = m.fine ? 5 : 2) => opening(u, h, y0, spring, rise, n, pier);
  /** 벽에 새긴 창 없는 아치. */
  function blindWindow(f, u, h, y0, spring, rise) {
    if (!m.fine) return;
    jambs(m, f, { u, h, y0, spring, rise, n: 3 }, [[.3, .04], [.1, .2], [0, .04]], trim);
  }
  return { m, ashlar, rough, trim, carved, dark, roofing, paving, treads, frame, stack, string, rail, pane, lancet, bay, hole, blindWindow };
}

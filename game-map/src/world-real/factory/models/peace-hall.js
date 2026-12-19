// 정본: [3D 에셋 생성·적층·조립](../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 경희대학교 평화의전당(1999). 치수는 정면 사진 94aa6732(정면 폭 45.0m를 1,000화소로 읽음), 근접 사진 c0fd2c82·5872567a, 왼쪽 앞 사진 76fecdae,
// 항공 사진(한 화소 0.24m)에서 쟀다. 뒤쪽(무대 북벽)은 사진이 없어 항공 사진의 윤곽과 앞쪽 벽의 마감으로 만들었다.
// 높이 0은 정면 문턱이고 광장은 그보다 1.9m 낮다.
import { Mason, face, front } from './mason.js';
import { grow, masonry } from './masonry.js';
import { applied, arc, arcade, circle, jambs, mullions, opening, panelled, quatrefoil, stained, tracery } from './gothic.js';

export const podium = 1.9;
const foot = -podium - 4;
// 줄띠의 높이(문턱에서 미터).
const levels = [foot, 8.2, 14.1, 19.5, 29.2, 34.1, 46.3, 59.2], wingLevels = [foot, 8.2, 14.1, 19.5, 28.9];
const set = i => .24 * Math.min(i, 6);

export function peaceHall(lib, place = {}) {
  const m = new Mason(lib, { ...place, at: [place.at?.[0] ?? 0, (place.at?.[1] ?? 0) + podium, place.at?.[2] ?? 0] });
  const ashlar = m.finish('stucco-line', '#b5b1aa', .3, .8), rough = m.finish('stone-rough', '#a9a59d', .6, 1), trim = m.finish('stucco', '#b7b3ab', .3, .7);
  const carved = m.finish('stucco', '#bab6ae', .3, .7), dark = m.finish('stucco', '#4a463f', .2, .3), roofing = m.finish('metal-roof', '#70827d', .5, .5), paving = m.finish('stone-large', '#b4b0a8', .3, .4), treads = m.finish('stucco', '#b3afa6', .3, .08);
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

  // ---- 쌍탑 ----
  for (const s of [-1, 1]) {
    const X = (a, b) => s > 0 ? [a, b] : [-b, -a], o = s > 0 ? 'r' : 'l', i_ = s > 0 ? 'l' : 'r', outerX = i => 22.5 - set(i);
    const shaftA = i => [...X(20.35, outerX(i)), -3.7, -set(i)], shaftC = i => [...X(15.45, 16.95), -2.6, -set(i)], shaftD = i => [...X(6.75, 8.6), -3, -set(i)];
    stack(shaftA, levels, 'f' + o + i_ + 'b'); stack(shaftC, levels, 'flr'); stack(shaftD, levels, 'flr');
    // 여덟모 모서리 기둥.
    for (let i = 0; i < 7; i++) {
      const ring = (r, y) => circle(s * 18.65, -1.15 - set(i), r, 8, Math.PI / 8).map(([x, z]) => [x, y, z]), y0 = levels[i], y1 = levels[i + 1];
      const tube = (r0, a, r1, b, finish, eaves) => { const p = ring(r0, a), q = ring(r1, b); for (let k = 0; k < 8; k++) { const t = (k + 1) * Math.PI / 4; if (Math.sin(t) > -.1) m.poly([p[k], p[(k + 1) % 8], q[(k + 1) % 8], q[k]], finish, [Math.cos(t), .1, Math.sin(t)], { eaves }); } };
      tube(1.42, y0, 1.42, y1 - .42, ashlar, y1); if (m.fine) tube(1.58, y1 - .42, 1.58, y1 - .18, trim); tube(1.58, y1 - (m.fine ? .18 : .42), 1.3, y1 + .12, trim);
      if (m.fine) m.poly(ring(1.58, y1 - .42), trim, [0, -1, 0], { shade: .7 });
    }
    const fu = (a, b) => X(a, b); // 정면 좌표의 u는 모형의 x와 같다.
    for (let i = 0; i < 7; i++) {
      const y0 = levels[i], y1 = levels[i + 1], [a, b] = fu(15.6, 20.6), z = -.85 - set(i);
      m.slab(front, a, b, y0, y1, z - 1, z, rough, 'f');
      if (!m.fine) continue;
      const plain = i < 5;
      for (const [p, q, w] of [[20.35, outerX(i), -set(i)], [15.45, 16.95, -set(i)], [6.75, 8.6, -set(i)]]) {
        const [u0, u1] = fu(p, q), mid = (u0 + u1) / 2, half = (u1 - u0) / 2;
        if (plain) { panelled(m, front, u0 + .1, u1 - .1, y1 - .55, w, trim); continue; }
        // 위 두 층의 기둥에는 첨탑이 붙는다: 아래는 둘, 위는 하나.
        const hgt = y1 - y0;
        for (const k of [-1, 1]) applied(m, front, mid + k * half * .52, half * .4, y0 + .12, y0 + hgt * .27, y0 + hgt * .5, w, w + .55, trim);
        applied(m, front, mid, half * .62, y0 + hgt * .2, y0 + hgt * .64, y0 + hgt * .92, w, w + .34, trim);
      }
      const side = face(s * outerX(i), 0, s, 0), [u0, u1] = s > 0 ? [0.1 + set(i), 3.6] : [-3.6, -.1 - set(i)];
      if (plain) { const c = (u0 + u1) / 2; panelled(m, side, u0 + .1, c - .1, y1 - .55, 0, trim); panelled(m, side, c + .1, u1 - .1, y1 - .55, 0, trim); }
      else for (const c of [u0 + (u1 - u0) * .25, u0 + (u1 - u0) * .75]) { const h = y1 - y0; applied(m, side, c, .58, y0 + .12, y0 + h * .56, y0 + h * .88, 0, .42, trim); }
    }

    // 정면 칸: 아래부터 문, 발코니 뒤 창, 장미창 달린 네 줄 창, 쌍창 두 층.
    const u = s * 12, [b0, b1] = fu(8.5, 15.5), w = -1.4, upper = -1.75;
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
      const cols = [0, 1, 2, 3, 4].map(k => u - h + h * k / 2), rows = [0, 1, 2, 3, 4].map(k => y0 + (26.1 - y0) * k / 4);
      stained(m, front, opening(u, h, y0, spring, rise, n), g, cols, [...rows, 27.4, 28.6, 30], { tones: 'tower', seed: 50 + s });
      if (m.fine) {
        mullions(m, front, cols.slice(1, -1), y0, 26.1, rows.slice(1, -1), u - h, u + h, g, g + .24, .14, trim);
        tracery(m, front, u, h, 27.1, 0, { lights: 4, y: 26.0, top: [[u - h, 27.15], [u + h, 27.15]], finish: trim, w: g + .26, foil: 0, extra: [u - .89, u + .89].map(c => quatrefoil(c, 26.85, .24, 3)) });
        rose(u, 28.45, .98, g + .26, 12, 'small');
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
    portal(u, w, 1.3, [[2.45, foot], [2.45, 4.8], [2.26, 6.4], [1.85, 7.8], [1.4, 9.1], [.85, 10.7], [.38, 12.1], [.16, 12.8]], { h: 1.55, spring: 5.3, rise: 2.7 }, [[u, 1.4]], 15.2, 60 + s);

    // 바깥 옆면: 좁은 창이 있는 물러난 벽과 뒤 모서리 탑.
    const side = face(s * 19.9, 0, s, 0), U = z => s > 0 ? -z : z, [c0, c1] = [U(-3.6), U(-10.5)].sort((a, b) => a - b), cu = (c0 + c1) / 2;
    const openings = [[8.2, .3, 4.2, 1.1], [19.5, 9.4, 15.6, 1.3], [34.1, 20.9, 26.3, 1.3], [46.3, 35.4, 42.6, 1.5], [59.2, 47.6, 54.4, 1.5]];
    let low = foot;
    for (const [top, y0, spring, rise] of openings) {
      bay(side, c0, c1, low, top, 0, [hole(cu, 1.0, y0, spring, rise, .36)]);
      lancet(side, cu, 1.0, y0, spring, rise, 0, { rows: 6, plain: true, tones: 'aisle', seed: Math.round(y0 * 3) + s, pier: .36, reveal: .45, split: [2, 3] });
      string(side, c0, c1, top + .1, 0, .2); low = top;
    }
    stack(i => [...X(19.6, 22.75 - set(i) * .5), -13.6, -10.4], levels, 'fb' + o);
    // 안쪽 옆면(가운데 박공 위)과 뒷면.
    const inner = face(s * 7.1, 0, -s, 0), V = z => s > 0 ? z : -z, back = face(0, -12.1, 0, -1);
    for (const [yb, yt, y0, spring] of [[34.1, 46.3, 35.2, 42.4], [46.3, 59.2, 47.4, 54.3]]) {
      const [i0, i1] = [V(-2.9), V(-10.6)].sort((a, b) => a - b), q = [i0 + (i1 - i0) * .27, i0 + (i1 - i0) * .73];
      bay(inner, i0, i1, yb, yt, 0, q.map(c => hole(c, .7, y0, spring, 1.5, .32)));
      for (const c of q) lancet(inner, c, .7, y0, spring, 1.5, 0, { rows: 5, seed: Math.round(c * 5 + y0), pier: .32, plain: yb < 40 });
      const mid = (i0 + i1) / 2; m.slab(inner, mid - .45, mid + .45, yb, yt, 0, .4, ashlar, 'flr');
      string(inner, i0, i1, yt + .1, 0, .3);
      const [k0, k1] = X(8.6, 19.6).map(x => -x).sort((a, b) => a - b), r = [k0 + (k1 - k0) * .3, k0 + (k1 - k0) * .7];
      bay(back, k0, k1, yb, yt, 0, yb > 40 ? r.map(c => hole(c, .86, y0, spring, 1.7, .34)) : []);
      if (yb > 40) for (const c of r) lancet(back, c, .86, y0, spring, 1.7, 0, { rows: 5, seed: Math.round(c * 3 + y0), plain: true, tones: 'shade' });
      string(back, k0, k1, yt + .1, 0, .3);
    }
    stack(i => [...X(6.75, 8.6), -12.3, -10.5], levels, 'fb' + i_ + o, ashlar, 5);

    // 총안 난간: 모서리와 가운데의 높은 기둥 사이에 네잎 구멍을 뚫은 판.
    const top = 59.25, k = set(6), cap = (x0, x1, z0, z1, h) => { const r = [...X(x0, x1), z0, z1]; m.block(r, top, r, top + h - .3, ashlar, 'fblru'); m.block(grow(r, .17), top + h - .3, grow(r, .17), top + h, trim, 'fblrtu'); };
    cap(20.35, outerX(6), -3.1, -k, 3.1); cap(17.25, 20.05, -2.6 - k * .2, -k + .3, 3.45); cap(15.45, 16.95, -1.7, -k, 3.15); cap(6.75, 8.6, -2.6, -k, 3.15);
    cap(11.35, 12.65, -k - 1.1, -k - .05, 3.1); cap(19.55, 22.05, -13.6, -10.5, 3.6); cap(6.75, 8.6, -12.3, -10.5, 3.15); cap(11.35, 12.65, -12.3, -11.5, 3.1); cap(15.4, 16.9, -12.3, -11.5, 3.1);
    const pierced = (f, a, b) => {
      const c = (a + b) / 2, h = Math.min(.62, (b - a) * .22), L = top + 1.65, T = top + 2.55, holes = m.fine ? [quatrefoil(c, top + .5, .36, 3), quatrefoil((a + c - h) / 2 - .08, top + .5, .32, 3), quatrefoil((b + c + h) / 2 + .08, top + .5, .32, 3), quatrefoil((a + c - h) / 2 - .08, top + 1.22, .28, 2, 3, Math.PI / 2), quatrefoil((b + c + h) / 2 + .08, top + 1.22, .28, 2, 3, Math.PI / 2), [[c - .3, top + 1.15], [c + .3, top + 1.15], [c + .3, top + 1.75], [c, top + 2.3], [c - .3, top + 1.75]]] : [];
      m.plate(f, [[a, top - .1], [b, top - .1], [b, L], [c + h, L], [c + h, T], [c - h, T], [c - h, L], [a, L]], holes, 0, trim, { depth: .3, rim: .3, back: true });
    };
    const fr = face(0, -k - .35, 0, 1), ou = face(s * (outerX(6) - .6), 0, s, 0), inn = face(s * 7.2, 0, -s, 0);
    for (const [a, b] of [[8.6, 11.35], [12.65, 15.45]]) { const [p, q] = X(a, b); pierced(fr, p, q); const [p2, q2] = [-q, -p]; pierced(face(0, -11.8, 0, -1), p2, q2); }
    const cut = (f, map, a, b) => { const [p, q] = [map(a), map(b)].sort((x, y) => x - y); pierced(f, p, q); };
    cut(ou, U, -3.1, -6.8); cut(ou, U, -6.8, -10.5); cut(inn, V, -2.6, -6.5); cut(inn, V, -6.5, -10.5);
    const deck = [...X(7, outerX(6) - .4), -12, -k - .4];
    m.block(deck, 59, deck, 59.1, paving, 't');
  }

  // ---- 가운데 칸 ----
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
      rose(0, 27.75, 2.15, g + .36, 20, 'great');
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
  portal(0, w, 1.75, gable, { h: 3.0, spring: 5.6, rise: 4.1 }, [[-1.9, 1.1], [1.9, 1.1]], 18.2, 70);

  // 처마 위 다락과 박공.
  const z = -1.9, lights = [[-4.35], [-2.65], [0], [2.65], [4.35]].map(([u]) => [u, .58, 34.7, 36.1, .95]);
  bay(front, -6.8, 6.8, 34.1, 37.8, z, lights.map(([u, h, a, b, r]) => hole(u, h, a, b, r, .16, m.fine ? 4 : 2)), ashlar);
  for (const [u, h, a, b, r] of lights) lancet(front, u, h, a, b, r, z, { rows: 2, reveal: .35, seed: 80 + Math.round(u), pier: .16, foil: .27, n: m.fine ? 4 : 2, tones: 'sea' });
  string(front, -6.8, 6.8, 37.95, z, .35, .35);
  const rake = [[-5.9, 37.8], [5.9, 37.8], [5.9, 39.2], [0, 47.4], [-5.9, 39.2]], slim = m.fine ? 4 : 2;
  const blind = [[-2.75, .72, 38.4, 40.4, 1.2], [2.75, .72, 38.4, 40.4, 1.2], [0, .62, 38.4, 40.7, 1.2], [0, .42, 42.7, 43.9, .9]];
  m.plate(front, rake, [...blind.map(([u, h, a, b, r]) => opening(u, h, a, b, r, slim)), ...(m.fine ? [-4.5, 4.5].map(u => quatrefoil(u, 39.0, .66, 3)) : [])], z, ashlar, { depth: .4, eaves: 47 });
  m.slab(front, -5.6, 5.6, 38, 41.5, z - 1, z - .42, carved, 'f'); m.slab(front, -1, 1, 41.5, 45, z - 1, z - .42, carved, 'f');
  stained(m, front, opening(0, .62, 38.4, 40.7, 1.2, slim), z - .36, [-.62, 0, .62], [38.4, 39.2, 40, 40.8, 41.9], { tones: 'sea', seed: 88 });
  if (m.fine) for (const [u, h, a, b, r] of blind) { mullions(m, front, [u], a, b, [], u - h, u + h, z - .4, z - .16, .12, trim); tracery(m, front, u, h, b, r, { y: b - .1, finish: trim, w: z - .12, depth: .18, foil: h * .4, n: slim }); }
  // 박공의 기운 갓돌과 돌기.
  for (const s of [-1, 1]) {
    const dir = [5.9 / Math.hypot(5.9, 8.2), 8.2 / Math.hypot(5.9, 8.2)], nrm = [dir[1], dir[0]], p = (t, k) => [s * (5.9 - 5.9 * t + nrm[0] * k), 39.2 + 8.2 * t + nrm[1] * k];
    for (const [k0, k1, out] of [[-.55, -.25, .12], [-.25, .12, .34], [.12, .4, .2]]) {
      m.sheet(front, [[...p(0, k0), z + out], [...p(1, k0), z + out], [...p(1, k1), z + out], [...p(0, k1), z + out]], trim);
      m.sheet(front, [[...p(0, k1), z - .5], [...p(1, k1), z - .5], [...p(1, k1), z + out], [...p(0, k1), z + out]], trim, [s * nrm[0], nrm[1], 0]);
      m.sheet(front, [[...p(0, k0), z], [...p(1, k0), z], [...p(1, k0), z + out], [...p(0, k0), z + out]], trim, [-s * nrm[0], -nrm[1], 0]);
    }
    if (m.fine) for (let i = 1; i < 12; i++) { const t = i / 12, [u, y] = p(t, .4); m.spire([u, y - .05, z], .12, .42, carved, { crockets: 0 }); }
    const post = (u, half, y0, y1, tip, zz = z, d = .3) => { m.box(u - half, u + half, y0, y1, zz - half, zz + d + half * .6, ashlar, 'flrb'); m.box(u - half - .08, u + half + .08, y1 - .22, y1, zz - half - .08, zz + d + half * .6 + .08, trim, 'flrbu'); m.spire([u, y1, zz + d / 2], half * 1.05, tip - y1, carved, { crockets: 4 }); };
    post(s * 1.25, .36, 34.2, 47.2, 50.7); post(s * 3.75, .3, 42.0, 44.6, 47.3, z - .2); post(s * 6.15, .34, 34.2, 40.6, 43.6, z - .1);
    post(s * 2.6, .24, 43.4, 45.4, 47.4, z - 1.2);
  }
  m.box(-.9, .9, 44.8, 48.3, z - 1.5, z + .15, ashlar, 'flrb'); m.spire([0, 48.3, z - .7], 1.05, 4.2, carved, { crockets: 6, sides: 8, turn: Math.PI / 8 });
  if (m.fine) for (const [y, h] of [[45.2, .6], [46.1, .5], [47, .42]]) m.sheet(front, [[-h, y, z + .2], [h, y, z + .2], [0, y + h * 1.5, z + .2]], carved);
  // 박공 뒤의 가파른 지붕과 뒤 난간.
  for (const s of [-1, 1]) m.poly([[s * 6.9, 37.8, z - .5], [0, 47.0, z - .5], [0, 47.0, -11.3], [s * 6.9, 37.8, -11.3]], roofing, [s, 1, 0]);
  m.plate(face(0, -11.3, 0, -1), [[-6.9, 34], [6.9, 34], [6.9, 38.2], [0, 47.6], [-6.9, 38.2]], [], 0, rough, { rim: .4 });

  // ---- 옆 날개와 객석 ----
  for (const s of [-1, 1]) wing(s);
  const ridge = 36.6, eave = 31.2, half = 24, far = -63.5;
  for (const s of [-1, 1]) m.poly([[s * half, eave, -12.2], [0, ridge, -12.2], [0, ridge, far], [s * half, eave, far]], roofing, [s, 1, 0], { eaves: ridge });
  for (const s of [-1, 1]) m.plate(face(0, -12.2, 0, 1), s > 0 ? [[6.8, 29], [24, 29], [24, eave], [6.8, ridge - 1.5]] : [[-24, 29], [-6.8, 29], [-6.8, ridge - 1.5], [-24, eave]], [], 0, rough);

  // ---- 무대 쪽 ----
  const west = -75.4, east = -81.0, back = x => west + (east - west) * (x + 21) / 42.5, low = 32;
  m.poly([[-half, eave, far], [0, ridge, far], [21.5, low, back(21.5)], [-21, low, back(-21)]], roofing, [0, 1, -.2]);
  m.poly([[0, ridge, far], [half, eave, far], [21.5, low, back(21.5)]], roofing, [0, 1, -.2]);
  {
    const dx = 42.5, dz = east - west, L = Math.hypot(dx, dz), f = face(.25, back(.25), dz / L, -dx / L);
    const a = -L / 2, count = 7, p = L / count;
    for (let i = 0; i < 4; i++) bay(f, a, -a, wingLevels[i], wingLevels[i + 1], 0, []);
    bay(f, a, -a, 28.9, 32.6, 0, []); for (const y of [...wingLevels.slice(1), 32.7]) string(f, a, -a, y, 0, .3);
    for (let i = 0; i <= count; i++) {
      const u = a + p * i;
      for (let k = 0; k < 4; k++) m.slab(f, u - .7, u + .7, wingLevels[k], wingLevels[k + 1], 0, 1 - k * .18, ashlar, 'flrt');
      m.slab(f, u - .5, u + .5, 28.9, 33.8, -.4, .35, ashlar, 'flrt'); const c = m.on(f, u, 33.8, 0); m.spire(c, .42, 1.6, carved, { crockets: 2 });
      if (i < count) for (const [y0, sp] of [[9.6, 15.8], [20.7, 25.6]]) blindWindow(f, u + p / 2, 1, y0, sp, 1.6);
    }
  }
  // 어긋난 뒷벽의 옆면.
  m.box(21.4, 21.5, foot, 32.6, east, -74.9, rough, 'r'); m.box(-21, -20.9, foot, 32.6, west - .2, west + .4, rough, 'l');
  for (const s of [-1, 1]) stage(s);

  terrace();
  return m.build('Peace Hall');

  /** 벽에 새긴 창 없는 아치. */
  function blindWindow(f, u, h, y0, spring, rise) {
    if (!m.fine) return;
    jambs(m, f, { u, h, y0, spring, rise, n: 3 }, [[.3, .04], [.1, .2], [0, .04]], trim);
  }

  /** 장미창: 테두리 고리, 꽃잎 살, 안쪽 고리와 살, 가운데 네잎. */
  function rose(u, y, R, w, petals, size) {
    const big = size === 'great', seg = big ? 40 : 20, ring = (a, b, out) => { const p = [...circle(u, y, a, seg), [u + a, y]], q = [...circle(u, y, b, seg), [u + b, y]]; m.band(front, p, w + out, q, w + out, carved); m.edge(front, q, w + out, w - .12, carved, false, true); };
    ring(R, R * .87, .06); ring(R * .56, R * .48, .05); if (big) ring(R * .22, R * .15, .05);
    const spoke = (r0, r1, count, half, turn) => { for (let i = 0; i < count; i++) { const a = turn + i * 2 * Math.PI / count, c = Math.cos(a), s = Math.sin(a), at = (r, k) => [u + c * r - s * k, y + s * r + c * k, w + .03]; m.sheet(front, [at(r0, -half), at(r1, -half), at(r1, half), at(r0, half)], carved); } };
    spoke(R * .56, R * .87, petals, R * .022, 0); spoke(R * (big ? .22 : .08), R * .48, big ? 16 : 8, R * .025, .1);
    // 꽃잎 머리의 둥근 장식: 살 사이마다 바깥 고리에서 안으로 나온 삼각 돌기.
    for (let i = 0; i < petals; i++) for (const k of [0, 1]) {
      const a = (i + k) * 2 * Math.PI / petals, b = (i + .5) * 2 * Math.PI / petals, at = (r, t) => [u + Math.cos(t) * r, y + Math.sin(t) * r, w + .04];
      m.sheet(front, [at(R * .88, a), at(R * .88, b), at(R * .72, a)], carved);
    }
    // 장미 뒤의 어두운 황록 유리.
    const disc = circle(u, y, R, seg), tone = ['#5c5a34', '#4a5236', '#6d6638', '#40493a'];
    disc.forEach((p, i) => { const q = disc[(i + 1) % seg]; m.leaf(front, [[u, y, w - .13], [...p, w - .13], [...q, w - .13]], tone[i % 4], { rough: .2, metal: .15, glow: .5 }); });
    if (big) m.plate(front, circle(u, y, R * .17, 12), [quatrefoil(u, y, R * .12, 2)], w + .07, carved);
  }

  /** 박공 문: 오목하게 퍼진 박공판, 쇠시리 아치, 부조, 문. w는 벽면, out은 벽에서 나온 거리. half = 오른쪽 절반의 외곽. */
  function portal(u, w, out, half, { h, spring, rise }, doors, tip, seed) {
    // 박공판은 아치 자리가 뚫려 있고, 쇠시리를 따라 안으로 접혀 문과 부조가 벽 가까이 들어간다.
    const F = w + out, n = m.fine ? 6 : 3, deep = out - .18, jamb = [.5, 0];
    const outer = [...half.map(([x, y]) => [u - x, y]), ...half.toReversed().map(([x, y]) => [u + x, y])], inner = opening(u, h, foot, spring, rise, n, jamb[0]);
    m.plate(front, [...outer, ...inner.toReversed()], [], F, carved, { eaves: half.at(-1)[1] }); m.edge(front, outer, F, w, carved, false, false);
    const steps = m.fine ? [jamb, [.44, .1], [.3, .1], [.26, -deep * .35], [.16, -deep * .35], [.12, -deep * .7], [.02, -deep * .7], [0, -deep]] : [jamb, [0, -deep]];
    jambs(m, front, { u, h, y0: foot, spring, rise, n }, steps.map(([a, b]) => [a, F + b]), trim);
    const lintel = doors.length > 1 ? 5.5 : 5.2, recess = F - deep;
    // 부조: 높이가 있는 면. 사진의 성화대와 월계관, 인물을 덩어리로 옮겼다.
    if (m.fine) relief(u, h, lintel + .1, spring, rise, recess, seed, doors.length > 1);
    m.plate(front, [[u - h + .02, lintel - .35], [u + h - .02, lintel - .35], [u + h - .02, lintel + .1], [u - h + .02, lintel + .1]], [], recess + .22, trim, { rim: .22 });
    m.slab(front, u - h, u + h, foot, lintel - .3, w, recess, dark, 'f');
    for (const [c, k] of doors) {
      const y1 = lintel - .4, g = recess + .01;
      m.slab(front, c - k - .2, c - k, 0, y1, g, g + .14, trim, 'flr'); m.slab(front, c + k, c + k + .2, 0, y1, g, g + .14, trim, 'flr');
      for (const s of [-1, 1]) {
        m.bar(front, c + s * k / 2, 1.85, g + .03, [k - .05, 3.6, .07], '#63432f', { rough: .48, metal: .25 });
        if (m.fine) { for (const y of [1.0, 2.6]) m.bar(front, c + s * k / 2, y, g + .075, [k * .66, 1.15, .03], '#724e37', { rough: .46, metal: .25 }); m.bar(front, c + s * .12, 1.6, g + .12, [.05, .9, .05], '#c9a05a', { rough: .3, metal: .8 }); }
      }
      m.bar(front, c, 3.72, g + .05, [2 * k, .12, .1], '#6b4632', { rough: .45, metal: .3 });
      stained(m, front, [[c - k, 3.78], [c - k, y1 - .05], [c + k, y1 - .05], [c + k, 3.78]], g + .03, [-1, -.5, 0, .5, 1].map(t => c + k * t), [3.78, 4.1, 4.45, y1 - .05], { tones: 'sea', seed: seed + c });
    }
    if (doors.length > 1) { m.slab(front, u - .45, u + .45, foot, lintel - .3, recess, F - .3, trim, 'flr'); for (const x of m.fine ? [-.28, 0, .28] : []) m.slab(front, u + x - .08, u + x + .08, 0, lintel - .45, F - .3, F - .19, carved, 'flr'); }
    // 박공 가장자리의 쇠시리와 꼭대기 장식.
    for (const s of [-1, 1]) {
      const path = half.slice(1).map(([x, y]) => [u + s * x, y]), shift = path.map(([x, y]) => [x - s * .26, y - .12]);
      m.band(front, path, F + .16, shift, F + .16, trim); m.edge(front, path, F + .16, F - .1, trim, false, false); m.edge(front, shift, F + .16, F, trim, false, true);
    }
    const peak = half.at(-1)[1];
    m.slab(front, u - .2, u + .2, peak - .6, tip - .9, F - .35, F + .1, trim, 'flr'); m.slab(front, u - .34, u + .34, tip - 1.5, tip - 1.2, F - .5, F + .25, trim, 'flrtu');
    m.spire([u, tip - .9, F - .1], .24, .9, carved, { crockets: 0 });
    if (m.fine) m.plate(front, quatrefoil(u, half.at(-3)[1] - .2, Math.min(.75, half.at(-3)[0] * .5), 3), [], F + .14, carved, { rim: .14 });
  }

  /** 문 위 부조. 바탕의 빛살, 불꽃 오른 성화대, 왼쪽 월계관, 오른쪽 인물과 책. 높이는 사진 c0fd2c82의 덩어리를 옮긴 것이다. */
  function relief(u, h, y0, spring, rise, w, seed, large) {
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
    m.parts.skin(grid, '#b2ada4', { rough: .85 });
    void seed;
  }

  /** 앞에서 탑 옆으로 나온 낮은 날개와 옆벽 열 칸. */
  function wing(s) {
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
      m.parts.skin(grid, '#b4afa6', { rough: .85 }); }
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

  /** 무대 양옆의 박공 지붕 덩어리. 지붕마루는 동서 방향이다. 항공 사진의 자리: 서쪽 x -34.7~-21, z -63.6~-76, 동쪽 x 21.3~33.6, z -62.8~-75. */
  function stage(s) {
    const [x0, x1, z0, z1] = s < 0 ? [21, 34.3, -76, -63.6] : [21.3, 33.6, -75, -62.9], X = (a, b) => s > 0 ? [a, b] : [-b, -a], o = s > 0 ? 'r' : 'l', eave = 34.2, ridge = 41.6, zm = (z0 + z1) / 2;
    const ys = [foot, 8.2, 14.1, 21.6, 28.9, eave], fr = face(0, z1, 0, 1), bk = face(0, z0, 0, -1), out = face(s * x1, 0, s, 0), U = z => s > 0 ? -z : z, [p, q] = X(x0, x1), [v0, v1] = [U(z1), U(z0)].sort((a, b) => a - b), vm = (v0 + v1) / 2;
    for (let i = 0; i < ys.length - 1; i++) {
      bay(fr, p, q, ys[i], ys[i + 1], 0, []); bay(bk, -q, -p, ys[i], ys[i + 1], 0, []); if (i !== 3) bay(out, v0, v1, ys[i], ys[i + 1], 0, []);
      for (const [f, a, b] of [[fr, p, q], [bk, -q, -p], [out, v0, v1]]) string(f, a, b, ys[i + 1] + .1, 0, .28);
    }
    // 박공 벽: 세 쪽 창, 장식 박공, 모서리 기둥과 뿔.
    const three = [-2.6, 0, 2.6].map(k => vm + k);
    bay(out, v0, v1, 21.6, 28.9, 0, three.map(u => hole(u, .8, 22.6, 25.6, 1.6, .3)));
    for (const u of three) lancet(out, u, .8, 22.6, 25.6, 1.6, 0, { rows: 3, plain: true, tones: 'aisle', seed: 300 + Math.round(u), pier: .3 });
    const peak = [[v0, eave], [v1, eave], [vm, ridge + .9]], holes = m.fine ? [quatrefoil(vm, 36.4, 1.15, 3), quatrefoil(vm - 2.5, 34.9, .7, 3, 3, Math.PI / 2), quatrefoil(vm + 2.5, 34.9, .7, 3, 3, Math.PI / 2), quatrefoil(vm, 38.6, .45, 2, 3, Math.PI / 2)] : [];
    m.plate(out, peak, holes, .1, trim, { depth: .3, rim: .5, back: true }); m.plate(out, [[v0, eave], [v1, eave], [vm, ridge]], [], -.22, rough);
    const inn = face(s * x0, 0, -s, 0); m.plate(inn, [[-v1, 29], [-v0, 29], [-v0, eave], [-vm, ridge + .9], [-v1, eave]], [], 0, rough, { rim: .5, back: true });
    for (const x of [x0, x1]) m.spire([s * (x === x0 ? x + .2 : x - .1), ridge + .8, zm], .42, 2, carved, { crockets: 2 });
    for (const t of [z1, z0]) m.poly([[s * x0, eave + .3, t], [s * x1, eave + .3, t], [s * x1, ridge, zm], [s * x0, ridge, zm]], roofing, [0, 1, Math.sign(t - zm)], { eaves: ridge });
    for (const [x, z] of [[x1, z1], [x1, z0], [x0 + .6, z1]]) {
      stack(i => [...X(x - 1.5, x + .7 - .12 * i), z - (z === z0 ? .7 : 1.4), z + (z === z0 ? 1.4 : .7) - .1 * i], ys, 'fblr');
      for (const k of x === x1 ? [-1.1, .1] : [-.7]) { m.box(s * (x + k) - .4, s * (x + k) + .4, eave, 36.6, z - .4, z + .4, ashlar, 'fblr'); m.spire([s * (x + k), 36.6, z], .4, 2.2, carved, { crockets: 2 }); }
    }
    // 앞뒤 처마 위 난간.
    for (const f of [fr, bk]) { const [a, b] = f === fr ? [p, q] : [-q, -p]; m.slab(f, a, b, eave, eave + .9, -.35, -.05, trim, 'ft'); }
    // 바깥으로 내민 여러모 벽. 항공 사진에서 서쪽에 보인다.
    if (s < 0) {
      const bow = [[v0 + 2.2, 0], [v0 + 3.8, 1.9], [v1 - 3.8, 1.9], [v1 - 2.2, 0]], y1 = 20.6;
      for (let i = 1; i < bow.length; i++) { const [a, aw] = bow[i - 1], [b, bw] = bow[i]; for (const [l, h] of [[foot, 8.2], [8.2, 14.1], [14.1, y1]]) { m.sheet(out, [[a, l, aw], [b, l, bw], [b, h, bw], [a, h, aw]], ashlar, [(aw - bw) * .5, 0, 1], { eaves: h }); m.sheet(out, [[a, h - .35, aw + .2], [b, h - .35, bw + .2], [b, h + .05, bw], [a, h + .05, aw]], trim, [(aw - bw) * .3, .3, 1]); } }
      m.sheet(out, bow.map(([a, d]) => [a, y1, d]), trim, [0, 1, 0]);
      for (const u of [vm - 1.1, vm + 1.1]) m.slab(out, u - .35, u + .35, .5, 17.5, 1.9, 1.93, dark, 'f');
    }
  }

  /** 문 앞 기단과 계단, 양쪽 청동 군상의 받침과 난간. 항공 사진과 5872567a에서 쟀다. */
  function terrace() {
    const L = 7.6, half = 18, step = 15.6, rise = podium / 12;
    m.box(-half, half, foot, 0, -2, L, paving, 'lrft', { eaves: 0 });
    for (let i = 1; i < 12; i++) {
      const z0 = L + (i - 1) * .34 + (i > 6 ? 1.2 : 0), z1 = L + i * .34 + (i >= 6 ? 1.2 : 0), y = -rise * i; // 여섯째 단이 중간 참
      m.slab(face(0, z1, 0, 1), -step, step, y - rise, y, 0, 0, treads, 'f', { shade: .55 }); m.poly([[-step, y, z0], [step, y, z0], [step, y, z1], [-step, y, z1]], treads, [0, 1, 0]);
      if (m.fine) m.slab(face(0, z1, 0, 1), -step, step, y - .05, y, 0, .02, carved, 'f', { eaves: null });
      for (const s of [-1, 1]) m.box(...(s > 0 ? [half + (i - 1) * .34, half + i * .34] : [-half - i * .34, -half - (i - 1) * .34]), -podium - .3, -rise * i, .3, L - .3, treads, 'tf' + (s > 0 ? 'r' : 'l'), { shade: i % 2 ? .9 : 1 });
    }
    m.slab(face(0, L, 0, 1), -step, step, -rise, 0, 0, .01, treads, 'f', { shade: .55 });
    // 가운데 경사 장식석.
    { const w = .95, line = [[.14, L], [-rise * 6 + .24, L + 6 * .34], [-rise * 6 + .24, L + 6 * .34 + 1.2], [-podium + .16, L + 11 * .34 + 1.3]]; for (let i = 1; i < line.length; i++) { const [y0, z0] = line[i - 1], [y1, z1] = line[i]; m.poly([[-w, y0, z0], [w, y0, z0], [w, y1, z1], [-w, y1, z1]], carved, [0, 1, .4]); for (const k of [-1, 1]) m.poly([[k * w, -podium - .2, z1], [k * w, y1, z1], [k * w, y0, z0], [k * w, -podium - .2, z0]], carved, [k, 0, 0]); } }
    for (const s of [-1, 1]) {
      const X = (a, b) => s > 0 ? [a, b] : [-b, -a], px = s * 17.1, pz = L + 1.4;
      m.box(...X(15.7, 18.6), foot, 0, L, L + 2.6, ashlar, 'flrt');
      if (!m.fine) continue;
      // 청동 군상 받침과 세 사람.
      m.box(px - .95, px + .95, 0, 1.3, pz - .8, pz + .8, ashlar, 'fblr'); m.box(px - 1.08, px + 1.08, 1.3, 1.5, pz - .93, pz + .93, trim, 'fblrtu'); m.box(px - 1.08, px + 1.08, 0, .2, pz - .93, pz + .93, trim, 'fblrt');
      const bronze = { rough: .42, metal: .75 }, tone = '#5d4530', at = (x, y, z) => m.place([px + x, 1.5 + y, pz + z]);
      for (const [x, z, k, arm] of [[0, 0, 1.12, 1], [-.62, .3, .92, 0], [.62, .25, .9, -1]]) {
        const q = (a, b, c) => at(x + a * k, b * k, z + c * k);
        for (const t of [-1, 1]) m.parts.bar(q(t * .13, 0, t * .08), q(t * .1, .95, 0), .1 * k, tone, { end: .13 * k, sides: 7, ...bronze });
        m.parts.bar(q(0, .88, 0), q(0, 1.45, .03), .19 * k, tone, { end: .25 * k, sides: 9, ...bronze }); m.parts.ball([.24 * k, .3 * k, .26 * k], q(0, 1.75, .05), tone, bronze);
        m.parts.bar(q(-.24, 1.4, 0), q(-.45, arm > 0 ? 2.05 : 1.0, .2), .075 * k, tone, { sides: 6, ...bronze }); m.parts.bar(q(.24, 1.4, 0), q(.5, arm < 0 ? 1.95 : 1.05, .22), .075 * k, tone, { sides: 6, ...bronze });
        m.parts.bar(q(0, .95, -.12), q(.05, .25, -.3), .24 * k, tone, { end: .1 * k, sides: 7, ...bronze });
      }
      const post = (x, z, y) => { m.box(x - .32, x + .32, y - 2.4, y + 1.15, z - .32, z + .32, ashlar, 'fblr'); m.box(x - .42, x + .42, y + 1.15, y + 1.35, z - .42, z + .42, trim, 'fblrtu'); };
      const A = [s * 17.8, L - .1], B = [s * 22.4, L - .1], C = [s * 15.4, L + .2], D = [s * 15.4, L + 5.4];
      if (s > 0) rail(A, B, 0, -podium); else rail(B, A, -podium, 0);
      rail(C, D, 0, -podium); rail(s > 0 ? C : A, s > 0 ? A : C, 0, 0);
      for (const [p, y] of [[A, 0], [B, -podium], [C, 0], [D, -podium]]) post(...p, y);
      const step = [s * 22.4, .4]; post(...step, -podium);
    }
  }
}

// 전투기의 뼈대. 몸통 가운데가 z = 0, y = 0 이고 앞은 +z. 날개는 제원표의 너비와 넓이, 앞전이 눕는 각에서 셈한다.
// 생김새의 갈래는 값(has)이 고른다: canard 앞날개, tailless 수평 꼬리날개 없음, swing 가변날개, chined 각진 몸통, inlet·nozzle 의 모양, inside 무장을 속에 넣음.
import { ball, box, fin, hull, lathe, mix, rod, tube, wing } from './kit.js';

const { tan, PI, max, min, sign } = Math, rad = PI / 180;
export const knobs = {
  deep: [.085, .06, .125], wide: [.12, .07, .2], noseLong: [.17, .1, .26], noseDrop: [.1, -.2, .5], cabinZ: [.27, .18, .36], cabinLong: [.16, .1, .24], cabinUp: [.45, .2, .8], spine: [.2, 0, .6], tailDeep: [.75, .5, 1.1], tailWide: [1, .94, 1.2],
  inletZ: [.16, .06, .26], inletW: [.05, .025, .08], inletH: [.065, .045, .1], inletX: [.5, .2, 1], inletY: [0, -.4, .4],
  wingZ: [.12, -.06, .24], taper: [.17, .06, .34], sweep: [42, 24, 58], wingY: [.15, -.5, .6], lerx: [.1, 0, .26], lerxW: [.04, 0, .12], droop: [0, -.12, .12],
  tailZ: [-.38, -.46, -.3], tailRoot: [.15, .1, .22], tailTip: [.06, .02, .1], tailSweep: [.1, .04, .18], tailSpan: [.36, .26, .48], foreZ: [.22, .12, .36], foreSpan: [.32, .24, .42], foreRoot: [.1, .07, .15], foreY: [.4, -.3, .9],
  finZ: [-.28, -.4, -.16], finRoot: [.2, .1, .32], finTip: [.07, .03, .14], finSweep: [.14, .05, .24], finUp: [.16, .09, .24], finX: [.07, .035, .13], cant: [.42, .12, .7], nozzle: [.032, .022, .05], nozzleZ: [-.46, -.49, -.4], apart: [.04, .026, .09],
};
export const poses = {};

export function jet(yard, { size, k: given = {}, has = {}, count = {} }) {
  const k = Object.fromEntries(Object.entries(knobs).map(([name, [value]]) => [name, given[name] ?? value]));
  const L = size.length, S = size.span, Z = L / 2, H = k.deep * L, W = k.wide * L, B = 'body', seg = yard.seg(26), half = H / 2, engines = count.engines ?? 2, fins = count.fins ?? 2, zc = k.cabinZ * L, nl = k.noseLong * L, noz = k.nozzleZ * L, ny = -half * k.noseDrop, sharp = has.chined ? 1.55 : 2.4, put = (geo, mat, more = {}) => yard.add(geo, mat, { frame: B, ...more });
  yard.frame(B, 'root', [0, 0, 0]);
  const nr = k.nozzle * L, ap = k.apart * L, tw = (engines === 2 ? (ap + nr) * 2 : nr * 2.2) * k.tailWide, tailH = max(nr * 2.05, H * k.tailDeep * .75);
  put(hull([
    { z: Z, y: ny, w: .06, h: .06, n: 2 }, { z: Z - nl * .12, y: ny, w: H * .3, h: H * .26, n: sharp }, { z: Z - nl * .45, y: ny * .8, w: H * .66, h: H * .54, n: sharp }, { z: Z - nl, y: ny * .4, w: H * (has.chined ? 1.02 : .86), h: H * .8, n: sharp },
    { z: zc, y: 0, w: H * (has.chined ? 1.16 : .98), h: H * .94, n: has.chined ? 1.7 : 2.4 }, { z: zc - k.cabinLong * L, y: 0, w: mix(H, W, .7), h: H * (1 + k.spine * .2), n: 2.8, up: .5 + k.spine * .1 }, { z: 0, y: 0, w: W, h: H * (1 + k.spine * .3), n: 3, up: .5 + k.spine * .12 }, { z: -L * .2, y: 0, w: max(W * .96, tw * .9), h: H * (1 + k.spine * .12), n: 3 },
    { z: mix(-L * .2, noz, .6), y: 0, w: mix(max(W, tw), tw, .7), h: mix(H, tailH, .7), n: 2.9 }, { z: noz + L * .012, y: 0, w: tw, h: tailH, n: engines === 2 ? 3 : 2.3 },
  ], seg), 'paint', { to: 2, plate: true });
  put(tube(.02, .008, L * .035, 6), 'steel', { at: [0, ny, Z + L * .016], thin: true });

  // 조종석
  const cl = k.cabinLong * L * (has.twoSeats ? 1.2 : 1), cu = half * (.55 + k.cabinUp), cwid = H * .62, hump = (t, w, h) => ({ z: zc + cl * (.5 - t), y: half * .46, w: cwid * w, h: cu * h * 1.5, n: 2.3 });
  put(hull([hump(0, .3, .12), hump(.14, .72, .5), hump(.34, .98, .9), hump(.55, 1, 1), hump(.8, .82, .78), hump(1, .42, .4)], yard.seg(18)), 'canopy', { to: 2 });
  for (const t of has.twoSeats ? [.26, .56, .98] : [.3, .98]) put(hull([{ ...hump(t, t < .9 ? .99 : .46, t < .5 ? .87 : t < .9 ? 1.02 : .45), z: zc + cl * (.5 - t) + .035 }, { ...hump(t, t < .9 ? 1.01 : .46, t < .5 ? .89 : t < .9 ? 1.02 : .45), z: zc + cl * (.5 - t) - .035 }], yard.seg(18)), 'paint', { to: 1 });
  for (const z of has.twoSeats ? [zc + cl * .16, zc - cl * .16] : [zc]) { put(box(cwid * .5, .5, .14, .03), 'cloth', { at: [0, half * .6, z - .3], rot: [-.3, 0, 0], thin: true }); put(ball(.14, 10), 'steel', { at: [0, half * .78 + .12, z + .05], thin: true }); }
  if (k.spine > .12) put(hull([{ z: zc - cl * .42, y: half * .7, w: cwid * .5, h: cu * .9, n: 2.4 }, { z: zc - cl * 1.4, y: half * .72, w: cwid * .6, h: half * (.5 + k.spine), n: 2.6 }, { z: -L * .22, y: half * .6, w: cwid * .4, h: half * .5, n: 2.4 }], yard.seg(14)), 'paint', { to: 2 });

  // 공기 흡입구: side 옆, under 옆구리 아래(둥근 볼), belly 배 아래 넓은 하나, chin 턱 밑 하나, pod 날개 밑에 따로 선 엔진 통
  const iz = k.inletZ * L, iw = k.inletW * L, ih = k.inletH * L, style = has.inlet ?? 'side';
  const mouth = (x, y, w, h, n, lean, back) => {
    put(hull([{ z: iz + lean, x, y, w, h, n }, { z: iz - L * .012, x, y, w: w * 1.02, h: h * 1.02, n }, ...back], yard.seg(18), { crease: .5 }), 'paint', { to: 2, plate: true, is: 'inlet' });
    put(box(w * .82, h * .8, .02, .004), 'bore', { at: [x, y, iz + lean + .006], to: 1 }); for (const e of [-1, 1]) put(box(w * .98, .03, L * .02, .008), 'paint', { at: [x, y + e * h * .49, iz + lean + L * .006] });
  };
  if (style === 'chin') mouth(0, -half - ih * .3, iw * 2, ih * 1.05, 2.6, 0, [{ z: iz - L * .16, y: -half * .95, w: iw * 2.1, h: ih, n: 2.8 }, { z: iz - L * .36, y: -half * .5, w: W * .7, h: ih * .8, n: 3 }]);
  else if (style === 'belly') { mouth(0, -half - ih * .18, iw * 3.1, ih * .95, 5, L * .008, [{ z: iz - L * .16, y: -half * .9, w: iw * 3.1, h: ih, n: 4 }, { z: iz - L * .42, y: -half * .4, w: tw, h: ih * .8, n: 3 }]); put(box(.06, ih * .9, L * .05, .01), 'paint', { at: [0, -half - ih * .18, iz - L * .015], to: 1 }); }
  else for (const s of [-1, 1]) {
    if (style === 'pod') { const x = s * ap; mouth(x, -half * .55, iw * 1.15, ih * 1.05, 4.5, 0, [{ z: iz - L * .2, x, y: -half * .5, w: nr * 2.3, h: nr * 2.3, n: 3 }, { z: noz + L * .04, x, y: -half * .1, w: nr * 2.1, h: nr * 2.1, n: 2.2 }]); continue; }
    const x = s * (H * .44 + iw * k.inletX), y = style === 'under' ? -half * .62 : half * k.inletY, n = style === 'under' ? 2.5 : 4.8;
    mouth(x, y, iw, ih, n, has.chined ? L * .014 : 0, [{ z: iz - L * .16, x: x * .92, y: y * .8, w: iw * 1.1, h: ih * .98, n: 3.6 }, { z: iz - L * .36, x: x * .74, y: y * .4, w: iw * .9, h: ih * .74, n: 3 }]);
  }

  // 주날개
  const x1 = S / 2, area = size['wing-area'] ?? S * L * .27, c0 = 2 * area / (S * (1 + k.taper)), slope = tan(k.sweep * rad), wz = k.wingZ * L, wy = half * k.wingY, x0 = W * .34, lead = x => wz - x * slope, chord = x => c0 * (1 - (1 - k.taper) * x / x1), wingAt = x => [lead(x), lead(x) - chord(x), x, wy + (x - x0) * k.droop];
  for (const s of [-1, 1]) {
    const at = (x, t) => { const [a, b, q, y] = wingAt(x); return [a, b, s * q, y, t]; };
    put(wing(at(x0, .32), at(x1, .07), { mid: at(mix(x0, x1, .45), .19) }), 'paint', { to: 2, plate: true, is: 'wing' });
    if (has.swing) { // 고정된 앞자락과 그 속에서 도는 바깥 날개
      put(wing([wz + L * .2, wz - c0 * .9, s * W * .3, wy + .04, .42], [lead(W * .85) + .5, lead(W * .85) - c0 * .9, s * W * .92, wy + .02, .34]), 'paint', { to: 2, plate: true, is: 'glove' }); put(tube(.42, .42, .3, yard.seg(18), 'y'), 'steel', { at: [s * W * .78, wy, lead(W * .78) - c0 * .4] });
    } else if (k.lerx > .015) put(wing([lead(x0) + k.lerx * L, lead(x0) - .4, s * H * .3, wy, .16], [lead(x0 + k.lerxW * L) + .05, lead(x0) - .6, s * (x0 + k.lerxW * L), wy, .06]), 'paint', { to: 2 });
    const pair = (z, root, tip, sw, span, y, lift, is) => put(wing([z, z - root, s * (is === 'canard' ? H * .4 : tw * .42), y, .14], [z - sw, z - sw - tip, s * span / 2, y + lift, .05]), 'paint', { to: 2, plate: true, is });
    if (has.canard) { const r = k.foreRoot * L; pair(k.foreZ * L + r / 2, r, r * .38, r * .75, k.foreSpan * L, half * k.foreY, has.foreDrop ? -.35 : .22, 'canard'); }
    if (!has.tailless) pair(k.tailZ * L + k.tailRoot * L / 2, k.tailRoot * L, k.tailTip * L, k.tailSweep * L, k.tailSpan * L, has.swing ? half * .1 : -half * .05, 0, 'tailplane');
    const tip = wingAt(x1); if (!has.inside) put(lathe([[-L * .07, .02], [-L * .065, .06], [L * .055, .065], [L * .07, 0]], yard.seg(10)), 'steel', { at: [s * (x1 + .05), tip[3], mix(tip[0], tip[1], .5)], to: 1, thin: true }); put(ball(.05, 8), s > 0 ? 'green' : 'tail', { at: [s * x1, tip[3] + .06, tip[0] - .1] });
    if (!has.inside) for (const t of [.36, .52, .68]) { const [, b, x, y] = wingAt(mix(x0, x1, t)); put(hull([{ z: b + .9, x: s * x, y: y - .14, w: .1, h: .1 }, { z: b + .3, x: s * x, y: y - .16, w: .18, h: .22 }, { z: b - .3, x: s * x, y: y - .07, w: .06, h: .06 }], yard.seg(8)), 'paint', { to: 1 }); }
  }
  // 세로 꼬리날개와 배지느러미
  const fr = k.finRoot * L, fz = k.finZ * L + fr / 2, fh = k.finUp * L, fs = k.finSweep * L, f2 = k.finTip * L, f0 = half * .5;
  for (const s of fins === 2 ? [-1, 1] : [0]) put(fin([fz, fz - fr, f0, .2], [fz - fs, fz - fs - f2, f0 + fh, .07], { x: s * k.finX * L, cant: s * k.cant }), 'paint', { to: 2, plate: true, is: 'fin' });
  if (has.ventral) for (const s of [-1, 1]) put(fin([fz - fr * .35, fz - fr * .95, -half * .7, .09], [fz - fr * .55, fz - fr * .95, -half * .7 - L * .035, .05], { x: s * tw * .42, cant: -s * .25 }), 'paint', { to: 1 });
  // 배기구: 둥근 것과 위아래가 납작한 것
  for (const s of engines === 2 ? [-1, 1] : [0]) {
    const x = s * ap, y = style === 'pod' ? -half * .1 : 0;
    if (has.nozzle === 'flat') { put(hull([{ z: noz + .5, x, y, w: nr * 2.2, h: nr * 2, n: 4 }, { z: noz - .2, x, y, w: nr * 2.15, h: nr * 1.5, n: 6 }, { z: noz - .95, x, y, w: nr * 2.1, h: nr * .42, n: 8 }], yard.seg(18), { crease: .4 }), 'nozzle', { to: 2, is: 'nozzle' }); put(box(nr * 1.9, nr * .3, .02, .004), 'bore', { at: [x, y, noz - .955], to: 1 }); for (const e of [-1, 1]) put(box(nr * 2, .03, .5, .006), 'steel', { at: [x, y + e * nr * .5, noz - .55], rot: [-e * .5, 0, 0] }); continue; }
    put(lathe([[-.75, nr * .74], [-.6, nr * .84], [0, nr], [.35, nr * 1.04], [.35, nr * .9], [0, nr * .84], [-.75, nr * .68]], yard.seg(24), 'z', .3), 'nozzle', { at: [x, y, noz], to: 2, is: 'nozzle' }); put(tube(nr * .7, nr * .7, .03, yard.seg(18)), 'bore', { at: [x, y, noz - .2], to: 1 });
    if (!yard.tier) for (let i = 0; i < 14; i++) { const a = i / 14 * PI * 2; put(rod([x + Math.cos(a) * nr * 1.01, y + Math.sin(a) * nr * 1.01, noz + .1], [x + Math.cos(a) * nr * .78, y + Math.sin(a) * nr * .78, noz - .74], .018), 'steel'); }
  }
  if (!yard.tier) { // 조종면의 틈, 안테나, 편대등, 감지기, 방전 막대
    for (const s of [-1, 1]) {
      for (const [t0, t1] of [[.12, .48], [.52, .88]]) { const a = wingAt(mix(x0, x1, t0)), b = wingAt(mix(x0, x1, t1)), c = (a[0] - a[1]) * .22, d = (b[0] - b[1]) * .22; put(rod([s * a[2], a[3] + .07, a[1] + c], [s * b[2], b[3] + .05, b[1] + d], .012), 'bore'); }
      for (let i = 0; i < 4; i++) { const [, b, x, y] = wingAt(mix(x0, x1, .7 + i * .08)); put(rod([s * x, y, b], [s * x, y, b - .22], .006, 4), 'steel', { thin: true }); }
      put(box(.02, .07, .62, .01), 'yellow', { at: [s * H * .44, half * .16, zc - cl * .9] }); put(box(.03, .1, .24, .01), 'steel', { at: [s * H * .42, -half * .18, Z - nl * 1.1] });
      if (!has.inside) for (const z of [L * .02, -L * .16]) { put(lathe([[-1.7, .05], [-1.66, .09], [1.3, .09], [1.55, .06], [1.7, 0]], yard.seg(12)), 'paint', { at: [s * W * .3, -half - .12, z], loose: true }); for (const q of [.78, 2.36]) put(box(.44, .012, .2, .003), 'steel', { at: [s * W * .3, -half - .12, z - 1.5], rot: [0, 0, q], loose: true }); }
      else for (const z of [L * .04, -L * .12]) put(box(.02, .012, L * .13, .003), 'bore', { at: [s * W * .16, -half * 1.02, z] });
    }
    for (const [y, z] of [[half * 1.02, -L * .05], [-half * 1.02, L * .12], [half * .98, -L * .16]]) put(fin([z + .16, z - .16, y, .03], [z, z - .16, y + sign(y) * .3, .02]), 'paint');
    if (!has.chined) put(ball(.09, 10), 'glass', { at: [0, half * .62, zc + cl * .58] }); put(tube(.05, .05, .5, 8), 'bore', { at: [-H * .42, half * .3, zc - cl * .7] }); put(box(W * .3, .02, L * .06, .008), 'paint', { at: [0, half * .98, -L * .1] });
  }
  // 폭탄은 게임이 떨어뜨리므로 저마다 무리를 갖는다. 무장을 속에 넣는 기체는 겉에 아무것도 달지 않는다.
  yard.bombs = (has.inside ? [-.04, -.02, .02, .04] : [-.5, -.34, .34, .5]).map(t => { const [a, b, , y] = wingAt(max(x0, Math.abs(t) * S)); return [t * S, has.inside ? -half * .8 : y - .52, has.inside ? 0 : mix(a, b, .42)]; });
  yard.bombs.forEach((at, i) => { yard.frame('bomb' + i, B, at); if (has.inside) return; put(box(.09, .34, 1, .02), 'paint', { at: [at[0], at[1] + .32, at[2]], to: 1, is: 'pylon', loose: true }); yard.add(lathe([[-1.05, .08], [-.9, .12], [-.3, .165], [.45, .165], [.85, .1], [1.02, 0]], yard.seg(12)), 'bomb', { frame: 'bomb' + i, to: 2, thin: true }); for (const r of [.78, 2.36]) yard.add(box(.5, .015, .3, .004), 'bomb', { frame: 'bomb' + i, at: [0, 0, -.9], rot: [0, 0, r], thin: true }); yard.add(tube(.12, .12, .05, 10), 'yellow', { frame: 'bomb' + i, at: [0, 0, .62], thin: true }); });
  // 사진마다 다른 것: 날개 밑 무장, 내린 바퀴
  yard.vary('날개 밑 무장', B, [-x1, wy - 1.5, wz - c0], [x1, wy - .16, wz - x0]); yard.vary('착륙 장치', B, [-W, -half - 2.2, -L * .2], [W, -half - .05, zc + L * .06]);
  yard.burners = engines === 2 ? [[-ap, 0, noz - 2.6, nr], [ap, 0, noz - 2.6, nr]] : [[0, 0, noz - 2.6, nr]]; yard.shade = { L, S, W, wz: lead(x1 * .5) - chord(x1 * .5) / 2, wr: chord(x1 * .45) };
  const mark = wingAt(S * .33); yard.spots = [...['right', 'left'].flatMap(view => { const s = view === 'right' ? 1 : -1; return [{ is: 'emblem', zone: B, view, at: [s, 0, Z - nl * 1.25], size: H * .34 }, { is: 'short', zone: B, view, at: [s, f0 + fh * .5, fz - fr * .5 - fs * .5], size: .42 }]; }), ...[-1, 1].map(s => ({ is: 'emblem', zone: B, view: 'top', at: [s * S * .33, 1, mix(mark[0], mark[1], .42)], size: min(L * .05, (mark[0] - mark[1]) * .6) }))];
  return yard;
}

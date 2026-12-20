// 전투기의 뼈대. 몸통 가운데가 z = 0, y = 0 이고 앞은 +z.
import { ball, box, fin, hull, lathe, mix, rod, tube, wing } from './kit.js';

export const knobs = {
  deep: [.085, .055, .13], wide: [.1, .06, .2], noseLong: [.17, .08, .26], noseDrop: [.1, -.3, .5], cabinZ: [.3, .2, .4], cabinLong: [.15, .08, .24], cabinUp: [.45, .2, .8], spine: [.2, 0, .6], tailDeep: [.75, .4, 1.1], tailWide: [1, .94, 1.3],
  inletZ: [.16, .02, .3], inletW: [.05, .015, .09], inletH: [.065, .035, .1], inletY: [-.1, -.7, .4], inletX: [.5, .2, 1],
  wingZ: [.12, -.1, .3], wingRoot: [.34, .16, .56], wingTip: [.08, .01, .2], wingSweep: [.2, .06, .42], wingY: [.1, -.5, .6], lerx: [.12, 0, .32], lerxW: [.05, 0, .12],
  tailZ: [-.36, -.46, -.24], tailRoot: [.15, .07, .22], tailTip: [.06, .02, .12], tailSweep: [.1, .03, .2], tailSpan: [.29, .16, .4], foreZ: [.27, .12, .36], foreSpan: [.3, .24, .4],
  finZ: [-.28, -.42, -.12], finRoot: [.2, .1, .34], finTip: [.07, .03, .16], finSweep: [.14, .04, .26], finUp: [.17, .08, .26], finX: [.07, .02, .14], cant: [.35, 0, .75], nozzle: [.032, .02, .055], nozzleZ: [-.47, -.5, -.4], apart: [.045, .022, .09],
};
export const poses = {};

export function jet(yard, { size, k: given = {}, has = {}, count = {} }) {
  const k = Object.fromEntries(Object.entries(knobs).map(([name, [value]]) => [name, given[name] ?? value]));
  const L = size.length, S = size.span, Z = L / 2, H = k.deep * L, W = k.wide * L, B = 'body', seg = yard.seg(26), half = H / 2, engines = count.engines ?? 2, fins = count.fins ?? 2, zc = k.cabinZ * L, nl = k.noseLong * L, noz = k.nozzleZ * L, ny = -half * k.noseDrop;
  yard.frame(B, 'root', [0, 0, 0]);
  const tw = engines === 2 ? (k.apart + k.nozzle) * 2 * L * .98 : k.nozzle * 2.3 * L;
  yard.add(hull([
    { z: Z, y: ny, w: .06, h: .06, n: 2 }, { z: Z - nl * .12, y: ny, w: H * .3, h: H * .28, n: 2.1 }, { z: Z - nl * .45, y: ny * .8, w: H * .62, h: H * .58, n: 2.1 }, { z: Z - nl, y: ny * .4, w: H * .86, h: H * .82, n: 2.2 },
    { z: zc, y: 0, w: H * .98, h: H * .96, n: 2.4 }, { z: zc - k.cabinLong * L, y: 0, w: mix(H, W, .7), h: H * (1 + k.spine * .2), n: 2.8, up: .5 + k.spine * .1 }, { z: 0, y: 0, w: W, h: H * (1 + k.spine * .3), n: 3, up: .5 + k.spine * .12 }, { z: -L * .2, y: 0, w: W * .96, h: H * (1 + k.spine * .15), n: 3 },
    { z: mix(-L * .2, noz, .6), y: 0, w: mix(W, tw, .55) * mix(1, k.tailWide, .6), h: H * mix(1, k.tailDeep, .6), n: 2.9 }, { z: noz + L * .015, y: 0, w: tw * k.tailWide, h: Math.max(k.nozzle * 2 * L, H * k.tailDeep * .72), n: 2.7 },
  ], seg), 'paint', { frame: B, to: 2, plate: true });
  yard.add(tube(.02, .008, L * .035, 6), 'steel', { frame: B, at: [0, ny, Z + L * .016], thin: true });

  // 조종석
  const cl = k.cabinLong * L, cu = half * (.55 + k.cabinUp), cwid = H * .62, hump = (t, w, h) => ({ z: zc + cl * (.5 - t), y: half * .46, w: cwid * w, h: cu * h * 1.5, n: 2.3 });
  yard.add(hull([hump(0, .3, .12), hump(.14, .72, .5), hump(.34, .98, .9), hump(.55, 1, 1), hump(.8, .82, .78), hump(1, .42, .4)], yard.seg(18)), 'canopy', { frame: B, to: 2 });
  for (const t of [.3, .98]) yard.add(hull([{ ...hump(t, t < .5 ? .97 : .46, t < .5 ? .87 : .45), z: zc + cl * (.5 - t) + .035 }, { ...hump(t, t < .5 ? .99 : .46, t < .5 ? .89 : .45), z: zc + cl * (.5 - t) - .035 }], yard.seg(18)), 'paint', { frame: B, to: 1 });
  yard.add(box(cwid * .5, .5, .14, .03), 'cloth', { frame: B, at: [0, half * .6, zc - cl * .08], rot: [-.3, 0, 0], thin: true }); yard.add(ball(.14, 10), 'steel', { frame: B, at: [0, half * .78 + .12, zc + .05], thin: true });
  if (k.spine > .12) yard.add(hull([{ z: zc - cl * .42, y: half * .7, w: cwid * .5, h: cu * .9, n: 2.4 }, { z: zc - cl * 1.4, y: half * .72, w: cwid * .6, h: half * (.5 + k.spine), n: 2.6 }, { z: -L * .22, y: half * .6, w: cwid * .4, h: half * .5, n: 2.4 }], yard.seg(14)), 'paint', { frame: B, to: 2 });

  // 공기 흡입구
  const iz = k.inletZ * L, iw = k.inletW * L, ih = k.inletH * L;
  for (const s of has.chinInlet ? [0] : [-1, 1]) {
    const x = s * (H * .44 + iw * k.inletX), y = has.chinInlet ? -half - ih * .22 : half * k.inletY, w = has.chinInlet ? iw * 2.1 : iw;
    yard.add(hull([{ z: iz + (has.chinInlet ? 0 : L * .012), x, y, w, h: ih, n: 4.5 }, { z: iz - L * .012, x, y, w: w * 1.02, h: ih * 1.02, n: 4.5 }, { z: iz - L * .16, x: x * .9, y: y * .8, w: w * 1.1, h: ih * .98, n: 3.6 }, { z: iz - L * .36, x: x * .7, y: y * .4, w: w * .9, h: ih * .72, n: 3 }], yard.seg(18), { crease: .5 }), 'paint', { frame: B, to: 2, plate: true });
    yard.add(box(w * .84, ih * .84, .02, .004), 'bore', { frame: B, at: [x, y, iz + (has.chinInlet ? .012 : L * .012 + .012)], to: 1 });
  }
  // 날개와 앞으로 뻗은 이음, 수평 꼬리날개, 귀날개
  const wz = k.wingZ * L, wr = k.wingRoot * L, sweep = k.wingSweep * L, wt = k.wingTip * L, wy = half * k.wingY, x0 = W * .36, x1 = S / 2;
  for (const s of [-1, 1]) {
    yard.add(wing([wz, wz - wr, s * x0, wy, .34], [wz - sweep, wz - sweep - wt, s * x1, wy, .08]), 'paint', { frame: B, to: 2, plate: true });
    if (k.lerx > .02) yard.add(wing([wz + k.lerx * L, wz - .4, s * H * .3, wy, .16], [wz + .05, wz - .4, s * (x0 + k.lerxW * L), wy, .05]), 'paint', { frame: B, to: 2 });
    const pair = (z, root, tip, sw, span, y, tag) => yard.add(wing([z, z - root, s * tw * .42, y, .14], [z - sw, z - sw - tip, s * span / 2, y, .05]), 'paint', { frame: B, to: 2, plate: true, tag });
    if (has.canard) pair(k.foreZ * L, k.tailRoot * L * .72, k.tailTip * L * .7, k.tailSweep * L * .8, k.foreSpan * L, wy + half * .42); if (!has.tailless) pair(k.tailZ * L + k.tailRoot * L / 2, k.tailRoot * L, k.tailTip * L, k.tailSweep * L, k.tailSpan * L * 1.2, -half * .05);
    yard.add(lathe([[-L * .075, .02], [-L * .07, .06], [L * .06, .065], [L * .078, 0]], yard.seg(10)), 'steel', { frame: B, at: [s * (x1 + .05), wy, wz - sweep - wt * .4], to: 1, thin: true }); yard.add(ball(.05, 8), s > 0 ? 'green' : 'tail', { frame: B, at: [s * x1, wy + .06, wz - sweep - .1] });
    for (const t of [.3, .48, .66]) yard.add(hull([{ z: wz - sweep * t - wr * mix(1, .4, t) + .9, x: s * mix(x0, x1, t), y: wy - .16, w: .1, h: .1 }, { z: wz - sweep * t - wr * mix(1, .4, t) + .3, x: s * mix(x0, x1, t), y: wy - .18, w: .2, h: .24 }, { z: wz - sweep * t - wr * mix(1, .4, t) - .35, x: s * mix(x0, x1, t), y: wy - .08, w: .06, h: .06 }], yard.seg(8)), 'paint', { frame: B, to: 1 });
  }
  // 세로 꼬리날개
  const fr = k.finRoot * L, fz = k.finZ * L + fr / 2, fh = k.finUp * L, fs = k.finSweep * L, f2 = k.finTip * L, f0 = half * .55;
  for (const s of fins === 2 ? [-1, 1] : [0]) yard.add(fin([fz, fz - fr, f0, .2], [fz - fs, fz - fs - f2, f0 + fh, .07], { x: s * k.finX * L, cant: s * k.cant }), 'paint', { frame: B, to: 2, plate: true });
  // 겉에 붙은 작은 것들: 조종면의 틈과 경첩, 안테나, 편대등, 감지기, 방전 막대, 동체 아래 공대공 미사일
  if (!yard.tier) {
    for (const s of [-1, 1]) {
      const edge = t => [s * mix(x0, x1, t), wy, wz - sweep * t - mix(wr, wt, t)];
      for (const [t0, t1] of [[.08, .46], [.5, .86]]) { const a = edge(t0), b = edge(t1), c = mix(wr, wt, (t0 + t1) / 2) * .2; yard.add(rod([a[0], wy + .07, a[2] + c], [b[0], wy + .05, b[2] + c], .012), 'bore', { frame: B }); for (const t of [.15, .5, .85]) yard.add(box(.05, .12, .34, .015), 'paint', { frame: B, at: [mix(a[0], b[0], t), wy - .07, mix(a[2], b[2], t) + c] }); }
      for (let i = 0; i < 4; i++) { const p = edge(.7 + i * .08); yard.add(rod(p, [p[0], p[1], p[2] - .22], .006, 4), 'steel', { frame: B, thin: true }); }
      yard.add(box(.02, .07, .62, .01), 'yellow', { frame: B, at: [s * H * .44, half * .16, zc - cl * .9] }); yard.add(box(.03, .1, .24, .01), 'steel', { frame: B, at: [s * H * .42, -half * .18, Z - nl * 1.1] });
      for (const z of [L * .02, -L * .16]) { yard.add(lathe([[-1.7, .05], [-1.66, .09], [1.3, .09], [1.55, .06], [1.7, 0]], yard.seg(12)), 'paint', { frame: B, at: [s * W * .24, -half - .12, z] }); for (const q of [.78, 2.36]) yard.add(box(.44, .012, .2, .003), 'steel', { frame: B, at: [s * W * .24, -half - .12, z - 1.5], rot: [0, 0, q] }); }
    }
    for (const [y, z] of [[half * 1.02, -L * .05], [-half * 1.02, L * .12], [half * .98, -L * .16]]) yard.add(fin([z + .16, z - .16, y, .03], [z, z - .16, y + Math.sign(y) * .3, .02]), 'paint', { frame: B });
    yard.add(ball(.09, 10), 'glass', { frame: B, at: [0, half * .62, zc + cl * .58] }); yard.add(tube(.05, .05, .5, 8), 'bore', { frame: B, at: [-H * .42, half * .3, zc - cl * .7] }); yard.add(box(W * .3, .02, L * .06, .008), 'paint', { frame: B, at: [0, half * .98, -L * .1] });
  }
  // 배기구
  const nr = k.nozzle * L; for (const s of engines === 2 ? [-1, 1] : [0]) { const x = s * k.apart * L; yard.add(lathe([[-.75, nr * .74], [-.6, nr * .84], [0, nr], [.35, nr * 1.04], [.35, nr * .9], [0, nr * .84], [-.75, nr * .68]], yard.seg(24), 'z', .3), 'nozzle', { frame: B, at: [x, 0, noz], to: 2 }); yard.add(tube(nr * .7, nr * .7, .03, yard.seg(18)), 'bore', { frame: B, at: [x, 0, noz - .2], to: 1 }); if (!yard.tier) for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; yard.add(rod([x + Math.cos(a) * nr * 1.01, Math.sin(a) * nr * 1.01, noz + .1], [x + Math.cos(a) * nr * .78, Math.sin(a) * nr * .78, noz - .74], .018), 'steel', { frame: B }); } }
  // 무장을 다는 자리: 폭탄은 게임이 떨어뜨리므로 저마다 무리를 갖는다
  yard.bombs = [-.5, -.33, .33, .5].map(t => [t * S, wy - .52, wz - sweep * Math.abs(t) * 1.1 - wr * .34]);
  yard.bombs.forEach((at, i) => { yard.frame('bomb' + i, B, at); yard.add(box(.09, .34, 1, .02), 'paint', { frame: B, at: [at[0], at[1] + .32, at[2]], to: 1 }); yard.add(lathe([[-1.05, .08], [-.9, .12], [-.3, .165], [.45, .165], [.85, .1], [1.02, 0]], yard.seg(12)), 'bomb', { frame: 'bomb' + i, to: 2, thin: true }); for (const r of [.78, 2.36]) yard.add(box(.5, .015, .3, .004), 'bomb', { frame: 'bomb' + i, at: [0, 0, -.9], rot: [0, 0, r], thin: true }); yard.add(tube(.12, .12, .05, 10), 'yellow', { frame: 'bomb' + i, at: [0, 0, .62], thin: true }); });
  yard.burners = engines === 2 ? [[-k.apart * L, 0, noz - 2.6, nr], [k.apart * L, 0, noz - 2.6, nr]] : [[0, 0, noz - 2.6, nr]]; yard.shade = { L, S, W, wz: wz - sweep * .5 - wr * .4, wr: (wr + wt) / 2 };
  yard.spots = [...['right', 'left'].flatMap(view => { const s = view === 'right' ? 1 : -1; return [{ is: 'emblem', zone: B, view, at: [s, 0, Z - nl * 1.25], size: H * .34 }, { is: 'short', zone: B, view, at: [s, f0 + fh * .5, fz - fr * .5 - fs * .5], size: .42 }]; }), ...[-1, 1].map(s => ({ is: 'emblem', zone: B, view: 'top', at: [s * S * .33, 1, wz - sweep * .62 - wr * .24], size: L * .05 }))];
  return yard;
}

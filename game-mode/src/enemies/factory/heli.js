// 공격헬기의 뼈대. 주 회전날개 축이 z = 0, 몸통 가운데 높이가 y = 0 이다. 앞은 +z.
import { antenna, ball, box, fin, glassBlock, hull, lathe, mix, rod, tube, wing } from './kit.js';

export const knobs = {
  long: [1, .84, 1.16], nose: [.33, .22, .44], wide: [.085, .06, .15], deep: [.13, .09, .19], noseDrop: [.35, 0, .8], chin: [.5, .2, .8], cabin: [.25, .1, .4], step: [.4, .1, .8], hump: [.28, .05, .6], humpBack: [-.11, -.22, -.04], boomTop: [.3, -.6, .8], boom: [.045, .028, .08], boomEnd: [.6, .4, .9], boomRise: [.01, -.06, .09], boomFrom: [-.18, -.3, -.1], belly: [.0, -.03, .03],
  finUp: [.15, .06, .22], finLow: [.0, -.08, 0], finRoot: [.085, .05, .14], finTip: [.06, .03, .1], finSweep: [.07, 0, .14], tailSpan: [.11, .05, .18], tailZ: [.95, .6, 1], tailY: [.1, 0, 1],
  wingSpan: [.17, .09, .24], wingZ: [.0, -.07, .07], wingY: [-.12, -.4, .3], mast: [.75, .4, 1.3], engineW: [.07, .03, .12], engineY: [.3, .05, .6], engineL: [.2, .1, .32], gear: [.7, .2, 1.3], gearZ: [.05, -.12, .14], gearX: [.07, .03, .12], rearGear: [.9, -.3, 1],
};
export const poses = {};

export function heli(yard, { size, k: given = {}, has = {}, count = {} }) {
  const k = Object.fromEntries(Object.entries(knobs).map(([name, [value]]) => [name, given[name] ?? value]));
  const D = size.rotor ?? size.length * .83, F = D * k.long, zn = F * k.nose, zt = zn - F, W = F * k.wide, H = F * k.deep, B = 'body', seg = yard.seg(22), half = H / 2, bf = k.boomFrom * F, bh = k.boom * F, rise = k.boomRise * F, top = half * (1 + k.hump);
  yard.frame(B, 'root', [0, 0, 0]);
  const by = half * k.boomTop - bh / 2, endH = bh * k.boomEnd, ye = by + rise;

  // 몸통과 꼬리
  const cab = zn - F * k.cabin, body = [
    { z: zn, y: -half * (k.chin * .6), w: W * .34, h: H * .2, n: 2.6 }, { z: zn - F * .012, y: -half * k.chin * .6, w: W * .56, h: H * .36, n: 2.8 }, { z: zn - F * .045, y: -half * .3, w: W * .82, h: H * mix(.72, .5, k.noseDrop), n: 3 },
    { z: mix(zn, cab, .5), y: -half * .16, w: W * .97, h: H * .8, n: 3.2 }, { z: cab, y: -half * .02, w: W, h: H * .98, n: 3.4 }, { z: 0, y: 0, w: W, h: H, n: 3.4 }, { z: mix(0, bf, .6), y: half * .06, w: W * .94, h: H * .9, n: 3 },
    { z: bf, y: mix(0, by, .72), w: W * .7, h: mix(H, bh, .62), n: 2.6 }, { z: bf - F * .07, y: by, w: bh * 1.15, h: bh * 1.12, n: 2.4 }, { z: mix(bf, zt, .7), y: mix(by, ye, .6), w: endH * .9, h: mix(bh, endH, .7), n: 2.3 }, { z: zt + F * .02, y: ye, w: endH * .6, h: endH, n: 2.2 }, { z: zt, y: ye, w: endH * .3, h: endH * .7, n: 2.2 },
  ];
  yard.add(hull(body, seg), 'paint', { frame: B, to: 2, plate: true });

  // 계단식 조종석: 유리와 틀
  const side = has.sideBySide, cw = W * .84, glassAt = (z0, z1, y0, y1, lift) => hull([{ z: z0, y: y0, w: cw * .5, h: .06, n: 3 }, { z: mix(z0, z1, .3), y: mix(y0, y1, .55), w: cw * .86, h: lift * .75, n: 2.8 }, { z: mix(z0, z1, .6), y: y1, w: cw, h: lift, n: 3 }, { z: z1, y: y1, w: cw * .98, h: lift * 1.02, n: 3 }], yard.seg(18));
  const gz0 = zn - F * .035, gzm = mix(zn, cab, side ? .95 : .55), yA = half * mix(.2, .42, 1 - k.noseDrop), yB = yA + half * k.step * .55;
  yard.add(glassAt(gz0, gzm, yA - half * .3, yA, H * .52), 'canopy', { frame: B, to: 2 }); if (!side) yard.add(glassAt(gzm + F * .03, cab - F * .02, yA, yB, H * .56), 'canopy', { frame: B, to: 2 });
  for (const [z, y, h] of side ? [[gzm, yA, H * .55], [mix(gz0, gzm, .55), yA, H * .54]] : [[gzm, yA, H * .55], [cab - F * .02, yB, H * .59], [mix(gzm, cab, .45), yB, H * .575], [mix(gz0, gzm, .58), yA, H * .5]]) yard.add(hull([{ z: z + .035, y, w: cw * 1.02, h, n: 3 }, { z: z - .035, y, w: cw * 1.02, h, n: 3 }], yard.seg(18)), 'paint', { frame: B, to: 1 });
  for (const s of [-1, 1]) yard.add(rod([s * cw * .3, yA + H * .2, gzm], [s * cw * .22, yA - H * .04, gz0 - F * .02], .03), 'paint', { frame: B, to: 1 });
  yard.add(box(.03, H * .42, .05, .01), 'steel', { frame: B, at: [0, yA + H * .2, gzm - .12] });

  // 회전축 덮개, 엔진, 흡입구와 배기구
  yard.add(hull([{ z: cab * .62, y: half * .8, w: W * .4, h: H * .12, n: 2.6 }, { z: cab * .4, y: half * .86, w: W * .66, h: (top - half) * 1.5, n: 2.8 }, { z: 0, y: half * .9, w: W * .72, h: (top - half) * 2, n: 2.8 }, { z: k.humpBack * F * .6, y: half * .86, w: W * .64, h: (top - half) * 1.7, n: 2.6 }, { z: k.humpBack * F * 1.5, y: half * .62, w: W * .3, h: H * .12, n: 2.4 }], yard.seg(16)), 'paint', { frame: B, to: 2, plate: true });
  const ew = k.engineW * F, el = k.engineL * F, ey = half * (.2 + k.engineY);
  for (const s of [-1, 1]) {
    const x = s * (W * .5 + ew * .28), ez = el * .18;
    yard.add(hull([{ z: ez + el * .46, x, y: ey, w: ew * .8, h: ew * .95, n: 3 }, { z: ez + el * .38, x, y: ey, w: ew, h: ew * 1.2, n: 3.2 }, { z: ez - el * .1, x, y: ey, w: ew * 1.04, h: ew * 1.25, n: 3 }, { z: ez - el * .42, x: x + s * ew * .1, y: ey, w: ew * .8, h: ew, n: 2.6 }, { z: ez - el * .58, x: x + s * ew * .22, y: ey + ew * .1, w: ew * .7, h: ew * .72, n: 2.6 }], yard.seg(16)), 'paint', { frame: B, to: 2, plate: true });
    yard.add(tube(ew * .34, ew * .36, .03, yard.seg(14)), 'bore', { frame: B, at: [x, ey, ez + el * .465], to: 1 }); yard.add(lathe([[0, ew * .18], [.14, ew * .1], [.2, 0]], 10), 'steel', { frame: B, at: [x, ey, ez + el * .47] });
    yard.add(tube(ew * .3, ew * .3, .03, yard.seg(14)), 'bore', { frame: B, at: [x + s * ew * .23, ey + ew * .1, ez - el * .585], to: 1 });
    for (let i = 0; i < 4; i++) yard.add(box(.015, ew * .6, .04, .004), 'bore', { frame: B, at: [x + s * ew * .52, ey, ez - el * (.2 + i * .05)] });
  }
  // 꼬리 날개와 꼬리 회전날개
  const fh = k.finUp * F, fr = k.finRoot * F, ft = k.finTip * F, fs = k.finSweep * F, tipY = ye + fh; yard.add(fin([zt + fr, zt, ye - endH * .3, endH * .45], [zt + ft - fs, zt - fs, tipY, endH * .22]), 'paint', { frame: B, to: 2, plate: true });
  if (k.finLow < -.012) yard.add(fin([zt + fr * .8, zt + fr * .1, ye, endH * .3], [zt + fr * .35, zt, ye + k.finLow * F, endH * .16]), 'paint', { frame: B, to: 2 });
  const tz = mix(0, zt, k.tailZ), ty = mix(ye, tipY, k.tailY), ts = k.tailSpan * F; for (const s of [-1, 1]) { yard.add(wing([tz + F * .03, tz - F * .022, 0, ty, .12], [tz + F * .022, tz - F * .022, s * ts, ty, .07]), 'paint', { frame: B, to: 2, plate: true }); if (has.endPlates) yard.add(fin([tz + F * .04, tz - F * .035, ty - F * .03, .07], [tz + F * .01, tz - F * .035, ty + F * .045, .05], { x: s * ts }), 'paint', { frame: B, to: 2 }); }
  const tr = (size.tailRotor ?? D * .19) / 2; yard.frame('tail', B, [has.fenestron ? 0 : -endH * .5 - .14, has.fenestron ? ye + fh * .3 : tipY - fh * .12, zt + (ft - fs * 2) * .3]);
  if (has.fenestron) { const q = fh * .42; yard.add(lathe([[-.14, q], [-.14, q * 1.16], [.14, q * 1.16], [.14, q]], yard.seg(26), 'x'), 'paint', { frame: B, at: [0, ye + fh * .3, zt + fr * .3], to: 2 }); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; yard.add(box(.03, q * .9, .1, .006), 'steel', { frame: 'tail', at: [0, Math.cos(a) * q * .5, Math.sin(a) * q * .5], rot: [a, .4, 0], to: 1, thin: true }); } }
  else if (!has.coaxial) { const n = count.tailBlades ?? 4; yard.add(tube(.1, .1, .3, 10, 'x'), 'steel', { frame: 'tail', thin: true, to: 1 }); for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; yard.add(box(.03, tr, .2, .008), 'steel', { frame: 'tail', at: [-.05, Math.cos(a) * tr * .55, Math.sin(a) * tr * .55], rot: [a, 0, 0], to: 2, thin: true }); yard.add(box(.033, tr * .12, .2, .006), 'yellow', { frame: 'tail', at: [-.05, Math.cos(a) * tr * .98, Math.sin(a) * tr * .98], rot: [a, 0, 0], thin: true }); } }

  // 짧은 날개와 무장
  const ws = k.wingSpan * F / 2 + W / 2, wz = k.wingZ * F, wy = half * k.wingY, wc = F * .062;
  for (const s of [-1, 1]) {
    yard.add(wing([wz + wc * .6, wz - wc * .5, s * W * .4, wy, .2], [wz + wc * .4, wz - wc * .45, s * ws, wy - .08, .12]), 'paint', { frame: B, to: 2, plate: true });
    const inX = s * mix(W / 2, ws, .42), outX = s * mix(W / 2, ws, .86), py = wy - .42;
    for (const x of [inX, outX]) yard.add(box(.1, .26, .8, .02), 'steel', { frame: B, at: [x, wy - .18, wz], to: 1 });
    yard.add(lathe([[-.78, .17], [-.74, .215], [.74, .215], [.8, .2], [.8, 0]], yard.seg(18)), 'paint', { frame: B, at: [inX, py - .06, wz], to: 2, plate: true });
    if (!yard.tier) for (let i = 0; i < 19; i++) { const ring = i ? i < 7 ? 1 : 2 : 0, a = ring === 1 ? i / 6 * Math.PI * 2 : i / 12 * Math.PI * 2; yard.add(tube(.032, .032, .012, 7), 'bore', { frame: B, at: [inX + Math.cos(a) * ring * .083, py - .06 + Math.sin(a) * ring * .083, wz + .806] }); }
    for (const [mx, my] of [[-.13, .06], [.13, .06], [-.13, -.22], [.13, -.22]]) { yard.add(lathe([[-.8, .06], [-.78, .085], [.6, .085], [.72, .07], [.8, .03], [.81, 0]], yard.seg(10)), 'paint', { frame: B, at: [outX + mx, py + my, wz], to: 1 }); yard.add(ball(.05, 8), 'lens', { frame: B, at: [outX + mx, py + my, wz + .77] }); for (const r of [0, Math.PI / 2]) yard.add(box(.3, .012, .18, .003), 'steel', { frame: B, at: [outX + mx, py + my, wz - .64], rot: [0, 0, r + .78] }); }
    yard.add(box(.36, .06, 1, .015), 'steel', { frame: B, at: [outX, py - .06, wz], to: 1 }); yard.add(tube(.05, .05, .5, 8), 'steel', { frame: B, at: [s * ws, wy - .08, wz], to: 1 }); yard.add(ball(.055, 8), s > 0 ? 'green' : 'tail', { frame: B, at: [s * ws, wy - .08, wz + .28] });
  }
  // 기수의 감시 장비와 기관포
  const sy = -half * k.chin * .55; yard.add(lathe([[-.2, W * .2], [-.18, W * .27], [.18, W * .27], [.2, W * .2]], yard.seg(16), 'y', .4), 'paint', { frame: B, at: [0, sy, zn + .02], to: 1 }); for (const s of [-1, 1]) yard.add(box(W * .16, .2, .02, .005), 'lens', { frame: B, at: [s * W * .12, sy, zn + .02 + W * .255], rot: [0, s * .25, 0] });
  yard.frame('chin', B, [0, -half * .92, mix(zn, cab, .55)]); yard.frame('gun', 'chin', [0, 0, 0]);
  yard.add(box(.3, .3, .62, .04), 'steel', { frame: 'chin', at: [0, -.12, -.05], to: 1 }); yard.add(lathe([[0, .24], [.16, .2], [.2, .1]], yard.seg(12), 'y'), 'steel', { frame: 'chin', at: [0, -.06, 0], rot: [Math.PI, 0, 0], to: 1 });
  yard.add(lathe([[.2, .06], [.9, .05], [.92, .034], [1.72, .03], [1.73, .05], [1.9, .05], [1.9, .018]], yard.seg(10)), 'gun', { frame: 'gun', at: [0, -.14, 0], to: 2 });
  // 착륙 장치
  const gx = k.gearX * F, gy = -half - k.gear * half * .6, gz = k.gearZ * F, wheelR = .3;
  if (has.skids) { // 썰매 모양 착륙 장치
    const z0 = gz + F * .1, z1 = gz - F * .13; for (const s of [-1, 1]) { yard.add(rod([s * gx, gy, z0], [s * gx, gy, z1], .055, 8), 'steel', { frame: B, to: 2 }); yard.add(rod([s * gx, gy, z0], [s * gx, gy + .22, z0 + .5], .055, 8), 'steel', { frame: B, to: 1 }); for (const t of [.25, .75]) yard.add(rod([s * gx, gy, mix(z0, z1, t)], [s * W * .34, -half * .8, mix(z0, z1, t)], .05, 8), 'steel', { frame: B, to: 1 }); }
  } else {
  for (const s of [-1, 1]) { yard.add(lathe([[-.1, wheelR * .7], [-.1, wheelR * .9], [0, wheelR], [.1, wheelR * .9], [.1, wheelR * .7], [.08, 0]], yard.seg(16), 'x'), 'rubber', { frame: B, at: [s * gx, gy + wheelR, gz], to: 2 }); yard.add(rod([s * W * .36, -half * .5, gz + .1], [s * gx, gy + wheelR, gz], .06), 'steel', { frame: B, to: 1 }); yard.add(rod([s * W * .4, -half * .8, gz - .5], [s * gx, gy + wheelR, gz], .04), 'steel', { frame: B }); }
  const rz = k.rearGear > 0 ? zt * k.rearGear : zn * -k.rearGear * 2.4, ry = k.rearGear > 0 ? ye - endH * .5 : -half * .8; yard.add(lathe([[-.07, .12], [0, .2], [.07, .12]], yard.seg(14), 'x'), 'rubber', { frame: B, at: [0, Math.max(gy + .2, ry - .34), rz], to: 1 }); yard.add(rod([0, ry + .1, rz + .12], [0, Math.max(gy + .2, ry - .34), rz], .045), 'steel', { frame: B });
  }
  // 주 회전날개: 날개는 돌고 있어 외곽선을 잴 때 뺀다
  const my = top + k.mast * half * .5, n = count.blades ?? 4, R = D / 2; yard.add(lathe([[0, .24], [my - half * .8, .16], [my - half * .8 + .05, .16]], yard.seg(14), 'y'), 'steel', { frame: B, at: [0, half * .8, 0], to: 1 }); yard.frame('rotor', B, [0, my, 0]);
  for (const [dy, off] of has.coaxial ? [[0, 0], [.95, .5]] : [[0, 0]]) { yard.add(lathe([[-.14, .2], [-.1, .34], [.06, .34], [.12, .18], [.14, 0]], yard.seg(16), 'y', .4), 'steel', { frame: 'rotor', at: [0, dy, 0], to: 1 }); for (let i = 0; i < n; i++) { const a = (i + off) / n * Math.PI * 2, at = r => [Math.sin(a) * r, dy + .02, Math.cos(a) * r]; yard.add(box(.17, .1, R * .13, .02), 'gun', { frame: 'rotor', at: at(R * .1), rot: [0, a, 0], to: 1, thin: true }); yard.add(wing([.2, -.26, R * .14, 0, .07], [.2, -.26, R, 0, .045]), 'steel', { frame: 'rotor', at: [0, dy + .02, 0], rot: [0, a - Math.PI / 2, 0], to: 2, thin: true }); yard.add(box(.47, .05, R * .045, .008), 'yellow', { frame: 'rotor', at: at(R * .972), rot: [0, a, 0], thin: true }); yard.add(rod([Math.sin(a + .25) * .24, dy - .3, Math.cos(a + .25) * .24], [Math.sin(a) * R * .1, dy, Math.cos(a) * R * .1], .022), 'steel', { frame: 'rotor', thin: true }); } }
  if (has.mastRadar) { yard.add(lathe([[0, .14], [.2, .12], [.22, .5], [.3, .62], [.46, .62], [.56, .48], [.6, 0]], yard.seg(24), 'y', .5), 'paint', { frame: B, at: [0, my + .2, 0], to: 2, plate: true }); }
  if (has.mastSight) yard.add(ball(.34, yard.seg(14), [1, .9, 1]), 'paint', { frame: B, at: [0, my + .48, 0], to: 2 });
  antenna(yard, { frame: B, at: [0, by + bh * .5, mix(bf, zt, .35)], h: .4, base: .03 }); yard.add(box(.03, .3, .3, .01), 'steel', { frame: B, at: [0, yB + H * .34, cab + .1], rot: [-.5, 0, 0] });

  yard.ports = { muzzle: 1.94, pod: [mix(W / 2, ws, .42), wy - .48, wz + .85] }; yard.gunDrop = -.14; yard.strobe = [0, tipY + .05, zt - fs]; yard.disk = D / 2 * 1.005; yard.cabin = { W: cw, seats: side ? [[-W * .22, yA - H * .02, mix(gz0, gzm, .75)], [W * .22, yA - H * .02, mix(gz0, gzm, .75)]] : [[0, yA - H * .02, mix(gz0, gzm, .72)], [0, yB, mix(gzm, cab, .55)]] };
  for (const [x, y, z] of yard.cabin.seats) { yard.add(box(W * .34, H * .36, .14, .03), 'cloth', { frame: B, at: [x, y - H * .08, z - .22], thin: true }); yard.add(ball(.14, 10), 'steel', { frame: B, at: [x, y + H * .1, z], thin: true }); yard.add(box(W * .3, H * .16, .24, .04), 'cloth', { frame: B, at: [x, y - H * .06, z], thin: true }); }
  yard.spots = ['right', 'left'].flatMap(view => { const s = view === 'right' ? 1 : -1; return [{ is: 'emblem', zone: B, view, at: [s, mix(by, ye, .3), mix(bf, zt, .42)], size: bh * .62 }, { is: 'short', zone: B, view, at: [s, ye + fh * .45, zt + fr * .32 - fs * .5], size: .24 }, { is: 'long', zone: B, view, at: [s, -half * .25, mix(0, bf, .4)], size: .2 }]; });
  return yard;
}
void glassBlock;

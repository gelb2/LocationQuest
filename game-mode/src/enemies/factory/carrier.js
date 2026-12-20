// 장갑차의 뼈대. 바퀴(8×8·6×6)와 궤도를 함께 다루고, 무장은 포탑이나 원격 무장대다. 앞은 +z.
import { antenna, box, cable, glassBlock, grille, hatch, lamp, lathe, loft, machineGun, mirrorRing, mix, shackle, side, smoke, tube, tyre, weaponStation } from './kit.js';
import { runningGear } from './tank.js';

// 차체의 갈래(has.hull): box 상자, boat 배처럼 앞코가 뾰족하고 옆이 허리에서 꺾이는 것. 포탑의 갈래(has.turretShape): plates 각진 것, cone 낮은 원뿔.
export const tune = ({ has = {} }) => ({
  ...has.hull === 'boat' ? { nose: [.52, .4, .64], glacis: [.26, .14, .4], blunt: [.02, 0, .08], under: [.18, .1, .28], lean: [.24, .1, .38], belly: [.34, .15, .6], waist: [.42, .3, .6], bow: [.22, .06, .4], crown: [0, -.1, .06] } : {},
  ...has.turretShape === 'cone' ? { turWide: [.46, .34, .6], turHigh: [.17, .1, .28], turSlope: [.4, .15, .65], over: [0, -.2, .2], ring: [.12, -.02, .24], turLong: [.16], turShift: [.45] } : {},
});
export const knobs = {
  bow: [0],
  high: [1, .8, 1.12], long: [1, .9, 1.02], roof: [.78, .55, .98], clear: [.19, .13, .27], nose: [.5, .28, .68], glacis: [.22, .06, .42], under: [.1, .02, .24], rear: [.02, -.06, .1], rise: [0, -.08, .1], waist: [.52, .36, .72], lean: [.1, 0, .3], belly: [.12, 0, .3], body: [.96, .84, 1], chin: [.5, .2, .8], blunt: [.08, 0, .3], rearCut: [.04, 0, .2], crown: [0, -.06, .08],
  wheelR: [.2, .15, .27], first: [.34, .22, .44], last: [-.32, -.45, -.2], pairA: [0, -.05, .05], pairB: [0, -.05, .05], tread: [.13, .09, .18],
  idler: [.42, .34, .47], idlerY: [.3, .2, .42], drive: [-.43, -.48, -.34], driveY: [.3, .2, .42], track: [.16, .12, .2], skirt: [.36, .2, .55], skirtFront: [.44, .3, .5], skirtBack: [-.44, -.5, -.2],
  ring: [0, -.22, .18], turLong: [.3, .12, .46], turWide: [.62, .3, .85], turHigh: [.2, .06, .34], turSlope: [.2, .02, .5], turShift: [.45, .3, .62], over: [.1, -.3, .34], gunY: [.5, .3, .75], top: [.05, 0, .2], offset: [0, -.12, .12],
};
export const poses = { turret: [0, -Math.PI, Math.PI], gun: [0, -.15, .5] };

export function carrier(yard, { size, k: given = {}, has = {}, count = {} }) {
  const k = Object.fromEntries(Object.entries(knobs).map(([name, [value]]) => [name, given[name] ?? value]));
  const wheeled = has.wheeled, L = size.hull ?? size.length * k.long, W = size.width, H = size.height * k.high, Z = L / 2, roof = k.roof * H, low = k.clear * H, nose = k.nose * H, waist = mix(low, roof, k.waist), gz = Z - k.glacis * L, hw = W * k.body / 2, lean = k.lean * hw;
  yard.frame('body', 'root', [0, 0, 0]); const B = 'body', tw = (wheeled ? k.tread : k.track) * W, gx = W / 2 - tw / 2 - .03, inner = W - tw * 2 - .14, brow = roof + k.rise * H * .5, tail = -Z + k.rear * L;

  // 몸통: 배 바닥에서 허리까지 벌어지고 지붕으로 좁아지는 세 고리. 앞코와 앞 비탈은 옆모습에서 온다.
  const shell = (x, y, zr, zf) => [[x, y, zr], [x, y, zf], [-x, y, zf], [-x, y, zr]];
  const blunt = k.blunt * H, lip = Math.min(waist, nose), upper = [shell(hw - .02, lip - .1 - blunt, -Z + .03 + k.rearCut * L * .3, Z - .05), shell(hw, lip, -Z + .01, Z - .03), shell(hw, waist, mix(-Z, tail, .5), mix(Z, gz, Math.max(0, (waist - nose) / Math.max(.05, brow - nose)))), shell(hw - lean, roof, tail, gz)].map((ring, i) => { const pinch = 1 - k.bow * [1, 1, .8, .45][Math.min(3, i)]; return ring.map(([x, y, z]) => [z > 0 ? x * pinch : x, y, z]); }).map((ring, i, all) => i === all.length - 1 ? ring.map(([x, y, z]) => [x, z < 0 ? y + k.crown * H : y, z]) : ring);
  if (waist - nose < .03) upper.splice(2, 1);
  yard.add(loft(upper.map(r => [r[0], r[1], r[2], r[3]]), { crease: .3 }), 'paint', { frame: B, to: 2, plate: true });
  yard.add(side([[-Z + .1 + k.rearCut * L, low], [Z - k.under * L, low], [Z - .04, Math.max(low + .1, lip - .08 - blunt)], [Z - .1, lip], [-Z + .06, lip], [-Z + .06, mix(low, lip, .55)]], inner * (1 - (wheeled ? k.belly : 0) * .4), { bevel: .04, lean: y => wheeled ? k.belly * hw * .5 * Math.max(0, 1 - (y - low) / Math.max(.1, nose - low)) : 0 }), 'paint', { frame: B, to: 2, plate: true });
  const slope = Math.atan2(brow - nose, Math.max(.05, Z - gz)), on = t => [mix(Z - .03, gz, t), mix(nose, roof, t)];

  // 앞: 물막이 판, 조종수 해치, 전조등, 고리
  const [vz, vy] = on(.38); yard.add(box(hw * 1.5, .035, (Z - gz) / Math.cos(slope) * .42, .01), 'paint', { frame: B, at: [0, vy + .03, vz + .01], rot: [slope, 0, 0], to: 1, plate: true });
  const dx = (has.driverSide ?? 1) * W * .2; hatch(yard, { frame: B, x: dx, y: roof - .02, z: gz - .34, r: .3, periscopes: 0, h: .09 }); for (const a of [-.35, 0, .35]) glassBlock(yard, { frame: B, at: [dx + Math.sin(a) * .42, roof + .05, gz - .34 + Math.cos(a) * .42], yaw: a, w: .2 });
  for (const s of [-1, 1]) {
    const [lz, ly] = on(.16); lamp(yard, { frame: B, at: [s * hw * .72, ly + .09, lz] }); shackle(yard, { frame: B, at: [s * hw * .42, nose - .16, Z - .06] });
    lamp(yard, { frame: B, at: [s * hw * .84, waist + .05, -Z - .02], lens: 'tail', w: .14, h: .1, back: true });
    yard.add(box(.02, .16, .24, .006), 'steel', { frame: B, at: [s * (hw + .12), roof - .02, gz + .1], thin: true }); yard.add(cable([[s * (hw - lean), roof - .08, gz + .02], [s * (hw + .06), roof - .04, gz + .08], [s * (hw + .12), roof - .02, gz + .1]], .012), 'steel', { frame: B, thin: true });
  }
  // 뒤: 병력 문(램프)과 손잡이, 옆: 상자와 손잡이 줄, 위: 병력 해치와 엔진 격자
  const doorH = (roof - low) * .72; if (has.sideDoor) { // 뒤에 엔진이 있는 차는 둘째와 셋째 바퀴 사이 옆으로 내린다
    grille(yard, { frame: B, at: [0, roof + .02, -Z * .72], w: W * .5, d: L * .12, n: 8 }); for (const s of [-1, 1]) { yard.add(box(.03, (roof - low) * .5, L * .08, .012), 'paint', { frame: B, at: [s * (hw - lean * .3), mix(low, roof, .56), L * .01], rot: [0, 0, s * Math.atan2(lean, roof - waist) * .7], to: 1, plate: true }); yard.add(tube(.15, .15, L * .17, yard.seg(12)), 'paint', { frame: B, at: [s * (hw - lean * .6), roof - .06, -L * .3], to: 1 }); } yard.add(box(inner * .5, doorH * .4, .05, .02), 'paint', { frame: B, at: [0, mix(low, roof, .6), -Z - .01], to: 1, plate: true });
  } else { yard.add(box(inner * .74, doorH, .06, .02), 'paint', { frame: B, at: [0, low + doorH * .58, -Z - .01], rot: [Math.atan2(tail + Z, roof - low) * .5, 0, 0], to: 1, plate: true }); yard.add(box(.42, doorH * .66, .03, .01), 'paint', { frame: B, at: [.12, low + doorH * .58, -Z - .05], plate: true }); }
  for (const s of [-1, 1]) {
    yard.add(box(.2, .3, .16, .02), 'steel', { frame: B, at: [s * hw * .74, waist - .22, -Z - .07], to: 1 });
    const bl = L * .14; for (const z of [-L * .34, -L * .18]) yard.add(box(.16, (roof - waist) * .62, bl, .02), 'paint', { frame: B, at: [s * (hw - lean * .45 - .05), mix(waist, roof, .48), z], rot: [0, 0, s * Math.atan2(lean, roof - waist)], to: 1, plate: true, loose: true });
    for (const z of [L * .02, L * .14]) yard.add(box(.03, (roof - waist) * .6, L * .1, .008), 'paint', { frame: B, at: [s * (hw - lean * .5 + .012), mix(waist, roof, .5), z], rot: [0, 0, s * Math.atan2(lean, roof - waist)], plate: true });
    yard.add(cable([[s * (hw - lean - .04), roof + .02, gz - .7], [s * (hw - lean - .03), roof + .09, gz - .75], [s * (hw - lean), roof + .09, -Z * .55], [s * (hw - lean - .04), roof + .02, -Z * .6]], .013, 5, 5), 'steel', { frame: B });
    hatchPlate(yard, B, s * hw * .36, roof, -Z * .66, hw * .52, L * .13); antenna(yard, { frame: B, at: [s * (hw - lean) * .9, roof, -Z * .86], h: 1.9 });
    for (const z of [.3, 0, -.3]) yard.add(box(.014, .05, .16, .004), 'steel', { frame: B, at: [s * (hw + .01), waist + .04, z * L] });
  }
  grille(yard, { frame: B, at: [-dx * 1.1, roof + .02, gz - .5], w: W * .3, d: L * .11, n: 7 }); yard.add(tube(.09, .09, L * .16, yard.seg(12)), 'steel', { frame: B, at: [-(hw - .07), mix(waist, roof, .75), gz - L * .12], to: 1 });

  const n = count.wheels ?? (wheeled ? 4 : 6), R = k.wheelR * H * (wheeled ? 1 : .72);
  if (wheeled) {
    const line = Array.from({ length: n }, (_, i) => mix(k.first, k.last, i / (n - 1)) * L + (i === 1 ? k.pairA * L : i === n - 2 ? k.pairB * L : 0));
    for (const z of line) for (const s of [-1, 1]) {
      tyre(yard, { x: s * gx, y: R, z, r: R, width: tw, side: s });
      yard.add(tube(.07, .07, W * .3, 8, 'x'), 'steel', { at: [s * W * .22, R, z] }); yard.add(box(.12, R * .9, .16, .03), 'steel', { at: [s * (gx - tw * .8), R * 1.3, z] });
      // 바퀴집 테
      const arch = []; for (let a = 0; a <= 8; a++) { const t = a / 8 * Math.PI; arch.push([z + Math.cos(t) * R * 1.2, R + Math.sin(t) * R * 1.16]); } if (!yard.tier) for (let a = 0; a < 8; a++) { const [z0, y0] = arch[a], [z1, y1] = arch[a + 1]; yard.add(box(tw * .9, .025, Math.hypot(z1 - z0, y1 - y0) * 1.06, .004), 'paint', { frame: B, at: [s * gx, (y0 + y1) / 2, (z0 + z1) / 2], rot: [Math.atan2(y0 - y1, z1 - z0) + Math.PI, 0, 0] }); }
    }
    yard.add(box(inner * .8, .16, L * .72, .04), 'steel', { frame: B, at: [0, low - .02, 0], to: 1 });
  } else {
    runningGear(yard, { L, H, k, n, gx, tw, inner, R, frontDrive: has.frontDrive ?? true, pitch: .16 });
    const z0 = k.skirtBack * L, z1 = k.skirtFront * L, p = 5, pl = (z1 - z0) / p, sk = k.skirt * H, top = Math.min(waist, roof - .1);
    for (const s of [-1, 1]) for (let i = 0; i < p; i++) yard.add(side([[-pl / 2 + .008, sk], [pl / 2 - .008, sk], [pl / 2 - .008, Math.max(top, sk + .12)], [-pl / 2 + .008, Math.max(top, sk + .12)]], .04, { bevel: .012 }), 'paint', { frame: B, at: [s * (W / 2 - .02), 0, z0 + pl * (i + .5)], to: 2, plate: true });
  }

  // 무장
  const T = 'turret', tx = k.offset * W, tz = k.ring * L; yard.frame(T, B, [tx, roof, tz]); const th = k.turHigh * H, tl = k.turLong * L, w = k.turWide * W / 2, cal = size.calibre ?? .03;
  if (has.turret !== false) {
    const round = has.turretShape === 'cone', f = round ? w * .9 : tl * k.turShift, r = round ? -w * .9 : f - tl, inset = k.turSlope * Math.min(w, .6), plan = [[w * .78, r], [w, r * .55], [w * .94, f * .42], [w * .5, f]], ringAt = (y, q, pull = 0) => mirrorRing(plan.map(([x, z], i) => [Math.max(.1, x - q), y, z - (i === 3 ? pull : i === 0 ? -pull * .3 : 0)]));
    const cone = has.turretShape === 'cone'; if (cone) yard.add(lathe([[0, w], [th * .12, w], [th * .8, w * (1 - k.turSlope)], [th * .95, w * (.92 - k.turSlope)], [th, w * (.7 - k.turSlope * .6)], [th, 0]], yard.seg(30), 'y', .35), 'paint', { frame: T, to: 2, plate: true, is: 'turretCone' });
    else yard.add(loft([ringAt(0, .04), ringAt(th * .3, 0), ringAt(th * .94, inset, inset), ringAt(th, inset + .03, inset + .04)], { crease: .3 }), 'paint', { frame: T, to: 2, plate: true, is: 'turretPlates' }); yard.add(tube(w * .84, w * .88, .1, yard.seg(26), 'y'), 'steel', { frame: T, to: 1 });
    const gy = th * k.gunY, g0 = f - inset * .4, tip = Math.max(g0 + .9, Z + k.over * L - tz), gl = tip - g0, ro = Math.max(.026, cal * .5 + .018); yard.frame('gun', T, [0, gy, 0]);
    yard.add(loft([mirrorRing([[.2, -th * .32, 0], [.2, th * .32, 0]]), mirrorRing([[.13, -th * .2, .34], [.13, th * .2, .34]])], { crease: .3 }), 'paint', { frame: T, at: [0, gy, g0 - .14], to: 1 });
    yard.add(lathe([[g0, ro * 2], [g0 + gl * .22, ro * 1.9], [g0 + gl * .23, ro * 1.25], [tip - .26, ro], [tip - .25, ro * 1.7], [tip - .02, ro * 1.7], [tip, ro * 1.5], [tip, cal * .5], [tip - .1, cal * .5]], yard.seg(14), 'z', .35), 'gun', { frame: 'gun', to: 2 }); for (const t of [.3, .5, .7]) yard.add(tube(ro * 1.35, ro * 1.35, .03, 10), 'steel', { frame: 'gun', at: [0, 0, g0 + gl * t] });
    yard.add(tube(.018, .014, .5, 8), 'gun', { frame: T, at: [-.2, gy, g0 + .2] });
    hatch(yard, { frame: T, x: w * .42, y: th - .01, z: r * .25, r: Math.min(.3, w * .42), periscopes: 5, h: .1 }); if (w > .7 && !cone) hatch(yard, { frame: T, x: -w * .42, y: th - .01, z: r * .25, r: Math.min(.28, w * .4), periscopes: 4, h: .08 });
    yard.add(box(.3, .26 + k.top * H, .34, .03), 'paint', { frame: T, at: [-w * .4, th + .1, f * .42], to: 1 }); yard.add(box(.2, .12, .02, .004), 'lens', { frame: T, at: [-w * .4, th + .14, f * .42 + .175] });
    for (const s of [-1, 1]) { smoke(yard, { frame: T, at: [s * w * .84, th * .6, f * .52], count: 4, rows: 2, s }); if (!cone) yard.add(box(.12, th * .5, tl * .3, .02), 'paint', { frame: T, at: [s * (w * .96 - inset * .4), th * .5, r * .45], to: 1, plate: true }); if (has.missile) { yard.add(box(.26, .3, 1.2, .03), 'paint', { frame: T, at: [s * (w + .1), th * .62, 0], to: 1, plate: true }); yard.add(tube(.08, .08, .02, 10), 'bore', { frame: T, at: [s * (w + .1), th * .62, .605] }); } }
    antenna(yard, { frame: T, at: [w * .5, th, r * .85], h: 1.6 });
    yard.ports = { muzzle: tip + .04, coax: [-.2, gy, g0 + .5], eject: [w * .5, th * .6, .1], missile: [w + .1, th * .62, .7] };
  } else {
    const s = .9 + k.top * 2.5, gy = .42 * s + th; yard.frame('gun', T, [0, gy, 0]);
    yard.add(lathe([[0, .46], [th * .5, .44], [th, .34], [th + .02, 0]], yard.seg(20), 'y', .3), 'paint', { frame: T, to: 2, plate: true }); for (const q of [-1, 1]) yard.add(box(.06, .42 * s, .4 * s, .02), 'paint', { frame: T, at: [q * .2 * s, th + .3 * s, 0], to: 2 });
    yard.add(box(.15, .18, .62, .02), 'gun', { frame: 'gun', at: [0, 0, .1], to: 1 }); yard.add(tube(.042, .04, .42, yard.seg(10)), 'gun', { frame: 'gun', at: [0, .02, .6], to: 1 }); yard.add(tube(.026, .022, 1.15, yard.seg(8)), 'gun', { frame: 'gun', at: [0, .02, .98], to: 2 }); yard.add(tube(.034, .034, .08, 8), 'steel', { frame: 'gun', at: [0, .02, 1.52] });
    yard.add(box(.3 * s, .3 * s, .4 * s, .025), 'paint', { frame: T, at: [.38 * s, th + .4 * s, .05], to: 1, plate: true }); for (const y of [-.06, .07]) yard.add(tube(.055, .055, .02, 12), 'lens', { frame: T, at: [.38 * s, th + .4 * s + y, .05 + .21 * s] }); yard.add(box(.24, .28, .42, .02), 'paint', { frame: T, at: [-.36 * s, th + .36 * s, .02], to: 1 }); yard.add(box(.14, .04, .1, .006), 'brass', { frame: T, at: [-.18 * s, th + .46 * s, .04] });
    for (const q of [-1, 1]) smoke(yard, { frame: T, at: [q * .46, th * .7, .22], count: 4, rows: 2, s: q }); hatch(yard, { frame: B, x: tx - .1, y: roof - .01, z: tz - .95, r: .34, periscopes: 7, h: .1 });
    yard.ports = { muzzle: 1.6, coax: [.1, gy, 1.5], eject: [.2, gy, .1], missile: [.38 * s, th + .4 * s, .4] };
  }
  yard.vary('지붕 위 무장·승무원', B, [-hw * .85, roof + .02, -Z * .8], [hw * .85, roof + 1.1, tz + tl * .5]); if (has.turret !== false) yard.vary('포탑 위 조준경·승무원', T, [-w, th, -tl * .7], [w, th + 1, tl * .5]); yard.vary('뒤에 단 짐', B, [-hw, low + .3, -Z - .7], [hw, roof + .25, -Z - .08]);
  yard.spots = [
    ...['right', 'left'].flatMap(view => { const s = view === 'right' ? 1 : -1, y = mix(waist, roof, .5); return [{ is: 'emblem', zone: B, view, at: [s * hw, y, L * .27], size: .3 }, { is: 'short', zone: B, view, at: [s * hw, y, L * .08], size: .3 }]; }),
    { is: 'long', zone: B, view: 'front', at: [-hw * .4, nose + .12, Z], size: .12 }, { is: 'short', zone: B, view: 'rear', at: [-hw * .62, roof - .22, -Z], size: .2 }, { is: 'emblem', zone: B, view: 'rear', at: [hw * .62, roof - .22, -Z], size: .16 },
  ];
  yard.roll = R;
  return yard;
}
function hatchPlate(yard, frame, x, y, z, w, d) { yard.add(box(w, .06, d, .015), 'paint', { frame, at: [x, y + .03, z], to: 1, plate: true }); yard.add(box(w * .3, .03, .05, .006), 'steel', { frame, at: [x, y + .075, z + d * .2] }); for (const e of [-1, 1]) yard.add(box(.1, .05, .05, .008), 'steel', { frame, at: [x + e * w * .3, y + .05, z - d / 2 - .01] }); }

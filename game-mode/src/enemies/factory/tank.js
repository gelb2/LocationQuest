// 주력전차와 궤도 장갑차의 뼈대. 값은 자동기계가 사진에서 재어 준다. 앞은 +z, 바닥은 y = 0, 길이는 미터.
import { alongTrack, antenna, basket, box, cable, glassBlock, grille, hatch, lamp, lathe, loft, machineGun, mirrorRing, mix, roadWheel, rod, shackle, side, smoke, sprocket, trackBand, trackPath, trackShoe, tube, weaponStation } from './kit.js';

/** 사진에 맞춰 움직이는 값: [처음 값, 아래 끝, 위 끝]. 높이는 전체 높이, z 는 차체 길이, 너비는 전체 너비에 대한 비다. */
export const knobs = {
  high: [1, .84, 1.1], long: [.8, .68, 1],   deck: [.6, .48, .74], clear: [.18, .14, .25], nose: [.42, .26, .55], glacis: [.17, .04, .36], under: [.09, .03, .2], brow: [0, -.1, .06], engine: [.02, -.02, .12], engineFrom: [-.2, -.34, -.05], tail: [.02, -.04, .1], body: [.93, .82, 1],
  ring: [-.01, -.12, .12], turFront: [.25, .12, .36], turRear: [.36, .16, .5], turWide: [.88, .55, 1], turNose: [.42, .2, .85], turTail: [.8, .4, 1], shoulderF: [.1, 0, .28], shoulderR: [-.14, -.4, .02], turLean: [.07, 0, .26], bustle: [.1, 0, .5], roofFront: [.1, 0, .6], roofRear: [.02, 0, .3], wedge: [.45, .1, .9],
  gunY: [.5, .25, .72], over: [.22, .02, .4], evac: [.47, .25, .75],
  wheelR: [.135, .1, .17], first: [.33, .2, .41], last: [-.3, -.4, -.2], idler: [.43, .36, .47], idlerY: [.3, .2, .4], drive: [-.43, -.48, -.36], driveY: [.31, .2, .42], track: [.17, .12, .2],
  skirt: [.36, .2, .52], skirtFront: [.46, .3, .5], skirtBack: [-.4, -.5, -.2], cupX: [.2, .1, .3], cupZ: [-.02, -.16, .08], top: [.08, 0, .24],
};
/** 카메라와 함께 사진마다 움직이는 것. */
export const poses = { turret: [0, -Math.PI, Math.PI], gun: [0, -.15, .3] };

export function tank(yard, { size, k: given = {}, has = {}, count = {} }) {
  const k = Object.fromEntries(Object.entries(knobs).map(([name, [value]]) => [name, given[name] ?? value]));
  const L = size.hull ?? size.length * k.long, W = size.width, H = size.height * k.high, Z = L / 2, deck = k.deck * H, low = k.clear * H, nose = k.nose * H, tw = k.track * W, gx = W / 2 - tw / 2 - .05;
  yard.frame('body', 'root', [0, 0, 0]);
  const B = 'body', hullW = W * k.body, inner = W - tw * 2 - .16, shelf = mix(low, deck, .5), engineY = deck + k.engine * H, gz = Z - k.glacis * L, brow = deck + k.brow * H;

  // 차체: 궤도 사이의 아래 몸통과 궤도 위로 넓어진 위 몸통
  yard.add(side([[-Z + .12 + max0(k.tail) * L, low], [Z - k.under * L, low], [Z - .02, nose - .05], [gz, shelf + .02], [-Z + .05, shelf + .02]], inner, { bevel: .03 }), 'paint', { frame: B, to: 2, plate: true });
  yard.add(side([[-Z + k.tail * L, shelf], [Z - .25, shelf + (nose - shelf) * .4], [Z, nose], [gz, brow], [k.engineFrom * L + .1, deck], [k.engineFrom * L - .1, engineY], [-Z, engineY]], hullW, { bevel: .035 }), 'paint', { frame: B, to: 2, plate: true });
  const slope = Math.atan2(brow - nose, Z - gz), along = t => [mix(Z, gz, t), mix(nose, brow, t)];
  const onGlacis = (geo, mat, x, t, lift, more = {}) => { const [z, y] = along(t); yard.add(geo, mat, { frame: B, at: [x, y + lift * Math.cos(slope), z + lift * Math.sin(slope)], rot: [slope, 0, 0], ...more }); };

  // 앞: 조종수 해치와 잠망경, 전조등, 견인 고리와 밧줄, 흙받이
  const dx = (has.driverSide ?? 0) * W * .2;
  onGlacis(box(.8, .09, .62, .03), 'paint', dx, .9, .05, { to: 1, plate: true });
  for (const x of [-.24, 0, .24]) glassBlock(yard, { frame: B, at: [dx + x, brow + .06, gz - .02], w: .2, h: .12, d: .14 });
  for (const s of [-1, 1]) {
    lamp(yard, { frame: B, at: [s * hullW * .38, mix(nose, brow, .42) + .1, mix(Z, gz, .42) + .02] });
    shackle(yard, { frame: B, at: [s * inner * .34, nose - .1, Z - .06] });
    yard.add(box(tw + .06, .035, .5, .01), 'paint', { frame: B, at: [s * gx, nose + .05, Z - .2], rot: [.3, 0, 0], to: 1 });
    yard.add(box(tw + .02, .34, .025, .006), 'rubber', { frame: B, at: [s * gx, nose - .16, Z + .02], rot: [-.12, 0, 0], to: 1 });
    yard.add(box(tw, .36, .025, .006), 'rubber', { frame: B, at: [s * gx, shelf - .1, -Z + .02], rot: [.1, 0, 0], to: 1 });
    lamp(yard, { frame: B, at: [s * hullW * .42, engineY - .16, -Z - .03], lens: 'tail', w: .18, h: .1, back: true });
    shackle(yard, { frame: B, at: [s * inner * .34, shelf - .06, -Z + .02] });
  }
  if (!yard.tier) {
    const [az, ay] = along(.22); yard.add(cable([[-inner * .4, ay + .05, az], [-inner * .2, ay + .02, az + .14], [inner * .2, ay + .02, az + .14], [inner * .4, ay + .05, az]], .02, 5, 8), 'steel', { frame: B });
    for (const s of [-1, 1]) yard.add(cable([[s * hullW * .46, deck + .03, gz - .2], [s * hullW * .44, deck + .03, 0], [s * hullW * .46, deck + .03, -Z * .5], [s * hullW * .4, engineY + .03, -Z + .2]], .019, 5, 6), 'steel', { frame: B });
  }
  // 기관실 위: 격자와 덮개, 뒤 배기구
  const ez0 = k.engineFrom * L - .2, ed = ez0 + Z - .15;
  for (const s of [-1, 1]) grille(yard, { frame: B, at: [s * hullW * .25, engineY + .025, ez0 - ed * .72], w: hullW * .4, d: ed * .42, n: 10 });
  yard.add(box(hullW * .86, .05, ed * .42, .015), 'paint', { frame: B, at: [0, engineY + .03, ez0 - ed * .24], to: 1, plate: true });
  for (const s of [-1, 1]) { yard.add(box(.3, .03, .36, .01), 'steel', { frame: B, at: [s * hullW * .3, engineY + .065, ez0 - ed * .24] }); yard.add(tube(.09, .09, .06, yard.seg(12), 'y'), 'steel', { frame: B, at: [s * hullW * .12, engineY + .07, ez0 - ed * .3] }); }
  grille(yard, { frame: B, at: [0, (engineY + shelf) / 2 + .05, -Z + k.tail * L * .5 - .02], w: hullW * .62, d: (engineY - shelf) * .6, n: 7, rot: [-Math.PI / 2, 0, 0] });
  yard.add(box(.34, .4, .2, .02), 'paint', { frame: B, at: [hullW * .34, (engineY + shelf) / 2, -Z - .06], to: 1 });

  const R = k.wheelR * H, n = count.wheels ?? 7;
  runningGear(yard, { L, H, k, n, gx, tw, inner, R, frontDrive: has.frontDrive, pitch: size.pitch });

  // 옆 치마: 앞쪽은 두꺼운 장갑, 뒤쪽은 얇은 판
  const top = deck - .04, sk = k.skirt * H, z0 = k.skirtBack * L, z1 = k.skirtFront * L, panels = count.skirts ?? 7, pl = (z1 - z0) / panels;
  for (const s of [-1, 1]) {
    yard.add(box(W / 2 - inner / 2 + .02, .05, L * .94, .012), 'paint', { frame: B, at: [s * (W / 4 + inner / 4 - .02), deck - .05, -L * .012], to: 1 });
    for (let i = 0; i < panels; i++) {
      const heavy = i >= panels - 3, t = heavy ? .07 : .03, z = z0 + pl * (i + .5), cut = i === 0 ? .14 * H : 0, px = s * (W / 2 - t / 2);
      yard.add(side([[-pl / 2 + .008, sk + cut], [pl / 2 - .008, sk], [pl / 2 - .008, top], [-pl / 2 + .008, top]], t, { bevel: .012 }), 'paint', { frame: B, at: [px, 0, z], to: 2, plate: true });
      for (const e of [-.32, .32]) { yard.add(box(.025, .16, .07, .006), 'steel', { frame: B, at: [px + s * (t / 2 + .012), top - .12, z + e * pl] }); yard.add(tube(.02, .02, .03, 6, 'x'), 'steel', { frame: B, at: [px + s * (t / 2 + .014), sk + .12 + cut, z + e * pl] }); }
      if (has.era && i > 0) for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) yard.add(box(.12, (top - sk) * .42, pl * .44, .015), 'paint', { frame: B, at: [s * (W / 2 + .05), mix(sk, top, .27 + b * .46), z + (a - .5) * pl * .48], to: 1 });
    }
  }
  if (has.era) for (let r = 0; r < 3; r++) for (let c = -3; c <= 3; c++) if (Math.abs(c * .36 - dx) > .5 || r < 2) onGlacis(box(.32, .1, .3, .015), 'paint', c * .36, .22 + r * .25, .07, { to: 1 });

  // 포탑: 위에서 본 여덟 모서리를 아래·어깨·지붕 세 높이로 쌓는다
  const tz = k.ring * L, T = 'turret', base = deck + .05, roof = H - base; yard.frame(T, B, [0, base, tz]);
  const f = k.turFront * L, r = -k.turRear * L, w = k.turWide * W / 2, lean = k.turLean * W / 2, plan = [[k.turTail * w, r], [w, Math.max(r + .25, k.shoulderR * L)], [w, Math.min(f - .2, k.shoulderF * L)], [k.turNose * w, f]];
  const ringAt = (y, inset, pull = 0) => mirrorRing(plan.map(([x, z], i) => [Math.max(.12, x - inset), typeof y === 'function' ? y(z) : y, z - (i === 3 ? pull : i === 0 ? -pull * .25 : 0)]));
  const roofY = z => roof - (z > 0 ? k.roofFront * roof * Math.pow(Math.max(0, z / f), 1.4) : k.roofRear * roof * Math.max(0, z / r)), lowY = z => z < -.2 * L * .9 ? k.bustle * roof : 0, waist = k.wedge * roof;
  const shoulder = z => Math.max(Math.min(waist, roofY(z) - .08), lowY(z) + .05);
  yard.add(loft([ringAt(lowY, lean * .5 + .03, has.wedge ? .55 : .12), ringAt(shoulder, 0), ringAt(z => roofY(z) - .03, lean * .92, .05), ringAt(roofY, lean + .03, .09)], { crease: .3 }), 'paint', { frame: T, to: 2, plate: true });
  yard.add(tube(Math.min(w * .82, 1.12), Math.min(w * .86, 1.16), .16, yard.seg(30), 'y'), 'steel', { frame: T, at: [0, -.02, 0], to: 1 });

  // 포방패와 포. 포신은 뒤로 밀리는 무리에 있다.
  const gy = k.gunY * roof, mz = f - .12, cal = size.calibre ?? .12, ro = cal * .5 + .035, tip = Z + k.over * L - tz;
  yard.frame('gun', T, [0, gy, 0]);
  yard.add(loft([mirrorRing([[.46, -.3 * roof, 0], [.46, .3 * roof, 0]]), mirrorRing([[.4, -.26 * roof, .28], [.4, .24 * roof, .28]]), mirrorRing([[.24, -.17 * roof, .5], [.24, .16 * roof, .5]])].map(ring => ring.map(([x, y, z]) => [x * (cal > .06 ? 1 : .6), y, z])), { crease: .3 }), 'paint', { frame: T, at: [0, gy, mz - .18], to: 1, plate: true });
  const g0 = mz + .1, gl = tip - g0, ez = g0 + gl * k.evac;
  const barrel = [[g0, ro * 1.5], [g0 + gl * .12, ro * 1.42], [g0 + gl * .125, ro * 1.22], [ez - .42, ro * 1.18], [ez - .36, ro * 1.75], [ez + .3, ro * 1.75], [ez + .36, ro * 1.12], [tip - .34, ro], [tip - .33, ro * 1.16], [tip - .02, ro * 1.16], [tip, ro * 1.08], [tip, cal * .5], [tip - .25, cal * .5]];
  yard.add(lathe(barrel, yard.seg(18), 'z', .35), 'paint', { frame: 'gun', to: 2 });
  yard.add(tube(cal * .49, cal * .49, .02, yard.seg(12)), 'bore', { frame: 'gun', at: [0, 0, tip - .2], to: 1 });
  for (const t of [.22, .34, .68, .82]) yard.add(tube(ro * 1.3, ro * 1.3, .04, yard.seg(16)), 'steel', { frame: 'gun', at: [0, 0, g0 + gl * t] });
  yard.add(box(.07, .12, .07, .01), 'steel', { frame: 'gun', at: [0, ro * 1.2 + .05, tip - .12] });
  yard.add(tube(.02, .016, .3, 8), 'gun', { frame: T, at: [.27, gy + .05, mz + .42] });

  // 지붕: 차장 해치와 조준경, 탄약수 해치, 무장대, 조준경 상자
  const rise = k.top * H, cx = k.cupX * W, cz = k.cupZ * L, at = (x, z) => [x, roofY(z) - .01, z];
  const side1 = has.cupolaLeft ? -1 : 1, [, cy] = at(0, cz);
  if (has.station !== false) weaponStation(yard, { frame: T, x: side1 * cx, y: cy + .08, z: cz + .62, size: Math.min(1.1, .55 + rise * 1.2) });
  hatch(yard, { frame: T, x: side1 * cx, y: cy, z: cz, r: .38, periscopes: 8, h: .16 });
  if (!has.autoloader) { hatch(yard, { frame: T, x: -side1 * cx, y: at(0, cz - .2)[1], z: cz - .2, r: .34, periscopes: 1 }); machineGun(yard, { frame: T, at: [-side1 * (cx + .1), at(0, cz)[1] + .34, cz + .35], length: .7, r: .016, box: [.09, .12, .42] }); }
  yard.add(lathe([[0, .2], [.16, .2], [.18, .17], [.2, .2], [.46, .19], [.5, .14], [.5, 0]], yard.seg(16), 'y', .3), 'paint', { frame: T, at: at(-side1 * cx * 1.05, f * .42), to: 1 });
  yard.add(box(.22, .15, .02, .004), 'lens', { frame: T, at: [-side1 * cx * 1.05, roofY(f * .42) + .32, f * .42 + .19] });
  const sx = side1 * cx * .98, sz = f * .5; yard.add(box(.5, .26, .62, .03), 'paint', { frame: T, at: [sx, roofY(sz) + .1, sz], to: 1, plate: true }); yard.add(box(.36, .16, .02, .004), 'lens', { frame: T, at: [sx, roofY(sz) + .11, sz + .315] });
  for (const s of [-1, 1]) { // 탄약칸 덮개, 손잡이, 연막탄, 안테나
    yard.add(box(w * .62, .03, Math.max(.4, -r * .34), .01), 'paint', { frame: T, at: [s * w * .36, roofY(r * .72) + .012, r * .68], rot: [-Math.atan2(k.roofRear * roof, -r), 0, 0], plate: true });
    yard.add(cable([[s * (w - lean) * .96, roof * .93, r * .25], [s * (w - lean + .08), roof * .9, r * .28], [s * (w * .98 - lean + .06), roof * .9, r * .78], [s * (w * .95 - lean), roof * .9, r * .82]], .014, 5, 5), 'steel', { frame: T });
    smoke(yard, { frame: T, at: [s * (mix(w, k.turNose * w, .45) + .02), roof * .62, mix(Math.min(f - .2, k.shoulderF * L), f, .42)], s });
    antenna(yard, { frame: T, at: [s * k.turTail * w * .82, roofY(r * .93), r * .93], h: s > 0 ? 2.1 : 1.7 });
    yard.add(box(.1, roof * .34, Math.max(.5, -r * .5), .02), 'paint', { frame: T, at: [s * (w * .97 - lean * .3), roof * .5, r * .5], to: 1, plate: true });
    for (const t of [.3, .5, .7]) yard.add(box(.02, .05, .12, .004), 'steel', { frame: T, at: [s * (w * 1 - lean * .3 + .04), roof * .62, r * t] });
  }
  if (has.era) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const t = (i + .5) / 3, x = mix(w, k.turNose * w, t), z = mix(k.shoulderF * L, f, t); yard.add(loft([mirrorRing([[.2, 0, -.16], [.2, 0, .16]]), mirrorRing([[.2, roof * .5, -.06], [.2, roof * .5, .1]])].map(q => q.map(([a, b, c]) => [a, b, c]))), 'paint', { frame: T, at: [s * (x + .06), roof * .2, z], rot: [0, s * Math.atan2(w - k.turNose * w, f - k.shoulderF * L) * -1 + s * Math.PI / 2, 0], to: 1 }); }
  basket(yard, { frame: T, w: k.turTail * w * 1.8, h: roof * .52, d: Math.max(.35, L * .06), at: [0, k.bustle * roof + roof * .12, r - .02] });
  yard.add(tube(.02, .02, .62, 6, 'y'), 'steel', { frame: T, at: [-.1, roofY(r * .9) + .3, r * .9], thin: true }); yard.add(tube(.05, .05, .07, 8, 'y'), 'steel', { frame: T, at: [-.1, roofY(r * .9) + .62, r * .9], thin: true });

  yard.ports = { muzzle: tip + .05, mg: [side1 * cx, cy + .08 + .52, cz + .62 + 1.3], coax: [.27, gy + .05, mz + .6], eject: [side1 * cx + .2, cy + .6, cz + .5] };
  yard.spots = [
    ...['right', 'left'].flatMap(view => { const s = view === 'right' ? 1 : -1; return [{ is: 'emblem', zone: 'body', view, at: [s * W / 2, mix(sk, top, .55), L * .3], size: .34 }, { is: 'short', zone: T, view, at: [s * w, roof * .5, r * .42], size: .34 }, { is: 'long', zone: 'body', view, at: [s * W / 2, mix(sk, top, .62), -L * .26], size: .15 }]; }),
    { is: 'long', zone: 'body', view: 'front', at: [-hullW * .3, mix(nose, brow, .3), Z], size: .12 }, { is: 'short', zone: 'body', view: 'rear', at: [-hullW * .34, engineY - .34, -Z], size: .2 }, { is: 'emblem', zone: 'body', view: 'rear', at: [hullW * .1, engineY - .34, -Z], size: .16 },
  ];
  yard.roll = R;
  return yard;
}
/** 궤도와 바퀴. 궤도 장갑차도 같은 것을 쓴다. */
export function runningGear(yard, { L, H, k, n, gx, tw, inner, R, frontDrive, pitch = .18 }) {
  const thick = .05, ground = thick + .012;
  const wheels = Array.from({ length: n }, (_, i) => ({ z: mix(k.first, k.last, i / (n - 1)) * L, y: ground + R, r: R })), idler = { z: k.idler * L, y: k.idlerY * H, r: R * .92 }, drive = { z: k.drive * L, y: k.driveY * H, r: R * .98 };
  if (frontDrive) { const z = idler.z; idler.z = drive.z; drive.z = z; }
  const loop = trackPath([...wheels, idler, drive], .035);
  const rollers = Math.max(2, Math.round(n / 3));
  for (const s of [-1, 1]) {
    for (const w of wheels) {
      roadWheel(yard, { x: s * gx, y: w.y, z: w.z, r: R, width: tw * .72, side: s });
      yard.add(box(.1, .13, .42, .03), 'steel', { at: [s * (inner / 2 + .07), w.y + .12, w.z + .2], rot: [.5, 0, 0] });
    }
    roadWheel(yard, { x: s * gx, y: idler.y, z: idler.z, r: idler.r, width: tw * .66, side: s });
    sprocket(yard, { x: s * gx, y: drive.y, z: drive.z, r: drive.r, width: tw * .8, side: s });
    for (let i = 0; i < rollers; i++) yard.add(tube(.11, .11, tw * .5, yard.seg(12), 'x'), 'rubber', { at: [s * gx, k.idlerY * H + R * .55, mix(k.first, k.last, (i + .5) / rollers) * L] });
  }
  yard.track = { loop, xs: [-gx, gx], width: tw, thick, pitch: loop.length / Math.round(loop.length / pitch), shoe: trackShoe(tw, pitch, thick) };
  yard.bands = [-gx, gx].map(x => trackBand(loop, tw * (yard.tier ? 1 : .96), yard.tier ? thick * 1.2 : thick * .6, yard.track.pitch).translate(x, 0, 0));

}
const max0 = v => Math.max(0, v);
export { alongTrack };

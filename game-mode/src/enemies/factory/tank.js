// 주력전차와 궤도 장갑차의 뼈대. 값은 자동기계가 사진에서 재어 준다. 앞은 +z, 바닥은 y = 0, 길이는 미터.
import { alongTrack, antenna, basket, box, cable, glassBlock, grille, hatch, lamp, lathe, loft, machineGun, mirrorRing, mix, roadWheel, rod, shackle, side, smoke, sprocket, trackBand, trackPath, trackShoe, tube, weaponStation } from './kit.js';

/** 사진에 맞춰 움직이는 값: [처음 값, 아래 끝, 위 끝]. 높이는 전체 높이, z 는 차체 길이, 너비는 전체 너비에 대한 비다. */
// 포탑의 갈래(has.turretShape): long 각진 긴 포탑, wedge 앞이 화살촉처럼 모이는 포탑, round 위에서 보면 원에 가까운 포탑.
/** 갈래마다 다른 움직임 범위. 자동기계가 맞출 때 읽는다. */
export const tune = ({ has = {} }) => has.turretShape === 'round' ? { turFront: [.17, .12, .24], turRear: [.16, .11, .23], turWide: [.7, .55, .86], roundness: [2.2, 1.8, 3.6], bow: [.5, .2, 1], crown: [.12, 0, .3], box: [.12, .04, .2], boxWide: [.66, .4, .9], boxHigh: [.6, .35, .74], vee: [.12, .04, .2], roofFront: [.15, 0, .4], gunY: [.42, .22, .6], ring: [0, -.06, .08] }
  : has.turretShape === 'wedge' ? { chin: [.06, .02, .13], rake: [.07, .02, .16], wedge: [.45, .25, .7], turNose: [.34, .14, .6], turLean: [.04, 0, .16], deck: [.56, .46, .7], shoulderF: [.08, -.06, .24] } : {};
export const knobs = {
  roundness: [2.2], bow: [.5], crown: [.1], box: [.1], boxWide: [.66], boxHigh: [.62], vee: [.1],
  high: [1, .97, 1.03], long: [.75, .64, 1],   deck: [.6, .48, .74], clear: [.18, .14, .25], nose: [.42, .26, .55], glacis: [.17, .04, .36], under: [.09, .03, .2], brow: [0, -.14, .1], engine: [.02, -.08, .14], engineFrom: [-.2, -.34, -.05], tail: [.02, -.04, .1], body: [.93, .82, 1],
  ring: [-.01, -.12, .12], turFront: [.25, .12, .36], turRear: [.36, .16, .5], turWide: [.88, .55, 1], turNose: [.42, .2, .85], turTail: [.8, .4, 1], shoulderF: [.1, 0, .28], shoulderR: [-.14, -.4, .02], turLean: [.07, 0, .26], bustle: [.1, 0, .5], roofFront: [.2, 0, .62], roofMid: [.03, 0, .3], roofRear: [.02, 0, .3], wedge: [.35, .04, .9], rake: [.03, -.03, .15], chin: [.02, -.02, .12],
  gunY: [.5, .25, .72], over: [.24, .02, .46], evac: [.47, .25, .75],
  wheelR: [.145, .1, .19], first: [.33, .2, .41], last: [-.3, -.4, -.2], idler: [.43, .36, .47], idlerY: [.33, .2, .5], drive: [-.43, -.48, -.36], driveY: [.33, .2, .5], track: [.17, .12, .23],
  skirt: [.34, .18, .5], skirtFront: [.46, .3, .5], skirtBack: [-.4, -.5, -.2], cupX: [.2, .1, .3], cupZ: [-.02, -.16, .08], top: [.08, 0, .24],
};
/** 카메라와 함께 사진마다 움직이는 것. */
export const poses = { turret: [0, -Math.PI, Math.PI], gun: [0, -.15, .3] };

export function tank(yard, { size, k: given = {}, has = {}, count = {} }) {
  const k = Object.fromEntries(Object.entries(knobs).map(([name, [value]]) => [name, given[name] ?? value]));
  const L = size.hull ?? size.length * k.long, W = size.width, tall = size.height / size.width > .74, H = size.height * k.high * (tall ? .82 : 1), Z = L / 2, deck = k.deck * H, low = k.clear * H, nose = k.nose * H, tw = k.track * W, gx = W / 2 - tw / 2 - .05;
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
  const top = deck - .04, sk = k.skirt * H, z0 = k.skirtBack * L, z1 = k.skirtFront * L, heavyN = 3, thinN = (count.skirts ?? 7) - heavyN, heavyL = (z1 - z0) * .46, joints = [z0]; for (let i = 1; i <= thinN; i++) joints.push(z0 + (z1 - z0 - heavyL) * i / thinN); for (let i = 1; i <= heavyN; i++) joints.push(z1 - heavyL + heavyL * i / heavyN);
  for (const s of [-1, 1]) {
    yard.add(box(W / 2 - inner / 2 + .02, .05, L * .94, .012), 'paint', { frame: B, at: [s * (W / 4 + inner / 4 - .02), deck - .05, -L * .012], to: 1 });
    for (let i = 0; i < joints.length - 1; i++) {
      const heavy = i >= thinN, a = joints[i] + .008, b = joints[i + 1] - .008, pl = b - a, z = (a + b) / 2, t = heavy ? .1 : .022, px = s * (W / 2 - (heavy ? .05 : .075) - (has.era ? .13 : 0)), low = heavy ? sk : sk + .035 * H, first = i === 0, last = i === joints.length - 2;
      const shape = [[-pl / 2, low + (first ? .15 * H : 0)], [first ? -pl * .12 : -pl / 2, low], [last ? pl * .22 : pl / 2, low], [pl / 2, low + (last ? .1 * H : 0)], [pl / 2, top], [-pl / 2, top]].filter((p, n, all) => Math.hypot(p[0] - all[(n + 1) % all.length][0], p[1] - all[(n + 1) % all.length][1]) > .01);
      yard.add(side(shape, t, { bevel: heavy ? .022 : .006 }), 'paint', { frame: B, at: [px, 0, z], to: 2, plate: true });
      const face = px + s * t / 2;
      if (heavy) { // 두꺼운 장갑판: 위아래 걸쇠와 들어 올리는 고리
        for (const e of [-.3, .3]) { yard.add(box(.035, .12, .16, .01), 'paint', { frame: B, at: [face + s * .014, top - .1, z + e * pl] }); yard.add(tube(.024, .024, .05, 8, 'x'), 'steel', { frame: B, at: [face + s * .022, top - .1, z + e * pl] }); yard.add(tube(.02, .02, .03, 6, 'x'), 'steel', { frame: B, at: [face + s * .01, low + .1, z + e * pl] }); }
      } else { // 얇은 고무·강판: 경첩과 세로 주름
        yard.add(box(.02, .05, pl * .9, .004), 'steel', { frame: B, at: [face + s * .008, top - .05, z] }); for (const e of [-.28, .28]) yard.add(box(.018, (top - low) * .62, .035, .004), 'paint', { frame: B, at: [face + s * .008, mix(low, top, .46), z + e * pl] });
      }
      if (has.era && !first) for (let m = 0; m < 2; m++) for (let n = 0; n < 2; n++) yard.add(box(.12, (top - sk) * .42, pl * .44, .015), 'paint', { frame: B, at: [s * (W / 2 - .07), mix(sk, top, .27 + n * .46), z + (m - .5) * pl * .48], to: 1 });
    }
  }
  if (has.era) for (let r = 0; r < 3; r++) for (let c = -3; c <= 3; c++) if (Math.abs(c * .36 - dx) > .5 || r < 2) onGlacis(box(.32, .1, .3, .015), 'paint', c * .36, .22 + r * .25, .07, { to: 1 });

  // 포탑: 위에서 본 여덟 모서리를 아래·어깨·지붕 세 높이로 쌓는다
  const tz = k.ring * L, T = 'turret', base = deck + .05, roof = H - base; yard.frame(T, B, [0, base, tz]);
  const round = has.turretShape === 'round', f = k.turFront * L, r = -k.turRear * L, w = k.turWide * W / 2 - (has.era && !round ? .08 : 0), lean = round ? w * .3 : k.turLean * W / 2, sR = round ? r * .6 : Math.max(r + .25, k.shoulderR * L), sF = round ? f * .6 : Math.min(f - .2, k.shoulderF * L), line = round ? [[r, w * .25], [sR, w * .84], [0, w], [sF, w * .84], [f, w * .3]] : [[r, k.turTail * w], [sR, w], [sF, w], [f, k.turNose * w]];
  const along1 = (points, z) => { for (let i = 1; i < points.length; i++) if (z <= points[i][0] || i === points.length - 1) { const [a, p] = points[i - 1], [b, q] = points[i]; return mix(p, q, b > a ? (z - a) / (b - a) : 0); } };
  // 지붕은 네 곳의 높이로 정한다: 뒤, 뒤어깨, 앞어깨, 앞끝. 뒤로 내민 버슬은 바닥이 들려 있다.
  const roofLine = round ? [[r, roof * .66], [r * .5, roof * .94], [0, roof], [f * .5, roof * .93], [f, roof * (1 - Math.max(.3, k.roofFront))]] : [[r, roof * (1 - k.roofRear)], [sR, roof], [sF, roof * (1 - k.roofMid)], [f, roof * (1 - Math.max(k.roofFront, k.roofMid))]], roofY = z => along1(roofLine, Math.max(r, Math.min(f, z)));
  const bz = Math.max(r + .3, -1.25), lowY = z => z < bz + .01 ? k.bustle * roof : 0, waist = round ? roof * .3 : k.wedge * roof, zs = [...new Set([r, bz, Math.min(bz + .18, f - .4), sR, sF, (sF + f) / 2, f].map(z => +z.toFixed(3)))].sort((a, b) => a - b);
  const shoulder = z => Math.max(Math.min(waist, roofY(z) - .08), lowY(z) + .05), front = z => z > sF - .002 ? 1 : 0;
  // 고리마다 옆으로 들어간 만큼(inset)과 앞볼이 뒤로 누운 만큼(pull)이 다르다. 앞볼은 통째로 물러나 한 평면을 지킨다.
  const ringAt = (y, inset, pull) => mirrorRing(zs.map(z => [Math.max(.12, along1(line, z) - inset), y(z), z - pull * front(z) + (z === r ? inset * .25 : 0)]));
  if (round) { // 둥근 포탑: 납작한 사발을 엎은 모양. 위로 갈수록 좁아지고 지붕은 불룩하다
    const n = yard.seg(36), e = 2 / k.roundness, ring = (y, q) => Array.from({ length: n }, (_, i) => { const a = (i + .5) / n * Math.PI * 2, c = Math.cos(a), t = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** e * w * q, y, Math.sign(t) * Math.abs(t) ** e * (t > 0 ? f : -r) * q]; });
    const shape = [[0, .93], [.1, .985], [.26, 1], [.45, .5 + .5 * (1 - .45 ** (1 / k.bow)) ** .5 + .02], [.65, 0], [.82, 0], [.94, 0], [1, 0]].map(([t, q]) => [t, q || Math.max(.3, (1 - ((t - .26) / .78) ** (1 + 1.6 * k.bow)) ** (.5 + .2 * (1 - k.bow)))]);
    yard.add(loft(shape.map(([t, q]) => ring(roof * (1 - k.crown * .3) * t + (t === 1 ? roof * k.crown * .3 : 0), t === 1 ? q * .5 : q)), { crease: .45 }), 'paint', { frame: T, to: 2, plate: true, is: 'turretRound' });
    if (k.box > .05) { // 뒤에 따로 붙은 탄약 상자
      const bl = k.box * L, bw = k.boxWide * w * 2, bh = roof * k.boxHigh; yard.add(box(bw, bh, bl, .03), 'paint', { frame: T, at: [0, roof * .16 + bh / 2, r * .86 - bl / 2], to: 2, plate: true, is: 'bustleBox' }); yard.add(box(bw * .8, .03, bl * .8, .01), 'paint', { frame: T, at: [0, roof * .16 + bh + .015, r * .86 - bl / 2], plate: true }); for (const s of [-1, 1]) yard.add(box(.05, bh * .7, .05, .01), 'steel', { frame: T, at: [s * bw * .36, roof * .16 + bh / 2, r * .86 + .02] });
    }
    if (has.vee) { // 앞에 V 자로 붙은 반응장갑 쐐기: 포 옆에서 시작해 어깨로 물러난다
      const p = [.34, f + k.vee * L], q = [w * .98, f * .12], steps = 4, ex = q[0] - p[0], ez = q[1] - p[1], el = Math.hypot(ex, ez), yaw = Math.atan2(-ez / el, ex / el); for (const s of [-1, 1]) for (let i = 0; i < steps; i++) { const t = (i + .5) / steps, x = p[0] + ex * t, z = p[1] + ez * t, deep = .42; yard.add(loft([mirrorRing([[el / steps * .485, roof * .1, -deep * .6], [el / steps * .485, roof * .1, deep * .3]]), mirrorRing([[el / steps * .485, roof * .4, -deep * .6], [el / steps * .485, roof * .4, deep * .62]]), mirrorRing([[el / steps * .47, roof * .86, -deep * .6], [el / steps * .47, roof * .86, -deep * .1]])], { crease: .3 }), 'paint', { frame: T, at: [s * x, 0, z - .12], rot: [0, s * yaw, 0], to: 2, plate: true, is: 'vee' }); }
    }
  } else
  yard.add(loft([ringAt(lowY, lean * .3 + .03, k.chin * L), ringAt(shoulder, 0, 0), ringAt(z => roofY(z) - .03, lean * .95, k.rake * L), ringAt(roofY, lean + .03, k.rake * L + .04)], { crease: .3 }), 'paint', { frame: T, to: 2, plate: true, is: 'turretLong' });
  yard.add(tube(Math.min(w * .82, 1.12), Math.min(w * .86, 1.16), .16, yard.seg(30), 'y'), 'steel', { frame: T, at: [0, -.02, 0], to: 1 });

  // 포방패와 포. 포신은 뒤로 밀리는 무리에 있다.
  const gy = k.gunY * roof, mz = f - Math.max(0, k.rake) * L * .5 - .12, cal = size.calibre ?? .12, ro = cal * .5 + .035, tip = Z + k.over * L - tz;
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
  if (has.station !== false) yard.loosen(() => weaponStation(yard, { frame: T, x: side1 * cx, y: cy + .08, z: cz + .62, size: Math.min(1.55, .55 + rise * 2) }));
  hatch(yard, { frame: T, x: side1 * cx, y: cy, z: cz, r: .38, periscopes: 8, h: .16 });
  if (!has.autoloader) { hatch(yard, { frame: T, x: -side1 * cx, y: at(0, cz - .2)[1], z: cz - .2, r: .34, periscopes: 1 }); yard.loosen(() => machineGun(yard, { frame: T, at: [-side1 * (cx + .1), at(0, cz)[1] + .34, cz + .35], length: .7, r: .016, box: [.09, .12, .42] })); }
  const eye = tall ? size.height - base - roofY(f * .42) + .01 : .5; if (tall) yard.real = { height: size.height };
  yard.add(lathe([[0, .2], [eye * .32, .2], [eye * .36, .17], [eye * .4, .2], [eye * .92, .19], [eye, .14], [eye, 0]], yard.seg(16), 'y', .3), 'paint', { frame: T, at: at(-side1 * cx * 1.05, f * .42), to: 1 });
  yard.add(box(.22, .15, .02, .004), 'lens', { frame: T, at: [-side1 * cx * 1.05, roofY(f * .42) + eye * .66, f * .42 + .19] });
  const sx = side1 * cx * .98, sz = f * .5; yard.add(box(.5, .26, .62, .03), 'paint', { frame: T, at: [sx, roofY(sz) + .1, sz], to: 1, plate: true }); yard.add(box(.36, .16, .02, .004), 'lens', { frame: T, at: [sx, roofY(sz) + .11, sz + .315] });
  for (const s of [-1, 1]) { // 탄약칸 덮개, 손잡이, 연막탄, 안테나
    if (!round) yard.add(box(w * .62, .03, Math.max(.4, -r * .34), .01), 'paint', { frame: T, at: [s * w * .36, roofY(r * .72) + .012, r * .68], rot: [-Math.atan2((roof - roofY(r)), sR - r), 0, 0], plate: true });
    yard.add(cable([[s * (w - lean) * .96, roof * .93, r * .25], [s * (w - lean + .08), roof * .9, r * .28], [s * (w * .98 - lean + .06), roof * .9, r * .78], [s * (w * .95 - lean), roof * .9, r * .82]], .014, 5, 5), 'steel', { frame: T });
    smoke(yard, { frame: T, at: [s * (along1(line, sF - .4) - lean * .5 + .05), roof * .56, sF - .42], s });
    antenna(yard, { frame: T, at: [s * k.turTail * w * .82, roofY(r * .93), r * .93], h: s > 0 ? 2.1 : 1.7 });
    // 옆면에 붙은 짐 상자와 걸쇠는 비탈진 면을 따라 눕는다.
    const tilt = Math.atan2(lean, roof - waist), faceX = (y, z) => along1(line, z) - lean * Math.max(0, (y - waist) / (roof - waist)), bl = Math.min(1.1, (sR - r) * .42), sz1 = mix(r, sR, .45);
    for (const z of [sz1 - bl * .56, sz1 + bl * .56]) { const y = roof * .55; yard.add(box(.16, roof * .36, bl, .022), 'paint', { frame: T, at: [s * (faceX(y, z) + .05), y, z], rot: [0, 0, s * tilt], to: 1, plate: true }); yard.add(box(.02, .07, .05, .006), 'steel', { frame: T, at: [s * (faceX(y, z) + .135), y + roof * .1, z] }); }
    for (const z of [mix(sR, sF, .3), mix(sR, sF, .75)]) yard.add(box(.05, .05, .2, .01), 'steel', { frame: T, at: [s * (faceX(roof * .8, z) + .015), roof * .8, z], rot: [0, 0, s * tilt] });
  }
  if (has.era && !round) { // 앞볼 면에 붙은 반응장갑 블록 두 줄
    const ex = k.turNose * w - w, ez = f - sF, el = Math.hypot(ex, ez), nx = ez / el, nz = -ex / el, back = Math.atan2(k.rake * L, roof); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const t = (i + .6) / 4.3, y = roof * (.28 + j * .3), pull = k.rake * L * Math.max(0, (y - waist) / (roof - waist)); if (y + roof * .16 > roofY(mix(sF, f, t))) continue; yard.add(box(el / 4.6, roof * .27, .11, .015).rotateX(-back), 'paint', { frame: T, at: [s * (w + ex * t + nx * .03), y, sF + ez * t + nz * .03 - pull], rot: [0, Math.atan2(s * nx, nz), 0], to: 1 }); }
  }
  if (!round) yard.loosen(() => basket(yard, { frame: T, w: k.turTail * w * 1.8, h: roof * .52, d: Math.max(.35, L * .06), at: [0, k.bustle * roof + roof * .12, r - .02] }));
  yard.add(tube(.02, .02, .62, 6, 'y'), 'steel', { frame: T, at: [-.1, roofY(r * .9) + .3, r * .9], thin: true }); yard.add(tube(.05, .05, .07, 8, 'y'), 'steel', { frame: T, at: [-.1, roofY(r * .9) + .62, r * .9], thin: true });

  yard.ports = { muzzle: tip + .05, mg: [side1 * cx, cy + .08 + .52, cz + .62 + 1.3], coax: [.27, gy + .05, mz + .6], eject: [side1 * cx + .2, cy + .6, cz + .5] };
  const back = round && k.box > .05 ? r * .86 - k.box * L : r; yard.vary('지붕 위 무장·승무원', T, [-w * .95, roof * .985, back], [w * .95, roof + 1.5, f * .75]); yard.vary('포탑 뒤 짐', T, [-w, roof * .12, back - .85], [w, roof + .5, back - .02]);
  yard.real ??= { height: base + roof }; // 제원표의 높이가 지붕까지일 때 견주는 값
  yard.spots = [
    ...['right', 'left'].flatMap(view => { const s = view === 'right' ? 1 : -1; return [{ is: 'emblem', outer: true, zone: 'body', view, at: [s * W / 2, mix(sk, top, .55), L * .3], size: .34 }, { is: 'short', zone: T, view, at: [s * w, roof * .55, mix(sR, sF, .5)], size: .36 }, { is: 'long', outer: true, zone: 'body', view, at: [s * W / 2, mix(sk, top, .62), -L * .26], size: .15 }]; }),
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

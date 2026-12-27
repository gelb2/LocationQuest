// 사진을 보고 적은 외곽선을 그대로 세워 올린다. 기종마다 tools/unit-factory/forms/<기종>.json 에 미터로 적은 값만 다르다.
// 좌표: x 차체의 왼쪽, y 위(땅이 0), z 앞. 포탑과 포의 부품은 저마다의 축을 원점으로 한다. `two` 인 부품은 왼쪽에 거울처럼 하나 더 놓는다.
import { airfoil, airSections, canopyFrames, cockpits } from './air-shapes.js';
import { airFittings, airRig } from './air-detail.js';
import airframes from './airframes.json' with { type: 'json' };
import { antenna, ball, basket, box, cable, glassBlock, grille, hatch, join, lamp, lathe, loft, machineGun, mix, rod, roadWheel, shackle, side, smoke, sprocket, trackBand, trackPath, trackShoe, tube, tyre, weaponStation } from './kit.js';

const { PI, cos, hypot, max, min, round, sin } = Math;
/** x가 양수인 절반의 점을 받아 반대쪽까지 닫힌 고리로. 점은 [x, z] 또는 [x, z, y]. */
const closed = (plan, y, whole) => { const right = plan.map(([x, z, own]) => [x, own ?? y, z]); return whole ? right : [...right, ...[...right].reverse().map(([x, h, z]) => [-x, h, z])]; };

const makers = {
  /** 위에서 본 외곽선을 높이마다 쌓는다: levels = [{ y, plan }], 점 수는 모두 같다. half 면 x가 양수인 절반만 적은 것이다. */
  stack: b => loft(b.levels.map(({ y, plan }) => closed(plan, y, !b.half)), { crease: b.crease ?? .3 }),
  /** 옆에서 본 외곽선 [z, y] 를 너비만큼 민다. */
  side: b => side(b.line, b.width, { bevel: b.bevel ?? .015 }),
  sections: (b, tier) => {
    const rings = airSections(b, tier);
    const geo = loft(rings, { crease: b.crease ?? .4, caps: b.caps });
    return Object.assign(geo, { userData: geo.userData.grid });
  },
  foil: b => foil(b),
  box: b => box(...b.size, b.bevel ?? .015),
  tube: b => tube(b.r, b.r1 ?? b.r, b.long, b.seg ?? 18, b.axis ?? 'z'),
  lathe: b => lathe(b.line, b.seg ?? 24, b.axis ?? 'y', b.crease ?? .4),
  ball: b => ball(b.r, b.seg ?? 14, b.squash),
  /** 옆에서 본 굽은 판(흙받이): 두께가 있는 띠. */
  strip: b => { const t = b.thick ?? .02, n = b.line.length, out = b.line.map(([z, y], i) => { const p = b.line[max(0, i - 1)], q = b.line[min(n - 1, i + 1)], l = hypot(q[0] - p[0], q[1] - p[1]) || 1; return [z - (q[1] - p[1]) / l * t, y + (q[0] - p[0]) / l * t]; }); return side([...b.line, ...out.reverse()], b.width, { bevel: 0 }); },
  /** 면 하나를 덮는 네모 장갑: corners 는 면의 네 모서리 [x, y, z](돌아가는 차례), n 은 가로·세로 수. 부품의 축에서 먼 쪽으로 돋고, flip 이면 반대쪽이다. */
  tiles: b => {
    const [p, q, r, u] = b.corners, [nx, ny] = b.n, gap = b.gap ?? .06, t = b.thick ?? .05, at = (i, j) => p.map((_, k) => mix(mix(p[k], q[k], i), mix(u[k], r[k], i), j)), made = [], e = q.map((v, k) => v - p[k]), f = u.map((v, k) => v - p[k]);
    let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const away = p.reduce((s, v, k) => s + (v + r[k]) * n[k] * (k === 1 && b.on !== 'turret' ? 0 : 1), 0) < 0, l = hypot(...n) * (away !== Boolean(b.flip) ? -1 : 1) || 1; n = n.map(v => v / l);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const g = gap / 2, quad = [[i + g, j + g], [i + 1 - g, j + g], [i + 1 - g, j + 1 - g], [i + g, j + 1 - g]].map(([a, c]) => at(a / nx, c / ny)); made.push(loft([quad, quad.map(v => v.map((c, k) => c + n[k] * t))], { crease: .3 })); }
    return join(made);
  },
  rod: b => rod(b.from, b.end ?? b.to, b.r ?? .02, b.seg ?? 8),
  cable: b => cable(b.line, b.r ?? .016, 5, 5),
};

/** 옆으로 둘러친 철망: line 은 위에서 본 [x, z], 가로 막대 bars 개와 세로 기둥. */
function slats(yard, frame, { line, y, bars = 6, r = .012, lean = 0 }, flip) {
  const at = ([x, z], t) => [(x - lean * t) * flip, mix(y[0], y[1], t), z];
  for (let i = 0; i < bars; i++) { const t = i / (bars - 1); for (let j = 0; j + 1 < line.length; j++) yard.add(rod(at(line[j], t), at(line[j + 1], t), r, 4), 'paint', { frame, to: 1, thin: true, cast: i % 2 === 0 }); }
  for (let j = 0; j < line.length; j++) { yard.add(rod(at(line[j], 0), at(line[j], 1), r * 1.3, 5), 'paint', { frame, to: 1, thin: true }); const next = line[j + 1]; if (!next) continue; const long = hypot(next[0] - line[j][0], next[1] - line[j][1]), n = round(long / .55); for (let k = 1; k < n; k++) { const p = [mix(line[j][0], next[0], k / n), mix(line[j][1], next[1], k / n)]; yard.add(rod(at(p, 0), at(p, 1), r * 1.2, 4), 'paint', { frame, thin: true }); } }
}
/** 매듭이 달린 그물: line 은 위 가장자리 [x, y, z], drop 만큼 늘어진다. */
function net(yard, frame, { line, drop = .28, step = .11, rows = 3 }, flip) {
  const spots = []; for (let j = 0; j + 1 < line.length; j++) { const [p, q] = [line[j], line[j + 1]], n = max(1, round(hypot(q[0] - p[0], q[2] - p[2]) / step)); for (let k = 0; k < n + (j + 2 === line.length ? 1 : 0); k++) spots.push(p.map((v, i) => mix(v, q[i], k / n))); }
  const at = (p, r) => [p[0] * flip * (1 - .03 * r), p[1] - drop * r / rows, p[2] * (1 - .012 * r)], thread = (a, b) => yard.add(rod(a, b, .005, 3), 'cloth', { frame, thin: true, cast: false });
  if (yard.tier) { // 매듭마다 끊지 않고 곧은 실 하나로 잇는다
    for (const p of spots) thread(at(p, 0), at(p, rows));
    for (let r = 1; r <= rows; r++) for (let j = 0; j + 1 < line.length; j++) thread(at(line[j], r), at(line[j + 1], r));
    return;
  }
  spots.forEach((p, i) => { for (let r = 0; r <= rows; r++) { if (r < rows) thread(at(p, r), at(p, r + 1)); if (r && i + 1 < spots.length) thread(at(p, r), at(spots[i + 1], r)); if (r) yard.add(box(.026, .026, .026, 0), 'paint', { frame, at: at(p, r), thin: true, cast: false }); } });
}
/** 옆치마: z 는 칸의 경계, low 는 칸 아래 모양(0 평평, 양수면 가운데가 그만큼 내려온 톱니), tiles 는 칸마다 붙는 네모 장갑의 가로·세로 수. */
function skirt(yard, { x, y, z, low = 0, thick = .04, tiles, step = 0, bolts = true, lean = 0 }) {
  for (const s of [1, -1]) for (let i = 0; i + 1 < z.length; i++) {
    const a = min(z[i], z[i + 1]) + .006, b = max(z[i], z[i + 1]) - .006, l = b - a, [y0, y1] = Array.isArray(y[0]) ? y[i] : y, d = Array.isArray(low) ? low[i] : low, c = (a + b) / 2;
    yard.add(side(d ? [[-l / 2, y0], [0, y0 - d], [l / 2, y0], [l / 2, y1], [-l / 2, y1]] : [[-l / 2, y0], [l / 2, y0], [l / 2, y1], [-l / 2, y1]], thick, { bevel: .006 }), 'paint', { frame: 'body', at: [s * (x + (i % 2) * step), 0, c], rot: [0, 0, s * lean], to: 2, plate: true });
    if (tiles) { const [nx, ny] = tiles, tw = l / nx, th = (y1 - y0) / ny; for (let p = 0; p < nx; p++) for (let q = 0; q < ny; q++) yard.add(box(.07, th * .94, tw * .92, .012), 'paint', { frame: 'body', at: [s * (x + thick / 2 + .035), y0 + th * (q + .5), a + tw * (p + .5)], to: 1, plate: true }); }
    else if (bolts) for (const e of [-.4, .4]) { yard.add(box(.018, .05, .05, .004), 'steel', { frame: 'body', at: [s * (x + thick / 2 + .006), y1 - .07, c + e * l] }); yard.add(box(.014, .04, .035, .003), 'steel', { frame: 'body', at: [s * (x + thick / 2 + .006), mix(y0, y1, .35), c + e * l] }); }
  }
}
/** 이름으로 부르는 부품. 자리와 크기는 자료가 준다. */
const fittings = {
  hatch: (yard, frame, f) => hatch(yard, { frame, x: f.at[0], y: f.at[1], z: f.at[2], r: f.r, periscopes: f.periscopes ?? 5, h: f.h }),
  station: (yard, frame, f) => yard.loosen(() => weaponStation(yard, { frame, x: f.at[0], y: f.at[1], z: f.at[2], size: f.size })),
  mg: (yard, frame, f) => yard.loosen(() => machineGun(yard, { frame, at: f.at, length: f.long, r: f.r })),
  block: (yard, frame, f) => glassBlock(yard, { frame, at: f.at, yaw: f.yaw, w: f.size[0], h: f.size[1], d: f.size[2], lens: f.lens ?? 'lens', to: 1 }),
  smoke: (yard, frame, f) => { for (const s of f.one ? [f.one] : [1, -1]) smokes(yard, frame, f, s); },
  antenna: (yard, frame, f) => antenna(yard, { frame, at: f.at, h: f.h }),
  basket: (yard, frame, f) => yard.loosen(() => basket(yard, { frame, w: f.size[0], h: f.size[1], d: f.size[2], at: f.at, cargo: f.cargo ?? true })),
  grille: (yard, frame, f) => grille(yard, { frame, at: f.at, w: f.size[0], d: f.size[1], n: f.n, rot: f.rot }),
  lamp: (yard, frame, f) => { for (const s of f.one ? [f.one] : [1, -1]) lamp(yard, { frame, at: [f.at[0] * s, f.at[1], f.at[2]], lens: f.back ? 'tail' : 'light', w: f.size?.[0], h: f.size?.[1], back: f.back }); },
  shackle: (yard, frame, f) => { for (const s of [1, -1]) shackle(yard, { frame, at: [f.at[0] * s, f.at[1], f.at[2]] }); },
  slats: (yard, frame, f) => { for (const s of f.one ? [1] : [1, -1]) slats(yard, frame, f, s); },
  net: (yard, frame, f) => { for (const s of f.one ? [1] : [1, -1]) net(yard, frame, f, s); },
  skirt: (yard, frame, f) => skirt(yard, f),
};
/** 연막탄 통 묶음: 통마다 자리를 적지 않고 줄 수와 벌린 각만 적는다. */
function smokes(yard, frame, { at, cols = 3, rows = 2, yaw = 25, up = 12, r = .045, long = .26, gap = .11 }, s) {
  const a = yaw * PI / 180, e = up * PI / 180, dir = [sin(a) * cos(e), sin(e), cos(a) * cos(e)]; yard.add(box(cols * gap, rows * gap, .05, .01), 'paint', { frame, at: [(at[0] - dir[0] * long * .4) * s, at[1], at[2] - dir[2] * long * .4], rot: [0, a * s, 0], to: 1 });
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const o = (i - (cols - 1) / 2) * gap, p = [at[0] + cos(a) * o, at[1] + (j - (rows - 1) / 2) * gap, at[2] - sin(a) * o]; yard.add(rod([(p[0] - dir[0] * long / 2) * s, p[1] - dir[1] * long / 2, p[2] - dir[2] * long / 2], [(p[0] + dir[0] * long / 2) * s, p[1] + dir[1] * long / 2, p[2] + dir[2] * long / 2], r, 10), 'steel', { frame, to: 1 }); yard.add(rod([(p[0] + dir[0] * long / 2) * s, p[1] + dir[1] * long / 2, p[2] + dir[2] * long / 2], [(p[0] + dir[0] * (long / 2 + .012)) * s, p[1] + dir[1] * (long / 2 + .012), p[2] + dir[2] * (long / 2 + .012)], r * .9, 10), 'bore', { frame }); }
}

/** 부품을 적는 칸과, 그 칸의 부품이 따로 적지 않았을 때 놓이는 무리. */
const SECTIONS = { hull: 'body', fenders: 'body', skirt: 'body', era: 'body', screens: 'turret', roof: 'turret', stowage: 'body' };
/** 꺾은선 [[z, y], …] 에서 z 자리의 높이. */
const heightAt = (line, z) => { const s = [...line].sort((a, b) => a[0] - b[0]); for (let i = 1; i < s.length; i++) if (z <= s[i][0] || i === s.length - 1) return mix(s[i - 1][1], s[i][1], min(1, max(0, (z - s[i - 1][0]) / (s[i][0] - s[i - 1][0] || 1)))); };
/** 포탑: 높이마다의 위 외곽선(layers)을 쌓고, 옆 외곽선(side.top·side.bottom)을 넘는 점은 그 선에 맞춘다. */
function turretShape({ layers, side: line, half = true }) {
  const fit = (y, z) => { const hi = line?.top ? heightAt(line.top, z) : Infinity, lo = line?.bottom ? heightAt(line.bottom, z) : -Infinity; return min(hi, max(lo, y)); };
  return loft(layers.map(({ y, plan }) => closed(plan.map(([x, z]) => [x, z, fit(y, z)]), y, !half)), { crease: .3 });
}

function foil({ plan, thick, dihedral = 0 }) {
  const slope = Math.tan(dihedral * PI / 180);
  const x0 = plan.reduce((sum, [x]) => sum + x, 0) / plan.length;
  const z0 = plan.reduce((sum, [, z]) => sum + z, 0) / plan.length;
  const edge = Math.min(thick * .24, .035);
  const ring = (scale, h) => plan.map(([x, z]) => {
    const xx = mix(x0, x, scale);
    return [xx, xx * slope + h, mix(z0, z, scale)];
  });
  return loft([ring(.96, -thick / 2), ring(1, -edge), ring(1, edge), ring(.96, thick / 2)], { crease: .3 });
}

function place(yard, b, home) {
  const frame = b.on ?? home; if (b.part) { if (!fittings[b.part]) throw new Error('모르는 부품: ' + b.part); return fittings[b.part](yard, frame, b); }
  if (!makers[b.is]) throw new Error('모르는 덩어리: ' + b.is);
  const profile = b.is === 'foil' && b.profile ? airfoil(b, yard.tier) : null;
  const geo = profile?.geometry ?? makers[b.is](b, yard.tier);
  const at = b.at ?? [0, 0, 0], rot = (b.rot ?? [0, 0, 0]).map(v => v * PI / 180);
  for (const s of b.two ? [1, -1] : [1]) {
    const pose = { frame, at: [at[0] * s, at[1], at[2]], rot: [rot[0], rot[1] * s, rot[2] * s], scale: s < 0 ? [-1, 1, 1] : undefined };
    yard.add(geo, b.mat ?? 'paint', { ...pose, to: b.to ?? 2, plate: b.plate ?? (b.mat === undefined), loose: b.loose, thin: b.thin, cast: b.cast });
    for (const seam of profile?.lines ?? []) yard.add(seam, 'panelEdge', { ...pose, thin: true });
  }
}

function rotor(yard, frame, { at, radius, blades, hub, chord, sweep = 0, phase = 0, spread = 0, tail = false, sculpt = false, ducted = false }) {
  yard.frame(frame, 'body', at);
  const [r, h] = hub;
  yard.add(tube(r, r * .85, h, yard.seg(14), tail ? 'x' : 'y'), 'steel', { frame, to: 2, thin: true });
  const plan = [[r, chord * .5], [radius * .88, chord * .5], [radius, chord * .2 + sweep],
    [radius, -chord * .4 + sweep], [radius * .88, -chord * .5], [r, -chord * .4]];
  const blade = sculpt ? airfoil({ plan, thick: chord * .2, tip: .53, droop: tail ? 0 : radius * .035 }, yard.tier).geometry
    : foil({ plan, thick: chord * .13 });
  const angles = Array.from({ length: blades }, (_, i) => i * 2 * PI / blades + (phase + (i % 2 ? spread : 0)) * PI / 180);
  for (const a of angles) yard.add(blade, 'gun', { frame, rot: tail ? [a, 0, PI / 2] : [0, a, 0], to: 2, thin: true });
  if (sculpt && !ducted) airRig(yard, frame, { radius, hub, tail }, angles);
}

export const airBody = form => form.body ?? airframes[form.bodyRef];

function formedAir(yard, { form, size, kind }) {
  yard.frame('body', 'root', [0, 0, 0]);
  const add = (b, home = 'body') => place(yard, b, home);
  for (const b of airBody(form)) {
    add(b);
    for (const frame of canopyFrames(b, yard.tier)) yard.add(frame, 'framePaint', { frame: 'body', thin: true });
  }
  const skin = yard.parts.filter(part => part.mat === 'paint' && part.frame === 'body');
  for (const wing of form.foils ?? []) {
    let frame = 'body', at = wing.at;
    if (wing.hinge !== undefined) {
      const names = yard.leadingEdges ??= [];
      const [x, y, z] = at;
      frame = yard.frame('leadingEdge' + names.length, 'body', [0, y, z + wing.hinge]);
      names.push(frame);
      at = [x, 0, -wing.hinge];
    }
    add({ is: 'foil', ...wing, at }, frame);
    for (const [from, to] of wing.seams ?? []) add({ is: 'rod', from, end: to, r: .012, seg: 4,
      at, rot: wing.rot, two: wing.two, mat: 'bore', to: 1 }, frame);
  }
  if (kind === 'heli') {
    for (const [i, r] of form.rotors.entries()) rotor(yard, i ? 'rotorUpper' : 'rotor', r);
    if (form.tailRotor) rotor(yard, 'tail', { ...form.tailRotor, tail: true });
    if (form.chin) {
      yard.frame('chin', 'body', form.chin);
      yard.frame('gun', 'chin', [0, 0, 0]);
    }
    yard.strobe = form.strobe;
    yard.gunDrop = form.gunDrop;
  } else {
    yard.bombs = form.bombs.map(({ at }, i) => {
      yard.frame('bomb' + i, 'body', at);
      return at;
    });
    for (const [i, { parts }] of form.bombs.entries()) for (const b of parts ?? []) add(b, 'bomb' + i);
    yard.burners = form.burners;
    yard.shade = { L: size.length, S: size.span, ...form.shade };
  }
  for (const b of form.details ?? []) add(b);
  airFittings(yard, form.fittings ?? [], skin);
  cockpits(yard, form.cockpits ?? [], (geo, mat, at, rot) => yard.add(geo, mat, { frame: 'body', at, rot, to: 1, thin: true, cast: false }));
  yard.spots = form.marks ?? [];
  for (const part of yard.parts) { part.skinEdges = false; if (part.strips) part.spots = yard.spots; }
  yard.ports = form.ports ?? {};
  for (const v of form.varies ?? []) yard.vary(v.name, v.on ?? 'body', v.lo, v.hi);
  return yard;
}

export function formed(yard, spec) {
  const { form, size, kind } = spec;
  if (kind === 'heli' || kind === 'jet') return formedAir(yard, spec);
  const B = 'body', T = 'turret', t = form.turret, g = form.gun; yard.frame(B, 'root', [0, 0, 0]); yard.frame(T, B, t.at); yard.frame('gun', T, [g.x ?? 0, g.y, 0]);
  yard.add(turretShape(t), 'paint', { frame: T, to: 2, plate: true });
  for (const [name, home] of Object.entries(SECTIONS)) for (const b of form[name] ?? []) place(yard, b, home);
  // 포신: [포탑 축에서의 z, 반지름] 을 차례로
  const cal = size.calibre ?? .12, tip = g.line.at(-1)[0]; yard.add(lathe([...g.line, [tip, cal / 2], [tip - .25, cal / 2]], yard.seg(18), 'z', .35), g.mat ?? 'paint', { frame: 'gun', to: 2 }); yard.add(tube(cal * .49, cal * .49, .02, yard.seg(12)), 'bore', { frame: 'gun', at: [0, 0, tip - .2], to: 1 });
  for (const z of g.rings ?? []) { const i = g.line.findIndex(p => p[0] > z), r = i > 0 ? mix(g.line[i - 1][1], g.line[i][1], (z - g.line[i - 1][0]) / (g.line[i][0] - g.line[i - 1][0])) : g.line[0][1]; yard.add(tube(r * 1.08, r * 1.08, .045, yard.seg(16)), 'paint', { frame: 'gun', at: [0, 0, z] }); }

  // 달리는 부분
  const { gear } = form;
  if (gear.tyres) {
    for (const z of gear.tyres) for (const s of [1, -1]) {
      const start = yard.parts.length;
      tyre(yard, { x: s * gear.x, y: gear.r, z, r: gear.r, width: gear.w, side: s });
      // 실물의 단색 휠에는 차체 위장색을 입히지 않는다.
      if (gear.hub) for (let i = start; i < yard.parts.length; i++) {
        const part = yard.parts[i];
        if (part.mat === 'paint') part.mat = gear.hub;
      }
    }
  } else {
    const thick = .05, ground = thick + .012, wheels = gear.wheels.map(z => ({ z, y: ground + gear.r, r: gear.r })), [idler, drive] = [gear.idler, gear.drive].map(([z, y, r]) => ({ z, y, r })), loop = trackPath([...wheels, idler, drive], gear.sag ?? .03), pitch = gear.pitch ?? .16;
    for (const s of [1, -1]) {
      for (const w of wheels) { roadWheel(yard, { x: s * gear.x, y: w.y, z: w.z, r: gear.r, width: gear.w * .72, side: s, hole: gear.holes }); if (gear.ribs) for (let i = 0; i < gear.ribs; i++) { const a = i / gear.ribs * PI * 2; yard.add(box(.03, gear.r * .5, .045, .008), 'paint', { at: [s * (gear.x + gear.w * .3), w.y + cos(a) * gear.r * .52, w.z + sin(a) * gear.r * .52], rot: [a, 0, 0], wheel: { y: w.y, z: w.z, k: 1 / gear.r, r: gear.r }, zone: 'wheel' }); } yard.add(box(.1, .13, .42, .03), 'steel', { at: [s * (gear.x - gear.w * .55), w.y + .12, w.z + .2], rot: [.5, 0, 0] }); }
      roadWheel(yard, { x: s * gear.x, y: idler.y, z: idler.z, r: idler.r, width: gear.w * .6, side: s }); sprocket(yard, { x: s * gear.x, y: drive.y, z: drive.z, r: drive.r, width: gear.w * .8, side: s, teeth: gear.teeth ?? 12 });
      for (const [z, y, r] of gear.rollers ?? []) yard.add(tube(r, r, gear.w * .5, yard.seg(12), 'x'), 'rubber', { at: [s * gear.x, y, z] });
    }
    yard.track = { loop, xs: [-gear.x, gear.x], width: gear.w, thick, pitch: loop.length / round(loop.length / pitch), shoe: trackShoe(gear.w, pitch, thick) }; yard.bands = [-1, 1].map(s => trackBand(loop, gear.w * .97, yard.tier ? thick * 1.2 : thick * .6, yard.track.pitch).translate(s * gear.x, 0, 0));
  }
  yard.roll = gear.r; yard.ports = { muzzle: tip + .05, mg: form.ports?.mg ?? [.5, 1.2, .6], coax: form.ports?.coax ?? [.25, g.y, g.line[0][0] + .2], eject: form.ports?.eject ?? [.6, 1.1, 0], missile: form.ports?.missile ?? [1, .6, .6] };
  yard.spots = form.marks ?? []; yard.real = { height: form.height }; for (const v of form.varies ?? []) yard.vary(v.name, v.on ?? B, v.lo, v.hi);
  return yard;
}

import * as THREE from 'three';
import { areaIndex } from '../mapped/area-index.js';
import { frameOf } from '../mapped/frame.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { shotsIn } from '../mapped/shots.js';
import { hashId } from '../mapped/spatial.js';
import { box as farBox } from './detail-range/boxes.js';
import { Parts, figured } from './parts.js';
import { addPerson } from './people.js';
import { write } from './print-sheet.js';
import { drain } from './steps.js';
import { addPlanter, crowd, dress, lettered, modelled, seat } from './scenery.js';

const steel = '#3a4044', wood = '#9a6a3c', pale = '#a87644', painted = { rough: .45, metal: .3 }, grain = { rough: .65, soft: .01 };
const half = [5.2, 3.9], ring = Array.from({ length: 24 }, (_, step) => [Math.cos(step * Math.PI / 12), Math.sin(step * Math.PI / 12)]);
// Blue, green, yellow and red: the four levels a fine dust board shows.
const levels = ['#2f7fd1', '#3f9c4a', '#e7b62f', '#cf3f36'];

/** 가장 가까운 점. 제곱으로 먼저 거르고 남은 것만 `Math.hypot` 으로 견준다. */
function nearestOf(points, x, z) {
  let best = points[0], away = Math.hypot(best[0] - x, best[1] - z), most = away * away * (1 + 1e-9);
  for (let i = 1; i < points.length; i++) {
    const dx = points[i][0] - x, dz = points[i][1] - z;
    if (dx * dx + dz * dz > most) continue;
    const here = Math.hypot(dx, dz);
    if (here < away) { best = points[i]; away = here; most = away * away * (1 + 1e-9); }
  }
  return best;
}

/** The small parks whose record names a thing to photograph. The thing stands where nothing else does, with its front to the nearest street. */
export const pocketPlans = data => drain(pocketPlanSteps(data));

export function* pocketPlanSteps(data) {
  const { street, structures, surface, manifest, mobility } = data;
  const taken = areaIndex([...structures.buildings, ...street.roadSurfaces, ...surface.water]), ways = [...street.roadSurfaces, ...mobility.roads].flatMap(way => way.ring);
  // A park whose thing has no model yet (a splash pad, exercise machines, a fountain) is left as it stands, as a place with no thing named.
  const planSteps = function* ({ name, thing, point: [x, z] }) {
    const court = thing === '농구장' && surface.green.find(shape => shape.role === 'pitch' && containsPoint({ ring: shape.ring, holes: [] }, [x, z]) || Math.hypot(shape.point[0] - x, shape.point[1] - z) < 25 && shape.role === 'pitch');
    if (court) {
      // The spot lies at one end of the recorded court. The hoop stands at the other.
      const { x: cx, z: cz, u, long, wide } = frameOf(court.ring), toSpot = Math.sign((x - cx) * u[0] + (z - cz) * u[1]) || 1;
      return { name, thing, point: [cx, cz], toRoad: u.map(value => value * toSpot), court: [long, wide], seed: 0 };
    }
    const [nx, nz] = nearestOf(ways, x, z), away = Math.hypot(nx - x, nz - z) || 1, toRoad = [(nx - x) / away, (nz - z) / away];
    let best, least = Infinity;
    const look = reach => { for (const [dx, dz] of reach ? ring : [[0, 0]]) {
      const [ox, oz] = [x + dx * reach, z + dz * reach];
      let cost = reach * .5;
      for (const along of [-1, -.5, 0, .5, 1]) for (const out of [-1, 0, 1]) if (taken(ox + toRoad[1] * along * half[0] + toRoad[0] * out * half[1], oz - toRoad[0] * along * half[0] + toRoad[1] * out * half[1])) cost += 1;
      if (cost < least) [best, least] = [[ox, oz], cost];
    } };
    for (const reach of [0, 1.5, 3, 4.5, 6, 8]) { look(reach); yield; }
    return { name, thing, point: best, toRoad, seed: hashId(name) };
  };
  yield;
  const plans = [];
  for (const shot of shotsIn(manifest).filter(({ kind, thing }) => kind === '공원' && (Object.hasOwn(things, thing) || thing === '농구장'))) { plans.push(yield* planSteps(shot)); yield; }
  return plans;
}

/** The floors they stand on. */
export const pocketFloors = plans => plans.map(({ point: [x, z], toRoad: [dx, dz], court: size }) => {
  const [wide, deep] = size ? [size[1] + .4, size[0] + .4] : half, ring = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([along, out]) => [x + dz * along * wide + dx * out * deep, z - dx * along * wide + dz * out * deep]);
  return { ring, holes: [] };
});

/** Trees give shade behind the seats. They are drawn. */
export function shadeTrees(data, plans) {
  const taken = areaIndex([...data.structures.buildings, ...data.street.roadSurfaces, ...data.surface.water]);
  return plans.filter(({ court }) => !court).flatMap(({ point: [x, z], toRoad: [dx, dz], seed, thing }) => [[-6.4, -3.4], [7.0, -2.4], ...(thing === '미세먼지 안내판' ? [] : [[-2.2, -6.2], [3.4, -5.8]])].map(([along, out], index) => ({ x: x + dz * along + dx * out, z: z - dx * along + dz * out, seed: seed + index * 77 })))
    .filter(({ x, z }) => ![[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].some(([ox, oz]) => taken(x + ox, z + oz)));
}

export const pocketPrints = (sheet, plans) => plans.length && {
  names: plans.map(({ name }) => sheet.add(420, 130, (ctx, width, height) => {
    ctx.fillStyle = '#f1ede0';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#2f6146';
    ctx.fillRect(0, height - 14, width, 14);
    write(ctx, name, [14, 8, width - 28, height - 30], '#24402f', 900);
  })),
  dust: sheet.add(300, 126, (ctx, width, height) => {
    ctx.fillStyle = '#23415e';
    ctx.fillRect(0, 0, width, height);
    write(ctx, '미세먼지', [16, 16, width - 32, height - 32], '#f4f6f2', 900);
  }),
};

/** A floor of pavers in three tones. */
function court(parts, [long, deep], tones = ['#b9a58f', '#ab9580', '#c6b7a2'], size = [.8, .4]) {
  parts.box([long * 2, .5, deep * 2], [0, -.215, 0], '#8e877c', { soft: .02, rough: .95 });
  const lists = tones.map(() => []);
  for (let row = 0; row * size[1] < deep * 2 - .3; row++) for (let at = 0; at * size[0] < long * 2 - .3; at++) {
    const a = -long + .15 + at * size[0] + (row % 2 ? .18 : 0), z = -deep + .15 + row * size[1], b = Math.min(long - .12, a + size[0] - .015), c = z + size[1] - .015;
    if (b > a) lists[(row * 5 + at * 3 + (row * at) % 4) % 3].push(a, .05, z, a, .05, c, b, .05, c, a, .05, z, b, .05, c, b, .05, z);
  }
  lists.forEach((list, index) => parts.flat(list, tones[index], { rough: .9 }));
}

/** A bench with a back and arms. `turn` is the way it faces. */
export function bench(parts, [x, y, z], turn, length = 1.7) {
  const c = Math.cos(turn), s = Math.sin(turn), at = (u, up, w) => [x + u * c + w * s, y + up, z + w * c - u * s], angle = [0, turn, 0];
  for (let slat = 0; slat < 5; slat++) parts.box([length, .035, .082], at(0, .45, -.14 + slat * .095), slat % 2 ? wood : pale, { turn: angle, ...grain });
  for (let slat = 0; slat < 3; slat++) parts.box([length, .10, .03], at(0, .62 + slat * .13, -.22 - slat * .035), slat % 2 ? wood : pale, { turn: angle, ...grain });
  for (const u of [-length / 2 + .16, length / 2 - .16]) {
    parts.box([.055, .44, .06], at(u, .22, .20), steel, { turn: angle, ...painted }).box([.055, .96, .06], at(u, .48, -.26), steel, { turn: angle, ...painted }).box([.055, .05, .56], at(u, .41, -.02), steel, { turn: angle, ...painted });
    parts.box([.06, .035, .46], at(u, .68, .0), steel, { turn: angle, ...painted }).box([.05, .26, .05], at(u, .56, .20), steel, { turn: angle, ...painted });
  }
}

/** A lamp with its own solar panel. */
function gardenLamp(parts, x, z) {
  parts.bar([x, 0, z], [x, 2.7, z], .045, steel, { sides: 10, ...painted }).bar([x, 0, z], [x, .10, z], .12, steel, { sides: 10, ...painted }).bar([x, 2.35, z], [x, 2.62, z], .11, '#f6efd9', { sides: 12, end: .13, glow: 5 });
  parts.bar([x, 2.62, z], [x, 2.68, z], .19, steel, { sides: 12, end: .15, ...painted }).box([.52, .03, .36], [x, 2.86, z], '#1c2740', { turn: [.5, 0, 0], soft: .006, rough: .2, metal: .4 });
}

const leaf = new THREE.PlaneGeometry(.17, .13), bloom = new THREE.PlaneGeometry(.07, .06), spot = new THREE.Object3D();

/** Posts, beams and slats with a climber on top. */
function pagora(parts, seed) {
  const kind = (seed >>> 4) % 3, white = kind === 0, post = white ? '#e6e3da' : kind === 1 ? '#6d4a30' : '#4c5a52', slat = white ? '#d9d5ca' : kind === 1 ? '#8a5f3c' : '#8f6a45';
  for (const x of [-2.5, 2.5]) for (const z of [-1.55, 1.15]) {
    parts.box([.19, 2.62, .19], [x, 1.31, z], post, { soft: .02, rough: .7 }).box([.36, .22, .36], [x, .11, z], '#a9a498', { soft: .03, rough: .9 });
    for (const side of [-1, 1]) parts.bar([x + side * .03, 2.0, z], [x + side * .55 * -Math.sign(x * side) * side, 2.58, z], .045, post, { sides: 6, rough: .7 });
  }
  for (const z of [-1.55, 1.15]) parts.box([6.3, .22, .12], [0, 2.70, z], post, { soft: .02, rough: .7 });
  for (let at = 0; at < 15; at++) parts.box([.08, .15, 3.9], [-2.94 + at * .42, 2.88, -.2], slat, { soft: .012, rough: .75 });
  for (let at = 0; at < 6; at++) parts.box([6.2, .05, .06], [0, 2.98, -1.9 + at * .68], slat, { soft: .01, rough: .75 });
  // The climber covers one end and hangs over the edges.
  const greens = ['#4d7a33', '#5f8f3f', '#3c6229', '#73a04c'], purple = ['#8d6bc4', '#a88bd6', '#7552ad'];
  for (let at = 0; at < 900; at++) {
    const u = (at * .8192) % 1, v = (at * .671 + .1) % 1, edge = at % 4 === 0, x = -3.1 + u * (edge ? 6.2 : 5.2), z = edge ? (at % 8 ? 1.72 : -2.1) : -2.0 + v * 3.6;
    spot.position.set(x, 3.06 + Math.sin(x * 3 + z * 2) * .07 + (edge ? ((at * .5497) % 1) ** 2 * -.55 : ((at * .5497) % 1) * .18), z);
    spot.rotation.set(-1.1 + Math.sin(at) * .8, at * 2.4, Math.cos(at * 1.7) * .7);
    spot.updateMatrix();
    parts.add(leaf, spot.matrix, greens[at % 4], { rough: .85 });
  }
  for (let cluster = 0; cluster < 26; cluster++) {
    const x = -2.9 + (cluster * .8192 % 1) * 5.8, z = cluster % 3 ? 1.62 - (cluster * .671 % 1) * .5 : -1.4 + (cluster * .5497 % 1) * 2, long = .30 + (cluster * .5497 % 1) * .30;
    for (let at = 0; at < 26; at++) {
      const down = at / 26, wide = .10 * (1 - down) + .02;
      spot.position.set(x + Math.cos(at * 2.4) * wide, 2.80 - down * long, z + Math.sin(at * 2.4) * wide);
      spot.rotation.set(at, at * 1.3, 0);
      spot.updateMatrix();
      parts.add(bloom, spot.matrix, purple[at % 3], { rough: .8 });
    }
  }
  bench(parts, [-1.1, .05, -1.0], 0, 2.0);
  bench(parts, [1.25, .05, -1.0], 0, 2.0);
  addPerson(parts, [-1.5, .05, -.98], .1, { ...dress(3), pose: 'sit', hair: '#b9b5ad' });
  addPerson(parts, [1.5, .05, -.98], -.2, { ...dress(5), pose: 'sit', bag: '#3b4f6e' });
}

/** A post with four round lamps. The lit one shows the air of the day. */
function dustBoard(parts) {
  parts.box([1.1, .34, .7], [0, .17, 0], '#a9a498', { soft: .03, rough: .9 });
  for (const x of [-.46, .46]) parts.box([.11, 2.9, .11], [x, 1.5, 0], '#dfe3e4', { soft: .015, ...painted });
  parts.box([1.16, 2.30, .20], [0, 1.92, 0], '#23415e', { soft: .04, ...painted }).box([1.28, .07, .34], [0, 3.10, 0], '#dfe3e4', { soft: .02, ...painted });
  parts.box([1.0, .03, .5], [0, 3.34, -.02], '#1c2740', { turn: [.45, 0, 0], soft: .006, rough: .2, metal: .4 }).bar([0, 3.1, 0], [0, 3.32, 0], .03, steel);
  levels.forEach((hex, index) => {
    const x = index % 2 ? .27 : -.27, y = index < 2 ? 2.02 : 1.48, lit = index === 1;
    for (const side of [1, -1]) {
      parts.bar([x, y, .10 * side], [x, y, .125 * side], .225, lit ? hex : new THREE.Color(hex).lerp(new THREE.Color('#23415e'), .25).getStyle(), { sides: 24, rough: .35, glow: lit ? 3 : .2 });
      for (const eye of [-.075, .075]) parts.ball([.045, .06, .02], [x + eye, y + .05, .13 * side], '#f7f6f0', { rough: .4 });
      // The mouth turns down as the air gets worse.
      for (let at = -2; at <= 2; at++) parts.ball([.05, .03, .02], [x + at * .032, y - .075 + (index < 2 ? 1 : -1) * at * at * .009 * (index === 1 ? .6 : 1), .13 * side], '#f7f6f0', { rough: .4 });
    }
  });
  bench(parts, [-2.9, .05, -.9], .25);
  bench(parts, [2.9, .05, -.9], -.25);
  addPerson(parts, [1.25, .05, 1.5], Math.PI + .6, { ...dress(1), bag: '#7a5a3a' });
  addPerson(parts, [-2.9, .05, -.88], .25, { ...dress(6), pose: 'sit' });
}

function benches(parts) {
  bench(parts, [-1.15, .05, -.5], .12, 1.9);
  bench(parts, [1.25, .05, -.5], -.12, 1.9);
  bench(parts, [-3.8, .05, .8], 1.1);
  bench(parts, [3.9, .05, .8], -1.1);
  addPlanter(parts, [0, .05, -1.9], 3.4, 1);
  addPlanter(parts, [3.4, .05, -1.9], 2.2, 2);
  addPlanter(parts, [-3.4, .05, -1.9], 2.2, 0);
  addPerson(parts, [-1.5, .05, -.48], .15, { ...dress(1), pose: 'sit', hair: '#b9b5ad' });
  addPerson(parts, [2.3, .05, 1.5], -2.4, { ...dress(5), pose: 'phone', bag: '#4a6b52' });
}

/** A six-sided pavilion with a tiled roof. Its floor is a step up and rails run between the posts. */
function pavilion(parts) {
  const at = (turn, reach, y) => [Math.cos(turn * Math.PI / 3 + Math.PI / 6) * reach, y, Math.sin(turn * Math.PI / 3 + Math.PI / 6) * reach - .4], red = '#7b2f22', green = '#2c6a58';
  const slab = (reach, low, high, hex) => parts.add(new THREE.CylinderGeometry(reach, reach, high - low, 6).rotateY(Math.PI / 6), [0, (low + high) / 2, -.4], hex, { rough: .9 });
  slab(3.0, -.2, .22, '#a9a395');
  slab(2.6, .22, .52, '#8a6038');
  slab(2.5, .52, .56, '#a5774a');
  for (let side = 0; side < 6; side++) {
    const [a, b] = [at(side, 2.35, 0), at(side + 1, 2.35, 0)], angle = [0, -Math.atan2(b[2] - a[2], b[0] - a[0]), 0], middle = y => [(a[0] + b[0]) / 2, y, (a[2] + b[2]) / 2], long = Math.hypot(b[0] - a[0], b[2] - a[2]);
    parts.bar([a[0], .5, a[2]], [a[0], 3.0, a[2]], .12, red, { sides: 12, rough: .6 });
    parts.box([long, .20, .13], middle(2.86), green, { turn: angle, soft: .015, rough: .7 }).box([long, .10, .22], middle(3.02), '#a8402c', { turn: angle, soft: .015, rough: .7 });
    // The side towards the street stays open.
    if (side !== 1) {
      for (const y of [.80, 1.12]) parts.box([long - .2, .06, .07], middle(y), red, { turn: angle, soft: .012, rough: .7 });
      for (let post = 1; post < 8; post++) parts.box([.05, .56, .05], [a[0] + (b[0] - a[0]) * post / 8, .84, a[2] + (b[2] - a[2]) * post / 8], red, { turn: angle, rough: .7 });
    }
  }
  // 멀리서 지붕은 위로 좁아지는 상자 둘이다.
  figured(parts, [farBox([6.3, .95, 6.3], [0, 3.42, -.4], '#3d4144', { rough: .9, taper: [.52, .52] }), farBox([3.28, 1.2, 3.28], [0, 4.5, -.4], '#3d4144', { rough: .9, taper: [.1, .1] })], () => {
    for (let side = 0; side < 6; side++) {
      // Each roof face sags towards the eaves. Rolls of tiles run down it.
      const steps = [[3.55, 2.98], [2.5, 3.46], [1.35, 4.12], [.16, 5.05]], edge = (turn, part) => { const [reach, y] = steps[part], end = Math.abs(turn - side - .5) * 2; return at(turn, reach * (1 - .134 * (1 - end ** 2)), y + (part ? 0 : end ** 3 * .16)); };
      for (const [lift, hex] of [[0, '#3d4144'], [-.10, '#5d3020']]) parts.skin(steps.map((_, part) => [0, .25, .5, .75, 1].map(u => { const [x, y, z] = edge(side + u, part); return [x, y + lift, z]; })), hex, { rough: .9 });
      for (let roll = 1; roll < 10; roll++) for (let part = 1; part < 4; part++) parts.bar(edge(side + roll / 10, part - 1), edge(side + roll / 10, part), .04, '#4f5457', { sides: 5, end: .028, rough: .9 });
      for (let part = 1; part < 4; part++) { const [p, q] = [edge(side, part - 1), edge(side, part)]; parts.bar([p[0], p[1] + .08, p[2]], [q[0], q[1] + .08, q[2]], .10, '#b0aca0', { sides: 6, end: .08, rough: .9 }); }
    }
  }, { matched: true });
  parts.ball([.36, .42, .36], [0, 5.22, -.4], '#3a3d3f', { rough: .8 }).ball([.22, .26, .22], [0, 5.52, -.4], '#3a3d3f', { rough: .8 });
  parts.box([1.5, .18, .5], [0, .12, 2.35], '#a9a395', { soft: .03, rough: .9 });
  addPerson(parts, [-1.2, .10, .3], .7, { ...dress(2), pose: 'sit', hair: '#b9b5ad' });
  addPerson(parts, [.5, .10, .2], -.4, { ...dress(5), pose: 'sit', hair: '#8d8a84', skirt: '#3c4460' });
  addPerson(parts, [3.5, 0, 2.1], -2.2, { ...dress(7), bag: '#8a4a34' });
}

/** A court in its recorded size with painted lines. The hoop stands at its far end. */
function basketball(parts, [long, wide]) {
  parts.box([wide * 2 + .6, .4, long * 2 + .6], [0, -.16, 0], '#3c7a62', { soft: .02, rough: .85 }).box([wide * 2, .3, long * 2], [0, -.09, 0], '#4a8fb3', { soft: .004, rough: .8 });
  const end = -long + .9, line = (w, d, x, z) => parts.box([w, .2, d], [x, -.033, z], '#eef0ec', { soft: .001, rough: .8 });
  parts.box([4.9, .25, 5.8], [0, -.061, end + 2.2], '#b5523c', { soft: .002, rough: .8 });
  for (const x of [-wide + .1, wide - .1]) line(.07, long * 2 - .2, x, 0);
  for (const z of [-long + .1, long - .1]) line(wide * 2 - .2, .07, 0, z);
  for (const x of [-2.45, 2.45]) line(.07, 5.8, x, end + 2.2);
  line(4.9, .07, 0, end + 5.1);
  const reach = Math.min(6.75, wide - .5);
  for (let at = 0; at < 26; at++) { const [a, b] = [at, at + 1].map(step => Math.PI * step / 26); parts.box([reach * Math.PI / 26 + .03, .2, .07], [Math.cos((a + b) / 2) * reach, -.031, end + 1.2 + Math.sin((a + b) / 2) * reach], '#eef0ec', { turn: [0, Math.PI / 2 - (a + b) / 2, 0], soft: .001, rough: .8 }); }
  // Post, arm, board, rim and net.
  parts.box([.9, .5, 1.3], [0, .25, end - 1.2], '#2d5f94', { soft: .06, rough: .5 }).bar([0, .4, end - 1.2], [0, 3.1, end - .9], .09, '#2d5f94', { sides: 12, ...painted }).bar([0, 2.5, end - .95], [0, 3.35, end], .06, '#2d5f94', { sides: 10, ...painted });
  parts.box([1.8, 1.05, .05], [0, 3.42, end], '#f2f3ef', { soft: .01, rough: .3 });
  for (const [w, h, y, x] of [[1.8, .05, 3.92, 0], [1.8, .05, 2.92, 0], [.05, 1.05, 3.42, -.87], [.05, 1.05, 3.42, .87], [.62, .05, 3.55, 0], [.62, .05, 3.10, 0], [.05, .5, 3.32, -.29], [.05, .5, 3.32, .29]]) parts.box([w, h, .02], [x, y, end + .03], '#c8372c', { soft: .003, rough: .5 });
  parts.add(new THREE.TorusGeometry(.23, .018, 8, 24).rotateX(Math.PI / 2), [0, 3.05, end + .38], '#e0632a', painted);
  for (let cord = 0; cord < 12; cord++) for (const way of [1, -1]) { const turn = cord * Math.PI / 6, next = turn + way * .52; parts.bar([Math.cos(turn) * .23, 3.05, end + .38 + Math.sin(turn) * .23], [Math.cos(next) * .13, 2.62, end + .38 + Math.sin(next) * .13], .007, '#f3f2ec', { sides: 4, rough: .9 }); }
  parts.ball([.24, .24, .24], [.15, 3.7, end + 1.1], '#d5702b', { rough: .7 });
  for (const [index, [x, z, turn]] of [[.4, end + 3.2, Math.PI], [-1.9, end + 2.4, 2.2], [2.6, end + 4.6, -2.6], [-3.4, end + 5.4, 2.7]].entries()) addPerson(parts, [x, .06, z], turn, { ...dress(index * 2 + 1), hair: '#1d1815' });
}

/** A floor fountain: jets in rows from flush nozzles on a wet granite floor, and the pump's cabinet at the side. */
function floorFountain(parts) {
  parts.box([7.4, .03, 5.0], [-.3, .045, -.6], '#6f6c66', { soft: .001, rough: .12, metal: .1 });
  for (let row = 0; row < 4; row++) for (let at = 0; at < 6; at++) {
    const x = -3.1 + at * 1.16, z = -2.3 + row * 1.12, tall = .45 + ((row * 7 + at * 5) % 6) * .2;
    parts.bar([x, .055, z], [x, .066, z], .045, '#4b4f52', { sides: 10, ...painted });
    // A jet thins as it rises and breaks into drops where it falls back onto the wet floor.
    parts.bar([x, .066, z], [x, .066 + tall, z], .014, '#e4f3f6', { sides: 6, end: .006, rough: .05, glow: .2 });
    for (let drop = 0; drop < 6; drop++) {
      const turn = drop * 1.05 + row, out = .08 + drop % 3 * .05;
      parts.ball([.035, .05, .035], [x + Math.cos(turn) * out, .066 + tall * (.94 - drop % 3 * .12), z + Math.sin(turn) * out], '#eef7f8', { rough: .05, glow: .2 });
    }
    parts.ball([.36, .012, .36], [x, .062, z], '#5c6a6c', { rough: .04, metal: .1 });
  }
  parts.box([.9, 1.1, .6], [4.3, .55, -2.6], '#8c949a', { soft: .02, ...painted }).box([.7, .18, .02], [4.3, .82, -2.29], '#2f6f8f', { soft: .004, rough: .4 });
  addPerson(parts, [-1.8, .05, 1.0], .4, { ...dress(4), legs: '#d9c27a', hair: '#1d1815' });
  addPerson(parts, [2.2, .05, 2.6], -2.8, { ...dress(2), pose: 'phone', bag: '#4a6b52' });
}

/** A wall fountain: water falls in a sheet from the lip of a stone wall into a long basin. */
function wallFountain(parts) {
  for (let row = 0; row < 5; row++) for (let at = 0; at < 7; at++) {
    const shift = row % 2 ? .45 : 0, x = -3.5 + at * 1.05 + shift, w = .98, h = .40;
    if (x + w / 2 > 4.1) continue;
    parts.box([w, h, .7], [x, .32 + row * .42, -2.6], ['#8f8a80', '#9d978c', '#837e75'][(row + at) % 3], { soft: .05, rough: .95 });
  }
  parts.box([8.0, .16, .9], [.2, 2.42, -2.55], '#b8b2a6', { soft: .04, rough: .8 });
  // Water falls in strands a hand off the wall, the stone showing between them, and breaks into foam at the basin.
  parts.box([7.4, 2.0, .02], [.2, 1.3, -2.24], '#5f6a68', { soft: .002, rough: .05, metal: .2 });
  for (let strand = 0; strand < 34; strand++) {
    const x = -3.3 + strand * .22 + (strand * .37 % .08), wide = .035 + (strand * 7 % 5) * .012;
    parts.box([wide, 2.06, .012], [x, 1.33, -2.2], strand % 4 ? '#7f9ea6' : '#c4dbe0', { soft: .001, rough: .04, metal: .1, glow: .04 });
  }
  for (let at = 0; at < 14; at++) parts.ball([.7, .16, .4], [-3.2 + at * .5, .34, -2.05], '#eef6f6', { rough: .3 });
  parts.box([8.2, .5, 1.6], [.2, .25, -1.5], '#a7a196', { soft: .04, rough: .9 }).box([7.8, .05, 1.25], [.2, .44, -1.5], '#4d7f8a', { soft: .002, rough: .03, metal: .15 });
  bench(parts, [-2.6, .05, 1.6], Math.PI, 1.9);
  bench(parts, [2.4, .05, 1.6], Math.PI, 1.9);
  addPerson(parts, [-2.2, .05, 1.62], Math.PI, { ...dress(3), pose: 'sit', hair: '#b9b5ad' });
  addPerson(parts, [1.0, .05, .2], -2.9, { ...dress(6), bag: '#7a5a3a' });
}

/** A play frame of logs and ropes: a deck on posts, a net to climb, balance logs and a short slide. */
function ecoPlay(parts) {
  const log = '#8a6644', bark = '#6e4f33', rope = '#c9b48a';
  parts.box([10, .12, 7], [0, .02, -.4], '#b08f62', { soft: .01, rough: 1 });
  for (const [x, z] of [[-1.6, -2.6], [1.6, -2.6], [-1.6, -.2], [1.6, -.2]]) parts.bar([x, 0, z], [x, 2.6, z], .14, log, { sides: 9, rough: .85 });
  parts.box([3.6, .12, 2.8], [0, 1.4, -1.4], '#9b7650', { soft: .02, rough: .8 });
  for (let at = 0; at < 9; at++) parts.bar([-1.7 + at * .42, 1.46, -2.75], [-1.7 + at * .42, 2.1, -2.75], .03, log, { sides: 6 });
  parts.bar([-1.8, 2.1, -2.75], [1.8, 2.1, -2.75], .06, bark, { sides: 8 });
  // The roof of four slopes.
  for (const side of [-1, 1]) parts.box([4.1, .06, 1.8], [0, 2.95, -1.4 + side * .75], '#6c4a2f', { turn: [side * .55, 0, 0], soft: .01, rough: .9 });
  // A rope net from the deck to the ground.
  for (let at = 0; at < 7; at++) {
    parts.bar([-1.5 + at * .5, 1.4, -.1], [-1.5 + at * .5, 0, 1.4], .018, rope, { sides: 4, rough: .95 });
    parts.bar([-1.6, 1.4 - at * .2, -.1 + at * .215], [1.6, 1.4 - at * .2, -.1 + at * .215], .018, rope, { sides: 4, rough: .95 });
  }
  parts.box([.9, .06, 3.2], [2.4, .9, -.4], '#2f8a56', { turn: [-.5, 0, 0], soft: .02, rough: .4 });
  for (const [x, z, turn] of [[-3.6, 1.2, .3], [-3.9, -1.6, -.6], [3.8, 1.9, .9]]) parts.add(new THREE.CylinderGeometry(.16, .18, 2.4, 9).rotateZ(Math.PI / 2).rotateY(turn), [x, .32, z], bark, { rough: .9 });
  for (const [x, z] of [[-4.3, -.2], [-3.4, -.4], [4.4, .4]]) parts.bar([x, 0, z], [x, .35 + (x * 7 % 3) * .1, z], .2, log, { sides: 9, rough: .85 });
  addPerson(parts, [-.6, 1.46, -1.5], .3, { ...dress(5), legs: '#3b5a8a', hair: '#1d1815' });
  addPerson(parts, [-3.6, .5, 1.2], 1.9, { ...dress(7), hair: '#1d1815' });
}

/** A splash frame: posts and decks in strong colours, a tipping bucket on top, sprays and a slide into the shallow floor. */
function splashFrame(parts, seed) {
  const colours = [['#2f7fd1', '#f0c232', '#d9463a'], ['#3aa06a', '#f08a2f', '#2f7fd1']][seed % 2], [frame, deck, accent] = colours;
  parts.box([9.6, .04, 6.8], [0, .055, -.4], '#3f8fa8', { soft: .002, rough: .15, metal: .1 });
  for (const [x, z] of [[-1.7, -2.5], [1.7, -2.5], [-1.7, .3], [1.7, .3]]) parts.bar([x, 0, z], [x, 3.6, z], .11, frame, { sides: 12, ...painted });
  parts.box([3.6, .12, 3.0], [0, 1.5, -1.1], deck, { soft: .03, rough: .5 });
  parts.box([3.8, .14, 3.2], [0, 3.6, -1.1], accent, { soft: .04, rough: .5 });
  // The bucket tips when it fills: here it pours.
  parts.bar([0, 3.66, -1.1], [0, 4.3, -1.1], .06, frame, { sides: 8, ...painted });
  parts.add(new THREE.CylinderGeometry(.75, .5, .9, 18, 1, true).rotateZ(.6), [0, 4.75, -1.1], deck, { rough: .45 });
  for (let strand = 0; strand < 5; strand++) parts.bar([.45 + strand * .04, 4.2, -1.2 + strand * .05], [.75 + strand * .09, .1, -1.3 + strand * .1], .025, '#cfe6ec', { sides: 6, end: .05, rough: .05, glow: .15 });
  for (const x of [-1.7, 1.7]) for (let at = 0; at < 3; at++) parts.bar([x, 2.2 + at * .3, .3], [x + (x < 0 ? -.6 : .6), 1.4 + at * .3, .9], .02, '#d7eef3', { sides: 6, end: .05, rough: .05, glow: .2 });
  // A curved slide down one side and the steps up the other.
  for (let at = 0; at < 10; at++) parts.box([.8, .08, .42], [2.3 + at * .14, 1.42 - at * .14, -1.6 + at * .38], accent, { turn: [-.35, 0, 0], soft: .02, rough: .35 });
  for (let step = 0; step < 6; step++) parts.box([1.0, .1, .32], [-2.4, .25 * (step + 1), .2 - step * .3], deck, { soft: .02, rough: .6 });
  for (const [x, z] of [[-3.6, 2.0], [3.4, 2.2]]) parts.bar([x, 0, z], [x, 1.1, z], .09, frame, { sides: 10, ...painted }).ball([.5, .3, .5], [x, 1.2, z], accent, { rough: .4 });
  addPerson(parts, [-.9, .05, 1.4], .5, { ...dress(4), legs: '#d9c27a', hair: '#1d1815' });
  addPerson(parts, [3.2, .05, -2.9], 2.4, { ...dress(8), pose: 'phone', bag: '#7a5a3a' });
}

/** Outdoor exercise machines in the colours parks paint them: a waist twister, an air walker, a back roller and pull-up bars. */
function exercise(parts) {
  const yellow = '#e9b92b', green = '#3b8a52', grey = '#8f969a';
  parts.box([10, .06, 6.8], [0, .03, -.4], '#7a6a58', { soft: .004, rough: 1 });
  const post = (x, z, tall, hex = green) => parts.bar([x, 0, z], [x, tall, z], .07, hex, { sides: 12, ...painted }).ball([.18, .12, .18], [x, tall, z], yellow, painted);
  // Waist twister: a post, a round step and a handle bar.
  post(-3.6, -1.8, 1.3);
  parts.add(new THREE.CylinderGeometry(.34, .34, .08, 20), [-3.6, .32, -1.4], grey, painted);
  parts.bar([-4.0, 1.1, -1.8], [-3.2, 1.1, -1.8], .03, yellow, { sides: 8, ...painted });
  // Air walker: an A frame with two swinging legs.
  for (const x of [-1.2, -.2]) parts.bar([x, 0, -2.3], [-.7, 1.6, -1.8], .06, green, { sides: 10, ...painted }).bar([x, 0, -1.3], [-.7, 1.6, -1.8], .06, green, { sides: 10, ...painted });
  for (const [x, swing] of [[-.95, .25], [-.45, -.2]]) {
    parts.bar([x, 1.55, -1.8], [x, .35, -1.8 + swing], .03, yellow, { sides: 8, ...painted });
    parts.box([.16, .04, .3], [x, .32, -1.8 + swing], grey, painted);
  }
  parts.bar([-1.1, 1.4, -1.5], [-.3, 1.4, -1.5], .03, yellow, { sides: 8, ...painted });
  // Back roller: a curved board on two posts.
  post(1.3, -2.2, 1.2);
  post(2.5, -2.2, 1.2);
  for (let at = 0; at < 6; at++) parts.box([1.2, .06, .16], [1.9, .55 + Math.sin(at / 5 * Math.PI) * .25, -2.6 + at * .16], yellow, { soft: .02, ...painted });
  // Pull-up bars at three heights.
  for (const [x, tall] of [[3.4, 1.6], [4.1, 2.0], [4.8, 2.4]]) post(x, .6, tall);
  for (const [a, b, tall] of [[3.4, 4.1, 1.55], [4.1, 4.8, 1.95]]) parts.bar([a, tall, .6], [b, tall, .6], .025, grey, { sides: 8, metal: .7, rough: .3 });
  parts.box([1.2, .9, .06], [-3.9, .9, 1.6], '#f2efe4', { soft: .01, rough: .5 }).box([.06, .9, .06], [-4.4, .45, 1.6], grey).box([.06, .9, .06], [-3.4, .45, 1.6], grey);
  addPerson(parts, [-3.6, .36, -1.4], 0, { ...dress(2), hair: '#b9b5ad' });
  addPerson(parts, [-.7, .38, -1.65], .1, { ...dress(6), hair: '#8d8a84' });
}

const signSpot = ({ thing, court: size }) => size ? [-size[1] + .8, -size[0] + 3.4] : [-4.25, thing === '미세먼지 안내판' ? .3 : 1.9];
// The things as their parks' records name them. A fountain, a frame or a machine that a park's photographs have not shown is drawn in the way parks of the city build them.
const things = { 파고라: pagora, 정자: pavilion, 벤치: benches, '미세먼지 안내판': dustBoard, 바닥분수: floorFountain, 벽천: wallFountain, 생태놀이시설: ecoPlay, 물놀이대: splashFrame, 운동기구: exercise };

function park({ thing, seed, court: size }) {
  const parts = new Parts();
  if (size) basketball(parts, size);
  else {
    court(parts, half);
    things[thing](parts, seed);
    gardenLamp(parts, 4.7, -1.2);
    if (thing !== '벤치') addPlanter(parts, [-3.9, .05, -3.3], 2.2, seed % 3);
  }
  // The sign with the name of the park.
  const [x, z] = signSpot({ thing, court: size });
  for (const side of [-.62, .62]) parts.box([.10, 1.5, .10], [x + side, .75, z - .06], '#5b4433', grain);
  parts.box([1.5, .56, .08], [x, 1.28, z + .02], '#5b4433', grain);
  return parts;
}

export function assemblePocketParks(group, plans, ground, { sheet, prints, solid, pockets }) {
  plans.forEach((plan, index) => {
    const matrix = [seat(plan, ground, { across: plan.court ? 6 : 3, lift: .04 })], name = 'Park piece', [x, z] = signSpot(plan);
    crowd(group, () => modelled(park(plan)), solid, matrix, { name, derived: true });
    lettered(group, () => sheet.quads([{ at: [x, 1.28, z + .075], run: [1, 0], size: [1.42, .44], box: pockets.names[index] }, ...(plan.thing === '미세먼지 안내판' ? [1, -1].map(side => ({ at: [0, 2.68, .115 * side], run: [side, 0], size: [1.0, .42], box: pockets.dust })) : [])]), prints, matrix);
  });
}

/** Trees and posts keep off them. */
export const inPocket = plans => ({ x, z }) => plans.some(({ point, toRoad: [dx, dz], court: size }) => {
  const [px, pz] = [x - point[0], z - point[1]], along = px * dz - pz * dx, out = px * dx + pz * dz;
  return Math.abs(along) < (size ? size[1] + 1 : half[0] + 1) && out > (size ? -size[0] - 1 : -half[1] - .6) && out < (size ? size[0] + 2 : 14);
});

export const pocketSubjects = plans => plans.map(({ name, point, toRoad, thing, court: size }) => size
  ? { name, point, toRoad, reach: 60, sun: 30, ideal: 16, wide: 50, target: [0, -size[0] + 3.4, 1.9], shown: [[0, -size[0] + 1, 3.2], [-size[1] + 1, -size[0] + 3.4, 1.2], [0, -size[0] + 4, 1]], away: [9.5, 11.5, 14], up: [1.7, 2.3, 3.2], narrow: 1.3 }
  : { name, point, toRoad, reach: 14, sun: 30, ideal: 22, wide: 70, target: [-.5, 0, { 정자: 2.1, 벤치: 1 }[thing] ?? 1.5], shown: [[0, 0, 2.4], [-4.2, 1.9, 1.2], [2.4, 0, 1]], away: { 정자: [11, 12.5, 15], 파고라: [8.8, 10.5, 13] }[thing] ?? [7.2, 8.4, 10], up: [1.6, 2.1, 3], narrow: 1.35 });

// 정본: design/landmarks/DONGDAEMUN-CANON.md — 광장·둑·앞길
import * as THREE from 'three';
import { drawRules } from '../shared/draw-rules.js';
import { openingLight } from '../mapped/flight-clock.js';
import { dayTimeOf } from '../sun-path.js';
import { Parts } from './parts.js';
import { compactParts } from './small-attributes.js';
import { bakeVerticalAO, chiseled, seeded, turnedProfile } from './mesh-utils.js';
import { crowd, dress, seat } from './scenery.js';
import { addPerson } from './people.js';
import { bench } from './pocket-parks.js';
import { treeModels } from './tree-model.js';

// Grey granite (D01): flags in three tones, darker joints and bands.
const granite = ['#a19f99', '#959390', '#aaa7a0'], joint = '#6f6c66';
const steel = '#3a4044', pale = '#b3b0a8', cream = '#f4e2bd', wood = '#9a6a3c';
const iron = { rough: .42, metal: .55, sides: 6 }, stone = { rough: .86 }, cloth = { rough: .9 };
const canvas = ['#b23b33', '#2f5d8c', '#1f4f3a'];
const share = { dawn: .7, day: 1, dusk: .6, night: .3 };

/** A tree with a full crown: lumpy leaf masses round the top of the trunk, darker underneath; willows also hang strands. */
function tree(willow) {
  const p = new Parts(), { wood: trunk } = treeModels()[willow ? 2 : 1];
  const scale = willow ? [3, 7.2, 3] : [2.1, 5.6, 2.1], finish = { rough: .95 }, rand = seeded(willow ? 233 : 68);
  const month = new Date(Date.now() + 9 * 3600000).getUTCMonth() + 1;
  const season = ['#8f7f68', '#f2b7ca', '#84ac55', '#ce7745'][Math.floor(month / 3) % 4];
  p.add(bakeVerticalAO(trunk.scale(...scale)), null, '#75664f', finish);
  const crown = willow ? [3, 5.6] : [2.3, 4.4], base = new THREE.Color(willow ? '#648d42' : season);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.39996, r = i ? crown[0] * (.35 + .3 * rand()) : 0, size = crown[0] * (i ? .48 + .2 * rand() : .72);
    const blob = new THREE.IcosahedronGeometry(size, 2), at = blob.attributes.position, colors = [];
    const centre = [Math.sin(a) * r, crown[1] + (i ? (rand() - .35) * crown[0] * .7 : .2), Math.cos(a) * r];
    for (let j = 0; j < at.count; j++) {
      const v = new THREE.Vector3().fromBufferAttribute(at, j), bump = 1 + .16 * Math.sin(v.x * 3.1 + i) * Math.sin(v.y * 2.7) * Math.sin(v.z * 3.3 + i);
      v.multiplyScalar(bump);
      at.setXYZ(j, v.x + centre[0], v.y * .8 + centre[1], v.z + centre[2]);
      const shade = .62 + .38 * THREE.MathUtils.clamp((v.y / size + 1) / 2, 0, 1) + (rand() - .5) * .08;
      colors.push(base.r * shade, base.g * shade, base.b * shade);
    }
    blob.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    blob.computeVertexNormals();
    p.add(blob, null, '#ffffff', finish);
  }
  if (willow) {
    for (let i = 0; i < 104; i++) {
      const a = i * 2.39996, r = 1.2 + rand() * 1.38, h = 5.5 - r * .52 + rand(), drop = 1.5 + rand() * 1.7;
      const strand = [0, .32, .72, .96].map(t => [-1, 1].map(side => {
        const radius = r + .38 * Math.sin(t * 2), angle = a + side * .037 * (1 - t * t);
        return [Math.sin(angle) * radius, h - drop * t, Math.cos(angle) * radius];
      }));
      p.skin(strand, i % 3 ? '#648d42' : '#86a958', finish);
    }
  }
  return p.build({ compact: true });
}

function walker(look) {
  const p = new Parts();
  addPerson(p, [0, 0, 0], 0, { ...dress(look), bag: look === 2 ? wood : undefined });
  // Swing opposite arms and legs. Leave the hips, torso and shoulders still.
  const g = p.build(), at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i), y = at.getY(i);
    const arm = THREE.MathUtils.smoothstep(Math.abs(x), .18, .215);
    const stride = .3 * Math.max(0, .86 - y) - arm * .35 * Math.max(0, 1.38 - y);
    at.setZ(i, at.getZ(i) + Math.sign(x) * stride);
  }
  g.computeVertexNormals();
  return compactParts(g);
}

// Follow the exact grade at each paving vertex. Furniture stays upright.
function court(p, east) {
  // 2 × 1 flags whose joints run east-west in one 4 m block and north-south in the next.
  const along = chiseled(2, .14, 1, 68, { rough: .35 }), across = chiseled(1, .14, 2, 69, { rough: .35 });
  for (let bi = -9; bi < 9; bi += 2) for (let bj = 1; bj < 9; bj += 2) {
    const turned = (bi + bj) % 4 !== 0;
    for (let k = 0; k < 4; k++) {
      const x = 2 * bi + (turned ? .5 + k : 2), z = 2 * bj + (turned ? 2 : .5 + k);
      for (const shift of [-1, 1]) p.add(turned ? across : along, turned ? [x, .02, z + shift] : [x + shift, .02, z], granite[((bi * 7 + bj * 3 + k + (shift > 0)) % 3 + 3) % 3], stone);
    }
  }
  const band = chiseled(2, .08, .28, 7);
  for (const z of [6, 14]) for (let i = -17; i <= 17; i += 2) p.add(band, [i, .077, z], joint, stone);
  const polar = (i, r) => [Math.sin(i * Math.PI / 8) * r, .128, 10 + Math.cos(i * Math.PI / 8) * r];
  for (let i = 0; i < 16; i++) {
    p.skin([2.08, 2.2].map(r => [polar(i, r), polar(i + 1, r)]), '#b38950', iron);
    const ray = n => polar(n, n % 2 ? .6 : n % 4 ? 1.35 : 1.94);
    p.flat([...polar(0, 0), ...ray(i), ...ray(i + 1)], i % 2 ? '#725841' : '#b38950', iron);
  }
  if (!east) {
    p.add(chiseled(14, 1.8, 9, 4, { rough: .2 }), [0, .79, -4.5], pale, stone);
    for (let i = 0; i < 10; i++) {
      const h = .16 * (10 - i) + .09;
      p.add(chiseled(14, h + .1, .41, i + 1, { rough: .16 }), [0, (h - .1) / 2, i * .4 + .2], pale, stone);
    }
    for (const x of [-6.7, -2.3, 2.3, 6.7]) {
      for (const z of [0, 2, 4]) p.bar([x, 1.54 - .4 * z, z], [x, 2.69 - .4 * z, z], .047, steel, iron);
      for (const y of [2.2, 2.69]) p.bar([x, y, 0], [x, y - 1.6, 4], .045, steel, iron);
    }
  }
  for (let x = -16; x <= 16; x += 8) {
    p.add(chiseled(3.2, .6, 2.6, x + 17), [x, .38, 16], '#a9a498', stone);
    p.box([2.94, .12, 2.34], [x, .7, 16], '#658448', { soft: .1, rough: .95 });
    if (x < 16) bench(p, [x + 4, .09, 16], Math.PI, 2.4);
  }
  for (const x of [-17, 17]) {
    p.add(turnedProfile([[.21, 0], [.16, .3], [.08, .45], [.055, 3.38], [.22, 3.5]], 10), [x, .08, 12], steel, iron);
    p.bar([x, 3.58, 12], [x, 3.94, 12], .19, '#f6efd9', { end: .24, glow: 5 });
    p.add(turnedProfile([[.3, 0], [.26, .08], [.02, .14]], 10), [x, 3.94, 12], steel, iron);
    for (let z = 4; z <= 10; z += 2) {
      p.add(turnedProfile([[.13, 0], [.1, .1], [.1, .75], [.065, .8], [.01, .8]], 8), [x, .08, z], steel, iron);
      p.bar([x, .72, z], [x, .79, z], .104, '#f6efd9', iron);
    }
  }
}

/** DDP's outline as points every 2 m with their outward normals. */
function outline(ring) {
  const loop = ring.slice(0, -1), area = THREE.ShapeUtils.area(loop.map(([x, z]) => new THREE.Vector2(x, z))), out = area > 0 ? 1 : -1;
  // Points every 2 m along the outline, each with its outward normal.
  const points = [];
  for (let i = 0; i < loop.length; i++) {
    const a = loop[i], b = loop[(i + 1) % loop.length], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let t = 0; t < length; t += 2) points.push([a[0] + (b[0] - a[0]) * t / length, a[1] + (b[1] - a[1]) * t / length]);
  }
  const normals = points.map((_, i) => {
    const a = points[(i - 3 + points.length) % points.length], b = points[(i + 3) % points.length], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
    return [out * dz / l, -out * dx / l];
  });
  return { points, normals };
}

/** The ground the close grass leaves bare round DDP: the apron and the two courts, out to 19 m from the outline. */
export function ddpPaved(plans) {
  return plans.filter(plan => plan?.kind === '디디피' && plan.shells?.[0]).map(({ shells: [{ ring }] }) => {
    const { points, normals } = outline(ring);
    const edge = points.map(([x, z], i) => [x + normals[i][0] * 19, z + normals[i][1] * 19]);
    return { ring: [...edge, edge[0]], holes: [] };
  });
}

/** The paved ground round DDP (D01·D02): a granite apron 12 m wide hugging the whole outline, laid in 2 m × 6 m flags of three tones. */
function apron({ shells: [{ ring }] }, ground, put) {
  const { points, normals } = outline(ring);
  // Placed at the outline's middle so the distance range counts from DDP, not from the tile's origin.
  const middle = points.reduce(([sx, sz], [x, z]) => [sx + x / points.length, sz + z / points.length], [0, 0]);
  put(() => {
    const p = new Parts(), lift = .07, rows = [-.8, 3, 6, 9, 12];
    const at = (i, d) => { const [x, z] = points[i % points.length], [nx, nz] = normals[i % normals.length]; return [x + nx * d, ground(x + nx * d, z + nz * d) + lift, z + nz * d]; };
    for (let i = 0; i < points.length; i++) for (let r = 1; r < rows.length; r++) {
      let grid = [[at(i, rows[r - 1]), at(i + 1, rows[r - 1])], [at(i, rows[r]), at(i + 1, rows[r])]];
      const [[a, b], [, c]] = grid, up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
      if (up < 0) grid = grid.map(row => row.reverse());
      p.skin(grid, granite[(i * 5 + r) % 3], { rough: .86 });
    }
    return p.build({ compact: true });
  }, [new THREE.Matrix4().makeTranslation(middle[0], 0, middle[1])], middle);
}

// Intersect the same lifted soffit centreline as ddp.js with the OSM ring.
function plazas({ point: [ox, oz], shells: [{ ring }] }, ground, put, people) {
  const gap = ([x, z]) => z - oz - 27 + .22 * (x - ox);
  const trees = [], rand = seeded(10647068);
  for (let i = 1; i < ring.length; i++) {
    const a = ring[i - 1], b = ring[i], t = gap(a) / (gap(a) - gap(b));
    if (!(t >= 0 && t < 1)) continue;
    const x = THREE.MathUtils.lerp(a[0], b[0], t), z = THREE.MathUtils.lerp(a[1], b[1], t);
    const east = x > ox, turn = Math.atan2(b[1] - a[1], a[0] - b[0]);
    const frame = new THREE.Matrix4().makeRotationY(turn).setPosition(x, 0, z);
    const world = (u, v) => new THREE.Vector3(u, 0, v).applyMatrix4(frame);
    put(() => {
      const p = new Parts();
      court(p, east);
      const g = p.build(), at = g.attributes.position;
      for (let j = 0; j < at.count; j++) {
        const w = world(at.getX(j), at.getZ(j));
        at.setY(j, at.getY(j) + ground(w.x, w.z));
      }
      g.computeVertexNormals();
      return compactParts(g);
    }, [frame]);
    for (let u = -16; u <= 16; u += 8) {
      const w = world(u, 16);
      trees.push(new THREE.Matrix4().makeRotationY(rand() * 6).setPosition(w.x, ground(w.x, w.z) + .76, w.z));
    }
    for (let j = 0; j < 25; j++) {
      const pack = Math.floor(j / 3), u = (pack * 11 % 29) - 14 + j % 3 * .85;
      const w = world(u, 5 + pack % 3 * 3.5 + rand() * 1.4);
      people.push([w.x, w.z, turn + (pack % 2 ? 1.45 : -1.65) + rand() * .35, .115]);
    }
  }
  put(() => tree(false), trees);
}

function stall(tint, south) {
  const p = new Parts();
  for (const x of [-1.5, 1.5]) for (const z of [-.63, .63]) p.bar([x, 0, z], [x, 2.24, z], .036, steel, iron);
  for (let i = 0; i < 9; i++) {
    const stripe = i % 3 === 1 ? cream : tint;
    const xs = [i, i + .5, i + 1].map(n => (n - 4.5) * 3.3 / 9);
    p.skin([[-.75, 2.15], [-.4, 2.39], [0, 2.75], [.4, 2.39], [.75, 2.15], [.76, 1.97]]
      .map(([z, y], row) => xs.map((x, j) => [x, y - (row === 5 && j === 1 ? .08 : 0), z])), stripe, cloth);
  }
  p.box([2.96, .8, .95], [0, .4, 0], wood, { soft: .08, rough: .65 });
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * .46;
    for (let j = 0; j <= i % 3; j++) p.box([.45, .125, .84], [x, .86 + .12 * j, 0], j % 2 ? cream : canvas[i % 3], { soft: .06, ...cloth });
  }
  const g = p.build({ compact: true });
  return south ? g.scale(1, 1, .84 / 1.5) : g;
}

function cart() {
  const p = new Parts();
  p.box([1.4, .12, .8], [0, .48, 0], wood, { soft: .05, rough: .65 });
  for (const side of [-1, 1]) {
    const z = side * .43;
    p.add(new THREE.TorusGeometry(.21, .03, 6, 16), [0, .24, z], steel, iron);
    for (let i = 0; i < 3; i++) {
      const x = .21 * Math.cos(i * Math.PI / 3), y = .21 * Math.sin(i * Math.PI / 3);
      p.bar([-x, .24 - y, z], [x, .24 + y, z], .016, steel, iron);
    }
    p.bar([-.62, .45, z], [-1.1, 1, z], .033, steel, iron);
    p.box([.62, .53, .69], [side * .326, .8, 0], '#c29766', { soft: .06, ...cloth });
    p.box([.08, .54, .7], [side * .326, .8, 0], cream, { soft: .025, ...cloth });
  }
  p.bar([-1.1, 1, -.43], [-1.1, 1, .43], .038, steel, iron);
  return p.build({ compact: true });
}

function market({ ring }, south, ground, put, people) {
  // Longest river-facing edge. Keep the stop at x=-410 and the narrow east end clear.
  const edges = ring.slice(1).map(([x, z], i) => [ring[i], x - ring[i][0], z - ring[i][1]]);
  const [[x, z], dx, dz] = edges.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
  const direction = south ? -1 : 1, slope = dz / dx, toRoad = [-direction * slope, direction].map(v => v / Math.hypot(1, slope));
  const line = (u, out) => [u, z + slope * (u - x) + direction * out];
  const stalls = canvas.map(() => []), carts = [], rand = seeded(south ? 139290 : 90280);
  for (const start of south ? [-475, -455, -435, -415] : [-472, -446, -394, -373]) {
    for (let i = 0; i < (south ? 3 : 5); i++) {
      const u = start + 3.6 * i;
      const matrix = seat({ point: line(u, south ? .65 : 1.05), toRoad }, ground, { lift: .06, across: .7 });
      if (i === (south ? 2 : 4)) carts.push(matrix);
      else stalls[(i + Math.abs(start)) % 3].push(matrix);
    }
    for (let j = 0; j < 5; j++) {
      const u = start + (south ? 9.6 + j * 1.7 : j * 3.6) + rand() * .45;
      people.push([...line(u, (south ? .62 : 2.22) + rand() * .2), j % 3 ? 1.6 : -1.45, .06]);
    }
  }
  stalls.forEach((list, i) => put(() => stall(canvas[i], south), list));
  put(cart, carts);
}

function bank(west, ground, put) {
  // Two clipped stretches of OSM way 1455526427, one in each 960 m tile.
  const [start, end, slope] = west ? [440, 480, (252.56 - 255.54) / (480 - 426.38)] : [-480, -297, (242.18 - 252.56) / (480 - 293.56)];
  const edge = x => 252.56 + (x - (west ? 480 : -480)) * slope - .45;
  const count = Math.round((end - start) / 2.5);
  put(() => {
    const p = new Parts();
    const span = (end - start) / count;
    const block = chiseled(span + .04, 3.2, 1.7, 233, { rough: .25 });
    let last;
    for (let i = 0; i <= count; i++) {
      const x = start + (end - start) * i / count, z = edge(x), y = ground(x, z) + .08;
      if (i < count) {
        const mid = x + span / 2, bankZ = edge(mid) - .44;
        const matrix = seat({ point: [mid, bankZ], toRoad: [-slope, 1].map(v => v / Math.hypot(1, slope)) }, ground, { lift: -1.53 });
        p.add(block, matrix, '#a9a498', stone);
      }
      p.bar([x, y - .1, z], [x, y + 1.1, z], .055, steel, iron);
      p.bar([x, y - .08, z], [x, y + .14, z], .096, steel, iron);
      const rails = [.36, .72, 1.1].map(h => [x, y + h, z]);
      if (last) rails.forEach((point, j) => p.bar(last[j], point, j === 2 ? .055 : .03, steel, iron));
      last = rails;
    }
    return p.build({ compact: true });
  }, [new THREE.Matrix4().makeTranslation(start, 0, edge(start))], [start, edge(start)]);
  const trees = [], seats = [];
  for (let x = start + 8; x < end - 4; x += 16) {
    const z = edge(x) -.65;
    trees.push(new THREE.Matrix4().makeRotationY(x).setPosition(x, ground(x, z), z));
  }
  // Lower walk, way 156922849, beside the south shore of relation 10718843.
  if (!west) for (let x = -470; x < -301; x += 22) {
    const z = 246.78 + (x + 480) * (236.13 - 246.78) / 178.75;
    seats.push(seat({ point: [x, z], toRoad: [-.0595, -.99823] }, ground, { lift: .09 }));
  }
  put(() => tree(true), trees);
  put(() => {
    const p = new Parts();
    p.add(chiseled(2.2, .32, .8, 22), [0, -.16, 0], '#a9a498', stone);
    bench(p, [0, 0, 0], 0);
    return p.build({ compact: true });
  }, seats);
}

export function assembleDongdaemunPlaza(group, plans, ground, solid) {
  const people = [], seen = new Set();
  const put = (make, matrices, origin) => crowd(group, origin ? () => make().translate(-origin[0], 0, -origin[1]) : make, solid, matrices, { range: [0, drawRules().landmark.plain.wide] });
  for (const plan of plans) {
    if (plan.kind === '디디피') {
      apron(plan, ground, put);
      plazas(plan, ground, put, people);
    }
    if (plan.name !== '평화시장' && plan.name !== '동대문종합시장') continue;
    for (const item of plan.shells ?? []) {
      if (seen.has(item.sourceId)) continue;
      seen.add(item.sourceId);
      const west = item.sourceId === 'gis_buildings/11140000061990', south = item.sourceId === 'gis_buildings/11140000139290';
      if (west || south) bank(west, ground, put);
      if (south || item.sourceId === 'gis_buildings/11110000090280') market(item, south, ground, put, people);
    }
  }
  if (!people.length) return;
  const { clock, named } = openingLight(new URLSearchParams(globalThis.location?.search));
  const time = named ?? dayTimeOf(clock);
  const looks = Array.from({ length: 5 }, () => []);
  // Interleave both sides so even the night view includes both crowds.
  const size = Math.ceil(people.length / 2);
  for (let i = 0; i < Math.round(people.length * share[time]); i++) {
    const [x, z, turn, lift] = people[Math.floor(i / 2) + i % 2 * size];
    looks[i % 5].push(new THREE.Matrix4().makeRotationY(turn).setPosition(x, ground(x, z) + lift, z));
  }
  looks.forEach((list, i) => put(() => walker(i), list));
}

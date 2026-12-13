import * as THREE from 'three';
import { shotsIn } from '../mapped/shots.js';
import { within } from '../mapped/stop-sites.js';
import { frameOf } from '../mapped/frame.js';
import { scenePoint } from '../mapped/live-places.js';
import { assembleOldTown as drawOldTown } from './old-town.js';
import { bongeunsaKind, bongeunsaPlan, bongeunsaShells } from './bongeunsa.js';
import { Parts } from './parts.js';
import { addPerson } from './people.js';
import { write } from './print-sheet.js';
import { crowd, dress, seat } from './scenery.js';

// Openings of the four gates as the city publishes them, in metres: width and height. https://www.gjcity.go.kr/tour/contents.do?mId=0101010100
// The boards repeat what stands on the gates themselves. The north gate carries none on its outer side.
const known = {
  '지화문': { arch: [3.35, 4.75], board: '門和至' }, '좌익문': { arch: [3.1, 4], board: '門翼左' }, '우익문': { arch: [1.46, 2.1], board: '門翼右' }, '전승문': { arch: [3.25, 3.65] },
  '한남루': { board: '樓南漢' },
  // Seoul's gates. Openings and boards from the Cultural Heritage Administration's records and photographs; 광화문 has three arches,
  // the middle one higher. Display values where the records give no size (TERRAIN-DATA-CANON 자료값과 표현값).
  '숭례문': { arch: [4.6, 6.4], board: '門禮崇', storeys: 2, south: true },
  '광화문': { arch: [4.4, 6.2], board: '門化光', storeys: 2, arches: 3, south: true, setback: 2.4, lift: 1.8, posts: [2.6, 3.8], brackets: true },
  // 흥인지문's base runs on into the city wall as two stepped-down wings (DONGDAEMUN-CANON H01): [length, height at the end, depth].
  '흥인지문': { arch: [4.2, 4.8], board: '興仁之門', squareBoard: true, storeys: 2, bays: [5, 2], wings: [9, 2.2, 4.2], baseTop: 7.4, posts: [3.6, 2.7], eaves: [1.6, 1.1], brackets: true },
  // 보신각 stands in a recorded square with no tiled-roof outline of its own: its size is the pavilion's, five bays by four.
  '보신각': { free: [7.8, 6.2], south: true },
};
const heunginjimunId = 'osm/way/320783808', heunginjimunName = '흥인지문';
// The two faces of the gate's stone base on w320783808, between the side wings and beside the courtyard.
const heunginjimunFoot = [
  [127.0096372, 37.5712814], [127.0096933, 37.5710291], [127.00952763, 37.57100576],
  [127.00947497, 37.57125855], [127.0096372, 37.5712814],
];
// w765957003 in the Seoul 2026-12-11 extract. The two runs keep the courtyard and the north entrance open.
const ongseongOuter = [
  [127.0097821, 37.5713605], [127.0098294, 37.5713490], [127.0098625, 37.5713383],
  [127.0098974, 37.5713183], [127.0099254, 37.5712941], [127.0099576, 37.5712599],
  [127.0099748, 37.5712288], [127.0099866, 37.5712008], [127.0099903, 37.5711749],
  [127.0099912, 37.5711421], [127.0099893, 37.5711131], [127.0099876, 37.5711046],
  [127.0099833, 37.5710896], [127.0099750, 37.5710741], [127.0099731, 37.5710718],
  [127.0099614, 37.5710549], [127.0099424, 37.5710348], [127.0099019, 37.5710038],
  [127.0098489, 37.5709755], [127.0097784, 37.5709563], [127.0097348, 37.5709552],
  [127.0096852, 37.5709532],
];
const ongseongInner = [
  [127.0097826, 37.5713015], [127.0098363, 37.5712846], [127.0098630, 37.5712686],
  [127.0098832, 37.5712507], [127.0099054, 37.5712167], [127.0099187, 37.5711846],
  [127.0099233, 37.5711620], [127.0099222, 37.5711416], [127.0099129, 37.5711114],
  [127.0099018, 37.5710905], [127.0098806, 37.5710604], [127.0098613, 37.5710457],
  [127.0098365, 37.5710318], [127.0098099, 37.5710219], [127.0097747, 37.5710157],
  [127.0096972, 37.5710127], [127.0096933, 37.5710291],
];
const red = '#7b2f22', green = '#2c6a58', tile = '#3d4144', lime = '#aca89b', timber = '#5d2a1e', rock = ['#8d877c', '#9a9488', '#7f796f', '#a39c8e', '#87796a', '#928b7c', '#75706a'];
const dull = { rough: .92 };

const inside = (ring, x, z) => { let hit = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, zi] = ring[i], [xj, zj] = ring[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) hit = !hit; } return hit; };

function heunginjimunPlan(manifest, ground, id, name) {
  const project = ([lon, lat]) => scenePoint(manifest, lon, lat);
  const { x, z, u, long, wide } = frameOf(heunginjimunFoot.map(project));
  const floor = ground(x, z), out = [-u[1], u[0]], toRoad = out[0] > 0 ? out : out.map(value => -value);
  const plan = { kind: '성문', name, id, point: [x, z], toRoad, floor, long: long - 1.3, wide: wide - 1.2, ...known[heunginjimunName] };
  plan.ongseong = [ongseongOuter, ongseongInner].map(run => run.map(location => {
    const point = project(location);
    return [...within(plan, point), Math.min(-.6, ground(...point) - floor - .35)];
  }));
  return plan;
}

/** Every photographed gate, gate house and shrine of the fortress. z points out of its front. */
export function hanokPlans(data, ground) {
  const { buildings } = data.structures, [west, north, east, south] = data.manifest.focus ?? data.manifest.bounds, middle = [(west + east) / 2, (north + south) / 2];
  const shots = shotsIn(data.manifest);
  const heunginjimun = buildings.find(item => item.sourceId === heunginjimunId && item.roof === 'hanok');
  // Older landmark lists lack the shot, but the structures layer already holds the gate.
  if (heunginjimun && !shots.some(shot => shot.kind === '성문' && shot.name.match(/([가-힣]+)\)?$/)?.[1] === heunginjimunName)) {
    const [x, z] = scenePoint(data.manifest, 127.009584, 37.571143);
    if (x > west && x < east && z > north && z < south) shots.push({ kind: '성문', name: heunginjimunName, point: [x, z] });
  }
  // A place list may name a gate with its other name in brackets (숭례문(남대문)): the recorded name comes first.
  const seen = new Set();
  return shots.filter(({ kind }) => ['성문', '누문', '사당', '누각'].includes(kind)).flatMap(({ kind, name, point: [x, z] }) => {
    const key = Object.keys(known).find(one => name.startsWith(one)) ?? name.match(/([가-힣]+)\)?$/)?.[1], own = known[key];
    // A gate is drawn from its recorded opening; one listed twice (a landmark and a place) is drawn once.
    if (kind === '성문' && !own?.arch && key !== heunginjimunName || seen.has(key)) return [];
    seen.add(key);
    if (kind === '성문' && key === heunginjimunName) return heunginjimun ? [heunginjimunPlan(data.manifest, ground, heunginjimun.id, name)] : [];
    const item = buildings.filter(({ roof }) => roof === 'hanok').map(one => [Math.hypot(one.point[0] - x, one.point[1] - z), one]).sort((a, b) => a[0] - b[0])[0];
    const free = own?.free;
    if (free && (!item || item[0] > 12)) {
      // The building recorded on its spot, if any, gives way to the model.
      const under = buildings.find(one => one.ring && inside(one.ring, x, z));
      return [{ kind, name, id: under?.id, long: free[0], wide: free[1], point: [x, z], toRoad: [0, 1], floor: ground(x, z) }];
    }
    if (!item || item[0] > 12) return [];
    const frame = frameOf(item[1].ring), out = [-frame.u[1], frame.u[0]], away = (frame.x - middle[0]) * out[0] + (frame.z - middle[1]) * out[1];
    // Gates look away from the fortress, the palace gate down its slope.
    const down = ground(frame.x - out[0] * 12, frame.z - out[1] * 12) - ground(frame.x + out[0] * 12, frame.z + out[1] * 12);
    // Seoul's gates face south, as the palace and the city wall were laid out.
    const turn = own?.south ? (out[1] < 0 ? -1 : 1) : (kind === '성문' ? away : down) < 0 ? -1 : 1;
    return [{ kind, name, id: item[1].id, long: frame.long, wide: frame.wide, point: [frame.x, frame.z], toRoad: out.map(value => value * turn), floor: ground(frame.x, frame.z), ...own }];
  });
}

export function hanokPrints(sheet, plans) {
  return plans.map(({ name, board, squareBoard }) => ({
    board: board && sheet.add(squareBoard ? 160 : 300, squareBoard ? 160 : 112, (ctx, width, height) => {
      ctx.fillStyle = '#e7dfc9';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#15130f';
      ctx.fillRect(9, 9, width - 18, height - 18);
      if (squareBoard) {
        for (const [index, letter] of [...board].entries()) {
          write(ctx, letter, [index < 2 ? 80 : 20, index % 2 ? 80 : 20, 60, 60], '#f3eedf', 700);
        }
      } else write(ctx, board.split('').join(' '), [20, 12, width - 40, height - 24], '#f3eedf', 700);
    }),
    // The stone panel beside the path names the place. Its small print is not legible.
    panel: sheet.add(260, 340, (ctx, width, height) => {
      ctx.fillStyle = '#24272a';
      ctx.fillRect(0, 0, width, height);
      write(ctx, name.replace('(', '·('), [16, 16, width - 32, 84], '#f2efe4');
      ctx.fillStyle = '#9a9c98';
      for (let line = 0; line < 13; line++) ctx.fillRect(20, 122 + line * 15, width - 40 - (line % 5 === 4 ? 90 : line * 7 % 13), 4);
    }),
  }));
}

/** A tiled roof with hips: rolls of tiles, pale ridges, small figures on the corners and rafters below. A `plain` one is seen from far away. */
function roof(parts, long, wide, y, plain, { rise = wide * .74, gable = false } = {}) {
  const ridge = Math.max(long * .30, long - wide * .80), steps = 6;
  const hipEnd = gable ? .5 : 1, ridgeColor = gable ? '#626465' : lime;
  const reachAt = t => long + (ridge - long) * Math.min(1, t / hipEnd), level = (s, t) => y + rise * (.60 * t + .40 * t * t) + .62 * Math.abs(s) ** 3 * (1 - t) ** 2;
  const front = (x, t, lift = 0) => [x, level(x / reachAt(t), t) + lift, wide * (1 - t)], side = (z, t, lift = 0) => [reachAt(t), level(z / Math.max(.01, wide * (1 - t)), t) + lift, z];
  const grid = Array.from({ length: steps + 1 }, (_, row) => row / steps), across = Array.from({ length: 13 }, (_, at) => at / 6 - 1);
  for (const turn of [1, -1]) {
    const flip = ([x, h, z]) => [x * turn, h, z * turn];
    for (const [lift, hex] of [[0, tile], [-.17, '#4d2a20']]) {
      parts.skin(grid.map(t => across.map(s => flip(front(s * reachAt(t), t, lift)))), hex, dull);
      parts.skin(grid.filter(t => t <= hipEnd).map(t => across.map(s => flip(side(-s * wide * (1 - t), t, lift)))), hex, dull);
    }
    // The upper end of a hip-and-gable roof is a vertical panel above the lower hip.
    if (gable) parts.skin(grid.filter(t => t >= hipEnd).map(t => across.map(s => flip([ridge - .04, level(t === hipEnd ? s : 1, t) - .12, -s * wide * (1 - t)]))), '#4f3b30', dull);
    if (!plain) {
      // Rolls of round tiles run from the ridge to the eaves and end in pale discs.
      const roll = (spot, last) => {
        const points = Array.from({ length: 5 }, (_, at) => at / 4 * last);
        parts.skin([-.085, 0, .085].map(half => points.map(t => flip(spot(half, t, half ? 0 : .085)))), '#4c5154', dull);
        parts.box([.13, .12, .13], flip(spot(0, 0, .03)), '#8f9290', { soft: .03, rough: .9 });
      };
      for (let x = -long + .2; x < long; x += .34) roll((half, t, lift) => front(x + half, t, lift + .01), (Math.abs(x) <= ridge ? 1 : hipEnd * (long - Math.abs(x)) / (long - ridge)) * .985);
      for (let z = -wide + .2; z < wide; z += .34) roll((half, t, lift) => side(z + half, t, lift + .01), Math.min(hipEnd, 1 - Math.abs(z) / wide) * .985);
      // Rafters: round, green, with a pale ring at the end. They follow the underside of the roof.
      const inner = Math.min(.6, hipEnd, 1.5 / wide), rafter = (from, to) => {
        const [a, b] = [flip(from), flip(to)], end = [0, 1, 2].map(axis => b[axis] + (b[axis] - a[axis]) * .012);
        parts.bar([a[0], a[1] - .26, a[2]], [b[0], b[1] - .24, b[2]], .055, green, { sides: 6, rough: .7 });
        parts.bar([b[0], b[1] - .24, b[2]], [end[0], end[1] - .24, end[2]], .058, '#d9cfa8', { sides: 6, rough: .7 });
      };
      for (let x = -long + .3; x < long; x += .36) { const held = Math.max(-1, Math.min(1, x / reachAt(inner))) * reachAt(inner); rafter(front(held, inner), front(x, .02)); }
      for (let z = -wide + .3; z < wide; z += .36) { const own = wide * (1 - inner), held = Math.max(-own, Math.min(own, z)); rafter(side(held, inner), side(z, .02)); }
    }
    // Hip ridges, plastered white, climb to the main ridge.
    for (const way of [1, -1]) {
      const hip = t => flip([way * reachAt(t), level(1, t), wide * (1 - t)]);
      const segments = gable ? 8 : 7;
      for (let part = 0; part < segments; part++) {
        const a = hip(part / segments), b = hip((part + 1) / segments);
        parts.bar([a[0], a[1] + .16, a[2]], [b[0], b[1] + .16, b[2]], .19, ridgeColor, { sides: 6, rough: .9 });
        parts.bar([a[0], a[1] + .36, a[2]], [b[0], b[1] + .36, b[2]], .08, tile, { sides: 6, ...dull });
      }
      for (let figure = 1; figure < 5 && !plain; figure++) { const [x, h, z] = hip(figure * .075); parts.box([.10, .26, .10], [x, h + .52, z], '#2b2d2e', { soft: .03 }).ball([.13, .13, .13], [x, h + .70, z], '#2b2d2e'); }
    }
  }
  const top = y + rise;
  for (let part = -6; part < 6; part++) {
    const [a, b] = [part, part + 1].map(at => [at / 6 * ridge, top + .30 + .30 * Math.abs(at / 6) ** 2.6]);
    parts.box([b[0] - a[0] + .03, .62, .34], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0], ridgeColor, { turn: [0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])], soft: .03, rough: .9 });
    parts.box([b[0] - a[0] + .03, .10, .46], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + .36, 0], tile, { turn: [0, 0, Math.atan2(b[1] - a[1], b[0] - a[0])], soft: .04, rough: .9 });
  }
  for (const end of [-1, 1]) for (const [dx, dy, size] of [[0, .78, .46], [-.14, 1.08, .34], [.10, 1.28, .22]]) parts.box([size, size, .26], [end * (ridge - .1 + dx), top + dy, 0], '#2e3132', { turn: [0, 0, end * dx * 3], soft: .07 });
}

/** Red posts under painted beams and brackets. `bays` counts them along the front and the side. */
function frame(parts, long, wide, y, tall, [front, side]) {
  const post = (x, z) => {
    parts.bar([x, y, z], [x, y + .16, z], .30, '#b0aa9c', { sides: 10, end: .25, ...dull });
    parts.bar([x, y + .14, z], [x, y + tall, z], .185, red, { sides: 12, end: .165, rough: .6 });
    for (const [lift, size, hex] of [[-.52, .40, green], [-.30, .56, '#a8402c'], [-.10, .74, green]]) parts.box([x * x > z * z * 4 ? size * .5 : .22, .16, size], [x, y + tall + lift, z], hex, { soft: .03, rough: .7 });
  };
  for (let at = 0; at <= front; at++) for (const z of [-wide, wide]) post(-long + at * 2 * long / front, z);
  for (let at = 1; at < side; at++) for (const x of [-long, long]) post(x, -wide + at * 2 * wide / side);
  const beam = (a, b) => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]), turn = [0, -Math.atan2(b[1] - a[1], b[0] - a[0]), 0], at = part => [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
    const put = (part, lift, size, hex) => { const [x, z] = at(part); parts.box(size, [x, y + tall + lift, z], hex, { turn, soft: .015, rough: .7 }); };
    put(.5, -.30, [length, .32, .17], green);
    put(.5, .02, [length, .20, .30], '#36705e');
    put(.5, .20, [length, .14, .20], '#8a3a2a');
    // Bands of colour near the posts and a carved piece in the middle.
    for (const part of [.13, .87]) for (const [shift, hex] of [[-.10, '#e3d9b8'], [-.04, '#a8402c'], [.02, '#d3a13c'], [.08, '#e3d9b8']]) put(part + shift / length * 1.4, -.30, [.055, .325, .176], hex);
    put(.5, -.04, [.34, .22, .24], '#a8402c');
    put(.5, -.04, [.18, .16, .26], '#d3a13c');
  };
  for (let at = 0; at < front; at++) for (const z of [-wide, wide]) beam([-long + at * 2 * long / front, z], [-long + (at + 1) * 2 * long / front, z]);
  for (let at = 0; at < side; at++) for (const x of [-long, long]) beam([x, -wide + at * 2 * wide / side], [x, -wide + (at + 1) * 2 * wide / side]);
}

const noise = (a, b) => { const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return value - Math.floor(value); };

/** Fitted stones over an upright face. `at` turns [along, height, out] into a place, `skip` leaves an opening free. */
function stones(parts, at, [from, to], [low, high], { tall = .36, long = .62, colors = rock, skip = () => false, seed = 0, out = .06 } = {}) {
  const positions = [], tints = [];
  for (let y = low, row = 0; y < high - .06; row++) {
    const next = Math.min(high, y + tall * (.72 + .56 * noise(row, seed)));
    for (let x = from, step = 0; x < to - .05; step++) {
      const end = Math.min(to, x + long * (.55 + .9 * noise(step + row * 31, seed + 1))), key = step + row * 57 + seed * 13, middle = (x + end) / 2;
      if (!skip(middle, (y + next) / 2)) {
        const wobble = index => (noise(key, index) - .5) * tall * .22, depth = out * (.45 + .75 * noise(key, 9)), cut = Math.min(.05, tall * .16);
        const outer = [[x, y], [end, y], [end, next], [x, next]].map(([px, py], index) => [px + (index % 3 ? -.006 : .006) + wobble(index) * .5, py + (index > 1 ? -.006 : .006) + wobble(index + 4) * .5]);
        const face = outer.map(([px, py], index) => [px + (index % 3 ? -cut : cut), py + (index > 1 ? -cut : cut)]), tone = colors[Math.floor(noise(key, 5) * colors.length)];
        const quad = (a, b, c, d) => { for (const spot of [a, b, c, a, c, d]) positions.push(...at(...spot)); tints.push([positions.length / 3 - 6, tone]); };
        quad(...face.map(([px, py]) => [px, py, depth]));
        for (let edge = 0; edge < 4; edge++) { const other = (edge + 1) % 4; quad([...outer[edge], 0], [...outer[other], 0], [...face[other], depth], [...face[edge], depth]); }
      }
      x = end;
    }
    y = next;
  }
  for (const tone of colors) {
    const own = tints.filter(([, hex]) => hex === tone).flatMap(([start]) => positions.slice(start * 3, start * 3 + 18));
    if (own.length) parts.flat(own, tone, dull);
  }
}

/** The curved stone wall and its crenellated outer parapet. */
function buildOngseong(parts, [outer, inner], plain) {
  const top = 4.2, parapetWidth = .65, parapetBase = .4, parapetTop = 1.05;
  const ring = [...outer, ...inner.toReversed()];
  const contour = ring.map(([x, z]) => new THREE.Vector2(x, z));
  const deck = THREE.ShapeUtils.triangulateShape(contour, []).flatMap(face =>
    face.toReversed().flatMap(index => [ring[index][0], top, ring[index][1]]));
  parts.flat(deck, '#9a9282', dull);
  for (const [index, [x, z, low]] of ring.entries()) {
    const [endX, endZ, endLow] = ring[(index + 1) % ring.length];
    const length = Math.hypot(endX - x, endZ - z);
    const dx = (endX - x) / length, dz = (endZ - z) / length;
    const at = (s, y, out = 0) => [x + s * dx + out * dz, y, z + s * dz - out * dx];
    parts.skin([[at(0, top), at(length, top)], [at(0, low), at(length, endLow)]], '#817a6e', dull);
    if (!plain) stones(parts, at, [0, length], [Math.min(low, endLow), top], { tall: .45, long: .9, seed: index });
  }

  // Offset the parapet inwards along the mapped edge, keeping its width through corners.
  const normals = outer.slice(1).map(([x, z], index) => {
    const [ax, az] = outer[index];
    return new THREE.Vector2(az - z, x - ax).normalize();
  });
  const inset = outer.map(([x, z], index) => {
    const before = normals[Math.max(0, index - 1)], after = normals[Math.min(index, normals.length - 1)];
    const offset = before.clone().add(after).normalize();
    return offset.multiplyScalar(parapetWidth / offset.dot(after)).add(new THREE.Vector2(x, z));
  });
  for (let index = 1, run = 0; index < outer.length; index++) {
    const [x, z] = outer[index - 1], [endX, endZ] = outer[index], length = Math.hypot(endX - x, endZ - z);
    const edge = t => [x + (endX - x) * t, z + (endZ - z) * t];
    const back = t => inset[index - 1].clone().lerp(inset[index], t).toArray();
    const strip = (start, end, low, high, color) => {
      const corners = [edge(start), edge(end), back(end), back(start)];
      const at = y => corners.map(([px, pz]) => [px, y, pz]);
      const [bottom, crest] = [at(top + low), at(top + high)];
      const close = row => [...row, row[0]];
      parts.skin([close(bottom), close(crest)], color, dull);
      parts.skin([[crest[0], crest[1]], [crest[3], crest[2]]], color, dull);
    };
    strip(0, 1, -.02, parapetBase, '#625e55');
    const pitch = 2.15, merlon = 1.42;
    for (let start = Math.floor(run / pitch) * pitch; start < run + length; start += pitch) {
      const from = Math.max(0, start - run), to = Math.min(length, start + merlon - run);
      if (to > from) strip(from / length, to / length, parapetBase, parapetTop, '#706a5f');
    }
    run += length;
  }
}

/** The stone body with its arched passage, the brick parapet and the doors. */
function gateBody(parts, { long, wide, arch: [open, tallest], arches = 1, wings, baseTop }, plain = false) {
  const half = open / 2, spring = tallest - half, top = baseTop ?? Math.max(5.2, tallest + 1.5), l = long + 1.3, w = wide + 1.2, ring = half + .62;
  // Side arches (광화문's) are four fifths of the middle one and stand a pier's width from it.
  const openings = arches === 3 ? [[0, 1], [-(open + 3.2), .8], [open + 3.2, .8]] : [[0, 1]];
  const inArch = (x, y, reach) => openings.some(([cx, size]) => Math.abs(x - cx) < reach * size && (y < spring * size || Math.hypot(x - cx, y - spring * size) < reach * size));
  for (const turn of [1, -1]) {
    const at = (x, y, out) => [x * turn, y, (w + out) * turn];
    // The dark bed behind the stones, with the opening left free.
    const steps = 14, curve = Array.from({ length: steps + 1 }, (_, step) => { const angle = Math.PI * step / steps; return [Math.cos(angle) * half, spring + Math.sin(angle) * half]; });
    parts.skin([[[l, -2.5], ...curve.map(([x]) => [x * l / half, top]), [-l, -2.5]], [[half, -2.5], ...curve, [-half, -2.5]]].map(line => line.map(([x, y]) => at(x, y, 0))), '#6a6358', dull);
    parts.skin([-2.5, top].map(y => [-w, w].map(z => [l * turn, y, z])), '#6a6358', dull);
    if (plain) continue;
    stones(parts, at, [-l, l], [-1.2, top], { skip: (x, y) => inArch(x, y, ring + .1), seed: turn + 2 });
    // Wedge stones of each arch and the tall blocks it stands on.
    for (const [cx, size] of openings) for (let wedge = 0; wedge < 13; wedge++) {
      const [a, b] = [wedge + .03, wedge + .97].map(step => Math.PI * step / 13), spot = (angle, reach, out) => at(cx + Math.cos(angle) * reach * size, spring * size + Math.sin(angle) * reach * size, out), tone = ['#c9c0ad', '#beb4a0', '#d1c9b8'][wedge * 5 % 3];
      const face = [spot(a, half, .16), spot(a, ring, .13), spot(b, ring, .13), spot(b, half, .16)], inner = [spot(a, half, -.5), spot(b, half, -.5)], outer = [spot(a, ring, 0), spot(b, ring, 0)];
      parts.flat([0, 1, 2, 0, 2, 3].flatMap(index => face[index]), tone, dull);
      for (const quad of [[face[0], face[3], inner[1], inner[0]], [face[1], outer[0], outer[1], face[2]]]) parts.flat([0, 1, 2, 0, 2, 3].flatMap(index => quad[index]), tone, dull);
    }
    for (const [cx, size] of openings) for (const side of [1, -1]) for (let block = 0, y = -1.2; y < spring * size; block++) {
      const next = Math.min(spring * size, y + [.85, .7, .95][block % 3]);
      parts.box([.64, next - y - .025, .34], at(cx + side * (half * size + .31), (y + next) / 2, 0), ['#c9c0ad', '#b7ad99', '#cfc7b5'][(block + (side > 0 ? 1 : 0)) % 3], { soft: .03, rough: .92 });
      y = next;
    }
    // Planks with iron plates, folded back into the passage.
    for (const [cx, size] of openings) for (const side of half > 1 ? [1, -1] : []) {
      parts.box([.12, tallest * .86 * size, half * 1.9 * size], at(cx + side * (half * size - .10), tallest * .42 * size, -half * size - .8), '#5a3324', { soft: .02, rough: .8 });
      for (let row = 0; row < 7; row++) parts.box([.135, .05, half * 1.86 * size], at(cx + side * (half * size - .10), .35 + row * tallest * .12 * size, -half * size - .8), '#33302c', { rough: .5, metal: .5 });
    }
    // Brick parapet with loopholes under a tiled coping.
    const edge = (x, y, out) => [x * turn, y, (w - .15 + out) * turn];
    parts.box([l * 2, 1.15, .42], edge(0, top + .57, -.2), '#c9c3b5', { soft: .02, rough: .95 });
    stones(parts, edge, [-l, l], [top + .05, top + 1.1], { tall: .115, long: .42, colors: ['#6c6a66', '#787672', '#605e5b', '#84817b'], out: .025, seed: 7 + turn, skip: (x, y) => Math.abs(y - top - .5) < .2 && Math.abs(Math.abs(x) % 2.2 - 1.1) < .18 });
    for (let x = 1.1; x < l; x += 2.2) for (const side of [1, -1]) parts.box([.30, .30, .03], edge(side * x, top + .5, .02), '#17150f');
    parts.box([l * 2 + .1, .09, .86], edge(0, top + 1.2, -.2), '#55585a', { soft: .03, rough: .9 }).box([l * 2, .10, .34], edge(0, top + 1.29, -.2), '#4a4d4f', { soft: .04, rough: .9 });
    // The two short sides.
    const flank = (x, y, out) => [(l + out) * turn, y, -x * turn];
    stones(parts, flank, [-w, w], [-1.2, top], { seed: 20 + turn });
  }
  // Wings that fall from the top of the base to the city wall on either side, faced with the same coursed stone.
  if (wings && !plain) {
    const [run, low, deep] = wings, height = x => top - (top - low) * (x - l) / run;
    for (const turn of [1, -1]) {
      const along = x => x * turn;
      for (const face of [1, -1]) {
        const at = (x, y, out) => [along(x), y, (deep + out) * face];
        parts.skin([[at(l, -1.2, 0), at(l + run, -1.2, 0)], [at(l, top, 0), at(l + run, low, 0)]], '#6a6358', dull);
        stones(parts, at, [l, l + run], [-1.2, top], { skip: (x, y) => y > height(x) - .15, seed: 40 + turn * 3 + face });
      }
      // The coping follows the slope; the end meets the wall.
      parts.skin([[[l, top, -deep], [l + run, low, -deep]], [[l, top, deep], [l + run, low, deep]]].map(line => line.map(([x, y, z]) => [along(x), y + .05, z])), '#b1a998', dull);
      parts.skin([[[l + run, -1.2, -deep], [l + run, -1.2, deep]], [[l + run, low, -deep], [l + run, low, deep]]].map(line => line.map(([x, y, z]) => [along(x), y, z])), '#6a6358', dull);
      stones(parts, (x, y, out) => [along(l + run + out), y, -x * turn], [-deep, deep], [-1.2, low], { seed: 50 + turn });
    }
  }
  // The vault, its floor and the terrace the pavilion stands on.
  for (const [cx, size] of openings) {
    const vault = Array.from({ length: 13 }, (_, step) => { const angle = Math.PI * step / 12; return [cx + Math.cos(angle) * half * size, (spring + Math.sin(angle) * half) * size]; });
    parts.skin([w, w / 2, 0, -w / 2, -w].map(z => [[cx + half * size, -2.5], ...vault, [cx - half * size, -2.5]].map(([x, y]) => [x, y, z])), '#8d8271', dull);
  }
  parts.box([l * 2 - .3, .12, w * 2 - .3], [0, top - .02, 0], '#a09a8d', { rough: .95 });
  return top;
}

function stairs(parts, from, width, rise) {
  for (let step = 0; step < Math.ceil(rise / .16); step++) parts.box([width + step * .06, .18, .40], [0, -.05 - step * .16, from + step * .36], ['#a59f92', '#b1ab9e', '#98917f'][step % 3], { soft: .03, rough: .92 });
}

/** Banners on the wall. */
function banner(parts, x, y, z, way, hex, seed) {
  parts.bar([x, y, z], [x, y + 3.6, z], .035, '#4a3426', { sides: 6, rough: .7 });
  parts.skin([0, .35, .7].map(down => Array.from({ length: 7 }, (_, at) => [x + way * at * .2, y + 3.5 - down * (1 - at * .03) - at * at * .006, z + Math.sin(at * 1.1 + seed) * .03 * at])), hex, { rough: .9 });
  parts.skin([.02, .12].map(down => Array.from({ length: 7 }, (_, at) => [x + way * at * .2, y + 3.52 - down - at * at * .006, z + .012 + Math.sin(at * 1.1 + seed) * .03 * at])), '#a3321f', { rough: .9 });
}

/** Dense bracket sets (공포) in 단청 colours between the posts under an eave: [along x, along z] half spans at height y. */
function brackets(parts, long, wide, y) {
  const set = (x, z, alongX) => {
    for (const [lift, size, hex] of [[0, .34, green], [.2, .5, '#a8402c'], [.38, .66, green], [.54, .82, '#2f7a66']]) {
      parts.box(alongX ? [size * .6, .17, size] : [size, .17, size * .6], [x, y + lift, z], hex, { soft: .03, rough: .7 });
    }
  };
  for (let x = -long; x <= long + .01; x += .9) for (const z of [-wide, wide]) set(x, z, true);
  for (let z = -wide + .9; z < wide - .45; z += .9) for (const x of [-long, long]) set(x, z, false);
}

function gatePavilion(parts, { long, wide, storeys, bays, squareBoard, posts: [lower, upper] = [2.5, 2.4], eaves: [eaveLow, eaveHigh] = [0, 0], brackets: dense, setback = 0, lift = 0 }, top, plain = false) {
  if (plain) parts.box([2 * (long - .9), lower, 2 * (wide - .7)], [0, top + lower / 2, 0], red, dull);
  else frame(parts, long - .9, wide - .7, top, lower, bays ?? [3, wide > 5 ? 3 : 2]);
  if (dense && !plain) brackets(parts, long - .9, wide - .7, top + lower + .05);
  const lowerEave = top + lower + (dense ? .25 : .25);
  roof(parts, long + .7 + eaveLow, wide + .8 + eaveLow, lowerEave, plain || storeys === 2);
  if (storeys !== 2) return [top + lower - .32, wide - .5];

  // The upper storey stands back from the lower one; its floor is hidden by the lower roof.
  const floor = top + lower + .8 + lift;
  if (squareBoard) {
    // The outer plaque hangs under the lower eaves; the upper storey has wooden shutters.
    parts.box([1.2, 1.2, .13], [0, top + lower - .4, wide - .55], timber);
    parts.box([(long - 2.02) * 2, upper, (wide - 1.82) * 2], [0, floor + upper / 2 - .2, 0], '#683127', dull);
  }
  // `setback` narrows the upper storey and its roof (광화문's upper roof is clearly narrower and higher than the lower one).
  const ul = long - setback, uw = wide - setback * .55;
  if (!plain) frame(parts, ul - 1.8, uw - 1.6, floor, upper, bays ?? [3, 2]);
  if (dense && !plain) brackets(parts, ul - 1.8, uw - 1.6, floor + upper + .05);
  parts.box([(ul - 1.6) * 2, 1.1, (uw - 1.4) * 2], [0, floor - .2, 0], red, { soft: .02, rough: .7 });
  // A lifted upper storey stands on a red-walled base that shows between the two roofs, with a painted band at its top.
  if (lift) parts.box([(ul - 1.9) * 2, lift + .9, (uw - 1.7) * 2], [0, floor - lift / 2 - .3, 0], '#8a3527', { soft: .02, rough: .75 }).box([(ul - 1.85) * 2, .22, (uw - 1.65) * 2], [0, floor - .35, 0], green, { soft: .01, rough: .7 });
  roof(parts, ul + .2 + eaveHigh, uw + .3 + eaveHigh, floor + upper + (dense ? .85 : .1), plain);
  return squareBoard ? [top + lower - .4, wide - .48] : [floor + upper - .5, wide - 1.4];
}

function building(plan, slopes) {
  const [slope] = slopes, parts = new Parts(), { kind, long, wide } = plan;
  let boardAt;
  if (kind === '성문') {
    const top = gateBody(parts, plan);
    boardAt = gatePavilion(parts, plan, top);
    if (plan.ongseong) buildOngseong(parts, plan.ongseong, false);
    else for (const [index, [x, z]] of [[-1, 1], [1, 1], [-1, -1], [1, -1]].entries()) banner(parts, x * (long + 1.2), top + .2, z * (wide + 1.0), x, ['#d8a52c', '#2d5f94', '#8d2f27', '#d8a52c'][index], index);
  } else if (kind === '누문') {
    // Stone posts and red doors below, an open floor with a railing above.
    const l = long - 1.1, w = wide - 1.1, deck = 3.5;
    parts.box([long * 2 + 1.4, .9, wide * 2 + 1.4], [0, -.1, 0], '#a9a395', { soft: .03, rough: .92 });
    stairs(parts, wide + .9, long * 2, Math.max(.4, slope * 1.2 + .5));
    for (let at = 0; at < 4; at++) for (const z of [-w, w]) {
      const x = -l + at * l * 2 / 3;
      parts.bar([x, .35, z], [x, 2.1, z], .36, '#b6b0a2', { sides: 8, end: .27, ...dull }).bar([x, 2.1, z], [x, deck, z], .19, red, { sides: 12 });
      if (z > 0) parts.box([.34, 1.7, .03], [x, 2.55, z + .30], '#f0ede2', { soft: .01, rough: .8 });
    }
    for (let bay = 0; bay < 3; bay++) {
      const x = -l + (bay + .5) * l * 2 / 3, size = l * 2 / 3;
      for (const side of [-1, 1]) parts.box([size / 2 - .02, 2.9, .10], [x + side * size / 4, 1.75, -.2], '#7c2419', { soft: .015, rough: .6 });
      for (let row = 0; row < 5; row++) parts.box([size, .05, .13], [x, .75 + row * .5, -.2], '#5d1a13');
      parts.box([size + .5, .30, .16], [x, 3.2, -.2], timber);
    }
    parts.box([l * 2 + 1.0, .26, w * 2 + 1.0], [0, deck + .05, 0], '#7b2f22', { soft: .02, rough: .7 });
    for (const [sx, sz, rx, rz] of [[0, w + .42, l + .42, 0], [0, -w - .42, l + .42, 0], [l + .42, 0, 0, w + .42], [-l - .42, 0, 0, w + .42]]) {
      for (const y of [.34, .62, .98]) parts.box([rx * 2 + .08, .07, rz * 2 + .08], [sx, deck + y, sz], y > .9 ? '#8d3525' : red, { soft: .015 });
      for (let at = -1; at <= 1.001; at += .125) parts.box([.08, .86, .08], [sx + rx * at, deck + .55, sz + rz * at], red, { soft: .01 });
      parts.box([rx * 2 + .02, .24, rz * 2 + .02], [sx, deck + .47, sz], green, { soft: .01 });
    }
    frame(parts, l, w, deck + .1, 2.7, [3, 2]);
    roof(parts, long + .9, wide + .9, deck + 3.0);
    boardAt = [deck + 2.5, w + .3];
  } else if (kind === '누각') {
    // A raised floor behind a row of posts, with blue-green doors between red frames. https://www.heritage.go.kr/heri/cul/culSelectDetail.do?VdkVgwKey=21,00050000,31
    const l = long - .9, w = wide - .9, bays = Math.max(3, Math.round(l / 1.25)), deep = Math.max(2, Math.round(w / 1.25)), deck = 1.12, [il, iw] = [l - 1.35, w - 1.35], teal = '#2f7d74';
    parts.box([long * 2 + 1.2, 1.5, wide * 2 + 1.2], [0, -.35, 0], '#aaa495', { soft: .03, rough: .92 }).box([long * 2 + 1.35, .16, wide * 2 + 1.35], [0, .36, 0], '#b7b1a2', { soft: .03, rough: .92 });
    for (let at = 0; at <= bays; at++) for (const z of [-w, w]) parts.add(new THREE.DodecahedronGeometry(.36, 1), [-l + at * l * 2 / bays, .66, z], '#8f8778', dull);
    parts.box([l * 2 + .3, .16, w * 2 + .3], [0, deck - .08, 0], red, { soft: .02, rough: .7 }).box([l * 2 - .1, .05, w * 2 - .1], [0, deck + .02, 0], '#9a6a44', { soft: .01, rough: .7 });
    for (const z of [-w, w]) parts.box([l * 2, .22, .12], [0, deck - .06, z], red, { soft: .015, rough: .7 });
    for (const x of [-l, l]) parts.box([.12, .22, w * 2], [x, deck - .06, 0], red, { soft: .015, rough: .7 });
    const run = (count, place, size, turn) => {
      for (let bay = 0; bay < count; bay++) for (const half of [-1, 1]) {
        const own = size / count / 2 - .12, [x, z] = place((bay + .5) / count * 2 - 1 + half * (own / 2 + .02) / (size / 2)), at = (u, y, off) => [x + (turn ? off : u), y, z + (turn ? u : off)], shape = (a, y, b) => turn ? [b, y, a] : [a, y, b];
        parts.box(shape(own, 2.05, .06), at(0, deck + 1.10, 0), teal, { soft: .01, rough: .75 });
        for (const u of [-.32, -.11, .11, .32]) parts.box(shape(.03, 1.25, .10), at(u * own, deck + 1.42, 0), '#256860', { soft: .004, rough: .8 });
        for (let row = 0; row < 6; row++) parts.box(shape(own, .025, .095), at(0, deck + .86 + row * .22, 0), '#256860', { soft: .004, rough: .8 });
      }
      for (let post = 0; post <= count; post++) { const [x, z] = place(post / count * 2 - 1); parts.box([.17, 2.5, .17], [x, deck + 1.25, z], red, { soft: .015, rough: .65 }); }
    };
    for (const side of [1, -1]) {
      run(bays - 1, part => [part * il, side * iw], il * 2, false);
      run(Math.max(1, deep - 1), part => [side * il, part * iw], iw * 2, true);
      parts.box([il * 2, .34, .14], [0, deck + 2.32, side * iw], '#e4dcc7', dull).box([.14, .34, iw * 2], [side * il, deck + 2.32, 0], '#e4dcc7', dull);
    }
    stairs(parts, wide + .7, 2.4, .5);
    frame(parts, l, w, deck - .2, 2.75, [bays, deep]);
    roof(parts, long + .7, wide + .8, deck + 2.75);
  } else {
    parts.box([long * 2 + 1, 1.0, wide * 2 + 1], [0, -.1, 0], '#a9a395', { soft: .03, rough: .92 });
    stairs(parts, wide + .7, 3.4, .9);
    const l = long - .9, w = wide - .9;
    for (const [x, z, sx, sz] of [[0, -w, l, 0], [-l, 0, 0, w], [l, 0, 0, w]]) parts.box([sx * 2 + .14, 2.6, sz * 2 + .14], [x, 1.7, z], '#e4dcc7', { rough: .9 });
    for (let bay = 0; bay < 3; bay++) for (const side of [-1, 1]) {
      // Lattice doors.
      const size = l * 2 / 3 / 2 - .16, x = -l + (bay + .5) * l * 2 / 3 + side * (size / 2 + .02);
      parts.box([size, 2.2, .05], [x, 1.55, w - .06], '#b9ad90', { rough: .95 });
      for (const px of [-.5, -.3, -.1, .1, .3, .5]) parts.box([.045, 2.2, .09], [x + px * size, 1.55, w - .05], '#3f6b57', { soft: .006 });
      for (let row = 0; row < 8; row++) parts.box([size, .035, .085], [x, .62 + row * .28, w - .05], '#3f6b57', { soft: .006 });
    }
    frame(parts, l, w, .4, 2.6, [3, 2]);
    roof(parts, long + .6, wide + .7, 3.2);
  }
  // Visitors, and the stone panel beside the path. A gate has them on both sides.
  const z = wide + ({ 성문: 3.4, 누문: 4.2 }[kind] ?? 2);
  const panels = (kind === '성문' ? [1, -1] : [1]).map(side => {
    const drop = slopes[side > 0 ? 0 : 1] * .4, put = (x, y, out) => [x * side, y - drop, out * side], turn = side > 0 ? 0 : Math.PI, x = kind === '성문' ? plan.arch[0] / 2 + 1.9 : kind === '누문' ? 4.4 : long - 1.6;
    parts.box([1.12, .7, .5], put(x, .02, z - .4), '#8d8779', { soft: .05, rough: .95 }).box([.98, 1.34, .10], put(x, 1.02, z - .4), '#1d2022', { soft: .02, rough: .3 });
    for (const [index, [px, out, angle]] of [[-2.4, 1.2, 2.6], [-4.2, .3, 1.2], [1.0, 3.4, 2.9]].entries()) addPerson(parts, put(px, 0, z + out), angle + turn, { ...dress(index * 3 + Math.round(long)), bag: ['#4a6b52', '#8a4a34', '#3b4f6e'][index], pose: index === 2 ? 'phone' : 'stand' });
    return { at: put(x, 1.02, z - .344), run: [side, 0], size: [.92, 1.2] };
  });
  return { parts, panels, boardAt };
}

/** The same building from far away. */
function farBuilding(plan) {
  const { kind, long, wide, arch, ongseong } = plan;
  const parts = new Parts(), gate = kind === '성문', top = gate ? Math.max(5.2, arch[1] + 1.5) : kind === '누문' ? 3.5 : .4;
  if (ongseong) {
    gatePavilion(parts, plan, gateBody(parts, plan, true), true);
    buildOngseong(parts, ongseong, true);
    return parts.build();
  }
  if (gate) parts.box([long * 2 + 2.6, top + 2.5, wide * 2 + 2.4], [0, top / 2 - 1.25, 0], rock[0], dull).box([long * 2 + 2.6, 1.2, wide * 2 + 2.1], [0, top + .6, 0], '#8b8780', dull).box([arch[0], arch[1], wide * 2 + 2.6], [0, arch[1] / 2, 0], '#3a342c', dull);
  else parts.box([long * 2, top + 1, wide * 2], [0, top / 2 - .5, 0], kind === '누문' ? red : '#a9a395', dull);
  parts.box([long * 2 - 2, 2.6, wide * 2 - 2], [0, top + 1.3, 0], kind === '사당' ? '#c7bda2' : '#5a2c20', dull);
  roof(parts, long + .7, wide + .8, top + 2.8, true);
  return parts.build();
}

export function assembleHanok(group, plans, ground, { sheet, prints, solid, boards }) {
  plans.forEach((plan, index) => {
    const matrix = [seat(plan, () => plan.floor, { lift: 0 })], [x, z] = plan.point, [dx, dz] = plan.toRoad;
    const slopes = [1, -1].map(side => plan.floor - ground(x + dx * (plan.wide + 5) * side, z + dz * (plan.wide + 5) * side));
    let built;
    const own = () => built ??= building(plan, slopes), { board, panel } = boards[index], range = [0, 170];
    crowd(group, () => own().parts.build(), solid, matrix, { range });
    crowd(group, () => farBuilding(plan), solid, matrix, { range: [170, 3000] });
    crowd(group, () => sheet.quads([...own().panels.map(item => ({ ...item, box: panel })), ...(board ? [{ at: [0, ...own().boardAt], run: [1, 0], size: plan.squareBoard ? [1.2, 1.2] : [1.9, .71], box: board }] : [])]), prints, matrix, { range, cast: false });
  });
}

/** The city wall ends where a gate stands in it. */
export const inGate = plans => (x, z) => plans.some(plan => {
  const [along, out] = within(plan, [x, z]);
  return plan.kind === '성문' && Math.abs(along) < plan.long + 1.2 && Math.abs(out) < plan.wide + 4;
});

export const hanokSubjects = plans => plans.flatMap(({ name, kind, point, toRoad, long }) => [1, ...(kind === '성문' ? [-1] : [])].map(turn => ({
  name, point, toRoad: toRoad.map(value => value * turn), reach: 25, better: turn > 0 ? 2.4 : 0, sun: 30, ideal: 24, wide: 52, target: [0, 1.5, { 사당: 3, 누각: 2.6 }[kind] ?? 5.4], shown: [[0, 7, 6], [0, 2.5, 8], [-long, 5, 6], [long, 5, 6]],
  away: [0, 3, 8].map(more => long + more + ({ 사당: 9, 누문: 9, 누각: 8 }[kind] ?? 16 + (long > 6 ? 2 : 0))), up: [1.8, 3, 5], narrow: 1.3,
  // Leave both eaves and the steps of the bell pavilion in the cropped still.
  ...(kind === '누문' && { kind, ideal: 6, wide: 22, away: [25, 28, 31] }),
})));

export function assembleOldTown(group, data, ground, mats, own, inGate) {
  const project = (lon, lat) => scenePoint(data.manifest, lon, lat);
  const buildings = data.structures.buildings.filter(({ roof }) => roof === 'hanok');
  for (const shot of shotsIn(data.manifest).filter(({ kind }) => kind === bongeunsaKind)) {
    const plan = bongeunsaPlan(shot, project, ground);
    if (plan) for (const { id } of bongeunsaShells(plan, buildings)) own.add(id);
  }
  drawOldTown(group, data, ground, mats, own, inGate);
}

export { roof as hanokRoof, frame as hanokFrame };

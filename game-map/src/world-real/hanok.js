import { villageSteps } from './namsangol.js';
export { villagePlan } from './namsangol.js';
import * as THREE from 'three';
import { drawRules } from '../shared/draw-rules.js';
import { shotsIn } from '../mapped/shots.js';
import { within } from '../mapped/stop-sites.js';
import { frameOf } from '../mapped/frame.js';
import { scenePoint } from '../mapped/live-places.js';
import { drain } from './steps.js';
import { inGate, oldTownSteps as drawOldTown, townSteps as drawTown } from './old-town.js';
import { bongeunsaKind, bongeunsaPlan, bongeunsaShells } from './bongeunsa.js';
import { Parts } from './parts.js';
import { addPerson } from './people.js';
import { write } from './print-sheet.js';
import { coursed, green, lime, noise, red, rock, roofShape, stoneCorners, tile } from './gate-shapes.js';
import { gateRuin } from './gate-ruin.js';
import { CoarseParts } from './hanok-coarse.js';
import { crowd, dress, seat } from './scenery.js';
import { staged } from './stage-paint.js';
import { farColour } from './wall-far.js';

export { inGate };
/** 한옥의 나무 벽. 게임은 materials.js 의 `hallTimber` 하나를 함께 쓰고, 그것을 주지 않은 곳만 여기서 만든다. */
export const timberMaterial = () => staged(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88, side: THREE.DoubleSide }), 'wall', farColour());
const withTimber = mats => mats.hallTimber ? mats : { ...mats, hallTimber: timberMaterial() };
export const townSteps = (group, data, ground, mats, town) => drawTown(group, data, ground, withTimber(mats), town);

// Openings of the four gates as the city publishes them, in metres: width and height. https://www.gjcity.go.kr/tour/contents.do?mId=0101010100
// The boards repeat what stands on the gates themselves. The north gate carries none on its outer side.
const known = {
  '지화문': { arch: [3.35, 4.75], board: '門和至' }, '좌익문': { arch: [3.1, 4], board: '門翼左' }, '우익문': { arch: [1.46, 2.1], board: '門翼右' }, '전승문': { arch: [3.25, 3.65] },
  '한남루': { board: '樓南漢' },
  // Seoul's gates. Openings and boards from the Cultural Heritage Administration's records and photographs; 광화문 has three arches,
  // the middle one higher. Display values where the records give no size (TERRAIN-DATA-CANON 자료값과 표현값).
  '숭례문': { arch: [4.6, 6.4], board: '門禮崇', storeys: 2, south: true, ruin: true },
  // 광화문 (JONGNO-LANDMARKS-CANON 광화문 부위표): the stone body 31.0 m by 13.9 m (the gate's middle part of OSM w170199440; the
  // stepped ends are the palace wall's), arches 18 and 14.5 척 wide (E0002439, 1척 = 0.309 m), heights and roofs measured on the
  // photograph from 세종대로 at the body's 31.0 m. Heights are above the gate's floor.
  '광화문': {
    arch: [5.56, 6.4], arches: 3, piers: 9.4, sides: [.806, .94], baseTop: 8.6, long: 14.2, wide: 5.75, board: '門化光', boardSize: [4.3, 1.15],
    south: true, banners: false, parapet: 'panels', junctions: [[4.4, -5.25, 1.8, 8.8], [4.95, -5.35, -1.2, 8.4]],
    stone: { face: ['#c7c2b6', '#bdb7ab', '#d2cdc1', '#b5b0a7', '#c2bdb1'], bed: '#968f82', blocks: ['#d9d4c7', '#d4cfc2', '#dedacf'], vault: '#aaa393', deck: '#b8b2a5', cut: { tall: .62, long: 1.35, out: .065 } },
    pavilion: {
      posts: [11.9, 3.09], lowerPost: 2.16, lowerEave: 12.2, upperFloor: 15.3, upperPost: 2.2, upperEave: 18.4, board: [16.85, 3.42],
      lowerRoof: { long: 18.4, wide: 9.2, rise: 6.2, ridge: 10, curl: 1.5, sweep: 2.8, tiles: '#2c2f32', rolls: '#383c3f', under: '#231a16', rafters: ['#1d3a32', '#7d7868'] },
      upperRoof: { long: 17.5, wide: 8.4, rise: 4.4, ridge: 9.25, curl: 1.6, sweep: 2.8, tiles: '#2c2f32', rolls: '#383c3f', under: '#231a16', rafters: ['#1d3a32', '#7d7868'] },
    },
  },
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
const timber = '#5d2a1e';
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

/** 서까래 하나를 둘째 단계에서 그리는 판 둘. 아래를 보는 띠와 끝의 옅은 네모다. 폭과 색은 둥근 서까래와 같다.
 *  임포스터는 서까래 셋을 세 배 넓은 띠 하나로 놓아 처마 밑의 색과 아래 지붕에 드리우는 그늘을 남긴다. */
function flatRafter(parts, a, b, [color, tip], half = .055) {
  const dx = b[0] - a[0], dz = b[2] - a[2], long = Math.hypot(dx, dz) || 1, x = -dz / long * half, z = dx / long * half, low = .3;
  parts.flat([[a, 1], [a, -1], [b, -1], [a, 1], [b, -1], [b, 1]].flatMap(([p, side]) => [p[0] + x * side, p[1] - low, p[2] + z * side]), color, { rough: .7 });
  parts.flat([[-1, -low], [1, -low], [1, -low + .11], [-1, -low], [1, -low + .11], [-1, -low + .11]].flatMap(([side, y]) => [b[0] - x * side, b[1] + y, b[2] - z * side]), tip, { rough: .7 });
}

/** A tiled roof with hips: rolls of tiles, pale ridges, small figures on the corners and rafters below. A `plain` one is seen from far away. */
function roof(parts, long, wide, y, plain, { rise = wide * .74, figures = !plain, gable = false, ridge: ridgeHalf, curl = .62, sweep = 3, tiles = tile, rolls = '#4c5154', under = '#4d2a20', rafters = [green, '#d9cfa8'] } = {}) {
  // `ridge` sets the half length of the main ridge, `curl` how far the corners of the eaves rise and `sweep` how early along the eave the rise begins;
  // `tiles`, `rolls`, `under` and `rafters` are the colours of the tile bed, the round tiles, the boarding under the eaves and the rafters with their ends.
  // 임포스터의 지붕은 기왓골과 처마 끝의 흰 회를 놓지 않는다.
  const steps = parts.far ? 4 : 6, ridgeColor = gable ? '#626465' : lime, bare = plain || parts.far;
  const { ridge, hipEnd, reachAt, level, front, side } = roofShape(long, wide, y, { rise, gable, ridge: ridgeHalf, curl, sweep });
  const grid = Array.from({ length: steps + 1 }, (_, row) => row / steps), across = Array.from({ length: parts.far ? 9 : 13 }, (_, at, wide = parts.far ? 4 : 6) => at / wide - 1);
  for (const turn of [1, -1]) {
    const flip = ([x, h, z]) => [x * turn, h, z * turn];
    for (const [lift, hex] of [[0, tiles], [-.17, under]]) {
      parts.skin(grid.map(t => across.map(s => flip(front(s * reachAt(t), t, lift)))), hex, dull);
      parts.skin(grid.filter(t => t <= hipEnd).map(t => across.map(s => flip(side(-s * wide * (1 - t), t, lift)))), hex, dull);
    }
    // The upper end of a hip-and-gable roof is a vertical panel above the lower hip.
    if (gable) parts.skin(grid.filter(t => t >= hipEnd).map(t => across.map(s => flip([ridge - .04, level(t === hipEnd ? s : 1, t) - .12, -s * wide * (1 - t)]))), '#4f3b30', dull);
    if (!bare) {
      // Rolls of round tiles run from the ridge to the eaves and end in pale discs.
      const roll = (spot, last) => {
        const points = Array.from({ length: 5 }, (_, at) => at / 4 * last);
        parts.skin([-.085, 0, .085].map(half => points.map(t => flip(spot(half, t, half ? 0 : .085)))), rolls, dull);
        parts.box(parts.coarse ? [.115, .11, .115] : [.13, .12, .13], flip(spot(0, 0, .03)), '#8f9290', { soft: .03, rough: .9, row: true });
      };
      for (let x = -long + .2; x < long; x += .34) roll((half, t, lift) => front(x + half, t, lift + .01), (Math.abs(x) <= ridge ? 1 : hipEnd * (long - Math.abs(x)) / (long - ridge)) * .985);
      for (let z = -wide + .2; z < wide; z += .34) roll((half, t, lift) => side(z + half, t, lift + .01), Math.min(hipEnd, 1 - Math.abs(z) / wide) * .985);
    }
    if (!plain) {
      // Rafters: round, green, with a pale ring at the end. They follow the underside of the roof.
      const inner = Math.min(.6, hipEnd, 1.5 / wide), rafter = (from, to) => {
        const [a, b] = [flip(from), flip(to)], end = [0, 1, 2].map(axis => b[axis] + (b[axis] - a[axis]) * .012);
        if (parts.coarse) { flatRafter(parts, a, b, rafters, parts.far ? .165 : .055); return; }
        parts.bar([a[0], a[1] - .26, a[2]], [b[0], b[1] - .24, b[2]], .055, rafters[0], { sides: 6, rough: .7 });
        parts.bar([b[0], b[1] - .24, b[2]], [end[0], end[1] - .24, end[2]], .058, rafters[1], { sides: 6, rough: .7 });
      };
      const apart = parts.far ? 1.08 : .36;
      for (let x = -long + .3; x < long; x += apart) { const held = Math.max(-1, Math.min(1, x / reachAt(inner))) * reachAt(inner); rafter(front(held, inner), front(x, .02)); }
      for (let z = -wide + .3; z < wide; z += apart) { const own = wide * (1 - inner), held = Math.max(-own, Math.min(own, z)); rafter(side(held, inner), side(z, .02)); }
    }
    // Hip ridges, plastered white, climb to the main ridge.
    for (const way of [1, -1]) {
      const hip = t => flip([way * reachAt(t), level(1, t), wide * (1 - t)]);
      const segments = parts.far ? 4 : gable ? 8 : 7;
      for (let part = 0; part < segments; part++) {
        const a = hip(part / segments), b = hip((part + 1) / segments);
        parts.bar([a[0], a[1] + .16, a[2]], [b[0], b[1] + .16, b[2]], .19, ridgeColor, { sides: 6, rough: .9 });
        parts.bar([a[0], a[1] + .36, a[2]], [b[0], b[1] + .36, b[2]], .08, tile, { sides: 6, ...dull });
      }
      for (let figure = 1; figure < 5 && figures; figure++) { const [x, h, z] = hip(figure * .075); if (parts.coarse) parts.box([.12, .44, .12], [x, h + .59, z], '#2b2d2e', { row: true }); else parts.box([.10, .26, .10], [x, h + .52, z], '#2b2d2e', { soft: .03 }).ball([.13, .13, .13], [x, h + .70, z], '#2b2d2e'); }
    }
  }
  const top = y + rise;
  const pieces = parts.far ? 3 : 6;
  for (let part = -pieces; part < pieces; part++) {
    const [a, b] = [part, part + 1].map(at => [at / pieces * ridge, top + .30 + .30 * Math.abs(at / pieces) ** 2.6]);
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
    const put = (part, lift, size, hex, row = false) => { const [x, z] = at(part); parts.box(size, [x, y + tall + lift, z], hex, { turn, soft: .015, rough: .7, row }); };
    put(.5, -.30, [length, .32, .17], green);
    put(.5, .02, [length, .20, .30], '#36705e');
    put(.5, .20, [length, .14, .20], '#8a3a2a');
    // Bands of colour near the posts and a carved piece in the middle.
    if (parts.coarse) for (const part of [.13, .87]) { put(part - .014 / length, -.30, [.235, .325, .176], '#e3d9b8'); put(part - .014 / length, -.30, [.11, .34, .21], '#be7134', !parts.far); }
    else for (const part of [.13, .87]) for (const [shift, hex] of [[-.10, '#e3d9b8'], [-.04, '#a8402c'], [.02, '#d3a13c'], [.08, '#e3d9b8']]) put(part + shift / length * 1.4, -.30, [.055, .325, .176], hex);
    put(.5, -.04, [.34, .22, .24], '#a8402c');
    put(.5, -.04, [.18, .16, .26], '#d3a13c');
  };
  for (let at = 0; at < front; at++) for (const z of [-wide, wide]) beam([-long + at * 2 * long / front, z], [-long + (at + 1) * 2 * long / front, z]);
  for (let at = 0; at < side; at++) for (const x of [-long, long]) beam([x, -wide + at * 2 * wide / side], [x, -wide + (at + 1) * 2 * wide / side]);
}

/** 임포스터가 놓는 돌의 색. 가장 밝은 것과 가장 어두운 것이다. 나머지 돌은 같은 밝기의 뒤판(`bedOf`)이 대신한다. */
const farTones = colors => { const light = hex => new THREE.Color(hex).g, order = [...colors].sort((a, b) => light(a) - light(b)); return [order[0], order.at(-1)]; };
const meanOf = colors => { const mix = new THREE.Color(0, 0, 0); for (const hex of colors) mix.add(new THREE.Color(hex)); return `#${mix.multiplyScalar(1 / colors.length).getHexString()}`; };
/** 돌 뒤판의 색. 임포스터에서는 뒤판이 놓지 않은 돌과 줄눈을 함께 나타내므로 둘을 넓이만큼 섞은 색이다. 켜 사이의 줄눈은 따로 놓는다. */
function bedOf(parts, colors, bed) {
  if (!parts.far) return bed;
  const own = farTones(colors);
  return `#${new THREE.Color(meanOf(colors.filter(hex => !own.includes(hex)))).lerp(new THREE.Color(bed), .08).getHexString()}`;
}

/** Fitted stones over an upright face. `at` turns [along, height, out] into a place, `skip` leaves an opening free. */
function stones(parts, at, along, [low, high], { tall = .36, long = .62, colors = rock, skip, seed = 0, out = .06, joint = '#5d574c' } = {}) {
  const positions = [], tints = [], laid = parts.far ? farTones(colors) : colors, runs = [];
  coursed(along, [low, high], { tall, long, skip, seed }, (x, end, y, next, key) => {
    if (parts.coarse) { const last = runs.at(-1); if (last?.y === y && last.end === x) last.end = end; else runs.push({ x, end, y, next }); }
    if (!laid.includes(colors[Math.floor(noise(key, 5) * colors.length)])) return;
    const depth = out * (.45 + .75 * noise(key, 9)), cut = Math.min(.05, tall * .16);
    const outer = stoneCorners(x, end, y, next, key, tall);
    // 둘째 단계는 돌마다 모를 세우지 않는다. 아래 모와 옆의 이음은 뒤판이 드러나고, 햇빛을 받는 윗모는 켜마다 띠 하나로 놓는다.
    const side = parts.coarse ? cut * .25 : cut, face = outer.map(([px, py], index) => [px + (index % 3 ? -side : side), py + (index > 1 ? -cut : cut)]), tone = colors[Math.floor(noise(key, 5) * colors.length)];
    const quad = (a, b, c, d) => { for (const spot of [a, b, c, a, c, d]) positions.push(...at(...spot)); tints.push([positions.length / 3 - 6, tone]); };
    quad(...face.map(([px, py]) => [px, py, depth]));
    if (!parts.coarse) for (let edge = 0; edge < 4; edge++) { const other = (edge + 1) % 4; quad([...outer[edge], 0], [...outer[other], 0], [...face[other], depth], [...face[edge], depth]); }
  });
  const cut = Math.min(.05, tall * .16), strip = (low, high) => runs.flatMap(run => { const [a, b, c, d] = [[run.x, ...low(run)], [run.end, ...low(run)], [run.end, ...high(run)], [run.x, ...high(run)]]; return [a, b, c, a, c, d].flatMap(spot => at(...spot)); });
  // 둘째 단계의 윗모와 임포스터의 줄눈은 켜마다 이어진 가는 띠 하나다.
  if (parts.far) parts.flat(strip(({ y }) => [y, .03], ({ y }) => [y + .06, .03]), joint, dull);
  else if (parts.coarse) parts.flat(strip(({ next }) => [next - cut - .005, out * .85], ({ next }) => [next, 0]), meanOf(colors), dull);
  for (const tone of colors) {
    const own = tints.filter(([, hex]) => hex === tone).flatMap(([start]) => positions.slice(start * 3, start * 3 + 18));
    if (own.length) parts.flat(own, tone, dull);
  }
}

/** The curved stone wall and its crenellated outer parapet. */
function buildOngseong(parts, [outer, inner]) {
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
    parts.skin([[at(0, top), at(length, top)], [at(0, low), at(length, endLow)]], bedOf(parts, rock, '#817a6e'), dull);
    stones(parts, at, [0, length], [Math.min(low, endLow), top], { tall: .45, long: .9, seed: index });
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

/** The stone body with its arched passage, the brick parapet and the doors. A gate with `piers` and `sides` sets where its side arches
 *  stand and their [width, height] against the middle one; `stone` gives the face's colours and its bed, `parapet: 'panels'` the
 *  plastered parapet of white squares and grey brick panels (광화문). */
function gateBody(parts, { long, wide, arch: [open, tallest], arches = 1, wings, baseTop, piers, sides = [.8, .8], stone, parapet }) {
  const half = open / 2, spring = tallest - half, top = baseTop ?? Math.max(5.2, tallest + 1.5), l = long + 1.3, w = wide + 1.2, ring = half + .62;
  const faceColors = stone?.face ?? rock, joint = stone?.bed ?? (parts.coarse ? '#5d574c' : '#6a6358'), bed = bedOf(parts, faceColors, joint), blockColors = stone?.blocks ?? ['#c9c0ad', '#b7ad99', '#cfc7b5'];
  // Side arches (광화문's) are four fifths of the middle one and stand a pier's width from it, unless the gate gives its own.
  const opening = (cx, [sw, sh]) => ({ cx, half: half * sw, spring: tallest * sh - half * sw, tall: tallest * sh });
  const reach = piers ?? open + 3.2;
  const openings = arches === 3 ? [opening(0, [1, 1]), opening(-reach, sides), opening(reach, sides)] : [opening(0, [1, 1])];
  const inArch = (x, y, more) => openings.some(({ cx, half: own, spring: rise }) => Math.abs(x - cx) < own + more && (y < rise || Math.hypot(x - cx, y - rise) < own + more));
  const curveOf = ({ cx, half: own, spring: rise }, steps) => Array.from({ length: steps + 1 }, (_, step) => { const angle = Math.PI * step / steps; return [cx + Math.cos(angle) * own, rise + Math.sin(angle) * own]; });
  for (const turn of [1, -1]) {
    const at = (x, y, out) => [x * turn, y, (w + out) * turn];
    // The bed behind the stones, with every opening left free.
    const outline = new THREE.Shape([[-l, -2.5], [l, -2.5], [l, top], [-l, top]].map(([x, y]) => new THREE.Vector2(x, y)));
    outline.holes = openings.map(one => new THREE.Path([[one.cx + one.half, -2.4], ...curveOf(one, 14), [one.cx - one.half, -2.4]].map(([x, y]) => new THREE.Vector2(x, y))));
    const shape = new THREE.ShapeGeometry(outline).toNonIndexed().attributes.position.array, bedFaces = [];
    for (let i = 0; i < shape.length; i += 9) for (const k of [0, 3, 6]) bedFaces.push(...at(shape[i + k], shape[i + k + 1], 0));
    parts.flat(bedFaces, bed, dull);
    parts.skin([-2.5, top].map(y => [-w, w].map(z => [l * turn, y, z])), bed, dull);
    stones(parts, at, [-l, l], [-1.2, top], { skip: (x, y) => inArch(x, y, ring - half + .1), seed: turn + 2, colors: faceColors, joint, ...stone?.cut });
    // Wedge stones of each arch and the tall blocks it stands on.
    for (const { cx, half: own, spring: rise } of openings) for (let wedge = 0; wedge < 13; wedge++) {
      const [a, b] = [wedge + .03, wedge + .97].map(step => Math.PI * step / 13), spot = (angle, r, out) => at(cx + Math.cos(angle) * r, rise + Math.sin(angle) * r, out), tone = blockColors[wedge * 5 % 3], outerR = own + .62;
      const face = [spot(a, own, .16), spot(a, outerR, .13), spot(b, outerR, .13), spot(b, own, .16)], inner = [spot(a, own, -.5), spot(b, own, -.5)], outer = [spot(a, outerR, 0), spot(b, outerR, 0)];
      parts.flat([0, 1, 2, 0, 2, 3].flatMap(index => face[index]), tone, dull);
      if (!parts.far) for (const quad of [[face[0], face[3], inner[1], inner[0]], [face[1], outer[0], outer[1], face[2]]]) parts.flat([0, 1, 2, 0, 2, 3].flatMap(index => quad[index]), tone, dull);
    }
    for (const { cx, half: own, spring: rise } of openings) for (const side of [1, -1]) for (let block = 0, y = -1.2; y < rise; block++) {
      const next = Math.min(rise, y + [.85, .7, .95][block % 3]);
      parts.box([.64, next - y - .025, .34], at(cx + side * (own + .31), (y + next) / 2, 0), blockColors[(block + (side > 0 ? 1 : 0)) % 3], { soft: .03, rough: .92 });
      y = next;
    }
    // Planks with iron plates, folded back into the passage.
    for (const { cx, half: own, tall } of openings) for (const side of half > 1 ? [1, -1] : []) {
      parts.box([.12, tall * .86, own * 1.9], at(cx + side * (own - .10), tall * .42, -own - .8), '#5a3324', { soft: .02, rough: .8 });
      for (let row = 0; row < 7; row++) parts.box([.135, .05, own * 1.86], at(cx + side * (own - .10), .35 + row * tall * .12, -own - .8), '#33302c', { rough: .5, metal: .5 });
    }
    const edge = (x, y, out) => [x * turn, y, (w - .15 + out) * turn];
    if (parapet === 'panels') {
      // 광화문's parapet: lime plaster with square white panels in grey frames and grey brick panels between them, under a tiled coping,
      // and a row of stone water spouts below it (Huntsmanleader CC0).
      parts.box([l * 2, 1.32, .5], edge(0, top + .66, -.22), '#e7e3da', { soft: .02, rough: .95 });
      for (let x = -l + .95, n = 0; x < l - .5; x += 1.85, n++) {
        if (n % 2) parts.box([1.05, .86, .04], edge(x, top + .64, .04), '#5a5956', { soft: .01, rough: .9 }).box([.95, .76, .02], edge(x, top + .64, .07), '#666561', { rough: .9 });
        else parts.box([1.0, .84, .03], edge(x, top + .64, .04), '#8f8c85', { soft: .01, rough: .9 }).box([.8, .64, .02], edge(x, top + .64, .065), '#f7f5ef', { rough: .95 });
      }
      for (let x = -l + 1.9; x < l - 1; x += 3.7) parts.box([.26, .2, .5], edge(x, top - .45, .2), '#b9b2a3', { soft: .04, rough: .9 }).box([.12, .08, .04], edge(x, top - .49, .46), '#2a2723');
      parts.box([l * 2 + .14, .1, .9], edge(0, top + 1.37, -.22), '#55585a', { soft: .03, rough: .9 }).box([l * 2 + .04, .12, .36], edge(0, top + 1.47, -.22), '#4a4d4f', { soft: .04, rough: .9 });
    } else {
      // Brick parapet with loopholes under a tiled coping.
      // 임포스터에서는 벽돌 하나가 1화소라 벽돌과 줄눈을 섞은 색의 띠 한 장으로 놓는다.
      parts.box([l * 2, 1.15, .42], edge(0, top + .57, -.2), parts.far ? '#96928a' : '#c9c3b5', { soft: .02, rough: .95 });
      if (!parts.far) stones(parts, edge, [-l, l], [top + .05, top + 1.1], { tall: .115, long: .42, colors: ['#6c6a66', '#787672', '#605e5b', '#84817b'], out: .025, seed: 7 + turn, skip: (x, y) => Math.abs(y - top - .5) < .2 && Math.abs(Math.abs(x) % 2.2 - 1.1) < .18 });
      for (let x = 1.1; x < l; x += 2.2) for (const side of [1, -1]) parts.box([.30, .30, .03], edge(side * x, top + .5, .02), '#17150f', { row: true });
      parts.box([l * 2 + .1, .09, .86], edge(0, top + 1.2, -.2), '#55585a', { soft: .03, rough: .9 }).box([l * 2, .10, .34], edge(0, top + 1.29, -.2), '#4a4d4f', { soft: .04, rough: .9 });
    }
    // The two short sides.
    const flank = (x, y, out) => [(l + out) * turn, y, -x * turn];
    stones(parts, flank, [-w, w], [-1.2, top], { seed: 20 + turn, colors: faceColors, joint, ...stone?.cut });
    if (parapet === 'panels') parts.box([.5, 1.32, w * 2], [(l - .37) * turn, top + .66, 0], '#e7e3da', { soft: .02, rough: .95 }).box([.9, .1, w * 2 + .14], [(l - .37) * turn, top + 1.37, 0], '#55585a', { soft: .03, rough: .9 });
  }
  // Wings that fall from the top of the base to the city wall on either side, faced with the same coursed stone.
  if (wings) {
    const [run, low, deep] = wings, height = x => top - (top - low) * (x - l) / run;
    for (const turn of [1, -1]) {
      const along = x => x * turn;
      for (const face of [1, -1]) {
        const at = (x, y, out) => [along(x), y, (deep + out) * face];
        parts.skin([[at(l, -1.2, 0), at(l + run, -1.2, 0)], [at(l, top, 0), at(l + run, low, 0)]], bedOf(parts, rock, '#6a6358'), dull);
        stones(parts, at, [l, l + run], [-1.2, top], { skip: (x, y) => y > height(x) - .15, seed: 40 + turn * 3 + face });
      }
      // The coping follows the slope; the end meets the wall.
      parts.skin([[[l, top, -deep], [l + run, low, -deep]], [[l, top, deep], [l + run, low, deep]]].map(line => line.map(([x, y, z]) => [along(x), y + .05, z])), '#b1a998', dull);
      parts.skin([[[l + run, -1.2, -deep], [l + run, -1.2, deep]], [[l + run, low, -deep], [l + run, low, deep]]].map(line => line.map(([x, y, z]) => [along(x), y, z])), '#6a6358', dull);
      stones(parts, (x, y, out) => [along(l + run + out), y, -x * turn], [-deep, deep], [-1.2, low], { seed: 50 + turn });
    }
  }
  // The vault, its floor and the terrace the pavilion stands on.
  for (const one of openings) {
    const vault = curveOf(one, 12);
    parts.skin([w, w / 2, 0, -w / 2, -w].map(z => [[one.cx + one.half, -2.5], ...vault, [one.cx - one.half, -2.5]].map(([x, y]) => [x, y, z])), stone?.vault ?? '#8d8271', dull);
  }
  parts.box([l * 2 - .3, .12, w * 2 - .3], [0, top - .02, 0], stone?.deck ?? '#a09a8d', { rough: .95 });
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

function gatePavilion(parts, { long, wide, storeys, bays, squareBoard, posts: [lower, upper] = [2.5, 2.4], eaves: [eaveLow, eaveHigh] = [0, 0], brackets: dense, setback = 0, lift = 0 }, top) {
  frame(parts, long - .9, wide - .7, top, lower, bays ?? [3, wide > 5 ? 3 : 2]);
  if (dense) brackets(parts, long - .9, wide - .7, top + lower + .05);
  const lowerEave = top + lower + (dense ? .25 : .25);
  roof(parts, long + .7 + eaveLow, wide + .8 + eaveLow, lowerEave, storeys === 2);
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
  frame(parts, ul - 1.8, uw - 1.6, floor, upper, bays ?? [3, 2]);
  if (dense) brackets(parts, ul - 1.8, uw - 1.6, floor + upper + .05);
  parts.box([(ul - 1.6) * 2, 1.1, (uw - 1.4) * 2], [0, floor - .2, 0], red, { soft: .02, rough: .7 });
  // A lifted upper storey stands on a red-walled base that shows between the two roofs, with a painted band at its top.
  if (lift) parts.box([(ul - 1.9) * 2, lift + .9, (uw - 1.7) * 2], [0, floor - lift / 2 - .3, 0], '#8a3527', { soft: .02, rough: .75 }).box([(ul - 1.85) * 2, .22, (uw - 1.65) * 2], [0, floor - .35, 0], green, { soft: .01, rough: .7 });
  roof(parts, ul + .2 + eaveHigh, uw + .3 + eaveHigh, floor + upper + (dense ? .85 : .1));
  return squareBoard ? [top + lower - .4, wide - .48] : [floor + upper - .5, wide - 1.4];
}

/** The plastered blocks that join 광화문's stone body to the palace wall, one after another outwards: [length, north edge, south edge,
 *  height to the ridge] from the body's end (OSM w170199440's stepped ends; heights 표현값 from the photograph). White lime plaster
 *  on a stone sill under a tiled coping whose ridge runs east–west like the wall's. */
function junctions(parts, blocks, from) {
  for (const turn of [1, -1]) {
    let x0 = from;
    for (const [length, north, south, tall] of blocks) {
      const x = turn * (x0 + length / 2), z = (north + south) / 2, deep = south - north, eave = tall - .85;
      parts.box([length + .02, .45, deep + .1], [x, .02, z], '#cfc9bb', { soft: .03, rough: .9 });
      parts.box([length, eave - .2, deep], [x, (eave - .2) / 2, z], '#ebe7dd', { soft: .02, rough: .96 });
      parts.box([length + .06, .12, deep + .16], [x, eave - .16, z], '#f4f1ea', { soft: .01, rough: .95 });
      parts.box([length + .5, .22, deep + .95], [x, eave + .02, z], '#2e3033', { soft: .03, rough: .85 });
      for (const side of [1, -1]) {
        const edge = z + side * (deep / 2 + .47), top = z + side * .16, a = [x - length / 2 - .25, eave + .14, edge], b = [x + length / 2 + .25, eave + .14, edge], c = [x + length / 2 + .25, tall - .3, top], d = [x - length / 2 - .25, tall - .3, top];
        parts.flat((side > 0 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]).flat(), '#3a3d41', { rough: .82 });
        if (!parts.far) for (let along = x - length / 2 - .1; along < x + length / 2 + .2; along += .38) parts.bar([along, eave + .2, edge - side * .02], [along, tall - .28, top], .07, '#4b4f53', { sides: 5, rough: .82 });
      }
      parts.box([length + .5, .14, .62], [x, tall - .3, z], '#d9d4c9', { soft: .02, rough: .9 }).box([length + .56, .26, .4], [x, tall - .12, z], '#3a3d40', { soft: .06, rough: .85 });
      for (const end of [-1, 1]) parts.box([.6, .34, .46], [x + end * (length / 2 + .1), tall + .08, z], '#33363a', { soft: .07, rough: .85 });
      x0 += length;
    }
  }
}

/** 광화문's two-storey pavilion, three bays by two (한국민족문화대백과 E0002439: 1층 기둥 7척, 칸 25·27·25척 by 10·10척; 1척 = 0.309 m),
 *  measured against the photograph from 세종대로 (Huntsmanleader CC0, JONGNO-LANDMARKS-CANON 광화문 부위표). The lower roof is a skirt round
 *  the upper storey; between it and the upper eaves the upper storey shows a full storey high: railing, red posts, the board and brackets.
 *  The upper roof is narrower and higher, with a long white ridge and strongly upturned corners. `top` is the terrace on the stone base. */
function gwanghwamunPavilion(parts, { pavilion: p }, top) {
  const { posts: [px, pz], lowerPost, lowerEave, lowerRoof, upperFloor, upperPost, upperEave, upperRoof } = p;
  const body = (y0, y1, hex) => parts.box([px * 2 + .5, y1 - y0, pz * 2 + .5], [0, (y0 + y1) / 2, 0], hex, { soft: .02, rough: .8 });
  // Lower storey: short red posts on the terrace behind the parapet, painted beams, dense brackets under the eaves.
  frame(parts, px, pz, top, lowerPost, [3, 2]);
  brackets(parts, px, pz, top + lowerPost + .05);
  for (const z of [-pz, pz]) parts.box([px * 2, lowerPost - .2, .12], [0, top + lowerPost / 2, z * .96], '#4a231b', { soft: .01, rough: .8 });
  roof(parts, lowerRoof.long, lowerRoof.wide, lowerEave, false, lowerRoof);
  // Where the lower roof meets the upper storey a white mortar ridge runs along its top and down the hips.
  {
    const { long, wide, rise, ridge } = lowerRoof, out = pz + 1.0, t = 1 - out / wide, y = lowerEave + rise * (.6 * t + .4 * t * t), reach = long + (ridge - long) * t;
    for (const z of [-1, 1]) parts.box([reach * 2, .26, .55], [0, y + .14, z * out], '#dcd7cb', { soft: .06, rough: .9 });
  }
  // The upper storey: a closed body that hides the lower roof's upper half, faced with posts, doors and a railing on its narrow floor.
  // It runs up under the upper roof so that nothing of the lower roof's ridge shows through the shade of the upper eaves.
  body(lowerEave - .4, upperEave + 1.5, '#3e1d17');
  frame(parts, px, pz, upperFloor, upperPost, [3, 2]);
  brackets(parts, px, pz, upperFloor + upperPost + .05);
  const bay = px * 2 / 3;
  for (const z of [-1, 1]) {
    // Board doors in each bay: dark panels in green frames with a band of lattice above.
    for (let at = 0; at < 3; at++) {
      const x = -px + (at + .5) * bay;
      parts.box([bay - .5, upperPost - .55, .08], [x, upperFloor + (upperPost - .55) / 2 + .05, z * (pz + .02)], '#2c1d19', { soft: .01, rough: .8 });
      for (const u of [-.25, 0, .25]) parts.box([.07, upperPost - .55, .12], [x + u * (bay - .5), upperFloor + (upperPost - .55) / 2 + .05, z * (pz + .04)], '#2f6b5a', { soft: .004, rough: .8 });
      parts.box([bay - .5, .32, .12], [x, upperFloor + upperPost - .4, z * (pz + .04)], '#2f6b5a', { soft: .004, rough: .8 });
    }
    // The narrow floor (쪽마루) and its railing of red rails with green panels, standing out over the lower roof.
    const out = pz + .75;
    parts.box([px * 2 + 1.6, .16, 1.0], [0, upperFloor - .02, z * (pz + .45)], '#6e3a28', { soft: .02, rough: .8 });
    for (const [y, size] of [[.82, .1], [.42, .08]]) parts.box([px * 2 + 1.5, size, .1], [0, upperFloor + y, z * out], '#8e3527', { soft: .01, rough: .7 });
    // 임포스터의 난간 판은 붉은 띠 한 장과 그 위의 초록 판이다.
    if (parts.far) parts.box([px * 2 + 1.4, .3, .05], [0, upperFloor + .62, z * out], '#8c3626', { row: true, rough: .75 });
    for (let x = -px - .7; x <= px + .7; x += .6) if (!parts.far || Math.round(x / .6) % 2) parts.box([.32, .3, .06], [x + .3, upperFloor + .62, z * out], Math.round(x / .6) % 2 ? '#2f7a66' : '#a8402c', { soft: .005, rough: .75, row: parts.far });
    for (let x = -px - .7; x <= px + .71; x += 1.2) parts.box([.1, .9, .1], [x, upperFloor + .45, z * out], '#8e3527', { soft: .01, rough: .7 });
  }
  for (const x of [-1, 1]) for (const y of [.82, .42]) parts.box([.1, .1, pz * 2 + 1.5], [x * (px + .75), upperFloor + y, 0], '#8e3527', { soft: .01, rough: .7 });
  roof(parts, upperRoof.long, upperRoof.wide, upperEave, false, upperRoof);
  return p.board;
}

/** 임포스터 앞에 선 사람. 다리, 옷, 머리의 상자 셋이다. */
function farPerson(parts, [x, y, z], turn, { coat, legs = '#2b3038', hair = '#1d1815' }) {
  for (const [size, middle, hex] of [[[.3, .86, .2], .43, legs], [[.46, .62, .26], 1.17, coat], [[.2, .27, .2], 1.62, hair]]) parts.box(size, [x, y + middle, z], hex, { turn: [0, turn, 0], row: true, rough: .85 });
}

/** 둘째 단계의 사람은 관절의 공과 손, 가방끈이 빠지고 팔다리는 남는다. */
function standing(parts, ...person) {
  if (parts.far) return farPerson(parts, ...person);
  const { area } = parts;
  if (parts.coarse) parts.area = .025;
  addPerson(parts, ...person);
  if (parts.coarse) parts.area = area;
}

/** 현판의 크기. */
const boardSize = plan => plan.boardSize ?? (plan.squareBoard ? [1.2, 1.2] : [1.9, .71]);
/** 임포스터의 현판. 글자판이 서지 않는 거리라 옅은 테두리, 검은 바탕, 글자의 자리만 놓는다. */
function farBoard(parts, plan, [y, z]) {
  const [w, h] = boardSize(plan), letters = plan.squareBoard ? [[-.24, .24], [.24, .24], [-.24, -.24], [.24, -.24]] : [-.31, 0, .31].map(x => [x * w, 0]), side = h * (plan.squareBoard ? .3 : .55);
  const plate = (long, tall, at, out, hex) => parts.flat([[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].flatMap(([u, v]) => [at[0] + u * long / 2, y + at[1] + v * tall / 2, z + out]), hex, dull);
  plate(w, h, [0, 0], 0, '#cfcabd');
  plate(w - .16, h - .16, [0, 0], .02, '#191713');
  for (const at of letters) plate(side, side, at, .04, '#8b887f');
}

/** 자세한 모형. `parts` 에 CoarseParts 를 주면 둘째 단계와 임포스터를 짓는다. 글자판의 자리(`panels`, `boardAt`)는 단계가 달라도 같다. */
function building(plan, slopes, parts = new Parts()) {
  const [slope] = slopes, { kind, long, wide } = plan;
  let boardAt;
  if (kind === '성문') {
    const top = gateBody(parts, plan);
    boardAt = plan.pavilion ? gwanghwamunPavilion(parts, plan, top) : gatePavilion(parts, plan, top);
    if (plan.junctions) junctions(parts, plan.junctions, plan.long + 1.3);
    if (plan.ongseong) buildOngseong(parts, plan.ongseong);
    else if (plan.banners !== false) for (const [index, [x, z]] of [[-1, 1], [1, 1], [-1, -1], [1, -1]].entries()) banner(parts, x * (long + 1.2), top + .2, z * (wide + 1.0), x, ['#d8a52c', '#2d5f94', '#8d2f27', '#d8a52c'][index], index);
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
  if (parts.far && plan.board) farBoard(parts, plan, boardAt);
  // Visitors, and the stone panel beside the path. A gate has them on both sides.
  const z = wide + ({ 성문: 3.4, 누문: 4.2 }[kind] ?? 2);
  const panels = (kind === '성문' ? [1, -1] : [1]).map(side => {
    const drop = slopes[side > 0 ? 0 : 1] * .4, put = (x, y, out) => [x * side, y - drop, out * side], turn = side > 0 ? 0 : Math.PI, x = kind === '성문' ? plan.arch[0] / 2 + 1.9 : kind === '누문' ? 4.4 : long - 1.6;
    parts.box([1.12, .7, .5], put(x, .02, z - .4), '#8d8779', { soft: .05, rough: .95 }).box([.98, 1.34, .10], put(x, 1.02, z - .4), '#1d2022', { soft: .02, rough: .3 });
    for (const [index, [px, out, angle]] of [[-2.4, 1.2, 2.6], [-4.2, .3, 1.2], [1.0, 3.4, 2.9]].entries()) standing(parts, put(px, 0, z + out), angle + turn, { ...dress(index * 3 + Math.round(long)), bag: ['#4a6b52', '#8a4a34', '#3b4f6e'][index], pose: index === 2 ? 'phone' : 'stand' });
    return { at: put(x, 1.02, z - .344), run: [side, 0], size: [.92, 1.2] };
  });
  return { parts, panels, boardAt };
}

// 무너질 때 자르는 모형. 성문마다 도형을 처음 세울 때 만들어 두고, 조각을 다시 지어도 그대로 쓴다.
// 재질은 지금 서 있는 조각의 것을 쓰고, 그 조각이 재질을 해제하면 놓는다.
const ruins = new Map();
function ruinPart(plan, slopes, ground, matrix, material) {
  let part = ruins.get(plan.id);
  if (!part) {
    const e = matrix.elements, { long, wide } = plan;
    // 앞·뒤·오른쪽·왼쪽 벽을 따라 땅의 가장 낮은 높이.
    const bottoms = [[0, wide + 1.2], [0, -wide - 1.2], [long + 1.3, 0], [-long - 1.3, 0]].map(([x, z]) => Math.min(...[-1, -.5, 0, .5, 1].map(t => {
      const [px, pz] = z ? [t * (long + 1.3), z] : [x, t * (wide + 1.2)];
      return ground(e[0] * px + e[8] * pz + e[12], e[2] * px + e[10] * pz + e[14]) - (e[1] * px + e[9] * pz + e[13]);
    })));
    const { attributes, index } = gateRuin(plan, slopes, bottoms), at = attributes.position.array;
    let top = -Infinity;
    for (let i = 0; i < at.length; i += 3) top = Math.max(top, e[1] * at[i] + e[5] * at[i + 1] + e[9] * at[i + 2] + e[13]);
    part = { mesh: { geometry: { attributes }, material: undefined, userData: { placed: matrix } }, material: undefined, ids: index, faces: index, top };
    ruins.set(plan.id, part);
  }
  if (part.material !== material) {
    part.material = part.mesh.material = material;
    material.addEventListener('dispose', () => { if (part.material === material) part.material = part.mesh.material = undefined; });
  }
  return part;
}

export function assembleHanok(group, plans, ground, { sheet, prints, solid, boards }) {
  plans.forEach((plan, index) => {
    const matrix = [seat(plan, () => plan.floor, { lift: 0 })], [x, z] = plan.point, [dx, dz] = plan.toRoad;
    const slopes = [1, -1].map(side => plan.floor - ground(x + dx * (plan.wide + 5) * side, z + dz * (plan.wide + 5) * side));
    const { board, panel } = boards[index], { lod: { m: [near] }, impostor, end } = drawRules().gate, first = group.children.length;
    /** 글자판의 자리. 먼저 지은 단계에서 적어 둔다. */
    let laid;
    const model = parts => { const { panels, boardAt } = building(plan, slopes, parts); laid ??= { panels, boardAt }; return parts; };
    const signs = () => { if (!laid) model(new CoarseParts()); return laid; };
    const stand = (name, make, range, material = solid, cast = true) => { crowd(group, make, material, matrix, { range, cast }); group.children.at(-1).name = name; };
    stand('Hanok gate', () => model(new Parts()).build(), [0, near]);
    stand('Hanok gate', () => model(new CoarseParts()).build(), [near, impostor.m]);
    stand('Impostor gate', () => model(new CoarseParts({ from: impostor.m, far: true })).build({ compact: true }), [impostor.m, end.m]);
    stand('Hanok gate boards', () => sheet.quads([...signs().panels.map(item => ({ ...item, box: panel })), ...(board ? [{ at: [0, ...signs().boardAt], run: [1, 0], size: boardSize(plan), box: board }] : [])]), [0, impostor.m], prints, false);
    // 자료의 기록 위에 선 성문·누각은 전투가 이 모형을 잘라 무너뜨린다(battle/models.js).
    if (plan.id) for (const mesh of group.children.slice(first)) Object.assign(mesh.userData, { stands: [plan.id], placed: matrix[0] }, plan.ruin && { collapse: () => ruinPart(plan, slopes, ground, matrix[0], solid) });
  });
}

export const hanokSubjects = plans => plans.flatMap(({ name, kind, point, toRoad, long }) => [1, ...(kind === '성문' ? [-1] : [])].map(turn => ({
  name, kind, point, toRoad: toRoad.map(value => value * turn), reach: 25, better: turn > 0 ? 2.4 : 0, sun: 30, ideal: 24, wide: 52, target: [0, 1.5, { 사당: 3, 누각: 2.6 }[kind] ?? 5.4], shown: [[0, 7, 6], [0, 2.5, 8], [-long, 5, 6], [long, 5, 6]],
  away: [0, 3, 8].map(more => long + more + ({ 사당: 9, 누문: 9, 누각: 8 }[kind] ?? 16 + (long > 6 ? 2 : 0))), up: [1.8, 3, 5], narrow: 1.3,
  // Leave both eaves and the steps of the bell pavilion in the cropped still.
  ...(kind === '누문' && { ideal: 6, wide: 22, away: [25, 28, 31] }),
})));

export function assembleOldTown(...args) {
  drain(oldTownSteps(...args));
}

function omitTemple(data, ground, own) {
  const project = (lon, lat) => scenePoint(data.manifest, lon, lat);
  const buildings = data.structures.buildings.filter(({ roof }) => roof === 'hanok');
  for (const shot of shotsIn(data.manifest).filter(({ kind }) => kind === bongeunsaKind)) {
    const plan = bongeunsaPlan(shot, project, ground);
    if (plan) for (const { id } of bongeunsaShells(plan, buildings)) own.add(id);
  }
}

export function* oldTownSteps(group, data, ground, mats, own, atGate) {
  omitTemple(data, ground, own);
  yield* drawOldTown(group, data, ground, withTimber(mats), own, atGate);
}

// The worker reads the original tile. Tell it which halls have their own model,
// which buildings a parts model draws or a road removed, and where to leave gaps for gates.
export function townRequest(data, ground, halls, village, unbuilt = []) {
  const own = new Set([...halls.map(item => item.id), ...unbuilt]);
  if (village) own.add(village.id);
  omitTemple(data, ground, own);
  const gates = halls.filter(plan => plan.kind === '성문')
    .map(({ kind, point, toRoad, long, wide }) => ({ kind, point, toRoad, long, wide }));
  return { own, gates };
}

export const drawVillageSteps = (group, plan, detail) => villageSteps(group, plan, detail, roof);
export const drawVillage = (...args) => drain(drawVillageSteps(...args));

export { roof as hanokRoof, frame as hanokFrame };

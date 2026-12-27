import * as THREE from 'three';
import { areaIndex } from '../mapped/area-index.js';
import { shotsIn } from '../mapped/shots.js';
import { within } from '../mapped/stop-sites.js';
import { Parts } from './parts.js';
import { addPerson } from './people.js';
import { write } from './print-sheet.js';
import { drain } from './steps.js';
import { addBicycle, addPlanter, crowd, dress, modelled, seat, shaped } from './scenery.js';

const granite = ['#b9b4a8', '#aea99d', '#c3beb2'], steel = '#3a4044', wood = '#8f6239', bronze = { rough: .45, metal: .8 }, dull = { rough: .9 };

// The registered point can lie inside a building. Keep it for selection, and
// fit the stone, map board and the walk up to them in one open strip.
function parkEntrance(origin, direction, blocked, ground) {
  const [x, z] = origin, turn = Math.atan2(...direction);
  for (let radius = 0; radius <= 60; radius += 2) {
    for (let side = 0; side < (radius ? 24 : 1); side++) {
      const angle = turn + side * Math.PI / 12;
      const px = x + Math.sin(angle) * radius, pz = z + Math.cos(angle) * radius;
      if (blocked(px, pz)) continue;
      for (const offset of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) {
        const yaw = turn + offset * Math.PI / 6, dx = Math.sin(yaw), dz = Math.cos(yaw);
        const clear = out => [-5, -3, -1, 0, 2].every(a => !blocked(px + dz * a + dx * out, pz - dx * a + dz * out));
        if ([0, -1, 2, 4, 6, 8, 10].every(clear) && Math.abs(ground(px + dx * 8, pz + dz * 8) - ground(px, pz)) < 2)
          return { point: [px, pz], toRoad: [dx, dz], origin };
      }
    }
  }
}

export const groundsPlans = (...args) => drain(groundsPlanSteps(...args));

export function* groundsPlanSteps(data, ground, dense = false, fronts = []) {
  const shots = shotsIn(data.manifest).filter(({ kind, thing }) => ['기념물', '공원', '섬'].includes(kind) && !thing);
  if (!shots.length) return [];
  const built = dense && areaIndex([...data.structures.buildings, ...data.surface.water, ...(data.edge?.buildings ?? [])]);
  const blocked = (x, z) => built(x, z) || fronts.some(front => Math.hypot(front.point[0] - x, front.point[1] - z) < 9);
  const paths = [...data.mobility.roads, ...data.mobility.bikePaths].flatMap(road => road.ring);
  // An island park carries its name on a stone like any other park.
  const planOf = ({ kind: recorded, name, point: [x, z] }) => {
    const kind = recorded === '섬' ? '공원' : recorded;
    const [px, pz] = paths.reduce((best, spot) => Math.hypot(spot[0] - x, spot[1] - z) < Math.hypot(best[0] - x, best[1] - z) ? spot : best), away = Math.hypot(px - x, pz - z);
    const toRoad = away ? [(px - x) / away, (pz - z) / away] : [0, 1];
    const entrance = dense && kind === '공원' && parkEntrance([x, z], toRoad, blocked, ground);
    const localPark = data.manifest.namsanTower && kind === '공원' && (name === '남산공원' || name === '소월길어린이공원');
    return { kind, name, point: [x, z], toRoad, floor: ground(x, z), ...entrance, localPark };
  };
  yield;
  const plans = [];
  for (const shot of shots) { plans.push(planOf(shot)); yield; }
  return plans;
}

/** Trees do not grow through them. */
export const onGrounds = plans => ({ x, z }) => plans.some(plan => {
  const [along, out] = within(plan, [x, z]);
  if (plan.localPark && plan.name === '소월길어린이공원') {
    const u = x - plan.point[0], v = z - plan.point[1];
    if (u > 8 && u < 19 && v > -17 && v < -3) return true;
  }
  return Math.abs(along) < 8 && out > -5 && out < 20;
});

export const groundsPrints = (sheet, plans, parks) => plans.map(({ kind, name, localPark }) => kind === '공원' ? {
  name: sheet.add(760, 190, (ctx, width, height) => {
    ctx.fillStyle = '#a7a296';
    ctx.fillRect(0, 0, width, height);
    for (let spot = 0; spot < 900; spot++) { ctx.fillStyle = spot % 2 ? '#ffffff16' : '#0000001c'; ctx.fillRect(spot * 97 % width, spot * 61 % height, 3 + spot % 7, 2); }
    write(ctx, name, [24, 12, width - 48, height - 24], '#1d3a2c', 900);
  }),
  // A map board: the river, its paths and the lawns, without names.
  map: sheet.add(420, 280, (ctx, width, height) => {
    if (localPark) parks.parkBoard(ctx, name);
    else {
      ctx.fillStyle = '#dfe7cf';
      ctx.fillRect(0, 0, width, height);
      for (const [color, wide, shift] of [['#7fb7c6', 54, 0], ['#b65b42', 7, 48], ['#f5efdc', 6, 70], ['#b65b42', 7, -46]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = wide;
        ctx.beginPath();
        for (let x = -20; x <= width + 20; x += 20) ctx.lineTo(x, 160 + shift + Math.sin(x / 70) * 26);
        ctx.stroke();
      }
      for (let tree = 0; tree < 34; tree++) { ctx.fillStyle = tree % 3 ? '#6f9a55' : '#57804a'; ctx.beginPath(); ctx.arc(tree * 83 % width, (tree * 47 % 70) + (tree % 2 ? 46 : 215), 7, 0, 7); ctx.fill(); }
    }
    ctx.fillStyle = '#2f6146';
    ctx.fillRect(0, 0, width, 42);
    write(ctx, name + ' 안내도', [10, 3, width - 20, 36], '#fff');
  }),
} : { name: sheet.add(120, 400, (ctx, width, height) => {
  ctx.fillStyle = '#17191b';
  ctx.fillRect(0, 0, width, height);
  [...name].forEach((letter, at, all) => write(ctx, letter, [8, (at + .06) * height / all.length, width - 16, height / all.length * .88], '#e8d9a8', 900));
}) });

/** A tall memorial of two stone blades on a stepped terrace. */
function memorial() {
  const parts = new Parts();
  for (let step = 0; step < 4; step++) parts.box([13 - step * .9, 1.8, 10 - step * .9], [0, -.75 + step * .17, 0], granite[step % 3], { soft: .03, ...dull });
  for (let row = -5; row < 6; row++) for (let column = -5; column < 6; column++) if ((row + column) % 2) parts.box([.9, .01, .62], [column * .92, .665, row * .64], '#9d978a', { rough: .6 });
  for (const side of [-1, 1]) {
    const profile = [[1.75, .6], [1.45, 3.2], [1.15, 7.2], [.95, 11.4], [.80, 13.2]], deep = y => .62 - y * .022;
    for (let part = 1; part < profile.length; part++) {
      const [[w, y], [v, h]] = [profile[part - 1], profile[part]], inner = .34;
      const ring = (wide, tall) => [[inner, deep(tall)], [wide, deep(tall) * .55], [wide, -deep(tall) * .55], [inner, -deep(tall)], [inner, deep(tall)]].map(([px, pz]) => [px * side, tall, pz - 1.2]);
      const [low, high] = [ring(w, y), ring(v, h)];
      for (let edge = 1; edge < 5; edge++) parts.flat([low[edge - 1], low[edge], high[edge], low[edge - 1], high[edge], high[edge - 1]].flat(), edge === 2 ? '#c9c5ba' : '#d8d5cb', { rough: .7 });
    }
    for (let joint = 1; joint < 11; joint++) parts.box([1.2 - joint * .07, .02, .02], [side * (.98 - joint * .035), .6 + joint * 1.18, -1.2 + .46 - joint * .022], '#8f8b81');
  }
  parts.box([.62, 12.2, .5], [0, 6.7, -1.2], '#4a4034', bronze).ball([1.0, 1.0, 1.0], [0, 12.6, -1.2], '#c79a3c', { rough: .3, metal: .9 });
  parts.box([4.6, 1.5, 2.2], [0, 1.2, -1.1], '#8f897d', { soft: .05, ...dull }).box([4.9, .16, 2.5], [0, 2.0, -1.1], granite[0], { soft: .03, ...dull });
  parts.box([1.34, 3.9, .14], [0, 4.2, -.62], '#1b1d1f', { soft: .03, rough: .25 });
  // The altar with its burner and two wreaths.
  parts.box([2.4, .16, 1.0], [0, 1.62, 2.1], '#2a2c2d', { soft: .03, rough: .3 }).box([2.0, .95, .7], [0, 1.08, 2.1], granite[1], { soft: .03, ...dull });
  parts.bar([0, 1.70, 2.1], [0, 1.98, 2.1], .17, '#7a5a2c', { sides: 14, end: .21, ...bronze });
  const wreath = new THREE.TorusGeometry(.42, .13, 7, 20);
  for (const x of [-2.4, 2.4]) {
    parts.add(wreath, [x, 1.75, 1.5], '#3c6636', dull);
    for (let bloom = 0; bloom < 16; bloom++) parts.ball([.12, .12, .10], [x + Math.cos(bloom * .393) * .42, 1.75 + Math.sin(bloom * .393) * .42, 1.62], bloom % 4 ? '#f0ece0' : '#d8b13f', dull);
    for (const leg of [-.2, .2]) parts.bar([x + leg * 1.6, .66, 1.3], [x, 2.1, 1.5], .02, wood);
  }
  for (const side of [-1, 1]) {
    parts.box([3.2, 1.5, .34], [side * 4.5, 1.35, -2.2], granite[2], { turn: [0, -side * .38, 0], soft: .03, ...dull }).box([2.7, 1.0, .06], [side * 4.46, 1.42, -2.02], '#202325', { turn: [0, -side * .38, 0], soft: .01, rough: .25 });
    for (let post = 0; post < 5; post++) parts.bar([side * 6.0, .1, 4.3 - post * 1.7], [side * 6.0, 1.05, 4.3 - post * 1.7], .10, granite[0], { sides: 8, ...dull }).ball([.26, .2, .26], [side * 6.0, 1.1, 4.3 - post * 1.7], granite[2], dull);
    for (let chain = 0; chain < 4; chain++) parts.bar([side * 6.0, .88, 4.3 - chain * 1.7], [side * 6.0, .78, 2.6 - chain * 1.7], .022, '#55585a', bronze);
    addPlanter(parts, [side * 3.9, .62, 3.7], 2.4, 1);
  }
  for (let step = 0; step < 5; step++) parts.box([3.4, .6, .36], [0, .14 - step * .15, 5.0 + step * .34], granite[step % 3], { soft: .02, ...dull });
  addPerson(parts, [-.5, .66, 4.0], Math.PI, { coat: '#22262c', legs: '#1d2126' });
  addPerson(parts, [.55, .66, 4.1], Math.PI, { coat: '#2f3a49', legs: '#20242a', skirt: '#23272e' });
  return parts;
}

/** The name stone of a park with its map board, seats and bicycles. */
function park(stoneOnly = false) {
  const parts = new Parts(), boulder = new THREE.SphereGeometry(1, 30, 20), { position } = boulder.attributes, at = new THREE.Vector3();
  for (let index = 0; index < position.count; index++) {
    at.fromBufferAttribute(position, index);
    const rough = 1 + .06 * Math.sin(at.x * 5 + at.y * 3) * Math.cos(at.z * 4) + .035 * Math.sin(at.y * 13 + at.z * 9) * Math.sin(at.x * 11);
    // The front is dressed flat for the letters.
    position.setXYZ(index, at.x * 1.95 * rough, Math.max(-.6, at.y) * 1.12 * rough, Math.min(.40, at.z * .75 * rough));
  }
  boulder.computeVertexNormals();
  parts.add(boulder, [0, .95, 0], '#a7a296', dull).box([4.6, .5, 1.9], [0, .02, 0], '#8b8577', { soft: .12, ...dull });
  if (stoneOnly) return parts;
  addPlanter(parts, [-1.15, 0, 1.35], 2.2, 0);
  addPlanter(parts, [1.15, 0, 1.35], 2.2, 2);
  // The map board under its own small roof.
  for (const x of [-4.9, -2.9]) parts.box([.13, 2.5, .13], [x, 1.25, .4], wood, { soft: .015, rough: .7 });
  parts.box([2.2, 1.4, .10], [-3.9, 1.45, .4], '#6b4a2c', { soft: .02, rough: .7 });
  for (const tilt of [-1, 1]) parts.box([2.6, .06, .62], [-3.9, 2.58, .4 + tilt * .25], '#5a4330', { turn: [tilt * .42, 0, 0], soft: .01, rough: .8 });
  // A bench and a low lamp.
  for (let slat = 0; slat < 5; slat++) parts.box([1.8, .04, .08], [4.2, .46, .2 + slat * .1], wood, { soft: .01, rough: .6 });
  for (let slat = 0; slat < 3; slat++) parts.box([1.8, .09, .03], [4.2, .64 + slat * .13, .12 - slat * .03], wood, { soft: .01, rough: .6 });
  for (const x of [3.5, 4.9]) parts.box([.06, .46, .5], [x, .23, .4], steel, bronze).box([.05, .6, .05], [x, .7, .12], steel, bronze);
  parts.bar([5.7, 0, .2], [5.7, 3.3, .2], .05, steel, { sides: 10, ...bronze }).bar([5.7, 3.3, .2], [5.7, 3.62, .2], .13, '#f6efd9', { sides: 12, end: .17, glow: 5 }).bar([5.7, 3.62, .2], [5.7, 3.7, .2], .2, steel, { sides: 12, end: .04, ...bronze });
  for (const [x, hex] of [[-6.3, '#c94b38'], [-7.0, '#2f6b86']]) addBicycle(parts, [x, 0, .2], hex);
  addPerson(parts, [-2.6, 0, 2.4], 2.4, { ...dress(5), bag: '#3b4f6e', pose: 'phone' });
  addPerson(parts, [4.2, -.02, .42], .1, { ...dress(3), pose: 'sit' });
  addPerson(parts, [2.9, 0, 3.0], -1.9, dress(7));
  return parts;
}

/** 공원 입구는 어느 공원이나 모형이 같다. 정점이 18,237개라 달리면서 빚으면 갤럭시에서 11~17ms 멈춘다. 로딩에서 한 번 빚고(`prepare`) 조각마다 배열만 베낀다. */
export const parkModel = shaped(() => modelled(park()));

export function assembleGrounds(group, plans, ground, { sheet, prints, solid, places, parks }) {
  plans.forEach((plan, index) => {
    const isPark = plan.kind === '공원', matrix = [isPark ? seat(plan, ground, { across: 3 }) : seat(plan, () => plan.floor, { lift: 0 })], { name, map } = places[index];
    if (plan.localPark) return parks.addPark(group, plan, ground, { solid, sheet, prints, name, map }, matrix[0], () => park(true));
    crowd(group, isPark ? parkModel : () => modelled(memorial()), solid, matrix, { name: 'Park piece', derived: true });
    crowd(group, () => sheet.quads(isPark ? [{ at: [0, 1.18, .425], run: [1, 0], size: [2.7, .675], box: name }, { at: [-3.9, 1.45, .455], run: [1, 0], size: [1.95, 1.2], box: map }]
      : [{ at: [0, 4.2, -.545], run: [1, 0], size: [1.14, 3.7], box: name }]), prints, matrix, { name: 'Park piece', cast: false });
  });
}

export const groundsSubjects = plans => plans.map(({ name, kind, point, toRoad, origin, localPark }) => localPark && name === '소월길어린이공원'
  ? { name, kind, origin, point, toRoad, reach: 12, sun: 30, ideal: 28, least: 24, wide: 40, openSide: 1, target: [3.9, -1.5, 1.94],
    shown: [[.25, -1.4, 2.4], [2.7, -1.4, 1.3]], away: [9, 10, 11], up: [1.65, 2, 2.4], narrow: 1.3, frontage: true }
  : origin
  ? { name, kind, origin, point, toRoad, reach: 12, sun: 30, ideal: 6, wide: 22, target: [0, .425, 1.18],
    shown: [[-5, .46, 2], [-3, .46, 1], [-1.35, .43, 1.5], [1.35, .43, 1]], away: [8, 9, 11], up: [1.6, 1.8, 2], narrow: 1.3, frontage: true }
  : kind === '공원'
  ? { name, point, toRoad, reach: 12, sun: 30, ideal: 22, wide: 60, target: [-.6, .4, 1.3], shown: [[0, 1, 1.2], [-3.9, .6, 1.5]], away: [8.5, 10, 12], up: [1.6, 2.2, 3], narrow: 1.4 }
  : { name, point, toRoad, reach: 12, sun: 30, ideal: 20, wide: 60, target: [0, 0, 6.2], shown: [[0, 0, 11], [0, 3, 2]], away: [21, 24, 28], up: [1.7, 2.4, 4], narrow: 1.15 });

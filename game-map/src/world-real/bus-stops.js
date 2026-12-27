import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { box, glows } from './detail-range/boxes.js';
import { Parts } from './parts.js';
import { addPerson } from './people.js';
import { drain } from './steps.js';
import { addBicycle, addPlanter, crowd, dress, panes, seat, shaped } from './scenery.js';
import { blue } from './stop-prints.js';

const steel = '#33393d', pale = '#b4babb', wood = '#9a6a3c';
const painted = { rough: .42, metal: .35 }, polished = { rough: .28, metal: .85 };
// The roof bows from the back posts to the edge over the kerb: [towards the road, height].
const bow = [[-2.14, 2.36], [-1.92, 2.50], [-1.62, 2.585], [-1.28, 2.62], [-.94, 2.605], [-.66, 2.555]];
const signAt = [-3.05, -.52];

const flat = [[-2.14, 2.56], [-.66, 2.60]], styles = [{ band: blue, roof: bow }, { band: '#1d5a44', roof: flat }];

/** A shelter 4.2 m long. x runs along the kerb, z towards the road. One kind has a bowed glass roof, the other a flat one with timber below. */
function shelter({ band, roof }) {
  const parts = new Parts(), timber = roof === flat;
  for (const x of [-1.95, 0, 1.95]) {
    parts.box([.09, 2.36, .09], [x, 1.18, -2.08], steel, { ...painted, soft: .012 });
    parts.box([.24, .03, .24], [x, .02, -2.08], pale, polished);
    for (const [dx, dz] of [[-.08, -.08], [.08, -.08], [-.08, .08], [.08, .08]]) parts.bar([x + dx, .03, -2.08 + dz], [x + dx, .06, -2.08 + dz], .014, pale, { sides: 6, ...polished });
    for (let part = 1; part < roof.length; part++) parts.bar([x, roof[part - 1][1] - .05, roof[part - 1][0]], [x, roof[part][1] - .05, roof[part][0]], .036, steel, painted);
    if (!timber) parts.bar([x, 2.02, -2.08], [x, 2.53, -1.28], .024, steel, painted);
  }
  for (let part = 1; part < roof.length; part++) {
    const [[az, ay], [bz, by]] = [roof[part - 1], roof[part]], tilt = [-Math.atan2(by - ay, bz - az), 0, 0], middle = [0, (ay + by) / 2 + .02, (az + bz) / 2];
    for (const [x, hex] of [[-1.05, '#8d9a9d'], [1.05, '#98a4a6']]) parts.box([2.06, .022, Math.hypot(bz - az, by - ay) + .01], [x, middle[1], middle[2]], hex, { turn: tilt, rough: .3 });
    parts.box([4.22, .03, .035], [0, ay + .012, az], pale, { rough: .35, metal: .6 });
  }
  if (timber) {
    for (let slat = 0; slat < 13; slat++) parts.box([4.1, .03, .085], [0, 2.50, -2.02 + slat * .108], slat % 3 ? wood : '#a87644', { rough: .6, soft: .006 });
    for (let slat = 0; slat < 15; slat++) parts.box([1.80, .085, .03], [.97, .46 + slat * .115, -2.13], slat % 4 ? '#8d6038' : wood, { rough: .65, soft: .006 });
  }
  // The edge over the kerb holds the name. A gutter runs behind it and a light below.
  parts.box([4.24, .36, .10], [0, 2.50, -.60], band, { ...painted, soft: .016 });
  for (const x of [-2.13, 2.13]) parts.box([.05, .36, 1.16], [x, 2.50, -1.15], band, { ...painted, soft: .012 });
  parts.box([3.7, .035, .07], [0, 2.46, -1.28], '#f4f1e4', { glow: 3.4, rough: .5 });
  parts.bar([2.02, 2.34, -2.06], [2.02, .06, -2.06], .028, pale, { rough: .4, metal: .6 });
  // Glass in frames behind the seat and at the lower end.
  for (const y of [.34, 2.14]) parts.box([3.82, .05, .05], [0, y, -2.08], steel, painted);
  for (const y of [.34, 2.14]) parts.box([.05, .05, 1.0], [1.95, y, -1.58], steel, painted);
  parts.box([.06, 2.2, .06], [1.95, 1.10, -1.08], steel, painted);
  // The seat: warm slats on cast legs with two arms.
  for (let slat = 0; slat < 5; slat++) parts.box([2.5, .035, .076], [.35, .455, -1.88 + slat * .09], slat % 2 ? wood : '#a87644', { rough: .55, soft: .009 });
  for (const x of [-.72, .35, 1.42]) {
    parts.box([.06, .40, .07], [x, .22, -1.70], steel, painted);
    parts.box([.07, .035, .46], [x, .42, -1.70], steel, painted);
    parts.box([.09, .025, .42], [x, .02, -1.70], steel, painted);
  }
  for (const x of [-.22, .92]) {
    parts.bar([x, .46, -1.86], [x, .68, -1.86], .016, pale, polished);
    parts.bar([x, .46, -1.56], [x, .68, -1.56], .016, pale, polished);
    parts.bar([x, .68, -1.90], [x, .68, -1.52], .02, pale, polished);
  }
  // The arrival board hangs across the footway.
  for (const z of [-1.42, -1.02]) parts.bar([-1.42, 2.56, z], [-1.42, 2.36, z], .014, steel, painted);
  parts.box([.11, .50, .98], [-1.42, 2.11, -1.22], '#1b1f22', { rough: .35, soft: .02 });
  parts.box([.10, 1.02, .72], [-1.06, 1.36, -2.04], '#c9cdcd', { turn: [0, Math.PI / 2, 0], rough: .35, metal: .5 });
  // The poster box.
  parts.box([.16, 1.72, 1.08], [1.97, 1.18, -1.58], '#23282b', { rough: .4, soft: .02 });
  return parts;
}

/** The pole with the sign that has to be photographed. */
function signPole() {
  const parts = new Parts(), [x, z] = signAt;
  parts.bar([x, 0, z], [x, 2.96, z], .036, steel, { sides: 12, ...painted }).ball([.085, .05, .085], [x, 2.97, z], steel, painted).bar([x, 0, z], [x, .05, z], .12, pale, { sides: 12, ...polished });
  parts.box([.045, .80, .60], [x, 2.42, z - .36], '#8d9291', { rough: .5, metal: .4, soft: .012 }).box([.045, .74, .52], [x, 1.52, z - .33], '#8d9291', { rough: .5, metal: .4, soft: .012 });
  for (const y of [2.12, 2.72, 1.25, 1.79]) parts.box([.10, .035, .10], [x, y, z], pale, polished);
  return parts;
}

/** What stands beside a shelter: flowers of two seasons or bicycles, between bollards. */
function furniture(kind) {
  const parts = new Parts();
  if (kind < 2) addPlanter(parts, [3.55, 0, -1.55], 1.5, kind);
  else for (const [x, hex] of [[3.3, '#c94b38'], [3.95, '#2f6b86']]) addBicycle(parts, [x, 0, -2.0], hex);
  for (const x of [-4.6, 2.6, 4.9]) {
    parts.bar([x, 0, -.42], [x, .86, -.42], .052, '#596066', { sides: 10, ...painted }).ball([.105, .06, .105], [x, .86, -.42], '#596066', painted);
    for (const y of [.58, .72]) parts.bar([x, y, -.42], [x, y + .06, -.42], .055, '#e9b92e', { sides: 10, rough: .4, glow: .3 });
  }
  return parts;
}

// Where people wait: along the kerb, towards the road and the way they face. Nobody stands in front of a seat that is taken.
const seats = [[.05, -1.72, .1], [1.2, -1.72, -.2], [-.55, -1.72, .3]], standing = [[1.5, -.95, 1.9], [-.75, -1.0, .5], [1.35, -1.0, -.6]], queue = [-2.2, -1.05, -.7];
const actors = [
  { pose: 'sit' }, { pose: 'sit', bag: '#7a5a3a' }, { pose: 'sit', skirt: '#3c4460' },
  { pose: 'phone', bag: '#3f5a4d' }, { skirt: '#6d4a3a' }, { hair: '#8d8a84' }, { pose: 'phone' }, { bag: '#2f3b52' },
];
/** Who waits at a stop. A pole on a narrow footway has one or two people beside it. */
function waiting(seed, roofed) {
  if (!roofed) return [[3, [-2.0, -.85, -.9]], ...(seed % 3 ? [] : [[4 + seed % 4, [-.7, -1.1, -1.2]]])];
  return [[seed % 3, seats[seed % 3]], ...(seed % 5 ? [[3 + seed % 5, queue]] : []), ...(seed % 4 ? [[3 + (seed + 2) % 5, standing[seed % 3]]] : [])];
}

// 먼 정류장을 대신하는 상자들. 부품마다 크기가 달라도 쉼터의 길이로 화소를 재어 한 정류장이 함께 바뀐다.
const wide = 4.24, stage = (lod, impostor) => ({ size: wide, lod, impostor });
const roofFar = box([4.22, .07, 1.5], [0, 2.58, -1.4], '#8d9a9d', { rough: .3 }), postFar = x => box([.1, 2.4, .1], [x, 1.2, -2.08], steel, painted), posterFar = box([.16, 1.72, 1.08], [1.97, 1.18, -1.58], '#23282b', { rough: .4 });
const shelterFar = styles.map(({ band, roof }) => {
  const front = box([4.24, .36, .10], [0, 2.50, -.60], band, painted), seat = box([2.5, .06, .44], [.35, .45, -1.7], '#9f6d3e', { rough: .55 }), slats = roof === flat ? [box([1.8, 1.7, .04], [.97, 1.27, -2.13], '#8f633a', { rough: .65 })] : [];
  return stage([roofFar, front, ...[-2.13, 2.13].map(x => box([.05, .36, 1.16], [x, 2.50, -1.15], band, painted)), box([3.7, .04, .07], [0, 2.46, -1.28], '#f4f1e4', { rough: .5, glow: glows.shelter }), seat, box([2.3, .38, .05], [.35, .23, -1.7], steel, painted),
    ...[-1.95, 0, 1.95].map(postFar), box([.11, .50, .98], [-1.42, 2.11, -1.22], '#1b1f22', { rough: .35 }), posterFar, ...slats], [roofFar, front, seat, postFar(-1.95), postFar(1.95), posterFar, ...slats]);
});
const poleBox = box([.08, 2.96, .08], [signAt[0], 1.48, signAt[1]], steel, painted), plateBox = box([.06, .8, .6], [signAt[0], 2.42, signAt[1] - .36], '#d5d8d7', { rough: .5 });
const poleFar = stage([poleBox, plateBox, box([.05, .74, .52], [signAt[0], 1.52, signAt[1] - .33], '#c3c7c6', { rough: .5 })], [poleBox, plateBox]);
const bollards = [-4.6, 2.6, 4.9].map(x => box([.11, .88, .11], [x, .44, -.42], '#6d6a5c', painted));
const planterFar = [box([1.5, .42, .62], [3.55, .21, -1.55], '#a9a498', { rough: .9 }), box([1.4, .3, .46], [3.55, .57, -1.55], '#4d6630', { rough: 1, taper: [.94, .7] })], bikesFar = [[3.3, '#c94b38'], [3.95, '#2f6b86']].map(([x, hex]) => box([.05, .62, 1.3], [x, .52, -1.48], hex, { rough: .6, metal: .2, taper: [1, .7] }));
const furnitureFar = [0, 1, 2].map(kind => { const things = kind < 2 ? planterFar : bikesFar; return stage([...things, ...bollards], things); });
/** 기다리는 사람. 앉은 사람은 넓적다리가 앞으로 나온다. */
function personFar({ coat, legs, skirt, pose }) {
  const cloth = { rough: .85 }, low = pose === 'sit' ? -.43 : 0, head = box([.2, .27, .21], [0, 1.64 + low, 0], '#5a4436', cloth), body = box([.46, .64, .26], [0, 1.18 + low, 0], coat, { ...cloth, taper: [.86, .9] });
  const lower = pose === 'sit' ? [box([.36, .2, .5], [0, .47, .22], skirt ?? legs, cloth), box([.3, .42, .13], [0, .21, .44], legs, cloth)] : [box([.32, .88, .2], [0, .44, 0], skirt ?? legs, cloth)];
  return stage([...lower, body, head], [lower[0], body, head]);
}

// Dots on the glass keep people from walking into it.
const glass = () => panes([[[-1.9, -2.08], [-.03, -2.08]], [[.03, -2.08], [1.9, -2.08]]].flatMap(([a, b]) => [[a, b, .37, 2.11, .20],
  ...[1.12, 1.42].flatMap(y => Array.from({ length: 13 }, (_, dot) => a[0] + .12 + dot * .13).map(x => [[x, -2.07], [x + .055, -2.07], y, y + .055, .9]))]));

// 정류장은 지도 조각마다 같은 모형을 쓴다. 쉼터 하나가 정점 18,237개라 달리면서 빚으면 24ms까지 멈춘다.
const shelters = styles.map(style => shaped(() => shelter(style).build())), pole = shaped(() => signPole().build());
const furnitures = [0, 1, 2].map(kind => shaped(() => furniture(kind).build()));
const glassModel = shaped(glass), paved = roofed => roofed ? [10.4, .3] : [4.6, -2.2];
const footing = roofed => {
  const [long, middle] = paved(roofed);
  return new Parts().box([long, .34, 2.75], [middle, -.16, -1.43], '#8e877c', { soft: .02, rough: .9 }).box([long, .4, .16], [middle, -.155, 0], '#b0aca1', { soft: .03, rough: .85 }).build();
};
const footings = { true: shaped(() => footing(true)), false: shaped(() => footing(false)) };
const footingFar = roofed => { const [long, middle] = paved(roofed), slab = box([long, .38, 2.83], [middle, -.175, -1.39], '#918a7f', { rough: .9 }); return stage([slab], [slab]); };
const wearing = actors.map((look, index) => ({ ...dress(index * 3 + 1), ...look })), people = wearing.map(look => shaped(() => { const parts = new Parts(); addPerson(parts, [0, 0, 0], 0, look); return parts.build(); })), peopleFar = wearing.map(personFar);
/** 전투 로딩 화면에서 미리 빚을 모형. */
export const busStopModels = [...shelters, pole, ...furnitures, footings.true, footings.false, ...people, glassModel];

const plate = () => new THREE.PlaneGeometry(1, 1);
/** 재질 이름마다 그 재질을 쓰는 모형 하나. 모형을 만들기 전에 셰이더를 준비할 때 쓴다. */
export const stopShapes = [['Bus stops', footings.false], ['Shelter glass', glassModel], ['Bus stop names', plate], ['Wall letters', plate]];

/** Every recorded bus stop with its name, and its number where the national record gives it. The shelter, the furniture and the people are drawn. */
export const assembleBusStops = (...given) => drain(busStopSteps(...given));

/** 정류장 수십 곳의 자리와 이름판을 한 프레임에 만들면 10ms를 넘는다. 달리는 동안 들어오는 조각은 단계마다 멈춘다. */
export function* busStopSteps(group, stops, ground, { solid, clear, sheet, prints, unlit, tactile, pictures: { shared, bands, plates } }) {
  // A tile of fields may have no stop.
  if (!stops.length) return;
  const places = new Map(stops.map(stop => [stop, seat(stop, ground, { across: 1.2 })])), poles = new Map(stops.map(stop => [stop, stop.roofed ? places.get(stop) : places.get(stop).clone().multiply(new THREE.Matrix4().makeTranslation(-signAt[0], 0, 0))]));
  yield;
  const pick = (test, from = places) => stops.filter(test).map(stop => from.get(stop)), plain = { cast: false };
  const put = (make, matrices, far) => crowd(group, make, solid, matrices, { far });
  styles.forEach((_, index) => put(shelters[index], pick(stop => stop.roofed && stop.seed % 2 === index), shelterFar[index]));
  put(pole, pick(() => true, poles), poleFar);
  for (const kind of [0, 1, 2]) put(furnitures[kind], pick(stop => stop.roofed && (stop.seed >> 1) % 3 === kind), furnitureFar[kind]);
  // A stop without a paved footway brings its own.
  for (const roofed of [true, false]) {
    put(footings[roofed], pick(stop => !stop.paved && stop.roofed === roofed, roofed ? places : poles), footingFar(roofed));
  }
  const crowds = actors.map(() => []), way = new THREE.Matrix4();
  for (const stop of stops) for (const [actor, [x, z, turn]] of waiting(stop.seed, stop.roofed)) crowds[actor].push(poles.get(stop).clone().multiply(way.makeRotationY(turn).setPosition(x, 0, z)));
  actors.forEach((_, index) => put(people[index], crowds[index], peopleFar[index]));
  crowd(group, glassModel, clear, pick(stop => stop.roofed), plain);

  yield;
  const across = [0, 1], back = [0, -1], both = (x, thick, rest) => [{ ...rest, at: [x - thick, ...rest.at], run: across }, { ...rest, at: [x + thick, ...rest.at], run: back }];
  const inside = [...both(-1.42, .057, { at: [2.11, -1.22], size: [.92, .43], box: shared.screen }), ...both(1.97, .082, { at: [1.18, -1.58], size: [.98, 1.6], box: shared.poster }), { at: [-1.06, 1.36, -1.985], run: [1, 0], size: [.66, .95], box: shared.routes }];
  crowd(group, () => sheet.quads(both(signAt[0], .025, { at: [1.52, signAt[1] - .33], size: [.48, .69], box: shared.routes })), prints, pick(() => true, poles), plain);
  crowd(group, () => sheet.quads(inside), prints, pick(stop => stop.roofed), plain);
  const lane = (from, count) => () => sheet.quads(Array.from({ length: count }, (_, step) => ({ at: [from + step * .3, .025, -.98], run: [1, 0], size: [.3, .3], box: step < 2 ? tactile.dots : tactile.bars, flat: true })));
  crowd(group, lane(-3.4, 22), unlit, pick(stop => stop.roofed), plain);
  crowd(group, lane(-3.4, 5), unlit, pick(stop => !stop.roofed, poles), plain);
  const plated = [];
  for (let index = 0; index < stops.length; index++) {
    if (index && index % 8 === 0) yield;
    const stop = stops[index];
    plated.push(
      sheet.quads(both(signAt[0], .025, { at: [2.42, signAt[1] - .36], size: [.57, .75], box: plates[index] })).applyMatrix4(poles.get(stop)),
      ...(stop.roofed ? [sheet.quads([{ at: [0, 2.50, -.547], run: [1, 0], size: [4.02, .34], box: bands[index] }, ...both(0, 2.157, { at: [2.50, -1.15], size: [1.1, .093], box: bands[index] })]).applyMatrix4(places.get(stop))] : []),
    );
  }
  yield;
  const names = mergeGeometries(plated);
  if (names) {
    const mesh = new THREE.Mesh(names, prints);
    mesh.name = prints.name;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}

/** The colour of the band that carries a stop's name. */
export const bandOf = stop => styles[stop.seed % 2].band;

// The same sheared seat carries the two printed faces on a hill. Its Y row
// gives the height at the plate, which can be 3.05 m from the shelter centre.
function plateSubject(stop, ground, stops) {
  const { name, number, point, origin, toRoad, roofed } = stop;
  const x = roofed ? signAt[0] : 0, m = ground && seat(stop, ground, { across: 1.2 }).elements;
  // A neighbouring plate or the full depth of a shelter can cross the view
  // even when its centre post is outside it.
  const obstacles = stops.filter(other => other !== stop && Math.hypot(other.point[0] - point[0], other.point[1] - point[1]) < 16);
  const at = (z, y) => [x, z, y + (m ? m[1] * x + m[9] * z : 0)];
  return {
    kind: '버스정류장', name, number, origin, point, toRoad, floor: m?.[13], small: true, narrow: 1, reach: 14, sun: 34,
    // The plate faces along the pavement, 90 degrees from the road normal.
    least: 66, ideal: 86, wide: 90, target: at(-.88, 2.42),
    shown: [-1.18, -.58].flatMap(out => [2.02, 2.82].map(up => at(out, up))),
    away: [6.2, 7, 8], up: [1.65, 1.8, 2], zoom: 3.65, sign: true, obstacles, openSide: roofed ? -1 : undefined,
  };
}

export const stopSubjects = (stops, dense = false, ground) => stops.map(stop => {
  if (dense) return plateSubject(stop, ground, stops);
  const { name, number, point, toRoad, roofed, seed } = stop;
  return {
    kind: '버스정류장', name, number, point, toRoad, small: true, narrow: 1.12, reach: 14, sun: 34, least: 26, ideal: 34 + (seed >> 3) % 5 * 5, wide: roofed ? 60 : 74,
    target: roofed ? [-.75, -1.1, 1.55] : [.6, -.8, 1.75], shown: roofed ? [[-3.05, -.8, 2.4], [0, -.6, 2.4], [1.6, -1.2, .9]] : [[0, -.8, 2.4], [0, -.8, 1.4]],
    away: (roofed ? [7.2, 8.4, 10] : [5.2, 6.4, 8]).map(away => away * (1 + (seed >> 6) % 4 * .05)), up: [1.7, 2.1 + (seed >> 5) % 3 * .5, 3.6],
  };
});

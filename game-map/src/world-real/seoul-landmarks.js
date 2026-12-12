// 정본: [촬영 지점의 모습](../../../design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습)
import * as THREE from 'three';
import { shotsIn } from '../mapped/shots.js';
import { epsg5186 } from '../mapped/tile-index.js';
import { frameOf } from '../mapped/frame.js';
import { scenePoint } from '../mapped/live-places.js';
import { Parts } from './parts.js';
import { assembleBongeunsa, bongeunsaKind, bongeunsaPlan, bongeunsaShells, jinyeomun, jinyeomunPlaque, mireuk } from './bongeunsa.js';
import { hanokFrame, hanokRoof } from './hanok.js';
import { assembleDdp, ddpPlan } from './ddp.js';
import { assembleGangnamBuildings, civicKind, civicPlan, dosanGrave, dosanStatue } from './gangnam-landmarks.js';
import { drawHongdaeFixture, hongdaeFixtureKind, hongdaeFixturePlan, hongdaeGateKind } from './hongdae-landmarks.js';
import { drawSamseongFixture, samseongKind, samseongPlan } from './samseong-landmarks.js';
import { addPerson } from './people.js';
import { crowd, dress } from './scenery.js';
import { write } from './print-sheet.js';
import { assembleJongnoBuildings, drawJongnoFixture, jongnoBuildingKind, jongnoFigure, jongnoFixtureKind, jongnoFraming, jongnoKinds, jongnoPlans } from './jongno/landmarks.js';

// Landmarks of Seoul's regions that have a model of their own: where they stand comes from geodata/cities/seoul/landmarks.json
// (OpenStreetMap and published coordinates). See TERRAIN-DATA-CANON for sources and display sizes.
export const kinds = ['팔각정', '봉수대', '케이블카', '동상', '성당', '조형물', '구역사', '비석', '시장문', '거리입구', civicKind, '묘소', '디디피', hongdaeGateKind, hongdaeFixtureKind, bongeunsaKind, samseongKind];
const red = '#7b2f22', green = '#2c6a58', tile = '#3d4144', granite = ['#b9b4a8', '#aea99d', '#c3beb2'], bronze = '#5c4a32', dull = { rough: .9 };
// 남산 케이블카, OpenStreetMap way 61855801 (aerialway=cable_car): its lower and upper stations.
const cable = [[126.9840462, 37.5565905], [126.9872924, 37.5523732]];
// OSM w78503333 and w26658460: points along the street, ordered toward the entrance.
const entranceRoads = {
  '남대문시장 1번 출입구': [[126.9765574, 37.560026], [126.975967, 37.5599335]],
  남인사마당: [[126.9871718, 37.5714413], [126.9874249, 37.571179]],
  북인사마당: [[126.9834422, 37.575289], [126.9830871, 37.5754855]],
};
const entranceKind = kind => kind === '시장문' || kind === '거리입구';
const gateFace = '#343939', stoneFace = '#aea69a';
const dosanFigure = '도산 안창호 선생상';
// The final stretches of the OSM paths w608019617 and w608019615, toward the plaza and park entrance.
const dosanFronts = {
  [dosanFigure]: [[127.0354304, 37.5244566], [127.0356112, 37.5240802]],
  '안창호와 이혜련 묘소': [[127.0347423, 37.5247441], [127.0348601, 37.5244944]],
};
const localPoint = ({ anchor: [ox, oz] }) => (lon, lat) => {
  const [e, n] = epsg5186(lon, lat);
  return [e - 210240 - ox, 551040 - n - oz];
};

export function seoulPlans(data, ground) {
  const local = localPoint(data.manifest);
  return [...jongnoPlans(data, ground, local), ...shotsIn(data.manifest).filter(({ kind }) => kinds.includes(kind)).map(({ kind, name, thing, point: [x, z] }) => {
    const plan = { kind, name, thing, point: [x, z], floor: ground(x, z) };
    if (kind === bongeunsaKind) {
      const temple = bongeunsaPlan(plan, (lon, lat) => scenePoint(data.manifest, lon, lat), ground);
      return temple && { ...temple, shells: bongeunsaShells(temple, data.structures.buildings) };
    }
    if (kind === civicKind || kind === hongdaeGateKind) return civicPlan(plan, data.structures.buildings);
    if (kind === hongdaeFixtureKind) return hongdaeFixturePlan(plan, local, ground);
    if (kind === samseongKind) return samseongPlan(plan, local, ground, data.structures.buildings);
    if (kind === '디디피') return ddpPlan(plan, data.structures.buildings);
    if (Object.hasOwn(dosanFronts, name)) {
      const [[ax, az], [bx, bz]] = dosanFronts[name].map(([lon, lat]) => local(lon, lat));
      const ex = bx - ax, ez = bz - az, run = Math.hypot(ex, ez);
      plan.axis = [ex / run, ez / run];
    }
    if (entranceKind(kind)) {
      const [[ax, az], [bx, bz]] = entranceRoads[name].map(([lon, lat]) => local(lon, lat));
      const length = Math.hypot(bx - ax, bz - az), axis = [(bx - ax) / length, (bz - az) / length];
      // The south marker stands beside the street and faces across it.
      plan.axis = name === '남인사마당' ? [-axis[1], axis[0]] : axis;
    }
    if (kind === '성당' || kind === '구역사') {
      // The cathedral stands on its recorded outline: its nave along the outline's long side, the tower at its lower end.
      const own = data.structures.buildings.filter(item => item.ring).map(item => [Math.hypot(item.point[0] - x, item.point[1] - z), item]).sort((a, b) => a[0] - b[0])[0]?.[1];
      if (own) {
        const frame = frameOf(own.ring), [ux, uz] = frame.u, end = side => ground(frame.x + ux * frame.long * side, frame.z + uz * frame.long * side);
        Object.assign(plan, { point: [frame.x, frame.z], long: frame.long, wide: frame.wide, axis: end(1) < end(-1) ? [-ux, -uz] : [ux, uz], floor: Math.min(end(1), end(-1)) });
      }
    }
    if (kind === '케이블카') {
      const [[ax, az], [bx, bz]] = cable.map(([lon, lat]) => local(lon, lat));
      // The cable leaves the stations' roofs and clears the slope between them by at least 12 m: where the ground rises above that
      // line the lower end is set higher, as the real line hangs from a tower on the lower station.
      let low = ground(ax, az) + 12, high = ground(bx, bz) + 14;
      for (let step = 1; step < 20; step++) {
        const t = step / 20, need = ground(ax + (bx - ax) * t, az + (bz - az) * t) + 12, line = low + (high - low) * t;
        if (need > line) low += (need - line) / (1 - t);
      }
      Object.assign(plan, { ends: [[ax, low, az], [bx, high, bz]] });
    }
    return plan;
  })].filter(Boolean);
}

/** The buildings recorded where a landmark stands (팔각정's shelter outline): the model takes their place. */
export function standsIn(plans, buildings) {
  const inside = (ring, x, z) => { let hit = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, zi] = ring[i], [xj, zj] = ring[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) hit = !hit; } return hit; };
  // A ring's nearest edge: an outline drawn over an underground hall (세종이야기 under 세종대왕상) ends a step from the statue.
  const edge = (ring, x, z) => Math.min(...ring.slice(1).map(([bx, bz], at) => { const [ax, az] = ring[at], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); }));
  return plans.flatMap(({ kind, name, point: [x, z], shells, removed }) => {
    if (kind === samseongKind || jongnoKinds.includes(kind)) return removed ?? [];
    if (shells) return shells.map(item => item.id);
    if (kind === '케이블카' || kind === hongdaeFixtureKind || entranceKind(kind) || Object.hasOwn(dosanFronts, name)) return [];
    return buildings.filter(item => item.ring && (inside(item.ring, x, z) || edge(item.ring, x, z) < 3)).map(item => item.id);
  });
}

/** 남산 팔각정: eight red posts on a stone floor under an eight-sided tiled roof. */
function pavilion(parts) {
  const reach = 5.2, posts = Array.from({ length: 8 }, (_, at) => [Math.cos(at * Math.PI / 4 + Math.PI / 8) * reach, Math.sin(at * Math.PI / 4 + Math.PI / 8) * reach]);
  parts.add(new THREE.CylinderGeometry(reach + 1.4, reach + 1.6, .9, 8).rotateY(Math.PI / 8), [0, .2, 0], granite[0], dull);
  for (const [x, z] of posts) parts.bar([x, .65, z], [x, 4.1, z], .2, red, { sides: 10, rough: .6 });
  parts.add(new THREE.CylinderGeometry(reach + .3, reach + .3, .45, 8, 1, true).rotateY(Math.PI / 8), [0, 3.95, 0], green, { rough: .7 });
  // The roof sags towards the eaves and turns up at the corners: rings of eight sides, each a little narrower and higher.
  const rings = [[reach + 2.2, 4.35], [reach + 1.1, 4.85], [reach - .3, 5.6], [reach - 2, 6.6], [1, 7.6], [.2, 8.1]];
  parts.skin(rings.map(([r, y]) => Array.from({ length: 33 }, (_, at) => { const angle = at / 32 * Math.PI * 2, corner = Math.abs(Math.cos(angle * 4)); return [Math.cos(angle) * r, y + (r > reach ? corner * .35 : 0), Math.sin(angle) * r]; })), tile, dull);
  parts.ball([.5, .7, .5], [0, 8.3, 0], '#3a3d3f', dull);
  for (const [index, [x, z, turn]] of [[-2, 1, .4], [1.5, -1.8, 2.1], [3, 2.5, -1]].entries()) addPerson(parts, [x, .65, z], turn, dress(index * 2 + 3));
}

/** 남산 봉수대: five beacon chimneys in a row on a stone terrace. */
function beacons(parts) {
  parts.box([16, .6, 5], [0, .2, 0], granite[1], { soft: .05, ...dull });
  for (let at = 0; at < 5; at++) {
    const x = -6.4 + at * 3.2;
    parts.add(new THREE.CylinderGeometry(.9, 1.35, 2.6, 12), [x, 1.8, 0], granite[at % 3], dull);
    parts.add(new THREE.CylinderGeometry(.62, .9, .9, 12), [x, 3.55, 0], granite[(at + 1) % 3], dull);
    parts.add(new THREE.TorusGeometry(.62, .08, 6, 16).rotateX(Math.PI / 2), [x, 4.0, 0], '#6d6a63', dull);
  }
}

/** A statue on its pedestal: 세종대왕상 seated, 이순신장군상 standing in armour with his sword. Bronze on granite. */
function statue(parts, thing, name = '') {
  const seated = thing === '좌상', metal = { rough: .42, metal: .8 }, cast = (size, at, turn) => parts.box(size, at, bronze, { soft: .08, turn, ...metal });
  const round = (top, bottom, height, at, sides = 14) => parts.add(new THREE.CylinderGeometry(top, bottom, height, sides), at, bronze, metal);
  if (seated) {
    // 세종대왕상 (2009): the king seated 6.2 m tall on a stone base 4.2 m high, facing south (+z), a book in his left hand, the right
    // hand held out open, in a dragon robe and the winged cap (익선관).
    parts.box([9, 4.2, 7], [0, 2.1, 0], granite[2], { soft: .06, ...dull });
    parts.box([9.4, .35, 7.4], [0, 4.2 - .18, 0], granite[0], { soft: .04, ...dull });
    const b = 4.2;
    cast([4.4, 1.3, 3.0], [0, b + .65, -.4]);
    cast([4.0, 3.4, .5], [0, b + 2.4, -1.85]);
    for (const side of [-1, 1]) cast([.45, 1.6, 2.6], [side * 2.15, b + 1.8, -.5]);
    // The robe over the knees falls to the base.
    round(1.25, 1.75, 1.9, [0, b + .95, .55]);
    for (const side of [-1, 1]) cast([.95, .75, 2.1], [side * .62, b + 1.75, .55], [-.08, 0, 0]);
    // Body, shoulders and arms.
    round(1.0, 1.25, 2.2, [0, b + 3.0, -.45]);
    cast([2.6, .65, 1.3], [0, b + 3.95, -.45]);
    parts.bar([-1.15, b + 3.85, -.45], [-1.05, b + 2.55, .15], .36, bronze, { sides: 10, ...metal }).bar([-1.05, b + 2.55, .15], [-.45, b + 2.4, 1.0], .32, bronze, { sides: 10, ...metal });
    cast([.95, .18, 1.25], [-.45, b + 2.5, 1.15]);
    parts.bar([1.15, b + 3.85, -.45], [1.1, b + 2.6, .2], .36, bronze, { sides: 10, ...metal }).bar([1.1, b + 2.6, .2], [1.15, b + 2.75, 1.25], .32, bronze, { sides: 10, ...metal });
    cast([.36, .55, .22], [1.15, b + 2.95, 1.42]);
    // Head and the winged cap.
    parts.ball([.95, 1.15, 1.0], [0, b + 4.75, -.35], bronze, metal);
    round(.48, .52, .55, [0, b + 5.35, -.42]);
    parts.ball([.95, .5, .9], [0, b + 5.62, -.52], bronze, metal);
    for (const side of [-1, 1]) cast([.5, .55, .06], [side * .35, b + 5.85, -.95], [0, 0, side * .25]);
  } else {
    // 이순신장군상 (1968, 6.5 m on a base of 10.5 m) and 백범 김구 상: a standing figure in a long coat or armour, facing +z.
    parts.box([5.2, 3, 5.2], [0, 1.5, 0], granite[2], { soft: .06, ...dull });
    parts.box([3, 7.5, 3], [0, 3 + 3.75, 0], granite[0], { soft: .05, ...dull });
    const b = 10.5;
    cast([1.6, .4, 1.4], [0, b + .2, 0]);
    round(.55, .95, 2.6, [0, b + 1.7, 0]);
    round(.7, .6, 1.6, [0, b + 3.75, 0]);
    cast([1.75, .5, .9], [0, b + 4.45, 0]);
    for (const side of [-1, 1]) parts.bar([side * .82, b + 4.4, 0], [side * .9, b + 2.9, .25], .24, bronze, { sides: 10, ...metal });
    parts.ball([.62, .78, .66], [0, b + 5.15, 0], bronze, metal);
    // 이순신 holds his long sword upright before him; 김구 stands in a coat with empty hands.
    if (name.includes('이순신')) parts.bar([.95, b + 2.75, .4], [.95, b + .4, .55], .07, '#3a3226', { sides: 6, rough: .4, metal: .8 });
  }
}

/** 명동대성당: a red-brick Gothic nave with a steep slate roof and buttresses, and at its front the bell tower with its spire (45 m). */
function cathedral(parts, { long = 34, wide = 14 }) {
  const brick = '#8a4a36', dark = '#6f3a2a', slate = '#3f4447', stone = '#c9c1ad', l = long, w = Math.min(wide, 15), wall = 14;
  parts.box([w * 2 - 1, wall, l * 2 - 10], [0, wall / 2, 3], brick, { soft: .1, rough: .9 });
  for (let at = -l + 7; at < l; at += 4.2) for (const side of [-1, 1]) {
    parts.box([1.2, wall - 1, 1.4], [side * (w - .2), (wall - 1) / 2, at], dark, { soft: .08, rough: .9 });
    parts.box([.12, 5.5, 1.6], [side * (w - .45), 7.5, at + 2.1], '#2f3d4d', { soft: .02, rough: .2, metal: .4, glow: .8 });
  }
  // The roof: two steep planes meeting along the ridge.
  for (const side of [-1, 1]) parts.box([w * 1.25, .35, l * 2 - 9], [side * w * .43, wall + w * .52, 3.5], slate, { turn: [0, 0, side * -.95], soft: .05, rough: .8 });
  // The tower: square to 27 m in brick and stone bands, then the spire.
  const front = -l + 3;
  parts.box([8.6, 27, 8.6], [0, 13.5, front], brick, { soft: .1, rough: .9 });
  for (const y of [6, 12, 18, 24]) parts.box([8.9, .5, 8.9], [0, y, front], stone, { soft: .05, rough: .8 });
  parts.box([2.6, 5.4, .3], [0, 2.7, front - 4.4], '#3b2c22', { soft: .05, rough: .7 });
  parts.ball([2.4, 2.4, .2], [0, 15.5, front - 4.36], '#2f3d4d', { rough: .2, metal: .4, glow: 1.2 });
  parts.add(new THREE.ConeGeometry(4.6, 18, 8).rotateY(Math.PI / 8), [0, 27 + 9, front], slate, { rough: .7 });
  parts.bar([0, 45, front], [0, 48.5, front], .12, '#c9b06a', { sides: 6, rough: .4, metal: .8 });
  parts.box([1.6, .14, .14], [0, 47.6, front], '#c9b06a', { rough: .4, metal: .8 });
  for (const side of [-1, 1]) parts.add(new THREE.ConeGeometry(.9, 6, 6), [side * 4.6, 30, front - 4.4], slate, { rough: .7 });
}

/** 문화역서울284 (옛 서울역사, 1925): two storeys of red brick with stone bands and corners, a green copper dome over the middle
 * hall with four small turrets, on the recorded outline. */
function oldStation(parts, { long = 40, wide = 22 }) {
  const brick = '#9a4f37', stone = '#d7cdb5', copper = '#4f8a78', l = Math.min(long, 46), w = Math.min(wide, 24), h = 12;
  parts.box([w * 2, h, l * 2], [0, h / 2, 0], brick, { soft: .1, rough: .9 });
  for (const y of [.6, 5.6, h - .4]) parts.box([w * 2 + .3, .7, l * 2 + .3], [0, y, 0], stone, { soft: .05, rough: .8 });
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) parts.box([2.2, h + .6, 2.2], [x * (w - .9), (h + .6) / 2, z * (l - .9)], stone, { soft: .05, rough: .8 });
  for (let at = -l + 3; at < l - 2; at += 3.2) for (const side of [-1, 1]) for (const y of [3, 8.6]) parts.box([.12, 2.6, 1.4], [side * (w + .02), y, at], '#2f3b44', { soft: .02, rough: .2, metal: .4, glow: .8 });
  parts.box([10, 6, 10], [0, h + 3, 0], brick, { soft: .1, rough: .9 });
  parts.add(new THREE.SphereGeometry(6.4, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), [0, h + 6, 0], copper, { rough: .5, metal: .4 });
  parts.bar([0, h + 12.2, 0], [0, h + 15, 0], .25, copper, { sides: 8, rough: .5, metal: .4 });
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) parts.add(new THREE.SphereGeometry(1.6, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), [x * 5.2, h + 6, z * 5.2], copper, { rough: .5, metal: .4 });
}

/** 청계광장의 스프링(Claes Oldenburg, 20 m): a coiled cone of blue and red bands. */
function spring(parts) {
  parts.box([6, .6, 6], [0, .3, 0], '#9aa1a4', { soft: .05, rough: .6 });
  const turns = 9, points = 180;
  for (let at = 0; at < points; at++) {
    const a = at / points, b = (at + 1) / points, ring = t => [Math.cos(t * turns * Math.PI * 2) * (3.6 - t * 2.6), .6 + t * 19.4, Math.sin(t * turns * Math.PI * 2) * (3.6 - t * 2.6)];
    parts.bar(ring(a), ring(b), .32, at % 2 ? '#2a4f9c' : '#c23a2e', { sides: 8, rough: .35, metal: .3 });
  }
}

/** 안중근의사기념관 앞 유묵비: a dark granite slab 2.4 m tall on a low plinth, the calligraphy cut in a pale panel on its face. */
function stele(parts) {
  parts.box([1.9, .45, 1.1], [0, .225, 0], '#a9a49a', { soft: .04, rough: .85 });
  parts.box([1.3, 2.4, .38], [0, .45 + 1.2, 0], '#3b3d3f', { soft: .03, rough: .35 });
  parts.box([.9, 1.7, .02], [0, .45 + 1.25, .2], '#8c8f8e', { rough: .6 });
  for (let row = 0; row < 4; row++) parts.box([.1, 1.4, .025], [-.3 + row * .2, .45 + 1.25, .205], '#26282a', { rough: .5 });
}

function marketGate(parts) {
  const frame = '#383d3d', trim = '#9c7950', metal = { rough: .56, metal: .48 };
  for (const x of [-3.65, 3.65]) {
    parts.box([.7, .22, .78], [x, .11, 0], '#77746f', { soft: .05 });
    parts.box([.49, 4.6, .55], [x, 2.43, 0], frame, metal);
    parts.box([.055, 4.2, .022], [x, 2.43, .279], trim, metal);
  }
  parts.box([8, .98, .66], [0, 4.71, 0], frame, { ...metal, soft: .06 });
  parts.box([7.6, .66, .04], [0, 4.71, .34], gateFace);
  for (const y of [4.29, 5.13]) parts.box([7.9, .055, .035], [0, y, .35], trim, metal);
}

function southMarker(parts) {
  parts.box([.55, .51, .4], [0, .255, 0], '#878076', { ...dull, soft: .04 });
  parts.box([.53, .13, .4], [0, .51, 0], stoneFace, { ...dull, soft: .022, turn: [.16, 0, 0] });
}

function northBrush(parts) {
  const ink = '#242626', handle = '#332e2a', cast = { rough: .45, metal: .46 };
  parts.bar([0, -.09, 0], [0, .13, 0], 3.5, '#a7a49a', { sides: 48, ...dull });
  const stroke = new THREE.RingGeometry(2.74, 3.5, 56, 1, .55, Math.PI * 1.8).rotateX(-Math.PI / 2);
  parts.add(stroke, [0, .134, 0], ink, { rough: .64 });
  const tuft = new THREE.LatheGeometry([
    new THREE.Vector2(.035, 0), new THREE.Vector2(.18, .24), new THREE.Vector2(.33, .65),
    new THREE.Vector2(.38, 1.05), new THREE.Vector2(.29, 1.57), new THREE.Vector2(.18, 1.85),
  ], 26);
  const positions = tuft.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const bend = 1 - positions.getY(i) / 1.85;
    positions.setX(i, positions.getX(i) + .76 * bend * bend);
  }
  tuft.computeVertexNormals();
  parts.add(tuft, [2, .14, -.25], ink, cast);
  parts.bar([2, 1.92, -.25], [1.6, 6.9, -.65], .18, handle, { ...cast, end: .15, sides: 18 });
  parts.ball([.3, .2, .3], [1.6, 6.9, -.65], handle, cast);
}

export function seoulPrints(sheet, plans) {
  const boxes = new Map();
  for (const plan of plans) {
    if (plan.kind === bongeunsaKind && plan.thing === jinyeomun) {
      const box = sheet.add(285, 78, (ctx, width, height) => {
        ctx.fillStyle = '#181c1a';
        ctx.fillRect(0, 0, width, height);
        write(ctx, '寺 恩 奉', [12, 5, width - 24, height - 10], '#f6eddc', 700);
      });
      boxes.set(plan, { ...jinyeomunPlaque(plan.wide), box });
    } else if (plan.kind === '시장문') {
      const box = sheet.add(608, 52, (ctx, width, height) => {
        ctx.fillStyle = gateFace;
        ctx.fillRect(0, 0, width, height);
        write(ctx, '남대문시장', [75, 2, 458, 45], '#f9efdb');
        write(ctx, `${plan.thing} GATE`, [8, 6, 105, 39], '#fff1d3');
      });
      boxes.set(plan, { at: [0, 4.71, .362], size: [7.6, .65], box });
    } else if (plan.thing === '박자혜 산파 터') {
      const box = sheet.add(128, 64, (ctx, width, height) => {
        ctx.fillStyle = stoneFace;
        ctx.fillRect(0, 0, width, height);
        write(ctx, plan.thing, [4, 3, 120, 56], '#282723');
      });
      boxes.set(plan, { at: [0, .577, .01], size: [.48, .24], box, flat: true });
    }
  }
  return boxes;
}

/** Cars on the cable between the stations. */
function cableCar(parts, [a, b], floor) {
  parts.bar(a.map((v, i) => v - [0, floor, 0][i]), b.map((v, i) => v - [0, floor, 0][i]), .04, '#2b2e30', { sides: 4 });
  for (const part of [.3, .68]) {
    const [x, y, z] = a.map((v, i) => v + (b[i] - v) * part - [0, floor, 0][i]);
    // The grip on the cable, the hanger arm and the car: 48 people, red or yellow, glazed all round above the waist, a rounded roof.
    parts.box([1.4, .45, .5], [x, y - .2, z], '#3a3d40', { soft: .08, rough: .5, metal: .6 });
    parts.bar([x, y - .4, z], [x, y - 2.5, z], .09, '#3a3d40', { sides: 8, rough: .5, metal: .6 });
    const colour = part < .5 ? '#c8322b' : '#e3a92b';
    parts.box([3.6, 1.2, 2.7], [x, y - 4.65, z], colour, { soft: .35, rough: .4, metal: .2 });
    parts.box([3.62, 1.1, 2.72], [x, y - 3.5, z], '#33505c', { soft: .25, rough: .08, metal: .5 });
    for (const along of [-1.2, -.4, .4, 1.2]) parts.box([.1, 1.1, 2.76], [x + along, y - 3.5, z], colour, { rough: .4, metal: .2 });
    parts.ball([3.7, .7, 2.8], [x, y - 2.95, z], colour, { rough: .4, metal: .2 });
  }
}

export function civicLandmarks(plans) {
  return plans.filter(({ shells }) => shells);
}

export function assembleSeoulBuildings(group, plans, manifest, ground, material) {
  const gangnam = plans.filter(({ kind }) => kind === civicKind || kind === hongdaeGateKind);
  if (gangnam.length) assembleGangnamBuildings(group, gangnam, ground, localPoint(manifest), material);
  for (const plan of plans) if (plan.kind === '디디피') assembleDdp(group, plan, ground, material);
  for (const plan of plans) if (plan.kind === bongeunsaKind) assembleBongeunsa(group, plan, material, hanokRoof, hanokFrame);
  const jongno = plans.filter(({ kind }) => kind === jongnoBuildingKind);
  if (jongno.length) assembleJongnoBuildings(group, jongno, ground, material);
}

export function assembleSeoul(group, plans, ground, { solid, sheet, unlit, seoulBoards }) {
  for (const plan of plans) {
    const board = seoulBoards?.get(plan);
    if (plan.shells && !board) continue;
    const [x, z] = plan.point, range = plan.kind === '케이블카' || plan.kind === samseongKind && plan.thing === 'GBC' ? [0, 3000] : [0, 900];
    // A model with an axis turns its local front (+z) along it.
    const matrix = [plan.axis ? new THREE.Matrix4().makeRotationY(Math.atan2(plan.axis[0], plan.axis[1])).setPosition(x, plan.floor, z) : new THREE.Matrix4().makeTranslation(x, plan.floor, z)];
    if (!plan.shells) crowd(group, () => {
      const parts = new Parts();
      if (plan.kind === '팔각정') pavilion(parts);
      else if (plan.kind === '봉수대') beacons(parts);
      else if (plan.name === dosanFigure) dosanStatue(parts);
      else if (plan.kind === jongnoFixtureKind) drawJongnoFixture(parts, plan);
      else if (jongnoFigure(plan.name)) jongnoFigure(plan.name)(parts);
      else if (plan.kind === '동상') statue(parts, plan.thing, plan.name);
      else if (plan.kind === '묘소') dosanGrave(parts);
      else if (plan.kind === '성당') cathedral(parts, plan);
      else if (plan.kind === '조형물') spring(parts);
      else if (plan.kind === '비석') stele(parts);
      else if (plan.kind === '구역사') oldStation(parts, plan);
      else if (plan.kind === '시장문') marketGate(parts);
      else if (plan.kind === hongdaeFixtureKind) drawHongdaeFixture(parts, plan);
      else if (plan.kind === samseongKind) drawSamseongFixture(parts, plan);
      else if (plan.thing === '박자혜 산파 터') southMarker(parts);
      else if (plan.kind === '거리입구') northBrush(parts);
      else cableCar(parts, plan.ends.map(([ex, ey, ez]) => [ex - x, ey, ez - z]), plan.floor);
      return parts.build();
    }, solid, matrix, { range });
    if (board) {
      const sign = () => {
        const quad = sheet.quads([{ ...board, run: [1, 0] }]);
        if (board.flat) quad.translate(0, -.577, 0).rotateX(.16).translate(0, .579, 0);
        return quad;
      };
      crowd(group, sign, unlit, matrix, { range: [0, 180], cast: false });
    }
  }
}

// How far a camera stands from each: the cathedral's spire stands 45 m, the cable runs 550 m.
const framing = {
  말춤: { target: [0, 2.4, 0], shown: [[0, 5.3, 0], [-4.15, .2, 0], [4.15, .2, 0]], away: [10, 13, 17], up: [2, 3, 4] },
  밀레니엄: { target: [0, .4, 0], shown: [[0, 1.7, 0], [-12, .1, 0], [12, .1, 0]], away: [19, 25, 34], up: [5, 8, 12] },
  GBC: { reach: 180, ideal: 220, wide: 430, target: [0, 2, 0], shown: [[0, 24, 0], [-110, 3, 0], [110, 3, 0]], away: [170, 220, 270], up: [35, 55, 85] },
  [jinyeomun]: { target: [0, 0, 4.8], shown: [[0, 0, 9.3], [-8.5, 4, 4], [8.5, 4, 4]], away: [23, 30, 38], up: [1.8, 3.4, 5] },
  [mireuk]: { reach: 58, ideal: 42, wide: 84, target: [0, 0, 11], shown: [[0, 0, 23], [-4.4, 1, 1.2], [4.4, 1, 1.2]], away: [34, 42, 52], up: [2, 4, 7] },
  [bongeunsaKind]: { target: [0, 0, 4], shown: [[0, 0, 9], [-8, 2, 3], [8, 2, 3]], away: [22, 29, 35], up: [2, 4, 6] },
  [hongdaeGateKind]: { reach: 85, ideal: 100, wide: 160, target: [0, 23, 0], shown: [[0, 56, 0], [-26, 14, 0], [26, 15, 0]], away: [80, 100, 125], up: [8, 14, 22] },
  [hongdaeFixtureKind]: { small: true, reach: 12, ideal: 5, wide: 12, target: [0, .45, 0], shown: [[0, .78, 0], [-.82, .46, 0], [.82, .46, 0]], away: [3.5, 5, 6.5], up: [1.3, 1.7, 2.4] },
  디디피: { reach: 180, ideal: 220, wide: 380, target: [0, 10, 0], shown: [[0, 20, -130], [-90, 8, 100], [90, 8, 80]], away: [160, 210, 260], up: [18, 44, 75] },
  [civicKind]: { target: [0, 7, 0], shown: [[0, 15, 0], [-15, 5, 0], [15, 5, 0]], away: [42, 55, 70], up: [6, 10, 16] },
  묘소: { target: [0, .7, 0], shown: [[0, 1.5, 0], [-2.85, 1.6, .95], [2.5, .1, 0]], away: [8, 11, 14], up: [2, 3, 4] },
  성당: { target: [0, 18, 0], shown: [[0, 45, 0], [-12, 10, 0], [12, 10, 0]], away: [70, 85, 100], up: [8, 14, 22] },
  구역사: { target: [0, 10, 0], shown: [[0, 26, 0], [-30, 8, 0], [30, 8, 0]], away: [70, 85, 100], up: [8, 12, 18] },
  케이블카: { target: [0, 20, 0], shown: [[0, 30, 0], [-60, 20, 0], [60, 20, 0]], away: [90, 110, 140], up: [15, 25, 40] },
  시장문: { target: [0, 0, 2.6], shown: [[0, 0, 5.2], [-3.7, 0, 1], [3.7, 0, 1]], away: [11, 15, 19], up: [1.8, 2.6, 4] },
  '박자혜 산파 터': { small: true, target: [0, 0, .38], shown: [[0, 0, .58], [-.25, 0, .3], [.25, 0, .3]], away: [2.3, 3.1, 4], up: [1.1, 1.5, 1.8] },
  '일획을 긋다': { target: [0, 0, 3], shown: [[1.6, -.65, 7], [2.7, -.25, .2], [-3, 0, .14]], away: [11, 14, 17], up: [1.8, 2.6, 4] },
};
export const seoulSubjects = plans => plans.map(({ name, point, kind, thing, axis }) => ({ ...seoulSubject({ name, point, kind, thing, axis }), ...jongnoFraming({ kind, thing, name }) }));
const seoulSubject = ({ name, point, kind, thing, axis }) => ({
  name, point, toRoad: kind === samseongKind || jongnoKinds.includes(kind) ? axis ?? [0, 1] : entranceKind(kind) || kind === civicKind || kind === hongdaeGateKind || kind === hongdaeFixtureKind || kind === bongeunsaKind || Object.hasOwn(dosanFronts, name) ? axis : [0, 1], reach: 40, sun: 30, ideal: kind === '동상' ? 26 : 22, wide: 60, target: [0, 4, 0], shown: [[0, 6, 0], [-5, 3, 0], [5, 3, 0]], away: [16, 19, 24], up: [2, 3, 5], narrow: 1.3,
  ...(kind === samseongKind ? framing[thing] : kind === bongeunsaKind ? framing[thing] ?? framing[kind] : framing[kind === '거리입구' ? thing : kind]),
});

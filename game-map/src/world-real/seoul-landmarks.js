// 정본: [촬영 지점의 모습](../../../design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습)
import * as THREE from 'three';
import { shotsIn } from '../mapped/shots.js';
import { epsg5186 } from '../mapped/tile-index.js';
import { frameOf } from '../mapped/frame.js';
import { Parts } from './parts.js';
import { addPerson } from './people.js';
import { crowd, dress } from './scenery.js';

// Landmarks of Seoul's regions that have a model of their own: where they stand comes from geodata/cities/seoul/landmarks.json
// (OpenStreetMap outlines and recorded points). Sizes are display values from photographs (TERRAIN-DATA-CANON 자료값과 표현값).
export const kinds = ['팔각정', '봉수대', '케이블카', '동상', '성당', '조형물', '구역사', '비석'];
const red = '#7b2f22', green = '#2c6a58', tile = '#3d4144', granite = ['#b9b4a8', '#aea99d', '#c3beb2'], bronze = '#5c4a32', dull = { rough: .9 };
// 남산 케이블카, OpenStreetMap way 61855801 (aerialway=cable_car): its lower and upper stations.
const cable = [[126.9840462, 37.5565905], [126.9872924, 37.5523732]];

export function seoulPlans(data, ground) {
  const [ox, oz] = data.manifest.anchor, local = (lon, lat) => { const [e, n] = epsg5186(lon, lat); return [e - 210240 - ox, 551040 - n - oz]; };
  return shotsIn(data.manifest).filter(({ kind }) => kinds.includes(kind)).map(({ kind, name, thing, point: [x, z] }) => {
    const plan = { kind, name, thing, point: [x, z], floor: ground(x, z) };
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
  });
}

/** The buildings recorded where a landmark stands (팔각정's shelter outline): the model takes their place. */
export function standsIn(plans, buildings) {
  const inside = (ring, x, z) => { let hit = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, zi] = ring[i], [xj, zj] = ring[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) hit = !hit; } return hit; };
  // A ring's nearest edge: an outline drawn over an underground hall (세종이야기 under 세종대왕상) ends a step from the statue.
  const edge = (ring, x, z) => Math.min(...ring.slice(1).map(([bx, bz], at) => { const [ax, az] = ring[at], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); }));
  return plans.filter(({ kind }) => kind !== '케이블카').flatMap(({ point: [x, z] }) => buildings.filter(item => item.ring && (inside(item.ring, x, z) || edge(item.ring, x, z) < 3)).map(item => item.id));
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
function statue(parts, thing) {
  const seated = thing === '좌상', base = seated ? 4.2 : 10.5;
  parts.box([seated ? 9 : 5.2, seated ? 4.2 : 3, seated ? 7 : 5.2], [0, (seated ? 4.2 : 3) / 2, 0], granite[2], { soft: .06, ...dull });
  if (!seated) parts.box([3, 7.5, 3], [0, 3 + 3.75, 0], granite[0], { soft: .05, ...dull });
  const s = seated ? 2.6 : 2.4;
  if (seated) {
    parts.box([2.4 * s / 2, .5 * s, 1.8 * s / 2], [0, base + .25 * s, 0], bronze, { rough: .45, metal: .8 });
    parts.box([1.1 * s / 2, 1.2 * s / 2, 1 * s / 2], [0, base + .55 * s + .3 * s, -.1 * s], bronze, { rough: .45, metal: .8 });
    parts.box([1.3 * s / 2, .35 * s, .9 * s / 2], [0, base + .5 * s, .25 * s], bronze, { rough: .45, metal: .8 });
    parts.ball([.4 * s, .45 * s, .4 * s], [0, base + 1.35 * s, -.1 * s], bronze, { rough: .45, metal: .8 });
    parts.box([.55 * s, .15 * s, .55 * s], [0, base + 1.62 * s, -.1 * s], bronze, { rough: .45, metal: .8 });
  } else {
    for (const side of [-.18, .18]) parts.bar([side * s, base, 0], [side * s, base + .9 * s, 0], .13 * s, bronze, { sides: 8, rough: .45, metal: .8 });
    parts.add(new THREE.CylinderGeometry(.3 * s, .38 * s, .9 * s, 10), [0, base + 1.35 * s, 0], bronze, { rough: .45, metal: .8 });
    parts.ball([.3 * s, .34 * s, .3 * s], [0, base + 2.0 * s, 0], bronze, { rough: .45, metal: .8 });
    parts.bar([.22 * s, base + .2 * s, .15 * s], [.32 * s, base + 1.6 * s, .2 * s], .035 * s, '#3a3226', { sides: 6, rough: .4, metal: .8 });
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

/** Cars on the cable between the stations. */
function cableCar(parts, [a, b], floor) {
  parts.bar(a.map((v, i) => v - [0, floor, 0][i]), b.map((v, i) => v - [0, floor, 0][i]), .04, '#2b2e30', { sides: 4 });
  for (const part of [.3, .68]) {
    const [x, y, z] = a.map((v, i) => v + (b[i] - v) * part - [0, floor, 0][i]);
    parts.bar([x, y, z], [x, y - 2.6, z], .05, '#3a3d40', { sides: 6 });
    parts.box([3.4, 2.3, 2.6], [x, y - 3.9, z], part < .5 ? '#c8322b' : '#e3a92b', { soft: .25, rough: .4, metal: .2 });
    parts.box([3.42, .9, 2.62], [x, y - 3.4, z], '#3d5560', { soft: .2, rough: .1, metal: .5 });
  }
}

export function assembleSeoul(group, plans, ground, { solid }) {
  for (const plan of plans) {
    const [x, z] = plan.point, range = plan.kind === '케이블카' ? [0, 3000] : [0, 900];
    // A model with an axis (the cathedral) turns its z along it.
    const matrix = [plan.axis ? new THREE.Matrix4().makeRotationY(Math.atan2(plan.axis[0], plan.axis[1])).setPosition(x, plan.floor, z) : new THREE.Matrix4().makeTranslation(x, plan.floor, z)];
    crowd(group, () => {
      const parts = new Parts();
      if (plan.kind === '팔각정') pavilion(parts);
      else if (plan.kind === '봉수대') beacons(parts);
      else if (plan.kind === '동상') statue(parts, plan.thing);
      else if (plan.kind === '성당') cathedral(parts, plan);
      else if (plan.kind === '조형물') spring(parts);
      else if (plan.kind === '비석') stele(parts);
      else if (plan.kind === '구역사') oldStation(parts, plan);
      else cableCar(parts, plan.ends.map(([ex, ey, ez]) => [ex - x, ey, ez - z]), plan.floor);
      return parts.build();
    }, solid, matrix, { range });
  }
}

// How far a camera stands from each: the cathedral's spire stands 45 m, the cable runs 550 m.
const framing = {
  성당: { target: [0, 18, 0], shown: [[0, 45, 0], [-12, 10, 0], [12, 10, 0]], away: [70, 85, 100], up: [8, 14, 22] },
  구역사: { target: [0, 10, 0], shown: [[0, 26, 0], [-30, 8, 0], [30, 8, 0]], away: [70, 85, 100], up: [8, 12, 18] },
  케이블카: { target: [0, 20, 0], shown: [[0, 30, 0], [-60, 20, 0], [60, 20, 0]], away: [90, 110, 140], up: [15, 25, 40] },
};
export const seoulSubjects = plans => plans.map(({ name, point, kind }) => ({
  name, point, toRoad: [0, 1], reach: 40, sun: 30, ideal: kind === '동상' ? 26 : 22, wide: 60, target: [0, 4, 0], shown: [[0, 6, 0], [-5, 3, 0], [5, 3, 0]], away: [16, 19, 24], up: [2, 3, 5], narrow: 1.3,
  ...framing[kind],
}));

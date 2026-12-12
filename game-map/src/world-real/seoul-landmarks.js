// 정본: [촬영 지점의 모습](../../../design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습)
import * as THREE from 'three';
import { shotsIn } from '../mapped/shots.js';
import { epsg5186 } from '../mapped/tile-index.js';
import { Parts } from './parts.js';
import { addPerson } from './people.js';
import { crowd, dress } from './scenery.js';

// Landmarks of Seoul's regions that have a model of their own: where they stand comes from geodata/cities/seoul/landmarks.json
// (OpenStreetMap outlines and recorded points). Sizes are display values from photographs (TERRAIN-DATA-CANON 자료값과 표현값).
export const kinds = ['팔각정', '봉수대', '케이블카', '동상'];
const red = '#7b2f22', green = '#2c6a58', tile = '#3d4144', granite = ['#b9b4a8', '#aea99d', '#c3beb2'], bronze = '#5c4a32', dull = { rough: .9 };
// 남산 케이블카, OpenStreetMap way 61855801 (aerialway=cable_car): its lower and upper stations.
const cable = [[126.9840462, 37.5565905], [126.9872924, 37.5523732]];

export function seoulPlans(data, ground) {
  const [ox, oz] = data.manifest.anchor, local = (lon, lat) => { const [e, n] = epsg5186(lon, lat); return [e - 210240 - ox, 551040 - n - oz]; };
  return shotsIn(data.manifest).filter(({ kind }) => kinds.includes(kind)).map(({ kind, name, thing, point: [x, z] }) => {
    const plan = { kind, name, thing, point: [x, z], floor: ground(x, z) };
    if (kind === '케이블카') {
      const [[ax, az], [bx, bz]] = cable.map(([lon, lat]) => local(lon, lat));
      Object.assign(plan, { ends: [[ax, ground(ax, az) + 9, az], [bx, ground(bx, bz) + 11, bz]] });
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
    const [x, z] = plan.point, matrix = [new THREE.Matrix4().makeTranslation(x, plan.floor, z)], range = plan.kind === '케이블카' ? [0, 3000] : [0, 900];
    crowd(group, () => {
      const parts = new Parts();
      if (plan.kind === '팔각정') pavilion(parts);
      else if (plan.kind === '봉수대') beacons(parts);
      else if (plan.kind === '동상') statue(parts, plan.thing);
      else cableCar(parts, plan.ends.map(([ex, ey, ez]) => [ex - x, ey, ez - z]), plan.floor);
      return parts.build();
    }, solid, matrix, { range });
  }
}

export const seoulSubjects = plans => plans.filter(({ kind }) => kind !== '케이블카').map(({ name, point, kind }) => ({
  name, point, toRoad: [0, 1], reach: 40, sun: 30, ideal: kind === '동상' ? 26 : 22, wide: 60, target: [0, 4, 0], shown: [[0, 6, 0], [-5, 3, 0], [5, 3, 0]], away: [16, 19, 24], up: [2, 3, 5], narrow: 1.3,
}));

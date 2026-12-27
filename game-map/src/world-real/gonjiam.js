import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { shotsIn } from '../mapped/shots.js';
import { Parts } from './parts.js';
import { addPerson } from './people.js';
import { write } from './print-sheet.js';
import { crowd, dress, modelled, panes, seat } from './scenery.js';
import { gyeonggangStations } from './stations.js';

// The shapes follow two photographs: https://commons.wikimedia.org/wiki/File:Gonjiam.jpg and https://commons.wikimedia.org/wiki/File:Gonjiam_Station_Exit_1.jpg
const steel = '#3d4450', pale = '#c9cdcc', lime = '#b9c71f', panel = '#cfd6c9', painted = { rough: .45, metal: .3 };
const noise = (a, b) => { const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return value - Math.floor(value); };

/** The split rock with the juniper on it. */
export function rockPlans(data, ground) {
  const ways = data.street.roadSurfaces.flatMap(way => way.ring);
  return shotsIn(data.manifest).filter(({ kind }) => kind === '바위').map(({ name, point: [x, z] }) => {
    const [nx, nz] = ways.reduce((best, spot) => Math.hypot(spot[0] - x, spot[1] - z) < Math.hypot(best[0] - x, best[1] - z) ? spot : best), away = Math.hypot(nx - x, nz - z);
    return { name, point: [x, z], toRoad: [(nx - x) / away, (nz - z) / away], floor: ground(x, z) };
  });
}

export const gonjiamPrints = sheet => ({
  stone: sheet.add(260, 340, (ctx, width, height) => {
    ctx.fillStyle = '#24272a';
    ctx.fillRect(0, 0, width, height);
    write(ctx, '곤지암 바위', [16, 16, width - 32, 70], '#f2efe4');
    ctx.fillStyle = '#9a9c98';
    for (let line = 0; line < 14; line++) ctx.fillRect(20, 108 + line * 15, width - 40 - (line % 5 === 4 ? 90 : line * 7 % 13), 4);
  }),
  entrances: Object.fromEntries(Object.entries(gyeonggangStations).map(([name, { code, title, english, hanja }]) => [name, sheet.add(1500, 180, (ctx, width, height) => {
    ctx.fillStyle = '#2350c4';
    ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(130, 90, 66, 0, 7);
    ctx.stroke();
    write(ctx, code, [80, 44, 100, 40], '#fff');
    write(ctx, '경강선', [76, 86, 108, 48], '#fff');
    write(ctx, title, [430, 14, 360, 152], '#fff', 900);
    write(ctx, english, [810, 26, 230, 70], '#fff', 600);
    write(ctx, hanja, [810, 96, 160, 58], '#fff', 600);
    write(ctx, '출입구', [1180, 34, 150, 58], '#fff', 700);
    write(ctx, 'Entrance', [1180, 96, 150, 46], '#fff', 600);
    write(ctx, '1', [1340, 10, 130, 160], '#fff', 900);
  })])),
});

/** A block broken along flat faces. */
function block(parts, [x, y, z], size, hex, seed, tilt = 0) {
  const geometry = new THREE.IcosahedronGeometry(1, 7), { position } = geometry.attributes, at = new THREE.Vector3();
  const faces = Array.from({ length: 17 }, (_, index) => ({ way: new THREE.Vector3(noise(seed, index) - .5, noise(seed + 1, index) - .42, noise(seed + 2, index) - .5).normalize(), depth: .62 + noise(seed + 3, index) * .34 }));
  for (let index = 0; index < position.count; index++) {
    at.fromBufferAttribute(position, index).normalize();
    let reach = 1.05;
    for (const { way, depth } of faces) { const slope = at.dot(way); if (slope > .05) reach = Math.min(reach, depth / slope); }
    // Layers run through the stone.
    reach *= 1 - .028 * Math.max(0, Math.sin((at.y * 1.2 + at.x * .5) * reach * 13 + seed)) ** 3;
    position.setXYZ(index, at.x * reach * size[0] / 2, at.y * reach * size[1] / 2, at.z * reach * size[2] / 2);
  }
  parts.add(toCreasedNormals(geometry, .3), new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, seed, tilt)).setPosition(x, y, z), hex, { rough: .95 });
}

const needle = new THREE.PlaneGeometry(.10, .24), twig = new THREE.Object3D(), out = new THREE.Vector3();

/** Dense foliage on a rounded mass. Its light falls as on one body. */
function foliage(parts, [x, y, z], [w, h, d], count, seed) {
  const greens = ['#2c4a24', '#37592b', '#446a33', '#243e1f'];
  for (let at = 0; at < count; at++) {
    const rise = 1 - 2 * ((at + .5) / count), around = at * 2.39996 + seed, flat = Math.sqrt(1 - rise * rise), lump = 1 + .13 * Math.sin(around * 5 + rise * 9 + seed) + .10 * noise(at, seed);
    out.set(Math.cos(around) * flat, rise, Math.sin(around) * flat);
    twig.position.set(x + out.x * w * lump, y + out.y * h * lump, z + out.z * d * lump);
    twig.lookAt(twig.position.x + out.x + Math.sin(at * 1.7) * .7, twig.position.y + Math.cos(at * 2.3) * .35, twig.position.z + out.z + Math.sin(at * 3.1) * .7);
    twig.updateMatrix();
    parts.add(needle, twig.matrix, greens[(at + (out.x < -.2 ? 1 : 0)) % 4], { rough: .9 });
    for (let corner = 1; corner <= 4; corner++) parts.normal.splice(-3 * corner, 3, out.x, out.y * .9 + .1, out.z);
  }
}

function rock() {
  const parts = new Parts(), stone = ['#9c9284', '#8d8375', '#a89d8d', '#7f766a', '#94897c'];
  // The tall half leans back from the cleft. The tree stands in it.
  for (const [at, size, tone, seed, tilt] of [
    [[2.1, 1.6, -.3], [3.1, 5.4, 3.3], 0, 3, -.46], [[3.7, .9, .1], [3.4, 3.7, 3.0], 1, 8, -.55], [[.3, 1.0, -.1], [2.0, 3.7, 2.8], 2, 5, .16], [[1.3, .45, 1.1], [2.3, 1.8, 1.9], 4, 11, -.2], [[4.6, .4, .2], [2.4, 1.6, 2.3], 3, 14, -.2], [[2.9, .3, 1.5], [1.9, 1.2, 1.5], 2, 21, .1], [[.1, .3, 1.2], [1.5, 1.2, 1.4], 3, 25, 0],
    // The other half is lower and rounder.
    [[-3.4, .7, 0], [3.9, 2.7, 3.2], 2, 31, .12], [[-4.6, .4, .5], [2.2, 1.7, 2.3], 0, 35, .2], [[-2.4, .3, .9], [1.9, 1.3, 1.8], 1, 39, -.1],
  ]) block(parts, at, size, stone[tone], seed, tilt);
  const trunk = [[1.05, 1.4, -.1], [.85, 2.6, -.1], [1.0, 3.6, 0], [.7, 4.8, 0], [.85, 6.2, 0]];
  for (let part = 1; part < trunk.length; part++) parts.bar(trunk[part - 1], trunk[part], .30 - part * .045, '#6d5844', { sides: 9, end: .255 - part * .045, rough: .95 });
  for (const [a, b] of [[[.85, 2.8, -.1], [-.2, 4.2, .2]], [[1.0, 3.6, 0], [2.1, 5.0, .1]], [[.7, 4.8, 0], [-.3, 6.6, 0]]]) parts.bar(a, b, .12, '#6d5844', { sides: 7, end: .06, rough: .95 });
  for (const [at, size, count, seed] of [[[.8, 4.2, 0], [1.35, 1.2, 1.2], 1215, 1], [[.5, 5.6, 0], [1.25, 1.3, 1.15], 1215, 2], [[-.35, 7.0, 0], [.72, 1.25, .7], 702, 3], [[.75, 7.9, 0], [.78, 1.5, .75], 810, 4], [[2.1, 6.4, .1], [.80, 1.4, .75], 756, 5], [[1.75, 5.0, .2], [.9, .9, .9], 567, 6], [[-.4, 4.9, .3], [.8, .85, .8], 513, 7]]) foliage(parts, at, size, count, seed);
  // Props hold the tree, a low rail runs around the grass.
  parts.bar([-1.5, .05, 1.2], [.35, 4.0, .2], .045, pale, { sides: 8, ...painted }).bar([4.3, .9, 1.3], [1.5, 4.4, .2], .045, pale, { sides: 8, ...painted });
  const around = at => [Math.cos(at * Math.PI / 14) * 7.4 + .2, Math.sin(at * Math.PI / 14) * 4.1 + .2];
  for (let at = 0; at < 28; at++) {
    const [[ax, az], [bx, bz]] = [around(at), around(at + 1)], turn = [0, -Math.atan2(bz - az, bx - ax), 0], long = Math.hypot(bx - ax, bz - az) + .02;
    parts.bar([ax, 0, az], [ax, .82, az], .028, pale, { sides: 8, ...painted });
    for (const y of [.46, .80]) parts.bar([ax, y, az], [bx, y, bz], .02, pale, { sides: 6, ...painted });
    parts.box([long, .30, .22], [(ax + bx) / 2, .06, (az + bz) / 2], at % 2 ? '#b1aca0' : '#a8a296', { turn, soft: .03, rough: .9 });
  }
  parts.box([1.12, .7, .5], [-4.9, .3, 5.0], '#8d8779', { soft: .05, rough: .95 }).box([.98, 1.34, .10], [-4.9, 1.25, 5.0], '#1d2022', { soft: .02, rough: .3 });
  addPerson(parts, [-2.6, 0, 6.0], 2.9, { ...dress(5), bag: '#3b4f6e', pose: 'phone' });
  addPerson(parts, [3.9, 0, 5.9], -2.7, { ...dress(1), bag: '#7a5a3a' });
  return parts;
}

/** Entrance 1: columns, a pale ceiling, green glass and the blue sign below it. */
function entrance() {
  const parts = new Parts(), glassy = [], half = 8.2, tall = 5.0, out = 5.0;
  parts.box([half * 2 + 9, .30, out + 5], [2, -.06, (out + 5) / 2], '#bdb9b0', { soft: .02, rough: .85 });
  for (let row = 0; row < 9; row++) for (let at = 0; at < 22; at++) if ((row + at * 2) % 5 === 0) parts.box([1.08, .2, 1.04], [-9.6 + at * 1.12, -.005, .7 + row * 1.08], '#a7a49d', { soft: .001, rough: .8 });
  for (let at = 0; at < 17; at++) parts.box([.34, .2, .56], [-1.2 - Math.max(0, at - 9) * .10, .015, .9 + at * .58], '#e0b12e', { soft: .004, rough: .8 });
  // Ceiling and the pale wall beside the doors.
  parts.box([half * 2 + .6, .62, out], [0, tall + .35, out / 2], '#dfe2dc', { soft: .04, rough: .5 });
  for (let at = 0; at < 16; at++) parts.box([half * 2 + .3, .012, .02], [0, tall + .035, .2 + at * .30], '#aeb3ab', { soft: .001 });
  for (const x of [-5, -1.7, 1.7, 5]) parts.box([1.5, .02, .16], [x, tall + .03, 2.4], '#fffaf0', { glow: 4.5, rough: .5 });
  for (let row = 0; row < 4; row++) for (let at = 0; at < 5; at++) parts.box([1.46, 1.22, .08], [half + .9 + at * 1.5, .75 + row * 1.25, .12], (row + at) % 2 ? panel : '#d5dbcf', { soft: .012, rough: .6 });
  for (const x of [-half + 1.1, half - 1.1]) {
    parts.bar([x, 0, out - 1.1], [x, tall + .1, out - 1.1], .78, lime, { sides: 32, rough: .35 });
    for (const y of [1.25, 2.5, 3.75]) parts.bar([x, y, out - 1.1], [x, y + .025, out - 1.1], .785, '#e9efb0', { sides: 32 });
  }
  // Green glass with its doors, and the hall behind.
  parts.box([half * 2 - 1, tall, .06], [0, tall / 2 + .08, .12], '#5f8c7c', { rough: .8, glow: .5 }).box([half * 2 - 1.2, .05, 1.4], [0, .10, .8], '#8d8a84', { rough: .3 });
  for (const x of [-5.2, 5.6]) parts.bar([x, 0, .6], [x, tall, .6], .5, '#63b52f', { sides: 24, rough: .4, glow: .3 });
  parts.box([3.2, 1.3, .5], [-3.2, .75, .5], '#d8d6cf', { soft: .05 });
  for (let at = 0; at <= 10; at++) parts.box([.07, tall - .1, .10], [-half + .6 + at * 1.5, tall / 2 + .05, 1.5], pale, { rough: .3, metal: .7 });
  for (const y of [2.5, 3.7]) parts.box([half * 2 - 1.1, .07, .11], [0, y, 1.5], pale, { rough: .3, metal: .7 });
  for (const x of [-2.2, 1.5]) parts.box([2.9, .30, .08], [x, 2.72, 1.62], '#2350c4', { soft: .01, rough: .4 });
  for (const x of [-2.95, -1.5, .8, 2.2]) parts.box([.04, 1.6, .08], [x, 1.2, 1.6], pale, { rough: .25, metal: .8 });
  glassy.push([[-half + .6, 1.5], [half - .6, 1.5], .1, tall, .34]);
  // The sign hangs from the ceiling.
  parts.box([9.4, 1.14, .24], [0, 4.0, out - .5], '#1d3f9c', { soft: .02, rough: .35 }).box([9.5, .05, .27], [0, 4.58, out - .5], '#dfe3e6', { soft: .01, metal: .6, rough: .3 }).box([9.5, .05, .27], [0, 3.42, out - .5], '#dfe3e6', { soft: .01, metal: .6, rough: .3 });
  for (const x of [-3.4, 0, 3.4]) parts.bar([x, 4.6, out - .5], [x, tall + .1, out - .5], .03, steel, { sides: 8 });
  // The long sloping glass of the concourse rises above.
  const low = tall + .66, high = tall + 4.4;
  for (let at = 0; at < 13; at++) {
    const [a, b] = [at, at + 1].map(step => -15 + step * 2.4), corner = (x, up, deep) => [x, up, deep];
    const [p, q, r, s] = [corner(a + .05, low, 2.6), corner(b - .05, low, 2.6), corner(b - .05, high, .4), corner(a + .05, high, .4)];
    parts.flat([p, q, r, p, r, s].flat(), at % 3 ? '#4f8f80' : '#5fa08f', { rough: .08, metal: .7 });
    parts.bar([a, low, 2.64], [a, high, .44], .05, '#dfe3dc', { sides: 6, rough: .4 });
  }
  for (const part of [0, .33, .66, 1]) parts.bar([-15, low + (high - low) * part, 2.65 - 2.2 * part], [16.2, low + (high - low) * part, 2.65 - 2.2 * part], .05, '#dfe3dc', { sides: 6, rough: .4 });
  parts.box([32, .7, .9], [.6, high + .3, .3], panel, { soft: .05, rough: .5 });
  parts.box([.9, 1.1, .08], [4.3, 1.25, 2.7], '#1d2022', { turn: [-.35, 0, 0], soft: .02, rough: .2 }).box([.12, .9, .12], [4.3, .5, 2.6], '#6f7577', painted);
  addPerson(parts, [-3.9, .09, out + 1.8], 2.7, { ...dress(1), bag: '#7a5a3a' });
  addPerson(parts, [2.6, .09, out + .9], .5, { ...dress(3), pose: 'phone' });
  addPerson(parts, [4.2, .09, out + 3.1], -2.6, { ...dress(6), skirt: '#3a3f55', bag: '#4a6b52' });
  return { solid: parts, glass: panes(glassy) };
}

export function assembleGonjiam(group, rocks, stations, ground, { sheet, prints, solid, clear, gonjiam }) {
  const name = 'Park piece';
  for (const plan of rocks) {
    const matrix = [seat(plan, ground, { across: 3 })];
    crowd(group, () => modelled(rock()), solid, matrix, { name, derived: true });
    crowd(group, () => sheet.quads([{ at: [-4.9, 1.25, 5.06], run: [1, 0], size: [.92, 1.2], box: gonjiam.stone }]), prints, matrix, { name, cast: false });
  }
  for (const plan of stations) {
    const matrix = [seat(plan, () => plan.floor, { lift: 0 })];
    let built;
    const body = () => built ??= entrance();
    crowd(group, () => modelled(body().solid), solid, matrix, { name, derived: true });
    crowd(group, () => body().glass, clear, matrix, { name, cast: false });
    crowd(group, () => sheet.quads([{ at: [0, 4.0, 4.63], run: [1, 0], size: [9.2, 1.1], box: gonjiam.entrances[plan.name] }]), prints, matrix, { name, cast: false });
  }
}

/** Trees and walls keep off the rock. */
export const aroundRock = plans => ({ x, z }) => plans.some(({ point }) => Math.hypot(point[0] - x, point[1] - z) < 13);

export const gonjiamSubjects = (rocks, stations) => [
  ...rocks.map(({ name, point, toRoad }) => ({ name, point, toRoad, reach: 14, sun: 30, ideal: 14, wide: 60, target: [0, 0, 3.6], shown: [[-3.4, .5, 1.5], [2, .5, 3], [.8, 0, 7]], away: [14.5, 16.5, 19], up: [1.7, 2.4, 3.6], narrow: 1.2 })),
  ...stations.map(({ name, point, toRoad }) => ({ name, point, toRoad, reach: 45, sun: 34, ideal: 22, wide: 50, target: [.3, 3, 3.0], shown: [[0, 4.6, 4], [-6, 3.9, 2], [6, 3.9, 2]], away: [14, 16.5, 20], up: [1.8, 2.4, 3.6], narrow: 1.35 })),
];

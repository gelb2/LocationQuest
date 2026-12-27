import { drain } from './steps.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { areaIndex } from '../mapped/area-index.js';
import { box, glows } from './detail-range/boxes.js';
import { GeometryBatch, addBatch } from './geometry.js';
import { makeLampGlow } from './lamp-glow.js';
import { wallSteps } from './street-walls.js';
import { footwayPaint, paintLift } from './roads.js';

function quad(batch, ground, [x, z], [ax, az], along, across) {
  const at = (u, v) => {
    const px = x + ax * u - az * v, pz = z + az * u + ax * v;
    return [px, ground(px, pz) + paintLift, pz];
  };
  const a = at(-along / 2, -across / 2), b = at(along / 2, -across / 2), c = at(along / 2, across / 2), d = at(-along / 2, across / 2), heights = [a, b, c, d].map(corner => corner[1]);
  // Paint does not bridge the edge of a bank.
  if (Math.max(...heights) - Math.min(...heights) > 1.2) return;
  batch.triangle(a, c, b);
  batch.triangle(a, d, c);
  batch.edges([-1, 1, 1, -1, -1, 1], ax, az, along);
}

function zebra(batch, ground, { center, axis, lengthM, widthM }) {
  if (!axis || lengthM < 1.5) return;
  for (let offset = -lengthM / 2 + .25; offset + .45 <= lengthM / 2; offset += .95) {
    const middle = offset + .22;
    quad(batch, ground, [center[0] + axis[0] * middle, center[1] + axis[1] * middle], axis, .46, widthM * .94);
  }
}

function bar(width, height, depth, x, y, z) {
  return new THREE.BoxGeometry(width, height, depth).translate(x, y, z);
}

const lampPost = () => mergeGeometries([
  new THREE.CylinderGeometry(.06, .11, 1, 7).translate(0, .5, 0), bar(.07, .012, 1.9, 0, .985, .9)]);
const lampHead = () => bar(.26, .014, .62, 0, .975, 1.75);
const signalPost = () => mergeGeometries([new THREE.CylinderGeometry(.09, .12, 6.2, 8).translate(0, 3.1, 0), bar(.1, .1, 4.2, 0, 5.95, 2.1),
  bar(.34, .40, 1.3, 0, 5.7, 3.5), bar(.3, .86, .3, 0, 2.9, .22)]);
const signalLight = (slot, high) => mergeGeometries([bar(.38, .24, .24, 0, 5.7, 3.12 + slot * .38), ...(high ? [bar(.34, .22, .2, 0, 3.1 - (slot ? .4 : 0), .22)] : [])]);

// 먼 가로등과 신호등은 상자로 선다. 등의 키는 행렬의 세로 배율이라 상자도 키 1로 적는다.
const post = { rough: .5, metal: .4 }, dark = '#6f7a78';
const lampFar = {
  lod: [box([.15, 1, .15], [0, .5, 0], dark, post), box([.07, .012, 1.9], [0, .985, .9], dark, post), box([.26, .014, .62], [0, .975, 1.75], '#e9e6d8', { rough: 1, glow: glows.lamp })],
  impostor: [box([.15, 1, .15], [0, .5, 0], dark, post), box([.14, .016, 2.1], [0, .98, 1.02], '#a5a89f', { rough: .8, glow: glows.lampFar })],
};
const signalFar = {
  lod: [box([.2, 6.2, .2], [0, 3.1, 0], dark, post), box([.1, .1, 4.2], [0, 5.95, 2.1], dark, post), box([.34, .4, 1.3], [0, 5.7, 3.5], dark, post), box([.3, .86, .3], [0, 2.9, .22], dark, post),
    box([.38, .24, .24], [0, 5.7, 3.12], '#d8352c', { rough: 1, glow: glows.red }), box([.38, .24, .24], [0, 5.7, 3.88], '#25b35c', { rough: 1, glow: glows.green })],
  impostor: [box([.2, 6.2, .2], [0, 3.1, 0], dark, post), box([.22, .22, 4.2], [0, 5.85, 2.1], dark, post), box([.38, .24, .24], [0, 5.7, 3.88], '#25b35c', { rough: 1, glow: glows.green })],
};

function place(group, geometry, material, rows, ground, { height, cast = true, far } = {}) {
  if (!rows.length) return;
  const mesh = new THREE.InstancedMesh(geometry, material, rows.length), model = new THREE.Object3D();
  rows.forEach((row, index) => {
    const [x, z] = row.point;
    model.position.set(x, row.y ?? ground(x, z), z);
    model.rotation.y = Math.atan2(row.toRoad[0], row.toRoad[1]);
    model.scale.set(1, height ? height(row) : 1, 1);
    model.updateMatrix();
    mesh.setMatrixAt(index, model.matrix);
  });
  mesh.name = material.name;
  if (far) mesh.userData.far = far;
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  group.add(mesh);
}

function fences(group, rows, ground, material, taken) {
  const batch = new GeometryBatch();
  for (const { path } of rows) {
    for (let index = 1; index < path.length; index++) {
      const [ax, az] = path[index - 1], [bx, bz] = path[index], length = Math.hypot(bx - ax, bz - az);
      const count = Math.max(1, Math.round(length / 2.4));
      for (let step = 0; step < count; step++) {
        const [p, q] = [step / count, (step + 1) / count].map(t => [ax + (bx - ax) * t, az + (bz - az) * t]);
        if (taken(p) || taken(q)) continue;
        const [low, next] = [p, q].map(([x, z]) => ground(x, z));
        for (const [from, to] of [[.42, .52], [.82, .94]]) {
          const a = [p[0], low + from, p[1]], b = [q[0], next + from, q[1]], c = [q[0], next + to, q[1]], d = [p[0], low + to, p[1]];
          batch.triangle(a, b, c);
          batch.triangle(a, c, d);
        }
        const ux = (bx - ax) / length * .05, uz = (bz - az) / length * .05;
        const a = [p[0] - ux, low - .5, p[1] - uz], b = [p[0] + ux, low - .5, p[1] + uz];
        batch.triangle(a, b, [b[0], low + .96, b[2]]);
        batch.triangle(a, [b[0], low + .96, b[2]], [a[0], low + .96, a[2]]);
      }
    }
  }
  const mesh = addBatch(group, batch, material);
  if (mesh) mesh.name = 'Guard fences';
}

/** Everything here stands where the city records it. Colours and the shape of each fixture are drawn. */
export const assembleStreetObjects = (...args) => drain(streetObjectSteps(...args));

export function* streetObjectSteps(group, data, ground, mats, stops, taken) {
  const { street } = data, white = new GeometryBatch({ paint: mats.laneWhite }), yellow = new GeometryBatch({ paint: mats.laneYellow });
  for (const crossing of street.crosswalks) zebra(white, ground, crossing);
    yield;
  const off = street.humps.length ? footwayPaint(street) : undefined;
  for (const hump of street.humps) {
    // A raised crossing is already painted as a crosswalk.
    if (!hump.axis || street.crosswalks.some(({ center }) => center && Math.hypot(center[0] - hump.center[0], center[1] - hump.center[1]) < 7)) continue;
    for (let offset = -hump.lengthM / 2 + .3, index = 0; offset < hump.lengthM / 2; offset += .6, index++) {
      const at = [hump.center[0] + hump.axis[0] * offset, hump.center[1] + hump.axis[1] * offset];
      if (!off(...at)) quad(index % 2 ? white : yellow, ground, at, hump.axis, .58, Math.min(3.6, hump.widthM));
    }
  }
  yield;
  addBatch(group, white, mats.laneWhite);
  addBatch(group, yellow, mats.laneYellow);

  const metal = new THREE.MeshStandardMaterial({ name: 'Street posts', color: '#6f7a78', roughness: .5, metalness: .4, side: THREE.DoubleSide });
  const lamp = new THREE.MeshStandardMaterial({ name: 'Street lamps', color: '#e9e6d8', emissive: '#ffdf9a', emissiveIntensity: 0 });
  const inBuilding = areaIndex(data.structures.buildings);
  // 상판에 선 등은 상판 밑의 건물에 가리지 않는다.
  const clear = rows => rows.filter(({ point: [x, z], y }) => y !== undefined || !inBuilding(x, z));
  yield;
  const lamps = clear(street.lamps), signals = clear(street.signals.filter(row => !row.role));
  place(group, lampPost(), metal, lamps, ground, { height: row => row.heightM ?? 7, far: lampFar });
  place(group, lampHead(), lamp, lamps, ground, { height: row => row.heightM ?? 7, cast: false });
  yield;
  place(group, signalPost(), metal, signals, ground, { far: signalFar });
  for (const [slot, color] of [[0, '#d8352c'], [2, '#25b35c']]) {
    place(group, signalLight(slot, true), new THREE.MeshStandardMaterial({ name: 'Signal light', color, emissive: color, emissiveIntensity: slot ? .9 : .15 }), signals, ground, { cast: false });
  }
  yield;
  fences(group, street.fences.filter(row => row.role === 'fence'), ground, metal, taken);
  yield;
  // A tile draws all its walls in one mesh of its own (tile-world.js); its squares then leave them out.
  if (!street.wallsApart) yield* wallSteps(group, street.fences, ground, street.roadSurfaces, { garden: mats.gardenWall, concrete: mats.bridge, sloped: street.slopedWalls }, taken);
  yield;
  const glow = makeLampGlow(group, lamps, ground, stops.filter(stop => stop.roofed));
  return {
    light(level) {
      lamp.emissiveIntensity = level * 4;
      glow(level);
    },
  };
}
export { lampPost, lampHead, signalPost, signalLight };

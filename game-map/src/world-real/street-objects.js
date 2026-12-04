import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { roadLift } from '../mapped/bridge-approach.js';
import { GeometryBatch, addBatch } from './geometry.js';
import { makeLampGlow } from './lamp-glow.js';
import { assembleWalls } from './street-walls.js';
import { sidewalkLift, streetCurb } from './street-details.js';

const paintLift = roadLift + .14, surfaceLift = .46;

function quad(batch, ground, lift, [x, z], [ax, az], along, across) {
  const at = (u, v) => {
    const px = x + ax * u - az * v, pz = z + az * u + ax * v;
    return [px, ground(px, pz) + lift, pz];
  };
  const a = at(-along / 2, -across / 2), b = at(along / 2, -across / 2), c = at(along / 2, across / 2), d = at(-along / 2, across / 2);
  batch.triangle(a, c, b);
  batch.triangle(a, d, c);
}

function zebra(batch, ground, { center, axis, lengthM, widthM }) {
  if (!axis || lengthM < 1.5) return;
  for (let offset = -lengthM / 2 + .25; offset + .45 <= lengthM / 2; offset += .95) {
    const middle = offset + .22;
    quad(batch, ground, paintLift, [center[0] + axis[0] * middle, center[1] + axis[1] * middle], axis, .46, widthM * .94);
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
const shelter = () => mergeGeometries([bar(4.2, .12, 1.7, 0, 2.55, .2), bar(.09, 2.5, .09, -1.95, 1.25, -.5), bar(.09, 2.5, .09, 1.95, 1.25, -.5),
  bar(3, .07, .42, 0, .48, -.2), bar(.06, .46, .3, -1.2, .24, -.2), bar(.06, .46, .3, 1.2, .24, -.2)]);
const shelterGlass = () => mergeGeometries([bar(3.8, 1.8, .04, 0, 1.4, -.52), bar(.04, 1.8, 1, -1.95, 1.4, 0)]);

function place(group, geometry, material, rows, ground, { height, cast = true } = {}) {
  if (!rows.length) return;
  const mesh = new THREE.InstancedMesh(geometry, material, rows.length), model = new THREE.Object3D();
  rows.forEach((row, index) => {
    const [x, z] = row.point;
    model.position.set(x, ground(x, z) + .1, z);
    model.rotation.y = Math.atan2(row.toRoad[0], row.toRoad[1]);
    model.scale.set(1, height ? height(row) : 1, 1);
    model.updateMatrix();
    mesh.setMatrixAt(index, model.matrix);
  });
  mesh.name = material.name;
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  group.add(mesh);
}

function stopSigns(group, stops, ground) {
  const canvas = document.createElement('canvas'), rows = stops.filter(stop => stop.name);
  canvas.width = 512;
  canvas.height = 64 * Math.max(1, rows.length);
  const ctx = canvas.getContext('2d'), batch = new GeometryBatch();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 40px "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';
  rows.forEach((stop, index) => {
    ctx.fillStyle = '#1f5fa8';
    ctx.fillRect(0, index * 64, 512, 64);
    ctx.fillStyle = '#fff';
    ctx.fillText(stop.name, 256, index * 64 + 34, 480);
    const [x, z] = stop.point, [dx, dz] = stop.toRoad, y = ground(x, z) + 2.72;
    const at = (side, lift) => [x + dx * 1.08 - dz * side, y + lift, z + dz * 1.08 + dx * side];
    const top = 1 - (index + .03) / rows.length, low = 1 - (index + .97) / rows.length;
    const [a, b, c, d] = [at(-2, 0), at(2, 0), at(2, .5), at(-2, .5)];
    batch.triangle(a, b, c, [[1, low], [0, low], [0, top]]);
    batch.triangle(a, c, d, [[1, low], [0, top], [1, top]]);
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = addBatch(group, batch, new THREE.MeshStandardMaterial({ name: 'Bus stop names', map, roughness: .6, side: THREE.DoubleSide }));
  if (mesh) mesh.name = 'Bus stop names';
}

function fences(group, rows, ground, material) {
  const batch = new GeometryBatch();
  for (const { path } of rows) {
    for (let index = 1; index < path.length; index++) {
      const [ax, az] = path[index - 1], [bx, bz] = path[index], length = Math.hypot(bx - ax, bz - az);
      const count = Math.max(1, Math.round(length / 2.4));
      for (let step = 0; step < count; step++) {
        const [p, q] = [step / count, (step + 1) / count].map(t => [ax + (bx - ax) * t, az + (bz - az) * t]);
        const [low, next] = [p, q].map(([x, z]) => ground(x, z) + roadLift);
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
export function assembleStreetObjects(group, data, ground, mats) {
  const { street } = data, surfaces = new GeometryBatch(), white = new GeometryBatch(), yellow = new GeometryBatch();
  const walks = new GeometryBatch(), curbs = new GeometryBatch();
  for (const item of street.roadSurfaces) {
    if (item.role !== 'sidewalk') surfaces.floor(item, (x, z) => ground(x, z) + surfaceLift, 12);
    else {
      walks.floor(item, (x, z) => ground(x, z) + sidewalkLift, 6);
      streetCurb(curbs, item.ring, ground);
    }
  }
  addBatch(group, walks, mats.sidewalk);
  const curbMesh = addBatch(group, curbs, mats.kerb);
  if (curbMesh) curbMesh.name = 'Road kerbs';
  const road = addBatch(group, surfaces, mats.street);
  if (road) road.name = 'City road surfaces';
  for (const crossing of street.crosswalks) zebra(white, ground, crossing);
  for (const hump of street.humps) {
    // A raised crossing is already painted as a crosswalk.
    if (!hump.axis || street.crosswalks.some(({ center }) => center && Math.hypot(center[0] - hump.center[0], center[1] - hump.center[1]) < 7)) continue;
    for (let offset = -hump.lengthM / 2 + .3, index = 0; offset < hump.lengthM / 2; offset += .6, index++) {
      quad(index % 2 ? white : yellow, ground, paintLift, [hump.center[0] + hump.axis[0] * offset, hump.center[1] + hump.axis[1] * offset], hump.axis, .58, Math.min(3.6, hump.widthM));
    }
  }
  addBatch(group, white, mats.laneWhite);
  addBatch(group, yellow, mats.laneYellow);

  const metal = new THREE.MeshStandardMaterial({ name: 'Street posts', color: '#6f7a78', roughness: .5, metalness: .4, side: THREE.DoubleSide });
  const lamp = new THREE.MeshStandardMaterial({ name: 'Street lamps', color: '#e9e6d8', emissive: '#ffdf9a', emissiveIntensity: 0 });
  const blocked = data.structures.buildings;
  const clear = rows => rows.filter(row => !blocked.some(item => Math.abs(item.point[0] - row.point[0]) < 60 && containsPoint(item, row.point)));
  const lamps = clear(street.lamps), signals = clear(street.signals), stops = clear(street.stops);
  place(group, lampPost(), metal, lamps, ground, { height: row => row.heightM ?? 7 });
  place(group, lampHead(), lamp, lamps, ground, { height: row => row.heightM ?? 7, cast: false });
  place(group, signalPost(), metal, signals, ground);
  for (const [slot, color] of [[0, '#d8352c'], [2, '#25b35c']]) {
    place(group, signalLight(slot, true), new THREE.MeshStandardMaterial({ name: 'Signal light', color, emissive: color, emissiveIntensity: slot ? .9 : .15 }), signals, ground, { cast: false });
  }
  place(group, shelter(), metal, stops, ground);
  place(group, shelterGlass(), new THREE.MeshStandardMaterial({ name: 'Shelter glass', color: '#9fb9bd', roughness: .15, metalness: .2, transparent: true, opacity: .45 }), stops, ground, { cast: false });
  stopSigns(group, stops, ground);
  fences(group, street.fences.filter(row => row.role === 'fence'), ground, metal);
  assembleWalls(group, street.fences, ground, { garden: mats.gardenWall, concrete: mats.bridge });
  const glow = makeLampGlow(group, lamps, ground);
  return {
    light(dusk) {
      lamp.emissiveIntensity = dusk ? 4 : 0;
      glow(dusk);
    },
  };
}

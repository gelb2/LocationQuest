import * as THREE from 'three';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { GeometryBatch, addBatch } from './geometry.js';

const paints = ['#e8e8e4', '#d9dbda', '#2b2e33', '#6d7378', '#f2f1ec', '#31496b', '#8d2f2a', '#b9bcbd'].map(value => new THREE.Color(value));

function carBody() {
  // Side profile of a small sedan: body and cabin share one extruded outline.
  const shape = new THREE.Shape();
  for (const [index, [x, y]] of [[-2.15, .32], [-2.15, .82], [-1.5, .95], [-.95, 1.42], [.65, 1.44], [1.25, .96], [2.05, .84], [2.15, .32]].entries()) {
    if (index) shape.lineTo(x, y);
    else shape.moveTo(x, y);
  }
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 1.66, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 1 });
  geometry.translate(0, 0, -.83);
  return geometry;
}

function carDark() {
  const parts = new GeometryBatch();
  const panel = (x0, x1, y0, y1, z) => {
    const [a, b, c, d] = [[x0, y0, z], [x1, y0, z], [x1 - .12, y1, z], [x0 + .28, y1, z]];
    const order = z > 0 ? [[a, b, c], [a, c, d]] : [[a, c, b], [a, d, c]];
    for (const triangle of order) parts.triangle(...triangle);
  };
  for (const side of [-.9, .9]) {
    panel(-1.25, .95, .97, 1.34, side);
    for (const x of [-1.32, 1.32]) {
      for (let step = 0; step < 10; step++) {
        const p = angle => [x + Math.cos(angle) * .33, .33 + Math.sin(angle) * .33, side * 1.015];
        const from = p(step * Math.PI / 5), to = p((step + 1) * Math.PI / 5), center = [x, .33, side * 1.015];
        parts.triangle(...(side > 0 ? [center, from, to] : [center, to, from]));
      }
    }
  }
  const mesh = parts.mesh(new THREE.MeshBasicMaterial());
  mesh.material.dispose();
  return mesh.geometry;
}

/** Marks bays in the car parks the city records. Cars are dressing and do not stand for real vehicles. */
export function assembleParking(group, data, ground, paint, compact) {
  const boxes = [...data.structures.buildings, ...data.mobility.roads].map(shape => {
    const xs = shape.ring.map(point => point[0]), zs = shape.ring.map(point => point[1]);
    return { shape, west: Math.min(...xs), east: Math.max(...xs), north: Math.min(...zs), south: Math.max(...zs) };
  });
  const blocked = (x, z) => boxes.some(({ shape, west, east, north, south }) =>
    x >= west && x <= east && z >= north && z <= south && containsPoint(shape, [x, z]));
  const lines = new GeometryBatch(), cars = [];
  for (const lot of data.street.parkingLots) {
    if (!lot.axis) continue;
    const [ax, az] = lot.axis, at = (u, v) => [lot.center[0] + ax * u - az * v, lot.center[1] + az * u + ax * v];
    const rows = Math.max(1, Math.floor((lot.widthM + 5.5) / 10.6)), bays = Math.floor((lot.lengthM - .6) / 2.6);
    for (let row = 0; row < rows; row++) for (let bay = 0; bay < bays; bay++) {
      const u = (bay - (bays - 1) / 2) * 2.6, v = (row - (rows - 1) / 2) * 10.6, [x, z] = at(u, v);
      const corners = [[1.2, 2.3], [-1.2, 2.3], [1.2, -2.3], [-1.2, -2.3]].map(([du, dv]) => at(u + du, v + dv));
      if (![[x, z], ...corners].every(point => containsPoint(lot, point) && !blocked(...point))) continue;
      for (const edge of [-1.3, 1.3]) {
        const corner = (du, dv) => {
          const [px, pz] = at(u + edge + du, v + dv);
          return [px, ground(px, pz) + .36, pz];
        };
        const [a, b, c, d] = [corner(-.06, -2.5), corner(.06, -2.5), corner(.06, 2.5), corner(-.06, 2.5)];
        lines.triangle(a, c, b);
        lines.triangle(a, d, c);
      }
      const seed = Math.abs(Math.round(x * 7 + z * 13 + bay * 5));
      if (seed % (compact ? 2 : 5) !== 0) cars.push([x, z, seed % paints.length, Math.atan2(-az, ax) + Math.PI / 2 + (seed % 3 ? 0 : Math.PI)]);
    }
  }
  addBatch(group, lines, paint);
  if (!cars.length) return;
  const body = new THREE.InstancedMesh(carBody(), new THREE.MeshStandardMaterial({ name: 'Car paint', roughness: .32, metalness: .25 }), cars.length);
  const dark = new THREE.InstancedMesh(carDark(), new THREE.MeshStandardMaterial({ name: 'Car glass and tyres', color: '#1d2327', roughness: .34 }), cars.length);
  const model = new THREE.Object3D();
  for (const [index, [x, z, color, facing]] of cars.entries()) {
    model.position.set(x, ground(x, z) + .33, z);
    model.rotation.y = facing;
    model.updateMatrix();
    body.setMatrixAt(index, model.matrix);
    dark.setMatrixAt(index, model.matrix);
    body.setColorAt(index, paints[color]);
  }
  body.name = body.material.name;
  dark.name = dark.material.name;
  body.castShadow = body.receiveShadow = true;
  group.add(body, dark);
}

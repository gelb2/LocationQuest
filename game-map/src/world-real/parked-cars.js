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

/** Fills the mapped public car park with marked bays. Cars are dressing and do not stand for real vehicles. */
export function assembleParking(group, data, ground, paint) {
  const lot = data.places.landmarks.find(place => place.id === 'market-parking');
  if (!lot) return;
  const [cx, cz] = lot.point, blocked = [...data.structures.buildings, ...data.mobility.roads];
  const free = (x, z) => [[0, 0], [2.6, 0], [-2.6, 0], [0, 1.4], [0, -1.4]].every(([dx, dz]) =>
    !blocked.some(shape => containsPoint(shape, [x + dz, z + dx])));
  const lines = new GeometryBatch(), cars = [];
  for (let row = -2; row <= 2; row++) for (let bay = -11; bay <= 11; bay++) {
    const x = cx + bay * 2.6, z = cz + row * 11.2 + (row % 2 ? 2.2 : 0);
    if (Math.hypot(x - cx, z - cz) > 30 || !free(x, z)) continue;
    for (const edge of [-1.3, 1.3]) {
      const corner = (dx, dz) => [x + edge + dx, ground(x + edge, z + dz) + .06, z + dz];
      const [a, b, c, d] = [corner(-.06, -2.5), corner(.06, -2.5), corner(.06, 2.5), corner(-.06, 2.5)];
      lines.triangle(a, c, b);
      lines.triangle(a, d, c);
    }
    if ((bay * 7 + row * 5 + 200) % 5 !== 0) cars.push([x, z, (bay * 13 + row * 11 + 880) % paints.length, (bay + row) % 2 ? 1 : -1]);
  }
  addBatch(group, lines, paint);
  if (!cars.length) return;
  const body = new THREE.InstancedMesh(carBody(), new THREE.MeshStandardMaterial({ name: 'Car paint', roughness: .32, metalness: .25 }), cars.length);
  const dark = new THREE.InstancedMesh(carDark(), new THREE.MeshStandardMaterial({ name: 'Car glass and tyres', color: '#1d2327', roughness: .34 }), cars.length);
  const model = new THREE.Object3D();
  for (const [index, [x, z, color, facing]] of cars.entries()) {
    model.position.set(x, ground(x, z) + .03, z);
    model.rotation.y = facing * Math.PI / 2;
    model.updateMatrix();
    body.setMatrixAt(index, model.matrix);
    dark.setMatrixAt(index, model.matrix);
    body.setColorAt(index, paints[color]);
  }
  body.castShadow = body.receiveShadow = true;
  group.add(body, dark);
}

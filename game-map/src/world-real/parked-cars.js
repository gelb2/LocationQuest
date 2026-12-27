import { drain } from './steps.js';
import * as THREE from 'three';
import { kerbsideCars, parkingBays } from '../mapped/parking.js';
import { carFar, carMaterial, carModel } from './car-model.js';
import { GeometryBatch, addBatch } from './geometry.js';

export const paints = ['#e8e8e4', '#d9dbda', '#2b2e33', '#6d7378', '#f2f1ec', '#31496b', '#8d2f2a', '#b9bcbd'].map(value => new THREE.Color(value));

export const parkedKinds = ['sedan', 'suv', 'sedan', 'van', 'sedan', 'truck', 'suv'];

/** 한자리에 선 `kind` 차들. `rows` 는 [x, y, z, 방향, 색 번호, …]이고, 멀리서는 상자로 바뀐다(detail-range.js). */
export function standingCars(name, kind, material, rows) {
  const mesh = new THREE.InstancedMesh(carModel(kind), material, rows.length), model = new THREE.Object3D();
  rows.forEach(([x, y, z, facing, color], index) => {
    model.position.set(x, y, z);
    model.rotation.y = facing;
    model.updateMatrix();
    mesh.setMatrixAt(index, model.matrix);
    mesh.setColorAt(index, paints[color]);
  });
  mesh.name = name;
  Object.assign(mesh.userData, { look: kind, far: carFar[kind] });
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

export const assembleParking = (...args) => drain(parkingSteps(...args));

/** `kerbs` 는 길가에 세운 차를 놓을 자료다. 조각을 구획으로 나눠 지을 때는 한 번만 준다: 구획마다 놓으면 같은 차가 겹친다. */
export function* parkingSteps(group, data, ground, paint, taken, kerbs = data) {
  const lines = new GeometryBatch({ paint }), cars = [];
  for (const { point: [x, z], axis: [ax, az], seed, car } of parkingBays(data, 5)) {
    yield;
    for (const edge of [-1.3, 1.3]) {
      const corner = (du, dv) => {
        const px = x + ax * (edge + du) - az * dv, pz = z + az * (edge + du) + ax * dv;
        return [px, ground(px, pz) + .05, pz];
      };
      const [a, b, c, d] = [corner(-.06, -2.5), corner(.06, -2.5), corner(.06, 2.5), corner(-.06, 2.5)];
      lines.triangle(a, c, b);
      lines.triangle(a, d, c);
      lines.edges([-1, 1, 1, -1, -1, 1], ax, az, .12);
    }
    if (car && !taken([x, z])) cars.push([x, z, seed % paints.length, Math.atan2(-az, ax) + Math.PI / 2 + (seed % 3 ? 0 : Math.PI), seed]);
  }
  yield;
  addBatch(group, lines, paint);
  yield;
  for (const { point: [x, z], axis: [ax, az], seed } of kerbs ? kerbsideCars(kerbs, 3) : []) if (!taken([x, z])) cars.push([x, z, seed % paints.length, Math.atan2(-az, ax) + Math.PI / 2 + (seed % 2 ? 0 : Math.PI), seed]);
  const material = carMaterial('Car paint');
  for (const kind of new Set(parkedKinds)) {
    const own = cars.filter(([, , , , seed]) => parkedKinds[seed % parkedKinds.length] === kind);
    if (!own.length) continue;
    yield;
    group.add(standingCars('Car paint', kind, material, own.map(([x, z, color, facing]) => [x, ground(x, z), z, facing, color])));
  }
}

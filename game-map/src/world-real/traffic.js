import * as THREE from 'three';
import { driveRoutes } from '../mapped/drives.js';
import { imageTexture } from '../surfaces.js';
import { carMaterial, carModel } from './car-model.js';
import { paints } from './parked-cars.js';

const gap = 95;

/** Cars on the wider streets. They are dressing and do not show real traffic. */
export function makeTraffic(group, data, height, compact) {
  const routes = driveRoutes(data).map(points => {
    const marks = [0];
    for (let index = 1; index < points.length; index++) marks.push(marks[index - 1] + Math.hypot(points[index][0] - points[index - 1][0], points[index][1] - points[index - 1][1]));
    return { points: points.map(([x, z]) => new THREE.Vector3(x, height(x, z) + .03, z)), marks, length: marks.at(-1) };
  });
  const cars = routes.flatMap((route, lane) => {
    const count = Math.floor(route.length / gap / (compact ? 2 : 1));
    return Array.from({ length: count }, (_, index) => ({
      route, start: (index + lane * 37 % 10 / 10) * route.length / count, speed: 8.2 + lane % 4 * .6, color: (lane * 5 + index * 3) % paints.length, part: 1,
    }));
  });
  if (!cars.length) return { update() {}, light() {} };
  const kinds = ['sedan', 'suv', 'sedan', 'truck'], material = carMaterial('Moving cars');
  const bodies = [...new Set(kinds)].map(kind => {
    const own = cars.map((car, index) => [car, index]).filter(([car, index]) => kinds[(car.color + index) % kinds.length] === kind);
    const mesh = new THREE.InstancedMesh(carModel(kind), material, Math.max(1, own.length));
    own.forEach(([car], slot) => mesh.setColorAt(slot, paints[car.color]));
    mesh.count = own.length;
    return { mesh, cars: own.map(([, index]) => index) };
  });
  const soft = imageTexture(64, (ctx, size) => {
    for (let edge = 0; edge < 20; edge++) {
      ctx.fillStyle = `rgba(255,255,255,${edge / 110})`;
      ctx.beginPath();
      ctx.roundRect(edge, edge, size - edge * 2, size - edge * 2, 20 - edge);
      ctx.fill();
    }
  }, false);
  const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(5.6, 3).rotateX(-Math.PI / 2).translate(0, .04, 0),
    new THREE.MeshBasicMaterial({ color: '#0b0e11', alphaMap: soft, transparent: true, opacity: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8 }), cars.length);
  const lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(.08, .2, 1.5).translate(2.2, .68, 0), new THREE.MeshBasicMaterial({ color: '#fff3cf' }), cars.length);
  const tails = new THREE.InstancedMesh(new THREE.BoxGeometry(.08, .18, 1.5).translate(-2.22, .74, 0), new THREE.MeshBasicMaterial({ color: '#d8362a' }), cars.length);
  const meshes = [shade, lamps, tails, ...bodies.map(({ mesh }) => mesh)], slots = new Map(bodies.flatMap(({ mesh, cars: own }) => own.map((index, slot) => [index, [mesh, slot]])));
  for (const mesh of meshes) {
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  lamps.visible = tails.visible = false;
  const placed = cars.map(() => new THREE.Vector3()), model = new THREE.Object3D(), ahead = new THREE.Vector3();

  function place(car, at, target) {
    const { marks, points } = car.route;
    while (car.part < marks.length - 1 && marks[car.part] < at) car.part++;
    while (car.part > 1 && marks[car.part - 1] > at) car.part--;
    const from = marks[car.part - 1];
    return target.lerpVectors(points[car.part - 1], points[car.part], (at - from) / (marks[car.part] - from || 1));
  }

  return {
    update(seconds) {
      for (const spot of placed) spot.set(1e6, 0, 0);
      cars.forEach((car, index) => {
        const at = (car.start + seconds * car.speed) % car.route.length;
        place(car, Math.min(car.route.length, at + 1.6), ahead);
        place(car, at, model.position);
        ahead.sub(model.position);
        if (ahead.lengthSq() > .01) {
          model.rotation.set(0, -Math.atan2(ahead.z, ahead.x), Math.atan2(ahead.y, Math.hypot(ahead.x, ahead.z)), 'YZX');
        }
        // Where two streets meet, the later car waits out of sight instead of overlapping.
        const taken = placed.some(other => Math.abs(other.x - model.position.x) < 6 && other.distanceToSquared(model.position) < 25);
        placed[index].copy(model.position);
        model.scale.setScalar(taken ? 0 : 1);
        model.updateMatrix();
        for (const mesh of [shade, lamps, tails]) mesh.setMatrixAt(index, model.matrix);
        const [body, slot] = slots.get(index);
        body.setMatrixAt(slot, model.matrix);
      });
      for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
    },
    light(dusk) { lamps.visible = tails.visible = dusk; },
  };
}

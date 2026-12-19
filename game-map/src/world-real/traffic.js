import * as THREE from 'three';
import { drain } from './steps.js';
import { driveRoutes } from '../mapped/drives.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { imageTexture } from '../surfaces.js';
import { carMaterial, carModel } from './car-model.js';
import { paints } from './parked-cars.js';

const gap = 95;

/** Cars on the wider streets. They are dressing and do not show real traffic. */
export const makeTraffic = (...args) => drain(trafficSteps(...args));

/** `road` 는 전투를 켠 지도가 준다: 탱크와 적의 자리를 묻고, 깔린 차를 알린다(battle/streets.js). */
export function* trafficSteps(group, data, height, road) {
  const routes = driveRoutes(data).map(points => {
    const marks = [0];
    for (let index = 1; index < points.length; index++) marks.push(marks[index - 1] + Math.hypot(points[index][0] - points[index - 1][0], points[index][1] - points[index - 1][1]));
    return { points: points.map(([x, z]) => new THREE.Vector3(x, height(x, z) + .03, z)), marks, length: marks.at(-1) };
  });
  yield;
  const cars = routes.flatMap((route, lane) => {
    const count = Math.floor(route.length / gap);
    return Array.from({ length: count }, (_, index) => ({
      route, start: (index + lane * 37 % 10 / 10) * route.length / count, speed: 8.2 + lane % 4 * .6, color: (lane * 5 + index * 3) % paints.length, part: 1,
    }));
  });
  if (!cars.length) return { update() {}, light() {}, keepClear() {} };
  yield;
  const kinds = ['sedan', 'suv', 'sedan', 'truck'], material = carMaterial('Moving cars');
  const bodies = [...new Set(kinds)].map(kind => {
    const own = cars.map((car, index) => [car, index]).filter(([car, index]) => kinds[(car.color + index) % kinds.length] === kind);
    const mesh = new THREE.InstancedMesh(carModel(kind), material, Math.max(1, own.length));
    // Every body carries colours, so the shared material keeps one shader.
    mesh.setColorAt(0, paints[0]);
    own.forEach(([car], slot) => mesh.setColorAt(slot, paints[car.color]));
    mesh.count = own.length;
    return { mesh, cars: own.map(([, index]) => index) };
  });
  yield;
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
  const pair = (x, y) => mergeGeometries([-.56, .56].map(z => new THREE.BoxGeometry(.06, .15, .34).translate(x, y, z)));
  const lamps = new THREE.InstancedMesh(pair(2.24, .66), new THREE.MeshBasicMaterial({ color: '#fff3cf' }), cars.length);
  const tails = new THREE.InstancedMesh(pair(-2.28, .76), new THREE.MeshBasicMaterial({ color: '#e0382b' }), cars.length);
  // Light of the headlamps on the road ahead.
  const beam = new THREE.InstancedMesh(new THREE.PlaneGeometry(11, 4.6).rotateX(-Math.PI / 2).translate(7.4, .06, 0),
    new THREE.MeshBasicMaterial({ color: '#8a744a', map: imageTexture(64, (ctx, size) => {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, size, size);
      const glow = ctx.createRadialGradient(10, 32, 1, 20, 32, 31);
      glow.addColorStop(0, '#fff');
      glow.addColorStop(.35, '#777');
      glow.addColorStop(1, '#000');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, size, size);
    }, false), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -9 }), cars.length);
  const meshes = [shade, lamps, tails, beam, ...bodies.map(({ mesh }) => mesh)], slots = new Map(bodies.flatMap(({ mesh, cars: own }) => own.map((index, slot) => [index, [mesh, slot]])));
  for (const mesh of meshes) {
    mesh.frustumCulled = false;
    group.add(mesh);
  }
  lamps.visible = tails.visible = beam.visible = false;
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
        if (car.gone) { model.scale.setScalar(0); model.updateMatrix(); slots.get(index)[0].setMatrixAt(slots.get(index)[1], model.matrix); if (shade.visible) shade.setMatrixAt(index, model.matrix); return; }
        const at = (car.start + (seconds - (car.held ?? 0)) * car.speed) % car.route.length;
        place(car, Math.min(car.route.length, at + 1.6), ahead);
        place(car, at, model.position);
        ahead.sub(model.position);
        if (ahead.lengthSq() > .01) {
          model.rotation.set(0, -Math.atan2(ahead.z, ahead.x), Math.atan2(ahead.y, Math.hypot(ahead.x, ahead.z)), 'YZX');
        }
        // Where two streets meet, the later car waits out of sight instead of overlapping.
        const taken = placed.some(other => Math.abs(other.x - model.position.x) < 6 && other.distanceToSquared(model.position) < 25);
        placed[index].copy(model.position);
        model.scale.setScalar(taken || car.route.still ? 0 : 1);
        if (road && !taken) {
          const met = road(model.position, model.rotation.y, kinds[(car.color + index) % kinds.length], paints[car.color]);
          // 앞에 탱크가 있으면 그 자리에 선다: 흐른 시각만큼 늦춘다.
          if (met === 'stop') car.held = (car.held ?? 0) + Math.min(.1, Math.max(0, seconds - (car.seen ?? seconds)));
          else if (met === 'hidden') model.scale.setScalar(0);
          else if (met === 'crushed') { car.gone = true; model.scale.setScalar(0); }
          car.seen = seconds;
        }
        model.updateMatrix();
        for (const mesh of [shade, lamps, tails, beam]) if (mesh.visible) mesh.setMatrixAt(index, model.matrix);
        const [body, slot] = slots.get(index);
        body.setMatrixAt(slot, model.matrix);
      });
      for (const mesh of meshes) if (mesh.visible) mesh.instanceMatrix.needsUpdate = true;
    },
    /** No car drives between an eye and what it looks at. */
    keepClear(eye, target) {
      const line = eye && new THREE.Line3(new THREE.Vector3(eye.x, 0, eye.z), new THREE.Vector3(target.x, 0, target.z)), near = new THREE.Vector3();
      for (const route of routes) {
        route.still = Boolean(line) && route.points.some((point, index) => {
          const next = route.points[index + 1];
          if (!next || Math.min(point.distanceToSquared(eye), next.distanceToSquared(eye)) > 3600) return false;
          return Array.from({ length: 9 }, (_, part) => ahead.lerpVectors(point, next, part / 8).setY(0)).some(spot => line.closestPointToPoint(spot, true, near).distanceToSquared(spot) < 27);
        });
      }
    },
    light(dusk) { lamps.visible = tails.visible = beam.visible = dusk; },
  };
}

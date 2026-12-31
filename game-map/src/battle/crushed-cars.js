// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 눌리거나 터진 차와 버스. 원본의 차량 압사 효과로 납작해지고, 터진 차체는 그을려 남는다.
import * as THREE from 'three';
import { audio } from '../../../game-mode/src/audio/index.js';
import { spawnImpactExplosion } from '../../../game-mode/src/effects/spawn.js';
import { spawnWreckDebris } from '../../../game-mode/src/enemies/combat.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { late } from '../../../game-mode/src/late.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { busFar } from '../world-real/bus-model.js';
import { carFar, carMaterial } from '../world-real/car-model.js';
import { box } from '../world-real/detail-range/boxes.js';
import { paints } from '../world-real/parked-cars.js';
import { dropVertices } from '../webgl-resources.js';
import { partsMaterial } from '../world-real/parts.js';
import { carKinds, coachTones, crumpleCar, crushedCoach, unpackCar, wreckCarModel } from './arrival-cars.js';
import { mapBuffers } from '../mapped/buffer-pool.js';
import { wayOf, ways } from './flat-car.js';

/** 눌린 차체를 멀리서 대신하는 상자들: 먼지를 쓴 바닥판과 그 위에 남은 차체, 가까운 단계에만 깨진 유리. 크기와 색은 눌린 모형에서 잰다. `body` 는 바닥판에 견준 차체의 길이와 폭이다. */
function flatFar(geometry, body) {
  const { position, color, paint } = geometry.attributes, tone = [0, 0, 0], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let area = 0;
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i); b.fromBufferAttribute(position, i + 1).sub(a); c.fromBufferAttribute(position, i + 2).sub(a);
    const { x, y, z } = b.cross(c), seen = (Math.max(0, y) + Math.hypot(x, z) / 3) * (1 - (paint?.getX(i) ?? 0));
    area += seen;
    for (let k = 0; k < 3; k++) tone[k] += seen * color.getComponent(i, k);
  }
  const mean = new THREE.Color(...tone.map(value => value / (area || 1))), size = new THREE.Vector3(), middle = new THREE.Vector3();
  geometry.boundingBox ?? geometry.computeBoundingBox();
  geometry.boundingBox.getSize(size); geometry.boundingBox.getCenter(middle);
  const plate = (long, wide, from, to, look, options) => box([size.x * long, size.y * (to - from), size.z * wide], [middle.x, size.y * (from + to) / 2, middle.z], look, { rough: .85, ...options });
  const solid = [plate(.96, .96, 0, .42, mean), plate(...body, .42, .84, paint ? '#ffffff' : mean, { paint: Boolean(paint), rough: .74, metal: .18 })];
  return { lod: [...solid, plate(body[0] * .4, body[1] * .8, .84, .9, '#3c4548', { rough: .4 })], impostor: solid };
}

const zero = [0, 0], burnt = [.028, .026, .025];
// 길이가 긴 시내버스 잔해는 모양마다 네 칸을 미리 잡아 둔다.
const busWreckSlots = 4;
/** 작업자가 넘긴 버퍼는 GPU 에 올린 뒤 버퍼 풀로 돌아온다. */
function received(shape) {
  for (const [, array] of shape) mapBuffers.adopt(array.buffer);
  return unpackCar(shape);
}

/** `cars` 는 작업자가 미리 구긴 차체다. 없으면 여기서 구긴다. */
export function crushedCars(shelf, mats, cars) {
  const turn = new THREE.Quaternion(), tip = new THREE.Vector3(), scale = new THREE.Vector3(1, 1, 1), lean = new THREE.Euler();
  const matrix = new THREE.Matrix4(), impact = new THREE.Vector3(), paint = [0, 0, 0], { stock } = shelf;
  let coachDusk;
  // 사람 탄 차 한 벌. 달리던 차는 바퀴까지 있는 모형이다.
  for (const kind of carKinds) {
    const size = kind === 'bus' ? busWreckSlots : 16;
    stock('moving ' + kind, wreckCarModel(kind), carMaterial('Crushed cars'), size, true, 'crushedCar', carFar[kind] ?? busFar);
  }
  const coachMaterial = partsMaterial('Crushed coach', mats.detail, [1.8, 2.44, -1.28]);
  shelf.own(coachMaterial);
  {
    const worn = Object.assign(carMaterial('Crushed paint'), { roughness: .74, metalness: .18 });
    shelf.own(worn);
    for (const [n, kind] of carKinds.entries()) ways.forEach((way, i) => {
      const shape = cars?.[n]?.[i];
      const geometry = shape ? received(shape) : crumpleCar(shelf.model('moving ' + kind).geometry, kind, way, n * 5 + i + 1);
      const size = kind === 'bus' ? busWreckSlots : 24;
      stock('flat ' + kind + ' ' + i, dropVertices(geometry), worn, size, true, 'crushedCar', flatFar(geometry, [.74, .62]));
    });
    for (const [n, tone] of coachTones.entries()) {
      const shapes = cars?.[carKinds.length + n]?.map(received) ?? crushedCoach(tone);
      shapes.forEach((shape, i) => stock('flat coach ' + tone + ' ' + i, dropVertices(shape), coachMaterial, 2, false, 'crushedCar', flatFar(shape, [.8, .9])));
    }
    // 돌려주는 함수들이 참조하는 작업 스레드 버퍼를 비워 GPU에 올린 뒤 배열을 돌려준다.
    cars = undefined;
  }
  /** 차 한 대가 선 자리와 기울기. */
  const poseOf = car => matrix.compose(tip.set(car.x, car.y, car.z), turn.setFromEuler(lean.set(0, car.yaw, car.pitch, 'YZX')), scale).elements;

  /** 원본의 차량 압사 효과: 찌그러지는 소리, 터지는 불꽃과 연기, 튀는 쇳조각. 차체는 눌려 남는다. */
  function crush(kind, at, offset, color, { mine = true, large = false } = {}) {
    const [ox, oz] = offset;
    const mesh = shelf.lay('flat ' + kind + ' ' + wayOf(tankRoot.rotation.y, at, large), at, offset, color).mesh;
    const x = at[12] + ox, y = at[13], z = at[14] + oz;
    audio.playVehicleCrush(large);
    spawnImpactExplosion(impact.set(x, y + .9, z), large ? .49 : .42);
    spawnWreckDebris(impact.set(x, y, z), large);
    field.add(large ? '고속버스' : '차');
    if (!mine) return mesh;
    const side = Math.sign(Math.cos(tankRoot.rotation.y) * (x - tankRoot.position.x) - Math.sin(tankRoot.rotation.y) * (z - tankRoot.position.z)) || 1;
    late.steeringPolicy.pitchVel -= .12;
    late.steeringPolicy.rollVel += side * .08;
    late.camShake = Math.min(.45, late.camShake + (large ? .18 : .1));
    return mesh;
  }

  /** 달리던 차를 눌러 남기거나(`mine` 은 우리 탱크가 밟은 것), 터진 차체로 남긴다(`burnt`). */
  const flattenCar = (car, { mine, burnt: blown, hit } = {}) => {
    const at = poseOf(car);
    if (!blown) return crush(car.kind, at, zero, (car.paint ?? paints[car.color]).toArray(paint), { mine });
    const { mesh } = shelf.lay('moving ' + car.kind, at, zero, burnt);
    mesh.scale.y *= .8;
    mesh.rotateX((Math.random() - .5) * .2); mesh.rotateZ((Math.random() - .5) * .12);
    spawnImpactExplosion(impact.set(car.x, car.y + .9, car.z), 1);
    field.wreckDust(car, true);
    spawnWreckDebris(car, false);
    if (hit) { late.hullRock = Math.min(.06, late.hullRock + .012); late.camShake = Math.min(.45, late.camShake + .08); audio.playArmorRicochet(true); field.add('달려든 차'); } else field.add('터진 차');
    return mesh;
  };
  /** 터진 차체를 탱크가 밟았다. 오래된 운전 기록이 같은 칸을 쓰는 새 차체를 치우지 못하게 자리를 함께 본다. */
  function pressWreck(mesh, car) {
    if (!shelf.pull(mesh, 'moving ' + car.kind, car.x, car.z)) return;
    const at = poseOf(car);
    shelf.lay('flat ' + car.kind + ' ' + wayOf(tankRoot.rotation.y, at), at, zero, burnt);
    audio.playVehicleCrush(false);
  }
  return {
    crush, flattenCar, pressWreck,
    /** 지도의 버스가 어두워지는 값을 눌린 버스도 따른다. */
    know(mesh) { if (mesh.name === 'Coach') coachDusk = mesh.material.userData.dusk; },
    light() { if (coachDusk) coachMaterial.userData.dusk.value = coachDusk.value; },
  };
}

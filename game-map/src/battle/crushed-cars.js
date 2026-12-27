// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 눌리거나 터진 차와 버스. 원본의 차량 압사 효과로 납작해지고, 터진 차체는 그을려 남는다.
import * as THREE from 'three';
import { audio } from '../../../game-mode/src/audio/index.js';
import { spawnImpactExplosion } from '../../../game-mode/src/effects/spawn.js';
import { spawnWreckDebris } from '../../../game-mode/src/enemies/combat.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { late } from '../../../game-mode/src/late.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { carMaterial, carModel } from '../world-real/car-model.js';
import { paints } from '../world-real/parked-cars.js';
import { dropVertices } from '../webgl-resources.js';
import { partsMaterial } from '../world-real/parts.js';
import { carKinds, coachTones, crushedCoach, unpackCar } from './arrival-cars.js';
import { mapBuffers } from '../mapped/buffer-pool.js';
import { crumple, wayOf, ways } from './flat-car.js';

const zero = [0, 0], burnt = [.028, .026, .025];
/** 작업자가 넘긴 버퍼는 GPU 에 올린 뒤 버퍼 풀로 돌아온다. */
function received(shape) {
  for (const [, array] of shape) mapBuffers.adopt(array.buffer);
  return unpackCar(shape);
}

/** `cars` 는 작업자가 미리 구긴 차체다. 없으면 여기서 구긴다. */
export function crushedCars(shelf, mats, cars) {
  const up = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion(), tip = new THREE.Vector3(), scale = new THREE.Vector3(1, 1, 1), lean = new THREE.Euler();
  const matrix = new THREE.Matrix4(), impact = new THREE.Vector3(), paint = [0, 0, 0], { stock } = shelf;
  let coachDusk;
  // 사람 탄 차 한 벌. 달리던 차는 바퀴까지 있는 모형이다.
  for (const kind of carKinds) stock('moving ' + kind, carModel(kind), carMaterial('Crushed cars'), 16, true);
  const coachMaterial = partsMaterial('Crushed coach', mats.detail, [1.8, 2.44, -1.28]);
  shelf.own(coachMaterial);
  {
    const worn = Object.assign(carMaterial('Crushed paint'), { roughness: .74, metalness: .18 });
    shelf.own(worn);
    for (const [n, kind] of carKinds.entries()) ways.forEach((way, i) => {
      const shape = cars?.[n]?.[i];
      const geometry = shape ? received(shape) : crumple(shelf.model('moving ' + kind).geometry, way, { seed: n * 5 + i + 1 });
      stock('flat ' + kind + ' ' + i, dropVertices(geometry), worn, 24, true);
    });
    for (const [n, tone] of coachTones.entries()) {
      const shapes = cars?.[carKinds.length + n]?.map(received) ?? crushedCoach(tone);
      shapes.forEach((shape, i) => stock('flat coach ' + tone + ' ' + i, dropVertices(shape), coachMaterial, 2, false));
    }
    // 돌려주는 함수들이 이 함수의 변수를 함께 붙잡는다. 비우지 않으면 GPU 에 올린 뒤에도 차체 17.6MB가 남는다.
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
    if (!blown) return crush(car.kind, at, zero, paints[car.color].toArray(paint), { mine });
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
    /** 필로티 밑에 세워 둔 차. 자리 줄은 [x, y, z, 방향, 색, 차종]이다. */
    crushParked([x, y, z, facing, color, kind], offset, mine) {
      crush(kind, matrix.compose(tip.set(x, y, z), turn.setFromAxisAngle(up, facing), scale).elements, offset, paints[color].toArray(paint), { mine });
    },
    /** 지도의 버스가 어두워지는 값을 눌린 버스도 따른다. */
    know(mesh) { if (mesh.name === 'Coach') coachDusk = mesh.material.userData.dusk; },
    light() { if (coachDusk) coachMaterial.userData.dusk.value = coachDusk.value; },
  };
}

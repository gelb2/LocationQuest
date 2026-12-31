// 정본: [민간 차량](../../../design/BATTLE-CANON.md#민간-차량)
import { BufferAttribute, BufferGeometry, Float16BufferAttribute } from 'three';
import { busModel, busSize } from '../world-real/bus-model.js';
import { carModel } from '../world-real/car-model.js';
import { coach, coachesOf, civicKinds } from '../world-real/civic.js';
import { Parts } from '../world-real/parts.js';
import { crumple, ways } from './flat-car.js';

export const carKinds = ['sedan', 'suv', 'truck', 'van', 'bus'];
export const coachTones = coachesOf({ width: 0, look: civicKinds.버스터미널 }).map(row => row[2]);

export const wreckCarModel = kind => kind === 'bus' ? busModel() : carModel(kind);

/** 길이가 11.6m인 시내버스는 넓은 판을 성기게 나눠 눌린 모형의 삼각형을 트럭보다 적게 쓴다. */
export function crumpleCar(source, kind, way, seed) {
  return crumple(source, way, kind === 'bus' ? { edge: .85, wheel: busSize.radius, seed } : { seed });
}

/** 터미널 버스의 차체와 세 방향 파괴 형태를 준비한다. */
export function crushedCoach(tone) {
  const parts = new Parts();
  coach(parts, 0, -5.6, tone);
  const source = parts.build();
  try {
    return ways.map((way, i) => crumple(source, way, { edge: .85, wheel: .5, seed: 31 + i, turned: true }));
  } finally { source.dispose(); }
}

export function packCars(transfer) {
  const pack = geometry => Object.entries(geometry.attributes).map(([name, { array, itemSize, normalized, isFloat16BufferAttribute }]) => {
    transfer.push(array.buffer);
    return [name, array, itemSize, normalized, Boolean(isFloat16BufferAttribute)];
  });
  const cars = carKinds.map((kind, n) => {
    const source = wreckCarModel(kind);
    try { return ways.map((way, i) => pack(crumpleCar(source, kind, way, n * 5 + i + 1))); }
    finally { source.dispose(); }
  });
  // 달리던 차 뒤에 터미널의 고속버스 두 종류를 놓는다.
  for (const tone of coachTones) cars.push(crushedCoach(tone).map(pack));
  return cars;
}

export function unpackCar(attributes) {
  const geometry = new BufferGeometry();
  for (const [name, array, itemSize, normalized = false, half = array instanceof Uint16Array] of attributes) {
    geometry.setAttribute(name, half ? new Float16BufferAttribute(array, itemSize) : new BufferAttribute(array, itemSize, normalized));
  }
  geometry.userData.pooled = true;
  geometry.computeBoundingSphere();
  return geometry;
}

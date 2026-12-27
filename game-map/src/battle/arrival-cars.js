// 정본: [민간 차량](../../../design/BATTLE-CANON.md#민간-차량)
import { BufferAttribute, BufferGeometry } from 'three';
import { carModel } from '../world-real/car-model.js';
import { coach, coachesOf, civicKinds } from '../world-real/civic.js';
import { Parts } from '../world-real/parts.js';
import { crumple, ways } from './flat-car.js';

export const carKinds = ['sedan', 'suv', 'truck', 'van'];
export const coachTones = coachesOf({ width: 0, look: civicKinds.버스터미널 }).map(row => row[2]);

/** 터미널 버스의 차체와 세 방향 파괴 형태를 준비한다. */
export function crushedCoach(tone) {
  const parts = new Parts();
  coach(parts, 0, -5.6, tone);
  const source = parts.build();
  try {
    return ways.map((way, i) => crumple(source, way, { edge: .55, wheel: .5, seed: 31 + i, turned: true }));
  } finally { source.dispose(); }
}

export function packCars(transfer) {
  const pack = geometry => Object.entries(geometry.attributes).map(([name, { array, itemSize }]) => {
    transfer.push(array.buffer);
    return [name, array, itemSize];
  });
  const cars = carKinds.map((kind, n) => {
    const source = carModel(kind);
    try { return ways.map((way, i) => pack(crumple(source, way, { seed: n * 5 + i + 1 }))); }
    finally { source.dispose(); }
  });
  // 기존 승용차·승합차·화물차 순서는 그대로 두고 뒤에 두 종류의 버스만 더한다.
  for (const tone of coachTones) cars.push(crushedCoach(tone).map(pack));
  return cars;
}

export function unpackCar(attributes) {
  const geometry = new BufferGeometry();
  for (const [name, array, itemSize] of attributes) geometry.setAttribute(name, new BufferAttribute(array, itemSize));
  geometry.userData.pooled = true;
  geometry.computeBoundingSphere();
  return geometry;
}

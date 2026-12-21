// 정본: [민간 차량](../../../game-mode/README.md#민간-차량)
import { BufferAttribute, BufferGeometry } from 'three';
import { carModel } from '../world-real/car-model.js';
import { crumple, ways } from './flat-car.js';

export const carKinds = ['sedan', 'suv', 'truck', 'van'];

export function packCars(transfer) {
  return carKinds.map((kind, n) => {
    const source = carModel(kind);
    return ways.map((way, i) => {
      const geometry = crumple(source, way, { seed: n * 5 + i + 1 });
      return Object.entries(geometry.attributes).map(([name, { array, itemSize }]) => {
        transfer.push(array.buffer);
        return [name, array, itemSize];
      });
    });
  });
}

export function unpackCar(attributes) {
  const geometry = new BufferGeometry();
  for (const [name, array, itemSize] of attributes) geometry.setAttribute(name, new BufferAttribute(array, itemSize));
  geometry.userData.pooled = true;
  geometry.computeBoundingSphere();
  return geometry;
}

// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
import { billowPixels } from '../render/billows.js';
import { packCars } from './arrival-cars.js';

self.onmessage = ({ data: side }) => {
  const dust = billowPixels(side), transfer = [dust.buffer], cars = packCars(transfer);
  self.postMessage({ dust, cars }, transfer);
};

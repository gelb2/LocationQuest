// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
import { billowPixels } from './billows.js';
import { packCars } from './arrival-cars.js';

const dust = billowPixels(), transfer = [dust.buffer];
const cars = packCars(transfer);
self.postMessage({ dust, cars }, transfer);

import { field } from '../../../game-mode/src/field/hook.js';
import { waveRoster } from './course-waves.js';
import { modelDelivery, modelQueue, whileLoading, workerLanes } from './loading.js';
import { prepareUnits as prepare } from './unit-preparation.js';

export function prepareUnits(start, renderer, arrived) {
  return prepare(start, renderer, arrived, {
    seed: field.seed, waveRoster, modelDelivery, modelQueue, whileLoading, workerLanes,
  });
}

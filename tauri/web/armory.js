import { createArmoryStorage as armory } from '../../game-map/src/battle/armory-storage.js';
import { progress } from './records.js';

export const createArmoryStorage = options => armory(progress ? { idb: null, local: progress, ...options } : options);

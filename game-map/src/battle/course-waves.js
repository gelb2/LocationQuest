import { course } from './argos-course.js';
import { createWaveRules } from './waves.js';

export { liveLimit, kinds, attackDelay, nextSpawnSlot } from './waves.js';

export const { waveLevel, waveQueue, waveRoster } = createWaveRules(() => course.waves);

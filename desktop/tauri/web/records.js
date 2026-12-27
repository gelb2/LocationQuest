// 같은 전투 저장 시점과 무장고 판정을 쓰고, 두 기록이 마지막에 닿는 곳만 바꾼다.
import { battleStorage as records } from '../../../game-map/src/shared/storage.js';
import { createArmoryStorage as armory } from '../../../game-map/src/battle/armory-storage.js';
import { desktopFiles } from './files.js';

let local;
try { local = globalThis.localStorage; } catch { /* 이 판에서는 기기 설정만 기억하지 못한다. */ }
/* global __LQ_CHEAT__ */
const app = location.protocol === 'tauri:' || location.hostname === 'tauri.localhost';
const native = app && (!__LQ_CHEAT__ || globalThis.__probe?.stress?.files === true);
export const progress = native ? desktopFiles(local) : undefined;
progress?.prepare();
export const battleStorage = target => records(target ?? progress);
export const createArmoryStorage = options => armory(native ? { idb: null, local: progress, ...options } : options);

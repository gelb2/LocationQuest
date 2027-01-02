// 웹과 같은 저장 시점을 쓰고, 앱에서는 진행을 네이티브 파일에 적는다.
import { battleStorage as records } from '../../game-map/src/shared/storage.js';
import { appFiles } from './files.js';

export { cityStorage } from '../../game-map/src/shared/storage.js';

let local;
try { local = globalThis.localStorage; } catch { /* 이 판에서는 기기 설정만 기억하지 못한다. */ }
const native = location.protocol === 'tauri:' || location.hostname === 'tauri.localhost';
export const progress = native ? appFiles(local) : undefined;
progress?.prepare();
export const battleStorage = target => records(target ?? progress);

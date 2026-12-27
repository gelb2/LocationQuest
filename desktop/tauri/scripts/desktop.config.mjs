import map from '../../../game-map/vite.config.js';
import { desktopEdition } from './edition.mjs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
// 동시 시험만 정식판과 같은 파일 저장 모듈을 넣는다. 시험 폴더는 검증판이 따로 정한다.
const webStorage = process.env.LQ_CHEAT === '1' && process.env.LQ_APP_STRESS !== '1';
export default { ...map, plugins: [desktopEdition(root, webStorage), ...map.plugins] };

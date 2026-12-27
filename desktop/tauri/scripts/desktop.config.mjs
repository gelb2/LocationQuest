import map from '../../../game-map/vite.config.js';
import { desktopEdition } from './edition.mjs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));
export default { ...map, plugins: [desktopEdition(root, process.env.LQ_CHEAT === '1'), ...map.plugins] };

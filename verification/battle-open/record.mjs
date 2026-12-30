// 정본: [공용 지도와 두 모드](../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)
// 지금 일어나는 일을 golden.txt 에 적는다: node verification/battle-open/record.mjs
import { writeFileSync } from 'node:fs';
import { scenes } from './scenes.mjs';

let text = '';
for (const [name, scene] of Object.entries(scenes)) text += ['## ' + name, ...await scene(), ''].join('\n');
writeFileSync(process.argv[2] ?? new URL('golden.txt', import.meta.url), text);
process.exit(0);

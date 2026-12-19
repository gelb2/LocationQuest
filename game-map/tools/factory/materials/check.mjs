// 다섯 채에 T1~T5·T7을 돌린다(GPU 없이). 실패가 있으면 종료 코드 1.
//   node game-map/tools/factory/materials/check.mjs
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLibrary } from '../../../src/world-real/factory/material-library.js';
import { buildChecked } from '../../../src/world-real/factory/assemble.js';
import { specFromRecord } from '../../../src/world-real/factory/spec-from-record.js';

const five = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'five.json'), 'utf8')), lib = buildLibrary({ size: 64 });
let failed = 0;
for (const [key, { item, note }] of Object.entries(five)) {
  const { inspection, rounds, spec } = buildChecked(specFromRecord(item, lib), lib);
  const m = inspection.metrics;
  console.log(key, note, '|', spec.summary.preset, spec.summary.window, '| 삼각형 벽', m.tris, '유리', m.glassTris, '소품', m.propTris, '| 마감', m.layers.join(', '), '| 고친 횟수', rounds - 1, '|', inspection.pass ? '통과' : '실패 ' + inspection.problems.map(p => p.test + ' ' + p.message).join(' / '));
  if (!inspection.pass) failed++;
}
console.log(failed ? `${failed}채 실패` : '다섯 채 모두 통과');
process.exit(failed ? 1 : 0);

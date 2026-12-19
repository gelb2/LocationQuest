// 지붕 열 종류와 출입구 열 종류를 같은 건물에 하나씩 지어, 설정이 정한 대로 그려졌는지(문이 하나 이상, 지붕 모양 그대로) 센다.
//   node game-map/tools/factory/materials/kinds-check.mjs [청량리 열두 채도 함께 확인]
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLibrary } from '../../../src/world-real/factory/material-library.js';
import { buildParts } from '../../../src/world-real/factory/parts-mesh.js';
import { specFromRecord } from '../../../src/world-real/factory/spec-from-record.js';
import { settingsOf } from '../../../src/world-real/factory/exterior.js';

const lib = buildLibrary({ size: 64 }), here = dirname(fileURLToPath(import.meta.url));
const base = { id: 'gis_buildings/11230000900', source: 'gis_buildings', ring: [[0, 0], [10, 0], [10, 8], [0, 8], [0, 0]], holes: [], heightM: 7.2, floors: 2, use: '단독주택', structure: '철근콘크리트구조', year: 1998, roof: 'flat', shops: [] };
let bad = 0;
for (const shape of ['flat', 'gable', 'hip', 'shed', 'vault', 'dome', 'mansard', 'sawtooth', 'pyramid', 'hanok']) {
  const spec = specFromRecord({ ...base, settings: { facade: { preset: 'render-white' }, roof: { shape, color: '#7b4b3a' } } }, lib), out = buildParts(spec, lib);
  const ok = out.report.roofDrawn === shape; if (!ok) bad++;
  console.log('지붕', shape, '→', out.report.roofDrawn, ok ? '' : '불일치', '삼각형', out.facade.index.count / 3);
}
for (const type of ['glass', 'steel', 'shops', 'shutter', 'pilotis', 'canopy', 'arch', 'gate', 'open', 'none']) {
  const spec = specFromRecord({ ...base, floors: 3, heightM: 9.6, settings: { facade: { preset: 'render-white' }, entrance: { type } } }, lib), out = buildParts(spec, lib);
  const doors = out.report.edges.reduce((n, e) => n + e.doors, 0), ok = doors >= 1 && out.report.entrance; if (!ok) bad++;
  console.log('출입구', type, '→', out.report.entrance?.type, '문', doors, ok ? '' : '문 없음');
}
const twelve = JSON.parse(readFileSync(join(here, 'cheongnyangni.json'), 'utf8')); let none = 0, mismatch = 0;
for (const [key, { item }] of Object.entries(twelve)) {
  const settings = settingsOf(item), spec = specFromRecord({ ...item, settings }, lib), out = buildParts(spec, lib), doors = out.report.edges.reduce((n, e) => n + e.doors, 0);
  if (doors < 1) none++; if (out.report.roofDrawn !== settings.roof.shape) mismatch++;
  console.log(key, item.use, '지붕', settings.roof.shape, '→', out.report.roofDrawn, '| 입구', settings.entrance.type, '→', out.report.entrance?.type, '문', doors);
}
console.log(`문 없는 건물 ${none}, 지붕 모양이 설정과 다른 건물 ${mismatch}, 종류별 불일치 ${bad}`);
process.exit(none || mismatch || bad ? 1 : 0);

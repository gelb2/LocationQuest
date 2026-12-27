// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
// 집계에 사용한 원본 프레임을 동네별로 보존한다. 압축을 풀면 두 집계 대본을 다시 실행할 수 있다.
// RESULTS=.local-data/review node verification/battle-ruins/archive.mjs
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { output, spots } from './browser.mjs';
import { surfaceAt } from './materials.mjs';
import { driveName } from './drive.mjs';

const pack = process.argv.includes('--pack');
const sets = Object.entries(spots).map(([place, [region]]) => {
  const sources = ['자리-' + place, '자리-' + place + '-건물'];
  for (let i = 1; i <= 6; i++) for (const side of ['a', 'b']) {
    const prefix = [place, i, side].join('-');
    sources.push(prefix, prefix + '-chrome');
    for (const n of [0, 20, 40, 100, 128]) for (let k = 0; k < 6; k++) sources.push([prefix, n, k, '원본'].join('-'));
  }
  return [region, sources];
});
const parts = [];
for (let i = 1; i <= 6; i++) {
  const prefix = '부분-a-' + i;
  parts.push(prefix, prefix + '-chrome');
  for (let k = 0; k < 6; k++) for (let j = 0; j < 9; j++) parts.push([prefix, k, j, '원본'].join('-'));
}
sets.push(['parts', parts]);
const materials = [];
for (let i = 1; i <= 12; i++) {
  const prefix = ['을지로', i, surfaceAt(i)].join('-');
  materials.push(prefix, prefix + '-chrome');
  for (let k = 0; k < 6; k++) materials.push([prefix, 40, k, '원본'].join('-'));
}
sets.push(['materials', materials]);
for (const [place, [region]] of Object.entries(spots)) {
  const sources = [];
  for (let i = 1; i <= 6; i++) for (const side of ['a', 'b']) for (const n of [40, 128]) {
    const key = driveName(place, i, side, n);
    sources.push(key, key + '-chrome');
  }
  sets.push(['drive-' + region, sources]);
}
for (const [label, sources] of sets) {
  const file = join(import.meta.dirname, 'frames-' + label + '.json.gz');
  const source = key => join(output, key + '.json');
  if (pack) {
    const rows = Object.fromEntries(sources.map(key => [key, JSON.parse(readFileSync(source(key), 'utf8'))]));
    const text = JSON.stringify(rows);
    writeFileSync(file, gzipSync(text, { level: 9 }));
    assert.equal(gunzipSync(readFileSync(file)).toString(), text);
  } else {
    const rows = JSON.parse(gunzipSync(readFileSync(file)).toString());
    assert.deepEqual(Object.keys(rows), sources);
    for (const key of sources) {
      if (existsSync(source(key))) assert.deepEqual(JSON.parse(readFileSync(source(key))), rows[key], key);
      else writeFileSync(source(key), JSON.stringify(rows[key]) + '\n', { flag: 'wx' });
    }
  }
  console.log(label, sources.length, '개 파일', pack ? '압축' : '대조');
}

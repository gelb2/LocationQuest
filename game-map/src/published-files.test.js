// 정본: [땅 조각](../../design/TERRAIN-DATA-CANON.md#땅-조각)
// 목록이 가리키는 지도 파일이 저장소에 모두 있고, 내용의 해시가 이름과 같은지 조각을 빠짐없이 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';

const site = fileURLToPath(new URL('../public/', import.meta.url)), read = file => JSON.parse(readFileSync(file));
const digest = file => createHash('sha256').update(file.endsWith('.gz') ? gunzipSync(readFileSync(file)) : readFileSync(file)).digest('hex');

/** 땅 조각의 목록과 다른 점. */
function tileFaults(folder) {
  const { tiles } = read(join(folder, 'index.json')), faults = [];
  for (const [id, { layers }] of Object.entries(tiles)) {
    const files = new Set(readdirSync(join(folder, id)));
    const check = (file, hash) => { if (!files.delete(file)) faults.push(`${id}/${file} 없음`); else if (!digest(join(folder, id, file)).startsWith(hash)) faults.push(`${id}/${file} 내용이 이름과 다름`); };
    for (const [name, [hash, , packed]] of Object.entries(layers)) {
      const plain = `${name}-${hash.slice(0, 12)}.json`;
      check(files.has(plain) ? plain : plain + '.gz', hash);
      if (packed) check(`${name}-${packed}.bin.gz`, packed);
    }
    for (const file of files) faults.push(`${id}/${file} 목록에 없음`);
  }
  return faults;
}
/** 건물 설정과 부품 모형의 목록과 다른 점. */
function settingFaults(folder) {
  const { tiles } = read(join(folder, 'current.json')), files = new Set(readdirSync(join(folder, 'tiles'))), models = new Set(readdirSync(join(folder, 'models'))), used = new Set(), faults = [];
  for (const [id, hash] of Object.entries(tiles)) {
    const name = `${id}-${hash}.json.gz`, file = join(folder, 'tiles', name);
    if (!files.delete(name)) { faults.push(name + ' 없음'); continue; }
    if (digest(file).slice(0, 12) !== hash) faults.push(name + ' 내용이 이름과 다름');
    for (const { model } of Object.values(JSON.parse(gunzipSync(readFileSync(file))).buildings)) if (model?.id.startsWith('parts:')) used.add(model.id.slice(6) + '.json.gz');
  }
  for (const name of used) if (!models.has(name)) faults.push(`모형 ${name} 없음`); else if (digest(join(folder, 'models', name)).slice(0, 12) !== name.slice(0, 12)) faults.push(`모형 ${name} 내용이 이름과 다름`);
  for (const name of files) faults.push(name + ' 목록에 없음');
  return faults;
}

test('광주의 땅 조각 파일이 목록과 같다', () => assert.deepEqual(tileFaults(join(site, 'tiles')), []));
test('서울의 땅 조각 파일이 목록과 같다', () => assert.deepEqual(tileFaults(join(site, 'cities/seoul/tiles')), []));
test('서울의 건물 설정과 부품 모형 파일이 목록과 같다', () => assert.deepEqual(settingFaults(join(site, 'cities/seoul/buildings')), []));

test('목록만 바뀌고 파일이 따라오지 않은 병합을 찾아낸다', t => {
  const folder = mkdtempSync(join(tmpdir(), 'published-')); t.after(() => rmSync(folder, { recursive: true }));
  for (const name of ['tiles', 'models']) mkdirSync(join(folder, name));
  const text = JSON.stringify({ buildings: {} }), hash = createHash('sha256').update(text).digest('hex').slice(0, 12);
  writeFileSync(join(folder, 'tiles', `0_0-${hash}.json.gz`), gzipSync(text));
  const listed = tiles => { writeFileSync(join(folder, 'current.json'), JSON.stringify({ tiles })); return settingFaults(folder); };
  assert.deepEqual(listed({ '0_0': hash }), []);
  assert.deepEqual(listed({ '0_0': 'aaaaaaaaaaaa' }), ['0_0-aaaaaaaaaaaa.json.gz 없음', `0_0-${hash}.json.gz 목록에 없음`]);
});

// 정본: [서울 조각 검사](../../../../design/TERRAIN-DATA-CANON.md#서울-조각-검사)
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { mapZones } from '../zone-tiles.mjs';
import { zoneStructures } from './zone-structures.mjs';

for (const zone of ['nowon', 'yangcheon']) test(zone + ' 재시도 조각과 나머지 원본을 모두 대조', t => {
  const candidate = mkdtempSync(join(tmpdir(), 'lq-structures-'));
  t.after(() => rmSync(candidate, { recursive: true, force: true }));
  const [key, beside] = mapZones[zone];
  let path;
  function put(tile) {
    const raw = JSON.stringify({ tile, layer: 'structures', data: { buildings: ['candidate'] } });
    const hash = createHash('sha256').update(raw).digest('hex');
    mkdirSync(join(candidate, key), { recursive: true });
    path = join(candidate, key, 'structures-' + hash.slice(0, 12) + '.json');
    writeFileSync(path, raw);
    writeFileSync(join(candidate, 'index.json'), JSON.stringify({ tiles: { [key]: {
      center: [127, 37], layers: { structures: [hash, raw.length] } } } }));
  }
  put(key);
  const options = { candidate, selected: [key] };
  const staged = zoneStructures(zone, options);
  assert.deepEqual(Object.keys(staged.tiles).sort(), [...mapZones[zone]].sort());
  assert.deepEqual(staged.buildings(key), ['candidate']);
  assert.deepEqual(staged.buildings(beside), zoneStructures(zone).buildings(beside));
  assert.throws(() => zoneStructures(zone, { candidate }), /건물 층이 없다/);
  assert.throws(() => zoneStructures(zone, { candidate, selected: ['unrelated'] }), /구역 밖/);
  writeFileSync(path, 'replaced');
  assert.throws(() => staged.buildings(key), /해시/);
  put(beside);
  assert.throws(() => zoneStructures(zone, options).buildings(key), /주소/);
});

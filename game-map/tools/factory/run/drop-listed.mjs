// 정본: [지형 데이터와 렌더러 인계](../../../../design/TERRAIN-DATA-CANON.md)
// 뺄 도형 목록(corrections.json의 gone, overlapped.json, on-road.json, demolished.json)만 지금 공개된 서울 지도에 건다.
// new-buildings.mjs와 달리 새 건물을 세우지 않아 외벽 설정 묶음이 필요 없다. 조각의 건물 층(structures, edge)에서 도형을 빼고,
// overlapped.json의 take(뺀 쪽에만 있던 준공 연도와 이름)는 남는 건물에 옮긴다.
// 어디에도 그려지지 않게 된 건물의 설정과 그 건물만 쓰던 부품 모형을 지운다. 다시 돌려도 결과가 같다.
//   node run/drop-listed.mjs --check | --apply
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { canonical, hash12 } from '../verify/io.mjs';
import { correctTiles, corrections } from './corrections.mjs';
import { pointedAt } from './references.mjs';

const [mode, ...extra] = process.argv.slice(2);
assert.ok(!extra.length && ['--check', '--apply'].includes(mode), '--check 또는 --apply를 사용한다.');
const site = fileURLToPath(new URL('../../../public/cities/seoul/', import.meta.url));
const read = file => JSON.parse(readFileSync(file)), unzip = file => JSON.parse(gunzipSync(readFileSync(file)));
const indexFile = join(site, 'tiles/index.json'), currentFile = join(site, 'buildings/current.json');
const index = read(indexFile), current = read(currentFile);
assert.ok(!index.flight && !index.starts && !index.wide && !current.meshes, '배포 묶음을 만들기 전 지도 폴더를 사용한다.');

const fixed = corrections(), whole = key => key.replace(/:\d+$/u, '');
const gone = fixed.buildings.filter(one => one.gone), { drops } = fixed.overlaps;
assert.deepEqual(pointedAt(drops).filter(one => !one.where.startsWith('game-map/public/ads/')), [], '뺄 건물을 가리키는 번호가 남아 있다.');
const goneKeys = new Set(gone.map(one => one.key)), dropIds = new Set(drops.map(one => one.id));
const listed = [...new Set([...gone, ...drops].map(one => one.tile))];
const near = [...new Set(listed.flatMap(tile => { const [x, z] = tile.split('_').map(Number); return [-1, 0, 1].flatMap(i => [-1, 0, 1].map(j => `${x + i}_${z + j}`)); }))].filter(id => index.tiles[id]);

const layer = (from, id, name) => {
  const entry = from.tiles[id].layers[name];
  if (!entry) return [];
  const file = join(site, 'tiles', id, `${name}-${entry[0].slice(0, 12)}.json`);
  try { return unzip(file + '.gz').data.buildings ?? []; } catch (error) { if (error.code !== 'ENOENT') throw error; return read(file).data.buildings ?? []; }
};
const shapes = from => near.flatMap(id => ['structures', 'edge'].flatMap(name => layer(from, id, name).map(item => ({ tile: id, name, id: item.id, key: item.sourceId }))));
const isListed = item => goneKeys.has(item.key) || dropIds.has(item.id);
const before = shapes(index);

if (mode === '--check') {
  const waiting = before.filter(item => item.name === 'structures' && (goneKeys.has(item.key) || drops.some(one => one.tile === item.tile && one.id === item.id)));
  console.log(JSON.stringify({ 본조각: near.length, 아직선도형: waiting.length }));
  process.exit(waiting.length ? 1 : 0);
}

const { 바꾼층 } = correctTiles(join(site, 'tiles'), near, { buildings: gone, demolished: [], overlaps: { drops, take: fixed.overlaps.take } });
const after = shapes(read(indexFile)), held = new Set(after.map(item => `${item.tile} ${item.name} ${item.id}`));
const removed = before.filter(item => !held.has(`${item.tile} ${item.name} ${item.id}`));
assert.ok(removed.every(isListed), '목록에 없는 도형이 빠졌다.');
assert.equal(after.length + removed.length, before.length, '목록에 없는 도형이 늘었다.');
assert.ok(바꾼층.every(name => /\/(?:structures|edge)$/u.test(name)), `건물 층이 아닌 층이 바뀌었다: ${바꾼층}`);

// 설정은 조각에 그려지는 건물만큼만 둔다.
const drawn = Map.groupBy(after, item => item.tile), keys = new Set(removed.map(item => whole(item.key)));
let settings = 0, written = 0;
for (const id of near) {
  const file = join(site, 'buildings/tiles', `${id}-${current.tiles[id]}.json.gz`), body = unzip(file), kept = new Set((drawn.get(id) ?? []).map(item => item.key));
  const dead = Object.keys(body.buildings).filter(key => keys.has(key) && !kept.has(key));
  if (!dead.length) continue;
  for (const key of dead) delete body.buildings[key];
  const text = canonical(body), hash = hash12(text);
  rmSync(file);
  writeFileSync(join(site, 'buildings/tiles', `${id}-${hash}.json.gz`), gzipSync(text, { level: 9 }));
  current.tiles[id] = hash;
  settings += dead.length;
  written++;
}
const used = new Set();
for (const [id, hash] of Object.entries(current.tiles)) for (const { model } of Object.values(unzip(join(site, 'buildings/tiles', `${id}-${hash}.json.gz`)).buildings)) if (model) used.add(model.id.slice(6));
const unused = readdirSync(join(site, 'buildings/models')).filter(name => name.endsWith('.json.gz') && !used.has(name.slice(0, -8)));
for (const name of unused) rmSync(join(site, 'buildings/models', name));
if (written) { current.revision++; writeFileSync(currentFile, JSON.stringify(current)); }
const count = name => removed.filter(item => item.name === name).length;
console.log(JSON.stringify({ 본조각: near.length, 뺀본체도형: count('structures'), 뺀가장자리도형: count('edge'), 바꾼층: 바꾼층.length, 지운설정: settings, 바꾼설정파일: written, 뺀모형: unused.length, revision: current.revision }));

// 정본: [지형 데이터와 렌더러 인계](../../../../design/TERRAIN-DATA-CANON.md#땅-조각)
// --check는 두 조각의 현재 파일을 읽는다. --apply는 확인된 두 건의 가장자리와 설정만 고친다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { restoreCoordinates } from '../../../src/mapped/coordinate-stream.js';
import { encodeCoordinates } from '../../pack-tile-coordinates.mjs';
import { canonical, hash12 } from '../verify/io.mjs';
import { demolishedDrops, dropsFromEdge } from './corrections.mjs';
import { checkedLayer, digest, transaction } from './publication.mjs';
import { pointedAt } from './references.mjs';

const targets = {
  '-10_-12': 'gis_buildings/11320000036780:0',
  '-25_-2': 'gis_buildings/11500000125670:0',
};
const seoul = fileURLToPath(new URL('../../../public/cities/seoul/', import.meta.url));
const history = fileURLToPath(new URL('../../../.terrain-cache/repairs/demolished-edges/', import.meta.url));
const gzip = bytes => gzipSync(bytes, { level: 9 });

export function repairDemolishedEdges(site = seoul, { apply = false, journal = history } = {}) {
  const folder = join(site, 'tiles'), buildings = join(site, 'buildings');
  const listFile = join(folder, 'index.json'), currentFile = join(buildings, 'current.json');
  const tx = transaction(journal, [listFile, currentFile]);
  const index = JSON.parse(tx.original(listFile)), current = JSON.parse(tx.original(currentFile));
  assert.ok(!index.flight && !index.starts && !index.wide && !current.meshes, '배포 묶음을 만들기 전 지도 폴더를 사용한다.');

  const drops = demolishedDrops().filter(({ tile, id }) => targets[tile] === id);
  assert.deepEqual(new Set(drops.map(({ tile }) => tile)), new Set(Object.keys(targets)), '철거 명단에 두 도형이 있어야 한다.');
  assert.equal(drops.length, Object.keys(targets).length, '철거 도형 번호가 겹친다.');
  assert.ok(drops.every(drop => dropsFromEdge(drop, drop.tile)), '철거 도형을 남기는 규칙이 있다.');
  if (apply) assert.deepEqual(pointedAt(drops), [], '철거 도형의 참조가 남아 있다.');

  let edges = 0, settings = 0;
  const rows = [];
  for (const drop of drops) {
    const { tile, id } = drop, key = id.replace(/:\d+$/u, ''), { layers } = index.tiles[tile];
    const body = checkedLayer(folder, tile, 'structures', layers.structures).value;
    const edge = checkedLayer(folder, tile, 'edge', layers.edge);
    const match = item => item.id === id || item.sourceId === key;
    assert.ok(!body.data.buildings.some(match), tile + ' 본체에 철거 도형이 있다.');
    const copies = (edge.value.data.buildings ?? []).filter(match);
    assert.ok(copies.length <= 1 && copies.every(item => item.id === id && item.sourceId === key), tile + ' 철거 도형의 번호가 다르다.');

    const oldHash = current.tiles[tile], oldFile = join(buildings, 'tiles', tile + '-' + oldHash + '.json.gz');
    const oldBytes = readFileSync(oldFile), rawSettings = gunzipSync(oldBytes);
    assert.equal(hash12(rawSettings), oldHash, tile + ' 외벽 설정 해시가 다르다.');
    const book = JSON.parse(rawSettings);
    assert.equal(book.tile, tile, tile + ' 외벽 설정의 조각 번호가 다르다.');
    const entry = book.buildings[key];
    assert.ok(!entry?.keep && !entry?.model && !entry?.part && !entry?.o, tile + ' 보존할 외벽 설정이 있다.');
    rows.push({ tile, id, edge: copies.length, settings: Number(Boolean(entry)) });

    if (apply && copies.length) {
      edge.value.data.buildings = edge.value.data.buildings.filter(item => item.id !== id);
      const raw = Buffer.from(JSON.stringify(edge.value)), hash = digest(raw);
      const previous = [...edge.files.keys()].find(name => name.includes('.json'));
      const zipped = previous.endsWith('.gz');
      tx.stage(join(folder, tile, 'edge-' + hash.slice(0, 12) + '.json' + (zipped ? '.gz' : '')), zipped ? gzip(raw) : raw);
      const layerEntry = [hash, raw.length];
      if (layers.edge[2]) {
        const tight = encodeCoordinates(raw), packed = hash12(tight);
        assert.ok(raw.equals(restoreCoordinates(tight, raw.length)), tile + ' 좌표를 원문으로 복원하지 못했다.');
        tx.stage(join(folder, tile, 'edge-' + packed + '.bin.gz'), gzip(tight));
        layerEntry.push(packed);
      }
      for (const [name, bytes] of edge.files) tx.retire(join(folder, tile, name), bytes);
      layers.edge = layerEntry;
      edges++;
    }
    if (apply && entry) {
      delete book.buildings[key];
      const text = canonical(book), hash = hash12(text);
      tx.stage(join(buildings, 'tiles', tile + '-' + hash + '.json.gz'), gzip(text));
      tx.retire(oldFile, oldBytes);
      current.tiles[tile] = hash;
      settings++;
    }
  }
  if (edges) {
    index.revision = digest(JSON.stringify(index.tiles));
    tx.stage(listFile, JSON.stringify(index));
  }
  if (settings) {
    current.revision++;
    tx.stage(currentFile, JSON.stringify(current));
  }
  if (edges || settings) tx.commit();
  return { before: rows, changed: { edge: edges, settings }, clean: apply || rows.every(row => !row.edge && !row.settings) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, ...extra] = process.argv.slice(2);
  assert.ok(extra.length === 0 && ['--check', '--apply'].includes(mode), '--check 또는 --apply를 사용한다.');
  const result = repairDemolishedEdges(seoul, { apply: mode === '--apply' });
  console.log(JSON.stringify(result));
  if (!result.clean) process.exitCode = 1;
}

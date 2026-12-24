// 정본: [지형 데이터와 렌더러 인계](../../../../design/TERRAIN-DATA-CANON.md)
// 새 건물 목록(new-buildings.json)을 지금 공개된 서울 지도에 건다. 조각의 건물 층(structures, edge)과 건물 설정만 바꾸고 땅, 길, 나무, 거리 층은 그대로 둔다.
// 윤곽(parts)이 없는 줄은 지금 선 건물의 층수와 높이만 고친다. 그 건물의 외벽 설정도 새 높이로 다시 정한 것으로 바꾸고 틀린 높이로 만든 부품 모형은 뗀다.
// 다시 돌려도 결과가 같다. 땅 높이가 바뀐 뒤에 돌리면 새 건물의 바닥도 새 땅에 맞는다.
//   node run/new-buildings.mjs <외벽 설정 폴더> [도시 폴더]
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { checkSettings } from '../../../../src/shared/buildings/contract.mjs';
import { canonical, hash12 } from '../verify/io.mjs';
import { correctTiles, newBuildings } from './corrections.mjs';

const [shapes, site = new URL('../../../public/cities/seoul', import.meta.url).pathname] = process.argv.slice(2);
if (!shapes) throw Error('외벽 설정 폴더를 준다.');
const read = file => JSON.parse(readFileSync(file)), unzip = file => JSON.parse(gunzipSync(readFileSync(file)));
const rows = newBuildings(), index = read(join(site, 'tiles/index.json')), currentFile = join(site, 'buildings/current.json'), current = read(currentFile);
const near = new Set(rows.flatMap(({ tile }) => { const [x, z] = tile.split('_').map(Number); return [-1, 0, 1].flatMap(i => [-1, 0, 1].map(j => `${x + i}_${z + j}`)); }).filter(id => index.tiles[id]));
const { 바꾼층 } = correctTiles(join(site, 'tiles'), [...near], { buildings: rows, demolished: [] });
// 설정: 조각에 그려지는 건물(제 건물과 가장자리의 이웃 건물)만큼만 둔다.
const fresh = new Map(rows.filter(one => !one.gone).map(one => [one.key, one])), gone = new Set(rows.filter(one => one.gone).map(one => one.key)), made = new Map(), now = read(join(site, 'tiles/index.json'));
const settingOf = key => { const { tile } = fresh.get(key); if (!made.has(tile)) made.set(tile, unzip(join(shapes, tile + '.json.gz')).buildings); return made.get(tile)[key]; };
const layer = (id, name) => { const [digest] = now.tiles[id].layers[name], file = join(site, 'tiles', id, `${name}-${digest.slice(0, 12)}.json`); try { return unzip(file + '.gz').data; } catch (error) { if (error.code !== 'ENOENT') throw error; return read(file).data; } };
let written = 0;
for (const id of near) {
  const file = join(site, 'buildings/tiles', `${id}-${current.tiles[id]}.json.gz`), body = unzip(file), before = canonical(body);
  const drawn = [...layer(id, 'structures').buildings, ...(layer(id, 'edge').buildings ?? [])].map(item => item.sourceId), kept = new Set(drawn);
  for (const key of gone) if (!kept.has(key)) delete body.buildings[key];
  for (const key of kept) if (fresh.has(key)) {
    const value = settingOf(key), { ok, errors } = checkSettings(value ?? {});
    if (!value || !ok) throw Error(`${key} 설정이 없거나 형식이 다르다: ${JSON.stringify(errors)}`);
    body.buildings[key] = value;
  }
  const text = canonical(body), hash = hash12(text);
  if (text === before) continue;
  rmSync(file); writeFileSync(join(site, 'buildings/tiles', `${id}-${hash}.json.gz`), gzipSync(text, { level: 9 })); current.tiles[id] = hash; written++;
}
// 뺀 건물만 쓰던 부품 모형은 남기지 않는다.
const used = new Set(); for (const [id, hash] of Object.entries(current.tiles)) for (const { model } of Object.values(unzip(join(site, 'buildings/tiles', `${id}-${hash}.json.gz`)).buildings)) if (model) used.add(model.id.slice(6));
const unused = readdirSync(join(site, 'buildings/models')).filter(name => name.endsWith('.json.gz') && !used.has(name.slice(0, -8)));
for (const name of unused) rmSync(join(site, 'buildings/models', name));
if (written) { current.revision++; writeFileSync(currentFile, JSON.stringify(current)); }
console.log(JSON.stringify({ 세운건물: rows.filter(one => one.parts).length, 값만고친건물: rows.filter(one => !one.parts && !one.gone).length, 뺀도형: gone.size, 바꾼층: 바꾼층.length, 바꾼설정: written, 뺀모형: unused.length }));

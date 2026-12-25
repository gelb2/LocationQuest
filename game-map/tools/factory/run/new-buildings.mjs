// 정본: [지형 데이터와 렌더러 인계](../../../../design/TERRAIN-DATA-CANON.md)
// 새 건물 목록(new-buildings.json)을 지금 공개된 서울 지도에 건다. 조각의 건물 층(structures, edge)과 건물 설정만 바꾸고 땅, 길, 나무, 거리 층은 그대로 둔다.
// 윤곽(parts)이 없는 줄은 지금 선 건물의 층수와 높이만 고친다. 그 건물의 외벽 설정도 새 높이로 다시 정한 것으로 바꾸고 틀린 높이로 만든 부품 모형은 뗀다.
// 겹친 도형(overlapped.json)과 큰길 위에 적힌 도형(on-road.json), 헐린 건물(demolished.json)도 여기서 뺀다. 코스, 코드나 편집기에서 고친 값이 뺄 건물의 번호를 가리키면 아무것도 바꾸지 않고 멈춘다.
// 이미 선 건물은 1층 마감만 새 설정에서 받고 나머지 외벽 설정은 그대로 둔다. 설정 파일이 없는 조각은 건너뛴다.
// 바닥이 그려지는 땅에서 1m 넘게 벗어난 건물은 바닥을 옮긴다(bases.mjs).
// 다시 돌려도 결과가 같다. 땅 높이가 바뀐 뒤에 돌리면 새 건물의 바닥도 새 땅에 맞는다.
// 설정 없이 서게 될 건물이 하나라도 있으면 모두 적고, 아무것도 바꾸지 않고 멈춘다(unset.mjs). --check를 주면 이 검사까지만 한다.
//   node run/new-buildings.mjs <외벽 설정 폴더> [도시 폴더] [편집기에서 고친 값 파일] [--tiles=<먼저 구워 볼 조각,…>] [--check]
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { checkSettings } from '../../../../src/shared/buildings/contract.mjs';
import { FACADE_PRESETS } from '../shape/shared.mjs';
import { canonical, hash12 } from '../verify/io.mjs';
import { correctSettings, correctTiles, newBuildings, overlapped } from './corrections.mjs';
import { pointedAt } from './references.mjs';
import { movedBases } from './bases.mjs';
import { unsetBuildings } from './unset.mjs';
import { sceneOf } from '../../battle-starts.mjs';

const [shapes, site = new URL('../../../public/cities/seoul', import.meta.url).pathname, edits] = process.argv.slice(2).filter(one => !one.startsWith('--'));
const only = process.argv.find(one => one.startsWith('--tiles='))?.slice(8).split(','), wanted = one => !only || only.includes(one.tile);
if (!shapes) throw Error('외벽 설정 폴더를 준다.');
const read = file => JSON.parse(readFileSync(file)), unzip = file => JSON.parse(gunzipSync(readFileSync(file)));
const rows = newBuildings().filter(wanted), index = read(join(site, 'tiles/index.json')), currentFile = join(site, 'buildings/current.json'), current = read(currentFile);
const listed = overlapped(), overlaps = { drops: listed.drops.filter(wanted), take: listed.take.filter(wanted) }, whole = key => key.replace(/:\d+$/u, '');
// 광고 자리는 지도를 구운 뒤 다시 뽑으므로(tools/ads/ground-sites.mjs) 멈추지 않고 몇 곳인지만 적는다. 다시 뽑지 않으면 factory-corrections.test.js가 걸린다.
const all = pointedAt(overlaps.drops, edits && read(edits)), onAds = all.filter(one => one.where.startsWith('game-map/public/ads/')), pointed = all.filter(one => !onAds.includes(one));
if (pointed.length) throw Error(`뺄 건물을 가리키는 번호가 ${pointed.length}곳에 있다: ${pointed.slice(0, 8).map(one => `${one.key} (${one.where})`).join(', ')}`);
const shaped = Object.keys(index.tiles).filter(id => wanted({ tile: id }) && existsSync(join(shapes, id + '.json.gz')));
const near = new Set([...shaped, ...[...rows, ...overlaps.drops].flatMap(({ tile }) => { const [x, z] = tile.split('_').map(Number); return [-1, 0, 1].flatMap(i => [-1, 0, 1].map(j => `${x + i}_${z + j}`)); }).filter(id => index.tiles[id])]);
const fresh = new Map([...rows.filter(one => !one.gone).map(one => [one.key, one]), ...overlaps.take.map(({ id, tile }) => [whole(id), { tile }])]), gone = new Set([...rows.filter(one => one.gone).map(one => one.key), ...overlaps.drops.map(one => whole(one.id))]), made = new Map();
const shapeOf = tile => { if (!made.has(tile)) made.set(tile, existsSync(join(shapes, tile + '.json.gz')) ? unzip(join(shapes, tile + '.json.gz')).buildings : {}); return made.get(tile); }, settingOf = key => shapeOf(fresh.get(key).tile)[key];
const layer = (id, name, from) => { const [digest] = from.tiles[id].layers[name], file = join(site, 'tiles', id, `${name}-${digest.slice(0, 12)}.json`); try { return unzip(file + '.gz').data; } catch (error) { if (error.code !== 'ENOENT') throw error; return read(file).data; } };
const settingsNow = id => unzip(join(site, 'buildings/tiles', `${id}-${current.tiles[id]}.json.gz`)).buildings;
const unset = unsetBuildings([...near], { standing: id => layer(id, 'structures', index).buildings, raised: rows.filter(one => one.parts), gone: new Set(rows.filter(one => one.gone).map(one => one.key)), drops: overlaps.drops, fresh, have: settingsNow, made: shapeOf, valid: value => checkSettings(value).ok });
if (unset.length) throw Error(`외벽 설정 없이 서게 될 건물이 ${unset.length}채다:\n${unset.map(one => `${one.tile} ${one.key}${one.새설정 ? ' (새로 만든 설정에 없음)' : ''}`).join('\n')}`);
if (process.argv.includes('--check')) { console.log(JSON.stringify({ 본조각: near.size, 설정없는건물: 0 })); process.exit(); }
const { 바꾼층 } = correctTiles(join(site, 'tiles'), [...near], { buildings: rows, demolished: [], overlaps });
const standing = read(join(site, 'tiles/index.json')), moved = [...near].flatMap(id => movedBases(id, sceneOf(id, standing, pathToFileURL(site + '/'))));
if (moved.length) 바꾼층.push(...correctTiles(join(site, 'tiles'), [...near], { buildings: [], demolished: [], overlaps: { drops: [], take: moved } }).바꾼층);
// 설정: 조각에 그려지는 건물(제 건물과 가장자리의 이웃 건물)만큼만 둔다.
const now = read(join(site, 'tiles/index.json'));
const finishOf = name => FACADE_PRESETS.find(one => one.name === name)?.finish, sameLevels = (a, b) => a?.length === 1 && b?.length === 1 && a[0].from === 1 && a[0].to === 1 && b[0].from === 1 && b[0].to === 1;
/** 이미 선 건물의 1층 마감. 벽 몸통과 같은 마감이 되면 지금 것을 둔다. */
function groundOf(value, next) {
  const [old, fresh] = [value.facade?.levels, next?.facade?.levels];
  if (!sameLevels(old, fresh) || old[0].preset === fresh[0].preset || finishOf(fresh[0].preset) === (value.facade.finish ?? finishOf(value.facade.preset))) return false;
  value.facade.levels = fresh; return true;
}
let written = 0, refaced = 0;
for (const id of near) {
  const file = join(site, 'buildings/tiles', `${id}-${current.tiles[id]}.json.gz`), body = unzip(file), before = canonical(body);
  const drawn = [...layer(id, 'structures', now).buildings, ...(layer(id, 'edge', now).buildings ?? [])].map(item => item.sourceId), kept = new Set(drawn);
  for (const key of gone) if (!kept.has(key)) delete body.buildings[key];
  for (const key of kept) if (fresh.has(key)) {
    const value = settingOf(key), { ok, errors } = checkSettings(value ?? {});
    if (!value || !ok) throw Error(`${key} 설정이 없거나 형식이 다르다: ${JSON.stringify(errors)}`);
    body.buildings[key] = value;
  } else if (body.buildings[key] && groundOf(body.buildings[key], shapeOf(id)[key])) refaced++;
  correctSettings(id, body.buildings);
  const text = canonical(body), hash = hash12(text);
  if (text === before) continue;
  rmSync(file); writeFileSync(join(site, 'buildings/tiles', `${id}-${hash}.json.gz`), gzipSync(text, { level: 9 })); current.tiles[id] = hash; written++;
}
// 뺀 건물만 쓰던 부품 모형은 남기지 않는다.
const used = new Set(); for (const [id, hash] of Object.entries(current.tiles)) for (const { model } of Object.values(unzip(join(site, 'buildings/tiles', `${id}-${hash}.json.gz`)).buildings)) if (model) used.add(model.id.slice(6));
const unused = readdirSync(join(site, 'buildings/models')).filter(name => name.endsWith('.json.gz') && !used.has(name.slice(0, -8)));
for (const name of unused) rmSync(join(site, 'buildings/models', name));
if (written) { current.revision++; writeFileSync(currentFile, JSON.stringify(current)); }
console.log(JSON.stringify({ 세운건물: rows.filter(one => one.parts).length, 값만고친건물: rows.filter(one => !one.parts && !one.gone).length, 뺀도형: gone.size, 새1층마감: refaced, 옮긴바닥: moved.length, 바꾼층: 바꾼층.length, 바꾼설정: written, 뺀모형: unused.length, 다시뽑을광고자리: onAds.length }));

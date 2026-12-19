// 정본: [지형 데이터와 렌더러 인계](../../../../design/TERRAIN-DATA-CANON.md)
// 손으로 확인해 고친 건물(corrections.json)을 지도 조각과 건물 설정에 건다. 헐린 건물은 빼고, 다시 지은 건물은 윤곽·층수·높이·외벽을 바꾼다.
// 이미 건 조각에 다시 걸어도 결과가 같다. publish.mjs가 구역을 실은 뒤 부르고, 혼자서도 돌린다.
//   node tools/factory/run/corrections.mjs [--site <public/cities/seoul 자리>]
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { encodeCoordinates } from '../../pack-tile-coordinates.mjs';

const here = new URL('.', import.meta.url).pathname, sha = body => createHash('sha256').update(body).digest('hex');
const zipped = file => JSON.parse(gunzipSync(readFileSync(file)));
export const corrections = () => JSON.parse(readFileSync(join(here, 'corrections.json'))).buildings;

/** 빈 값(null)은 그 항목을 지운다. */
const patch = (into, values = {}) => { for (const [key, value] of Object.entries(values)) if (value === null) delete into[key]; else into[key] = value; return into; };

export function applyCorrections(site, list = corrections()) {
  const indexFile = join(site, 'tiles/index.json'), index = JSON.parse(readFileSync(indexFile)), currentFile = join(site, 'buildings/current.json'), current = JSON.parse(readFileSync(currentFile)), done = [];
  // 1. 조각의 건물. 이웃 조각의 가장자리(edge)에는 같은 건물의 사본이 있다: 헐린 것은 거기서도 뺀다.
  for (const [id, tile] of Object.entries(index.tiles)) for (const layer of ['structures', 'edge']) {
    const [east, south] = id.split('_').map(Number), near = list.filter(({ tile: at }) => { const [x, z] = at.split('_').map(Number); return layer === 'edge' ? Math.abs(x - east) < 2 && Math.abs(z - south) < 2 : at === id; });
    if (!near.length || !tile.layers[layer]) continue;
    const [digest, , packed] = tile.layers[layer], file = key => join(site, 'tiles', id, `${layer}-${key}`), old = file(digest.slice(0, 12)) + '.json.gz', text = gunzipSync(readFileSync(old)).toString(), body = JSON.parse(text), before = JSON.stringify(body);
    for (const one of near) {
      if (one.gone) body.data.buildings = (body.data.buildings ?? []).filter(item => item.sourceId !== one.key);
      else if (layer === 'structures') for (const item of body.data.buildings) if (item.sourceId === one.key) patch(item, one.record);
    }
    if (JSON.stringify(body) === before) continue;
    // 좌표의 소수 꼴(12.0)을 지키지 않아도 된다: 해시와 크기를 새로 적는다.
    const raw = Buffer.from(JSON.stringify(body)), hash = sha(raw), tight = encodeCoordinates(raw), key = sha(tight).slice(0, 12);
    rmSync(old); if (packed && existsSync(file(packed) + '.bin.gz')) rmSync(file(packed) + '.bin.gz');
    writeFileSync(file(hash.slice(0, 12)) + '.json.gz', gzipSync(raw, { level: 9 })); tile.layers[layer] = [hash, raw.length];
    if (packed) { writeFileSync(file(key) + '.bin.gz', gzipSync(tight, { level: 9 })); tile.layers[layer].push(key); }
    done.push(`${id}/${layer}`);
  }
  if (done.length) { index.revision = sha(JSON.stringify(index.tiles)); writeFileSync(indexFile, JSON.stringify(index)); }
  // 2. 건물 설정과 부품 모형.
  let changed = false;
  for (const id of new Set(list.map(one => one.tile))) {
    const from = join(site, 'buildings/tiles', `${id}-${current.tiles[id]}.json.gz`), all = zipped(from);
    for (const one of list.filter(each => each.tile === id)) {
      if (one.gone) { delete all.buildings[one.key]; continue; }
      const entry = all.buildings[one.key] = patch(all.buildings[one.key] ?? { v: 1 }, one.settings);
      if (!one.model) continue;
      const text = typeof one.model === 'string' ? readFileSync(join(here, '..', one.model), 'utf8') : JSON.stringify(one.model), hash = sha(text).slice(0, 12);
      writeFileSync(join(site, 'buildings/models', hash + '.json.gz'), gzipSync(text, { level: 9 })); entry.model = { id: 'parts:' + hash };
    }
    const text = JSON.stringify(all), hash = sha(text).slice(0, 12); if (hash === current.tiles[id]) continue;
    rmSync(from); writeFileSync(join(site, 'buildings/tiles', `${id}-${hash}.json.gz`), gzipSync(text, { level: 9 })); current.tiles[id] = hash; changed = true; done.push(`${id}/settings`);
  }
  if (changed) {
    current.revision = (current.revision ?? 0) + 1; writeFileSync(currentFile, JSON.stringify(current));
    const used = new Set(Object.entries(current.tiles).flatMap(([id, hash]) => Object.values(zipped(join(site, 'buildings/tiles', `${id}-${hash}.json.gz`)).buildings).map(each => each.model?.id?.replace('parts:', '')).filter(Boolean)));
    for (const name of readdirSync(join(site, 'buildings/models'))) if (!used.has(name.split('.')[0])) rmSync(join(site, 'buildings/models', name));
  }
  return done;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const at = process.argv.indexOf('--site');
  console.log(JSON.stringify({ 고친것: applyCorrections(at > 0 ? process.argv[at + 1] : join(here, '../../../public/cities/seoul')) }));
}

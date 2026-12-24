// 정본: [서울 관광코스](../../../QUEST-COURSE-CANON.md#서울-관광코스)
// 지도 조각 하나의 자료를 읽는다. 전투 도구를 부르지 않는다.
import { existsSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { tileLayers, tileScene } from '../../src/mapped/load-tiles.js';
import { withRailDecks, withViaducts } from '../../src/mapped/viaducts.js';

const city = new URL('../../public/cities/seoul/', import.meta.url), baked = (kind, id) => { const url = new URL(`../../src/world-real/${kind}/${id}.json`, import.meta.url); return existsSync(url) ? JSON.parse(readFileSync(url)) : undefined; }, kept = new Map();
const read = path => { const url = new URL(path, city); return JSON.parse(existsSync(url) ? readFileSync(url) : gunzipSync(readFileSync(new URL(path + '.gz', city)))); };
export const index = read('tiles/index.json');

function open(id) {
  const layers = Object.fromEntries(tileLayers.map(name => [name, read(`tiles/${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json`)]));
  return withViaducts(tileScene(index, id, layers), withRailDecks(baked('viaducts', id), baked('rail-decks', id)));
}
export const sceneOf = id => { if (!kept.has(id)) kept.set(id, open(id)); return kept.get(id); };

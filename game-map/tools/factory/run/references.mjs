// 정본: [지형 데이터와 렌더러 인계](../../../../design/TERRAIN-DATA-CANON.md)
// 건물 번호를 적어 둔 저장소 파일과 편집기에서 고친 값을 훑어, 지도에서 뺄 건물을 가리키는 곳을 찾는다.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

const repo = new URL('../../../../', import.meta.url).pathname;
const places = ['db/places', 'game-map/geodata', 'game-map/public/ads', 'game-map/src', 'game-mode/src', 'game-map/tools/factory/run/corrections.json'];
const number = /(?:gis_buildings\/\d+|ngii\/[A-Za-z0-9]+|osm\/(?:way|relation)\/\d+)(?::\d+)?/gu, own = key => key.replace(/:\d+$/u, '');
const files = path => !existsSync(path) ? [] : /\.(?:js|mjs|json)$/u.test(path) ? [path] : readdirSync(path, { withFileTypes: true }).flatMap(one => one.isDirectory() ? files(join(path, one.name)) : /\.(?:js|mjs|json)$/u.test(one.name) && !/\.test\.js$/u.test(one.name) ? [join(path, one.name)] : []);

/** 뺄 도형을 가리키는 곳 [{ key, where }]. 두 조각에 적힌 건물은 한쪽이 남으므로 보지 않는다. `edits` 는 편집기에서 고친 값이다. */
export function pointedAt(drops, edits, sources = places.flatMap(place => files(join(repo, place))).map(file => [relative(repo, file), readFileSync(file, 'utf8')])) {
  const gone = drops.filter(one => !one.stay), shapes = new Set(gone.map(one => one.id)), keys = new Set(gone.map(one => own(one.id))), found = [];
  for (const [where, text] of [...sources, ...edits ? [['편집기에서 고친 값', JSON.stringify(edits)]] : []]) for (const key of new Set(text.match(number) ?? [])) if (key.includes(':') ? shapes.has(key) : keys.has(key)) found.push({ key, where });
  return found;
}

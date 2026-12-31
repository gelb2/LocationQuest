// 정본: [지도 전투](../../design/BATTLE-CANON.md)
// 서울 조각 하나의 전용 모형을 지도와 같은 차례로 세우고 재질마다 한 메시로 묶는다. 화면은 없다. 받침(fixture.mjs)을 연 뒤에 부른다.
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const module = path => import(new URL('../../game-map/src/' + path, import.meta.url));
const T = await import('three');
const { partsHash } = await module('mapped/building-settings.js');
const { partsModel } = await module('world-real/factory/index.js');
const { smallParts } = await module('world-real/small-attributes.js');
const { packGroupSteps } = await module('world-real/part-spans.js');
const { drain } = await module('world-real/steps.js');

const city = new URL('../../game-map/public/cities/seoul/', import.meta.url), names = new Map();
function read(dir, name) {
  if (!names.has(dir)) names.set(dir, readdirSync(new URL(dir, city)));
  return JSON.parse(gunzipSync(readFileSync(new URL(names.get(dir).find(file => name.test(file)), new URL(dir, city)))));
}
const parts = new T.MeshStandardMaterial({ name: 'Building parts' }), walls = new T.MeshStandardMaterial({ name: 'Building part walls' });

/** 조각 `id` 에서 `keep` 이 고른 건물의 모형을 세운다. `find(id)` 는 전투의 건물 기록을 준다. */
export function modelTile(site, id, keep = () => true) {
  const settings = read('buildings/tiles/', new RegExp(`^${id}-`)).buildings, hashOf = item => partsHash(settings[item.sourceId]);
  const items = read(`tiles/${id}/`, /^structures-.*\.json\.gz$/).data.buildings.filter(item => hashOf(item) && keep(item)).map(item => ({ ...item, baseY: item.baseY ?? 0 }));
  const group = new T.Group();
  for (const item of items) {
    const { ring, holes, year, use, heightM, floors, sourceId } = item;
    const made = partsModel(read('buildings/models/', new RegExp(`^${hashOf(item)}\\.`)), { outlines: [ring], holes, year, use, heightM, floors });
    if (made.parts) smallParts(made.parts);
    for (const [geometry, material, name] of [[made.parts, parts, 'Parts model '], [made.wall, walls, 'Parts wall ']]) {
      if (!geometry) continue;
      const mesh = new T.Mesh(geometry, material);
      mesh.name = name + sourceId;
      mesh.position.y = item.baseY;
      mesh.userData.house = item.id;
      geometry.userData.whole = true;
      group.add(mesh);
    }
  }
  drain(packGroupSteps(group));
  const tile = site.open(id, items);
  tile.group = group;
  tile.partIds = new Set(items.map(item => item.id));
  for (const item of items) tile.replaced.add(item.id);
  site.field.joinRuins(tile, group);
  return { tile, group, find: key => tile.houses.find(b => b.item.id === key) };
}

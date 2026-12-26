// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { modelledIds, tileModules } from './world-real/tile-modules.js';
import { Group } from 'three';
import { buildingSteps } from './world-real/buildings.js';
import { districtPalette } from './mapped/spatial.js';
import { drain } from './world-real/steps.js';

const gone = () => Promise.reject(new TypeError('Failed to fetch dynamically imported module'));
const buildings = [{ id: 'gate', roof: 'hanok' }, { id: 'glass', role: 'greenhouse' }, { id: 'shop', roof: 'flat' }];

test('한옥 묶음을 못 받으면 한옥을 일반 건물로 남기고, 다른 묶음은 그대로 쓴다', async () => {
  const failed = [], square = {}, landmarks = {};
  const models = tileModules({ hanok: gone, gonjiam: async () => square, seoul: async () => landmarks });
  const found = await models.take(['hanok', 'gonjiam', 'seoul'], name => failed.push(name));
  assert.deepEqual(failed, ['hanok']);
  assert.equal(found.gonjiam, square);
  assert.equal(found.seoul, landmarks);
  assert.deepEqual(modelledIds(buildings, found.hanok), ['glass']);
  assert.deepEqual(modelledIds(buildings, {}), ['gate', 'glass']);
});

test('못 받은 묶음은 다음 조각이 다시 받고, 받은 묶음은 한 번만 받는다', async () => {
  let down = true, asked = 0;
  const hanok = {}, failed = [];
  const models = tileModules({ hanok: () => (asked++, down ? gone() : Promise.resolve(hanok)) });
  models.prefetch(['hanok']);
  await new Promise(resolve => setTimeout(resolve));
  assert.equal(asked, 1);
  assert.equal((await models.take(['hanok'], name => failed.push(name))).hanok, undefined);
  assert.deepEqual(failed, ['hanok']);
  down = false;
  const before = asked;
  models.prefetch(['hanok']);
  assert.equal((await models.take(['hanok'], assert.fail)).hanok, hanok);
  assert.equal((await models.take(['hanok'], assert.fail)).hanok, hanok);
  assert.equal(asked, before + 1);
});

test('빼지 않은 한옥은 벽과 지붕이 있는 건물로 나온다', () => {
  const ring = [[0, 0], [12, 0], [12, 8], [0, 8], [0, 0]];
  const hall = { id: 'osm/way/1:0', ring, holes: [], point: [6, 4], baseY: 10, heightM: 5, floors: 1, use: '단독주택', roof: 'hanok' };
  const triangles = hanok => {
    const group = new Group(), paint = {};
    drain(buildingSteps(group, [hall], { roof: paint, roofTile: paint, facades: districtPalette.map(() => paint) }, new Set(modelledIds([hall], hanok))));
    return group.children.reduce((sum, { geometry }) => sum + (geometry.index ?? geometry.attributes.position).count / 3, 0);
  };
  assert.equal(triangles({}), 0);
  assert.ok(triangles(undefined) >= 10);
});

test('지도는 묶음을 받은 뒤에 한옥을 빼고, 열린 뒤 이 도시의 묶음을 미리 받는다', async () => {
  const source = await readFile(new URL('./world-real/tile-world.js', import.meta.url), 'utf8');
  assert.ok(source.indexOf('yield models.take(') < source.indexOf('modelledIds(data.structures.buildings, oldTown)'));
  assert.doesNotMatch(source, /import\('\.\/(hanok|gonjiam|seoul-landmarks)\.js'\)/);
  assert.equal(source.match(/models\.prefetch\(cityModels\)/g).length, 3);
});

test('강이 있다는 표시와 강 높이는 다른 칸에 둔다', async () => {
  const source = (await Promise.all(['tile-world.js', 'tile-water.js'].map(name => readFile(new URL('./world-real/' + name, import.meta.url), 'utf8')))).join('\n');
  // river 는 거울에 비출 강이 있는 조각에만 선다. 높이 함수가 같은 칸에 들어가면 강 없는 조각도 거울을 찾다가 화면이 멈춘다.
  assert.deepEqual(source.match(/tile\.river = [^;]+/g), ['tile.river = true']);
  assert.match(source, /tile\.riverLevel = \(x, z\) =>/);
});

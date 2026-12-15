// 정본: 남산의 같은 필지에 있는 여러 건물
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { prepareNamsanBuildings } from './world-real/buildings.js';
import { storeys } from './mapped/facade-grid.js';
import { Parts } from './world-real/parts.js';
import { drawRelay, namsanTowerPlan, towerSite } from './world-real/street-buildings/namsan-tower.js';

const base = new URL('../public/cities/seoul/tiles/', import.meta.url);
const index = JSON.parse(readFileSync(new URL('index.json', base)));
function read(id) {
  const layers = tileLayers.map(name => {
    const [hash] = index.tiles[id].layers[name];
    const path = id + '/' + name + '-' + hash.slice(0, 12) + '.json.gz';
    return [name, JSON.parse(gunzipSync(readFileSync(new URL(path, base))))];
  });
  return tileScene(index, id, Object.fromEntries(layers));
}

function activate(data) {
  const [east, south] = data.manifest.anchor;
  data.manifest.namsanTower = [towerSite[0] - index.grid.west - east, index.grid.north - towerSite[1] - south];
  prepareNamsanBuildings(data);
}

function building(data, id) {
  return data.structures.buildings.find(item => item.sourceId === 'gis_buildings/' + id);
}

test('같은 필지의 24층 본관과 33㎡ 도형에 서로 다른 높이를 적용한다', () => {
  const tile = read('-13_-1');
  const small = building(tile, '11140000000240'), main = building(tile, '11140000123720');
  const original = structuredClone(main);
  prepareNamsanBuildings(tile);
  assert.equal(small.heightM, 111.9);
  activate(tile);
  assert.deepEqual([small.heightM, small.floors, small.heightQuality], [3.8, 1, 'display_estimate']);
  assert.deepEqual(original.ring[7], [123.81, 429.25]);
  original.ring[7] = [123.82, 429.25];
  original.vworldOutline = true;
  assert.deepEqual(main, original);
  activate(tile);
  assert.deepEqual(main, original);
  assert.equal(main.heightM, 111.9);
});

test('층수 원본이 있으면 그 층수에서 높이를 정하고, 이웃 조각의 복사본도 일치시킨다', () => {
  const tile = read('-13_0');
  const item = building(tile, '11170000086440');
  const edge = structuredClone(item);
  tile.edge.buildings.push(edge);
  activate(tile);
  assert.deepEqual([item.floors, item.heightM, item.heightQuality], [2, 7, 'register_floors']);
  assert.equal(edge.heightM, item.heightM);
});

test('서쪽 철탑은 8층 외벽을 대신하고 꼭대기는 기단에서 60m다', () => {
  const data = read('-12_0');
  assert.ok(!namsanTowerPlan(data, index.grid).relay);
  activate(data);
  const { relay, item, x, z, base } = namsanTowerPlan(data, index.grid);
  assert.equal(relay.sourceId, 'gis_buildings/11170000087930');
  assert.notEqual(relay.id, item.id);
  assert.equal(relay.heightQuality, 'osm_height');
  const p = new Parts();
  drawRelay(p, relay, x, base, z);
  assert.ok(p.position.every(Number.isFinite));
  const top = Math.max(...p.position.filter((_, i) => i % 3 === 1));
  assert.ok(Math.abs(top + base - relay.baseY - 60) < .01);
  assert.ok(p.index.length > 0 && p.index.length / 3 < 2000);
});

test('남산의 높은 층고를 창문 여러 층으로 나누지 않는다', () => {
  for (const [tile, id, floors, height, old] of [
    ['-13_1', '11170000099420', 5, 27.16, 8],
    ['-13_1', '11170000094780', 3, 24.85, 8],
    ['-12_-1', '11140000212750', 4, 21.22, 7],
  ]) {
    const data = read(tile), item = building(data, id);
    const edge = structuredClone(item);
    data.edge.buildings.push(edge);
    prepareNamsanBuildings(data);
    assert.equal(storeys(item).count, old);
    activate(data);
    for (const copy of [item, edge]) {
      assert.equal(copy.heightM, height);
      assert.deepEqual(storeys(copy), { count: floors, height: height / floors });
    }
  }
});

test('남산 수치지도에서 확인한 31개 도형만 층수를 바꾸고 동별 대장과 공사 중 도형을 보존한다', () => {
  const pairs = JSON.parse(readFileSync(new URL('../../verification/namsan/survey.json', import.meta.url)));
  const seen = new Set();
  for (const id of ['-13_-1', '-12_-1', '-11_-1', '-13_0', '-12_0', '-11_0', '-13_1', '-12_1']) {
    const data = read(id);
    activate(data);
    for (const item of data.structures.buildings) {
      if (item.heightQuality !== 'ngii_floors') continue;
      const key = item.sourceId.split('/')[1];
      const [, , count, ratio, decision] = pairs[key];
      if (decision === 'corroborated') {
        assert.ok(['11140000043100', '11140000155840', '11170000138890'].includes(key));
        assert.equal(count, 3);
        if (key === '11170000138890') assert.equal(item.role, 'apartments');
      } else if (decision === 'school') {
        assert.equal(item.name, '숭의초등학교');
        assert.equal(item.role, 'school');
        assert.equal(count, 5);
      } else {
        assert.equal(decision, 'survey');
        assert.ok(ratio >= .9);
      }
      assert.equal(item.floors, count);
      assert.equal(storeys(item).count, count);
      assert.ok(Math.abs(item.heightM - (3.2 * count + .6)) < .001);
      seen.add(key);
    }
  }
  const selected = Object.keys(pairs).filter(key => ['school', 'survey', 'corroborated'].includes(pairs[key][4]));
  assert.equal(selected.length, 31);
  assert.deepEqual([...seen].sort(), selected.sort());
});

test('삼원빌라와 같은 번호의 중구 도형에는 용산구 공동주택 정보를 적용하지 않는다', () => {
  const data = read('-13_0');
  const villa = building(data, '11170000082100'), school = building(data, '11170000088080');
  const other = { ...villa, sourceId: 'gis_buildings/11140000082100', heightQuality: 'register_height' };
  const copy = structuredClone(villa);
  data.edge.buildings.push(other, copy);
  prepareNamsanBuildings(data);
  assert.equal(villa.roof, 'hanok');
  activate(data);
  for (const b of [copy, villa]) {
    assert.deepEqual([b.role, b.use, b.roof, b.floors, b.structure, b.year],
      ['apartments', '공동주택', 'flat', 5, undefined, undefined]);
  }
  assert.deepEqual([school.role, school.floors, school.heightM], ['school', 4, 13.4]);
  assert.deepEqual([other.floors, other.heightM, other.heightQuality], [1, 3.8, 'display_estimate']);
});

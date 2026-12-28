// 정본: [파괴](../../design/BATTLE-CANON.md#파괴)
// 무너진 자리에 남는 벽과 파편이 서 있던 외벽의 마감을 잇는지, 필로티의 1층에 없던 벽을 세우지 않는지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { battle, seedRandom } from '../../verification/cut-alloc/fixture.mjs';
import { districtPalette } from './mapped/spatial.js';
import { skinOf } from './world-real/factory/exterior.js';

seedRandom();
const site = await battle(undefined, 24);
const { field } = site, { hueOf } = await import('./battle/ruin-paint.js'), { ruinRubble } = await import('./battle/ruin-rubble.js');
/** 강남역의 상아색 스투코 공동주택(조각 -8_6)과 같은 값. 용도와 연도로 고르면 붉은 벽돌이 나온다. */
const house = (id, x, settings) => ({
  id, baseY: 0, heightM: 18, floors: 6, year: 2002, use: '공동주택', source: 'gis_buildings', roof: 'flat', holes: [], point: [x, 0],
  ring: [[x - 7, -6], [x + 7, -6], [x + 7, 6], [x - 7, 6], [x - 7, -6]], ...settings && { settings },
});
const ivory = { facade: { preset: 'stucco-ivory', color: '#d5cec0', finish: 'stucco', window: 'pair' } };
const pilotis = { ...ivory, entrance: { type: 'pilotis' } };
const items = [house('gis_buildings/11680000147180:0', 0, ivory), house('gis_buildings/11680000147181:0', 60), house('gis_buildings/11680000147182:0', 120, pilotis)];
const puts = [];
globalThis.scrapPut = (shape, material, x) => puts.push({ material, x });
site.open('0_0', items);
const ruined = items.map((item, i) => {
  const b = field.near(i * 60, 0, 5).find(({ id }) => id === item.id);
  field.crash(b, { x: b.x, y: 1, z: b.z });
  site.step(900);
  assert.equal(b.state, 'ruined', item.id);
  return b;
});
const walls = b => b.rubbleMesh.userData.cuts;
const pieces = i => puts.filter(({ material, x }) => /^facade/.test(material) && Math.abs(x - i * 60) < 20).map(({ material }) => Number(material.slice(6)));

test('마감이 있는 건물의 잔해 벽은 서 있던 벽의 재질·마감·색으로 그린다', () => {
  const { window, skin, tint, trim } = skinOf(items[0]), found = walls(ruined[0]);
  assert.ok(found.length);
  for (const { material, geometry: { attributes, drawRange } } of found) {
    assert.equal(material, site.mats.facades[districtPalette.length + window]);
    for (const [name, value] of Object.entries({ skin, tint, trim })) for (const corner of [drawRange.start, drawRange.start + drawRange.count - 1])
      assert.deepEqual([...attributes[name].array.subarray(corner * 4, corner * 4 + 4)], value, name);
  }
});

test('파편은 팔레트 가운데 외벽과 가장 가까운 상아색 스투코를 쓴다', () => {
  const styles = new Set(pieces(0));
  assert.deepEqual([...styles], [4]);
  assert.equal(districtPalette[4].facade, '#dcd6c8');
  const [red, , blue] = hueOf(items[0]);
  assert.ok(red / blue < 1.25, `먼지와 잔조각이 붉다 ${red} ${blue}`);
});

test('마감이 없는 건물의 잔해는 용도와 연도로 고른 벽돌 그대로다', () => {
  const [wall] = walls(ruined[1]);
  assert.ok(districtPalette[site.mats.facades.indexOf(wall.material)].pattern.match(/brick|tile/));
  // 무너진 벽은 한 버퍼를 나눠 쓴다. 이 벽의 구간만 읽는다.
  const { attributes: { tint }, drawRange: { start, count } } = wall.geometry;
  assert.ok(count > 0 && tint.array.subarray(start * 4, (start + count) * 4).every(value => value === 0));
  assert.deepEqual([...new Set(pieces(1))], [site.mats.facades.indexOf(wall.material)]);
});

test('필로티 건물의 잔해에는 1층 벽을 세우지 않고 기둥과 파편만 남긴다', () => {
  assert.equal(walls(ruined[2]).length, 0);
  assert.ok(pieces(2).length > 3);
  assert.ok(puts.filter(({ x }) => Math.abs(x - 120) < 20).length > pieces(2).length);
});

test('잔해 벽의 자리를 미리 잡는 셈이 실제로 세운 벽과 같고, 필로티는 0이다', () => {
  const { wallSize } = ruinRubble(site.mats, {});
  const drawn = b => walls(b).reduce((sum, { geometry }) => sum + geometry.drawRange.count, 0);
  assert.deepEqual(ruined.map(wallSize), ruined.map(drawn));
  assert.ok(wallSize(ruined[0]) > 0);
  assert.equal(wallSize(ruined[2]), 0);
});

test('작은 집이 많이 무너져 골조가 한 묶음에 몰려도 넘치지 않게, 잔해 묶음마다 자리 전체를 상한으로 잡는다', () => {
  const asked = [];
  globalThis.batchAsked = (...row) => asked.push(row);
  ruinRubble(site.mats, { shards: [site.mats.facades[0]] }).reserve();
  delete globalThis.batchAsked;
  const [[, places]] = asked.filter(([kind]) => kind === '자리'), [[, pages]] = asked.filter(([kind]) => kind === '여분');
  const rubble = asked.filter(([kind, , , , cast, , still]) => kind === '묶음' && cast && still);
  assert.deepEqual(rubble.map(row => row[6]), Array(4).fill(places));
  assert.ok(pages * 256 >= places);
});

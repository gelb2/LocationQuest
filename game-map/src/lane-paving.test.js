// 정본: [지형 데이터와 렌더러 인계 · 블록 골목](../../design/TERRAIN-DATA-CANON.md#블록-골목)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import lanes from './mapped/lane-paving.json' with { type: 'json' };
import { lanePavingOf, ribbon, withLanePaving } from './mapped/lane-paving.js';

const site = new URL('../public/cities/seoul/tiles/', import.meta.url), index = JSON.parse(readFileSync(new URL('index.json', site)));
const layer = (id, name) => JSON.parse(gunzipSync(readFileSync(new URL(`${id}/${name}-${index.tiles[id].layers[name][0].slice(0, 12)}.json.gz`, site)))).data;

test('폭을 적으면 중심선에서 그 폭의 윤곽을 만든다', () => {
  assert.deepEqual(ribbon([[0, 0], [10, 0]], 3.2), [[0, 1.6], [10, 1.6], [10, -1.6], [0, -1.6], [0, 1.6]]);
  assert.equal(lanePavingOf('0_0'), undefined);
});

test('블록 골목은 표시만 바뀌고 길찾기가 읽는 값은 그대로다', () => {
  for (const [id, laid] of Object.entries(lanes)) {
    const data = { mobility: layer(id, 'mobility') }, before = structuredClone(data.mobility.roads);
    withLanePaving(data, laid);
    withLanePaving(data, laid);
    const changed = data.mobility.roads.filter(road => road.block);
    assert.deepEqual(changed.map(road => road.id).sort(), Object.keys(laid).sort(), '적힌 길이 조각에 있다');
    for (const [i, road] of data.mobility.roads.entries()) {
      for (const name of ['id', 'role', 'widthM', 'centerlines']) assert.deepEqual(road[name], before[i][name], `${road.id} ${name}`);
      if (!laid[road.id]) assert.deepEqual(road, before[i]);
      else assert.deepEqual(road.markings, []);
    }
  }
});

test('해밀턴 서쪽 골목의 면은 3.2m이고 호텔 윤곽에 걸치지 않는다', () => {
  const data = { mobility: layer('-12_2', 'mobility') }, hotel = layer('-12_2', 'structures').buildings.find(item => item.sourceId === 'gis_buildings/11170000300780');
  withLanePaving(data, lanePavingOf('-12_2'));
  const alley = data.mobility.roads.find(road => road.id === 'osm/way/239289183:0');
  const area = Math.abs(alley.ring.slice(1).reduce((sum, [x, z], i) => sum + alley.ring[i][0] * z - x * alley.ring[i][1], 0)) / 2;
  const length = alley.centerlines[0].slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - alley.centerlines[0][i][0], z - alley.centerlines[0][i][1]), 0);
  assert.ok(Math.abs(area / length - 3.2) < .1, `폭 ${area / length}`);
  const inside = (ring, [x, z]) => ring.slice(1).reduce((hit, [c, d], i) => { const [a, b] = ring[i]; return (b > z) !== (d > z) && x < (c - a) * (z - b) / (d - b) + a ? !hit : hit; }, false);
  assert.deepEqual(alley.ring.filter(point => inside(hotel.ring, point)), []);
});

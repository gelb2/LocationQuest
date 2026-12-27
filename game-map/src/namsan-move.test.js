// 정본: 남산 정상 부위별 정본 · 남산 서쪽 기념관과 성벽 전시관
// 첫 화면은 용산으로 열고, 동네를 옮길 때 지도를 다시 열지 않는다. 남산의 보정과 전용 모형은 조각의 자리로만 정해야 한다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
import { namsanTowerFrom, prepareNamsanBuildings } from './world-real/buildings.js';
import { seoulPlans } from './world-real/seoul-landmarks.js';
import { towerSite } from './world-real/street-buildings/namsan-tower.js';
import { tileGrounds } from './world-real/tile-grounds.js';

const root = new URL('../public/cities/seoul/tiles/', import.meta.url);
const index = JSON.parse(readFileSync(new URL('index.json', root)));
const { west, north, size } = index.grid;
const anchorOf = id => { const [column, row] = id.split('_').map(Number); return [(column + .5) * size, (row + .5) * size]; };
const marker = id => namsanTowerFrom({ anchor: anchorOf(id) }, index.grid, towerSite);

test('남산의 보정과 전용 모형이 있는 조각은 모두 타워의 자리를 안다', () => {
  for (const id of ['-12_0', '-12_1', '-13_0', '-13_1', '-11_0', '-11_1', '-12_-1', '-13_-1', '-11_-1']) {
    assert.ok(index.tiles[id], id);
    const [x, z] = marker(id), [east, south] = anchorOf(id);
    assert.ok(Math.abs(west + east + x - towerSite[0]) < 1e-6 && Math.abs(north - south - z - towerSite[1]) < 1e-6, id);
  }
});

test('먼 동네의 조각에는 남산의 보정을 쓰지 않는다', () => {
  const all = Object.keys(index.tiles), near = all.filter(marker);
  assert.ok(near.length >= 9 && near.length < 40, near.length + '개');
  for (const [name, spot] of Object.entries({ 강남역: [127.0276, 37.4979], 홍대: [126.9235, 37.554], 잠실: [127.1025, 37.513] })) {
    const id = all.reduce((best, each) => {
      const away = ({ center: [lon, lat] }) => Math.hypot((lon - spot[0]) * .79, lat - spot[1]);
      return away(index.tiles[each]) < away(index.tiles[best]) ? each : best;
    });
    assert.equal(marker(id), undefined, name + ' ' + id);
  }
});

test('조각의 자리로 정한 표식만으로 남산 서쪽의 전용 모형 넷이 더 선다', () => {
  const id = '-13_0', tile = tileScene(index, id, Object.fromEntries(tileLayers.map(name =>
    [name, JSON.parse(gunzipSync(readFileSync(new URL(id + '/' + name + '-' + index.tiles[id].layers[name][0].slice(0, 12) + '.json.gz', root))))])));
  const ground = tileGrounds(tile).terrainAt, standing = () => seoulPlans(tile, ground).filter(Boolean).map(({ name }) => name), before = standing();
  // 유적전시관은 명소 목록의 좌표로 서서 표식을 기다리지 않는다.
  assert.ok(before.includes('한양도성 유적전시관'));
  tile.manifest.namsanTower = namsanTowerFrom(tile.manifest, index.grid, towerSite);
  prepareNamsanBuildings(tile);
  assert.deepEqual(standing().filter(name => !before.includes(name)).sort(), ['남산케이블카 하부 승차동', '안중근의사기념관', '초전섬유 퀼트박물관', '회현체육센터']);
  assert.ok(before.every(name => standing().includes(name)));
});

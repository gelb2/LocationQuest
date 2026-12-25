// 정본: 남산 정상 부위별 정본 · 남산 정류장 표기
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { tileLayers, tileScene } from './mapped/load-tiles.js';
const root = new URL('../public/cities/seoul/tiles/', import.meta.url);
const index = JSON.parse(readFileSync(new URL('index.json', root)));
function read(id) {
  const tile = tileScene(index, id, Object.fromEntries(tileLayers.map(name => {
    const [hash] = index.tiles[id].layers[name];
    return [name, JSON.parse(gunzipSync(readFileSync(new URL(id + '/' + name + '-' + hash.slice(0, 12) + '.json.gz', root))))];
  })));
  tile.manifest.namsanTower = namsanTowerFrom(tile.manifest, index.grid, towerSite);
  return stopSites(tile, true);
}
import { stopSites } from './mapped/stop-sites.js';
import { stopPrints } from './world-real/stop-prints.js';
import { namsanTowerFrom } from './world-real/buildings.js';
import { towerSite } from './world-real/street-buildings/namsan-tower.js';

test('남산 정류장마다 표지판 하나에 서울시 번호를 쓰고 두 학교 이름을 보존한다', () => {
  const north = read('-13_0'), south = read('-13_1');
  for (const [sites, number] of [[north, '02146'], [north, '02147'], [south, '03203']]) {
    const selected = sites.filter(site => Number(site.number) === Number(number));
    assert.equal(selected.length, 1);
    assert.equal(selected[0].number, number);
    const sheet = { add(w, h, draw) {
      const text = [];
      if (w === 900 || w === 200) draw({
        fillRect() {}, beginPath() {}, roundRect() {}, fill() {},
        measureText: s => ({ width: s.length * 100 }), fillText: s => text.push(s),
      }, w, h);
      return text;
    } };
    const { bands, plates } = stopPrints(sheet, selected, () => '#000');
    assert.equal(bands[0][0], number);
    assert.equal(plates[0].at(-1), number);
    if (number === '03203') {
      assert.deepEqual(bands[0], [number, '용산중고.삼광초등학교']);
      assert.deepEqual(plates[0], ['용산중고', '삼광초등학교', number]);
    }
  }
});

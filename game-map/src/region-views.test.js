import test from 'node:test';
import assert from 'node:assert/strict';
import { cityFor, regionViews } from './mapped/city.js';

const city = id => cityFor(new URLSearchParams({ city: id }));

test('서울 구역은 주요 관광지와 25개 구로 나뉘고 빠지거나 겹치는 구역이 없다', () => {
  const seoul = city('seoul'), [places, districts] = regionViews(seoul);
  assert.deepEqual([places.title, districts.title], ['주요 관광지', '구 단위']);
  assert.deepEqual(places.regions.map(region => region.title), ['남산', '종로·광화문', '강남역·신논현', '동대문·흥인지문', '홍대', '삼성·코엑스', '청량리', '잠실']);
  assert.equal(districts.regions.length, 25);
  assert.ok(districts.regions.every(region => /^[가-힣]+구$/.test(region.title)));
  assert.deepEqual([districts.regions[0].title, districts.regions.at(-1).title], ['강남구', '중랑구']);
  assert.deepEqual(new Set([...places.regions, ...districts.regions]), new Set(seoul.regions));
  assert.equal(places.regions.length + districts.regions.length, seoul.regions.length);
});

test('광주는 목록이 하나다', () => {
  const gwangju = city('gwangju'), views = regionViews(gwangju);
  assert.equal(views.length, 1);
  assert.equal(views[0].regions, gwangju.regions);
});

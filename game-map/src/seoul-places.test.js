// 정본: [서울의 대표 장소](../../design/TERRAIN-DATA-CANON.md#서울의-대표-장소)
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileFetch as fetcher } from './file-fetch.js';
import { loadMappedScene, loadRegionPlaces } from './mapped/load-scene.js';

const base = new URL('../public/cities/seoul/data/', import.meta.url);
const regions = JSON.parse(await readFile(new URL('../geodata/cities/seoul/regions.json', import.meta.url)));
const placesOf = async id => (await loadRegionPlaces(new URL(id + '/', base).href, { fetcher })).places.landmarks;

test('서울 구역의 장소는 목록에 적은 대표 장소이고 적은 차례로 나온다', async () => {
  const all = [];
  for (const { id, featured } of regions) {
    const places = await placesOf(id);
    assert.ok(featured && places.length >= 3, id);
    assert.deepEqual(places.map(place => [place.ref, place.title]), Object.entries(featured), id);
    all.push(...places.map(place => place.title));
  }
  for (const name of ['경복궁', '창덕궁', '여의도공원', '서울숲']) assert.ok(all.includes(name), name);
  assert.deepEqual(all.filter(name => /네일|족발|의원|세무서|에스프레소|에스트레소|호텔|빌딩$|상가$|테니스장|배드민턴|Dorm|임시운영/u.test(name) && name !== '63빌딩'), []);
  assert.deepEqual(all.filter(name => /이태원|추모|참사/u.test(name)), []);
  assert.deepEqual(all.filter(name => /(^|\s)(구|옛|former)\s*청와대/iu.test(name)), []);
});

test('구역 그림 밖의 대표 장소는 3D 지도에만 있고, 2D 지도에도 한 곳 이상 남는다', async () => {
  for (const { id } of regions) {
    const scene = await loadMappedScene(new URL(id + '/', base).href, { fetcher }), [west, north, east, south] = scene.manifest.bounds;
    const { landmarks } = scene.places;
    assert.ok(landmarks.length >= 1, id);
    assert.ok(landmarks.every(({ point: [x, z] }) => x >= west && x <= east && z >= north && z <= south), id);
  }
  const flat = (await loadMappedScene(new URL('seongdong/', base).href, { fetcher })).places.landmarks.map(place => place.title);
  assert.ok(!flat.includes('서울숲') && (await placesOf('seongdong')).some(place => place.title === '서울숲'));
});

test('구역 도로 밖의 대표 장소로는 걷는 길을 긋지 않는다', async () => {
  const { reachesOnFoot } = await import('./mapped/walking-route.js');
  const data = await loadRegionPlaces(new URL('seongdong/', base).href, { fetcher }), at = title => data.places.landmarks.find(place => place.title === title);
  assert.equal(reachesOnFoot(data, at('서울숲')), false);
  assert.equal(reachesOnFoot(data, at('사근-용답간인도교')), true);
  // 미션은 구역 밖에 있어도 지금처럼 잇는다.
  assert.equal(reachesOnFoot(data, { id: 'mission', point: [5000, 0] }), true);
  // 구역을 옮긴 뒤에는 지도에 놓인 자리를 구역의 자리로 되돌려 보고, 미션도 구역 안이어야 한다.
  const shift = [10000, 0], [x, z] = at('사근-용답간인도교').point;
  assert.equal(reachesOnFoot(data, { ...at('사근-용답간인도교'), point: [x + 10000, z] }, shift), true);
  assert.equal(reachesOnFoot(data, at('사근-용답간인도교'), shift), false);
  assert.equal(reachesOnFoot(data, { id: 'mission', point: [5000, 0] }, shift), false);
});

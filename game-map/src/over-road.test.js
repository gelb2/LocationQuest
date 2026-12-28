// 정본: [서울](../../design/BATTLE-CANON.md#서울의-전투-지형)
// 길 위의 역과 요금소가 지도에서 빠지지 않고, 밑의 길을 막지 않는지 조각 자료로 확인한다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { Group } from 'three';
import { sceneOf, settingsOf } from '../tools/ads/real-shapes.mjs';
import { containsPoint } from './mapped/polygon-coverage.js';
import { liftCover, roadClearance, splitOverRoad } from './mapped/over-road.js';
import { roadCoverSteps } from './world-real/road-covers.js';
import { seoulPlans } from './world-real/seoul-landmarks.js';
import { tileGrounds } from './world-real/tile-grounds.js';

const root = join(import.meta.dirname, '../public/cities/seoul'), index = JSON.parse(readFileSync(join(root, 'tiles/index.json'))), settings = settingsOf(root);
const open = id => {
  const data = sceneOf(root, index, settings, id), { away, covers } = splitOverRoad(data), all = data.structures.buildings;
  data.structures.buildings = all.filter(item => !away.has(item.id));
  const { roadAt, terrainAt } = tileGrounds(data);
  return { data, all, away, covers, roadAt, terrainAt, lifted: covers.map(item => liftCover(item, data.mobility.roads, roadAt, terrainAt)) };
};
const named = (list, name) => list.find(item => item?.name === name);

test('왕십리역과 건대입구역은 밑의 길에서 5m 이상 떠서 서고 기둥은 차도 밖에 선다', () => {
  for (const [id, name] of [['-8_-1', '왕십리역'], ['-5_2', '건대입구']]) {
    const { data, lifted, roadAt } = open(id), station = named(lifted, name);
    assert.ok(station, name);
    let under = 0;
    for (const road of data.mobility.roads) if (road.widthM >= 9 && road.role !== 'footway') for (const line of road.centerlines ?? []) for (const point of line) if (containsPoint(station, point)) { under++; assert.ok(station.baseY >= roadAt(...point) + roadClearance - .01, name); }
    assert.ok(under > 0, name);
    assert.ok(station.heightM >= 3, name);
    assert.ok(station.posts.length >= 8, `${name} 기둥 ${station.posts.length}`);
    assert.equal(station.settings.facade.base, null, `${name}의 창을 기단이 가린다`);
    for (const [x, , z] of station.posts) for (const road of data.mobility.roads) if (road.widthM >= 9 && road.role !== 'footway') for (const line of road.centerlines ?? []) for (const [a, b] of line) assert.ok(Math.hypot(a - x, b - z) > road.widthM / 2, `${name} 기둥이 차도에 섰다`);
  }
});

test('땅속 상가는 그리지 않는다', () => {
  const { all, away, lifted } = open('-9_7');
  assert.ok(away.has(named(all, '강남역지하쇼핑센터').id));
  assert.equal(named(lifted, '강남역지하쇼핑센터'), undefined);
});

test('뚝섬 자벌레는 자기 건물 기록을 찾아 모형이 선다', () => {
  const { data, covers, terrainAt } = open('-5_3'), names = list => seoulPlans({ ...data, structures: { ...data.structures, buildings: list } }, terrainAt).map(plan => plan.name);
  assert.ok(named(covers, '자벌레'));
  assert.ok(names([...data.structures.buildings, ...covers]).includes('뚝섬 자벌레(한강이야기전시관)'));
});

test('길의 선이 잘못 지나가는 보통 건물은 띄우지 않는다', () => {
  const { lifted } = open('-17_10'), church = named(lifted, '관악교회');
  assert.ok(church);
  assert.equal(church.posts, undefined);
});

test('띄운 시설은 벽, 지붕, 밑면, 기둥이 모두 선다', () => {
  const { lifted, terrainAt } = open('-8_-1'), group = new Group(), key = name => ({ key: name, uuid: name });
  const mats = { roof: key('roof'), roofTile: key('tile'), bridge: key('bridge'), foundation: key('foundation'), facades: Array.from({ length: 40 }, (_, i) => key('facade ' + i)) };
  for (const _ of roadCoverSteps(group, lifted, mats, terrainAt)) ;
  const covers = group.children.find(({ name }) => name === 'Road covers');
  assert.ok(covers);
  covers.geometry.computeBoundingBox();
  assert.ok(Math.abs(covers.geometry.boundingBox.max.y - named(lifted, '왕십리역').baseY) < .01);
  assert.ok(group.children.some(({ material }) => material.key.startsWith('facade')));
});

test('서울에서 길을 덮은 건물은 빠진 까닭이 정해진 것만 그리지 않는다', { timeout: 600_000 }, () => {
  // 밑의 길이 6m 넘게 오르내려 평평한 바닥으로 덮을 수 없는 것.
  const steep = ['gis_buildings/11380000121680', 'ngii/row964743', 'ngii/row964774', 'osm/way/1106012373', 'osm/way/1106012390'];
  const found = [];
  for (const id of ['4_6', '4_7', '-7_10', '-9_11', '-20_-4', '-20_13', '-6_-14', '-21_12', '-5_-12']) {
    const { covers, lifted } = open(id);
    covers.forEach((item, i) => { if (!lifted[i]) found.push(item.sourceId); });
  }
  assert.deepEqual(found.sort(), steep);
});

// 정본: [서울 관광코스](../../QUEST-COURSE-CANON.md#서울-관광코스)
// 운영 화면에서 더한 장소의 자리와 길. 두 장소를 잇는 길 찾기가 도구 폴더에만 있던 코드에는 course-legs.js 가 없어 실패한다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { index, sceneOf } from '../tools/courses/scenes.mjs';
import courses from './explore/courses/courses.json' with { type: 'json' };
import { courseLegs, dotted, walkScene } from './mapped/course-legs.js';
import { centerOf } from './mapped/mode-address.js';
import { epsg5186, tileFrame } from './mapped/tile-index.js';
import { far, walkError } from '../../src/shared/seoul-tours/walk.mjs';

const box = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]], middle = [127, 37.55];
const at = (x, z) => centerOf(middle, [x, z]).map(value => +value.toFixed(6));
/** 조각 하나에 보도(`walks`)와 물(`water`)만 있는 동네. 가운데는 127, 37.55다. */
function town(walks, water = [], opened = []) {
  const [east, north] = epsg5186(...middle);
  const scene = { surface: { water: water.map(ring => ({ ring, holes: [] })) }, structures: { buildings: [] }, mobility: { roads: [] }, street: { roadSurfaces: walks.map(ring => ({ role: 'sidewalk', ring, holes: [] })), crosswalks: [], footbridges: [] } };
  const frame = { half: 480, middle: () => [0, 0], around: () => [{ id: '0_0' }], point: (lon, lat) => { const [x, y] = epsg5186(lon, lat); return [x - east, north - y]; } };
  return courseLegs(frame, async id => { opened.push(id); return scene; });
}

test('길에는 두 장소에서 8m 안과 100m마다 점을 둔다', () => {
  const line = [[0, 0], [250, 0], [250, 5]], points = dotted(line), whole = [line[0], ...points, line.at(-1)];
  assert.deepEqual(points.map(([x, z]) => [Math.round(x), z]), [[8, 0], [83, 0], [167, 0], [250, 0]]);
  assert.ok(whole.slice(1).every(([x, z], i) => Math.hypot(x - whole[i][0], z - whole[i][1]) <= 100));
  assert.deepEqual(dotted([[0, 0], [5, 0]]), []);
  assert.deepEqual(dotted([[0, 0], [12, 0]]), [[4, 0], [8, 0]]);
});

test('더한 장소는 200m 안의 이어진 걷는 길에 서고, 없으면 까닭을 준다', async () => {
  const legs = town([box(-300, -4, 300, 4)]), found = await legs.stand(at(10, 60));
  assert.ok(far(found.at, at(10, 60)) > 50 && far(found.at, at(10, 3)) < 4, String(found.at));
  assert.deepEqual(await legs.stand(at(10, 260)), { reason: 'none' });
});

test('길은 보도를 따라 돌아가고 서버의 검사를 지난다', async () => {
  const legs = town([box(-203, -200, -197, 3), box(-203, -3, 203, 3), box(197, -3, 203, 200)]), from = (await legs.stand(at(-200, -190))).at, to = (await legs.stand(at(200, 190))).at;
  const found = await legs.leg(from, to);
  assert.equal(walkError({ at: from }, { at: to, ...found }), undefined);
  assert.ok(found.metres > 740 && found.metres < 800, String(found.metres));
});

test('이어진 길이 없거나, 길 밖을 지나야 하거나, 너무 멀면 선을 긋지 않고 까닭을 준다', async () => {
  const west = box(-480, -4, -100, 4), east = box(100, -4, 480, 4), ends = [at(-450, 0), at(450, 0)], opened = [];
  assert.deepEqual(await town([west, east], [box(-10, -3000, 10, 3000)]).leg(...ends), { reason: 'cut' });
  assert.deepEqual(await town([west, east]).leg(...ends), { reason: 'rough' });
  assert.deepEqual(await town([west], [], opened).leg(at(-6000, -6000), at(6000, 6000)), { reason: 'far' });
  assert.deepEqual(opened, [], '너무 멀면 조각을 받지 않는다');
});

test('실제 조각에서 찾은 길은 미리 만든 길과 견줄 만하고 서버의 검사를 지난다', async () => {
  const legs = courseLegs(tileFrame(index, 'jongno'), async id => walkScene(sceneOf(id)));
  for (const course of [courses[0], courses.at(-1)]) {
    const [from, to] = course.stops, found = await legs.leg(from.at, to.at);
    assert.equal(walkError(from, { ...to, ...found }), undefined, `${from.name} ${to.name} ${found.reason}`);
    assert.ok(Math.abs(found.metres - to.metres) <= 20 + to.metres * .15, `${from.name} ${to.name} ${found.metres} ${to.metres}`);
  }
});

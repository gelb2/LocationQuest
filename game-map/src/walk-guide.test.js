// 정본: [화면 배치](../../design/UI-CANON.md#화면-배치)
import assert from 'node:assert/strict';
import test from 'node:test';
import { walkGuide } from './explore/walk/guide.js';
import { metresPerMinute } from './mapped/walking-route.js';

// 구역은 지도에서 (1000, 2000)에 놓이고, 길은 구역의 원점으로 x = 0..200 이다.
const shift = [1000, 2000];
const streets = { mobility: { roads: [{ centerlines: [[[0, 0], [100, 0], [200, 0]]] }], bridges: [] }, street: { crosswalks: [] } };
const place = (id, point, extra) => ({ id, title: id, point, ...extra });

function setup({ from, load = async () => streets, mission, lite = true } = {}) {
  const drawn = [], written = [];
  const status = { dataset: {}, set textContent(value) { written.push(value); } };
  const note = { dataset: {}, hidden: true, textContent: '' };
  const renderer = { route: points => drawn.push(points) };
  const now = { renderer, data: { lite, manifest: { bounds: [-600, -600, 600, 600] }, ...!lite && streets }, live: { self: { point: from }, mission } };
  const guide = walkGuide({ status, note, view: () => ({ ...now }), streets: load, paused: () => false });
  return { guide, drawn, written, note, now };
}

test('라이트 모드에서 다른 구역으로 옮겨도 지도의 자리로 길을 긋고 걷는 대로 고친다', async () => {
  let loads = 0;
  const { guide, drawn, note, now } = setup({ from: [1000, 2000], load: async () => { loads++; return streets; } });
  guide.reset(shift);
  guide.aim(place('끝', [1200, 2000], { ref: 'r' }));
  await guide.draw();
  assert.deepEqual(drawn.at(-1), [[1000, 2000], [1100, 2000], [1200, 2000]]);
  assert.equal(note.hidden, false);
  now.live.self.point = [1150, 2000];
  await guide.draw();
  assert.deepEqual(drawn.at(-1), [[1150, 2000], [1200, 2000]]);
  assert.equal(loads, 1);
});

test('처음 연 구역의 라이트 모드 길은 옮기지 않고 긋는다', async () => {
  const { guide, drawn } = setup({ from: [0, 0] });
  guide.aim(place('끝', [200, 0], { ref: 'r' }));
  await guide.draw();
  assert.deepEqual(drawn.at(-1), [[0, 0], [100, 0], [200, 0]]);
});

test('걷는 시간은 코스와 같은 1분 63m로 올림한다', async () => {
  assert.equal(metresPerMinute, 63);
  const { guide, written } = setup({ from: [0, 0], lite: false });
  guide.aim(place('끝', [200, 0]));
  await guide.draw();
  // 67m였다면 3분이다.
  assert.match(written.at(-1), /200m · 걸어서 4분/u);
});

test('구역을 옮긴 뒤에는 보이는 구역 밖의 미션까지 긋지 않는다', async () => {
  const mission = place('mission', [5000, 0]);
  const moved = setup({ from: [1000, 2000], mission });
  moved.guide.reset(shift);
  await moved.guide.draw();
  assert.deepEqual(moved.drawn, [undefined]);
  assert.equal(moved.note.hidden, true);
  const home = setup({ from: [0, 0], mission });
  await home.guide.draw();
  assert.deepEqual(home.drawn.at(-1).at(-1), mission.point);
});

test('길 자료를 받는 사이에 구역을 옮기면 아무것도 긋지 않는다', async () => {
  let arrive;
  const { guide, drawn, now } = setup({ from: [0, 0], load: () => new Promise(done => { arrive = done; }) });
  guide.aim(place('끝', [200, 0], { ref: 'r' }));
  const pending = guide.draw();
  now.data = { ...now.data };
  guide.reset(shift);
  arrive(streets);
  await pending;
  assert.deepEqual(drawn, []);
});

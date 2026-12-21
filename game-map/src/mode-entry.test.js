import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Vector3 } from 'three';
import { battleStart } from './battle/entry.js';
import { centerOf, mapModeAddress, readCenter } from './mapped/mode-address.js';
import { epsg5186, tileFrame } from './mapped/tile-index.js';
import { flightPeriod, flightPose, flightTiles, makeFlyover } from './world-real/flyover.js';

const local = name => new URL(name, import.meta.url);
const seoul = JSON.parse(readFileSync(local('../public/cities/seoul/tiles/index.json')));
const starts = JSON.parse(readFileSync(local('./battle/starts.json')));

test('시작 그림은 두 크기 예산 안에 있고 시작 선택은 직접 열리는 주소를 갖는다', () => {
  const html = readFileSync(local('./boot.inc'), 'utf8');
  assert.match(html, /<h1[^>]*>LocationQuest<\/h1>/);
  assert.match(html, /href="\/game-map\/index.html\?city=seoul&amp;view=3d" data-entry="explore"/);
  assert.match(html, /href="\/game-map\/index.html\?city=seoul&amp;view=3d&amp;operation=1" data-entry="battle"/);
  assert.ok(readFileSync(local('../public/entry/seoul.webp')).byteLength <= 400_000);
  assert.ok(readFileSync(local('../public/entry/seoul-mobile.webp')).byteLength <= 180_000);
});

test('지도 중심과 전차 위치는 주소를 오가고 코스와 시각을 유지한다', () => {
  const origin = [126.98, 37.55], wanted = [37.529, 126.96];
  const [x, y] = epsg5186(wanted[1], wanted[0]), [east, north] = epsg5186(...origin);
  const center = centerOf(origin, [x - east, north - y]);
  const link = mapModeAddress('?view=2d&run=a&clock=17:00&spot=37,127', 'seoul', 'yongsan', true, center);
  const query = new URLSearchParams(link);
  assert.deepEqual(readCenter(query.get('at')), wanted);
  assert.equal(query.get('run'), 'a');
  assert.equal(query.get('clock'), '17:00');
  assert.equal(query.get('view'), '3d');
  assert.equal(query.get('battle'), '1');
  assert.equal(query.has('spot'), false);
  assert.equal(new URLSearchParams(mapModeAddress(link, 'seoul', 'yongsan', false, center)).has('battle'), false);
  for (const value of ['37,', '37,130,1', '90.1,127', 'NaN,127']) assert.equal(readCenter(value), undefined);
});

test('서울의 기존 도로 시작 자리 중 지도 중심과 가장 가까운 곳에서 연다', () => {
  const frame = tileFrame(seoul, 'jongno'), city = { id: 'seoul' };
  for (const region of Object.keys(seoul.regions)) {
    const { at: [x, z], yaw } = starts[region];
    const [dx, dz] = frame.shift(region), at = [x + dx, z + dz];
    assert.deepEqual(battleStart(frame, { city, region: 'namsan', center: at }), { at, yaw }, region);
  }
});

test('8자 비행은 90초마다 같은 경로 위를 돌고 높이는 350~900m를 유지한다', () => {
  const eye = new Vector3(), target = new Vector3(), at = [];
  for (let seconds = 0; seconds <= flightPeriod; seconds += .25) {
    flightPose(seconds, 0, 0, eye, target);
    assert.ok(eye.y >= 350 && eye.y <= 900);
    assert.ok(eye.distanceTo(target) > 900);
    if (seconds === 0 || seconds === flightPeriod) at.push(eye.clone());
  }
  assert.ok(Math.hypot(at[0].x - at[1].x, at[0].z - at[1].z) < 280);
});

test('첫 비행은 가까운 조각을 먼저 받고 뒤 구간 조각은 등장 순서에 맞춘다', () => {
  const frame = tileFrame(seoul, 'yongsan');
  for (const [width, height] of [[1920, 1080], [390, 844], [844, 390]]) {
    const flight = makeFlyover(frame);
    flight.resize(width, height);
    const { ordered: plan, first: count } = flightTiles(flight, frame);
    const first = plan.slice(0, count);
    assert.ok(first.every(([, seconds]) => seconds === 0));
    assert.equal(count, width < height ? 4 : 6);
    assert.ok(first.some(([id]) => id === frame.at(flight.target.x, flight.target.z)));
    assert.ok(plan.some(([, seconds]) => seconds > 60));
    assert.equal(new Set(plan.map(([id]) => id)).size, plan.length);
    assert.deepEqual(plan.map(([, seconds]) => seconds), plan.map(([, seconds]) => seconds).sort((a, b) => a - b));
    const distances = first.map(([id]) => {
      const [x, z] = frame.middle(id);
      return Math.hypot(x - flight.camera.position.x, z - flight.camera.position.z);
    });
    assert.deepEqual(distances, [...distances].sort((a, b) => a - b));
  }
});

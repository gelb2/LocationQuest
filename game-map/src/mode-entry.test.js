import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { battleStart } from './battle/entry.js';
import { centerOf, mapModeAddress, readCenter } from './mapped/mode-address.js';
import { epsg5186, tileFrame } from './mapped/tile-index.js';
import { descentMs, flightDescent, flightTiles, makeFlyover, openingScene, openingTiles, landingArea } from './world-real/flyover.js';
import { hasMapEntry, mapEntry } from '../../src/shared/server/map-entry.mjs';

const local = name => new URL(name, import.meta.url);
const seoul = JSON.parse(readFileSync(local('../public/cities/seoul/tiles/index.json')));
const starts = JSON.parse(readFileSync(local('./battle/starts.json')));

test('시작 그림은 크기 예산 안에 있고 시작 선택은 직접 열리는 주소를 갖는다', () => {
  const html = readFileSync(local('./boot.inc'), 'utf8');
  assert.match(html, /<h1[^>]*>LocationQuest<\/h1>/);
  assert.match(html, /href="\/game-map\/index.html\?city=seoul&amp;view=3d" data-entry="explore"/);
  assert.match(html, /href="\/game-map\/index.html\?city=seoul&amp;view=3d&amp;operation=1" data-entry="battle"/);
  assert.ok(readFileSync(local('../public/entry/seoul.webp')).byteLength <= 400_000);
  for (const phone of ['seoul-phone', 'seoul-mobile']) assert.ok(readFileSync(local(`../public/entry/${phone}.webp`)).byteLength <= 180_000);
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

test('첫 화면은 초속 9m보다 느리게 미끄러지고, 한 번 오가면 같은 자리로 돌아온다', () => {
  const flight = makeFlyover(tileFrame(seoul, 'yongsan')), { camera, target } = flight, before = new Vector3(), start = camera.position.clone();
  for (let seconds = 0; seconds <= openingScene.period; seconds += .25) {
    before.copy(camera.position);
    flight.at(seconds);
    const speed = camera.position.distanceTo(before) / .25;
    assert.ok(speed < 9 && Math.abs(camera.position.y - start.y) < 1e-6, `${seconds}초: ${speed.toFixed(2)}m/s`);
    assert.ok(Math.abs(camera.position.distanceTo(target) - openingScene.reach) < 1e-6);
  }
  assert.ok(camera.position.distanceTo(start) < 1e-6);
});

test('첫 화면과 직접 연 지도는 같은 문서를 쓰고 주소가 시작 모드를 정한다', () => {
  const home = new URLSearchParams('debug'), battle = new URLSearchParams('operation=1');
  assert.equal(hasMapEntry(home), false);
  assert.equal(hasMapEntry(battle), true);
  assert.equal(mapEntry(home, false), '/game-map/home.html');
  assert.equal(mapEntry(battle, true), '/game-map/index.html');
  assert.equal(mapEntry(home, true), null);
});

test('하강은 현재 비행 시점에서 시작해 같은 카메라로 도착한다', () => {
  const camera = new PerspectiveCamera(53), target = new Vector3(1, 0, 1);
  camera.position.set(300, 750, 0);
  const end = { position: new Vector3(25, 185, -20), fov: 47 }, focus = new Vector3(20, 12, 2);
  const from = camera.position.clone(), step = flightDescent(camera, target, end, focus);
  assert.equal(step(0), false);
  assert.ok(camera.position.equals(from));
  assert.equal(step(descentMs / 2), false);
  assert.equal(camera.position.y, (from.y + end.position.y) / 2);
  assert.equal(step(descentMs), true);
  assert.ok(camera.position.equals(end.position) && target.equals(focus));
  assert.equal(camera.fov, end.fov);
});

test('첫 화면이 오가는 동안 어느 화면 크기에서도 지평선과 도시 밖이 들지 않고, 드는 조각은 데스크톱의 칸에 출발지와 함께 다 선다', () => {
  const frame = tileFrame(seoul, 'yongsan'), [x, z] = frame.point(126.990997, 37.566344), start = landingArea(frame, { x, z });
  for (const [width, height] of [[1920, 1080], [2560, 1080], [1024, 768], [1180, 820], [844, 390], [390, 844]]) {
    const flight = makeFlyover(frame);
    flight.resize(width, height);
    const seen = flightTiles(flight, frame);
    assert.equal(seen[0], frame.at(flight.target.x, flight.target.z));
    assert.deepEqual(seen.filter(id => !seoul.tiles[id]), [], width + '×' + height);
    assert.ok(openingTiles(seen, start).length <= 16, width + '×' + height + ': ' + openingTiles(seen, start).length);
    assert.equal(new Set(seen).size, seen.length);
  }
});

test('로딩에서 짓는 조각은 화면에 드는 것이 먼저이고 겹치면 한 번만 짓는다', () => {
  assert.deepEqual(openingTiles(['a', 'b'], ['b', 'start']), ['a', 'b', 'start']);
});

test('하강 전에 출발점에서 보이는 거리층이 걸친 이웃 조각도 준비한다', () => {
  const frame = tileFrame(seoul, 'yongsan');
  const site = (lon, lat) => {
    const [x, z] = frame.point(lon, lat);
    return landingArea(frame, { x, z });
  };
  assert.deepEqual(site(126.991, 37.5663), ['-12_-1', '-12_-2']);
  const [x, z] = frame.middle('-18_0');
  assert.deepEqual(landingArea(frame, { x, z }), ['-18_0']);
  assert.deepEqual(landingArea(frame, { x, z: z - 310 }), ['-18_0', '-18_-1']);
  const corner = landingArea(frame, { x: x - 480, z: z - 480 });
  assert.equal(corner[0], '-18_0');
  assert.deepEqual(new Set(corner), new Set(['-18_0', '-19_0', '-18_-1', '-19_-1']));
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { battleStart } from './battle/entry.js';
import { centerOf, mapModeAddress, readCenter } from './mapped/mode-address.js';
import { epsg5186, tileFrame } from './mapped/tile-index.js';
import { cutAhead, descentMs, flightDescent, flightTiles, makeFlyover, openingTiles, landingArea } from './world-real/flyover.js';
import { hasMapEntry, homePage, mapEntry, standaloneEntry } from '../../src/shared/server/map-entry.mjs';
import { pageEntry } from './shared/page-entry.js';

const local = name => new URL(name, import.meta.url);
const seoul = JSON.parse(readFileSync(local('../public/cities/seoul/tiles/index.json')));
const starts = JSON.parse(readFileSync(local('./battle/starts.json')));

test('시작 그림은 크기 예산 안에 있고 시작 선택은 주소 없는 단추다', () => {
  const html = readFileSync(local('./boot.inc'), 'utf8'), menu = html.slice(html.indexOf('<nav '), html.indexOf('</nav>'));
  assert.match(html, /<h1[^>]*>LocationQuest<\/h1>/);
  assert.deepEqual([...menu.matchAll(/<button type="button" data-entry="([^"]+)"/g)].map(([, name]) => name), ['explore', 'battle']);
  assert.match(menu, /<button type="button" data-entry="explore" data-say="둘러보기">둘러보기<\/button>/);
  assert.match(menu, /<button type="button" data-entry="battle" data-say="아르고스 투입">아르고스 투입<\/button>/);
  assert.equal(menu.match(/<button /g).length, 3, '두 시작 단추와 도시를 넘기는 단추뿐이다');
  assert.match(menu, /<button class="boot-turn" type="button" data-city="seoul" aria-labelledby="boot-turn-label boot-turn-city">[\s\S]*id="boot-turn-label" data-say="도시 지도" hidden>[\s\S]*id="boot-turn-city">[\s\S]*data-name="seoul" data-say="서울">[\s\S]*data-name="gwangju" data-say="경기도 광주시" data-off>/);
  assert.doesNotMatch(menu, /<a\b|<form\b|href=|index\.html/, '새 탭으로 열거나 복사할 주소가 없다');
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

test('주소는 서버가 보낼 문서만 고른다. 모드는 entry-pass.js 가 정한다', () => {
  const home = new URLSearchParams('debug'), battle = new URLSearchParams('operation=1');
  assert.equal(hasMapEntry(home), false);
  assert.equal(hasMapEntry(battle), true);
  assert.equal(mapEntry(home, false), '/game-map/home.html');
  assert.equal(mapEntry(battle, true), '/game-map/index.html');
  assert.equal(mapEntry(home, true), null);
});

test('mode entry starts at home and gates direct mode documents for both standalone and legacy apps', () => {
  for (const mode of ['explore', 'battle']) for (const native of [true, false]) for (const address of [homePage, standaloneEntry(mode)]) {
    const place = new URL(address, 'tauri://localhost/');
    const win = { location: place, history: { state: null }, fetch: async () => ({ ok: true }) };
    win.top = win;
    if (native) Object.defineProperty(win, '__LQ_ENTRY_MODE__', { value: mode });
    const old = [Object.getOwnPropertyDescriptor(globalThis, 'window'), Object.getOwnPropertyDescriptor(globalThis, 'location')];
    try {
      Object.defineProperty(globalThis, 'window', { configurable: true, value: win });
      Object.defineProperty(globalThis, 'location', { configurable: true, value: place });
      const entry = pageEntry();
      assert.equal(entry.entered, 'home');
      assert.equal(entry.configuration.get('city'), address === homePage ? null : 'seoul');
      assert.equal(entry.standalone, native ? mode : undefined);
      assert.equal(entry.tool, false);
    } finally {
      for (const [i, key] of ['window', 'location'].entries()) {
        if (old[i]) Object.defineProperty(globalThis, key, old[i]);
        else delete globalThis[key];
      }
    }
  }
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
  const near = cutAhead(end.position.y - focus.y);
  assert.ok(Math.abs(camera.near - near) <= near * .04, `near ${camera.near}, 도착 높이의 값 ${near}`);
  const expected = camera.clone();
  expected.updateProjectionMatrix();
  assert.deepEqual(camera.projectionMatrix.elements, expected.projectionMatrix.elements);
});

test('첫 화면이 구도를 다 훑는 동안 어느 화면 크기에서도 지평선과 도시 밖이 들지 않고, 드는 조각은 데스크톱의 칸에 출발지와 함께 다 선다', () => {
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

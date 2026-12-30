// 정본: [화면 배치](../../design/UI-CANON.md#화면-배치)
// 탐색에서 켠 것이 전투와 첫 화면의 비행에 남지 않는지 본다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { preparationGuard, reopensFor } from './mapped/one-mode.js';
import { regionAddress } from './mapped/mode-address.js';
import { makeBeacon } from './world-real/beacon.js';
import { makeRouteLine } from './world-real/route-line.js';
import { locateButton } from './explore/walk/locate.js';
import { mapPicture } from './world-real/map/picture.js';
import { placeShots } from './world-real/map/places.js';
import { stopSubjects } from './world-real/bus-stops.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8'), none = () => {};
/** 진짜 mapPicture 로 지도 한 장을 그린다. `session` 은 전투, `flying` 은 첫 화면의 비행이다. */
function drawn(marks, { session, near = false } = {}) {
  const camera = near ? new THREE.PerspectiveCamera() : new THREE.OrthographicCamera(), world = { film: { resize: none, render: none, picture: {} }, lower: none, update: none, beforePicture: none, wove: 0 };
  mapPicture({ renderer: { getSize: none }, world, stage: { clientWidth: 0, clientHeight: 0 }, cameras: { camera, target: {}, resize: none }, flight: { resize: none }, hover: { resize: none }, gate: { mark: none, drawn: none },
    mode: () => session && { now: { camera, target: {}, drawn: { begin: none, end: none }, picture: none }, resize: none }, boards: { update: none, measure: none }, sample: { before: none, after: none }, places: { close: near }, reduced: true, still: false })
    .draw(1, { settle: none, pins: { draw: none, update: none }, ...marks }, false);
}

const enterFlight = read('./world-real/map/flight-entry.js').match(/async enter\(\) \{[\s\S]*?\n    \},/)[0];

test('고른 장소의 고리와 빛기둥은 탐색에서만 보인다', () => {
  const scene = new THREE.Scene(), beacon = makeBeacon(scene, () => 0), route = { follow: none, draw: none };
  try {
    beacon.show([10, 20]);
    drawn({ beacon, route });
    assert.equal(scene.children[0].visible, true, '탐색');
    drawn({ beacon, route }, { near: true });
    assert.equal(scene.children[0].visible, false, '가까이 본 장소');
    drawn({ beacon, route }, { session: true });
    assert.equal(scene.children[0].visible, false, '전투');
  } finally { beacon.dispose(); }
});

test('걷는 길은 탐색에서만 보이고, 전투 중에 새로 온 길도 돌아온 뒤에 보인다', () => {
  const scene = new THREE.Scene(), line = makeRouteLine(scene, { levels: () => [0] }), group = scene.children[0];
  try {
    line.show([[0, 0], [30, 0]]);
    assert.equal(group.visible, true);
    line.draw(false);
    assert.equal(group.visible, false, '전투');
    line.show([[0, 0], [60, 0]]);
    line.follow(new THREE.OrthographicCamera());
    assert.equal(group.visible, false, '전투 중에 바뀐 길');
    line.draw(true);
    assert.equal(group.visible, true, '돌아온 탐색');
    line.show();
    line.draw(true);
    assert.equal(group.visible, false, '지운 길');
  } finally { line.dispose(); }
  const seen = [], beacon = { draw: none, tick: none }, route = { follow: none, draw: on => seen.push(on) };
  drawn({ beacon, route }); drawn({ beacon, route }, { session: true });
  assert.deepEqual(seen, [true, false]);
  assert.match(read('./world-real/map/marks.js'), /rest\(\) \{ beacon\.draw\(true\); route\.draw\(false\); \}/);
  assert.match(enterFlight, /marks\?\.rest\(\);/);
});

test('전투와 첫 화면에서 온 위치는 적기만 하고 카메라와 장소 판을 움직이지 않는다', () => {
  const run = (offstage, holds) => {
    const calls = [], note = name => () => calls.push(name), button = Object.assign(new EventTarget(), { setAttribute: none });
    let answer;
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { geolocation: { watchPosition: found => { answer = found; } } } });
    locateButton(button, { tell: none, open: note('판'), offstage: () => offstage, move: () => holds, found: note('카메라'), moved: note('그림'), off: none });
    button.dispatchEvent(new Event('click'));
    answer({ coords: {} });
    return calls;
  };
  assert.deepEqual(run(false, true), ['카메라']);
  assert.deepEqual(run(false, false), ['판']);
  assert.deepEqual(run(true, true), []);
  assert.deepEqual(run(true, false), []);
});

test('구역을 옮기면 주소에서 옛 자리를 지운다', () => {
  const next = new URLSearchParams(regionAddress('?city=seoul&view=3d&region=jongno&at=37.571600,126.976900&spot=1,2&name=a&light=day', 'gangnam'));
  assert.deepEqual(Object.fromEntries(next), { city: 'seoul', view: '3d', region: 'gangnam', light: 'day' });
  const move = read('./explore/index.js').match(/function showMoved\([\s\S]*?\n  \}/)[0];
  assert.match(move, /history\.replaceState\(null, '', regionAddress\(location\.search, id\)\);/);
});

test('준비하다 닫힌 탭의 표시를 다음 전투 문서가 준비한 뒤 지운다', () => {
  const kept = new Map([['lq:battle-preparing', '1']]), store = { getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: key => kept.delete(key) };
  const guard = preparationGuard(store, new EventTarget()), turn = () => reopensFor({ touch: true, next: true, tiled: true, closed: guard.closed });
  assert.equal(turn(), true, '아직 준비하지 못한 페이지');
  guard.ready();
  assert.equal(turn(), false);
  assert.equal(preparationGuard(store, new EventTarget()).closed, false, '다음 페이지');
  assert.match(read('./battle/on-page/page.js'), /await Promise\.all\(\[preparing, !direct && candidate\.mode\.prepareBattle\(\)\]\);\s+field\.guard\.ready\(\);/);
});

test('준비가 끝난 뒤에도 그래픽 연결이 끊겨 다시 여는 표시는 남긴다', async () => {
  const kept = new Map(), store = { getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: key => kept.delete(key) };
  const guard = preparationGuard(store, new EventTarget());
  guard.ready();
  await guard.run(() => guard.keep());
  assert.equal(preparationGuard(store, new EventTarget()).closed, true);
});

test('가까이 보려고 숨긴 나무와 차는 전투와 첫 화면에서 다시 보인다', () => {
  const calls = [], subjects = stopSubjects([{ point: [7, 0], toRoad: [-1, 0], roofed: true, seed: 3 }]);
  const world = { keepClear: (...sight) => calls.push(sight), posts: [], walls: [], tops: new Map(), subjects, roadAt: () => 0, wet: () => false, leafAt: () => 0 };
  const places = placeShots({ data: { manifest: { bounds: [-9, -9, 9, 9], originWgs84: [127, 37] }, structures: { buildings: [] }, places: { landmarks: [] } }, world, ground: () => 0, narrow: false, now: () => 'day' });
  places.leave('자리');
  assert.equal(calls.length, 0, '숨긴 것이 없으면 조각을 훑지 않는다');
  places.shot({ x: 7, y: 0, z: 0 });
  assert.ok(places.close, '가까이 본 정류장');
  places.leave('자리'); places.leave('자리');
  assert.deepEqual([calls, places.close], [[[undefined, '자리']], undefined]);
  assert.match(read('./battle/on-map/index.js').match(/function setBattle\(on\) \{[\s\S]*?function|function setBattle\(on\) \{[\s\S]*?\n  \}/)[0], /places\.leave\(battle\.target\);/);
  assert.match(enterFlight, /places\.leave\(next\.target\);/);
});

// 정본: [화면 배치](../../design/UI-CANON.md#화면-배치)
// 탐색에서 켠 것이 전투와 첫 화면의 비행에 남지 않는지 본다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { preparationGuard, reopensFor } from './mapped/one-mode.js';
import { regionAddress } from './mapped/mode-address.js';
import { myLocation } from './mapped/my-location.js';
import { makeBeacon } from './world-real/beacon.js';
import { makeRouteLine } from './world-real/route-line.js';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const map = read('./world-real/map.js');
/** 지도 코드의 한 식을 그대로 셈한다. */
const says = (pattern, names) => (...values) => new Function(...names, `return ${map.match(pattern)[1]};`)(...values);

test('고른 장소의 고리와 빛기둥은 탐색에서만 보인다', () => {
  const scene = new THREE.Scene(), beacon = makeBeacon(scene, () => 0), hides = says(/beacon\.draw\((.+)\);\n\s*beacon\.tick/, ['battle', 'near', 'still']);
  try {
    beacon.show([10, 20]);
    beacon.draw(hides(undefined, false, false));
    assert.equal(scene.children[0].visible, true, '탐색');
    beacon.draw(hides(undefined, true, false));
    assert.equal(scene.children[0].visible, false, '가까이 본 장소');
    beacon.draw(hides({}, false, false));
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
    line.follow({ isPerspectiveCamera: false, zoom: 1 });
    assert.equal(group.visible, false, '전투 중에 바뀐 길');
    line.draw(true);
    assert.equal(group.visible, true, '돌아온 탐색');
    line.show();
    line.draw(true);
    assert.equal(group.visible, false, '지운 길');
  } finally { line.dispose(); }
  assert.match(map, /route\.draw\(!battle\);/);
  assert.match(map.match(/async enterFlight\(\) \{[\s\S]*?\n      \},/)[0], /route\.draw\(false\);/);
});

test('전투와 첫 화면에서 온 위치는 적기만 하고 카메라와 장소 판을 움직이지 않는다', () => {
  const explorer = read('./mapped/explorer.js'), object = explorer.match(/const mine=myLocation\((\{[\s\S]*?\n  \})\);/)[1];
  const run = (battle, holds) => {
    const calls = [], note = name => () => calls.push(name);
    const build = new Function('navigator', 'battle', 'boot', 'live', 'chrome', 'select', 'data', 'renderer', 'guide', 'locate', 'tellTongue', `return ${object};`);
    let answer;
    myLocation(build({ geolocation: { watchPosition: found => { answer = found; } } }, battle, undefined, { self: {}, locate: () => holds }, { open: note('판') }, note('카메라'),
      { places: { landmarks: [] } }, { refresh: note('그림') }, note('길'), { setAttribute() {} }, () => {})).toggle();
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
  const explorer = read('./mapped/explorer.js'), move = explorer.match(/function showMoved\(next, found\) \{[\s\S]*?\n  \}/)[0];
  assert.match(move, /history\.replaceState\(null,'',regionAddress\(location\.search,id\)\);/);
});

test('준비하다 닫힌 탭도 새로 연 페이지가 전투를 준비하면 그 뒤 모드를 같은 페이지에서 바꾼다', () => {
  const kept = new Map([['lq:battle-preparing', '1']]), store = { getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: key => kept.delete(key) };
  const guard = preparationGuard(store, new EventTarget()), turn = () => reopensFor({ touch: true, next: true, tiled: true, closed: guard.closed });
  assert.equal(turn(), true, '아직 준비하지 못한 페이지');
  guard.ready();
  assert.equal(turn(), false);
  assert.equal(preparationGuard(store, new EventTarget()).closed, false, '다음 페이지');
  assert.match(read('./mapped/explorer.js'), /if\(candidate\.battleReady\)guard\.ready\(\);/);
});

test('준비가 끝난 뒤에도 그래픽 연결이 끊겨 다시 여는 표시는 남긴다', async () => {
  const kept = new Map(), store = { getItem: key => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: key => kept.delete(key) };
  const guard = preparationGuard(store, new EventTarget());
  guard.ready();
  await guard.run(() => guard.keep());
  assert.equal(preparationGuard(store, new EventTarget()).closed, true);
});

test('가까이 보려고 숨긴 나무와 차는 전투와 첫 화면에서 다시 보인다', () => {
  const body = map.match(/function showAll\(target\) \{([\s\S]*?)\n    \}/)?.[1], calls = [];
  assert.ok(body, '숨김을 푸는 함수');
  const release = close => new Function('close', 'world', 'target', body + '\nreturn close;')(close, { keepClear: (...sight) => calls.push(sight) }, '자리');
  assert.equal(release({ sun: 1 }), undefined);
  assert.deepEqual(calls, [[undefined, '자리']]);
  release(undefined);
  assert.equal(calls.length, 1, '숨긴 것이 없으면 조각을 훑지 않는다');
  assert.match(map.match(/setBattle\(on\) \{[\s\S]*?\} else \{/)[0], /showAll\(battle\.target\);/);
  assert.match(map.match(/async enterFlight\(\) \{[\s\S]*?\n      \},/)[0], /showAll\(next\.target\);/);
});

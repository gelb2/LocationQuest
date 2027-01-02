// 정본: [건물에 가린 것은 보내지 않는다](../../design/RENDERING-STRATEGY-CANON.md#건물에-가린-것은-보내지-않는다)
// 앞 장의 선택을 다시 쓰는 가리개 고르기가 매 장 새로 고르는 것과 같은 벽과 지붕을 적는지, 입력을 하나씩 바꾸며 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, PerspectiveCamera } from 'three';
import { coverRegion } from './world-real/cover-split.js';
import { limitReach } from './world-real/draw-reach.js';
import { coverChooser, coverHouseSteps } from './world-real/occlusion-houses.js';
import { drawEdge, resetRing, ringHolds, setRing } from './world-real/stand-ring.js';
import { closeStages, openStages } from './world-real/stage-pick.js';
import { drain } from './world-real/steps.js';

const box = (x, z, w, d) => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2], [x - w / 2, z - d / 2]];
function tileOf(name, places) {
  const buildings = places.map(([x, z, w, heightM], i) => ({ id: name + i, holes: [], baseY: 0, floors: 5, roof: 'flat', heightM, ring: box(x, z, w, w) }));
  return {
    coverHouses: drain(coverHouseSteps(buildings, new Set(), [0, 0])),
    group: { visible: true }, housesGroup: { visible: true, parent: {} },
    houses: buildings.map(({ id }) => ({ id, state: 'intact', hp: 5, maxHp: 5 })),
  };
}
const block = (name, x0, z0, many = 60) => tileOf(name, Array.from({ length: many }, (_, i) => [x0 + i % 10 * 18, z0 - Math.floor(i / 10) * 18, 12, 10 + i * 7 % 30]));

/** 캐시를 쓰는 고르기와 매 장 새로 고르는 쪽을 같은 입력으로 부른다. */
function stand(t, tiles) {
  const camera = new PerspectiveCamera(44, 1440 / 663, .5, 5000), owner = {}, reach = limitReach(new Group()), cached = coverChooser();
  const now = { options: { touch: true }, target: { x: 0, y: 5, z: -60 }, narrow: 2, height: 663, drawn: 900, ring: 0, region: coverRegion() };
  camera.position.set(0, 14, 20); camera.lookAt(0, 5, -80);
  resetRing();
  t.after(() => { closeStages(owner, now.options); resetRing(); });
  let scanned = 0;
  const holds = (list, at) => reach.holds(list, at) && ringHolds(list, at), counted = (list, at) => (scanned++, holds(list, at));
  /** 한 장. 두 고르기의 결과를 견주고 캐시 쪽이 훑은 덩어리 수와 결과를 준다. */
  function frame() {
    openStages(camera, now.height, now.options, owner);
    camera.updateMatrixWorld();
    reach.aim(now.target, now.drawn);
    resetRing();
    if (now.ring) setRing(camera, now.ring, now.drawn, 1);
    scanned = 0;
    const size = cached.choose(camera, tiles.values(), counted, now.region, now.target, now.narrow, now.height, drawEdge(now.target, now.drawn));
    const fresh = coverChooser(), want = fresh.choose(camera, tiles.values(), holds, now.region, now.target, now.narrow, now.height);
    assert.equal(size, want);
    assert.deepEqual(new Uint8Array(cached.faces.buffer, 0, size * 8), new Uint8Array(fresh.faces.buffer, 0, want * 8));
    return { scanned, faces: cached.faces.slice(0, size).join() };
  }
  /** 입력 하나를 바꾸고 세 장을 그린다. 멈춘 셋째 장은 다시 훑지 않는다. */
  function change(name, work) {
    work();
    const first = frame();
    assert.ok(first.scanned > 0, `${name}: 바뀐 장은 다시 고른다`);
    frame();
    assert.equal(frame().scanned, 0, `${name}: 멈추면 다시 쓴다`);
    return first.faces;
  }
  return { camera, cached, now, frame, change };
}

test('입력을 하나씩 바꾸면 그 장에 다시 고르고, 그대로면 앞의 것을 쓴다', t => {
  const near = block('a', -90, -40), far = block('b', -90, -160), tiles = new Set([near, far]);
  const { camera, cached, now, frame, change } = stand(t, tiles);
  let last = change('처음', () => {}), changed = 0;
  const step = (name, work) => { const next = change(name, work); if (next !== last) changed++; last = next; return next; };
  step('카메라 이동', () => { camera.position.x += 3; });
  step('카메라 돌리기', () => { camera.rotation.y += .05; });
  step('화각', () => { camera.fov = 52; camera.updateProjectionMatrix(); });
  step('가로세로비', () => { camera.aspect = 1.4; camera.updateProjectionMatrix(); });
  step('보는 곳이 100m를 넘는다', () => { now.target = { x: 0, y: 5, z: -160 }; });
  step('보는 곳이 돌아온다', () => { now.target = { x: 0, y: 5, z: -60 }; });
  step('보내지 않는 좁은 화소', () => { now.narrow = 0; });
  step('화면의 높이', () => { now.narrow = 2.9; now.height = 420; });
  step('모드의 조건표', () => { now.options = { battle: true, touch: true }; });
  step('원', () => { now.ring = 120; });
  step('원을 거둔다', () => { now.ring = 0; });
  step('그리는 끝', () => { now.drawn = 110; });
  step('그리는 끝이 돌아온다', () => { now.drawn = 900; });
  step('옅어지는 자리', () => { now.region.house({ x: -36, z: -40, w: 30, d: 30, h: 30, baseY: 0 }); });
  step('옅어지는 자리가 옮는다', () => { now.region.clear(); now.region.house({ x: 18, z: -58, w: 30, d: 30, h: 30, baseY: 0 }); });
  step('어디든 옅어진다', () => { now.region.everywhere(); });
  step('옅어지는 것이 없다', () => { now.region.clear(); });
  step('옅어지는 자리를 안 준다', () => { now.region = undefined; });
  const more = block('c', -80, -90, 20);
  step('조각이 선다', () => { tiles.add(more); });
  step('조각의 차례', () => { tiles.delete(near); tiles.add(near); });
  step('벽을 숨긴다', () => { near.housesGroup.visible = false; });
  step('벽이 다시 선다', () => { near.housesGroup.visible = true; });
  step('조각을 숨긴다', () => { far.group.visible = false; });
  step('조각이 보인다', () => { far.group.visible = true; });
  step('조각을 닫는다', () => { tiles.delete(more); });
  step('가리개 목록을 거둔다', () => { near.coverHouses = undefined; });
  step('가리개 목록이 돌아온다', () => { near.coverHouses = block('a', -70, -40).coverHouses; });
  step('건물 기록이 바뀐다', () => { near.houses = near.houses.map(house => ({ ...house, state: 'ruined' })); });
  assert.ok(changed > 15, `결과가 달라진 것 ${changed}`);
  // 적어 둔 것을 놓으면 다시 고른다.
  cached.forget();
  assert.ok(frame().scanned > 0);
});

test('건물의 상태가 바뀌면 카메라가 멈춰 있어도 그 장에 다시 고르고, 되돌려도 따른다', t => {
  const tile = block('a', -90, -40), { frame } = stand(t, new Set([tile]));
  frame(); frame();
  const whole = frame();
  assert.equal(whole.scanned, 0);
  const fields = { state: 'collapsing', hp: 4, group: {}, leanAngle: .1, targetLean: .1, shake: .2, pushed: 1, bare: true, special: true, over: true };
  const house = tile.houses[5];
  for (const [name, value] of Object.entries(fields)) {
    const before = house[name];
    house[name] = value;
    const hit = frame();
    assert.ok(hit.scanned > 0, name);
    assert.notEqual(hit.faces, whole.faces, `${name}: 가리개에서 빠진다`);
    assert.equal(frame().scanned, 0, `${name}: 바뀐 상태로 다시 쓴다`);
    house[name] = before;
    const back = frame();
    assert.ok(back.scanned > 0, `${name} 되돌림`);
    assert.equal(back.faces, whole.faces);
    assert.equal(frame().scanned, 0);
  }
});

test('상태를 적는 자리보다 많은 건물을 보면 다시 쓰지 않는다', t => {
  // 성하지 않은 건물은 더미를 채우지 않아 모두 상태를 본다.
  const tile = tileOf('o', Array.from({ length: 3600 }, (_, i) => [(i % 60 - 30) * 3.6, -60 - Math.floor(i / 60) * 3.6, 3.5, 8]));
  for (const house of tile.houses) house.state = 'ruined';
  const { frame } = stand(t, new Set([tile]));
  frame(); frame();
  assert.ok(frame().scanned > 2048, String(frame().scanned));
});

test('`edge` 없이 고르면 적어 둔 것을 버린다', t => {
  const tile = block('a', -90, -40), tiles = new Set([tile]), { camera, cached, now, frame } = stand(t, tiles);
  frame(); frame();
  assert.equal(frame().scanned, 0);
  cached.choose(camera, tiles.values(), () => false, now.region, now.target, now.narrow, now.height);
  assert.ok(frame().scanned > 0);
});

// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해) · [건물에 가린 것은 보내지 않는다](../../design/RENDERING-STRATEGY-CANON.md#건물에-가린-것은-보내지-않는다)
import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Scene } from 'three';
import { openLeanActs } from './cheat/gate/lean-acts.js';
import { overlaps, switchOf, thirteen } from './cheat/parts/kinds.js';
import { record } from './battle/building-record.js';
import { coveredByBuildings, drawBuildingCover } from './shared/building-cover.js';
import { coverChooser, coverHouseSteps } from './world-real/occlusion-houses.js';
import { drain } from './world-real/steps.js';

const wall = { id: 'wall', ring: [[-30, -70], [30, -70], [30, -50], [-30, -50], [-30, -70]], holes: [], baseY: 0, heightM: 30, floors: 9, roof: 'flat' }, hidden = [-3, 0, -123, 3, 3, -117];
function stand() {
  const tile = { group: { visible: true }, housesGroup: { visible: true, parent: {} }, coverHouses: drain(coverHouseSteps([wall], new Set(), [0, 0])) };
  tile.houses = [record({ id: 't', offset: [0, 0] }, wall)];
  return tile;
}
function stage(...given) {
  const tiles = new Set(given), acts = new Set(), counts = {}, chooser = coverChooser(), scene = new Scene(), camera = new PerspectiveCamera(44, 1440 / 663, .5, 3000);
  camera.position.set(0, 12, 0); camera.lookAt(0, 5, -60); camera.updateMatrixWorld();
  const render = () => {}, renderer = { render, renderBufferDirect() {}, getContext: () => ({}), info: { render: {} } };
  const lean = openLeanActs({ renderer, battle: {}, acts, count: (name, n = 1) => { counts[name] = (counts[name] ?? 0) + n; }, sorting: {}, root: () => scene, tiles: () => tiles.values() });
  return {
    tiles, lean, counts, renderer, render,
    turn(...names) { acts.clear(); for (const name of names) acts.add(name); lean.changed(); },
    /** 게임의 한 장: 가리개를 고르고 묻고 그린다. */
    frame() { drawBuildingCover(camera, chooser.faces, chooser.choose(camera, tiles, () => true)); const answer = coveredByBuildings(camera, ...hidden); renderer.render(scene, camera); return answer; },
  };
}

test('켜면 가린 것도 모두 보내고, 끄면 처음과 같다', () => {
  const tile = stand(), list = tile.coverHouses, { lean, turn, frame, counts, renderer, render } = stage(tile);
  assert.equal(lean.has('coverOff'), true);
  assert.equal(frame(), true);
  turn('coverOff');
  assert.equal(frame(), false); assert.equal(frame(), false);
  assert.equal(counts.coverOff, 2);
  assert.equal(lean.has('coverOff'), true, '켠 동안에도 있는 일이다');
  turn();
  assert.equal(tile.coverHouses, list);
  assert.equal(frame(), true);
  assert.equal(counts.coverOff, 2);
  lean.close();
  assert.equal(renderer.render, render);
});

test('재는 동안 새로 선 조각도 한 장 뒤에 빠지고, 다시 지은 목록은 그대로 둔다', () => {
  const first = stand(), late = stand(), { tiles, turn, frame, lean } = stage(first);
  turn('coverOff');
  assert.equal(frame(), false);
  tiles.add(late);
  frame();
  assert.equal(frame(), false);
  const again = first.coverHouses = stand().coverHouses;
  lean.close();
  assert.equal(first.coverHouses, again); assert.ok(late.coverHouses);
  assert.equal(frame(), true);
  const empty = stage({ group: {} });
  assert.equal(empty.lean.has('coverOff'), false);
});

test('스위치는 occlusion.cull 이고 다른 항목과 함께 잴 수 있다', () => {
  assert.deepEqual(switchOf('occlusion.cull').acts, ['coverOff']);
  assert.equal(switchOf('3.cull').id, 'occlusion.cull');
  assert.deepEqual(overlaps(['occlusion.cull', ...thirteen]), []);
});

// 정본: [건물에 가린 것은 보내지 않는다](../../design/RENDERING-STRATEGY-CANON.md#건물에-가린-것은-보내지-않는다) · [벽과 지붕의 세 단계](../../design/RENDERING-STRATEGY-CANON.md#벽과-지붕의-세-단계)
// 한 모드의 단계 이력과 건물 가림이 다른 모드, 다른 카메라, 첫 화면으로 넘어가지 않는지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { buildingCoverTurn, coveredByBuildings, coverHouses, drawBuildingCover } from './shared/building-cover.js';
import { drawRules, pixelScale } from './shared/draw-rules.js';
import { mapHover } from './world-real/map/hover.js';
import { mapPicture } from './world-real/map/picture.js';
import { coverChooser, coverHouseSteps } from './world-real/occlusion-houses.js';
import { narrowest, spanSender } from './world-real/part-spans.js';
import { stageEdges } from './world-real/stage-paint.js';
import { closeStages, openStages, previewStages, stageAt, stageEye } from './world-real/stage-pick.js';
import { drain } from './world-real/steps.js';

const height = 663, walk = { touch: true }, fight = { battle: true, touch: true }, none = () => {};
function eye(x = 0) {
  const camera = new PerspectiveCamera(44, 1440 / height, .5, 5000);
  camera.position.set(x, 12, 0); camera.lookAt(x, 5, -60);
  camera.updateMatrixWorld();
  return camera;
}

test('LOD 경계의 여유는 같은 모드와 같은 카메라의 이어진 장에서만 잇는다', () => {
  const camera = eye(), scale = pixelScale(camera, height), { wall } = drawRules(fight), lod = scale / wall.edges[0].px;
  const at = (spans, own, options, metres) => { const fresh = openStages(own, height, options); return [fresh, stageAt(spans, stageEye().rules.wall, 0, metres, own, scale, 64)]; };
  /** 전투에서 자세한 모형으로 보다가 여유 안으로 물러난 칸. */
  const held = () => { const spans = { count: 1 }; at(spans, camera, fight, lod - 2); assert.deepEqual(at(spans, camera, fight, lod + 2), [false, 0], '같은 전투의 다음 장'); return spans; };
  assert.deepEqual(at(held(), camera, walk, lod + 2), [true, 1], '같은 카메라로 들어간 일반모드');
  assert.deepEqual(at(held(), eye(), fight, lod + 2), [true, 1], '같은 모드의 다른 카메라');
  const back = held();
  openStages(eye(), height, walk);
  assert.deepEqual(at(back, camera, fight, lod + 2), [true, 1], '첫 화면을 거쳐 돌아온 전투');
  const left = held(), map = {}, dropped = [];
  openStages(camera, height, fight, map, away => dropped.push(away));
  assert.deepEqual(dropped, [false], '카메라를 넘겨받으며 앞 지도의 가림을 버린다');
  assert.equal(closeStages({}, walk), false, '숨은 지도는 지금 보는 지도의 이력을 건드리지 않는다');
  assert.deepEqual([stageEye().camera, dropped], [camera, [false]]);
  assert.equal(closeStages(map, walk), true);
  assert.deepEqual(dropped, [false, true], '지도를 떠날 때 눈과 가림을 한 번 놓는다');
  assert.deepEqual(at(left, camera, fight, lod + 2), [true, 1], '한 장도 그리지 않고 다시 들어간 전투');
});

test('재출격은 같은 카메라와 조건표로 이어도 끝난 판의 단계와 가림을 읽지 않고, 눈은 다시 켤 때 놓는다', () => {
  const camera = eye(), map = {}, log = [], drop = away => log.push(away), scale = pixelScale(camera, height), { wall } = drawRules(fight), lod = scale / wall.edges[0].px, spans = { count: 1 };
  const draw = metres => { const fresh = openStages(camera, height, fight, map, drop); return [fresh, stageAt(spans, wall, 0, metres, camera, scale, 64)]; };
  closeStages(stageEye().owner, walk);
  draw(lod - 2);
  assert.deepEqual([draw(lod + 2), log.splice(0)], [[false, 0], [false]], '이어지는 장에서는 놓지 않는다');
  assert.equal(closeStages(map, fight, false), true);
  const { seen } = spans.stage, before = seen[0];
  previewStages(camera, fight, () => assert.equal(stageAt(spans, wall, 0, lod + 2, camera, scale, 64), 1, '준비 그림'));
  assert.equal(seen[0], before, '준비 그림은 이력을 적지 않는다');
  assert.equal(closeStages(map, fight), true, '전투를 다시 켤 때도 이 지도의 것이다');
  assert.deepEqual([draw(lod + 2), log], [[true, 1], [false, true, false]]);
  closeStages(map, walk);
});

test('준비 그림은 자기 모드의 조건표로 그리고, 화면을 맡은 전투의 카메라와 이력은 그대로다', () => {
  const camera = eye(), above = eye(40), map = {}, scale = pixelScale(camera, height), { wall } = drawRules(fight), lod = scale / wall.edges[0].px, spans = { count: 1 };
  above.fov = 53; above.updateProjectionMatrix(); above.userData.mapAerial = true;
  const draw = metres => { openStages(camera, height, fight, map); return stageAt(spans, wall, 0, metres, camera, scale, 64); };
  const state = () => { const { camera: own, rules, scale: size, frame } = stageEye(); return [own, rules, size, frame, ...stageEdges.value.toArray()]; };
  draw(lod - 2);
  const held = state(), seen = spans.stage.seen[0];
  const narrow = previewStages(above, walk, () => {
    assert.deepEqual([stageEye().camera, stageEye().rules, stageEye().scale], [camera, drawRules(walk), pixelScale(above, height)]);
    stageAt(spans, stageEye().rules.wall, 0, 900, above, stageEye().scale, 64);
    return narrowest(above, true);
  });
  assert.equal(narrow, drawRules(walk).reach.narrowAbove);
  assert.throws(() => previewStages(above, walk, () => { throw new Error('그리다 멈춤'); }), /그리다 멈춤/);
  previewStages(camera, walk, () => assert.equal(stageEye().camera, undefined, '같은 카메라라도 다른 모드면 이력을 쓰지 않는다'));
  assert.deepEqual(state(), held, '끝나거나 실패하면 전투의 것으로 되돌린다');
  assert.equal(spans.stage.seen[0], seen);
  assert.equal(draw(lod + 2), 0, '멈췄던 전투를 이어 가면 단계의 이력도 잇는다');
  closeStages(map, walk);
});

test('떠난 뒤에는 카메라를 붙들지 않고 조건표도 일반모드의 것이다', () => {
  const camera = eye(), map = {};
  openStages(camera, height, fight, map);
  assert.deepEqual([stageEye().camera, stageEye().rules], [camera, drawRules(fight)]);
  assert.equal(narrowest(camera, true), drawRules(fight).reach.narrow);
  closeStages(map, walk);
  assert.deepEqual([stageEye().camera, stageEye().owner, stageEye().release], [undefined, undefined, undefined]);
  assert.equal(stageEye().rules, drawRules(walk));
  const spans = { count: 1 };
  stageAt(spans, drawRules(walk).wall, 0, 20, camera, 820, 64);
  assert.equal(spans.stage, undefined, '묶인 카메라가 없으면 이력을 적지 않는다');
});

const ring = (x, z, w, d) => [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2], [x - w / 2, z - d / 2]];
function town(buildings) {
  const tile = { group: { visible: true }, housesGroup: { visible: true, parent: {} } };
  tile.coverHouses = drain(coverHouseSteps(buildings.map((each, i) => ({ id: 'h' + i, holes: [], baseY: 0, floors: 5, roof: 'flat', ...each })), new Set(), [0, 0]));
  return tile;
}
const tank = [-3, 0, -123, 3, 3, -117];

test('건물에 가린 것이 있던 카메라로 다른 모드에 들어가도 그 장의 가리개를 그리기 전에는 가렸다고 하지 않는다', t => {
  const gl = { getExtension: () => null, drawElements: none, drawArrays: none }, spans = spanSender({ getContext: () => gl, info: { update: none }, getRenderTarget: () => ({ height }) });
  const camera = eye(), chooser = coverChooser(), wall = town([{ ring: ring(0, -60, 60, 20), heightM: 30 }]);
  const map = {}, drop = () => drawBuildingCover(undefined, chooser.faces, 0);
  t.after(() => { spans.close(); assert.deepEqual([stageEye().camera, coveredByBuildings(camera, ...tank)], [undefined, false], '닫은 지도는 단계와 가림을 놓는다'); });
  /** 지도가 한 장을 여는 차례(tile-world.js 의 overlook 과 update). 앞 장과 다르면 지도가 준 함수로 앞의 가림을 놓는다. */
  const open = options => spans.stand(camera, options, map, drop);
  const cover = () => drawBuildingCover(camera, chooser.faces, chooser.choose(camera, [wall], () => true, undefined, undefined, 0, height));
  open(fight); cover();
  assert.equal(coveredByBuildings(camera, ...tank), true);
  const turn = buildingCoverTurn();
  assert.equal(open(fight), false);
  assert.equal(coveredByBuildings(camera, ...tank), true, '같은 전투의 다음 장은 앞 답을 잇는다');
  cover();
  assert.equal(buildingCoverTurn(), turn, '바뀐 것이 없으면 다시 그리지 않는다');
  assert.equal(open(walk), true);
  assert.equal(coveredByBuildings(camera, ...tank), false);
  assert.equal(buildingCoverTurn(), turn + 1, '앞 답을 적어 둔 묶음도 다시 묻는다');
  cover();
  assert.equal(coveredByBuildings(camera, ...tank), true, '새 모드의 가리개로는 같은 자리에서도 다시 답한다');
});

test('가리개의 수는 묶인 모드의 조건표를 따르고, 두 모드는 값을 따로 갖는다', () => {
  const wide = town(Array.from({ length: 400 }, (_, i) => ({ ring: ring(i % 20 * 8 - 76, -60 - Math.floor(i / 20) * 8, 7, 7), heightM: 10 + i % 30 })));
  const camera = new PerspectiveCamera(44, 1440 / height, .5, 3000), chooser = coverChooser(), map = {};
  camera.position.set(0, 40, 60); camera.lookAt(0, 0, -120); camera.updateMatrixWorld();
  const walls = target => { let many = 0; for (let at = 0, size = chooser.choose(camera, [wide], () => true, undefined, target, 0, height); at < size;) { const n = chooser.faces[at]; if (!n) many++; at += n ? 2 + n * 2 : 7; } return many; };
  for (const options of [walk, fight]) {
    openStages(camera, height, options, map);
    const { houses, farHouses } = drawRules(options).reach.cover;
    assert.deepEqual([walls({ x: 0, y: 0, z: 0 }), walls({ x: 0, y: 0, z: -120 })], [houses, farHouses]);
    assert.ok(coverHouses >= Math.max(houses, farHouses));
  }
  assert.notEqual(drawRules(walk).reach.cover, drawRules(fight).reach.cover);
  assert.deepEqual(drawRules(walk).reach.cover, drawRules(fight).reach.cover, '지금 기준은 같다');
  closeStages(map, walk);
});

test('모드를 켜고 끌 때와 첫 화면으로 돌아올 때 지도가 앞 모드의 상태를 놓는다', async () => {
  const log = [], scene = {}, drop = away => { if (away) log.push(stageEye().rules === drawRules({ battle: true }) ?'전투로' : '일반모드로'); }, world = { scene, lower: none, openTiles: () => [], standsWhole: () => false, frame: { at: () => '0_0', middle: () => [0, 0], size: 960 }, ground: () => 0 };
  const gate = { mark: none, drawn: none }, cameras = { camera: eye(), target: new Vector3() }, quiet = { update: none, measure: none, before: none, after: none };
  const picture = mapPicture({ renderer: {}, world, stage: {}, cameras, flight: {}, hover: {}, gate, mode: none, boards: quiet, sample: quiet, places: {}, reduced: false, still: false });
  openStages(cameras.camera, height, {}, scene, drop);
  picture.modeChanged(true);
  openStages(cameras.camera, height, { battle: true }, scene, drop);
  picture.modeChanged(false);
  assert.deepEqual(log.splice(0), ['전투로', '일반모드로']);
  const hover = mapHover({ world, gate, light: { relight: none }, boards: quiet, marks: { rest: none }, cameras });
  openStages(cameras.camera, height, {}, scene, drop);
  assert.equal(await hover.start(), false);
  assert.deepEqual(log, ['일반모드로'], '훑을 자리가 없어도 놓는다');
});

test('같은 카메라를 받아도 새 지도는 이전 지도의 단계와 가림을 잇지 않는다', () => {
  const camera = eye(), oldMap = {}, newMap = {}, dropped = [];
  openStages(camera, height, walk, oldMap);
  assert.equal(openStages(camera, height, walk, newMap, away => dropped.push(away)), true);
  assert.equal(closeStages(oldMap, fight), false);
  assert.equal(stageEye().camera, camera);
  assert.equal(stageEye().rules, drawRules(walk));
  assert.equal(closeStages(newMap, fight), true);
  assert.deepEqual(dropped, [false, true]);
});

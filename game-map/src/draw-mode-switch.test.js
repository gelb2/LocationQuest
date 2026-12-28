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
import { closeStages, openStages, stageAt, stageEye } from './world-real/stage-pick.js';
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
  const left = held();
  assert.equal(closeStages(eye(), walk), false, '숨은 지도는 지금 보는 지도의 이력을 건드리지 않는다');
  assert.equal(stageEye().camera, camera);
  assert.equal(closeStages(camera, walk), true);
  assert.deepEqual(at(left, camera, fight, lod + 2), [true, 1], '한 장도 그리지 않고 다시 들어간 전투');
});

test('떠난 뒤에는 카메라를 붙들지 않고 조건표도 일반모드의 것이다', () => {
  const camera = eye();
  openStages(camera, height, fight);
  assert.deepEqual([stageEye().camera, stageEye().rules], [camera, drawRules(fight)]);
  assert.equal(narrowest(camera, true), drawRules(fight).reach.narrow);
  closeStages(camera, walk);
  assert.equal(stageEye().camera, undefined);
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
  t.after(() => { drawBuildingCover(undefined, chooser.faces, 0); spans.close(); });
  /** 지도가 한 장을 여는 차례(tile-world.js 의 openView 와 surround). */
  const open = options => { const fresh = spans.stand(camera, options); if (fresh) drawBuildingCover(camera, chooser.faces, 0); return fresh; };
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
  const camera = new PerspectiveCamera(44, 1440 / height, .5, 3000), chooser = coverChooser();
  camera.position.set(0, 40, 60); camera.lookAt(0, 0, -120); camera.updateMatrixWorld();
  const walls = target => { let many = 0; for (let at = 0, size = chooser.choose(camera, [wide], () => true, undefined, target, 0, height); at < size;) { const n = chooser.faces[at]; if (!n) many++; at += n ? 2 + n * 2 : 7; } return many; };
  for (const options of [walk, fight]) {
    openStages(camera, height, options);
    const { houses, farHouses } = drawRules(options).reach.cover;
    assert.deepEqual([walls({ x: 0, y: 0, z: 0 }), walls({ x: 0, y: 0, z: -120 })], [houses, farHouses]);
    assert.ok(coverHouses >= Math.max(houses, farHouses));
  }
  assert.notEqual(drawRules(walk).reach.cover, drawRules(fight).reach.cover);
  assert.deepEqual(drawRules(walk).reach.cover, drawRules(fight).reach.cover, '지금 기준은 같다');
  closeStages(camera, walk);
});

test('모드를 켜고 끌 때와 첫 화면으로 돌아올 때 지도가 앞 모드의 상태를 놓는다', async () => {
  const log = [], world = { leaveView: fighting => log.push(fighting ? '전투로' : '일반모드로'), lower: none, openTiles: () => [], standsWhole: () => false, frame: { at: () => '0_0', middle: () => [0, 0], size: 960 }, ground: () => 0 };
  const gate = { mark: none, drawn: none }, cameras = { camera: eye(), target: new Vector3() }, quiet = { update: none, measure: none, before: none, after: none };
  const picture = mapPicture({ renderer: {}, world, stage: {}, cameras, flight: {}, hover: {}, gate, mode: none, boards: quiet, sample: quiet, places: {}, reduced: false, still: false });
  picture.modeChanged(true);
  picture.modeChanged(false);
  assert.deepEqual(log.splice(0), ['전투로', '일반모드로']);
  const hover = mapHover({ world, gate, light: { relight: none }, boards: quiet, marks: { rest: none }, cameras });
  assert.equal(await hover.start(), false);
  assert.deepEqual(log, ['일반모드로'], '훑을 자리가 없어도 놓는다');
});

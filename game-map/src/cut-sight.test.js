// 정본: design/RENDERING-STRATEGY-CANON.md#벽과-지붕의-세-단계
import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Frustum, Group, Matrix4, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene } from 'three';
import { bindPiece, giveBack, mountPieces, piece, stockPieces } from './battle/cut.js';
import { groups } from './battle/cut-batch.js';
import { view } from './battle/effect-view.js';
import { drawBuildingCover } from './shared/building-cover.js';
import { drawRules } from './shared/draw-rules.js';
import { castLayer } from './shared/unit-layers.js';
import { spanSender } from './world-real/part-spans.js';
import { stagesOf, staged } from './world-real/stage-paint.js';
import { detailLayer } from './world-real/detail-range/names.js';
import { openStages } from './world-real/stage-pick.js';
import { resetRing, setRing } from './world-real/stand-ring.js';
import { farColour } from './world-real/wall-far.js';

const rules = drawRules({ battle: true, touch: true });
/** 가로 10m, 높이 10m 의 벽 조각. */
function wall() {
  const position = new Float32Array([-5, 0, 0, 5, 0, 0, 5, 10, 0, -5, 0, 0, 5, 10, 0, -5, 10, 0]);
  return { count: 6, position, normal: new Float32Array(18).fill(1), uv: new Float32Array(12) };
}
function stage(t) {
  stockPieces(); resetRing();
  const camera = new PerspectiveCamera(44, 1440 / 663, .5, 9500), scene = new Scene(), after = [];
  camera.position.set(0, 5, 0); camera.updateMatrixWorld();
  view.look(camera, 663);
  t.after(() => { view.rest(); resetRing(); for (const each of after) each(); });
  const seen = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  /** 조각 하나를 눈앞 `metres` 에 세운다. */
  const put = (metres, owner = {}, name = '', kind = 'ruin') => {
    const mesh = piece(wall(), staged(new MeshStandardMaterial(), kind, farColour())), carrier = new Group();
    mesh.name = name; carrier.position.z = -metres; carrier.userData = owner; carrier.updateMatrixWorld();
    bindPiece(mesh, carrier); mesh.parent.updateMatrixWorld(true);
    return mesh;
  };
  return { camera, scene, after, seen, put };
}

test('자른 벽은 벽의 끝까지, 전용 모형의 몸과 길의 조각은 안개가 다 덮는 끝까지 그린다', t => {
  const { seen, put } = stage(t), shown = mesh => { const said = mesh.intersectsFrustum(seen); giveBack(mesh); return said; };
  assert.equal(shown(put(rules.ruin.end.m - 5)), true);
  assert.equal(shown(put(rules.ruin.end.m + 5)), false);
  for (const [owner, name, end, kind] of [[{ house: { special: true } }, '', rules.landmark.end.m, 'landmark'], [{ house: { special: true } }, '', rules.ruin.end.m], [{ house: { isDeck: true } }, '', rules.deck.end.m], [{}, 'rails', rules.deck.end.m]]) {
    assert.equal(shown(put(end - 5, owner, name, kind)), true, `${end}m 안`);
    assert.equal(shown(put(end + 5, owner, name, kind)), false, `${end}m 밖`);
  }
  assert.equal(shown(put(-40)), false, '눈 뒤의 조각은 보내지 않는다');
});

test('원 밖에서는 먼 상자가 서므로 보통 건물의 조각을 그리지 않는다', t => {
  const { camera, seen, put } = stage(t);
  setRing(camera, 200, 560, 1);
  const plain = put(240), own = put(240, { house: { special: true } }, '', 'landmark');
  assert.deepEqual([plain.intersectsFrustum(seen), own.intersectsFrustum(seen)], [false, true]);
  view.rehearse(true); t.after(() => view.rehearse(false));
  assert.equal(plain.intersectsFrustum(seen), true, '로딩의 준비 그림은 셰이더를 엮으려고 모두 그린다');
  giveBack(plain); giveBack(own);
});

test('건물에 다 가린 조각은 보내지 않는다', t => {
  const { camera, seen, put } = stage(t), mesh = put(120);
  assert.equal(mesh.intersectsFrustum(seen), true);
  // 눈앞 60m에 폭 120m, 높이 60m 의 벽 하나를 가리개로 그린다.
  const faces = new Float64Array([0, -60, -60, 60, -60, -10, 60, 0]);
  drawBuildingCover(camera, faces, 7); t.after(() => drawBuildingCover(camera, faces, 0));
  assert.equal(mesh.intersectsFrustum(seen), false);
  giveBack(mesh);
});

test('조각은 거리에 맞는 단계의 재질 하나로 나가고, 원에 걸친 조각만 화소를 버린다', t => {
  const { camera, scene, after, put } = stage(t), drawn = [], gl = { getExtension: () => null, drawElements() {}, drawArrays() {} };
  const renderer = { getContext: () => gl, info: { update() {} }, properties: { get: ({ version }) => ({ __version: version }) }, getRenderTarget: () => ({ height: 663 }), getDrawingBufferSize: v => v, renderBufferDirect: (_, scene, shape, own) => drawn.push(own) };
  mountPieces(scene, { defer: each => after.push(each) }, new MeshStandardMaterial(), spanSender(renderer).attach);
  let seconds = 100;
  const sent = metres => {
    const mesh = put(metres), { material, geometry } = mesh;
    drawn.length = 0; seconds += 1; openStages(camera, 663, seconds, { battle: true, touch: true });
    mesh.onBeforeRender(renderer, undefined, camera); renderer.renderBufferDirect(camera, undefined, geometry, material, mesh); mesh.onAfterRender();
    giveBack(mesh);
    const set = stagesOf(material);
    return drawn.map(own => own === material ? 0 : own === set.edge ? '원' : set.all().indexOf(own) >= 0 && own.name.startsWith('Impostor') ? 2 : 1);
  };
  assert.deepEqual([sent(20), sent(50), sent(120)], [[0], [1], [2]]);
  camera.layers.enable(detailLayer); setRing(camera, 200, 560, 1);
  assert.deepEqual([sent(120), sent(200)], [[2], ['원']]);
});

test('무너지는 건물의 심은 기둥과 바닥판이 함께 단계를 바꾼다', t => {
  const { camera } = stage(t), drawn = [], gl = { getExtension: () => null, drawElements() {}, drawArrays() {} };
  const renderer = { getContext: () => gl, info: { update() {} }, properties: { get: ({ version }) => ({ __version: version }) }, getRenderTarget: () => ({ height: 663 }), getDrawingBufferSize: v => v, renderBufferDirect: (_, scene, shape, own) => drawn.push(own) };
  const core = new Group(), box = new BoxGeometry(), paint = staged(new MeshStandardMaterial(), 'ruin', farColour());
  box.computeBoundingSphere(); box.computeBoundingBox();
  // 기둥의 공은 LOD 거리 안에, 바닥판의 공은 밖에 걸친다.
  const shaft = new Mesh(box, paint), slab = new Mesh(box, paint);
  shaft.scale.set(8, 30, 8); slab.scale.set(11, .3, 11); slab.userData.lead = shaft.userData.lead = shaft;
  core.add(shaft, slab); core.position.z = -60; core.updateMatrixWorld(true);
  spanSender(renderer).attach(core);
  openStages(camera, 663, 200, { battle: true, touch: true });
  const sent = mesh => { drawn.length = 0; mesh.onBeforeRender(renderer, undefined, camera); renderer.renderBufferDirect(camera, undefined, box, paint, mesh); mesh.onAfterRender(); return drawn.map(own => own.uuid); };
  assert.deepEqual(sent(slab), sent(shaft));
  slab.userData.lead = undefined;
  // 앞 장에 없던 것은 섞지 않고 바로 제 단계로 선다.
  for (const seconds of [201, 202]) openStages(camera, 663, seconds, { battle: true, touch: true });
  assert.notDeepEqual(sent(slab), sent(shaft), '따로 재면 바닥판만 먼저 바뀐다');
});

test('묶은 조각은 상자까지의 거리로 단계를 고르고, 상판에 칠한 줄은 땅의 줄처럼 원 안에만 선다', t => {
  const { camera, scene, after, seen } = stage(t), renderer = { getRenderTarget: () => ({ height: 663 }) }, brick = staged(new MeshStandardMaterial(), 'ruin', farColour()), deck = staged(new MeshStandardMaterial(), 'deck', farColour()), lane = new MeshStandardMaterial();
  mountPieces(scene, { defer: each => after.push(each) }, brick, () => {}, [[[brick], groups.ruin, ['plain']], [[deck], groups.deck, ['plain']], [[lane], groups.lane, ['plain']]]);
  let seconds = 300;
  /** `metres` 앞에 하나를 세우고 그것을 그리는 묶음의 이름과 단계를 준다. */
  const sent = (metres, material, owner) => {
    const mesh = piece(wall(), material), carrier = new Group();
    carrier.position.z = -metres; carrier.userData = owner; carrier.updateMatrixWorld();
    bindPiece(mesh, carrier); mesh.parent.updateMatrixWorld(true);
    assert.equal(mesh.grouped, true); assert.equal(mesh.layers.isEnabled(castLayer), material !== lane);
    openStages(camera, 663, seconds += 1, { battle: true, touch: true });
    const found = scene.children.filter(({ sheaves, userData }) => sheaves && !userData.shadowOnly).flatMap(batch => {
      if (!batch.intersectsFrustum(seen)) return [];
      batch.onBeforeRender(renderer, scene, camera);
      return batch.sheaves.filter(({ drawn }) => drawn).map(({ material: own }) => `${batch.name} ${own.name.startsWith('Impostor') ? '임포스터' : '모형'}`);
    });
    giveBack(mesh);
    return found;
  };
  // 눈에서 62m인 벽이다. 벽을 감싼 공으로 재면 55m라 임포스터의 자리(60m) 안으로 잘못 든다.
  assert.deepEqual([sent(30, brick, {}), sent(62, brick, {})], [['Ruin pieces plain 모형'], ['Ruin pieces plain 임포스터']]);
  camera.layers.enable(detailLayer); setRing(camera, rules.reach.open, 560, 1);
  const whole = { house: { isDeck: true, state: 'intact' } }, torn = { house: { isDeck: true, state: 'ruined' } }, out = rules.reach.open + 60;
  assert.deepEqual([sent(200, lane, whole), sent(out, lane, whole), sent(out, deck, whole)], [['Road pieces plain 모형'], [], ['Deck pieces plain 임포스터']]);
  assert.deepEqual([sent(rules.deck.impostor.m - 5, lane, torn), sent(rules.deck.impostor.m + 5, lane, torn)], [['Road pieces plain 모형'], []]);
});

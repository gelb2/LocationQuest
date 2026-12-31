// 정본: [장면 검사](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test, { afterEach } from 'node:test';
import { drawRules, pixelScale } from '../../game-map/src/shared/draw-rules.js';
import { effects, lens } from '../glsl/battle.mjs';
import { judge, sorted } from './judge.mjs';
import { notePieces } from './piece-notes.mjs';
import { makeShooter } from './shots.mjs';

const battle = new URL('../../game-map/src/battle/', import.meta.url);
registerHooks({ load(url, context, next) {
  const source = notePieces(url, path => readFileSync(path, 'utf8'));
  return source ? { shortCircuit: true, format: 'module', source } : next(url, context);
} });
const { T, view } = await effects();
const { makeBatches } = await import(new URL('batch.js', battle));
const { asPiece } = await import(new URL('piece-paint.js', battle));
// 게임의 조명이 준비하는 네 번 읽기 식을 파편 재질도 사용한다.
await import('../../game-map/src/world-real/shadow-filter.js');
afterEach(() => view.rest());

const rules = drawRules({ battle: true, touch: false }), height = 1080, born = () => [];
const edge = rules.blast.lod.px[0], lod = shot => judge([shot], { rules, born }).filter(row => row.kind === 'blast' && row.slot === 'LOD');

function shotOf(long, rows, { exact = false, unknown = false } = {}) {
  const scene = new T.Scene(), camera = lens(T, [0, 0, 0], [0, 0, -1]);
  if (exact) {
    camera.projectionMatrix.elements[5] = 1;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }
  scene.draw = mesh => scene.add(mesh);
  camera.layers.enableAll();
  const geometry = new T.CylinderGeometry(.1, .1, long, 6);
  const map = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  const material = new T.MeshStandardMaterial({ map }), batches = makeBatches(scene);
  asPiece(material, geometry);
  batches.reserve(geometry, material, rows.length, false, false, 0);
  batches.standPieces();
  for (const { distance, scale = 1 } of rows) {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.z = -distance;
    mesh.scale.setScalar(scale);
    batches.add(mesh);
  }
  batches.sync();
  const [page] = batches.meshes();
  if (unknown) {
    const mesh = new T.InstancedMesh(geometry, page.material, 1);
    mesh.name = page.name;
    mesh.setMatrixAt(0, new T.Matrix4().makeTranslation(0, 0, -12));
    scene.add(mesh);
  }
  const shooter = makeShooter();
  const renderer = { ...shooter.stand, getContext: () => shooter.gl, getRenderTarget: () => ({ height }) };
  view.look(camera, height);
  scene.updateMatrixWorld();
  const data = sorted(shooter.shoot(renderer, scene, camera), { camera, height, rules, born, scene, renderer });
  assert.deepEqual(data.broken.map(({ why }) => why), []);
  const { looks } = data.rows.get('blast');
  return { shot: { ...data, name: '파편 재질', camera, height, focus: new T.Vector3() },
    measured: looks.filter(look => look.object === page), unknown: looks.find(look => look.object !== page), scale: pixelScale(camera, height) };
}

test('맥에서 읽은 혼합 구간과 근경 두 행은 정점 표본이 작아도 재질 위반에 넣지 않는다', () => {
  // ea03a626f의 원본 최장 변, 최대 축 배율, 행 원점 거리, 셰이더 화소와 검사 화소.
  for (const { long, scale, distance, pixels, oldPixels, reads } of [
    { long: 1, scale: 1.100000030, distance: 30.620629454, pixels: 48.013436, oldPixels: 40.955797, reads: 8 },
    { long: 2, scale: .240000005, distance: 11.595100937, pixels: 55.328757, oldPixels: 36.183656, reads: 7 },
  ]) {
    const sample = shotOf(long, [{ scale, distance: distance / 2 }, { scale, distance }]);
    const [near, row] = sample.measured;
    assert.ok(Math.abs(row.readPixels - pixels) < .001);
    Object.assign(near, { stage: 0, now: 0, reads: 7 });
    // 기존 검사에 들어온 정점 표본의 화소와 단계, 실제 읽기 횟수를 다시 준다.
    const size = oldPixels * row.metres / (sample.scale * 1.5);
    Object.assign(row, { size, stage: 1, now: 1, reads });
    assert.deepEqual(lod(sample.shot), []);
  }
});

test('47.9화소와 48화소에서 근경만큼 읽으면 잡고 출처 없는 행은 기존 판정으로 센다', () => {
  const rasterScale = height / 2;
  const sample = shotOf(1, [60, 50, 47.9, edge].map(pixels => ({ distance: rasterScale / pixels })), { exact: true, unknown: true });
  const [near, blend, far, boundary] = sample.measured, alien = sample.unknown;
  assert.ok(Math.abs(far.readPixels - 47.9) < .001);
  assert.equal(boundary.readPixels, edge);
  assert.equal(alien.readPixels, undefined);
  // 먼 두 행이 근경처럼 읽고 기존 표본만 근경으로 분류한 경우를 조립한다.
  for (const row of [near, far, boundary]) Object.assign(row, { stage: 0, now: 0, reads: 7 });
  Object.assign(blend, { stage: 1, now: 1, reads: 8 });
  Object.assign(alien, { stage: 1, now: 1, reads: 7 });
  const [warning] = lod(sample.shot);
  assert.match(warning.why, /48화소를 넘은 3곳.*7번/);
});

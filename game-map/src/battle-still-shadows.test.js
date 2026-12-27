// 정본: [그림자](../../design/RENDERING-STRATEGY-CANON.md#그림자)
import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { makeBatches } from './battle/batch.js';
import { bindPiece, mountPieces, piece, releaseCuts, restCuts, stockPieces } from './battle/cut.js';
import { castLayer } from './shared/unit-layers.js';

const ledger = () => { const log = []; return { log, rest: mesh => log.push(['rest', mesh]), stir: (mesh, casts, box) => { assert.equal(box.length, 6); log.push(['stir', mesh, casts]); }, clear: box => log.push(['clear', ...box]) }; };
const part = { count: 3, position: new Float32Array(9), normal: new Float32Array(9), uv: new Float32Array(6) };

test('제자리에 멈춘 조각만 그림자 사본으로 옮기고, 움직이거나 사라지면 되돌린다', () => {
  stockPieces();
  const scene = new Group(), carrier = new Group(), shadows = ledger(), after = [];
  mountPieces(scene, { defer: each => after.push(each) }, new MeshBasicMaterial());
  const mesh = piece(part, new MeshStandardMaterial());
  mesh.layers.enable(castLayer);
  bindPiece(mesh, carrier);
  const frames = (count, move = 0) => { for (let i = 0; i < count; i++) { carrier.position.y -= move; carrier.updateMatrixWorld(); scene.updateMatrixWorld(); restCuts(shadows); } };
  const said = () => shadows.log.map(([kind, which, ...rest]) => [kind, which === mesh, ...rest]);
  frames(20, .5);
  assert.deepEqual(shadows.log, []);
  frames(20);
  assert.deepEqual(said(), [['rest', true]]);
  frames(1, .5);
  assert.deepEqual(said().at(-1), ['stir', true, true]);
  frames(20);
  assert.equal(shadows.log.length, 3);
  releaseCuts(carrier.userData);
  frames(1);
  assert.deepEqual(said().at(-1), ['stir', true, true]);
  frames(5);
  assert.equal(shadows.log.length, 4);
  for (const each of after) each();
});

test('맞은 벽의 떨림이 3cm 안으로 잦아들면 멈춘 것으로 보고, 조금씩 밀려나 3cm를 넘으면 되돌린다', () => {
  stockPieces();
  const scene = new Group(), carrier = new Group(), shadows = ledger(), after = [];
  mountPieces(scene, { defer: each => after.push(each) }, new MeshBasicMaterial());
  const mesh = piece(part, new MeshStandardMaterial());
  mesh.layers.enable(castLayer);
  bindPiece(mesh, carrier);
  const kinds = () => shadows.log.map(([kind]) => kind);
  const frame = x => { carrier.position.x = x; carrier.updateMatrixWorld(); scene.updateMatrixWorld(); restCuts(shadows); };
  for (let i = 0; i < 30; i++) frame(i % 2 ? .1 : -.1);
  assert.deepEqual(kinds(), []);
  for (let i = 0; i < 30; i++) frame(i % 2 ? .01 : -.01);
  assert.deepEqual(kinds(), ['rest']);
  for (let i = 0; i < 40; i++) frame(i * .002);
  assert.deepEqual(kinds().slice(0, 2), ['rest', 'stir']);
  releaseCuts(carrier.userData);
  for (const each of after) each();
});

// 다시 연 전투는 셰이더를 준비하기 전에 잔해를 놓는다(battle/index.js 의 rehearse, opened).
test('셰이더를 준비하기 전에 놓은 잔해가 준비를 마친 뒤에도 그려진다', () => {
  const batches = makeBatches({ draw() {} }), geometry = new BoxGeometry(), material = new MeshStandardMaterial();
  batches.reserve(geometry, material, 4, true, false, 1024);
  batches.preparePages(4);
  const ground = batches.rubblePool(600), owner = { scraps: [], points: [] }, source = new Mesh(geometry, material);
  for (let i = 0; i < 600; i++) { source.position.set(i + 1, 0, 0); ground.put(owner, geometry, material, source, []); }
  batches.sync();
  for (const mesh of batches.meshes()) { mesh.visible = true; mesh.count = 1; mesh.setMatrixAt(0, new Matrix4().makeScale(0, 0, 0)); }
  batches.rewrite();
  batches.sync();
  const drawn = batches.meshes().filter(mesh => mesh.visible).flatMap(mesh => Array.from({ length: mesh.count }, (_, i) => mesh.instanceMatrix.array[i * 16 + 12]));
  assert.deepEqual(drawn.sort((a, b) => a - b), Array.from({ length: 600 }, (_, i) => i + 1));
});

test('멈춘 묶음은 바뀔 때만 사본에 다시 얹고, 빠진 것이 있을 때만 그림자를 새로 그린다', () => {
  const batches = makeBatches({ draw() {} }), shadows = ledger(), geometry = new BoxGeometry(), material = new MeshStandardMaterial();
  batches.reserve(geometry, material, 4, true, false, 4);
  batches.shadeWith(shadows);
  const ground = batches.rubblePool(4), owner = { scraps: [], points: [] }, source = new Mesh(geometry, material);
  ground.put(owner, geometry, material, source, []);
  batches.sync();
  batches.sync();
  assert.deepEqual(shadows.log.map(([name]) => name), ['rest']);
  ground.put(owner, geometry, material, source, []);
  batches.sync();
  assert.deepEqual(shadows.log.map(([name]) => name), ['rest', 'rest']);
  ground.erase(owner, 0);
  batches.sync();
  assert.deepEqual(shadows.log.map(([name]) => name), ['rest', 'rest', 'clear', 'rest']);
  assert.deepEqual(shadows.log[2], ['clear', -.5, -.5, -.5, .5, .5, .5]);
});

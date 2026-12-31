// 정본: [그림자](../../design/RENDERING-STRATEGY-CANON.md#그림자)
import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, CylinderGeometry, DoubleSide, Frustum, Group, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera, Raycaster, Vector3 } from 'three';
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

test('파편의 그림자는 해를 보는 세 면만 보내고, 해에서 본 깊이는 상자를 다 그린 것과 같다', () => {
  const drawn = [], batches = makeBatches({ draw: mesh => drawn.push(mesh) }), material = new MeshStandardMaterial({ side: DoubleSide }), box = new BoxGeometry(), bar = new CylinderGeometry(.06, .06, 1, 5), ball = new CylinderGeometry(.5, .5, 1, 12);
  const ground = batches.rubblePool(120, () => true), owner = { scraps: [], points: [] };
  for (const geometry of [box, bar, ball]) batches.reserve(geometry, material, 0, true, false, 600);
  batches.shadeWith(ledger());
  let state = 7;
  const random = () => (state = state * 16807 % 2147483647) / 2147483647, source = new Mesh(box, material);
  for (const geometry of [box, bar, ball]) for (let i = 0; i < 40; i++) {
    source.position.set(random() * 40, random() * 4, random() * 40); source.rotation.set(random() * 6, random() * 6, random() * 6);
    if (geometry === box) source.scale.set(.4 + random() * 5, .4 + random() * 5, .4 + random() * 5); else source.scale.set(1.1, 1.5, 1.1);
    ground.put(owner, geometry, material, source, []);
  }
  batches.sync(); batches.finishPreparation();
  const sun = new OrthographicCamera(-60, 60, 60, -60, .5, 400), frustum = new Frustum(), shades = drawn.filter(({ name }) => name === 'Rubble shadows'), of = geometry => shades.find(shade => batches.meshes().some(mesh => mesh.shade === shade && mesh.geometry === geometry && mesh.total));
  const [whole, slim, thick] = [box, bar, ball].map(of), triangles = ({ geometry: { index } }) => index.count / 3, ray = new Raycaster();
  ray.layers.enableAll();
  assert.deepEqual([whole, slim, thick].map(triangles), [6, 6, triangles({ geometry: ball })]);
  const model = batches.meshes().find(mesh => mesh.shade === whole);
  let hits = 0;
  for (const [x, y, z] of [[80, 120, 30], [-90, 60, 70], [10, 150, -120], [-60, 25, -140]]) {
    sun.position.set(20 + x, y, 20 + z); sun.lookAt(20, 0, 20); sun.updateMatrixWorld();
    frustum.setFromProjectionMatrix(new Matrix4().multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse));
    assert.ok(whole.intersectsFrustum(frustum)); model.count = model.total;
    assert.equal(whole.count, 40);
    whole.boundingSphere = model.boundingSphere;
    for (let i = 0; i < 400; i++) {
      ray.setFromCamera({ x: random() * .7 - .35, y: random() * .5 - .25 }, sun);
      const [full] = ray.intersectObject(model), [part] = ray.intersectObject(whole);
      assert.equal(Boolean(part), Boolean(full));
      if (full) { hits++; assert.ok(Math.abs(full.distance - part.distance) < 1e-3, full.distance + ' ' + part.distance); }
    }
  }
  assert.ok(hits > 200, String(hits));
});

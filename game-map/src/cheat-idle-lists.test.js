import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial } from 'three';
import { makeBatches, walked } from './battle/batch.js';
import { bindPiece, cutCounts, mountPieces, piece, releaseCuts, restCuts, stockPieces, watched } from './battle/cut.js';
import { openLeanActs } from './cheat/gate/lean-acts.js';
import { switchOf } from './cheat/parts/kinds.js';
import { castLayer } from './shared/unit-layers.js';

function opened() {
  const acts = new Set(), counts = {}, renderer = { render() {} };
  const lean = openLeanActs({ renderer, acts, count: (name, n = 1) => { counts[name] = (counts[name] ?? 0) + n; }, root: () => new Group() });
  const turn = (...names) => { acts.clear(); for (const name of names) acts.add(name); lean.changed(); };
  return { lean, turn, counts };
}
const lucky = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;

/** 물체를 더하고 빼고 멈추며 그린 묶음의 값을 장마다 모은다. */
function battle(steps, before = () => {}) {
  const batches = makeBatches({ draw() {} }), shapes = [new BoxGeometry(), new BoxGeometry(2, 1, 1)], paints = [new MeshStandardMaterial(), new MeshStandardMaterial()], random = lucky(11), objects = [], pictures = [];
  for (const shape of shapes) for (const paint of paints) batches.reserve(shape, paint, 64, true, false, 64);
  for (let step = 0; step < steps; step++) {
    before(step);
    if (random() < .5 && objects.length < 40) { const mesh = new Mesh(shapes[random() * 2 | 0], paints[random() * 2 | 0]); mesh.position.set(random() * 9, step, 0); mesh.userData.still = random() < .4; mesh.castShadow = true; objects.push(mesh); batches.add(mesh); }
    for (const mesh of objects) if (!mesh.userData.still) { mesh.position.x += random(); mesh.visible = random() > .1; }
    if (random() < .2 && objects.length) { const [mesh] = objects.splice(random() * objects.length | 0, 1); batches.remove(mesh); }
    if (random() < .2) { const mesh = objects.find(each => !each.userData.still); if (mesh) { mesh.visible = true; mesh.userData.still = true; batches.settle(); } }
    batches.sync();
    pictures.push(batches.meshes().map(({ count, visible, instanceMatrix }) => [count, visible, ...instanceMatrix.array.slice(0, count * 16)]));
  }
  return { batches, pictures, objects };
}
test('묶음은 멈춘 잔해를 훑지 않아도 장마다 같은 값을 같은 차례로 적는다', () => {
  const { turn, counts, lean } = opened(), plain = battle(300).pictures;
  // 백 번째 장에서 켜고 이백 번째 장에서 끈다.
  const { pictures } = battle(300, step => { if (step === 100) turn('idleLists'); if (step === 200) { assert.ok(counts.idleLists > 100, String(counts.idleLists)); turn(); } });
  assert.deepEqual(pictures, plain);
  assert.equal(walked.entries, undefined);
  lean.close();
});
test('멈춘 묶음이 바뀐 장에는 모두 훑고, 바뀌지 않은 장에는 움직이는 것만 훑는다', () => {
  const { turn, counts, lean } = opened(), batches = makeBatches({ draw() {} }), shape = new BoxGeometry(), paint = new MeshStandardMaterial();
  batches.reserve(shape, paint, 8, true, false, 8);
  const add = still => { const mesh = new Mesh(shape, paint); mesh.castShadow = true; mesh.userData.still = still; batches.add(mesh); return mesh; };
  add(false); add(true); const wreck = add(true);
  turn('idleLists');
  batches.sync(); assert.equal(counts.idleLists, undefined);
  batches.sync(); assert.equal(counts.idleLists, 2);
  batches.remove(wreck); batches.sync(); assert.equal(counts.idleLists, 2);
  batches.sync(); assert.equal(counts.idleLists, 3);
  turn(); batches.sync(); assert.equal(counts.idleLists, 3);
  assert.equal(batches.has(wreck), false);
  assert.equal(batches.inventory().registered, 2);
  lean.close();
});

const part = { count: 3, position: new Float32Array(9), normal: new Float32Array(9), uv: new Float32Array(6) };
/** 조각을 빌리고 옮기고 돌려주며 그림자에 넘긴 것을 장마다 모은다. 칸이 아니라 조각의 번호로 적는다. */
function cuts(steps, before = () => {}) {
  stockPieces();
  const scene = new Group(), after = [], names = new Map(), carriers = [], log = [], random = lucky(5), paint = new MeshStandardMaterial();
  let step = 0, made = 0;
  const shadows = { rest: mesh => log.push(`${step} rest ${names.get(mesh)}`), stir: (mesh, casts) => log.push(`${step} stir ${names.get(mesh)} ${casts}`), clear() {} };
  mountPieces(scene, { defer: each => after.push(each) }, new MeshBasicMaterial());
  for (; step < steps; step++) {
    before(step);
    if (random() < .4) { const carrier = new Group(), mesh = piece(part, paint); names.set(mesh, made++); mesh.layers.enable(castLayer); bindPiece(mesh, carrier); carriers.push({ carrier, moving: random() * 30 }); }
    for (const each of carriers) if (each.moving-- > 0) each.carrier.position.y -= .5; else if (random() < .01) each.moving = 5;
    if (random() < .15 && carriers.length) releaseCuts(carriers.splice(random() * carriers.length | 0, 1)[0].carrier.userData);
    for (const { carrier } of carriers) carrier.updateMatrixWorld();
    scene.updateMatrixWorld(); restCuts(shadows);
  }
  for (const { carrier } of carriers) releaseCuts(carrier.userData);
  restCuts(shadows);
  for (const each of after) each();
  return log.sort();
}
test('절단 조각은 쓰는 칸만 살펴도 멈추고 되돌리는 때가 같다', () => {
  const { turn, counts, lean: gate } = opened(), plain = cuts(400), room = cutCounts().reduce((sum, { size }) => sum + size, 0);
  let before;
  const lean = cuts(400, step => { if (step === 100) turn('idleLists'); if (step === 101) before = counts.idleLists ?? 0; if (step === 102) assert.ok(counts.idleLists - before > room * .8, `${counts.idleLists - before} / ${room}`); if (step === 300) turn(); });
  assert.ok(plain.filter(line => line.includes('stir')).length > 20);
  assert.deepEqual(lean, plain);
  assert.equal(watched.slots, undefined);
  gate.close();
});
test('반납한 칸의 그림자는 비워진 뒤에도 칸 번호 순서대로 지운다', t => {
  stockPieces();
  const scene = new Group(), after = [], drawn = [], stirred = [], paint = new MeshStandardMaterial();
  const shadows = { rest: mesh => drawn.push(mesh), stir: mesh => stirred.push(mesh) };
  mountPieces(scene, { defer: each => after.push(each) }, new MeshBasicMaterial());
  t.after(() => { for (const each of after) each(); });
  const carriers = Array.from({ length: 4 }, () => new Group());
  const meshes = carriers.map(carrier => {
    const mesh = piece(part, paint);
    mesh.layers.enable(castLayer);
    bindPiece(mesh, carrier);
    return mesh;
  });
  const order = [...meshes].sort((a, b) => a.geometry.drawRange.start - b.geometry.drawRange.start);
  const frame = () => { scene.updateMatrixWorld(); restCuts(shadows); };
  for (let i = 0; i < 15; i++) frame();
  assert.deepEqual(drawn, order);
  for (const carrier of [...carriers].reverse()) releaseCuts(carrier.userData);
  frame();
  frame();
  assert.deepEqual(stirred, order);
});

test('닫으면 두 자리를 비운다', () => {
  const { turn, lean } = opened();
  turn('idleLists');
  assert.equal(typeof walked.entries, 'function');
  lean.close();
  assert.deepEqual([walked.entries, watched.slots, switchOf('idle.lists').acts], [undefined, undefined, ['idleLists']]);
});

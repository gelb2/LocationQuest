// 정본: [묶어 그리는 적](../../design/BATTLE-CANON.md#묶어-그리는-적)
// 화면 밖에서 쉬는 잔해는 가장 자세한 모형으로 가는 전환을 미루고, 화면에 가까워진 첫 장에 제 단계로 선다.
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import * as T from 'three';
import { assets, fleet, game, stockAll } from './battle-unit-stock.fixture.mjs';
import { openShadowSight } from './battle/shadow-sight.js';
import { drawBuildingCover } from './shared/building-cover.js';

// 게임 모듈을 바꿔 끼운 뒤에 읽는다.
const { camera: view, drawn, scene } = await import('./battle/scene.js'), { unitDraw } = await import('./battle/unit-draw.js');
const [spec] = fleet.heavy, long = spec.size.length ?? 8, made = await stockAll({ list: [{ kind: 'heavy', spec }] }), { crowd } = made, [kind] = crowd.kinds, { field } = game;
const shadows = { clear() {}, lay() {} }, sun = new T.OrthographicCamera(-900, 900, 900, -900, 1, 4000), sight = openShadowSight();
sun.position.set(300, 900, 200); sun.lookAt(0, 0, 0); sun.updateMatrixWorld();
Object.assign(view, { fov: 44, aspect: 16 / 9, near: .5, far: 9500 }); view.updateProjectionMatrix();
field.clock = 100;
drawn.placed = () => crowd.arrange(view, shadows, field.clock);
after(() => made.dispose());

/** 1m 앞의 1m 가 차지하는 화소. 잔해는 700화소의 107.5%(752.5)에서 가장 자세한 모형이 된다. */
const scale = 8000;
function frame(seconds = 1 / 60, wide = scale, inspect) {
  field.clock += seconds;
  made.roll(wide);
  drawn.begin();
  try { inspect?.(); } finally { drawn.end(); }
}
/** 원점의 잔해가 `pixels` 로 보이는 자리에서, 잔해를 보는 쪽에서 `turn` 만큼 돌아선다. */
function look(pixels, turn = 0, wide = scale) {
  view.position.set(0, 0, wide * long / pixels);
  view.rotation.set(0, turn, 0);
}
const away = Math.PI;
/** 400화소에서 가운데 단계로 쉬는 잔해. `burnt` 를 끄면 산 적이다. */
function stand(t, { burnt = true } = {}) {
  const unit = game.late.takeUnit('heavy', spec), { root } = unit, copy = made.owner.get(root), row = kind.units.find(each => each.copy === copy);
  const entry = { root, crashed: true, age: 0, holdDur: Infinity };
  root.visible = true; root.position.set(0, 0, 0); root.rotation.set(0, 0, 0);
  if (burnt) {
    assets.applyScorchedWreckMaterials({ root, kind: 'heavy', hpGroup: unit.hpGroup });
    unit.hpGroup.visible = false;
    assets.crushedWrecks.push(entry);
  }
  let left = false;
  function leave() {
    // 거둔 사본은 같은 시험에서 다시 나올 수 있다.
    if (left) return;
    left = true;
    const at = assets.crushedWrecks.indexOf(entry);
    if (at >= 0) assets.crushedWrecks.splice(at, 1);
    root.visible = false;
    drawn.begin(); drawn.end();
    made.collect();
    for (let i = 0; i < 10; i++) made.roll(1);
  }
  t.after(() => { leave(); drawBuildingCover(view, [], 0); unitDraw.rest = true; });
  look(400);
  for (let i = 0; i < 6; i++) frame(.3);
  assert.deepEqual([copy.level, copy.blend, row.laid], [1, -1, burnt]);
  return { unit, root, copy, row, leave };
}
const rowsOf = ({ place, count }) => Array.from({ length: count }, (_, i) => place.array[i * 2]);
/** 이 잔해가 든 [단계, 점묘] 목록. */
const listed = ({ row: { row } }) => kind.wreck.flatMap((pair, tier) => pair.flatMap((list, fade) => rowsOf(list).includes(row) ? [[tier, fade]] : []));

test('화면 밖에서 가까워졌다가 멀어진 채 돌아온 쉬는 잔해는 단계를 한 번도 바꾸지 않는다', t => {
  const each = stand(t), { copy } = each;
  look(775, away);
  for (let i = 0; i < 20; i++) { frame(.3); assert.deepEqual([copy.level, copy.blend, copy.hidden], [1, -1, true]); }
  look(487);
  for (let i = 0; i < 20; i++) { frame(.1); assert.deepEqual([copy.level, copy.blend, copy.hidden, listed(each)], [1, -1, false, [[1, 0]]]); }
});

test('돌아올 때도 가까우면 보이는 첫 장부터 가장 자세한 모형만 그리고, 거기서부터 1.25초를 지킨다', t => {
  const each = stand(t), { copy, unit } = each;
  look(900, away);
  for (let i = 0; i < 5; i++) frame(.5);
  assert.equal(copy.level, 1);
  if (unit.trackShoeMesh) assert.ok(unit.trackShoeMesh.visible, '건카메라가 비추는 궤도판은 켜 둔다');
  look(900); frame();
  assert.deepEqual([copy.level, copy.prior, copy.blend, copy.hidden, listed(each)], [0, 0, -1, false, [[0, 0]]]);
  look(400); frame(.2);
  assert.deepEqual([copy.level, copy.blend], [0, -1], '0.25초 안에는 그대로다');
  frame(.1);
  assert.deepEqual([copy.level, copy.blend, listed(each)], [1, 0, [[0, 1], [1, 1]]], '그 뒤에는 점묘로 바꾼다');
  if (unit.trackShoeMesh) assert.equal(unit.trackShoeMesh.visible, false, '건카메라가 아닌 T0→T1+ 전환 시작 시 궤도판을 바로 숨긴다');
});

for (const delayed of [false, true]) {
  test(`멈춘 잔해의 궤도판은 ${delayed ? '화면에 돌아온' : '점묘를 끝낸'} 첫 장에 차체 자리를 따른다`, t => {
    const { root, copy, unit } = stand(t), shoes = unit.trackShoeMesh;
    assert.ok(shoes);
    assert.equal(shoes.visible, false);
    const aim = (pixels, turn = 0) => { look(pixels, turn); view.position.add(root.position); };
    root.position.set(1200, 2, 250);
    root.rotation.y = .6;
    aim(400);
    for (let i = 0; i < 6; i++) frame(.3);
    const expected = new T.Matrix4().multiplyMatrices(root.matrixWorld, shoes.matrix);
    assert.deepEqual([root.still, shoes.visible, shoes.moved, shoes.matrixWorld.equals(expected)], [true, false, true, false]);

    if (delayed) {
      aim(900, away);
      frame(.3);
      assert.deepEqual([copy.level, copy.hidden, shoes.visible, shoes.moved], [1, true, true, true]);
      aim(900);
    } else {
      aim(900);
      frame(.3);
      assert.deepEqual([copy.level, copy.blend, shoes.visible], [0, 0, false]);
    }
    frame(.3, scale, () => {
      assert.deepEqual([root.still, copy.level, copy.blend, shoes.moved], [true, 0, -1, false]);
      assert.ok(scene.children.includes(shoes));
      assert.ok(shoes.matrixWorld.equals(expected));
      const frustum = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse));
      assert.ok(shoes.intersectsFrustum(frustum));
    });
  });
}

test('본 화면의 가장자리를 지나는 근거리 잔해는 보이는 궤도판만 보내고 돌아오면 모두 보낸다', t => {
  const { unit } = stand(t), shoes = unit.trackShoeMesh;
  const original = shoes.instanceMatrix.array.slice(), all = shoes.count, placed = drawn.placed;
  drawn.placed = afterDraw => crowd.arrange(view, shadows, field.clock, afterDraw);
  t.after(() => { drawn.placed = placed; });
  look(1100);
  frame(.3);
  frame(.3);
  const edge = view.position.z * Math.tan(T.MathUtils.degToRad(view.fov / 2)) * view.aspect;
  let partial = false;
  for (const shift of [-2, -1, 0, 1, 2]) {
    look(1100);
    view.position.x = edge + shift;
    frame(1 / 60, scale, () => {
      if (!scene.children.includes(shoes) || !shoes.count || shoes.count === all) return;
      partial = true;
      assert.ok(shoes.count < all);
      assert.ok(shoes.matrixWorld.equals(new T.Matrix4().multiplyMatrices(unit.root.matrixWorld, shoes.matrix)));
    });
    assert.equal(shoes.count, all);
    assert.deepEqual(shoes.instanceMatrix.array, original);
  }
  assert.ok(partial, '시야 경계에 걸린 궤도판을 같은 메시에서 일부만 보낸다');
  look(1100);
  frame(1 / 60, scale, () => assert.equal(shoes.count, all));
});

test('여유 안으로 들어온 장에 화면 밖에서 단계를 바꾸고, 보이는 동안에는 점묘가 없다', t => {
  const each = stand(t), { copy } = each;
  look(900, away); frame(.3);
  let changed, seen = 0;
  for (let turn = 180; turn >= 0; turn -= .5) {
    look(900, T.MathUtils.degToRad(turn)); frame();
    if (changed === undefined && copy.level === 0) { changed = turn; assert.ok(copy.hidden, '아직 화면 밖이다'); }
    assert.equal(copy.blend, -1);
    if (!copy.hidden) { seen++; assert.deepEqual(listed(each), [[0, 0]]); }
  }
  assert.ok(changed < 180 && seen > 0, `${changed} ${seen}`);
});

test('이번 걸음에 움직인 잔해와 산 적은 화면 밖에서도 하던 대로 바꾼다', t => {
  const wreck = stand(t);
  look(900, away); wreck.root.position.y -= .01; frame(.3);
  assert.deepEqual([wreck.copy.level, wreck.copy.prior, wreck.copy.blend, wreck.root.still], [0, 1, 0, false]);
  wreck.leave();
  const { copy } = stand(t, { burnt: false });
  look(900, away); frame(.3);
  assert.deepEqual([copy.level, copy.prior, copy.blend], [0, 1, 0]);
});

test('이미 시작한 전환은 화면을 벗어나도 0.25초에 끝나고 낮추기는 0.25초, 높이기는 1.25초를 지킨다', t => {
  const { copy } = stand(t);
  look(900); frame(.3);
  assert.deepEqual([copy.level, copy.blend], [0, 0]);
  look(900, away); frame(.1);
  assert.ok(copy.level === 0 && Math.abs(copy.blend - .4) < 1e-6);
  look(400, away); frame(.2);
  assert.deepEqual([copy.level, copy.blend], [0, -1]);
  frame(.2); assert.deepEqual([copy.level, copy.blend], [0, -1]);
  frame(.1); assert.deepEqual([copy.level, copy.blend], [1, 0], '멀어지는 전환은 화면 밖에서도 미루지 않고 0.25초 뒤 바로 낮춘다');
  frame(.3); assert.deepEqual([copy.level, copy.blend], [1, -1]);
  look(900); frame(1.2);
  assert.deepEqual([copy.level, copy.blend], [1, -1], '가까워지는 전환은 1.25초를 지킨다');
  frame(.1); assert.deepEqual([copy.level, copy.blend], [0, 0]);
});

test('건물에 가린 잔해와, 쉬는 그림자를 끈 잔해는 미루지 않는다', t => {
  const hidden = stand(t), { z } = (look(900), view.position);
  view.updateMatrixWorld();
  const wall = new Float64Array([0, -90, z / 2, 90, z / 2, -5, 60]);
  drawBuildingCover(view, wall, wall.length); frame(.3);
  assert.deepEqual([hidden.copy.hidden, hidden.copy.level, hidden.copy.blend], [true, 0, 0]);
  drawBuildingCover(view, wall, 0);
  hidden.leave();
  const loose = stand(t);
  unitDraw.rest = false; look(400, away); frame(.3);
  assert.equal(loose.row.laid, false);
  look(900, away); frame(.3);
  assert.deepEqual([loose.copy.level, loose.copy.blend], [0, 0]);
});

test('그림판과 그리는 끝에서 돌아오는 전환은 미루지 않는다', t => {
  const { copy } = stand(t), wide = 2000, { carded } = copy;
  t.after(() => { copy.carded = carded; });
  copy.carded = true;
  // 60화소는 그림판, 20화소는 560m 밖이다.
  for (const [pixels, level] of [[60, 3], [20, 4]]) {
    look(pixels, 0, wide); for (let i = 0; i < 4; i++) frame(2, wide);
    assert.equal(copy.level, level);
    look(900, away, wide); frame(.3, wide);
    assert.deepEqual([copy.level, copy.prior, copy.blend], [0, level, 0]);
    frame(2, wide);
  }
});

test('미루는 동안과 바꾼 뒤에 멈춘 그림자의 도형과 행렬이 같다', t => {
  const { copy, row } = stand(t), { shades, table: { table, poses } } = crowd, width = poses.image.width * 4;
  const cast = () => {
    sight.take(view, sun, 2048); crowd.shade(sight, true, shadows);
    // 줄의 첫 칸은 바퀴의 각과 점묘의 정도다. 그 뒤가 무리의 행렬이다.
    return [[shades.near, shades.far, shades.still, shades.newly].map(({ place, count }) => [...place.array.slice(0, count * 2)]), [...table.slice(row.row * width + 4, (row.row + 1) * width)]];
  };
  look(900, away); frame(.3);
  const held = cast();
  assert.equal(copy.level, 1);
  assert.deepEqual(held[0].map(({ length }) => length), [0, 0, 2, 0]);
  look(900); frame();
  assert.equal(copy.level, 0);
  assert.deepEqual(cast(), held);
});

test('미루던 잔해를 거둔 뒤 다시 꺼낸 적은 첫 장부터 제 단계로 서고, 미룬 일을 물려받지 않는다', t => {
  const first = stand(t);
  look(900, away); frame(.3);
  assert.equal(first.copy.level, 1);
  first.leave();
  const next = stand(t, { burnt: false });
  assert.equal(next.copy, first.copy, '같은 사본이다');
  look(900); frame(.3);
  assert.deepEqual([next.copy.level, next.copy.prior, next.copy.blend], [0, 1, 0], '점묘로 바꾼다');
});

// 정본: [웨이브](../../design/BATTLE-CANON.md#웨이브)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import { makeGl } from '../../verification/three-frame-cost/blank-gl.mjs';
import { fadePaints } from './battle/fade-paint.js';
import { copyOf, gunDetail, levelsOf, recycleCopies } from './battle/unit-copy.js';
import { everyDiscard } from './cheat/gate/twins.js';

function sample(id = 'first') {
  const root = new T.Group(), turretGrp = new T.Group(), fill = new T.Mesh(), shadowMesh = new T.Mesh();
  const wheel = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshStandardMaterial(), 1);
  const trackShoeMesh = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshStandardMaterial(), 2);
  root.position.set(1, 2, 3);
  turretGrp.rotation.set(.3, .1, -.15, 'YZX');
  wheel.userData.rolls = true;
  wheel.instanceColor = new T.InstancedBufferAttribute(new Float32Array(3), 3);
  levelsOf.set(wheel, [wheel.geometry, new T.BoxGeometry(), new T.BoxGeometry()]);
  trackShoeMesh.setMatrixAt(0, new T.Matrix4().makeTranslation(3, 4, 5));
  turretGrp.add(wheel);
  root.add(turretGrp, fill, trackShoeMesh);
  return { spec: { id }, root, fill, fillMat: fill.material, turretGrp, wheel, wheels: [wheel], trackShoeMesh, shadowMesh };
}

function stock(counts) {
  const kinds = new Map(), owner = new Map(), enemies = [], wrecks = [], debris = [];
  const pool = recycleCopies(kinds, owner, enemies, wrecks, debris);
  const calls = [];
  for (const [id, count] of Object.entries(counts)) {
    const model = sample(id), free = [];
    for (let i = 0; i < count; i++) {
      const copy = copyOf(model, () => {});
      copy.renew();
      const renew = copy.renew;
      copy.renew = () => { calls.push(copy.made); renew(); };
      free.push(copy);
    }
    kinds.set(id, { free });
  }
  return { kinds, owner, enemies, wrecks, debris, pool, calls };
}

test('반납한 사본은 연결·자세·재질·거리 단계·바퀴와 인스턴스 행렬을 첫 출격 상태로 되돌린다', () => {
  const model = sample(), copy = copyOf(model, () => {}), { made } = copy;
  copy.renew();
  const { root, turretGrp, fill, shadowMesh, wheel, trackShoeMesh } = made;
  const pose = turretGrp.matrixWorld.clone(), shadow = shadowMesh.matrixWorld.clone();
  const wheelColor = wheel.instanceColor, { other } = gunDetail(wheel);
  copy.see(900, 0); copy.see(30, 1);
  assert.equal(other.visible, true);
  assert.notEqual(wheel.material, model.wheel.material);
  made.wheels[0].rotation.x = 7;
  copy.roll();
  wheel.instanceColor = null;
  wheel.material = new T.MeshBasicMaterial();
  root.position.set(99, 0, 0);
  root.visible = false;
  turretGrp.matrixWorldAutoUpdate = false;
  turretGrp.visible = false;
  turretGrp.position.y += 12;
  turretGrp.rotation.set(2, 3, 1, 'XYZ');
  turretGrp.scale.setScalar(2);
  shadowMesh.position.y = 19;
  made.fillMat.color.setHex(0);
  fill.material = wheel.material;
  trackShoeMesh.setMatrixAt(0, new T.Matrix4());
  copy.renew();
  assert.equal(turretGrp.parent, root);
  assert.equal(turretGrp.matrixWorldAutoUpdate, true);
  assert.equal(turretGrp.visible, true);
  assert.equal(turretGrp.rotation.order, model.turretGrp.rotation.order);
  assert.deepEqual(turretGrp.quaternion.toArray(), model.turretGrp.quaternion.toArray());
  assert.deepEqual(turretGrp.matrixWorld, pose);
  assert.deepEqual(shadowMesh.matrixWorld, shadow);
  assert.equal(root.visible, true);
  assert.equal(wheel.material, model.wheel.material);
  assert.equal(wheel.geometry, model.wheel.geometry);
  assert.equal(wheel.instanceColor, wheelColor);
  assert.equal(wheelColor.array[0], 0);
  assert.equal(made.wheels[0].rotation.x, 0);
  assert.equal(other.visible, false);
  assert.equal(fill.material, made.fillMat);
  assert.notEqual(fill.material, model.fillMat);
  assert.deepEqual(fill.material.color, model.fillMat.color);
  assert.deepEqual(trackShoeMesh.instanceMatrix.array, model.trackShoeMesh.instanceMatrix.array);
  assert.equal(trackShoeMesh.visible, true);
  copy.see(900, 0); copy.see(30, 1);
  assert.equal(other.visible, true);
});

test('새로 나온 유닛은 섞을 앞 모형 없이 첫 장부터 제 단계로 그리고, 다음부터 점묘로 바꾼다', () => {
  const model = sample(), copy = copyOf(model, () => {}), { wheel, trackShoeMesh } = copy.made, { other, levels } = gunDetail(wheel);
  for (let round = 0; round < 2; round++) {
    copy.renew();
    copy.see(30, 5);
    assert.deepEqual([copy.level, copy.prior, copy.blend, other.visible, trackShoeMesh.visible], [2, 2, -1, false, false]);
    assert.ok(wheel.geometry === levels[2] && wheel.material === model.wheel.material);
    copy.see(900, 5.1);
    assert.deepEqual([copy.level, copy.prior, copy.blend, other.visible], [0, 2, 0, true]);
  }
});

/** 재질이 엮을 글과 유니폼. */
function written(material) {
  const { vertexShader, fragmentShader } = T.ShaderLib.standard, shader = { uniforms: {}, vertexShader, fragmentShader };
  material.onBeforeCompile(shader);
  return shader;
}

test('들어오는 재질과 나가는 재질은 글과 이름이 같고, 모든 점을 둘 가운데 하나만 그린다', () => {
  const blend = { value: 0 }, paints = fadePaints(blend), source = new T.MeshStandardMaterial(), [incoming, outgoing] = [false, true].map(out => paints.prepare(source, out)), [enter, leave] = [incoming, outgoing].map(written);
  assert.notEqual(incoming, outgoing);
  assert.equal(incoming.customProgramCacheKey(), outgoing.customProgramCacheKey());
  assert.deepEqual([enter.vertexShader, enter.fragmentShader, Object.keys(enter.uniforms)], [leave.vertexShader, leave.fragmentShader, Object.keys(leave.uniforms)]);
  assert.deepEqual([enter.uniforms.unitSide.value, leave.uniforms.unitSide.value], [1, -1]);
  assert.ok(enter.uniforms.unitBlend === blend && leave.uniforms.unitBlend === blend, '바꾼 정도는 두 방향이 함께 읽는다');
  assert.doesNotMatch(written(source).fragmentShader, /discard|unitBlend|unitSide/, '평소의 재질은 그대로다');
  assert.equal(enter.fragmentShader.match(everyDiscard)?.length, 1, '치트가 버리는 줄을 찾는다');
  // 셰이더의 식을 그대로 셈한다.
  const rule = enter.fragmentShader.match(/if \((unitSide [^;]*)\) discard;/)[1].replaceAll('screenDither()', 'dither').replaceAll('0.', '0'), dropped = new Function('unitSide', 'unitBlend', 'dither', `return ${rule};`);
  const near = Math.fround(.5), dots = [0, .25, near - 2 ** -25, near, near + 2 ** -24, .75, 1 - 2 ** -24];
  for (const amount of [0, .25, near, .75, 1]) for (const dot of dots) {
    assert.equal(dropped(1, amount, dot), dot >= amount, `들어옴 ${amount} ${dot}`);
    assert.equal(dropped(-1, amount, dot), dot < amount, `나감 ${amount} ${dot}`);
    assert.notEqual(dropped(1, amount, dot), dropped(-1, amount, dot));
  }
  paints.dispose();
});

test('두 방향을 번갈아 그리고 장면을 바꿔도 셰이더 하나로 저마다의 방향을 읽는다', () => {
  const gl = makeGl(), renderer = new T.WebGLRenderer({ canvas: gl.canvas, context: gl }), camera = new T.PerspectiveCamera(50, 2, .5, 500), box = new T.BoxGeometry(), blend = { value: .25 }, paints = fadePaints(blend), source = new T.MeshStandardMaterial(), held = {}, seen = [];
  const pair = [false, true].map(out => paints.prepare(source, out)), stage = list => { const scene = new T.Scene(); scene.add(new T.DirectionalLight(), ...list.map((material, i) => Object.assign(new T.Mesh(box, material), { renderOrder: i }))); return scene; };
  camera.position.z = 20;
  gl.log = { push(line) { const at = line.match(/^uniform1f\(#\d+:(unitSide|unitBlend),(.*)\)$/); if (at) held[at[1]] = Number(at[2]); else if (/^draw(Elements|Arrays)/.test(line)) seen.push([held.unitSide, held.unitBlend]); } };
  const first = stage([pair[0], pair[1], pair[0]]), next = stage([pair[1], pair[0]]);
  renderer.render(first, camera);
  assert.equal(renderer.info.programs.length, 1);
  blend.value = .75;
  renderer.render(next, camera); renderer.render(first, camera);
  assert.deepEqual(seen, [[1, .25], [-1, .25], [1, .25], [-1, .75], [1, .75], [1, .75], [-1, .75], [1, .75]]);
  assert.equal(renderer.info.programs.length, 1, '방향과 장면이 바뀌어도 새로 엮지 않는다');
  pair[0].dispose();
  renderer.render(stage([pair[1]]), camera);
  assert.deepEqual([seen.at(-1), renderer.info.programs.length], [[-1, .75], 1], '한쪽을 치워도 남은 쪽이 쓴다');
  paints.dispose(); renderer.dispose();
});

test('잔해의 전환은 재질과 메쉬별로 한 번만 제출하고 각 사본의 상태를 분리한다', () => {
  const model = sample(), hull = model.hull = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial());
  const levels = [hull.geometry, new T.BoxGeometry(), new T.BoxGeometry()];
  for (const geometry of levels) {
    geometry.clearGroups();
    geometry.addGroup(0, 0, 0);
    geometry.addGroup(0, 36, 1);
  }
  levelsOf.set(hull, levels);
  model.root.add(hull);
  const copies = [copyOf(model, () => {}), copyOf(model, () => {})];
  const submitted = new Set(), sources = new Set(), empty = new T.MeshStandardMaterial();
  const source = new T.MeshStandardMaterial({ map: new T.Texture(), emissiveMap: new T.Texture() });
  const armor = [empty, source];
  function scorch({ made }) {
    made.hull.material = armor;
    made.wheel.material = source;
    made.wheel.instanceColor = null;
  }
  const [first, next] = copies;
  scorch(first);
  const draws = [...first.wreckFades(submitted, sources)];
  assert.equal(draws.length, 4);
  assert.deepEqual(sources, new Set([source, armor]));
  assert.deepEqual(draws.map(({ object }) => object), [
    first.made.wheel, gunDetail(first.made.wheel).other, first.made.hull, gunDetail(first.made.hull).other,
  ]);
  for (const { object, material } of draws) {
    assert.ok(!object.instanceColor);
    assert.equal(material.map, source.map);
    assert.equal(material.emissiveMap, source.emissiveMap);
    assert.ok(material.customProgramCacheKey().endsWith('|lod-fade'));
    assert.equal(written(material).uniforms.unitSide.value, object.userData.lodOutgoing ? -1 : 1);
  }
  const again = new Set();
  scorch(next);
  assert.equal([...next.wreckFades(submitted, again)].length, 0);
  assert.deepEqual(again, sources);
  for (const copy of copies) {
    copy.prepareWreck(sources);
    copy.renew();
    assert.equal(copy.made.wheel.instanceColor.count, 1);
    assert.equal(gunDetail(copy.made.wheel).other.instanceColor, copy.made.wheel.instanceColor);
    assert.equal(copy.made.hull.material, hull.material);
    assert.equal(copy.made.wheel.material, model.wheel.material);
  }
  const paints = new Set();
  let closed = 0, sharedClosed = 0;
  source.addEventListener('dispose', () => sharedClosed++);
  source.map.addEventListener('dispose', () => sharedClosed++);
  for (const copy of copies) {
    for (let round = 0; round < 2; round++) {
      scorch(copy);
      copy.see(900, 0); copy.see(30, 1);
      const { wheel } = copy.made;
      const pair = [wheel.material, gunDetail(wheel).other.material];
      if (copy === first) assert.deepEqual(pair, draws.slice(0, 2).map(x => x.material));
      for (const material of pair) {
        if (round) assert.ok(paints.has(material));
        else {
          assert.ok(!paints.has(material));
          material.addEventListener('dispose', () => closed++);
          paints.add(material);
        }
      }
      copy.renew();
    }
    copy.dispose();
    copy.dispose();
  }
  assert.equal(closed, 4);
  assert.equal(sharedClosed, 0);
});

test('잔해·그림자·분리된 부품이 남은 사본은 마지막 소유자가 놓을 때까지 반납하지 않는다', () => {
  const { pool, enemies, owner, kinds, wrecks, debris, calls } = stock({ first: 1 });
  const made = pool.take({ id: 'first' }), { root, turretGrp, shadowMesh } = made;
  const group = new T.Group();
  group.add(root, shadowMesh);
  turretGrp.matrixWorldAutoUpdate = false;
  enemies.push({ root });
  wrecks.push({ root });
  debris.push({ mesh: turretGrp });
  for (const release of [() => root.removeFromParent(), () => shadowMesh.removeFromParent(),
    () => enemies.pop(), () => wrecks.pop(), () => { turretGrp.visible = false; }, () => debris.pop()]) {
    pool.collect();
    pool.prepareOne();
    assert.equal(kinds.get('first').free.length, 0);
    assert.equal(owner.size, 1);
    assert.equal(calls.length, 0);
    release();
  }
  pool.collect();
  pool.prepareOne();
  assert.equal(owner.size, 0);
  assert.equal(kinds.get('first').free.length, 1);
  assert.equal(calls[0], made);
  assert.equal(turretGrp.parent, root);
  assert.equal(turretGrp.matrixWorldAutoUpdate, true);
  assert.equal(turretGrp.visible, true);
});

test('전투 사본은 반납을 마친 뒤 같은 사본을 다시 꺼내야 재사용으로 센다', () => {
  const { pool, wrecks } = stock({ first: 2, second: 1 });
  const initial = { kinds: 2, free: 3, active: 0, resetting: 0, wrecks: 0, taken: 0, returned: 0, reused: 0, peak: 0 };
  assert.deepEqual(pool.inventory(), initial);
  const spec = { id: 'first' }, a = pool.take(spec), b = pool.take(spec);
  assert.equal(pool.take(spec), undefined);
  wrecks.push(a);
  pool.collect();
  const held = { ...initial, free: 2, active: 1, resetting: 1, wrecks: 1, taken: 2, returned: 1, peak: 2 };
  assert.deepEqual(pool.inventory(), held);
  assert.equal(pool.take(spec), b);
  assert.deepEqual(pool.inventory(), { ...held, free: 1, active: 2, resetting: 0, taken: 3, reused: 1 });
  wrecks.length = 0;
  pool.collect();
  pool.collect();
  assert.deepEqual(pool.inventory(), { ...initial, resetting: 2, taken: 3, returned: 3, reused: 1, peak: 2 });
});

test('첫 출격과 반납 순서를 보존하고 한 번에 한 사본만 준비한다. 즉시 재요청하면 그 자리에서 준비한다', () => {
  const { pool, owner, kinds, calls } = stock({ first: 7, second: 8 });
  const a = { id: 'first' }, b = { id: 'second' };
  const before = kinds.get(a.id).free.map(copy => copy.made);
  const first = pool.take(a), second = pool.take(a), third = pool.take(b);
  assert.equal(first, before.at(-1));
  assert.equal(second, before.at(-2));
  assert.equal(calls.length, 0);
  pool.collect();
  assert.equal(owner.size, 0);
  assert.equal(kinds.get(a.id).free.length, 7);
  assert.equal(kinds.get(b.id).free.length, 8);
  assert.equal(pool.take(a), second);
  assert.deepEqual(calls, [second]);
  pool.prepareOne();
  assert.equal(calls.length, 2);
  assert.equal(calls[1], first);
  assert.equal(pool.take(a), first);
  assert.equal(calls.length, 2);
  pool.prepareOne();
  assert.equal(calls[2], third);
  assert.equal(pool.take(b), third);
  pool.prepareOne();
  assert.equal(calls.length, 3);
  assert.equal(owner.size, 3);
  assert.equal(kinds.get(a.id).free.length, 5);
  assert.equal(kinds.get(b.id).free.length, 7);
});

test('초기화가 실패하면 사본을 잃거나 빌려주지 않고 같은 사본으로 다시 시도한다', () => {
  const { pool, owner, kinds } = stock({ first: 1 });
  const spec = { id: 'first' }, made = pool.take(spec);
  assert.equal(pool.take(spec), undefined);
  pool.collect();
  const free = kinds.get(spec.id).free, copy = free[0], renew = copy.renew;
  copy.renew = () => { throw new Error('초기화 실패'); };
  assert.throws(() => pool.prepareOne(), /초기화 실패/);
  assert.throws(() => pool.take(spec), /초기화 실패/);
  assert.equal(free.length, 1);
  assert.equal(owner.size, 0);
  copy.renew = renew;
  assert.equal(pool.take(spec), made);
  assert.equal(free.length, 0);
  assert.equal(owner.size, 1);
  pool.collect();
  pool.clear();
  copy.renew = () => assert.fail('종료 후 초기화');
  pool.prepareOne();
});

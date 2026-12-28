// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { lit, MeshStandardMaterial, reflectSky } from './battle/three.js';
import { fusedMaterial, rollingMaterial } from './battle/merge.js';
import { copyOf, levelsOf } from './battle/unit-copy.js';

function fixture(t) {
  const initial = lit.size;
  const sky = new T.Texture(), next = new T.Texture(), map = new T.Texture();
  reflectSky(sky, .25, .5);
  const { material, gear } = fusedMaterial('sample', { map, normalMap: map, roughnessMap: map, metalnessMap: map });
  const root = new T.Group(), geometry = new T.BoxGeometry();
  const body = new T.Mesh(geometry, material), fill = new T.Mesh(geometry, new T.MeshBasicMaterial());
  root.add(body, fill);
  levelsOf.set(body, [geometry, geometry, geometry]);
  const make = () => copyOf({ root, fill, fillMat: fill.material }, () => {});
  const pair = copy => ['in', 'out'].map(way => [...copy.meshes(1, true, way)][0].material);
  t.after(() => {
    material.dispose(); gear.dispose(); fill.material.dispose(); geometry.dispose();
    reflectSky(null, 0, 1);
    sky.dispose(); next.dispose(); map.dispose();
  });
  return { initial, sky, next, map, material, gear, make, pair };
}

test('거리 전환 사본을 열 번 만들고 폐기하면 조명 목록에 공용 재질 두 개만 남는다', t => {
  const { initial, sky, next, material, gear, make, pair } = fixture(t);
  const retired = [];
  for (let i = 0; i < 10; i++) {
    const copy = make();
    const paints = pair(copy);
    assert.notEqual(paints[0], paints[1]);
    assert.ok(paints.every(paint => lit.has(paint)));
    retired.push(...paints);
    copy.dispose();
  }
  const remaining = retired.filter(paint => lit.has(paint)).length;
  reflectSky(next, .75, .25);
  const updated = retired.filter(paint => paint.envMap === next).length;
  assert.deepEqual({ remaining, updated, registered: lit.size - initial }, { remaining: 0, updated: 0, registered: 2 });
  assert.ok(retired.every(paint => paint.envMap === sky));
  for (const paint of [material, gear]) {
    assert.ok(lit.has(paint));
    assert.equal(paint.envMap, next);
    assert.equal(paint.envMapRotation.y, .75);
    assert.equal(paint.envMapIntensity, .25);
  }
});

test('사본을 반납해 다시 써도 두 전환 재질을 유지하고 폐기한 사본만 조명 목록에서 뺀다', t => {
  const { initial, next, map, material, gear, make, pair } = fixture(t);
  const first = make(), second = make(), retired = pair(first), active = pair(second);
  let released = 0;
  map.addEventListener('dispose', () => released++);
  first.see(900, 0); first.see(30, 0);
  first.renew();
  const reused = pair(first);
  assert.ok(reused[0] === retired[0]);
  assert.ok(reused[1] === retired[1]);
  assert.equal(lit.size, initial + 6);
  first.dispose();
  first.dispose();
  reflectSky(next, .3, .6);
  assert.ok(retired.every(paint => !lit.has(paint)));
  for (const paint of [material, gear, ...active]) {
    assert.ok(lit.has(paint));
    assert.equal(paint.map, map);
    assert.equal(paint.envMap, next);
    assert.equal(paint.envMapIntensity, .6);
  }
  second.dispose();
  assert.equal(lit.size, initial + 2);
  assert.equal(released, 0);
});

test('지도와 Three에서 만든 바퀴 재질 모두 현재 하늘을 비추고 해제하면 한 번만 빠진다', t => {
  const initial = lit.size;
  const sky = new T.Texture(), next = new T.Texture();
  const sources = [new MeshStandardMaterial({ envMapIntensity: 1.5 }), new T.MeshStandardMaterial({ envMapIntensity: 1.5 })];
  reflectSky(sky, .25, .5);
  const wheels = sources.map(rollingMaterial);
  t.after(() => {
    for (const item of [...wheels, ...sources]) item.dispose();
    reflectSky(null, 0, 1);
    sky.dispose(); next.dispose();
  });
  const remove = t.mock.method(lit, 'delete');
  assert.equal(lit.size, initial + 3);
  for (const wheel of wheels) {
    assert.ok(lit.has(wheel));
    assert.equal(wheel.envMap, sky);
    assert.equal(wheel.envMapRotation.y, .25);
    assert.equal(wheel.envMapIntensity, .75);
    assert.equal(wheel.customProgramCacheKey(), 'battle-rolling');
    wheel.dispose();
    wheel.dispose();
    assert.ok(!lit.has(wheel));
  }
  assert.equal(remove.mock.callCount(), 2);
  reflectSky(next, .75, .25);
  assert.equal(lit.size, initial + 1);
  assert.equal(sources[0].envMap, next);
  assert.equal(sources[0].envMapIntensity, .375);
  assert.equal(sources[1].envMap, null);
});

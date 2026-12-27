// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { lit, MeshStandardMaterial, reflectSky } from './battle/three.js';
import { fuse, fusedMaterial } from './battle/merge.js';
import { copyOf, gunDetail, levelsOf, recycleCopies } from './battle/unit-copy.js';
import { modelDelivery } from './battle/loading.js';
import { returnSources } from './battle/unit-sources.js';
import { mapBuffers } from './mapped/buffer-pool.js';
import { sceneLifetime } from './webgl-resources.js';
import { preparedModels } from '../../game-mode/src/enemies/factory/prepared.js';

function images() {
  const picture = () => ({ calls: 0, close() { this.calls++; } });
  return { color: picture(), normal: picture(), surface: picture() };
}

function paintSkin(spec, art) {
  const surface = new T.Texture(art.surface);
  const paint = new MeshStandardMaterial({ map: new T.Texture(art.color), normalMap: new T.Texture(art.normal),
    roughnessMap: surface, metalnessMap: surface, envMapIntensity: .9 });
  return { art, paint };
}

function countDisposals() {
  const counts = new Map();
  function watch(...items) {
    for (const item of items) {
      if (counts.has(item)) continue;
      counts.set(item, 0);
      item.addEventListener('dispose', () => counts.set(item, counts.get(item) + 1));
    }
  }
  function check(count = 1) {
    for (const [item, total] of counts) assert.equal(total, count, item.type ?? item.constructor.name);
  }
  return { watch, check };
}

test('같은 원본을 나눠 쓰고, 준비가 겹칠 때는 각 전투가 받은 그림과 거리 단계만 읽는다', () => {
  const models = preparedModels(paintSkin), spec = { id: 'air' }, original = images(), variant = images();
  const before = lit.size, first = models.accept(spec, { art: original, tiers: [1] });
  const other = models.accept(spec, { art: original, tiers: [2] });
  const later = models.accept(spec, { art: variant, tiers: [3] });
  assert.equal(first.paint, other.paint);
  assert.notEqual(first.paint, later.paint);
  assert.equal(models.get({ ...spec }), undefined);
  assert.equal(models.get(spec).paint, later.paint);
  first.build(() => {
    assert.equal(models.get(spec).tiers[0], 1);
    other.build(() => assert.equal(models.get(spec).tiers[0], 2));
    assert.throws(() => later.build(() => { throw new Error('조립 실패'); }), /조립 실패/);
    assert.equal(models.get(spec).paint, first.paint);
  });
  const own = countDisposals();
  own.watch(first.paint, first.paint.map, first.paint.normalMap, first.paint.roughnessMap);
  first.dispose();
  first.dispose();
  assert.throws(() => first.build(() => {}), /반납/);
  own.check(0);
  later.dispose();
  for (const image of Object.values(variant)) assert.equal(image.calls, 1);
  for (const image of Object.values(original)) assert.equal(image.calls, 0);
  assert.equal(models.get(spec).paint, other.paint);
  other.dispose();
  own.check();
  for (const image of Object.values(original)) assert.equal(image.calls, 1);
  assert.equal(models.get(spec), undefined);
  assert.equal(lit.size, before);
});

test('다 조립한 기종은 작업자가 보낸 정점 배열을 놓고, 그림과 재질은 계속 내준다', () => {
  const models = preparedModels(paintSkin), spec = { id: 'heavy' }, tiers = [new Float32Array(9)], art = images();
  const model = models.accept(spec, { art, tiers }), other = models.accept(spec, { art, tiers: [2] });
  assert.equal(model.build(() => models.get(spec).tiers), tiers);
  model.settle();
  assert.equal(model.tiers, undefined);
  assert.throws(() => model.build(() => {}), /조립을 마친/);
  assert.equal(other.build(() => models.get(spec).tiers[0]), 2, '같은 원본을 받은 다른 전투의 배열은 그대로다');
  other.settle();
  assert.equal(models.get(spec).tiers, undefined);
  assert.equal(models.get(spec).paint, model.paint);
  model.dispose();
  other.dispose();
  for (const image of Object.values(art)) assert.equal(image.calls, 1);
});

test('합친 도형은 풀에서 빌린 버퍼에 써도 새 배열과 같고, 올린 뒤 풀로 돌아간다', () => {
  const armor = new MeshStandardMaterial(), track = new MeshStandardMaterial(), root = () => {
    const at = new T.Group();
    for (const [x, material] of [[0, armor], [3, track], [6, armor]]) {
      const shape = new T.TorusGeometry(1, .4, 24, 48);
      if (x === 3) shape.deleteAttribute('uv');
      const mesh = new T.Mesh(shape, material);
      mesh.position.set(x, 1, 0);
      mesh.castShadow = true;
      at.add(mesh);
    }
    return at;
  };
  const skin = () => paintSkin({}, images()).paint, stock = sceneLifetime();
  const plain = fuse(root(), { dark: material => material === track, fused: fusedMaterial('plain', skin()) });
  for (let i = 0; i < 12; i++) { const dirty = mapBuffers.array(Uint8Array, 40000 << i % 4); dirty.fill(255); mapBuffers.recycle(dirty); }
  const lent = mapBuffers.counts().reused;
  const own = fuse(root(), { dark: material => material === track, fused: fusedMaterial('own', skin(), undefined, stock) });
  assert.ok(mapBuffers.counts().reused > lent);
  assert.equal(own.length, plain.length);
  const all = geometry => [...Object.entries(geometry.attributes), ['index', geometry.index]];
  for (const [i, mesh] of own.entries()) for (const [name, attribute] of all(mesh.geometry)) {
    const before = name === 'index' ? plain[i].geometry.index : plain[i].geometry.attributes[name];
    if (name !== 'part') assert.deepEqual(attribute.array, before.array, name);
    else for (let v = 0; v < attribute.count; v++) assert.deepEqual([attribute.getY(v), attribute.getZ(v), attribute.getW(v)], [0, 0, 0]);
  }
  const returned = mapBuffers.counts().returned;
  for (const { geometry } of own) for (const [, attribute] of all(geometry)) { attribute.onUploadCallback(); assert.equal(attribute.array, null); }
  assert.ok(mapBuffers.counts().returned >= returned + 5);
  stock.close();
});

test('조립이 끝나면 작업자가 보낸 정점 버퍼를 바로 돌려주고, 합치지 않은 궤도판의 것은 남긴다', () => {
  const pack = count => ({ attributes: [['position', new Float32Array(count * 3), 3], ['normal', new Float32Array(count * 3), 3]], index: new Uint32Array(count) });
  const body = pack(4000), band = pack(3000), shoe = pack(2000), far = pack(20), root = new T.Group(), kept = new T.BufferGeometry();
  kept.setAttribute('position', new T.BufferAttribute(shoe.attributes[0][1], 3));
  root.add(new T.Mesh(kept));
  returnSources([{ meshes: [{ geometry: body }], shape: { bands: [band], track: { shoe } } }, { meshes: [{ geometry: far }], shape: {} }], root);
  for (const { attributes, index } of [body, band, far]) for (const array of [...attributes.map(([, each]) => each), index]) assert.equal(array.length, 0);
  assert.equal(shoe.attributes[0][1].length, 6000);
  assert.equal(shoe.attributes[1][1].length, 0);
});

test('인수 전 취소, 인수 실패, 인수 뒤 중단과 재시도에서 원본을 한 번씩만 닫는다', () => {
  const before = lit.size, spec = { id: 'light' };
  const models = preparedModels((spec, art) => {
    if (art.color.fail) throw new Error('인수 실패');
    return paintSkin(spec, art);
  });
  for (const state of ['cancel', 'throw', 'accepted', 'retry']) {
    const stop = new AbortController(), stock = sceneLifetime(), art = images();
    const take = modelDelivery({ art, tiers: [] }, stop.signal);
    const accept = data => models.accept(spec, data);
    if (state === 'cancel') {
      stop.abort();
      assert.throws(() => take(accept), { name: 'AbortError' });
    } else if (state === 'throw') {
      art.color.fail = true;
      assert.throws(() => take(accept), /인수 실패/);
    } else {
      const model = take(accept);
      stock.defer(model.dispose);
      stop.abort();
      assert.ok(Object.values(art).every(image => image.calls === 0));
      if (state === 'retry') assert.equal(model.build(() => models.get(spec).paint), model.paint);
    }
    stop.abort();
    stock.close();
    stock.close();
    for (const image of Object.values(art)) assert.equal(image.calls, 1);
    assert.equal(models.get(spec), undefined);
    assert.equal(lit.size, before);
  }
});

test('전투 소유 도형·인스턴스·그림과 반사 재질만 열두 번 정확히 반납한다', t => {
  const models = preparedModels(paintSkin), spec = { id: 'jet' };
  const sky = new T.Texture(), normal = new T.Texture(), shape = new T.BoxGeometry();
  const common = countDisposals(), shared = new MeshStandardMaterial(), fill = new T.Mesh(shape, new T.MeshBasicMaterial());
  const before = lit.size;
  common.watch(shape, normal, sky, shared, fill.material);
  t.after(() => {
    reflectSky(null, 0, 1);
    for (const item of [sky, normal, shape, shared, fill.material]) item.dispose();
  });
  for (let i = 0; i < 12; i++) {
    const stock = sceneLifetime(), own = countDisposals(), art = images();
    const model = models.accept(spec, { art, tiers: [] });
    stock.defer(model.dispose);
    const fused = fusedMaterial(spec.id, model.paint, normal, stock);
    const root = new T.Group(), source = new T.Mesh(shape, model.paint), outside = new T.Mesh(shape, shared);
    outside.userData.part = fused.material.uuid;
    source.castShadow = true;
    root.add(source, outside, fill);
    const [wheel] = fuse(root, { fused, wheels: new Map([[source, { y: 1, z: 2, k: 1 }]]), leave: new Set([outside, fill]) });
    levelsOf.set(wheel, [wheel.geometry, wheel.geometry, wheel.geometry]);
    const shade = root.children.find(item => item.userData.shadowOnly);
    own.watch(model.paint, model.paint.map, model.paint.normalMap, model.paint.roughnessMap,
      wheel.geometry, shade.geometry, fused.material, fused.gear);
    for (let j = 0; j < 2; j++) {
      const copy = copyOf({ root, wheel, fill, fillMat: fill.material, wheels: [wheel] }, () => {});
      stock.defer(copy.dispose);
      const { wheel: many, fillMat } = copy.made, { other } = gunDetail(many);
      copy.renew();
      copy.see(900, 0); copy.see(20, 1);
      own.watch(fillMat, many, many.instanceMatrix, many.instanceColor, other, other.instanceMatrix,
        many.material, other.material);
      if (j === 0) many.instanceColor = null;
      else copy.renew();
    }
    reflectSky(sky, i / 12, .6);
    for (const material of [fused.material, fused.gear, model.paint]) {
      assert.equal(material.envMap, sky);
      assert.equal(material.envMapRotation.y, i / 12);
    }
    own.check(0);
    stock.close();
    stock.close();
    own.check();
    common.check(0);
    assert.equal(lit.size, before);
    assert.equal(models.get(spec), undefined);
    for (const image of Object.values(art)) assert.equal(image.calls, 1);
  }
});

function paletteOf(material) {
  const { vertexShader, fragmentShader } = T.ShaderLib.standard;
  const shader = { vertexShader, fragmentShader, uniforms: {} };
  material.onBeforeCompile(shader);
  return shader.uniforms.parts.value;
}

test('서로 다른 부품을 합쳐도 삼각형의 세 정점이 같은 재질과 그림자 값을 갖는다', t => {
  const lifetime = sceneLifetime();
  const shape = new T.BoxGeometry(), a = new MeshStandardMaterial(), b = new MeshStandardMaterial({ color: 0x234567 });
  t.after(() => { lifetime.close(); shape.dispose(); a.dispose(); b.dispose(); });
  const root = new T.Group(), first = new T.Mesh(shape, a), second = new T.Mesh(shape, b);
  second.scale.x = -1;
  second.receiveShadow = true;
  root.add(first, second);
  const [unit] = fuse(root, { fused: fusedMaterial('parts', a, null, lifetime) });
  const { index, attributes: { part, receives } } = unit.geometry;
  const lines = new Set(), shadow = new Set();
  for (let i = 0; i < index.count; i += 3) {
    const corners = [i, i + 1, i + 2].map(n => index.getX(n));
    for (const attribute of [part, receives]) {
      const values = corners.map(n => attribute.getX(n));
      assert.equal(new Set(values).size, 1);
      (attribute === part ? lines : shadow).add(values[0]);
    }
  }
  assert.equal(lines.size, 2);
  assert.deepEqual(shadow, new Set([0, 1]));
});

function lineOf(fused, paint, geometry) {
  const shell = new T.Group();
  shell.add(new T.Mesh(geometry, paint));
  const [mesh] = fuse(shell, { fused });
  const line = mesh.geometry.attributes.part.getX(0);
  mesh.geometry.dispose();
  return line;
}

test('32종을 18번 조립해도 같은 값은 같은 행을 읽고 색과 법선이 다른 행을 덮지 않는다', t => {
  const initial = lit.size, sky = new T.Texture(), map = new T.Texture(), normal = new T.Texture();
  const other = new T.Texture(), geometry = new T.BoxGeometry();
  const first = [], last = [], changed = [];
  t.after(() => {
    reflectSky(null, 0, 1);
    for (const item of [sky, map, normal, other, geometry]) item.dispose();
  });
  for (let cycle = 0; cycle < 18; cycle++) {
    reflectSky(sky, cycle / 32, .5);
    for (let i = 0; i < 32; i++) {
      const paint = new MeshStandardMaterial({ map, normalMap: normal, roughnessMap: map, metalnessMap: map,
        roughness: i / 32, metalness: .25, envMapIntensity: .75 });
      const fused = fusedMaterial(String(i), paint, other);
      const row = lineOf(fused, paint, geometry);
      if (cycle === 0) first.push(row);
      if (cycle === 17) {
        last.push(row);
        const palette = paletteOf(fused.material);
        assert.equal(palette.image.height, 512);
        assert.deepEqual([...palette.image.data.slice(row * 16 + 8, row * 16 + 16)], [i / 32, .25, .75, 1, 1, 1, 1, 0]);
        const variant = paint.clone();
        variant.normalMap = other;
        const second = lineOf(fused, variant, geometry);
        changed.push(second);
        assert.equal(palette.image.data[second * 16 + 12], 2);
        assert.equal(palette.image.data[row * 16 + 12], 1);
        variant.dispose();
      }
      for (const material of [paint, fused.material, fused.gear]) {
        assert.equal(material.envMap, sky);
        assert.equal(material.envMapRotation.y, cycle / 32);
        material.dispose();
      }
    }
    assert.equal(lit.size, initial);
  }
  assert.deepEqual(first, last);
  assert.equal(new Set([...first, ...changed]).size, 64);
});

test('임시 복귀 중에는 소유자를 지키고 전투 파기 때는 이 전투의 사본과 떨어진 부품만 치운다', () => {
  const scene = new T.Group(), owner = new Map();
  function flight() {
    const root = new T.Group(), turretGrp = new T.Group(), shadowMesh = new T.Mesh();
    scene.add(root, turretGrp, shadowMesh);
    return { root, turretGrp, shadowMesh };
  }
  const ours = flight(), theirs = flight();
  const enemies = [theirs, ours], wrecks = [ours, theirs], debris = [{ mesh: ours.turretGrp }, { mesh: theirs.turretGrp }];
  owner.set(ours.root, { made: ours });
  const pool = recycleCopies(new Map(), owner, enemies, wrecks, debris);
  for (let i = 0; i < 7; i++) {
    pool.collect();
    assert.equal(owner.size, 1);
    assert.deepEqual(enemies, [theirs, ours]);
    assert.equal(scene.children.length, 6);
  }
  pool.clear();
  pool.clear();
  assert.equal(owner.size, 0);
  assert.deepEqual(enemies, [theirs]);
  assert.deepEqual(wrecks, [theirs]);
  assert.deepEqual(debris.map(d => d.mesh), [theirs.turretGrp]);
  assert.deepEqual(scene.children, Object.values(theirs));
});

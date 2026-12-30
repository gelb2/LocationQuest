// AS-03 모형: 원본의 치수와 표식, 적 전투기와 같은 축, 단계마다의 삼각형과 메모리, 드로우콜, 함께 쓰는 자원의 해제를 본다.
// 원본과 정점마다 견주는 것은 tools/as03-compare.mjs 다.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { fleet, mode } from './battle-unit-stock.fixture.mjs';

const { flyingSize } = await mode('enemies/units/index.js'), { pbr } = await mode('tank/materials.js'), { shtoraHalo, shtoraLensMat } = await mode('tank/hull.js');
const { lit } = await import('./battle/three.js'), { as03Long, as03Scale, makeAS03, packed } = await import('./battle/as03-model.js');
const { as03Marks, as03Parts } = await import('./battle/as03-geometry.js'), { as03Paints } = await import('./battle/as03-appearance.js'), { lettered, striped } = await import('./battle/as03-geometry-marks.js');

const trianglesOf = ({ index, attributes: { position } }) => (index ?? position).count / 3;
const bytesOf = ({ index, attributes }) => [index, ...Object.values(attributes)].reduce((sum, { array }) => sum + array.byteLength, 0);
function areaOf(geometry) {
  const { index, attributes: { position } } = geometry, face = new T.Triangle();
  let sum = 0;
  for (let i = 0; i < (index ?? position).count; i += 3) { const [a, b, c] = [0, 1, 2].map(k => index ? index.getX(i + k) : i + k); sum += face.setFromAttributeAndIndices(position, a, b, c).getArea(); }
  return sum;
}
const near = (got, want, slack, note) => assert.ok(Math.abs(got - want) <= slack, `${note}: ${got}, 원본 ${want}`);
const shown = root => { const list = []; root.traverseVisible(object => { if (object.isMesh || object.isSprite) list.push(object); }); return list; };
// 단언이 도중에 실패해도 놓아서 다음 시험에 기체와 재질이 남지 않게 한다.
const craft = t => { const root = makeAS03(); t.after(() => root.userData.as03.dispose()); return root; };
const palette = t => { const { paints, dispose } = as03Paints(); t.after(() => dispose()); return paints; };

test('원본의 부품과 치수를 그대로 옮긴다', t => {
  const paints = palette(t), root = as03Parts(paints), used = new Set();
  let triangles = 0;
  root.traverse(object => { if (object.isMesh) { triangles += trianglesOf(object.geometry); used.add(object.material); } });
  root.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(root, true);
  near(box.min.z, -7.95, .001, '앞 끝'); near(box.max.z, 4.66, .001, '꼬리날개 끝'); near(box.max.x, 5.89, .001, '오른쪽 날개등'); near(box.min.x, -5.89, .001, '왼쪽 날개등');
  assert.ok(triangles > 12_900 && triangles < 14_000, String(triangles));
  for (const name of ['armor', 'applique', 'dark', 'truss', 'hydraulic', 'gun', 'rocket', 'teal', 'caution', 'red', 'amber', 'black', 'lens']) assert.ok(used.has(paints[name]), name);
});
test('줄무늬는 넓이를 지키며 두 색으로 갈리고, 이름은 AS-03 으로만 보인다', t => {
  const box = new T.BoxGeometry(.04, .11, 1.05), [bright, dark] = striped(box);
  near(areaOf(bright) + areaOf(dark), areaOf(box), 1e-4, '줄무늬의 넓이');
  assert.ok(areaOf(dark) / areaOf(box) > .4 && areaOf(dark) / areaOf(box) < .6);

  const sheet = new T.PlaneGeometry(1, 1), { clean, letters } = lettered(sheet), { uv } = clean.attributes;
  near(areaOf(clean), 1, 1e-5, '글자를 지운 판의 넓이');
  for (let i = 0; i < uv.count; i += 3) {
    const [u, v] = ['getX', 'getY'].map(get => (uv[get](i) + uv[get](i + 1) + uv[get](i + 2)) / 3 * 512);
    assert.ok(!(u > 28.1 && u < 113.9 && v > 284.1 && v < 311.9), '전차의 글자를 읽는 면이 남았습니다');
  }
  letters.computeBoundingBox();
  assert.ok(letters.boundingBox.min.z > 0 && letters.boundingBox.max.x - letters.boundingBox.min.x < 86 / 512);

  const paints = palette(t), names = as03Marks(as03Parts(paints), paints), sides = names.children.map(({ geometry }) => { geometry.computeBoundingBox(); return Math.sign(geometry.boundingBox.min.x + geometry.boundingBox.max.x); });
  assert.ok(sides.includes(1) && sides.includes(-1), '두 날개에 이름이 있다');
});
test('앞은 +z 이고 가장 큰 적 전투기보다 조금 크다', t => {
  const root = craft(t), { long, tiers: [{ boundingBox: box }], mounts } = root.userData.as03, largest = Math.max(...fleet.jet.map(({ size }) => size.length)) * flyingSize.jet;
  near(box.max.z, 7.95 * as03Scale, .01, '앞'); near(box.min.z, -4.66 * as03Scale, .01, '뒤'); near(box.max.z - box.min.z, long, .02, '길이');
  assert.equal(long, as03Long); assert.ok(long > largest && long < largest * 1.2, `${long}m, 가장 큰 전투기 ${largest}m`);
  assert.ok(mounts.gun.z > 0 && mounts.leftPod.x > 0 && mounts.rightPod.x < 0);
});
test('단계마다 삼각형이 줄고 경계와 법선이 온전하며 버퍼가 2MiB 안이다', t => {
  const root = craft(t), { tiers } = root.userData.as03, counts = tiers.map(trianglesOf), bytes = tiers.reduce((sum, each) => sum + bytesOf(each), 0);
  t.diagnostic(`삼각형 ${counts.join(' → ')}, 버퍼 ${bytes}B`);
  assert.ok(counts[0] < 17_000 && counts[1] < counts[0] * .7 && counts[2] < counts[1] * .75, counts.join(' → '));
  assert.ok(bytes < 2 * 1024 ** 2, String(bytes));
  for (const { attributes: { position, normal, uv, part }, index, boundingSphere } of tiers) {
    assert.ok(boundingSphere.radius > 9 && boundingSphere.radius < 16);
    assert.ok(index.array.every(at => at < position.count) && position.array.every(Number.isFinite) && normal.array.every(Number.isFinite));
    assert.equal(part.itemSize, 4);
    assert.ok(position.array instanceof Float32Array);
    assert.ok(normal.array instanceof Int8Array && normal.normalized && normal.itemSize === 4);
    assert.ok(uv.array instanceof Uint16Array && uv.isFloat16BufferAttribute);
    // 정규화하지 않은 16비트 정수는 셰이더에 같은 값의 실수로 들어간다.
    assert.ok(part.array instanceof Uint16Array && part.normalized === false && part.gpuType === T.FloatType && part.count === position.count);
    assert.ok(part.array.every((value, at) => at % 4 ? value === 0 : value < 512));
  }
});
test('재질 표의 줄은 값이 그대로일 때만 16비트로 옮긴다', () => {
  const made = values => new T.BufferGeometry().setAttribute('part', new T.BufferAttribute(new Float32Array(values), 4));
  assert.deepEqual([...packed(made([0, 0, 0, 0, 511, 0, 0, 0])).attributes.part.array], [0, 0, 0, 0, 511, 0, 0, 0]);
  for (const values of [[.5, 0, 0, 0], [-1, 0, 0, 0], [512, 0, 0, 0], [NaN, 0, 0, 0], [Infinity, 0, 0, 0], [1, .5, 0, 0], [1, 0, 2, 0], [1, 0, 0, -1], [1, 0, 0, NaN]]) {
    const geometry = made(values), { part } = geometry.attributes;
    assert.throws(() => packed(geometry), /정수로 옮길 수 없습니다/, values.join());
    assert.equal(geometry.attributes.part, part);
  }
});
test('한 기체는 네 번에 그리고 빛과 그림자를 더하지 않으며 화면 밖 컬링이 켜져 있다', t => {
  const root = craft(t), { show, materials } = root.userData.as03, names = () => shown(root).map(({ name }) => name).sort();
  assert.deepEqual(names(), ['AS-03 body', 'AS-03 eye', 'AS-03 flame', 'AS-03 halo']);
  root.traverse(object => { assert.equal(object.frustumCulled, true); assert.equal(object.castShadow, false); assert.ok(!object.isLight); });
  show({ level: 1, prior: 0, blend: .5 });
  assert.deepEqual(names(), ['AS-03 body', 'AS-03 body fade', 'AS-03 eye', 'AS-03 flame', 'AS-03 halo']);
  show({ level: 2, prior: 1, blend: -1 });
  assert.equal(shown(root).find(({ name }) => name === 'AS-03 body').geometry, root.userData.as03.tiers[2]);
  show({ level: 3, prior: 2, blend: .5 });
  assert.deepEqual(names(), ['AS-03 body fade', 'AS-03 eye', 'AS-03 flame', 'AS-03 halo'], '전환 중에는 3D 불꽃과 그림판 불꽃이 동시에 켜지지 않는다');
  show({ level: 2, prior: 3, blend: .5 });
  assert.deepEqual(names(), ['AS-03 body', 'AS-03 eye', 'AS-03 flame', 'AS-03 halo'], '모형 복귀 전환 중에도 중복 발광하지 않는다');
  show({ level: 3, prior: 2, blend: -1 });
  assert.deepEqual(names(), ['AS-03 halo', 'Impostor as03 flame']);
  show({ level: 4, prior: 3, blend: .5 });
  assert.deepEqual(names(), ['AS-03 halo', 'Impostor as03 flame']);
  show({ level: 4, prior: 3, blend: -1 });
  assert.deepEqual(names(), []);
  const flame = root.getObjectByName('AS-03 flame'), card = root.getObjectByName('Impostor as03 flame');
  assert.equal(card.material, flame.material, '불꽃 그림판은 기존 glows.flame 재질을 공유한다');
  assert.equal(materials.length, 6, '추가 재질을 만들지 않는다');
  const pictures = new Set([...Object.values(pbr), shtoraLensMat.map, shtoraHalo.material.map]);
  for (const material of materials) for (const value of Object.values(material)) if (value?.isTexture && value !== material.envMap) assert.ok(pictures.has(value), '전차가 올리지 않은 그림을 씁니다');
});
test('눈과 불꽃은 원본의 식으로 움직이고 전차의 눈은 건드리지 않는다', t => {
  const root = craft(t), { animate, frame } = root.userData.as03, own = shtoraLensMat.emissiveIntensity, [eye, halo, flame] = ['eye', 'halo', 'flame'].map(name => root.getObjectByName('AS-03 ' + name));
  for (const [time, strike] of [[0, false], [1.7, false], [1.7, true]]) {
    animate(time, strike);
    const pulse = 1.42 + Math.sin(time * 3.8) * .24 + (strike ? .65 : 0);
    near(eye.material.emissiveIntensity, pulse, 1e-9, '눈'); near(halo.material.opacity, strike ? .88 : .48 + (pulse - 1.2) * .35, 1e-9, '빛무리');
    near(flame.scale.z, (strike ? 1.55 : .95) * (.92 + Math.sin(time * 38) * .08), 1e-9, '불꽃'); near(frame.position.y, Math.sin(time * 1.5) * .12 * as03Scale, 1e-9, '흔들림');
  }
  assert.equal(shtoraLensMat.emissiveIntensity, own);
});
test('도형은 함께 쓰고 마지막 기체를 놓을 때 한 번만 해제하며 전차의 그림은 남긴다', t => {
  const before = lit.size, first = craft(t), second = craft(t), parent = new T.Group(), { tiers, materials } = first.userData.as03, freed = new Map(), count = object => object.addEventListener('dispose', () => freed.set(object, (freed.get(object) ?? 0) + 1));
  assert.equal(second.userData.as03.tiers, tiers);
  const firstCard = first.getObjectByName('Impostor as03 flame').geometry, secondCard = second.getObjectByName('Impostor as03 flame').geometry;
  assert.notEqual(firstCard, secondCard, '기체마다 동적 불꽃 그림판 도형을 따로 갖는다');
  const shapes = new Set(); first.traverse(object => { if (object.isMesh && object.geometry !== firstCard) shapes.add(object.geometry); }); for (const tier of tiers) shapes.add(tier);
  const textures = [pbr.map, pbr.normalMap, shtoraLensMat.map, shtoraHalo.material.map];
  for (const each of [...shapes, firstCard, secondCard, ...materials, ...textures]) count(each);
  parent.add(first);
  first.userData.as03.dispose(); first.userData.as03.dispose();
  assert.equal(first.parent, null);
  assert.equal(freed.get(firstCard), 1, '해제한 기체의 불꽃 그림판 도형은 한 번 해제한다');
  assert.ok(!freed.has(secondCard), '둘째 기체의 불꽃 그림판 도형은 남는다');
  assert.ok([...shapes].every(shape => !freed.has(shape)) && !freed.has(materials[0]), '둘째 기체가 아직 씁니다');
  second.userData.as03.dispose();
  for (const each of [...shapes, firstCard, secondCard, ...materials]) assert.equal(freed.get(each), 1);
  for (const texture of textures) assert.ok(!freed.has(texture));
  assert.equal(lit.size, before);
  const again = craft(t); assert.notEqual(again.userData.as03.tiers, tiers); again.userData.as03.dispose();
  assert.equal(lit.size, before);
});
test('함께 쓰는 도형을 만들다 실패하면 만든 것을 모두 놓고 다음에 새로 만든다', t => {
  craft(t).userData.as03.dispose();
  const before = lit.size, { computeBoundingSphere, dispose } = T.BufferGeometry.prototype, freed = new Set();
  let calls = 0, stop = 0, failed = false;
  t.mock.method(T.BufferGeometry.prototype, 'computeBoundingSphere', function () {
    if (++calls === stop) { failed = true; throw new Error('시험용 실패'); }
    return computeBoundingSphere.call(this);
  });
  t.mock.method(T.BufferGeometry.prototype, 'dispose', function () { if (failed) freed.add(this); return dispose.call(this); });
  craft(t).userData.as03.dispose();
  const total = calls;
  for (const at of [1, Math.ceil(total / 2), total]) {
    calls = 0; stop = at; failed = false; freed.clear();
    assert.throws(() => makeAS03(), /시험용 실패/);
    assert.equal(lit.size, before, `${total}번 가운데 ${at}번째에서 실패`);
  }
  assert.equal(freed.size, 5, '마지막 도형에서 실패하면 세 단계와 눈, 불꽃을 놓는다');
  stop = 0; failed = false;
  craft(t).userData.as03.dispose();
  assert.equal(lit.size, before);
});
test('기체 하나를 조립하다 실패해도 다른 기체가 쓰는 도형은 남고 마지막에 놓인다', t => {
  const before = lit.size, first = craft(t), { tiers } = first.userData.as03, alone = lit.size;
  let freed = 0;
  tiers[0].addEventListener('dispose', () => freed++);
  const broken = t.mock.method(T.Object3D.prototype, 'add', () => { throw new Error('시험용 실패'); });
  assert.throws(() => makeAS03(), /시험용 실패/);
  broken.mock.restore();
  assert.equal(lit.size, alone); assert.equal(freed, 0);
  const second = craft(t);
  assert.equal(second.userData.as03.tiers, tiers);
  first.userData.as03.dispose(); assert.equal(freed, 0);
  second.userData.as03.dispose(); assert.equal(freed, 1);
  assert.equal(lit.size, before);
});

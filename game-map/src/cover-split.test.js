import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, Color, Matrix4, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, ShaderLib, Vector3 } from 'three';
import { cameraOcclusion } from './world-real/occlusion.js';
import { coverRegion, solidOf } from './world-real/cover-split.js';
import { patchMaterial } from './world-real/lod.js';
import { chooseSpans } from './world-real/part-spans.js';

const count = text => (text.match(/discard;/g) ?? []).length;
const compiled = material => {
  const shader = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader };
  material.onBeforeCompile(shader);
  return shader;
};
const yard = () => {
  const cover = cameraOcclusion(new MeshStandardMaterial()), scene = new Scene(), camera = new PerspectiveCamera();
  camera.position.set(0, 3, 0);
  camera.lookAt(10, 0, 0);
  camera.updateMatrixWorld(true);
  const stand = (x, tile, id, material = new MeshStandardMaterial()) => {
    const mesh = new Mesh(new BoxGeometry(2, 6, 2), material);
    mesh.position.x = x;
    mesh.updateMatrixWorld();
    mesh.geometry.computeBoundingSphere();
    scene.add(mesh);
    cover.add(mesh, true, tile, id);
    return mesh;
  };
  return { cover, scene, camera, stand, tank: new Vector3(10, 0, 0) };
};

test('쌍둥이 재질은 버리는 명령만 빠지고 뒤에 붙은 처리와 원본의 값은 그대로다', () => {
  const { stand } = yard(), material = new MeshStandardMaterial(), mesh = stand(5, {}, 'a', material);
  patchMaterial(material, 'later', shader => { shader.fragmentShader += '\n// later'; });
  const solid = solidOf(mesh.material), cut = compiled(material).fragmentShader, plain = compiled(solid).fragmentShader;
  assert.equal(count(cut) - count(plain), 2);
  assert.equal(count(plain), count(ShaderLib.standard.fragmentShader));
  assert.ok(plain.endsWith('// later'));
  assert.ok(!solid.customProgramCacheKey().includes('battle-cover') && solid.customProgramCacheKey().includes('|later'));
  assert.notEqual(solid.id, material.id);
  assert.notEqual(solid.uuid, material.uuid);
  material.color = new Color(0x123456);
  material.emissiveIntensity = .3;
  const { version } = solid;
  material.needsUpdate = true;
  // 원본의 값은 다음에 그리기 직전에 읽는다.
  assert.equal(solidOf(material), solid);
  assert.equal(solid.color.getHex(), 0x123456);
  assert.equal(solid.emissiveIntensity, .3);
  assert.equal(solid.version, version + 1);
  assert.equal(count(compiled(material).fragmentShader), count(cut), '쌍둥이를 엮은 뒤에도 원본의 처리는 남는다');
});

test('원본을 치우면 쌍둥이도 치운다', () => {
  const { stand } = yard(), material = new MeshStandardMaterial(), solid = solidOf(stand(5, {}, 'a', material).material);
  let gone = 0;
  solid.addEventListener('dispose', () => gone++);
  material.dispose();
  assert.equal(gone, 1);
});

test('오려 내는 재질과 비치는 재질에는 쌍둥이를 두지 않는다', () => {
  const { stand } = yard();
  for (const options of [{ alphaTest: .4 }, { transparent: true }]) assert.equal(solidOf(stand(5, {}, 'a', new MeshStandardMaterial(options)).material), undefined);
});

test('그리는 동안만 떨어진 건물이 쌍둥이 재질을 들고, 옅어지는 건물은 원래 재질로 그린다', () => {
  const { cover, scene, camera, stand, tank } = yard(), tile = {}, far = {};
  const near = stand(5, tile, 'near'), away = stand(300, far, 'far'), own = [near.material, away.material];
  const split = cover.split(scene);
  cover.add(near, true, tile, 'near');
  const again = [...scene.children];
  for (const mesh of [near, away]) split.add(mesh, mesh === near ? tile : far);
  const house = { id: 'near', tile, state: 'intact', x: 5, z: 0, w: 2, d: 2, baseY: 0, h: 6, holes: [], ring: [[4, -1], [6, -1], [6, 1], [4, 1], [4, -1]] };
  cover.frame(camera, tank, 1, tank, () => [house]);
  own[1].emissiveIntensity = .7;
  scene.onBeforeRender(null, scene, camera);
  assert.ok(near.material === own[0]);
  assert.equal(away.material.emissiveIntensity, .7, '그리기 직전에 원본의 값을 읽는다');
  assert.ok(away.material === solidOf(own[1]));
  scene.onAfterRender(null, scene, camera);
  assert.ok(near.material === own[0] && away.material === own[1]);
  // 조준 화면처럼 자리가 다른 카메라의 그림에서는 아무것도 옅어지지 않는다.
  const other = new PerspectiveCamera();
  other.position.set(0, 90, 0);
  other.updateMatrixWorld(true);
  scene.onBeforeRender(null, scene, other);
  assert.ok(near.material === solidOf(own[0]));
  scene.onAfterRender(null, scene, other);
  // 그리다 멈춘 그림이 있어도 다음 장에서 되돌린다.
  scene.onBeforeRender(null, scene, camera);
  cover.frame(camera, tank, 2, tank, () => []);
  assert.ok(away.material === own[1]);
  cover.release(far);
  scene.onBeforeRender(null, scene, camera);
  assert.ok(away.material === own[1], '닫은 조각은 더 바꾸지 않는다');
  scene.onAfterRender(null, scene, camera);
  assert.equal(scene.children.length, again.length);
});

test('묶음 메시는 걸친 구간만 여벌 메시로 보내고, 그린 뒤 여벌에 건물 재질을 남기지 않는다', () => {
  const { cover, scene, camera, tank } = yard(), tile = {}, material = new MeshStandardMaterial(), geometry = new BoxGeometry(2, 6, 2), hung = [];
  geometry.userData.spans = { count: 2, boxes: new Float64Array([4, -3, -1, 6, 3, 1, 400, 0, 0, 410, 5, 5]) };
  const mesh = new Mesh(geometry, material), split = cover.split(scene, { hang: piece => hung.push(piece) });
  scene.add(mesh);
  cover.add(mesh, true, tile, 'pack');
  cover.frame(camera, tank, 1, tank, () => []);
  scene.onBeforeRender(null, scene, camera);
  assert.equal(split.counts().pieces, 1);
  assert.ok(mesh.material === solidOf(material) && mesh.userData.coverSide === 1);
  assert.ok(hung[0].visible && hung[0].material === material && hung[0].geometry === geometry && hung[0].userData.coverSide === 2);
  scene.onAfterRender(null, scene, camera);
  assert.ok(mesh.material === material && mesh.userData.coverSide === 0);
  // 장면 전체를 엮을 때 three.js 는 숨긴 메시의 재질도 엮는다.
  assert.ok(hung.every(piece => !piece.visible && piece.material !== material));
});

test('건물 번호를 받지 않은 조각도 떠나면 목록에서 빠지고, 장면에서 뗀 메시는 여벌로 그리지 않는다', () => {
  const { cover, scene, camera, tank } = yard(), slope = {}, field = {}, split = cover.split(scene, { hang() {} });
  const wide = (tile, material = new MeshStandardMaterial()) => {
    const mesh = new Mesh(new BoxGeometry(2, 6, 2), material);
    mesh.position.x = 5;
    mesh.updateMatrixWorld();
    mesh.geometry.userData.spans = { count: 1, boxes: new Float32Array([-1, -3, -1, 1, 3, 1]) };
    scene.add(mesh);
    cover.add(mesh, true, tile);
    return mesh;
  };
  const left = wide(slope), stays = wide(field);
  assert.equal(slope.coverOwners, undefined, '건물이 없는 조각이다');
  const drawn = () => { let count = 0; scene.onBeforeRender(null, scene, camera); count = split.counts().pieces; scene.onAfterRender(null, scene, camera); return count; };
  cover.frame(camera, tank, 1);
  assert.equal(drawn(), 2);
  left.removeFromParent();
  assert.equal(drawn(), 1, '장면에서 떼어 버린 도형을 다시 올리지 않는다');
  cover.release(slope);
  assert.equal(split.counts().entries, 1, '떠난 조각의 메시를 붙들지 않는다');
  stays.removeFromParent();
  assert.equal(drawn(), 0);
  cover.dispose();
});

test('시선 상자는 셰이더가 옅게 하는 5.48m 안의 점을 모두 덮는다', () => {
  const region = coverRegion(), eye = new Vector3(-20, 30, 12), aim = new Vector3(14, 1, -9), arm = aim.clone().sub(eye), p = new Vector3(), off = new Vector3();
  region.sight(eye, aim);
  let inside = 0;
  for (let i = 0; i < 20000; i++) {
    const roll = k => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
    p.set(roll(1) * 60 - 35, roll(2) * 50 - 10, roll(3) * 50 - 25);
    off.copy(p).sub(eye);
    const at = off.dot(arm) / arm.lengthSq();
    if (at <= -.15 || at >= 1.05) continue;
    off.addScaledVector(arm, -Math.min(1, Math.max(0, at)));
    if (off.lengthSq() >= 30) continue;
    inside++;
    assert.ok(region.touches(p.x, p.y, p.z, p.x, p.y, p.z));
  }
  assert.ok(inside > 200);
  assert.ok(!region.touches(200, 0, 200, 210, 10, 210));
});

test('두 벌로 나눈 구간을 합치면 나누지 않은 구간과 같다', () => {
  const region = coverRegion(), n = 9, boxes = new Float64Array(n * 6), sizes = new Uint32Array(n * 16).fill(30), start = Uint32Array.from({ length: n }, (_, i) => i * 90);
  for (let i = 0; i < n; i++) boxes.set([i * 20, 0, -30, i * 20 + 10, 10, -20], i * 6);
  region.house({ x: 65, z: -25, w: 6, d: 6, h: 10, baseY: 0 });
  const spans = { boxes, sizes, start, count: n, whole: true }, camera = new PerspectiveCamera(170, 2, .1, 4000), pick = side => {
    const starts = new Int32Array(n), counts = new Int32Array(n), drawn = chooseSpans(spans, new Matrix4(), camera, 600, starts, counts, undefined, side, region);
    return [...starts.subarray(0, drawn)];
  };
  camera.position.set(80, 5, 60);
  camera.updateMatrixWorld(true);
  const all = pick(0), out = pick(1), within = pick(2);
  assert.ok(within.length && out.length);
  assert.deepEqual([...out, ...within].sort((a, b) => a - b), all);
});

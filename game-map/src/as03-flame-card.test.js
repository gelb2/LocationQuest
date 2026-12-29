// 정본: [정밀공습](../../design/BATTLE-CANON.md#정밀공습) · [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// AS-03 배기 불꽃 2D 그림판: 정점 평면성, 카메라 정렬, 정면·후면 비소멸, 두 갈래·폭·발색·길이 맥동, 재질 공유, 해제.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import './battle-unit-stock.fixture.mjs';

const { as03Glows } = await import('./battle/as03-appearance.js');
const { flameBranches, flameLayers, flameOffsetY } = await import('./battle/as03-geometry.js');
const { as03Scale } = await import('./battle/as03-model.js');
const { makeAS03FlameCard } = await import('./battle/as03-flame-card.js');

const near = (got, want, slack, note) => assert.ok(Math.abs(got - want) <= slack, `${note}: ${got}, 기대 ${want}`);

function setup(t) {
  const glows = as03Glows();
  const card = makeAS03FlameCard(glows.flame, as03Scale);
  t.after(() => { card.dispose(); for (const each of Object.values(glows)) each.dispose(); });
  return { glows, card };
}

function verticesOf(geometry) {
  const { position } = geometry.attributes, list = [];
  for (let i = 0; i < position.count; i++) list.push(new T.Vector3(position.getX(i), position.getY(i), position.getZ(i)));
  return list;
}

function totalArea(geometry) {
  const { index, attributes: { position } } = geometry, face = new T.Triangle();
  let sum = 0;
  for (let i = 0; i < index.count; i += 3) sum += face.setFromAttributeAndIndices(position, index.getX(i), index.getX(i + 1), index.getX(i + 2)).getArea();
  return sum;
}

test('모든 시야 각도에서 정점이 카메라를 마주 보는 한 평면에 놓이고 정면·후면에서도 사라지지 않는다', t => {
  const { card } = setup(t), { mesh, geometry } = card;
  mesh.position.set(12, 48, -30);
  mesh.rotation.set(.35, -1.1, .25);
  mesh.updateMatrixWorld(true);

  const origin = new T.Vector3(0, flameOffsetY * as03Scale, 0);
  const camera = new T.PerspectiveCamera(44, 16 / 9, 1, 1000);
  const inv = new T.Matrix4();
  const directions = [
    [0, 150, 0], [0, 150, 150], [150, 40, -80], [-140, -30, 90],
    [0, 0, 150], [0, 0, -150], [150, 0, 0],
  ];

  for (const [dx, dy, dz] of directions) {
    // 기체 로컬 기준으로 각 방향에 카메라를 둔다.
    camera.position.set(dx, dy, dz).applyMatrix4(mesh.matrixWorld);
    camera.lookAt(mesh.position);
    camera.updateMatrixWorld(true);
    card.update(camera, 1.2);

    inv.copy(mesh.matrixWorld).invert();
    const view = camera.position.clone().applyMatrix4(inv).sub(origin).normalize();
    const verts = verticesOf(geometry);
    for (const v of verts) {
      assert.ok(Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z));
      near(v.clone().sub(origin).dot(view), 0, 1e-4, `평면성 (${dx},${dy},${dz})`);
    }
    const { index } = geometry;
    let checked = 0;
    const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), n = new T.Vector3();
    for (let i = 0; i < index.count; i += 3) {
      a.copy(verts[index.getX(i)]); b.copy(verts[index.getX(i + 1)]); c.copy(verts[index.getX(i + 2)]);
      n.subVectors(b, a).cross(c.sub(a));
      if (n.length() > 1e-5) { near(Math.abs(n.normalize().dot(view)), 1, 1e-4, `카메라 정렬 (${dx},${dy},${dz})`); checked++; }
    }
    assert.ok(checked >= 4, `유효 삼각형 부족 (${dx},${dy},${dz})`);
    assert.ok(totalArea(geometry) > .5, `축 정면·후면에서도 면적이 남는다 (${dx},${dy},${dz})`);
    assert.ok(geometry.boundingSphere.radius > .5 && geometry.boundingSphere.radius < 20);
  }
});

test('두 갈래 폭·꼬리 연결·겉/속 발색·길이 맥동을 유지한다', t => {
  const { glows, card } = setup(t), { mesh, geometry } = card;
  assert.equal(mesh.name, 'Impostor as03 flame');
  assert.equal(mesh.material, glows.flame);
  assert.equal(mesh.frustumCulled, true);
  assert.equal(mesh.castShadow, false);
  assert.equal(mesh.receiveShadow, false);

  mesh.updateMatrixWorld(true);
  const camera = new T.PerspectiveCamera(44, 16 / 9, 1, 1000);
  camera.position.set(0, 160, 0);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);

  card.update(camera, 1);
  const verts = verticesOf(geometry);
  const xs = verts.map(v => v.x), zs = verts.map(v => v.z);
  const wantHalfWidth = (Math.abs(flameBranches[0]) + flameLayers[0].radius) * as03Scale;
  const wantOuterLong = flameLayers[0].long * as03Scale;
  near(Math.max(...xs) - Math.min(...xs), wantHalfWidth * 2, 1e-4, '전체 폭');
  near(Math.max(...zs), 0, 1e-4, '꼬리 노즐 연결');
  near(-Math.min(...zs), wantOuterLong, 1e-4, '기본 길이');

  // 두 갈래가 서로 떨어져 있는지 확인한다.
  const left = verts.filter(v => v.x < 0), right = verts.filter(v => v.x > 0);
  assert.equal(left.length, verts.length / 2);
  assert.equal(right.length, verts.length / 2);
  const gap = Math.min(...right.map(v => v.x)) - Math.max(...left.map(v => v.x));
  near(gap, (Math.abs(flameBranches[0]) - flameLayers[0].radius) * 2 * as03Scale, 1e-4, '두 갈래 간격');

  // 길이 맥동: stretch 에 비례해 길이가 늘어난다.
  card.update(camera, 1.55);
  const stretched = verticesOf(geometry);
  near(-Math.min(...stretched.map(v => v.z)), wantOuterLong * 1.55, 1e-4, '공격 맥동 길이');

  // 겉(주황)과 속(밝은 노랑) 정점색을 원본 그대로 유지한다.
  const { color } = geometry.attributes, sides = geometry.attributes.position.count / 4;
  for (let li = 0; li < flameLayers.length; li++) {
    const { hue, share } = flameLayers[li], want = [hue >> 16 & 255, hue >> 8 & 255, hue & 255].map(v => v / 255 * share);
    const i = li * sides;
    near(color.getX(i), want[0], 1e-5, `색 R ${li}`);
    near(color.getY(i), want[1], 1e-5, `색 G ${li}`);
    near(color.getZ(i), want[2], 1e-5, `색 B ${li}`);
  }
});

test('같은 시점·맥동이면 버퍼를 다시 올리지 않고 보조 카메라 onBeforeRender 는 새로 정렬한다', t => {
  const { card } = setup(t), { mesh, geometry } = card;
  mesh.updateMatrixWorld(true);
  const mainCam = new T.PerspectiveCamera(44, 16 / 9, 1, 1000);
  mainCam.position.set(0, 160, 0); mainCam.updateMatrixWorld(true);
  const mirrorCam = new T.PerspectiveCamera(44, 16 / 9, 1, 1000);
  mirrorCam.position.set(160, -40, 20); mirrorCam.updateMatrixWorld(true);

  card.update(mainCam, 1.1);
  const v1 = geometry.attributes.position.version;
  mesh.onBeforeRender(null, null, mainCam);
  assert.equal(geometry.attributes.position.version, v1, '주 카메라 중복 갱신 생략');

  mesh.onBeforeRender(null, null, mirrorCam);
  assert.equal(geometry.attributes.position.version, v1 + 1, '보조 카메라는 자기 시점에 맞춰 투영한다');

  let freed = 0;
  geometry.addEventListener('dispose', () => freed++);
  card.dispose();
  assert.equal(freed, 1);
});

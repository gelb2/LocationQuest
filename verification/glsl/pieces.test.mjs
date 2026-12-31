// 정본: [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 파편의 단계와 임포스터, 멈춘 잔해의 가림, 도하 자국을 화면 없이 본다.
import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { effects, lens } from './battle.mjs';

const { T, view, stages, dust } = await effects();
const { makeBatches } = await import('../../game-map/src/battle/batch.js');
const { asPiece, dirt } = await import('../../game-map/src/battle/piece-paint.js');
const { boxLike } = await import('../../game-map/src/battle/piece-stand.js');
const { traces } = await import('../../game-map/src/battle/ford-traces.js');
const { surfaceFields } = await import('../../game-map/src/mapped/surface-detail.js');
const { facadeMaterial } = await import('../../game-map/src/world-real/facade-material.js');
await import('../../game-map/src/world-real/shadow-filter.js');
const { facadeGrid } = await import('../../game-map/src/mapped/facade-grid.js');

afterEach(() => { globalThis.lqCover = undefined; view.rest(); });
const frustum = new T.Frustum(), planesOf = each => frustum.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(each.projectionMatrix, each.matrixWorldInverse));
const sun = new T.OrthographicCamera(-900, 900, 900, -900, 1, 2000); sun.position.y = 900; sun.lookAt(0, 0, 0); sun.updateMatrixWorld();

/** 묶음을 만드는 받침. `frame(카메라)` 는 게임처럼 장면의 차례로 묻고, 그릴 메시와 줄의 가로 자리를 준다. */
function stock(geometry, material, limit, cast = false) {
  const scene = new T.Scene(); scene.draw = mesh => scene.add(mesh);
  const batches = makeBatches(scene);
  asPiece(material, geometry);
  batches.reserve(geometry, material, limit, cast);
  batches.standPieces();
  const rows = mesh => Array.from({ length: mesh.count }, (_, i) => mesh.instanceMatrix.array[i * 16 + 14]).sort((a, b) => b - a);
  return {
    scene, batches,
    frame(camera, height = 663) {
      if (camera !== sun) view.look(camera, height);
      const from = planesOf(camera), seen = scene.children.filter(mesh => mesh.visible && mesh.intersectsFrustum(from));
      return new Map(seen.map(mesh => { mesh.onBeforeRender({ getRenderTarget: () => ({ height }) }, scene, camera, mesh.geometry, mesh.material); return [mesh.name, rows(mesh)]; }));
    },
  };
}
function put(batches, geometry, material, z, still = false, cast = false) {
  const mesh = new T.Mesh(geometry, material);
  mesh.position.z = z; mesh.userData.still = still; mesh.castShadow = cast;
  batches.add(mesh);
  return mesh;
}

test('둥근 파편은 16화소 아래에서 같은 자리의 상자 한 묶음으로 바뀌고 하나도 빠지지 않는다', () => {
  const geometry = new T.CylinderGeometry(.1, .1, 1, 6), material = new T.MeshStandardMaterial(), { batches, frame } = stock(geometry, material, 16), camera = lens(T, [0, 0, 20], [0, 0, 0], 60);
  // 1m 길이는 이 그림에서 35.9m 밖에서 16화소보다 작다.
  const at = [10, 0, -10, -15, -20, -60, -200, -700];
  for (const z of at) put(batches, geometry, material, z);
  batches.sync();
  const plain = z => 663 * camera.projectionMatrix.elements[5] * .5 / (20 - z) < stages.blast.edges.value.y, drawn = frame(camera);
  assert.deepEqual(drawn.get('Battle batch'), at.filter(z => !plain(z)));
  assert.deepEqual(drawn.get('Impostor blast'), at.filter(plain));
  assert.equal(drawn.get('Impostor blast').length, 4);
  // 그림자와 다른 카메라는 모형이 모두 그린다.
  const other = frame(sun);
  assert.deepEqual(other.get('Battle batch'), at); assert.equal(other.has('Impostor blast'), false);
  // 다가가면 모형으로 돌아온다.
  const near = frame(lens(T, [0, 0, -40], [0, 0, -60], 60));
  assert.deepEqual(near.get('Battle batch'), [-60]); assert.deepEqual(near.get('Impostor blast'), [-200, -700]);
});

test('상자는 도형의 길이와 자리, 겉넓이를 지키고 세 면에 삼각형 여섯 개다', () => {
  const area = ({ index, attributes: { position } }) => {
    const at = i => new T.Vector3().fromBufferAttribute(position, index.getX(i));
    let sum = 0;
    for (let i = 0; i < index.count; i += 3) { const a = at(i), b = at(i + 1).sub(a), c = at(i + 2).sub(a); sum += b.cross(c).length() / 2; }
    return sum;
  };
  for (const geometry of [new T.CylinderGeometry(.06, .06, 1, 5), new T.CylinderGeometry(.075, .085, 2.2, 6).translate(0, 1.1, 0), new T.CapsuleGeometry(.2, .55, 2, 8)]) {
    geometry.computeBoundingBox();
    const { shape, sides: [x, y, z], middle, long } = boxLike(geometry), size = geometry.boundingBox.getSize(new T.Vector3()), whole = 2 * (x * y + y * z + z * x);
    assert.equal(shape.index.count, 18);
    assert.ok(Math.abs(y - size.y) < 1e-6, '길이'); assert.equal(long, size.y);
    assert.ok(Math.abs(whole / area(geometry) - 1) < .02, `겉넓이 ${whole} ${area(geometry)}`);
    assert.ok(middle.distanceTo(geometry.boundingBox.getCenter(new T.Vector3())) < 1e-6);
  }
});

test('작은 상자 파편은 어느 쪽으로 돌아가 있어도 카메라를 보는 면만 빠짐없이 그린다', () => {
  const geometry = new T.BoxGeometry(1, .4, 2).translate(.3, 0, -.2), material = new T.MeshStandardMaterial(), { batches, frame, scene } = stock(geometry, material, 64), camera = lens(T, [3, 40, 240], [0, 0, 0], 60);
  // 크기는 가장 긴 변에 가장 큰 배율을 곱해 넉넉히 잰다. 가장 큰 조각은 6m로 재고, 가장 가까운 자리(221m)에서 15.6화소라 마흔 개가 모두 상자로 선다.
  for (let i = 0; i < 40; i++) { const mesh = put(batches, geometry, material, i - 20); mesh.position.x = i % 7 * 3; mesh.rotation.set(i, i * 2.3, i * .7); mesh.scale.set(1 + i % 3, 1, .5 + i % 2); }
  batches.sync(); frame(camera);
  const stand = scene.children.find(({ name }) => name === 'Impostor blast'), [model] = scene.children, place = new T.Matrix4();
  assert.equal(stand.count, 40);
  /** 카메라를 보는 면과 카메라가 이루는 뿔의 부피. 면이 빠지거나 앞뒤가 바뀌면 달라진다. */
  const facing = ({ index, attributes: { position } }) => {
    const [a, b, c] = [0, 1, 2].map(() => new T.Vector3()); let sum = 0;
    for (let i = 0; i < index.count; i += 3) {
      [a, b, c].forEach((each, k) => each.fromBufferAttribute(position, index.getX(i + k)).applyMatrix4(place).sub(camera.position));
      sum += Math.max(0, -b.sub(a).cross(c.sub(a)).dot(a));
    }
    return sum;
  };
  const whole = [], own = [];
  for (let i = 0; i < 40; i++) { model.getMatrixAt(i, place); whole.push(facing(geometry)); stand.getMatrixAt(i, place); own.push(facing(stand.geometry)); }
  whole.sort((a, b) => a - b); own.sort((a, b) => a - b);
  whole.forEach((value, i) => assert.ok(value > 0 && Math.abs(own[i] / value - 1) < 1e-3, `${i}: ${own[i]} ${value}`));
});

test('움직이는 파편의 그림자는 해의 눈에 들고 그리는 거리 안에 있는 줄만 진다', () => {
  const geometry = new T.BoxGeometry(4, 4, 4), material = new T.MeshStandardMaterial(), { batches, frame, scene } = stock(geometry, material, 16, true), camera = lens(T, [0, 0, 60], [0, 0, 0], 60);
  for (const z of [0, 90, -700, -850, 1000]) put(batches, geometry, material, z, false, true);
  batches.sync();
  const shade = scene.children.find(({ name }) => name === 'Rubble shadows');
  assert.equal(shade.count, 5, '고르기 전에는 모든 줄을 담는다');
  frame(camera);
  // 화면 뒤(90)의 파편도 그림자는 진다. 800m 끝 밖(-850)과 해의 그림 밖(1000)은 뺀다.
  assert.deepEqual(frame(sun).get('Rubble shadows'), [90, 0, -700]);
  const close = new T.OrthographicCamera(-50, 50, 50, -50, 1, 2000); close.position.y = 900; close.lookAt(0, 0, 0); close.updateMatrixWorld();
  const from = planesOf(close);
  assert.equal(shade.intersectsFrustum(from), true); assert.equal(shade.count, 1);
  batches.sync();
  assert.equal(shade.count, 5);
});

test('건물에 가린 잔해는 본 화면에 보내지 않고 그림자에는 모두 남으며, 그대로면 버퍼를 다시 올리지 않는다', () => {
  const geometry = new T.BoxGeometry(4, 4, 4), material = new T.MeshStandardMaterial(), { batches, frame, scene } = stock(geometry, material, 16, true), camera = lens(T, [0, 0, 60], [0, 0, 0], 60);
  for (const z of [0, -10, -20, 200]) put(batches, geometry, material, z, true, true);
  batches.sync();
  const [mesh] = scene.children.filter(each => each.visible);
  assert.deepEqual(frame(camera).get('Battle batch'), [0, -10, -20]);
  globalThis.lqCover = ([, , , , , maxZ]) => maxZ < -5;
  assert.deepEqual(frame(camera).get('Battle batch'), [0]);
  assert.deepEqual(frame(sun).get('Battle batch'), [200, 0, -10, -20]);
  globalThis.lqCover = () => true;
  assert.equal(frame(camera).size, 0);
  assert.equal(frame(sun).get('Battle batch').length, 4);
  globalThis.lqCover = undefined;
  frame(camera);
  const { version } = mesh.instanceMatrix;
  for (let i = 0; i < 5; i++) assert.deepEqual(frame(camera).get('Battle batch'), [0, -10, -20]);
  assert.equal(mesh.instanceMatrix.version, version);
});

test('외벽 파편의 때는 파편이 쓰는 벽 자리의 평균과 같다', () => {
  const side = 128, bytes = surfaceFields(side), turn = .5, soft = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const wrap = value => (value % side + side) % side, texel = (i, j, k) => bytes[(wrap(j) * side + wrap(i)) * 4 + k] / 255;
  const read = ([u, v], k) => { const x = u * side - .5, y = v * side - .5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j; return (texel(i, j, k) * (1 - a) + texel(i + 1, j, k) * a) * (1 - b) + (texel(i, j + 1, k) * (1 - a) + texel(i + 1, j + 1, k) * a) * b; };
  // facade-material.js 가 읽는 차례와 문턱. [자리, 성분, 문턱의 처음, 끝]
  const sites = [
    [(x, y) => [x / 13 + turn * 7, y / 9 + turn * 7], 0, .46, .74], [(x, y) => [x / 3.3 + turn, y / 41], 0, .4, .74], [(x, y) => [x / 1.9, y / 1.9], 0, .42, .6],
    [(x, y) => [x / 31 + turn * 5, y / 23 + turn * 5], 2, .3, .7], [(x, y) => [x / 1.7 + turn * 3, y / 60], 1, .56, .86], [(x, y) => [x / .55, y / .55], 0, 0, 1],
  ];
  const means = dirt.map(text => text.split(',').map(Number)), wide = facadeGrid.width / facadeGrid.columns, tall = facadeGrid.height / facadeGrid.rows;
  sites.forEach(([at, k, low, high], i) => {
    const shape = i === 5 ? x => x : x => soft(low, high, x);
    let sum = 0;
    for (const bays of [1, 2, 3]) { let each = 0; for (let p = 0; p < 40 * bays; p++) for (let q = 0; q < 60; q++) each += shape(read(at((p + .5) / 40 * wide, (q + .5) / 60 * tall), k)); sum += each / (2400 * bays); }
    assert.ok(Math.abs(shape(means[i][k]) - sum / 3) < .012, `${i}번째 자리 ${shape(means[i][k])} ${sum / 3}`);
  });
});

test('돌 조각도 파편과 같은 단계를 거치고, 화소는 조각의 긴 변으로 잰다', () => {
  const { material } = dust.grit, { ShaderLib } = T, shader = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader, envMapMaxLod: 6 };
  material.onBeforeCompile(shader, {});
  const main = shader.fragmentShader.slice(shader.fragmentShader.indexOf('void main() {')).replace('texture2D( spotLightMap[', '');
  assert.equal(main.match(/texture(2D|Grad|Lod)?\s*\(/g), null);
  assert.match(main, /if \(nearness\.x > 0\.\) \{\s*#include <lights_fragment_maps>/);
  assert.match(shader.vertexShader, /nearness = stageAt\(max\(look\.x, max\(look\.y, look\.z\)\) \* gritLeft, mvPosition\.xyz\);/);
  assert.equal(shader.uniforms.stageEdges, stages.blast.edges);
  dust.grit.onBeforeRender({ getRenderTarget: () => ({ height: 512 }) });
  assert.equal(shader.uniforms.tall.value, 512);
});

test('파편의 화소는 그림을 모두 단계를 거쳐 읽고, 16화소 아래에서 남는 것은 그림자 한 번이다', () => {
  const picture = () => new T.DataTexture(new Uint8Array(4), 1, 1), facade = facadeMaterial({ facade: '#998877', pattern: '' }, 0, picture(), picture(), new Map([['roughnessfalse', picture()], ['light0', picture()]]));
  for (const [material, geometry] of [[facade, new T.BoxGeometry()], [new T.MeshStandardMaterial({ map: picture() }), new T.BoxGeometry()]]) {
    const { scene } = stock(geometry, material, 4), own = scene.children[0].material, { ShaderLib } = T;
    const shader = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader, envMapMaxLod: 6 };
    own.onBeforeCompile(shader, {});
    const { fragmentShader: text, vertexShader: vertex } = shader, main = text.slice(text.indexOf('void main() {')).replace('texture2D( spotLightMap[', '');
    assert.match(own.customProgramCacheKey(), /\|piece$/);
    // 바닥에 누운 외벽 조각은 놓인 폭에서 창의 칸 수를 읽는다.
    assert.match(vertex, /pieceUv\.x = \(-1\. - uv\.x\) \* clamp\([^;]+;\s*#endif\s*#define uv pieceUv\s*#include <uv_vertex>\s*#undef uv/);
    assert.equal(main.match(/texture(2D|Grad|Lod)?\s*\(/g), null, '단계를 거치지 않은 읽기');
    // 하늘빛과 법선 그림은 여러 번 읽는 단계 안에서만 부른다.
    for (const name of ['normal_fragment_maps', 'lights_fragment_maps']) assert.match(main, new RegExp(`if \\(nearness\\.x > 0\\.\\) \\{\\s*#include <${name}>`));
    assert.match(text, /if \(nearness\.x <= 0\.\) shadow = SHADOW_TAP/);
    for (const name of ['map', 'roughness', 'emissive']) assert.doesNotMatch(main, new RegExp(`#include <${name}${name === 'map' ? '' : 'map'}_fragment>`));
    assert.match(vertex, /nearness = stageAt\(/);
    assert.equal(shader.uniforms.stageEdges, stages.blast.edges);
  }
});

test('도하 자국은 남아 있고 화면에 드는 것만 적은 차례대로 보낸다', () => {
  const { mesh, add, draw } = traces({ time: { value: 0 } }, false), camera = lens(T, [0, 30, 30]), sent = () => mesh.visible && mesh.intersectsFrustum(planesOf(camera)) ? Array.from({ length: mesh.geometry.instanceCount }, (_, i) => mesh.geometry.attributes.stamp.array[i * 4]) : [];
  view.look(camera, 663);
  add(1, 0, 0, 0, 0, 0, 0, 4); add(900, 0, 0, 0, 0, 0, 0, 4); add(2, 0, 0, 1, 0, 0, 0, 1); add(3, 0, 0, 1, 0, 0, 0, 4);
  draw(1.5); assert.deepEqual(sent(), [1, 2, 3]);
  draw(2.5); assert.deepEqual(sent(), [1, 3]);
  draw(4.5); assert.deepEqual(sent(), [3]);
  globalThis.lqCover = () => true;
  assert.deepEqual(sent(), []);
  globalThis.lqCover = undefined;
  draw(6); assert.deepEqual(sent(), []);
  assert.equal(mesh.visible, false);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { hold } from './shared/draw-rules.js';
import { detailReach, makeDetailRange, squareSteps } from './world-real/detail-range.js';
import { mapBuffers } from './mapped/buffer-pool.js';
import { drawBuildingCover } from './shared/building-cover.js';
import { crowd } from './world-real/scenery.js';
import { assembleBusStops } from './world-real/bus-stops.js';
import { PrintSheet } from './world-real/print-sheet.js';
import { steps } from './world-real/part-spans.js';
import { box } from './world-real/detail-range/boxes.js';
import { standingCrowds } from './world-real/detail-range/crowds.js';
import { boardStride } from './world-real/detail-range/boards.js';
import { drain } from './world-real/steps.js';

test('착지할 때 쓸 정류장만 준비하고 표시 수와 거리별 버퍼는 첫 갱신에서 이어 쓴다', () => {
  const group = new THREE.Group(), material = new THREE.MeshStandardMaterial({ name: 'Bus stops' });
  const point = x => new THREE.Matrix4().makeTranslation(x, 0, -8);
  let builds = 0, released = 0;
  const build = () => { builds++; return new THREE.BoxGeometry(); };
  crowd(group, build, material, [point(0), point(450)]);
  crowd(group, build, material, [point(500)]);
  const details = makeDetailRange(group, { kept() {} });
  const [near, far] = group.children, empty = near.geometry, dither = empty.attributes.lodDither;
  empty.addEventListener('dispose', () => released++);
  assert.deepEqual([...details.prepareBattle(0, 0)].filter(Boolean), [near]);
  assert.equal(near.count, 0);
  assert.equal(near.geometry.attributes.lodDither, dither);
  assert.equal(near.geometry.attributes.lodDither.count, 2);
  assert.equal(empty.attributes.lodDither, undefined);
  assert.equal(released, 1);
  assert.equal(far.userData.make, build);
  assert.equal(far.geometry.attributes.lodDither.count, 1);
  assert.ok([...details.prepareBattle(0, 0)].every(mesh => !mesh));
  const camera = new THREE.PerspectiveCamera();
  details.update(camera, camera.position, new THREE.Vector3(), 0);
  assert.ok(near.count > 0 && near.count <= near.instanceMatrix.count);
  assert.equal(far.count, 0);
  assert.equal(builds, 1);
});

test('공사장은 화면 밖에 있어도 그림자 지도에는 담는다', () => {
  const group = new THREE.Group(), mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(4, 20, 4), new THREE.MeshStandardMaterial({ name: 'Site works' }), 1);
  mesh.name = 'Site works'; mesh.castShadow = true;
  mesh.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, -30));
  Object.assign(mesh.userData, { far: { lod: [], impostor: [box([4, 20, 4], [0, 0, 0], '#ffffff')] }, mirrored: true });
  group.add(mesh);
  const details = makeDetailRange(group), camera = new THREE.PerspectiveCamera(), tank = new THREE.Vector3();
  const shaded = () => { mesh.onBeforeShadow(); const { count } = mesh; mesh.onAfterShadow(); return count; };
  camera.updateMatrixWorld();
  details.update(camera, tank, tank, 0);
  assert.deepEqual([mesh.count, shaded(), mesh.count], [1, 1, 1]);
  camera.rotation.y = Math.PI; camera.updateMatrixWorld();
  details.update(camera, tank, tank, 1);
  assert.deepEqual([mesh.count, mesh.visible, shaded(), mesh.count], [0, true, 1, 0], '등 뒤에 있다');
  camera.position.z = 100; camera.updateMatrixWorld();
  details.update(camera, tank, tank, 2); details.update(camera, tank, tank, 3);
  assert.deepEqual([mesh.count, mesh.visible, shaded()], [0, false, 0], '모형이 서는 거리 밖이다');
});

test('탐색으로 돌아가기 전에 그 시점 둘레에서 보일 소품만 만든다', () => {
  const group = new THREE.Group(), material = new THREE.MeshStandardMaterial({ name: 'Bus stops' });
  const point = z => new THREE.Matrix4().makeTranslation(0, 0, z), build = () => new THREE.BoxGeometry();
  crowd(group, build, material, [point(-30)]);
  crowd(group, build, material, [point(-900)]);
  const details = makeDetailRange(group, { kept() {} }), [near, far] = group.children;
  const camera = new THREE.PerspectiveCamera(), tank = new THREE.Vector3(0, 0, 300);
  camera.position.copy(tank); camera.updateMatrixWorld();
  details.update(camera, tank, tank, 0);
  assert.deepEqual([...details.prepareExplore(0, 0)], [near]);
  assert.equal(near.count, 0, '전투 화면에는 아직 나오지 않는다');
  assert.equal(far.userData.make, build);
  camera.position.set(0, 0, 0); camera.updateMatrixWorld();
  details.update(camera, camera.position, undefined, 1);
  assert.equal(near.count, 1);
  assert.deepEqual([near.visible, far.visible], [true, false]);
});

test('사전 준비가 실패하면 빈 형상을 유지하고 다음 시도에서 같은 거리 단계를 만든다', () => {
  const group = new THREE.Group(), material = new THREE.MeshStandardMaterial({ name: 'Bus stops' });
  let attempts = 0;
  const make = () => {
    if (++attempts === 1) throw new Error('정류장 준비 실패');
    return new THREE.BoxGeometry();
  };
  crowd(group, make, material, [new THREE.Matrix4()]);
  const details = makeDetailRange(group, { kept() {} });
  const [mesh] = group.children, empty = mesh.geometry;
  assert.throws(() => [...details.prepareBattle(0, 0)], /정류장 준비 실패/);
  assert.equal(mesh.userData.make, make);
  assert.equal(mesh.geometry, empty);
  assert.deepEqual([...details.prepareBattle(0, 0)], [mesh]);
  assert.equal(attempts, 2);
});

test('정류장 묶음마다 인스턴스 수에 맞춰 거리 단계 버퍼를 잡는다', () => {
  const group = new THREE.Group(), material = new THREE.MeshStandardMaterial({ name: 'Bus stops' });
  const build = () => new THREE.BoxGeometry();
  const matrix = new THREE.Matrix4();
  crowd(group, build, material, Array(13).fill(matrix));
  crowd(group, build, material, [matrix]);

  makeDetailRange(group, { kept() {} });

  const [large, small] = group.children;
  assert.equal(large.geometry.attributes.lodDither.count, large.instanceMatrix.count);
  assert.equal(small.geometry.attributes.lodDither.count, small.instanceMatrix.count);
});

test('신길동 정류장 기둥 41개 중 가까운 것만 모형으로 그릴 때 보도 18개의 버퍼를 쓰지 않는다', () => {
  // -19_5에서 기둥의 그리기 수가 16에서 24로 늘 때 작았던 마지막 묶음은 지붕 없는 정류장의 보도였다.
  const all = new THREE.Group(), group = new THREE.Group();
  const solid = new THREE.MeshStandardMaterial({ name: 'Bus stops' });
  const stops = Array.from({ length: 41 }, (_, i) => ({
    point: [i < 16 ? 110 + i : i === 16 ? 330 : 650 + i, 0],
    toRoad: [0, 1], roofed: i < 23, paved: true, seed: i,
  }));
  const area = [0, 0, 32, 32];
  assembleBusStops(all, stops, () => 0, {
    solid, clear: solid, unlit: solid, prints: solid, tactile: { dots: area, bars: area },
    sheet: { height: 32, quads: PrintSheet.prototype.quads },
    pictures: { shared: {}, plates: stops.map(() => area), bands: stops.map(() => area) },
  });
  const poles = all.children.find(mesh => mesh.count === 41 && mesh.userData.far);
  const sidewalk = all.children.findLast(mesh => mesh.count === 18);
  group.add(poles, sidewalk);
  const details = makeDetailRange(group, { kept() {} }), far = group.children[2].children[0];
  const camera = new THREE.PerspectiveCamera();
  let time = 0;
  /** `x` 에서 줄지어 선 기둥 쪽을 본다. 모형, LOD(상자 셋), 임포스터(상자 둘)로 선 수를 준다. */
  const look = x => { camera.position.set(x, 1.5, 0); camera.lookAt(x + 10, 1.5, 0); camera.updateMatrixWorld(); for (let i = 0; i < 20; i++) details.update(camera, camera.position, camera.position, time += 1 / 30); return [poles.count, far.count]; };
  // 기둥은 110~125m, 330m, 667~693m에 섰다. 시야각 50도에서 4.24m 쉼터는 82m부터 60화소에 못 미친다.
  assert.deepEqual(look(0), [0, 16 * 2]);
  assert.deepEqual(look(90), [16, 0]);
  assert.deepEqual(look(645), [18, 6 * 3]);
  const coverage = poles.geometry.attributes.lodDither;
  assert.equal(coverage.count, poles.instanceMatrix.count);
  assert.equal(sidewalk.geometry.attributes.lodDither.count, 18);
  assert.notEqual(coverage, sidewalk.geometry.attributes.lodDither);
});

/** 성문처럼 두 벌로 세운 명소: 가까운 모형과 먼 모형, 폭 60m. */
function gateStage() {
  const group = new THREE.Group(), solid = new THREE.MeshStandardMaterial({ name: 'Bus stops' }), at = [new THREE.Matrix4()];
  crowd(group, () => new THREE.BoxGeometry(60, 20, 10), solid, at, { range: [0, 170] });
  crowd(group, () => new THREE.BoxGeometry(60, 21, 10), solid, at, { range: [170, 3000] });
  const details = makeDetailRange(group, { kept() {} }), [close, distant] = group.children, camera = new THREE.PerspectiveCamera(60, 2, 1, 5000);
  let time = 0;
  return { close, distant, details, look(tank, turn = 0) {
    camera.position.copy(tank); camera.rotation.y = turn; camera.updateMatrixWorld(); camera.updateProjectionMatrix();
    for (let i = 0; i < 40; i++) details.update(camera, camera.position, tank, time += .1);
    const drawn = mesh => mesh.visible && Array.from({ length: mesh.count }, (_, i) => mesh.instanceMatrix.array[i * 16 + 12]).some(x => x < 1e6);
    return [drawn(close), drawn(distant)];
  } };
}

test('전투에서 두 벌로 세운 명소는 한 벌만 그리고, 멀리서는 먼 모형이 선다', () => {
  const { look } = gateStage();
  assert.deepEqual(look(new THREE.Vector3(0, 5, 80)), [true, false]);
  assert.deepEqual(look(new THREE.Vector3(0, 5, 250)), [false, true]);
  assert.deepEqual(look(new THREE.Vector3(0, 5, 700)), [false, true]);
});

test('위에서 본 지도에서도 두 벌로 세운 명소의 먼 모형이 거리와 관계없이 선다', () => {
  const { close, distant, details } = gateStage(), camera = new THREE.OrthographicCamera();
  // 멀리 볼 때는 눈을 무한히 먼 곳에 두고, 2배 넘게 확대하면 보는 지점에 둔다.
  for (const [zoom, x] of [[1, Infinity], [3, 700], [3, 0]]) {
    camera.zoom = zoom;
    details.update(camera, new THREE.Vector3(x, 0, 0));
    assert.deepEqual([close.count, distant.count, distant.visible], [0, 1, true], `${zoom}배, ${x}m`);
  }
});

test('전투에서 큰 명소는 가운데가 화면을 벗어나도 끝이 보이면 그린다', () => {
  const { look } = gateStage(), tank = new THREE.Vector3(0, 5, 40);
  // 화면의 절반 폭은 약 49도다. 가운데는 화면 밖 82도에 있고, 한쪽 끝은 45도에 있다.
  assert.equal(look(tank, THREE.MathUtils.degToRad(82))[0], true);
  assert.equal(look(tank, Math.PI)[0], false);
});

/** 곧게 선 벽들([x, z, x, z, 낮은 쪽, 높은 쪽])로 이 카메라의 가림을 다시 그린다. */
const hide = (camera, walls) => drawBuildingCover(camera, Float64Array.from(walls.flatMap(wall => [0, ...wall])), walls.length * 7);
/** 앞으로 달리는 카메라. 묶음 하나를 앞쪽 `spots` m에 세운다. */
function road(spots, range) {
  const group = new THREE.Group(), mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'Road kerbs' }), spots.length), camera = new THREE.PerspectiveCamera(60, 2, 1, 5000);
  spots.forEach((z, i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, 0, -z)));
  // 조건표에 줄이 없는 이름이다. 끝은 상세의 끝이다.
  mesh.name = 'Road kerbs'; if (range) mesh.userData.range = range;
  group.add(mesh);
  const details = makeDetailRange(group, { kept() {} });
  let time = 0;
  return { mesh, details, camera, at(z, frames = 1, y = 0) { camera.position.set(0, y, -z); camera.updateMatrixWorld(); for (let i = 0; i < frames; i++) details.update(camera, camera.position, camera.position, time += 1 / 30); } };
}

test('전투로 달리는 동안 고른 것과 옅기가 그대로인 묶음은 다시 올리지 않는다', () => {
  const { mesh, details, at } = road([60, 80, 100]);
  at(0, 20);
  const before = mesh.instanceMatrix.version;
  for (let z = 0; z < 50; z += .4) at(z);
  assert.deepEqual([mesh.count, mesh.instanceMatrix.version], [3, before]);
  details.take((x, z) => z === -80);
  at(50);
  assert.deepEqual([mesh.count, mesh.instanceMatrix.version], [2, before + 1]);
});

test('거리는 전차가 아니라 카메라에서 높이까지 넣어 잰다', () => {
  const { mesh, details, camera, at } = road([100]);
  at(0, 20);
  assert.equal(mesh.visible, true);
  camera.position.set(0, 300, 0); camera.lookAt(0, 0, -100); camera.updateMatrixWorld();
  for (let i = 0; i < 20; i++) details.update(camera, new THREE.Vector3(0, 0, -100), new THREE.Vector3(0, 0, -100), 2 + i / 30);
  assert.equal(mesh.visible, false, '전차가 바로 앞에 있어도 카메라가 멀면 그리지 않는다');
});

test('끝을 넘으면 7.5% 여유를 두고 0.25초 동안 점묘로 사라진다', () => {
  const { mesh, at } = road([224]), cover = mesh.geometry.attributes.lodDither.array;
  at(5, 20);
  assert.deepEqual([mesh.count, cover[0]], [1, 0]);
  at(-10, 1);
  assert.equal(mesh.count, 1, '234m는 아직 여유 안이다');
  at(-22, 4);
  assert.ok(mesh.count === 1 && cover[0] > 1 && cover[0] < 2, '사라지는 중이다: ' + cover[0]);
  at(-22, 10);
  assert.equal(mesh.visible, false);
  at(-5, 10);
  at(10, 10);
  assert.equal(mesh.visible, false, '되돌아올 때는 끝보다 7.5% 가까워야 나타난다');
  at(20, 10);
  assert.equal(mesh.visible, true);
});

test('세 단계로 세운 것은 늘 한 단계만 그리고, 바뀌는 동안 두 단계가 서로 반대 화소를 그린다', () => {
  const group = new THREE.Group(), solid = new THREE.MeshStandardMaterial({ name: 'Bus stops' }), at = [new THREE.Matrix4()], camera = new THREE.PerspectiveCamera(60, 2, 1, 5000);
  for (const range of [[0, 60], [60, 119], [119, 3000]]) crowd(group, () => new THREE.BoxGeometry(4, 4, 4), solid, at, { range });
  const details = makeDetailRange(group, { kept() {} });
  assert.equal([...details.prepareBattle(0, 0)].filter(Boolean).length, 3);
  let time = 0, mixed = 0;
  const seen = new Set();
  for (let z = 10; z < 400; z += .5) {
    camera.position.set(0, 3, z); camera.updateMatrixWorld();
    details.update(camera, camera.position, camera.position, time += 1 / 30);
    const drawn = group.children.flatMap((mesh, level) => mesh.visible ? [[level, mesh.geometry.attributes.lodDither.array[0]]] : []);
    if (time < .5) continue;
    if (drawn.length === 1) { assert.equal(drawn[0][1], 0, z + 'm'); seen.add(drawn[0][0]); continue; }
    mixed++;
    const [[near, inside], [far, outside]] = drawn;
    assert.deepEqual([drawn.length, far - near, inside - 1], [2, 1, -1 - outside], z + 'm');
  }
  assert.deepEqual([...seen], [0, 1, 2]);
  assert.ok(mixed >= 10 && mixed <= 20, mixed + '장 동안 섞는다');
});

test('화면 밖에 선 것과 건물에 가린 것은 보내지 않고, 경계 구는 보내는 것만 감싼다', () => {
  const { mesh, camera, at } = road([40, 60, -80]);
  at(0, 20);
  assert.deepEqual([mesh.count, mesh.frustumCulled], [2, true]);
  assert.ok(mesh.boundingSphere.radius < 12 && Math.abs(mesh.boundingSphere.center.z + 50) < 1);
  // 20m 앞에 벽을 세운다.
  hide(camera, [[-60, -20, 60, -20, -40, 60]]);
  at(0, 20);
  assert.equal(mesh.visible, false);
  hide(camera, []);
  at(0, 2);
  assert.equal(mesh.count, 2, '드러나면 바로 다시 그린다');
});

test('이름판 그림을 그리다 떠나면 그리던 캔버스를 비운다', t => {
  const canvases = [], context = { setTransform() {}, clearRect() {}, fillRect() {} };
  globalThis.document = { createElement: () => { const canvas = { width: 0, height: 0, getContext: () => context }; canvases.push(canvas); return canvas; } };
  t.after(() => { delete globalThis.document; });
  const sheet = new PrintSheet();
  for (let i = 0; i < 3; i++) sheet.add(600, 300, () => {});
  for (let most = 1; most <= 4; most++) {
    const steps = sheet.materialSteps();
    for (let i = 0; i < most; i++) assert.equal(steps.next().done, false);
    assert.ok(canvases.at(-1).width);
    steps.return();
    assert.deepEqual([canvases.at(-1).width, canvases.at(-1).height], [0, 0]);
  }
  const { map } = sheet.material();
  assert.ok(map.image.width);
});

test('칸으로 나누다 떠나도 돌려 쓰는 번호 배열을 다음 조각이 이어 쓴다', () => {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(900, 900, 200, 200).toNonIndexed()), Native = globalThis.Int32Array;
  let made = 0;
  globalThis.Int32Array = class extends Native { constructor(...args) { super(...args); made++; } };
  try {
    for (let round = 0; round < 6; round++) {
      const steps = squareSteps(mesh);
      steps.next();
      steps.return();
    }
  } finally { globalThis.Int32Array = Native; }
  assert.ok(made <= 1, '떠난 조각의 배열을 다시 쓰지 않고 ' + made + '번 새로 잡았다');
});

test('칸으로 나눈 메시는 원래 메시의 이름, 그림자, 그리는 순서, 층, 돌려주는 함수를 물려받는다', () => {
  for (const packed of [true, false]) {
    const at = new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 1, 500, 0, 0, 501, 0, 0, 500, 0, 1]);
    const mesh = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3)), new THREE.MeshStandardMaterial());
    let released = 0;
    Object.assign(mesh, { name: 'Building trims', castShadow: true, receiveShadow: true, renderOrder: 1 });
    mesh.layers.set(2);
    mesh.userData.release = () => released++;
    const parts = [...drain(squareSteps(mesh, packed))];
    assert.equal(parts.length, packed ? 1 : 2);
    for (const part of parts) assert.deepEqual([part.name, part.castShadow, part.receiveShadow, part.renderOrder, part.layers.mask], ['Building trims', true, true, 1, 4], `packed ${packed}`);
    for (const { userData } of parts) userData.release?.();
    assert.equal(released, 1);
    const world = new THREE.Group().add(mesh);
    makeDetailRange(world, { packed });
    assert.ok(world.children.every(({ renderOrder }) => renderOrder === 1));
  }
});

test('작은 칸은 제 상자가 장식의 끝 안에 들 때만 켜진다', () => {
  // 동서로 640m 늘어선 간판. 큰 칸까지의 거리로 켜면 끝에서 100m 넘게 떨어진 작은 칸까지 나간다.
  const signs = () => {
    const at = [];
    for (let x = -640; x < 640; x += 5) for (let z = -90; z < 90; z += 30) at.push(x, 3, z, x + 1, 3, z, x, 4, z);
    const mesh = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(at), 3)), new THREE.MeshStandardMaterial());
    return Object.assign(mesh, { name: 'Shop signs' });
  };
  const shown = (packed, x, tank) => {
    const world = new THREE.Group().add(signs()), range = makeDetailRange(world, { packed }), camera = new THREE.PerspectiveCamera();
    camera.position.set(x, 40, 0);
    range.update(camera, new THREE.Vector3(), tank ? camera.position.clone() : undefined, 0);
    const found = new Set();
    for (const { geometry, visible } of world.children) {
      const { spans } = geometry.userData, { array } = geometry.index, take = (from, to) => { for (let i = from; i < to; i++) found.add(array[i]); };
      if (!visible) continue;
      if (!spans) take(0, array.length);
      else for (let i = 0; i < spans.count; i++) if (!spans.asleep[i]) take(spans.start[i], spans.start[i] + spans.sizes[i * steps]);
    }
    return found;
  }, at = signs().geometry.attributes.position.array, edge = 62 * Math.SQRT2;
  for (const tank of [false, true]) for (const x of [-500, -37, 0, 61, 333]) {
    const small = shown(true, x, tank), large = shown(false, x, tank);
    assert.ok(small.size > 0 && small.size < at.length / 3);
    for (let i = 0; i < at.length / 3; i++) {
      const away = Math.hypot(at[i * 3] - x, at[i * 3 + 1] - 40, at[i * 3 + 2]), name = `눈 ${x} 전투 ${tank} 거리 ${away.toFixed()}m`;
      if (small.has(i)) { assert.ok(large.has(i), name); assert.ok(away < detailReach * (1 + hold) + edge, name); }
      else assert.ok(away > detailReach * (1 - hold), name);
    }
  }
});

test('칸을 나눌 때 쓰는 목록과 색인은 풀에서 빌리고 돌려준다. 다음 조각은 새 배열을 만들지 않는다', () => {
  const sheet = () => {
    const at = new Float32Array(6000 * 9);
    for (let i = 0; i < 6000; i++) { const x = (i * 37) % 700, z = (i * 53) % 700; at.set([x, 0, z, x + 1, 0, z, x, 1, z], i * 9); }
    const mesh = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at, 3)), new THREE.MeshBasicMaterial());
    return Object.assign(mesh, { name: 'Building trims' });
  };
  mapBuffers.clear();
  const cut = () => drain(squareSteps(sheet(), true))[0].geometry.index.array, first = cut(), kept = first.slice();
  // GPU에 올린 뒤 하는 일이다.
  mapBuffers.recycle(first);
  assert.equal(first.length, 0, '색인도 풀에서 빌린 것이라 돌려받을 때 끊긴다');
  const { made } = mapBuffers.counts();
  assert.deepEqual(cut(), kept);
  assert.equal(mapBuffers.counts().made, made);
  // 나누다 조각이 떠나도 빌린 목록이 남지 않는다.
  const { held } = mapBuffers.counts(), steps = squareSteps(sheet(), true);
  steps.next();
  steps.return();
  assert.equal(mapBuffers.counts().held, held);
});

test('한 칸에 미완성 유리벽이 있어도 정류장과 거리 시설 상자는 가린 동안만 빠진다', t => {
  const group = new THREE.Group(), camera = new THREE.PerspectiveCamera(44, 2, 1, 5000);
  camera.updateMatrixWorld();
  t.after(() => hide(camera, []));
  const at = x => new THREE.Matrix4().makeTranslation(x, 0, -110), build = () => new THREE.BoxGeometry(2, 2, 2);
  const far = { lod: [], impostor: [box([2, 2, 2], [0, 0, 0], '#ffffff')] };
  crowd(group, build, new THREE.MeshStandardMaterial({ name: 'Bus stops' }), [at(0)], { far });
  crowd(group, build, new THREE.MeshStandardMaterial({ name: 'Shelter glass' }), [at(0)]);
  const cabinet = new THREE.InstancedMesh(build(), new THREE.MeshStandardMaterial(), 1);
  cabinet.name = 'Street boxes'; cabinet.userData.far = far; cabinet.setMatrixAt(0, at(4)); group.add(cabinet);
  const details = makeDetailRange(group), [stop, glass, , cards] = group.children, [sent] = cards.children;
  let time = 0;
  function draw(frames = 1) {
    for (let i = 0; i < frames; i++) details.update(camera, camera.position, undefined, time += 1 / 30);
    return [sent.count, sent.visible];
  }
  assert.deepEqual(draw(), [2, true]);
  hide(camera, [[-65, -50, 65, -50, -45, 45]]);
  assert.deepEqual(draw(), [2, true], '새로 가린 칸은 점묘가 끝나기를 기다린다');
  assert.deepEqual(draw(20), [0, false]);
  hide(camera, [[-65, -50, 0, -50, -45, 45]]);
  assert.deepEqual(draw(), [2, true], '정류장이 벽 끝에 걸치면 즉시 다시 보인다');
  hide(camera, [[-65, -50, 65, -50, -45, 45]]);
  assert.deepEqual(draw(20), [0, false]);
  hide(camera, []);
  assert.deepEqual(draw(), [2, true], '카메라를 옮기지 않아도 벽을 빼면 바로 드러난다');
  assert.equal(stop.userData.make, build);
  assert.equal(glass.userData.make, build);
});

test('늦게 만든 모형이 벽 끝을 벗어나면 그 장부터 보이고, 완전히 가려도 해의 그림자는 남는다', t => {
  const group = new THREE.Group(), camera = new THREE.PerspectiveCamera(44, 2, 1, 5000);
  camera.updateMatrixWorld();
  t.after(() => hide(camera, []));
  // 같은 64m 칸에서 먼 상자를 먼저 읽고, 가까운 모형을 만들면서 경계가 오른쪽으로 늘어난다.
  const part = box([2, 2, 2], [0, 0, 0], '#ffffff'), build = () => new THREE.BoxGeometry(2, 2, 2);
  crowd(group, build, new THREE.MeshStandardMaterial({ name: 'Street boxes' }), [new THREE.Matrix4().makeTranslation(0, 0, -60)], { far: { lod: [], impostor: [part] } });
  crowd(group, build, new THREE.MeshStandardMaterial({ name: 'Site works' }), [new THREE.Matrix4().makeTranslation(15, 0, -30)]);
  const [, works] = group.children;
  works.userData.mirrored = true;
  const details = makeDetailRange(group), sent = group.children[2].children[0];
  hide(camera, [[-40, -20, 5, -20, -25, 25]]);
  details.update(camera, camera.position, undefined, 0);
  assert.deepEqual([sent.count, works.count], [0, 1]);
  details.update(camera, camera.position, undefined, .1);
  assert.deepEqual([sent.count, works.count], [1, 1], '넓어진 칸의 가림을 다시 살핀다');
  hide(camera, [[-40, -20, 40, -20, -25, 25]]);
  details.update(camera, camera.position, undefined, 1);
  assert.deepEqual([sent.count, works.count, works.visible], [0, 0, true]);
  works.onBeforeShadow();
  assert.equal(works.count, 1);
  works.onAfterShadow();
  assert.equal(works.count, 0);
});

test('전투에서 조립을 기다리는 상자도 같은 칸의 미완성 시설 때문에 벽 뒤에 남지 않는다', t => {
  const group = new THREE.Group(), camera = new THREE.PerspectiveCamera(44, 2, 1, 5000);
  camera.updateMatrixWorld();
  t.after(() => hide(camera, []));
  const part = box([2, 2, 2], [0, 0, 0], '#ffffff'), build = () => new THREE.BoxGeometry(2, 2, 2);
  crowd(group, build, new THREE.MeshStandardMaterial({ name: 'Bus stops' }), [new THREE.Matrix4().makeTranslation(0, 0, -30)], { far: { lod: [part], impostor: [part] } });
  crowd(group, build, new THREE.MeshStandardMaterial({ name: 'Shelter glass' }), [new THREE.Matrix4().makeTranslation(0, 0, -60)]);
  const details = makeDetailRange(group), [stop, glass, cards] = group.children, [sent] = cards.children;
  hide(camera, [[-40, -20, 40, -20, -25, 25]]);
  details.update(camera, camera.position, camera.position, 0);
  assert.deepEqual([sent.count, stop.count, stop.userData.make], [0, 0, build]);
  details.update(camera, camera.position, camera.position, .1);
  assert.deepEqual([sent.count, stop.count, stop.userData.make], [0, 0, undefined]);
  hide(camera, []);
  details.update(camera, camera.position, camera.position, .2);
  assert.deepEqual([sent.count, stop.count, glass.userData.make], [0, 1, build]);
});

test('standingCrowds.leave가 남아 있는 crowd의 wide·middle·far.middle로 cell.spots를 재계산한다', () => {
  const crowds = standingCrowds([0, 0]);
  const geo = new THREE.BoxGeometry(1, 1, 1), mat = new THREE.MeshStandardMaterial({ name: 'Test props' });
  const retiring = new THREE.InstancedMesh(geo, mat, 1);
  retiring.name = 'Bridge rails';
  retiring.setMatrixAt(0, new THREE.Matrix4().makeTranslation(2, 0, 2));

  const surviving = new THREE.InstancedMesh(geo, mat, 1);
  surviving.name = 'Bridge rails';
  surviving.userData.wide = 25;
  surviving.userData.middle = [10, 0, 0];
  surviving.setMatrixAt(0, new THREE.Matrix4().makeTranslation(2, 0, 2));

  const survivingFar = new THREE.InstancedMesh(geo, mat, 1);
  survivingFar.name = 'Bridge rails';
  survivingFar.userData.far = { middle: true, lod: [], impostor: [box([2, 1, 2], [4, 0, 0], '#ffffff')] };
  survivingFar.setMatrixAt(0, new THREE.Matrix4().makeTranslation(2, 0, 2));

  crowds.join(retiring);
  crowds.join(surviving);
  crowds.join(survivingFar);
  const cell = crowds.cells.get('0:0');
  assert.ok(cell);

  crowds.leave(new Set([retiring]));
  assert.equal(cell.spots[0], -13, 'wide=25, middle=[10,0,0], tx=2 기준 minX가 보존된다');
  assert.equal(cell.spots[3], 37, 'wide=25, middle=[10,0,0], tx=2 기준 maxX가 보존된다');
  geo.dispose(); mat.dispose();
});

test('packed = false 일 때도 detail-range.remove가 boardSquares 칸과 position.onBlank를 정리한다', () => {
  const worldGroup = new THREE.Group(), pieceGroup = new THREE.Group();
  worldGroup.add(pieceGroup);
  const details = makeDetailRange(worldGroup, { packed: false });
  const pos = new Float32Array([
    -1, 0, -80, 1, 0, -80, 1, 1, -80,
    -1, 0, -80, 1, 1, -80, -1, 1, -80,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const rows = new Float32Array(boardStride);
  rows[0] = 0; rows[1] = 6; rows[2] = 1; rows[3] = 0;
  rows.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -80, 1], 4);
  geo.userData.boards = { rows, looks: [[box([1, 1, 0.2], [0, 0, 0], '#ffffff')]] };
  const mat = new THREE.MeshStandardMaterial({ name: 'Shop signs' });
  const boardMesh = new THREE.Mesh(geo, mat);
  boardMesh.name = 'Shop signs';
  pieceGroup.add(boardMesh);

  const steps = details.addSteps(pieceGroup);
  while (!steps.next().done) {}
  assert.ok(geo.attributes.position.onBlank, 'boards.join이 position.onBlank를 연결한다');

  const camera = new THREE.PerspectiveCamera(44, 2, 1, 5000);
  camera.position.set(0, 0, 0);
  camera.updateMatrixWorld();
  details.update(camera, camera.position, undefined, 0);
  const cardsMesh = worldGroup.children.find(c => c.isGroup && c !== pieceGroup)?.children[0];
  assert.ok(cardsMesh && cardsMesh.count > 0, '멀리서 간판 상자가 그려진다');

  details.remove(pieceGroup);
  pieceGroup.removeFromParent();
  assert.equal(geo.attributes.position.onBlank, undefined, '마지막 칸 제거 시 position.onBlank가 해제된다');
  details.update(camera, camera.position, undefined, 1);
  assert.equal(cardsMesh.count, 0, 'remove 뒤 다음 update에서 상자 수가 0이 된다');

  details.leave();
  geo.dispose(); mat.dispose();
});

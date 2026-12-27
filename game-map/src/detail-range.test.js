import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { makeDetailRange, squareSteps } from './world-real/detail-range.js';
import { mapBuffers } from './mapped/buffer-pool.js';
import { crowd } from './world-real/scenery.js';
import { assembleBusStops } from './world-real/bus-stops.js';
import { PrintSheet } from './world-real/print-sheet.js';
import { steps } from './world-real/part-spans.js';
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

test('탐색으로 돌아가기 전에 그 시점 둘레에서 보일 소품만 만든다', () => {
  const group = new THREE.Group(), material = new THREE.MeshStandardMaterial({ name: 'Bus stops' });
  const point = x => new THREE.Matrix4().makeTranslation(x, 0, 0), build = () => new THREE.BoxGeometry();
  crowd(group, build, material, [point(300)]);
  crowd(group, build, material, [point(900)]);
  const details = makeDetailRange(group, { kept() {} }), [near, far] = group.children;
  const camera = new THREE.PerspectiveCamera(), tank = new THREE.Vector3(-300, 0, 0);
  details.update(camera, camera.position, tank, 0);
  assert.deepEqual([...details.prepareExplore(0, 0)], [near]);
  assert.equal(near.count, 0, '전투 화면에는 아직 나오지 않는다');
  assert.equal(far.userData.make, build);
  details.update(camera, camera.position);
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

test('신길동 정류장 기둥 41개 중 24칸을 그릴 때 보도 18개의 버퍼를 쓰지 않는다', () => {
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
  const poles = all.children.find(mesh => mesh.count === 41 && mesh.userData.range?.[0] > 0);
  const sidewalk = all.children.findLast(mesh => mesh.count === 18);
  group.add(poles, sidewalk);
  const details = makeDetailRange(group, { kept() {} });
  const camera = new THREE.PerspectiveCamera(), tank = new THREE.Vector3();
  for (let i = 0; i < 4; i++) details.update(camera, camera.position, tank, i / 60);
  assert.equal(poles.count, 16);
  assert.equal(poles.geometry.index.count, 264);
  tank.x = 52;
  for (let i = 4; i < 24; i++) details.update(camera, camera.position, tank, i / 60);
  assert.equal(poles.count, 24);
  const coverage = poles.geometry.attributes.lodDither;
  assert.ok(coverage.array.byteLength >= poles.count * Float32Array.BYTES_PER_ELEMENT);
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

test('전투에서 두 벌로 세운 명소는 한 벌만 그리고, 320m 밖에서는 먼 모형이 선다', () => {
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

test('전투로 달리는 동안 옅기가 그대로인 묶음은 다시 채우고 올리지 않는다', () => {
  const group = new THREE.Group(), stand = (name, spots) => { const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name }), spots.length); spots.forEach((x, i) => mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, 0, 0))); mesh.name = name; group.add(mesh); return mesh; };
  const near = stand('Street lamps', [0, 20, 60]), crossing = stand('Street boxes', Array.from({ length: 40 }, (_, i) => 290 + i * 4));
  const details = makeDetailRange(group, { kept() {} }), camera = new THREE.PerspectiveCamera(), tank = new THREE.Vector3();
  let time = 0;
  const drive = frames => { for (let i = 0; i < frames; i++) { tank.x += .4; details.update(camera, tank, tank, time += 1 / 30); } };
  drive(20);
  const before = [near.instanceMatrix.version, crossing.instanceMatrix.version], count = near.count;
  drive(150);
  assert.equal(near.instanceMatrix.version, before[0]);
  assert.equal(near.count, count);
  assert.ok(crossing.instanceMatrix.version > before[1] + 20, '거리의 끝을 넘는 묶음은 옅어지는 동안 다시 채운다');
  details.take(x => x === 20);
  drive(1);
  assert.equal(near.instanceMatrix.version, before[0] + 1);
});

test('모형을 아직 만들지 않은 묶음은 어느 시점에서도 그리지 않는다', () => {
  const group = new THREE.Group(), far = [new THREE.Matrix4().setPosition(5000, 0, 0)];
  crowd(group, () => new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'Wall letters' }), far, { range: [0, 62] });
  crowd(group, () => new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ name: 'Bus stops' }), [new THREE.Matrix4()], { range: [0, 62] });
  const details = makeDetailRange(group, { kept() {} }), above = new THREE.OrthographicCamera(), eye = new THREE.PerspectiveCamera(), tank = new THREE.Vector3();
  const empty = () => group.children.filter(({ visible, geometry }) => visible && !geometry.attributes.position).length;
  assert.equal(empty(), 0, '붙인 직후');
  above.zoom = 4;
  for (const [name, camera, at] of [['위에서', above], ['탐색', eye], ['전투', eye, tank], ['다시 위에서', above]]) {
    for (let i = 0; i < 3; i++) { details.update(camera, tank, at, i / 60); assert.equal(empty(), 0, name); }
  }
  assert.ok(group.children[1].geometry.attributes.position, '둘레에 있는 모형은 만든다');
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

test('터치 기기의 작은 칸은 데스크톱의 큰 칸이 켜질 때 함께 켜진다', () => {
  // 동서로 640m 늘어선 간판. 칸을 재는 상자가 작으면 320m 바로 너머의 간판이 터치 기기에서만 먼저 꺼진다.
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
    return [...found].sort((a, b) => a - b);
  };
  for (const tank of [false, true]) for (const x of [-500, -37, 0, 61, 333]) {
    const touch = shown(true, x, tank), desktop = shown(false, x, tank);
    assert.ok(desktop.length > 0 && desktop.length < 640 / 5 * 2 * 6 * 3);
    assert.deepEqual(touch, desktop, `눈 ${x} 전투 ${tank}`);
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

// 정본: [이어진 지도](../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
const { Group, Mesh, Object3D, PerspectiveCamera, PlaneGeometry, Vector2 } = THREE;
import { tileFrame } from './mapped/tile-index.js';
import { makeFarGround, readBoxes } from './world-real/far-ground.js';
import { farGroundEdge } from './world-real/far-ground-edge.js';
import { heightLots } from './world-real/far-ground-grid.js';
import { sink } from './world-real/far-shaders.js';
import { steps } from './world-real/span-ranks.js';
import { tileSkirt } from './world-real/tile-shapes.js';
import { WebGLAttributes } from 'three/src/renderers/webgl/WebGLAttributes.js';
import { WebGLGeometries } from 'three/src/renderers/webgl/WebGLGeometries.js';
import { WebGLObjects } from 'three/src/renderers/webgl/WebGLObjects.js';
import { build } from './world-real/detail-range/models.js';
import { coversFar, landTile, manualAhead, travelSpeed, orderUploads, revealSurface, roadQueue, stageSurface, streamOrder, surfaceUploader } from './world-real/tile-stream.js';

const frame = tileFrame({
  grid: { size: 960, west: 210240, north: 551040 }, regions: { yongsan: [199204.383, 546723.906] }, tiles: {},
}, 'yongsan');

function building(id = '-19_7') {
  const tile = { id, offset: frame.middle(id), group: new Group(), controller: new AbortController(), slot: {},
    state: 'building', planned: true, planUploaded: true };
  tile.slot.tile = tile;
  stageSurface(tile, new Group(), 'prepare');
  return tile;
}

function part(tile, index, populated = true) {
  const group = new Group();
  if (populated) group.add(new Object3D());
  stageSurface(tile, group, 'far ' + index);
  return group;
}

test('신림동에서 돌아올 때 경계에서 62m 떨어진 길 건너편은 먼 회전 지점보다 먼저 받으며 조립과 전송 순서도 같다', () => {
  const path = Object.freeze(['-16_8', '-15_8', '-15_9', '-14_9']);
  const side = '-16_9', rear = '-17_9', turn = path.at(-1);
  const grid = tileFrame({
    grid: { size: 960, west: 210240, north: 551040 }, regions: { yongsan: [199204.383, 546723.906] },
    tiles: Object.fromEntries([...path, side, rear].map(id => [id, {}])),
  }, 'yongsan');
  const target = { x: -3613, z: 4262 };
  const here = grid.at(target.x, target.z), around = grid.around(target.x, target.z, 820);
  assert.equal(here, path[0]);
  assert.equal(Math.round(around.find(t => t.id === side).away), 62);
  const queue = roadQueue(here, path, around, 320);
  assert.deepEqual(queue, [side, '-15_8', '-15_9', turn]);
  const wanted = ids => new Set([here, ...ids, ...around.map(t => t.id)]);
  assert.deepEqual(wanted(queue), wanted(path));
  const ranked = id => streamOrder({ ...building(id), streamSurface: true }, 1, target, null, here, queue, 'far 6');
  assert.ok(ranked(here) < ranked(side) && ranked(side) < ranked(turn) && ranked(turn) < ranked(rear));
  const uploads = [rear, turn, side, here].map(id => ({ tile: building(id) }));
  orderUploads(uploads, target, null, here, queue);
  assert.deepEqual(uploads.map(item => item.tile.id), [here, side, turn, rear]);
});

test('조각 경계에 닿는 320m는 포함하고 바깥의 곁길은 추가하지 않는다', () => {
  const path = Object.freeze(['A', 'C', 'D']);
  const here = { id: 'A', away: 0 }, side = { id: 'B', away: 320 };
  const outside = { id: 'Z', away: 320.01 };
  assert.equal(roadQueue('A', path, [here, outside], 320), path);
  assert.deepEqual(roadQueue('A', path, [here, side, outside], 320), ['B', 'C', 'D']);
  assert.deepEqual(roadQueue('A', [], [here, side], 320), ['B']);
});

test('신대방동에서 도로와 외벽을 먼저 붙여도 지면과 함께 보일 때까지 원경을 유지한다', () => {
  const tile = building();
  tile.group.add(part(tile, 2), part(tile, 5), part(tile, 6), part(tile, 7), part(tile, 8));
  part(tile, 1, false); // 작업자가 도로를 외벽 묶음에 넣었다.
  assert.equal(revealSurface(tile), false);
  const ground = part(tile, 0);
  assert.equal(revealSurface(tile), false);
  assert.equal(tile.group.visible, false);
  assert.equal(coversFar(tile), false);
  tile.group.add(ground);
  assert.equal(revealSurface(tile), true);
  assert.equal(tile.group.visible, true);
  assert.equal(coversFar(tile), true);
  // 나무나 뒤늦은 세부 묶음의 전송을 기다리며 다시 원경으로 돌아가지 않는다.
  tile.arriving = 2;
  part(tile, 9);
  stageSurface(tile, new Group(), 'near 0');
  assert.equal(revealSurface(tile), false);
  assert.equal(coversFar(tile), true);
});

test('생성 완료 뒤에도 별도로 그린 도로의 업로드와 외벽 셰이더, 바닥 그림이 모두 필요하다', () => {
  const tile = building(), road = part(tile, 1), walls = part(tile, 2);
  for (const i of [5, 6, 7, 8]) part(tile, i, false);
  tile.group.add(part(tile, 0), walls);
  tile.state = 'built';
  assert.equal(revealSurface(tile), false);
  walls.visible = false;
  tile.group.add(road);
  assert.equal(revealSurface(tile), false);
  assert.equal(coversFar(tile), false);
  walls.visible = true;
  tile.planned = false;
  tile.planUploaded = false;
  assert.equal(revealSurface(tile), false);
  tile.planned = true;
  assert.equal(revealSurface(tile), false);
  tile.planUploaded = true;
  assert.equal(revealSurface(tile), true);
  assert.equal(coversFar(tile), true);
});

test('건물이 없는 칸도 지면은 있어야 한다. 취소하거나 슬롯을 돌려준 뒤에는 늦게 표시하지 않는다', () => {
  for (const action of ['empty', 'abort', 'reuse', 'keep']) {
    const tile = building();
    for (const i of [1, 2, 5, 6, 7, 8]) part(tile, i, false);
    tile.group.add(part(tile, 0, action !== 'empty'));
    if (action === 'abort') tile.controller.abort();
    if (action === 'reuse') tile.slot.tile = building(tile.id);
    assert.equal(revealSurface(tile), action === 'keep');
    assert.equal(tile.group.visible, action === 'keep');
    assert.equal(coversFar(tile), action === 'keep');
  }
});

test('수동 주행은 같은 반경 안에서 진행 방향을 따라 준비하며 정지·후진과 모서리를 구별한다', () => {
  const [x, z] = frame.middle('-19_6');
  const ahead = (dx, dz, radius = 820) => manualAhead(frame, { x, z }, { x: dx, y: dz }, radius);
  assert.deepEqual(ahead(0, 0), []);
  assert.deepEqual(ahead(0, 30, 479), []);
  assert.deepEqual(ahead(0, 30), ['-19_7']);
  assert.deepEqual(ahead(0, -30), ['-19_5']);
  assert.deepEqual(ahead(1, 1), ['-18_7']);
  assert.deepEqual(ahead(1, 1.01), ['-19_7', '-18_7']);
});

test('자동 경로를 벗어나 직접 몰아도 원래 경유 순서와 경로 캐시를 보존한다', () => {
  const [x, z] = frame.middle('-19_6'), route = Object.freeze(['-19_6', '-18_6']);
  assert.equal(manualAhead(frame, { x, z }, { x: 10, y: 0 }, 820, route), route);
  assert.deepEqual(manualAhead(frame, { x, z }, { x: 0, y: 10 }, 820, route), ['-19_6', '-18_6', '-19_7']);
});

test('신길동에서 신대방동으로 수동 운전할 때 두 경계에 닿기 전부터 다음 조각의 바탕을 준비한다', () => {
  for (const [x, z, yaw, id] of [[-6774, 1041, .167, '-19_6'], [-6657, 1613, .211, '-19_7']]) {
    const here = frame.at(x, z), target = { x, z };
    const route = manualAhead(frame, target, { x: Math.sin(yaw), y: Math.cos(yaw) }, 820);
    assert.deepEqual(route, [id]);
    const score = (key, klass) => streamOrder({ id: key, offset: frame.middle(key) }, klass, target, null, here, route);
    assert.ok(score(id, 1) < score(here, 2));
    assert.ok(score(id, 1) < score('-18_6', 0));
  }
});

test('현재 칸과 수동 주행 앞 칸의 바닥 그림·지면·외벽 순서를 보존하고 옆 칸과 세부보다 먼저 보낸다', () => {
  const here = building('-19_6'), next = building(), side = building('-18_6');
  const target = { x: -6320, z: 1900 };
  const route = manualAhead(frame, target, { x: 0, y: 20 }, 820);
  assert.ok(streamOrder(next, 1, target, null, here.id, route) < streamOrder(side, 0, target, null, here.id, route));
  const queue = [{ tile: side, part: 'side' }, { tile: next, part: 'map' }, { tile: next, part: 'ground' },
    { tile: here, part: 'here' }, { tile: next, part: 'walls' }];
  orderUploads(queue, target, null, here.id, route);
  assert.deepEqual(queue.map(item => item.part), ['here', 'map', 'ground', 'walls', 'side']);
  here.surfaceShown = here.group.visible = true;
  orderUploads(queue, target, null, here.id, route);
  assert.deepEqual(queue.map(item => item.part), ['map', 'ground', 'walls', 'side', 'here']);
});

test('원경 지면과 상자는 조각 표시와 동시에 같은 셰이더 비트를 쓰고 슬롯 해제 때 함께 복귀한다', t => {
  const meta = { west: 0, north: 0, span: 960, picture: { size: 2 }, heights: { size: 2, pitch: 480 }, boxes: {} };
  const boxes = readBoxes(new Uint8Array([0, 128, 0, 128, 12, 12, 0, 20, 0]), 1);
  const far = makeFarGround(meta, new Float32Array(4), {}, boxes, [0, 0]);
  t.after(() => far.dispose());
  const ground = far.mesh.getObjectByName('Far ground'), buildings = far.mesh.getObjectByName('Far buildings');
  const edge = far.mesh.getObjectByName('Far ground edge');
  assert.equal(edge.material, ground.material);
  assert.equal(edge.visible, false);
  assert.equal(edge.geometry.drawRange.count, 0);
  const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
  buildings.material.onBeforeCompile(shader);
  const { farCells } = ground.material.userData.uniforms;
  assert.equal(shader.uniforms.farCells, farCells);
  const tile = building(), camera = new PerspectiveCamera(), standing = () => buildings.geometry.userData.standing().filter(({ way }) => way !== 'none').length;
  const update = current => far.update(camera, { x: 480, z: 480 }, {
    cells: 4 | (coversFar(current) ? 1 << 12 : 0), inner: 800, corner: [-1920, -1920], size: 960, shown: true,
  });
  for (const i of [1, 2, 5, 6, 7, 8]) part(tile, i, false);
  tile.group.add(part(tile, 0));
  update(tile);
  assert.equal(standing(), 1);
  assert.equal(farCells.value, 4);
  revealSurface(tile);
  update(tile);
  assert.equal(standing(), 0, '조각이 선 칸의 상자는 GPU에 보내지 않는다');
  assert.equal(shader.uniforms.farCells.value, 4100);
  tile.slot.tile = building(tile.id);
  update(tile);
  assert.equal(farCells.value, 4);
  assert.equal(standing(), 1);
  assert.equal(edge.visible, true);
});

test('신대방동 동쪽 경계는 먼 지면의 격자선과 삼각형 대각선마다 나뉘고 실제 지면 쪽을 향한다', t => {
  const pitch = 75, first = new Vector2(180480 - 199204.383 + pitch / 2, 546723.906 - 568800 + pitch / 2);
  const heights = Float32Array.from({ length: 600 * 600 }, (_, i) => 20 + i % 600 / 10), edge = farGroundEdge(first, pitch, undefined, heightLots(heights, 600), frame.size);
  t.after(() => { edge.mesh.geometry.dispose(); edge.mesh.material.dispose(); });
  const center = frame.middle('-19_7'), corner = center.map(v => v - frame.size * 2.5);
  edge.update(1 << 12, corner);
  const { attributes: { position }, index, drawRange, userData: { spans } } = edge.mesh.geometry;
  const x = i => position.getX(index.getX(i)), z = i => position.getZ(index.getX(i)), y = i => position.getY(index.getX(i));
  let total = 0, overGap = 0;
  for (let i = 0; i < drawRange.count; i += 6) {
    const j = i + 2, dx = x(j) - x(i), dz = z(j) - z(i);
    total += Math.hypot(dx, dz);
    assert.equal(y(i), 0);
    assert.equal(y(i + 1), -tileSkirt);
    // The first triangle's normal points into the real tile on all four sides.
    assert.ok(-dz * (center[0] - x(i)) + dx * (center[1] - z(i)) > 0);
    const u = k => (x(k) - first.x) / pitch, v = k => (z(k) - first.y) / pitch;
    for (const axis of [u, v, k => u(k) + v(k)]) {
      const lo = Math.min(axis(i), axis(j)), hi = Math.max(axis(i), axis(j));
      assert.ok(Math.floor(lo + 1e-5) + 1 >= hi - 1e-5);
    }
    if (Math.abs(x(i) - (center[0] + frame.half)) < .001 && z(i) < 2691.906 && z(j) > 2691.906) overGap++;
  }
  assert.equal(overGap, 1);
  assert.equal(total, 4 * frame.size);
  // 구간은 색인을 빈틈없이 나눠 갖고, 상자마다 제 면의 자리와 땅의 높이를 담는다. 한 구간은 300m를 넘지 않는다.
  assert.equal(spans.drawn, drawRange.count);
  assert.ok(spans.count >= 16 && spans.count <= 20, String(spans.count));
  let next = 0;
  for (let s = 0; s < spans.count; s++) {
    const from = spans.start[s], count = spans.sizes[s * steps], [west, low, north, east, high, south] = spans.boxes.subarray(s * 6, s * 6 + 6);
    assert.equal(from, next); next += count;
    assert.ok(Math.max(east - west, south - north) <= 4 * pitch + 1e-3 && Math.min(east - west, south - north) === 0);
    for (let i = from; i < from + count; i++) {
      const inside = (value, least, most) => value >= least - .01 && value <= most + .01, land = 20 + (x(i) - first.x) / pitch / 10 - sink + y(i);
      assert.ok(inside(x(i), west, east) && inside(z(i), north, south) && inside(land, low, high), `${s}`);
    }
  }
  assert.equal(next, drawRange.count);
});

test('양쪽이 같은 지면이면 경계가 없고 표시 비트와 기준점이 그대로면 버퍼를 다시 보내지 않는다', t => {
  const edge = farGroundEdge(new Vector2(32, -9), 75, undefined, heightLots(new Float32Array(4), 2), 960);
  t.after(() => { edge.mesh.geometry.dispose(); edge.mesh.material.dispose(); });
  function length(mask, x = 0) {
    edge.update(mask, [x, 0]);
    const { attributes: { position }, index, drawRange } = edge.mesh.geometry, x0 = i => position.getX(index.getX(i)), z0 = i => position.getZ(index.getX(i));
    assert.ok(drawRange.count <= index.count);
    let total = 0;
    for (let i = 0; i < drawRange.count; i += 6) {
      total += Math.hypot(x0(i + 2) - x0(i), z0(i + 2) - z0(i));
    }
    return total;
  }
  assert.equal(length(0), 0);
  const pair = 3 << 12;
  assert.equal(length(pair), 6 * 960);
  const positions = edge.mesh.geometry.attributes.position, version = positions.version;
  assert.equal(length(pair), 6 * 960);
  assert.equal(positions.version, version);
  assert.equal(length(pair, 960), 6 * 960);
  assert.equal(edge.mesh.geometry.attributes.position, positions);
  assert.equal(positions.version, version + 1);
  assert.equal(length(0x1555555), 40 * 960);
  assert.equal(length(0x1ffffff), 0);
});

test('시야 밖 정적 지면과 도로는 중복된 버퍼를 한 번씩 전송하고 원래 묶음과 렌더 대상을 지킨다', t => {
  const current = {}, scratch = {}, group = new Group(), mesh = new Mesh(new PlaneGeometry());
  const other = new Mesh(mesh.geometry, mesh.material);
  group.add(mesh, other);
  group.visible = false;
  const { geometry } = mesh;
  const { start, count } = geometry.drawRange;
  let freed = 0, created = 0, sent = 0, target = current;
  const renderer = {
    getRenderTarget: () => target, getActiveCubeFace: () => 2, getActiveMipmapLevel: () => 1,
    setRenderTarget(next, face, level) {
      if (next === current) assert.deepEqual([face, level], [2, 1]);
      target = next;
    },
    shadowMap: { needsUpdate: true },
    render(view, camera) {
      assert.equal(target, scratch);
      assert.equal(view.children.length, 1);
      const [item] = view.children;
      assert.equal(item.geometry, geometry);
      assert.notEqual(item.material, mesh.material);
      view.updateMatrixWorld();
      assert.ok(item.frustumCulled && item.intersectsFrustum(new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))), '올릴 도형은 카메라 앞에 선다');
      assert.equal(item.geometry.drawRange.count, 3);
      assert.equal(mesh.parent, group);
      assert.equal(group.visible, false);
      assert.equal(renderer.shadowMap.needsUpdate, false);
      sent++;
    },
  };
  const uploader = surfaceUploader(renderer, () => {
    created++;
    return Object.assign(scratch, { dispose() { freed++; } });
  });
  t.after(() => { uploader.dispose(); geometry.dispose(); mesh.material.dispose(); assert.equal(freed, 1); });
  uploader.upload(new Group());
  assert.equal(created, 0);
  uploader.upload(group);
  uploader.upload(group);
  assert.equal(created, 1);
  assert.equal(sent, 2);
  assert.equal(target, current);
  assert.equal(renderer.shadowMap.needsUpdate, true);
  assert.deepEqual(geometry.drawRange, { start, count });
  renderer.render = () => { throw new Error('전송 중단'); };
  assert.throws(() => uploader.upload(group), /전송 중단/);
  assert.equal(target, current);
  assert.equal(renderer.shadowMap.needsUpdate, true);
  assert.deepEqual(geometry.drawRange, { start, count });
  assert.equal(mesh.parent, group);
});

test('버퍼를 올리는 셰이더는 로딩 때 한 번만 미리 그린다', () => {
  let sent = 0;
  const renderer = { getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, setRenderTarget() {}, shadowMap: { needsUpdate: true },
    render(view) { sent++; assert.equal(view.children.length, 1); assert.equal(view.children[0].geometry.drawRange.count, 3); } };
  const uploader = surfaceUploader(renderer, () => ({ dispose() {} }));
  uploader.warm();
  uploader.warm();
  assert.equal(sent, 1);
  assert.equal(renderer.shadowMap.needsUpdate, true);
  uploader.dispose();
});

/** three.js의 버퍼 관리 모듈을 그대로 돌리고, 만든 GL 버퍼와 지운 GL 버퍼를 센다. */
function bufferRenderer() {
  const live = new Set(), calls = [], count = { made: 0, freed: 0 };
  const gl = { ARRAY_BUFFER: 1, FLOAT: 2, bindBuffer() {}, bufferData() {}, bufferSubData() {},
    createBuffer() { const buffer = {}; live.add(buffer); count.made++; return buffer; },
    deleteBuffer(buffer) { assert.ok(live.delete(buffer), '같은 버퍼를 두 번 지운다'); count.freed++; } };
  const states = { releaseStatesOfGeometry() {}, releaseStatesOfObject() {} }, info = { render: { frame: 0 }, memory: { geometries: 0 } };
  const attributes = new WebGLAttributes(gl), geometries = new WebGLGeometries(gl, attributes, info, states), objects = new WebGLObjects(gl, geometries, attributes, states, info);
  return { live, calls, count, info, holds: attribute => Boolean(attributes.get(attribute)),
    getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, setRenderTarget() {}, shadowMap: { needsUpdate: false },
    render(view) {
      info.render.frame++;
      for (const object of view.children) objects.update(object);
      calls.push(view.children.filter(({ material }) => material.visible).flatMap(({ geometry }) => Object.values(geometry.attributes)));
    } };
}
const shapeOf = (...sizes) => sizes.reduce((geometry, size, i) => geometry.setAttribute(i ? 'extra' + i : 'position', new THREE.BufferAttribute(new Float32Array(size), 1)), new THREE.BufferGeometry());
const crowdOf = (geometry, count = 4) => new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial(), count);
const groupOf = (...objects) => new THREE.Group().add(...objects);
/** 묶음 하나를 끝까지 올린다. */
function sendAll(uploader, group) {
  const parts = [];
  let done = 0;
  uploader.each(group, 1600, part => parts.push(part), () => done++);
  for (const { run } of parts) run();
  assert.equal(done, 1);
}
const buffersOf = object => [...Object.values(object.geometry.attributes), object.instanceMatrix, object.instanceColor].filter(Boolean);

test('큰 조각의 버퍼는 정한 크기로 나눠 한 번씩 올리고, 도중에 닫히면 올린 것만 지운다', () => {
  const renderer = bufferRenderer(), { calls, live } = renderer;
  const uploader = surfaceUploader(renderer, () => ({ dispose() {} }));
  const shared = shapeOf(200, 200, 100), other = shapeOf(300, 50), crowd = crowdOf(shared), group = groupOf(new THREE.Mesh(shared), new THREE.Mesh(other), crowd);
  const wanted = [...Object.values(shared.attributes), ...Object.values(other.attributes), crowd.instanceMatrix];
  const parts = [];
  uploader.each(group, 1600, part => parts.push(part), () => assert.fail('닫힌 조각을 보여 준다'));
  parts[0].run();
  assert.ok(wanted.some(renderer.holds) && !wanted.every(renderer.holds));
  parts[1].drop(); parts[2]?.drop();
  assert.ok(!wanted.some(renderer.holds));
  assert.equal(renderer.info.memory.geometries, 1);

  calls.length = parts.length = 0;
  let done = 0;
  uploader.each(group, 1600, part => parts.push(part), () => done++);
  assert.ok(parts.every(({ bytes }) => bytes <= 1600));
  for (const [i, { run }] of parts.entries()) {
    assert.equal(done, 0);
    run();
    if (i < parts.length - 1) assert.equal(calls.at(-1).reduce((sum, { array }) => sum + array.byteLength, 0), parts[i].bytes + 36);
  }
  assert.equal(done, 1);
  const sent = calls.slice(0, -1).flat().filter(attribute => wanted.includes(attribute));
  assert.deepEqual(new Set(sent), new Set(wanted));
  assert.equal(sent.length, wanted.length);
  assert.ok(wanted.every(renderer.holds));
  crowd.dispose(); shared.dispose(); other.dispose(); uploader.dispose();
  assert.equal(live.size, 0);
});

test('올리기만 하고 그리지 않은 개체 묶음은 닫을 때 버퍼를 지운다', () => {
  const renderer = bufferRenderer(), { live, count } = renderer;
  const uploader = surfaceUploader(renderer, () => ({ dispose() {} }));
  const make = () => { const crowd = crowdOf(shapeOf(30, 30)); crowd.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(12), 3); return crowd; };
  const [first, second] = [make(), make()];
  sendAll(uploader, groupOf(first, second));
  assert.equal(live.size, 9);
  // 조각을 비우는 순서: 개체 묶음을 모두 닫은 뒤 도형을 닫는다(tile-resources.js).
  first.dispose(); second.dispose(); first.geometry.dispose();
  assert.ok(buffersOf(second).every(renderer.holds), '아직 닫지 않은 도형의 버퍼를 지운다');
  second.geometry.dispose();
  assert.equal(live.size, 1, '남는 것은 올리는 도형의 좌표 하나다');
  // 잇달아 여러 조각을 닫아도, 그사이 올린 것이 없어도 지운다.
  const crowds = [make(), make(), make()];
  for (const crowd of crowds) sendAll(uploader, groupOf(crowd));
  for (const crowd of crowds) { crowd.dispose(); crowd.geometry.dispose(); }
  assert.equal(live.size, 1);
  assert.equal(renderer.info.memory.geometries, 1);
  uploader.dispose();
  assert.equal(count.made, count.freed);
});

test('살아 있는 조각과 함께 쓰는 버퍼는 닫을 때 지우지 않는다', () => {
  const renderer = bufferRenderer(), { live } = renderer;
  const uploader = surfaceUploader(renderer, () => ({ dispose() {} }));
  const make = position => { const crowd = crowdOf(new THREE.BufferGeometry().setAttribute('position', position)); return crowd; };
  // 두 조각이 같은 좌표를 쓰고, 나중 조각이 설 때는 페이지의 배열을 이미 버렸다.
  const shape = new THREE.BufferAttribute(new Float32Array(30), 3).onUpload(function () { this.array = null; });
  const near = make(shape), far = make(shape);
  sendAll(uploader, groupOf(near));
  assert.equal(shape.array, null);
  sendAll(uploader, groupOf(far));
  near.dispose(); near.geometry.dispose();
  assert.ok(renderer.holds(shape) && !renderer.holds(near.instanceMatrix));
  far.dispose(); far.geometry.dispose();
  assert.ok(!renderer.holds(shape));
  // 다른 곳에서 이미 그려 올라가 있던 좌표
  const drawn = new THREE.Mesh(shapeOf(30)), guest = make(drawn.geometry.attributes.position);
  renderer.render(groupOf(drawn));
  sendAll(uploader, groupOf(guest));
  guest.dispose(); guest.geometry.dispose();
  assert.ok(renderer.holds(drawn.geometry.attributes.position));
  drawn.geometry.dispose();
  // 같은 묶음의 보통 메쉬와 나눠 쓰는 좌표는 그 메쉬를 닫을 때 지운다.
  const wall = new THREE.Mesh(shapeOf(30)), posts = make(wall.geometry.attributes.position);
  sendAll(uploader, groupOf(wall, posts));
  posts.dispose(); posts.geometry.dispose();
  assert.ok(renderer.holds(wall.geometry.attributes.position));
  wall.geometry.dispose();
  // 여러 조각이 돌려 쓰는 도형
  const pooled = crowdOf(shapeOf(30));
  pooled.geometry.userData.pooled = true;
  sendAll(uploader, groupOf(pooled));
  pooled.dispose();
  assert.ok(renderer.holds(pooled.geometry.attributes.position) && !renderer.holds(pooled.instanceMatrix));
  assert.equal(live.size, 2);
});

test('빈 도형에서 실제 도형으로 옮긴 개체별 값은 묶음이 닫힐 때까지 남는다', () => {
  const renderer = bufferRenderer(), uploader = surfaceUploader(renderer, () => ({ dispose() {} }));
  const crowd = crowdOf(shapeOf(9)), empty = crowd.geometry, dither = new THREE.InstancedBufferAttribute(new Float32Array(4), 1);
  empty.setAttribute('lodDither', dither);
  crowd.userData.make = () => shapeOf(30);
  sendAll(uploader, groupOf(crowd));
  build(crowd);
  assert.notEqual(crowd.geometry, empty);
  assert.ok(renderer.holds(dither));
  crowd.dispose(); crowd.geometry.dispose();
  assert.equal(renderer.live.size, 1);
});

test('하강 후 조립하는 수표동은 지면·도로·교량이 준비되면 나무를 기다리지 않고 표시한다', () => {
  const tile = building('-12_-2');
  const surface = [0, 1, 2, 5, 6, 7, 8].map(i => part(tile, i));
  tile.group.add(...surface);
  surface[4].visible = false;
  assert.equal(revealSurface(tile), false);
  assert.equal(coversFar(tile), false);
  surface[4].visible = true;
  assert.equal(revealSurface(tile), true);
  assert.equal(tile.state, 'building');
  assert.equal(coversFar(tile), true);
  tile.group.visible = false;
  assert.equal(coversFar(tile), false);
  landTile(tile);
  assert.equal(tile.group.visible, true);
  assert.equal(coversFar(tile), true);
});

test('비행에서 준비한 조각은 하강 직후에도 재사용하고 반납한 칸은 가리지 않는다', () => {
  const tile = building();
  tile.state = 'built';
  landTile(tile);
  assert.equal(tile.group.visible, false);
  assert.equal(coversFar(tile), false);
  tile.flightWarmed = true;
  landTile(tile);
  assert.equal(coversFar(tile), true);
  assert.equal(tile.group.visible, true);
  tile.slot.tile = building(tile.id);
  assert.equal(coversFar(tile), false);
});

test('화면이 다른 곳으로 건너뛰면 주행 속도로 치지 않는다', () => {
  const velocity = { x: 0, y: 0 };
  for (let i = 0; i < 120; i++) travelSpeed(velocity, .3, -.2, 1 / 60, 512);
  assert.ok(Math.abs(velocity.x - 18) < .1 && Math.abs(velocity.y + 12) < .1);
  travelSpeed(velocity, 223, -1703, 1 / 60, 512);
  assert.deepEqual(velocity, { x: 0, y: 0 });
});

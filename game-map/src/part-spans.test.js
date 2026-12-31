// 정본: design/RENDERING-STRATEGY-CANON.md#묶음과-단계
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cellSpans, chooseSpans, cutOut, farRoofs, homeEnd, levelFor, narrowest, packGroupSteps, packSteps, shadowPixels, spanPixels, spanSender, steps, widthOf } from './world-real/part-spans.js';
import { makeDetailRange } from './world-real/detail-range.js';
import { drain } from './world-real/steps.js';
import { oldTownSteps } from './world-real/old-town.js';
import { ownership } from './world-real/geometry.js';
import { rankTriangles } from './world-real/span-ranks.js';
import { drawRules } from './shared/draw-rules.js';
import { openStages } from './world-real/stage-pick.js';
import { mapBuffers } from './mapped/buffer-pool.js';

const material = new THREE.MeshStandardMaterial();
/** 큰 벽 상자 하나와 5cm 살 하나로 된 건물. */
function house(id, x, { size = 20, tall = 10 } = {}) {
  const geometry = mergeGeometries([new THREE.BoxGeometry(size, tall, 12).translate(x, tall / 2, 0), new THREE.BoxGeometry(.05, 1, .05).translate(x, tall + 1, 8)]);
  geometry.deleteAttribute('uv');
  geometry.userData.whole = true;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData.house = id;
  mesh.name = 'Parts model ' + id;
  return mesh;
}
/** 삼각형을 꼭짓점 좌표의 글로 적어 차례와 무관하게 견준다. */
const shapes = (position, index, from = 0, to = index.length) => {
  const list = [];
  for (let i = from; i < to; i += 3) list.push([0, 1, 2].map(k => [0, 1, 2].map(axis => position[index[i + k] * 3 + axis].toFixed(3)).join()).join(' '));
  return list.sort();
};
const spanOf = (spans, i, level = 0) => [spans.start[i], spans.start[i] + spans.sizes[i * steps + level]];
const pack = () => {
  const meshes = [house('a', 0), house('b', 200), house('c', 222)], was = meshes.map(({ geometry }) => shapes(geometry.attributes.position.array, geometry.index.array));
  return { meshes, was, packed: drain(packSteps(meshes)) };
};
function eye(x, z = 60, far = 5000) {
  const camera = new THREE.PerspectiveCamera(57, 2, .1, far);
  camera.position.set(x, 5, z); camera.lookAt(x, 5, 0); camera.updateMatrixWorld();
  return camera;
}

test('묶은 메시는 원래 삼각형을 모두 갖고, 원래 배열은 비운다', () => {
  const { meshes, was, packed } = pack(), { spans } = packed.geometry.userData;
  assert.deepEqual(shapes(packed.geometry.attributes.position.array, packed.geometry.index.array), was.flat().sort());
  assert.equal(spans.count, 2, '32m 칸이 같은 두 채는 한 구간이다');
  for (const { geometry } of meshes) assert.ok(!geometry.attributes.position.array && !geometry.index.array, '배열을 두 벌 두지 않는다');
});

test('한 칸의 건물은 바닥에서 18m를 넘는지에 따라 두 층으로 나뉘어 상자를 따로 갖는다', () => {
  const heights = (...meshes) => { const { spans, owners } = drain(packSteps(meshes)).geometry.userData; return { tops: Array.from({ length: spans.count }, (_, i) => spans.boxes[i * 6 + 4]).sort((a, b) => a - b), homes: owners.map((_, i) => spans.homes[i]) }; };
  const low = () => house('low', 200), high = () => house('high', 222, { tall: 40 }), also = () => house('also', 208, { size: 8, tall: 12 });
  const split = heights(high(), low(), also());
  assert.equal(split.tops.length, 2); assert.ok(split.tops[0] < 14 && split.tops[1] > 40, '낮은 건물의 상자는 높은 건물의 꼭대기까지 솟지 않는다');
  assert.equal(new Set(split.homes).size, 2);
  assert.equal(heights(low(), also()).tops.length, 1);
  assert.equal(heights(high()).tops.length, 1);
  // 층은 땅의 높이가 아니라 그 칸의 가장 낮은 바닥에서 잰다.
  const raised = [low(), also()].map(mesh => { mesh.geometry.translate(0, 90, 0); return mesh; });
  assert.equal(heights(...raised).tops.length, 1);
});

test('단계마다 화면에서 넓은 것부터 앞에 있고, 살은 빠져도 벽은 끝까지 남는다', () => {
  const { spans } = pack().packed.geometry.userData;
  for (let i = 0; i < spans.count; i++) for (let level = 1; level < steps; level++) assert.ok(spans.sizes[i * steps + level] <= spans.sizes[i * steps + level - 1]);
  const [, all] = spanOf(spans, 0), [start, coarse] = spanOf(spans, 0, levelFor(.3));
  assert.equal(all - start, 72);
  assert.equal(coarse - start, 36, '5cm 살의 삼각형 열둘만 빠진다');
  assert.ok(widthOf(steps - 1) < 10 && spans.sizes[steps - 1] === 36, '가장 먼 단계에도 벽과 지붕이 남는다');
});

test('건물 하나의 구간을 지우면 모든 단계에서 그 건물만 사라지고, 되돌리면 같은 삼각형이 선다', () => {
  const { was, packed } = pack(), { position } = packed.geometry.attributes, { spans, owners } = packed.geometry.userData, index = packed.geometry.index.array;
  const [, first, count] = owners.find(([id]) => id === 'b'), kept = position.array.slice(first * 3, (first + count) * 3);
  position.array.fill(0, first * 3, (first + count) * 3);
  const at = spans.start.findIndex((_, i) => i === spans.homes[owners.findIndex(([id]) => id === 'b')]);
  for (let level = 0; level < steps; level++) {
    const [from, to] = spanOf(spans, at, level);
    for (let i = from; i < to; i += 3) {
      const own = [0, 1, 2].filter(k => index[i + k] >= first && index[i + k] < first + count).length;
      assert.ok(own === 0 || own === 3, '한 삼각형이 두 건물의 꼭짓점을 나눠 쓰지 않는다');
      if (own) for (let k = 0; k < 3; k++) assert.equal(position.array[index[i + k] * 3], 0);
    }
  }
  const standing = shapes(position.array, index).filter(shape => shape !== Array(3).fill('0.000,0.000,0.000').join(' '));
  assert.deepEqual(standing, [...was[0], ...was[2]].sort());
  position.array.set(kept, first * 3);
  assert.deepEqual(shapes(position.array, index), was.flat().sort());
});

test('떼어 낸 건물은 원래 모형의 삼각형과 같다', () => {
  const { was, packed } = pack(), { owners, spans } = packed.geometry.userData;
  owners.forEach(([, first, count], i) => {
    const { geometry, triangles } = cutOut(packed, spans.homes[i], first, count);
    assert.equal(triangles, 24);
    assert.deepEqual(shapes(geometry.attributes.position.array, geometry.index.array), was[i]);
  });
});

test('시야 밖 구간과 그리는 끝 밖 구간은 보내지 않고, 멀수록 적게 보낸다', () => {
  const { packed } = pack(), { spans } = packed.geometry.userData, starts = new Int32Array(8), counts = new Int32Array(8);
  const pick = (camera, within) => { const n = chooseSpans(spans, packed.matrixWorld, camera, 520, starts, counts, within); return [n, spans.total]; };
  assert.deepEqual(pick(eye(0, 20)), [1, 72], '가까운 건물은 모두 그린다');
  assert.deepEqual(pick(eye(0, 30)), [1, 36], '5cm 살은 2.9화소보다 좁아지면 뺀다');
  assert.deepEqual(pick(eye(0, 900)), [2, 108], '살 세 개를 뺀다');
  assert.deepEqual(pick(eye(0, 900), ([west]) => west < 100), [1, 36]);
  assert.equal(chooseSpans(spans, packed.matrixWorld, eye(0, 900), 520, starts, counts, undefined, 0, undefined, 0), 1, '빼는 것이 없으면 이웃한 구간이 이어진다');
  assert.equal(spans.total, 216, '빼는 폭이 0인 데스크톱은 멀어도 모두 보낸다');
  spans.asleep = new Uint8Array(2).fill(1);
  assert.deepEqual(pick(eye(0, 30)), [0, 0]);
});

test('무리째 건너뛰어도 고르는 구간은 하나씩 볼 때와 같다', () => {
  const blocks = Array.from({ length: 400 }, (_, i) => { const mesh = house('b' + i, 0, { size: 12, tall: 8 + i * 7 % 40 }); mesh.geometry.translate((i % 20) * 40 - 400, 0, Math.floor(i / 20) * 40 - 400); return mesh; });
  const packed = drain(packSteps(blocks)), { spans } = packed.geometry.userData, one = { ...spans, flocks: undefined }, { from, to, boxes } = spans.flocks;
  assert.ok(from.length > 10 && from.length < spans.count / 4);
  for (let k = 0; k < from.length; k++) for (let i = from[k]; i < to[k]; i++) for (let axis = 0; axis < 3; axis++) assert.ok(boxes[k * 6 + axis] <= spans.boxes[i * 6 + axis] && boxes[k * 6 + axis + 3] >= spans.boxes[i * 6 + axis + 3], '무리의 상자가 구간을 모두 감싼다');
  const list = given => { const starts = new Int32Array(4096), counts = new Int32Array(4096); return (camera, within) => { const n = chooseSpans(given, packed.matrixWorld, camera, 520, starts, counts, within); return [n, given.total, ...starts.subarray(0, n), ...counts.subarray(0, n)]; }; };
  const grouped = list(spans), single = list(one);
  let less = 0;
  for (let turn = 0; turn < 24; turn++) {
    const camera = eye(0, 0, turn % 2 ? 5000 : 260), angle = turn / 24 * Math.PI * 2;
    camera.position.set(turn * 9 - 100, 6 + turn * 4, turn * 5 - 60); camera.lookAt(camera.position.x + Math.sin(angle) * 50, 0, camera.position.z + Math.cos(angle) * 50); camera.updateMatrixWorld();
    const within = turn % 3 ? ([west, north, east, south]) => Math.max(west, 0, -east) ** 2 + Math.max(north, 0, -south) ** 2 < 220 ** 2 : undefined, want = single(camera, within);
    assert.deepEqual(grouped(camera, within), want);
    if (want[1] < 400 * 72) less++;
  }
  assert.equal(less, 24, '보는 쪽마다 시야 밖이 있다');
});

test('묶은 메시의 그리기 명령 하나를 고른 구간들로 바꾸고 다른 메시는 그대로 보낸다', () => {
  const sent = [], counted = [];
  const gl = { getExtension: () => ({ multiDrawElementsWEBGL: (mode, counts, a, type, starts, b, drawn) => sent.push(['multi', drawn, counts[0], starts[0]]) }), drawElements: (mode, count) => sent.push(['one', count]) };
  const original = gl.drawElements, info = { update: count => counted.push(count) }, renderer = { getContext: () => gl, info, getRenderTarget: () => ({ height: 520 }), getDrawingBufferSize: () => ({ height: 520 }) };
  const sender = spanSender(renderer), { packed } = pack();
  sender.attach(packed);
  packed.onBeforeRender(renderer, null, eye(0, 30));
  gl.drawElements(4, 216, 5123, 0); info.update(216, 4, 1);
  packed.onAfterRender();
  gl.drawElements(4, 9, 5123, 0); info.update(9, 4, 1);
  assert.deepEqual(sent, [['multi', 1, 72, 0], ['one', 9]]);
  assert.deepEqual(counted, [72, 9]);
  sender.close();
  assert.equal(gl.drawElements, original);
});

test('거리와 가림을 스스로 가리는 묶음은 그리기 직전에 묻고, 그림자에는 카메라를 주지 않는다', () => {
  const sent = [], asked = [], gl = { getExtension: () => ({ multiDrawElementsWEBGL: (mode, counts, a, type, starts, b, drawn) => sent.push(counts.slice(0, drawn).reduce((sum, n) => sum + n, 0)) }), drawElements() {} };
  const sender = spanSender({ getContext: () => gl, info: { update() {} }, getRenderTarget: () => ({ height: 520 }) }), { packed } = pack(), { spans } = packed.geometry.userData, camera = eye(0, 900);
  spans.asleep = new Uint8Array(2);
  spans.pick = from => { asked.push(from); spans.asleep[1] = from ? 1 : 0; };
  sender.attach(packed);
  packed.onBeforeRender(null, null, camera); gl.drawElements(4, 216, 5123, 0); packed.onAfterRender();
  packed.onBeforeShadow(null, packed, null, camera); gl.drawElements(4, 216, 5123, 0); packed.onAfterShadow();
  assert.deepEqual(asked, [camera, undefined]);
  assert.equal(sent.length, 2);
  assert.ok(sent[0] > 0 && sent[0] < sent[1], `화면 ${sent[0]}, 그림자 ${sent[1]}`);
  sender.close();
});

test('그릴 구간이 없는 메시는 재질을 준비한 뒤부터 그리기를 부르지 않는다', () => {
  const seen = [], versions = new Map(), gl = { getExtension: () => null, drawElements() {} };
  const send = (camera, scene, geometry, material, object) => seen.push(object.name);
  const renderer = { getContext: () => gl, info: { update() {} }, getRenderTarget: () => ({ height: 520 }), renderBufferDirect: send, properties: { get: each => ({ __version: versions.get(each) }) } };
  const sender = spanSender(renderer), { packed } = pack(), geometry = new THREE.BoxGeometry(), crowd = new THREE.InstancedMesh(geometry, material, 4), box = new THREE.Mesh(geometry, material);
  packed.name = '묶음'; crowd.name = '무리'; box.name = '상자';
  sender.attach(packed);
  const { spans } = packed.geometry.userData;
  spans.asleep = new Uint8Array(2).fill(1);
  const draw = mesh => { mesh.onBeforeRender(renderer, null, eye(0, 30)); renderer.renderBufferDirect(null, null, mesh.geometry, material, mesh, null); mesh.onAfterRender(); };
  draw(packed);
  assert.deepEqual(seen, ['묶음'], '재질을 처음 쓰는 그림은 보낸다');
  versions.set(material, material.version);
  draw(packed); draw(box); crowd.count = 0; draw(crowd); crowd.count = 2; draw(crowd);
  geometry.setDrawRange(0, 0); draw(box);
  assert.deepEqual(seen, ['묶음', '상자', '무리']);
  spans.asleep.fill(0); draw(packed);
  assert.equal(seen.at(-1), '묶음');
  sender.close();
  assert.equal(renderer.renderBufferDirect, send);
});

test('무리를 묶어도 다른 재질과 묶지 않는 이름은 남는다', () => {
  const group = new THREE.Group(), other = new THREE.Mesh(new THREE.BoxGeometry(), material);
  other.name = 'Fortress wall';
  group.add(house('a', 0), house('b', 200), other);
  drain(packGroupSteps(group));
  assert.deepEqual(group.children.map(({ name }) => name).sort(), ['Building parts', 'Fortress wall']);
  assert.ok(group.children.find(({ name }) => name === 'Building parts').userData.houses);
});

test('그리는 순서가 다른 메시는 따로 묶고 그 순서를 지킨다', () => {
  const group = new THREE.Group(), later = [house('c', 0), house('d', 200)];
  for (const mesh of later) mesh.renderOrder = 1;
  group.add(house('a', 0), house('b', 200), ...later);
  drain(packGroupSteps(group));
  assert.deepEqual(group.children.map(({ renderOrder }) => renderOrder).sort(), [0, 1]);
});

test('땅의 칸은 원래 삼각형을 모두 갖는다', () => {
  const geometry = new THREE.PlaneGeometry(300, 300, 12, 12).rotateX(-Math.PI / 2), was = shapes(geometry.attributes.position.array, geometry.index.array), spans = cellSpans(geometry);
  assert.deepEqual(shapes(geometry.attributes.position.array, geometry.index.array), was);
  assert.equal(spans.sizes.reduce((sum, size) => sum + size, 0), geometry.index.count);
});

test('주인 없이 조각을 가로지르는 메시는 칸으로 나누고 시야 밖 칸을 보내지 않는다', () => {
  const group = new THREE.Group(), stairs = new THREE.Mesh(mergeGeometries([20, 230, 430].map(x => new THREE.BoxGeometry(4, 4, 4).translate(x, 2, 20))), material);
  stairs.name = 'Street records';
  const was = shapes(stairs.geometry.attributes.position.array, stairs.geometry.index.array);
  group.add(stairs);
  drain(packGroupSteps(group));
  const [mesh] = group.children, { spans } = mesh.geometry.userData, starts = new Int32Array(8), counts = new Int32Array(8);
  assert.equal(mesh.name, 'Street records');
  assert.deepEqual(shapes(mesh.geometry.attributes.position.array, mesh.geometry.index.array), was);
  assert.equal(spans.count, 3);
  assert.equal(chooseSpans(spans, mesh.matrixWorld, eye(20, 50), 520, starts, counts), 1);
  assert.equal(spans.total, 36);
});

/** 방향을 나눠 담은 20×10×12m 상자. 면마다 삼각형 32개, 모두 192개다. */
function wallOf(kind, cut = 4) {
  const group = new THREE.Group(), box = new THREE.BoxGeometry(20, 10, 12, cut, cut, cut).toNonIndexed().translate(30, 5, 30), mesh = new THREE.Mesh(box, material);
  mesh.name = kind;
  group.add(mesh);
  drain(packGroupSteps(group, () => kind));
  return group.children[0];
}

test('Uint16와 Uint32 벽 구간은 이어 붙인 뒤 색인 개수와 바이트 위치를 차례대로 보낸다', () => {
  const mode = 4, height = 520, starts = new Int32Array(128), counts = new Int32Array(128);
  for (const [Index, type] of [[Uint16Array, 5123], [Uint32Array, 5125]]) {
    for (const multi of [false, true]) {
      const sent = [], counted = [];
      const gl = {
        drawElements: (...args) => sent.push(args),
        getExtension: () => multi ? {
          multiDrawElementsWEBGL(mode, counts, a, type, starts, b, drawn) {
            for (let i = 0; i < drawn; i++) sent.push([mode, counts[a + i], type, starts[b + i]]);
          },
        } : null,
      };
      const info = { update: (...args) => counted.push(args) }, renderer = { getContext: () => gl, info, getRenderTarget: () => ({ height }) };
      const sender = spanSender(renderer);
      try {
        const geometry = new THREE.BufferGeometry(), mesh = new THREE.Mesh(geometry, material);
        geometry.setIndex(new THREE.BufferAttribute(new Index(18), 1));
        const box = [-2, 0, -2, 2, 8, 2];
        geometry.userData.spans = {
          count: 4, kind: 'wall', whole: true, asleep: new Uint8Array([0, 1, 0, 0]),
          boxes: new Float32Array([...box, ...box, ...box, ...box]), start: new Uint32Array([3, 6, 9, 12]),
          sizes: Uint32Array.from({ length: steps * 4 }, (_, i) => i < steps * 3 ? 3 : 6),
        };
        function send(mesh, camera, ranges) {
          const { geometry } = mesh, { spans } = geometry.userData, bytes = Index.BYTES_PER_ELEMENT;
          const n = chooseSpans(spans, mesh.matrixWorld, camera, height, starts, counts, undefined, 0, undefined, narrowest(camera));
          const picked = Array.from({ length: n }, (_, i) => [starts[i], counts[i]]);
          if (ranges) assert.deepEqual(picked, ranges);
          else assert.ok(n > 0 && spans.total < geometry.index.count && picked.some(([start]) => start > 0));
          const total = picked.reduce((sum, [, count]) => sum + count, 0);
          assert.equal(spans.total, total);
          sender.attach(mesh);
          sent.length = counted.length = 0;
          mesh.onBeforeRender(renderer, null, camera);
          gl.drawElements(mode, geometry.index.count, type, 0);
          info.update(geometry.index.count, mode, 3);
          mesh.onAfterRender();
          assert.deepEqual(sent, picked.map(([start, count]) => [mode, count, type, start * bytes]));
          assert.deepEqual(counted, [[total, mode, 1]]);
        }
        send(mesh, eye(0), [[3, 3], [9, 9]]);
        const turned = wallOf('facade 12');
        turned.geometry.setIndex(new THREE.BufferAttribute(new Index(turned.geometry.index.array), 1));
        send(turned, eye(30, 400));
      } finally {
        sender.close();
      }
    }
  }
});

test('멀리 있는 벽은 카메라를 등진 면을 빼고, 가깝거나 옥상이 내려다보이거나 삼각형이 60개보다 적으면 모두 보낸다', () => {
  const starts = new Int32Array(256), counts = new Int32Array(256), spansOf = mesh => mesh.geometry.userData.spans;
  const sent = (mesh, z, y = 5) => { const camera = eye(30, z); camera.position.y = y; camera.updateMatrixWorld(); chooseSpans(spansOf(mesh), mesh.matrixWorld, camera, 520, starts, counts, undefined, 0, undefined, 0); return spansOf(mesh).total / 3; };
  const facade = wallOf('facade 12'), closed = wallOf('tile'), small = wallOf('facade 12', 1);
  assert.equal(sent(facade, 70), 192, '60m 안은 모두 보낸다');
  assert.equal(sent(facade, 400), 160, '뒷벽 하나를 뺀다. 아랫면은 눈이 지붕보다 낮으면 남는다');
  assert.equal(sent(facade, 150, 40), 192, '옥상 안쪽이 보이는 높이에서는 빼지 않는다');
  assert.equal(sent(closed, 150, 40), 128, '닫힌 덩어리는 높이와 상관없이 뒷벽과 아랫면을 뺀다');
  assert.equal(sent(small, 400), 12, '작은 구간은 통째로 보낸다');
  const was = shapes(new THREE.BoxGeometry(20, 10, 12, 4, 4, 4).toNonIndexed().translate(30, 5, 30).attributes.position.array, Array.from({ length: 576 }, (_, i) => i));
  assert.deepEqual(shapes(facade.geometry.attributes.position.array, facade.geometry.index.array), was);
  assert.equal(spansOf(facade).sizes[0], 576, '파괴가 읽는 구간의 크기는 그대로다');
});

test('해의 그림자는 GPU가 버리는 쪽만 빼서, 어느 쪽에서 비추어도 깊이가 그대로다', () => {
  const starts = new Int32Array(4096), counts = new Int32Array(4096), ray = new THREE.Raycaster(), box = new THREE.Vector3(30, 5, 30);
  // 윗면이 없는 난간벽이 지붕 위로 선 건물이다. 해를 보는 안쪽 벽까지 그림자에 든다.
  const open = new THREE.Group(), rim = new THREE.BoxGeometry(20, 14, 12, 4, 4, 4).toNonIndexed().translate(30, 7, 30), sides = rim.attributes.position.array, kept = [];
  for (let i = 0; i < sides.length; i += 9) if (new Set([sides[i + 1], sides[i + 4], sides[i + 7]]).size > 1) kept.push(...sides.subarray(i, i + 9));
  const inner = []; for (let i = 0; i < kept.length; i += 9) inner.push(...kept.slice(i, i + 3), ...kept.slice(i + 6, i + 9), ...kept.slice(i + 3, i + 6));
  const shell = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([...kept, ...inner], 3)); shell.computeVertexNormals();
  open.add(Object.assign(new THREE.Mesh(shell, material), { name: 'facade 12' }));
  drain(packGroupSteps(open, () => 'facade 12'));
  const cases = [['외벽', wallOf('facade 12'), THREE.FrontSide, true], ['옥상이 열린 외벽', open.children[0], THREE.FrontSide, true], ['기초', wallOf('foundation'), THREE.BackSide, true], ['닫힌 덩어리의 두 면', wallOf('tile'), THREE.DoubleSide, true], ['열린 외벽의 두 면', open.children[0], THREE.DoubleSide, false]];
  for (const [name, mesh, lit, less] of cases) for (const [turn, height] of [[.3, 20], [1.4, 150], [2.9, 40], [4.4, 90]]) {
    const sun = new THREE.OrthographicCamera(-130, 130, 130, -130, 1, 600), { attributes: { position }, index, userData: { spans } } = mesh.geometry;
    sun.position.set(30 + Math.cos(turn) * 100, 5 + height, 30 + Math.sin(turn) * 100); sun.lookAt(box); sun.updateMatrixWorld();
    const drawn = chooseSpans(spans, mesh.matrixWorld, sun, 2048, starts, counts, undefined, 0, undefined, shadowPixels, undefined, undefined, undefined, false, lit), some = [];
    for (let i = 0; i < drawn; i++) some.push(...index.array.subarray(starts[i], starts[i] + counts[i]));
    assert.equal(some.length < index.count, less, `${name}: 뺀 것이 있는가`);
    const shape = list => new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', position).setIndex(list), new THREE.MeshBasicMaterial({ side: lit })), [all, picked] = [shape([...index.array]), shape(some)];
    for (let u = -.12; u < .12; u += .013) for (let v = -.1; v < .1; v += .011) {
      ray.setFromCamera(new THREE.Vector2(u, v), sun);
      const [far] = ray.intersectObject(all), [near] = ray.intersectObject(picked);
      assert.ok(Math.abs((far?.distance ?? -1) - (near?.distance ?? -1)) < 1e-6, `${name}: 해 ${turn}, ${u.toFixed(3)} ${v.toFixed(3)}`);
    }
  }
});

test('그림자는 모든 기기에서 같은 텍셀 폭으로 좁은 면을 빼고, 그리는 면은 깊이 재질에서 읽는다', () => {
  const sent = [], gl = { getExtension: () => ({ multiDrawElementsWEBGL: (mode, counts, a, type, starts, b, drawn) => sent.push(counts.slice(0, drawn).reduce((sum, n) => sum + n, 0) / 3) }), drawElements() {} };
  const sender = spanSender({ getContext: () => gl, info: { update() {} }, getRenderTarget: () => ({ height: 2048 }) }), group = new THREE.Group(), wall = wallOf('facade 12');
  group.add(wall); sender.attach(group);
  const sun = new THREE.OrthographicCamera(-130, 130, 130, -130, 1, 600);
  sun.position.set(130, 80, 60); sun.lookAt(30, 5, 30); sun.updateMatrixWorld();
  const cast = depth => { wall.onBeforeShadow(null, wall, null, sun, wall.geometry, depth, null); gl.drawElements(4, 576, 5123, 0); wall.onAfterShadow(); return sent.at(-1); };
  assert.equal(cast({ side: THREE.DoubleSide }), 192, '두 면을 그리는 외벽은 모두 보낸다');
  assert.ok(cast({ side: THREE.FrontSide }) < 192);
  assert.ok(cast({ side: THREE.BackSide }) < 192);
  assert.ok(cast({ side: THREE.FrontSide }) + cast({ side: THREE.BackSide }) >= 192 + 32, '두 쪽을 합치면 모두 들고 윗면은 두 번 든다');
  sender.close();
  // 2,048텍셀에 260m면 한 텍셀이 12.7cm다. 5cm 살은 빠지고 벽은 남는다.
  const { packed } = pack(), { spans } = packed.geometry.userData, starts = new Int32Array(256), counts = new Int32Array(256), above = eye(0, 0);
  const thin = new THREE.OrthographicCamera(-130, 130, 130, -130, 1, 900); thin.position.set(0, 300, 1); thin.lookAt(0, 0, 0); thin.updateMatrixWorld();
  const total = pixels => { chooseSpans(spans, packed.matrixWorld, thin, 2048, starts, counts, undefined, 0, undefined, pixels, undefined, undefined, undefined, false, THREE.DoubleSide); return spans.total; };
  assert.ok(total(shadowPixels) > 0 && total(shadowPixels) < total(0));
  assert.equal(narrowest(above, false), 0, '위에서 보는 데스크톱 지도의 직교 카메라는 그대로다');
});

test('위에서 내려다보는 터치 화면에서도 1km 밖 벽의 창이 남고, 거리에서 볼 때와 데스크톱의 규칙은 그대로다', () => {
  // 고치기 전에는 첫 화면의 태블릿과 휴대폰에서 창이 모두 빠져 건물이 흰 맨벽으로 보였다.
  const group = new THREE.Group(), pane = new THREE.BoxGeometry(.93, 1.95, .1), shapes = [new THREE.BoxGeometry(40, 60, 20).translate(0, 30, 0)];
  for (let i = 0; i < 20; i++) for (let k = 0; k < 14; k++) shapes.push(pane.clone().translate(i * 1.9 - 18, k * 3.9 + 5, 10.1));
  const mesh = new THREE.Mesh(mergeGeometries(shapes.map(shape => shape.toNonIndexed())), material);
  // 창틀과 유리는 벽이 아니라 건물 부품의 묶음에 든다. 벽은 좁은 면을 봉합 면으로 남긴다.
  mesh.name = 'Building parts';
  group.add(mesh);
  drain(packGroupSteps(group, () => 'Building parts'));
  const [packed] = group.children, { spans } = packed.geometry.userData, starts = new Int32Array(256), counts = new Int32Array(256);
  const camera = new THREE.PerspectiveCamera(30, 1.4, 1, 4000), above = eye(0, 0);
  camera.position.set(0, 600, 880); camera.lookAt(0, 30, 0); camera.updateMatrixWorld();
  // 태블릿의 그림은 세로 1,040화소, 휴대폰은 811화소다.
  const sent = (height, pixels) => { chooseSpans(spans, packed.matrixWorld, camera, height, starts, counts, undefined, 0, undefined, pixels); return spans.total / 3; };
  assert.equal(spanPixels, drawRules().reach.narrow);
  assert.equal(narrowest(camera, true), spanPixels);
  camera.userData.mapAerial = true;
  assert.equal(narrowest(camera, true), drawRules().reach.narrowAbove);
  assert.equal(narrowest(camera, false), 0);
  assert.equal(narrowest(above, false), 0);
  for (const height of [1040, 811]) {
    assert.ok(sent(height, narrowest(camera, true)) > 280 * 2, `${height}화소에서 창이 남는다`);
    assert.ok(sent(height, spanPixels) < 280, `${height}화소에서 거리의 규칙은 창을 모두 뺀다`);
  }
});

test('닫힌 껍질의 좁은 꺾임 면은 건물이 서 있는 동안 남고, 떨어진 좁은 살은 빠진다', () => {
  // 모서리 하나를 폭 0.2m로 비스듬히 자른 20×10×12m 건물과, 그 앞에 떨어져 선 0.2m 살 하나.
  const plan = [[0, 0], [20, 0], [20, 10], [.15, 10], [0, 9.85]], quad = (a, b, low, high) => [[a[0], low, a[1]], [b[0], low, b[1]], [b[0], high, b[1]], [a[0], low, a[1]], [b[0], high, b[1]], [a[0], high, a[1]]];
  const walls = plan.flatMap((at, i) => quad(at, plan[(i + 1) % plan.length], 0, 12)), fin = quad([4, 11], [4.2, 11], 0, 12);
  const shown = (kind, away) => {
    const group = new THREE.Group(), geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([...walls, ...fin].flat(), 3));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = kind;
    group.add(mesh);
    drain(packGroupSteps(group, () => kind));
    const [{ geometry: { userData: { spans } }, matrixWorld }] = group.children, starts = new Int32Array(64), counts = new Int32Array(64);
    chooseSpans(spans, matrixWorld, eye(10, away + 10), 663, starts, counts);
    return spans.total / 3;
  };
  for (const kind of ['facade 12', 'roof', 'tile', 'Building part walls']) assert.deepEqual([shown(kind, 20), shown(kind, 300)], [12, 10], kind);
  assert.deepEqual([shown('Building parts', 20), shown('Building parts', 300)], [12, 8], '장식이 섞인 묶음은 좁은 면을 뺀다');
});

test('방향을 나눠 담아도 가까운 건물과 그림자에서 지붕, 바닥, 벽이 빠지지 않는다', () => {
  // 고치기 전에는 60m 안에서 가는 창틀을 뺄 때 뒤에 담긴 지붕과 바닥이 모두, 벽은 4분의 1이 함께 빠졌다.
  const group = new THREE.Group();
  for (let i = 0; i < 40; i++) for (const box of [new THREE.BoxGeometry(6, .01, .01).translate(i % 8 * 7, 10.5, Math.floor(i / 8) * 9), new THREE.BoxGeometry(6, 10, 6).translate(i % 8 * 7, 5, Math.floor(i / 8) * 9)]) { const mesh = new THREE.Mesh(box.toNonIndexed(), material); mesh.name = 'facade 12'; group.add(mesh); }
  drain(packGroupSteps(group, () => 'facade 12'));
  const [mesh] = group.children, { attributes: { position }, index, userData: { spans } } = mesh.geometry, starts = new Int32Array(4096), counts = new Int32Array(4096), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const wide = camera => {
    const drawn = chooseSpans(spans, mesh.matrixWorld, camera, 1040, starts, counts, undefined, 0, undefined, 2), found = { up: 0, down: 0, side: 0, thin: 0 };
    for (let i = 0; i < drawn; i++) for (let t = starts[i]; t < starts[i] + counts[i]; t += 3) {
      a.fromBufferAttribute(position, index.array[t]); b.fromBufferAttribute(position, index.array[t + 1]); c.fromBufferAttribute(position, index.array[t + 2]);
      if (Math.min(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) < .1) { found.thin++; continue; }
      const y = b.sub(a).cross(c.sub(a)).normalize().y;
      found[y > .9 ? 'up' : y < -.9 ? 'down' : 'side']++;
    }
    return found;
  };
  const near = eye(24, 80), sun = new THREE.OrthographicCamera(-150, 150, 150, -150, 1, 500);
  near.position.y = 30; near.lookAt(24, 5, 20); near.updateMatrixWorld();
  sun.position.set(24, 200, 60); sun.lookAt(24, 0, 20); sun.updateMatrixWorld();
  for (const camera of [near, sun]) assert.deepEqual(wide(camera), { up: 80, down: 80, side: 320, thin: 0 });
});

test('먼 기와지붕은 가까운 지붕과 상자가 같고, 구간마다 둘 가운데 하나만 보낸다', t => {
  const before = { ...ownership };
  t.after(() => Object.assign(ownership, before));
  Object.assign(ownership, { on: true, id: undefined });
  const house = (id, x) => ({ id, point: [x, 0], baseY: 4, roof: 'hanok', holes: [], ring: [[x - 5, -3], [x + 5, -3], [x + 5, 3], [x - 5, 3], [x - 5, -3]] });
  const data = { structures: { buildings: [house('a', 0), house('b', 300)] }, street: { fences: [{ role: 'city_wall', path: [[-20, 40], [150, 40]] }] }, manifest: {} };
  const group = new THREE.Group(), named = name => group.children.find(mesh => mesh.name === name);
  drain(oldTownSteps(group, data, () => 2, { hallRoof: new THREE.MeshStandardMaterial(), hallTimber: material, fortress: new THREE.MeshStandardMaterial() }, new Set(), () => false));
  drain(packGroupSteps(group));
  const near = named('Tiled roofs'), far = named(farRoofs), starts = new Int32Array(256), counts = new Int32Array(256);
  const [a, b] = [near, far].map(mesh => mesh.geometry.userData.spans);
  assert.deepEqual(a.boxes, b.boxes);
  assert.deepEqual(near.geometry.userData.owners.map(([id]) => id), far.geometry.userData.owners.map(([id]) => id));
  assert.ok(b.sizes[0] * 3 < a.sizes[0]);
  assert.deepEqual([near.castShadow, far.castShadow], [true, true]);
  assert.ok(named('Fortress wall').geometry.userData.spans.count > 1);
  const sent = (spans, pixels) => { const camera = eye(150, 330); chooseSpans(spans, near.matrixWorld, camera, 520, starts, counts, undefined, 0, undefined, pixels); return spans.total; };
  assert.equal(sent(b, 0), 0, '데스크톱은 늘 가까운 지붕을 보낸다');
  assert.ok(sent(a, 0) > 0);
  assert.equal(sent(a, 2), 0, '멀면 먼 지붕만 보낸다');
  assert.ok(sent(b, 2) > 0);
  const cast = (spans, half, lit) => {
    const sun = new THREE.OrthographicCamera(-half, half, half, -half, 1, 900);
    sun.position.set(150, 400, 200); sun.lookAt(150, 0, 0); sun.updateMatrixWorld();
    chooseSpans(spans, near.matrixWorld, sun, 2048, starts, counts, undefined, 0, undefined, 2, undefined, undefined, undefined, false, lit);
    return spans.total;
  };
  assert.ok(cast(a, 400) > 0, '위에서 보는 직교 카메라에는 가까운 지붕을 보낸다');
  assert.equal(cast(b, 400), 0);
  assert.ok(cast(a, 190, THREE.DoubleSide) > 0, '한 텍셀이 22cm보다 작은 그림자에는 가까운 지붕을 보낸다');
  assert.equal(cast(b, 190, THREE.DoubleSide), 0);
  assert.equal(cast(a, 280, THREE.DoubleSide), 0, '반폭 280m부터는 먼 지붕이 그림자를 드리운다');
  assert.ok(cast(b, 280, THREE.DoubleSide) > 0);
});

test('셰이더가 높이를 정하는 먼 땅은 적어 준 높이로 거르고, 당겨 그리는 산줄기는 보는 끝보다 멀어도 보낸다', () => {
  const ground = new THREE.PlaneGeometry(9600, 9600, 40, 40).rotateX(-Math.PI / 2), spans = cellSpans(ground, 2400, [-120, 1000]), still = new THREE.Matrix4();
  const starts = new Int32Array(64), counts = new Int32Array(64), camera = eye(0, 0);
  camera.far = 2000; camera.updateProjectionMatrix();
  const sent = within => { chooseSpans(spans, still, camera, 520, starts, counts, within); return spans.total; };
  assert.ok(spans.count >= 16 && spans.count <= 25);
  assert.ok(spans.boxes[1] === -120 && spans.boxes[4] === 1000);
  const plain = sent();
  assert.ok(plain > 0 && plain < ground.index.count);
  spans.squeezed = true;
  assert.ok(sent() > plain);
  assert.equal(sent(() => false), 0);
  spans.beyond = true;
  assert.ok(sent(() => false) > plain);
});

test('묶기 둘이 번갈아 한 걸음씩 나아가도 따로 묶은 것과 같다', () => {
  // 쉬는 사이 다른 조각을 묶는다. 작업 자리를 함께 쓰던 때에는 앞 묶음의 칸과 단계가 뒤 묶음의 값으로 덮였다.
  const town = (seed, count) => {
    const at = new Float32Array(count * 9), index = new Uint32Array(count * 3);
    let roll = seed;
    const next = () => (roll = (Math.imul(roll, 1103515245) + 12345) >>> 0) / 2 ** 32;
    for (let t = 0; t < count; t++) {
      const x = next() * 400, y = next() * 60, z = next() * 400, wide = .02 + next() ** 4 * 30;
      at.set([x, y, z, x + wide, y, z, x, y + wide * next(), z + wide], t * 9);
      for (let k = 0; k < 3; k++) index[t * 3 + k] = t * 3 + k;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(at, 3));
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
  };
  const sizes = [[7, 21000], [11, 33000]], told = ({ geometry: { index, userData: { spans } } }) => [Array.from(index.array), Array.from(spans.sizes), Array.from(spans.boxes)];
  for (const facing of [false, 'closed']) {
    const alone = sizes.map(([seed, count]) => told(drain(packSteps([town(seed, count)], { facing }))));
    const runs = sizes.map(([seed, count]) => packSteps([town(seed, count)], { facing })), done = [];
    while (done.filter(Boolean).length < runs.length) for (const [i, run] of runs.entries()) if (!done[i]) { const step = run.next(); if (step.done) done[i] = told(step.value); }
    assert.deepEqual(done, alone, `방향 ${facing}`);
  }
});

test('삼각형이 많은 큰 건물은 칸으로 나뉘고, 무너질 때는 한 채가 모두 떼어진다', () => {
  const large = new THREE.BoxGeometry(200, 100, 12, 40, 30, 2).translate(100, 50, 0), small = house('b', 300), mesh = new THREE.Mesh(large, material);
  large.deleteAttribute('uv');
  large.userData.whole = true;
  mesh.userData.house = 'a'; mesh.name = 'Parts model a';
  const was = shapes(large.attributes.position.array, large.index.array), packed = drain(packSteps([mesh, small])), { spans, owners } = packed.geometry.userData;
  assert.ok(spans.count >= 8);
  const [first, count] = owners.find(([id]) => id === 'a').slice(1), home = spans.homes[owners.findIndex(([id]) => id === 'a')];
  assert.equal(homeEnd(spans, home) - home, spans.count - 1);
  const { geometry, triangles } = cutOut(packed, home, first, count);
  assert.equal(triangles, was.length);
  assert.deepEqual(shapes(geometry.attributes.position.array, geometry.index.array), was);
  const other = owners.findIndex(([id]) => id === 'b');
  assert.equal(cutOut(packed, spans.homes[other], ...owners[other].slice(1)).triangles, 24);
});

test('물가는 꼭짓점을 그대로 두고 색인만 칸으로 나눈다', () => {
  const group = new THREE.Group(), bank = new THREE.Mesh(new THREE.PlaneGeometry(300, 300, 12, 12).rotateX(-Math.PI / 2).toNonIndexed(), material), { position } = bank.geometry.attributes;
  bank.name = 'Wet banks';
  group.add(bank);
  drain(packGroupSteps(group));
  const { geometry } = group.children[0], { spans } = geometry.userData;
  assert.equal(geometry.attributes.position, position);
  assert.ok(spans.count > 9 && spans.whole);
  assert.deepEqual([...geometry.index.array].sort((a, b) => a - b), Array.from({ length: position.count }, (_, i) => i));
});

test('건물 장식은 멀어지면 좁은 띠부터 빠지고, 가까우면 모두 남는다', () => {
  const world = new THREE.Group(), trims = new THREE.Mesh(mergeGeometries([new THREE.BoxGeometry(6, 3, 1).translate(0, 2, 0), new THREE.BoxGeometry(6, .1, .1).translate(0, 9, 0)]).toNonIndexed(), material);
  trims.name = 'Building trims';
  world.add(trims);
  makeDetailRange(world, { packed: true });
  const [mesh] = world.children, { spans } = mesh.geometry.userData, starts = new Int32Array(8), counts = new Int32Array(8), sent = z => { chooseSpans(spans, mesh.matrixWorld, eye(0, z), 520, starts, counts); return spans.total; };
  assert.equal(sent(12), 72);
  assert.equal(sent(130), 36, '10cm 띠만 빠진다');
});

test('거리 물건은 메시 하나에서 칸마다 켜고 끈다', () => {
  const world = new THREE.Group(), trims = new THREE.Mesh(mergeGeometries([0, 1000].map(x => new THREE.BoxGeometry(4, 4, 4).translate(x, 2, 0))), material);
  trims.name = 'Shop trims';
  world.add(trims);
  const range = makeDetailRange(world, { packed: true });
  assert.equal(world.children.length, 1);
  const [part] = world.children, { spans } = part.geometry.userData, look = x => { const camera = eye(x); range.update(camera, new THREE.Vector3(x, 0, 0)); return [part.visible, spans.asleep.filter(Boolean).length]; };
  const plain = new THREE.Group(), whole = trims.clone(); plain.add(whole);
  makeDetailRange(plain);
  assert.equal(plain.children.reduce((sum, { geometry }) => sum + geometry.index.count, 0), part.geometry.index.count);
  assert.equal(look(0)[0], true); assert.ok(look(0)[1] > 0);
  assert.deepEqual(look(-3000), [false, spans.count]);
  assert.equal(look(1000)[0], true);
});

test('묶다가 떠나면 빌린 배열을 모두 풀로 돌려준다', t => {
  const lent = [], take = mapBuffers.array.bind(mapBuffers);
  mapBuffers.array = (...args) => { const array = take(...args); lent.push(array); return array; };
  t.after(() => { delete mapBuffers.array; });
  // 쉬는 자리마다 한 번씩 떠나 본다. 돌려준 배열은 길이가 0이 된다.
  let early = 0, late = 0;
  for (let stop = 1; ; stop++) {
    const meshes = Array.from({ length: 3 }, (_, i) => {
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(400, 40, 90, 90).toNonIndexed().translate(i * 500, 0, 0), material);
      mesh.userData.house = 'h' + i;
      return mesh;
    });
    lent.length = 0;
    const work = packSteps(meshes);
    let done = false;
    for (let i = 0; i < stop && !done; i++) done = work.next().done;
    if (done) break;
    assert.ok(lent.every(array => array.length), '묶는 중에 배열을 돌려주었다');
    lent.length ? late++ : early++;
    work.return();
    assert.ok(lent.every(array => !array.length), `${stop}번째 쉬는 자리에서 배열이 풀로 돌아오지 않았다`);
    assert.ok(meshes.every(({ geometry }) => geometry.attributes.position.array.length));
  }
  assert.ok(early >= 1 && late >= 20 && lent.length >= 4, `${early} ${late} ${lent.length}`);
});

test('다리와 철길과 담장의 그림자는 기준 눈과 상관없이 지금 눈에서 제 끝까지만 들고, 벽은 기준 눈을 따른다', () => {
  const options = { battle: true, touch: true }, rules = drawRules(options), spans = cellSpans(new THREE.BoxGeometry(4, 4, 4).translate(16, 2, 16)), still = new THREE.Matrix4(), starts = new Int32Array(8), counts = new Int32Array(8);
  const sun = new THREE.OrthographicCamera(-100, 100, 100, -100, 1, 900);
  sun.position.set(16, 300, 17); sun.lookAt(16, 0, 16); sun.updateMatrixWorld();
  /** 상자에서 `live` m 떨어진 지금 눈과 `anchored` m 떨어진 기준 눈으로 보낸 색인의 수와, 기준 눈에 적힌 여유. */
  const cast = (kind, live, anchored) => {
    openStages(eye(18 + live, 16), 663, options);
    sun.userData.eye = { x: 18 + anchored, y: 2, z: 16, room: Infinity };
    chooseSpans(spans, still, sun, 2048, starts, counts, undefined, 0, undefined, 0, undefined, undefined, rules[kind], false, THREE.DoubleSide);
    return [spans.total, sun.userData.eye.room];
  };
  for (const kind of ['bridge', 'rail', 'fence']) {
    const { m } = rules[kind].end;
    assert.deepEqual(cast(kind, m - 10, m * 2), [36, Infinity], `${kind}: 기준 눈이 멀어도 끝 안은 남는다`);
    assert.deepEqual(cast(kind, m + 10, m - 10), [0, Infinity], `${kind}: 기준 눈이 가까워도 끝 밖을 되살리지 않는다`);
  }
  const { m } = rules.wall.end;
  assert.deepEqual(cast('wall', m * 2, m + 10), [36, Infinity], '벽은 기준 눈의 여유 안이다');
  assert.deepEqual(cast('wall', m - 10, m * 2), [0, m]);
});

test('묶는 일은 꼭짓점 2만 5천 개, 늘어놓는 일은 10만 개마다 끊는다', () => {
  // 달리는 동안 조각을 지을 때 한 걸음이 길면 그 장이 늦는다. 2026-12-26 아이패드 크기에서 16.7ms를 넘긴 장이 11 → 20이었다.
  const boxes = Array.from({ length: 6000 }, (_, i) => house('h' + i, i % 40 * 20)), steps = packSteps(boxes);
  let corners = 0, count = 1;
  for (const { geometry } of boxes) corners += geometry.index?.count ?? geometry.attributes.position.count;
  while (!steps.next().done) count++;
  assert.ok(corners > 2e5 && count >= Math.floor(corners / 2.6e4) + Math.floor(corners / 1.1e5) + 2, `${corners} ${count}`);
});

test('덩어리 하나가 커도 그 안에서 쉬고, 결과는 쉬지 않을 때와 같다', () => {
  // 조각 하나의 기록물은 주인 없는 메시 하나에 삼각형이 6만 개다. 2026-12-26 에 이 하나를 통째로 묶어 37ms 를 썼다.
  const slats = Array.from({ length: 1200 }, (_, i) => new THREE.BoxGeometry(.01 + i % 9 * .04, 1, .02 + i % 5 * .1).translate(i % 90 * 10 - 440, 30, i % 13).toNonIndexed());
  const wall = new THREE.Mesh(mergeGeometries([new THREE.PlaneGeometry(900, 40, 150, 150).toNonIndexed(), ...slats]), material), corners = wall.geometry.attributes.position.count;
  const work = packSteps([wall], { wide: true });
  let count = 0, end;
  while (!(end = work.next()).done) count++;
  assert.ok(count >= corners / 1.2e4 * 3, `${count}`);
  const { index, attributes, userData: { spans } } = end.value.geometry;
  assert.equal(index.count, corners);
  assert.equal(attributes.position.count < corners, true, '같은 꼭짓점을 합치지 않았다');
  assert.equal(spans.count > 10, true);
  // 삼각형마다 남는 단계는 쉬지 않고 잰 것과 같다.
  const kept = new Uint8Array(corners / 3), all = new Uint32Array(steps + 1);
  rankTriangles(attributes.position.array, 0, attributes.position.count, index.array, 0, corners, kept);
  for (const level of kept) all[level]++;
  assert.ok(all.filter(Boolean).length > 3, all.join());
  for (let level = 0; level < steps; level++) {
    let sent = 0, want = 0;
    for (let g = 0; g < spans.count; g++) sent += spans.sizes[g * steps + level];
    for (let k = level; k < steps; k++) want += all[k] * 3;
    assert.equal(sent, want, `${level}단계`);
  }
});

test('Tiled roofs는 해석 법선으로 격자 꼭짓점을 합치고 65535 이하에서 Uint16 색인을 쓴다', t => {
  const before = { ...ownership };
  t.after(() => Object.assign(ownership, before));
  Object.assign(ownership, { on: true, id: undefined });
  const houses = Array.from({ length: 220 }, (_, i) => {
    const x = (i % 15) * 40 - 280, z = Math.floor(i / 15) * 40 - 280;
    return { id: `h${i}`, point: [x, z], baseY: 4, roof: 'hanok', holes: [], ring: [[x - 5, z - 3], [x + 5, z - 3], [x + 5, z + 3], [x - 5, z + 3], [x - 5, z - 3]] };
  });
  const group = new THREE.Group();
  drain(oldTownSteps(group, { structures: { buildings: houses }, street: { fences: [] }, manifest: {} }, () => 2, { hallRoof: new THREE.MeshStandardMaterial(), hallTimber: material, fortress: new THREE.MeshStandardMaterial() }, new Set(), () => false));
  const rawRoofVerts = group.children.filter(m => m.name === 'Tiled roofs').reduce((s, m) => s + m.geometry.attributes.position.count, 0);
  drain(packGroupSteps(group));
  const packedRoofs = group.children.filter(m => m.name === 'Tiled roofs');
  assert.equal(packedRoofs.length, 1);
  const packedRoofVerts = packedRoofs.reduce((s, m) => s + m.geometry.attributes.position.count, 0);
  assert.ok(packedRoofVerts < rawRoofVerts * .4, `expected >60% roof vertex merge: ${packedRoofVerts} vs ${rawRoofVerts}`);
  for (const mesh of packedRoofs) {
    assert.ok(mesh.geometry.index.array instanceof Uint16Array, 'welded Tiled roofs uses Uint16Array');
    assert.ok(mesh.geometry.attributes.position.count <= 65535);
    assert.equal(mesh.geometry.userData.spans.rough.far, false);
  }
});

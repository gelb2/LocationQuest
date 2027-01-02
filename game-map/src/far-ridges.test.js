import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { heightLots } from './world-real/far-ground-grid.js';
import { bounds, farRidges, pictureGeometry, ringGeometry } from './world-real/far-ridges.js';
import { ridgeGround, ridgeProfile } from './world-real/far-ridge-profile.js';
import { chooseSpans } from './world-real/part-spans.js';
import { drawRules, pictures } from './shared/draw-rules.js';
import { runner } from '../../verification/draw-rules/paint.mjs';

const { ridge } = drawRules(), { sectors, width, redo, blend } = pictures.ridge, size = 512, pitch = 75, half = size * pitch / 2;
/** 평지에 봉우리(x, z, 높이, 반지름)를 세운 높이 자료. 가운데가 원점이다. */
function plain(...peaks) {
  const heights = new Uint16Array(size * size);
  for (let row = 0; row < size; row++) for (let column = 0; column < size; column++) for (const [x, z, high, wide] of peaks) {
    const away = Math.hypot(column * pitch - half - x, row * pitch - half - z);
    if (away < wide) heights[row * size + column] = Math.max(heights[row * size + column], Math.round(high * (1 - away / wide) * 10));
  }
  return { heights, size, pitch, west: -half, north: -half, edge: 20, sink: 1.5 };
}
const eyeAt = (x, z, { y = 15, down = 0, side = [0, -1] } = {}) => {
  const camera = new THREE.PerspectiveCamera(44, 2, 1, 9500), fall = down * Math.PI / 180;
  camera.position.set(x, y, z);
  camera.lookAt(x + side[0] * Math.cos(fall), y - Math.sin(fall), z + side[1] * Math.cos(fall));
  camera.updateMatrixWorld();
  return camera;
};
const at = (x, z) => new THREE.Vector3(x, 0, z);
/** 작업 스레드를 대신해 받은 일을 적어 두고, `answer` 를 부를 때 답한다. */
function thread() {
  const given = [], worker = { postMessage: (data, moved) => given.push({ data, moved }), terminate() { worker.ended = true; } };
  worker.answer = land => { const { rows, eye, shape } = given.at(-1).data; worker.onmessage({ data: ridgeProfile(rows, land, eye, shape) }); };
  return { given, worker };
}
function opened(land, start) {
  const lots = heightLots(Float32Array.from(land.heights, value => value / 10), size);
  return farRidges(new THREE.Texture(), {}, land, lots, start);
}

test('봉우리의 방위와 거리, 기울기를 겹마다 찾는다', () => {
  const land = plain([0, -5000, 400, 1500], [12_000, 0, 700, 2500]), rows = ridgeProfile(new Float32Array(width * 2 * 4), land, [0, 15, 0], { width, bounds });
  const at = (layer, column) => rows.slice((layer * width + column) * 4, (layer * width + column) * 4 + 4);
  // 방위는 동쪽에서 남쪽으로 돈다. 북쪽은 네 번에 세 번째 자리다.
  const [north, east] = [at(0, width * 3 / 4), at(1, 0)];
  assert.ok(Math.abs(north[1] - 5000) < 60 && Math.abs(north[0] * north[1] + 15 - 398.5) < 15, `${north}`);
  assert.ok(Math.abs(east[1] - 12_000) < 120 && Math.abs(east[0] * east[1] + 15 - 698.5) < 25, `${east}`);
  assert.ok(at(0, 0)[0] < 0, '앞 겹에는 동쪽 봉우리가 없다');
  assert.equal(ridgeGround(land, half * 3, 0), -1.5, '자료 밖은 평지');
});
test('고리와 임포스터는 방위 16칸이 색인을 빈틈없이 나눠 갖는다', () => {
  for (const [geometry, triangles] of [[ringGeometry(), 20 * 384 * 2], [pictureGeometry(), 1024 * 2 * 2]]) {
    const { spans } = geometry.userData, { position } = geometry.attributes;
    assert.equal(geometry.index.count, triangles * 3);
    assert.deepEqual([...spans.start], Array.from({ length: sectors }, (_, i) => i * geometry.index.count / sectors));
    for (let sector = 0; sector < sectors; sector++) for (const i of geometry.index.array.subarray(spans.start[sector], spans.start[sector] + 60)) {
      const turn = triangles === 4096 ? position.getX(i) / width : (Math.atan2(position.getZ(i), position.getX(i)) / (Math.PI * 2) + 1) % 1;
      assert.ok(Math.abs((turn * sectors - sector - .5 + sectors * 1.5) % sectors - sectors / 2) < .501, `${sector} ${turn}`);
    }
  }
});
test('화소는 그림을 한 번만 읽고 버리는 명령이 없다', () => {
  for (const { material } of opened(plain()).meshes) {
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
    material.onBeforeCompile(shader);
    assert.doesNotMatch(shader.fragmentShader, /discard|gl_FragDepth/);
    assert.equal(shader.fragmentShader.match(/texture2D|texture\(|texelFetch|textureLod/g).length, 1);
    assert.equal(material.depthWrite, true);
  }
});
test('처음에는 바로 갖추고, 100m 움직일 때마다 작업 스레드에서 다시 구해 0.5초 섞는다', () => {
  const land = plain([0, -6000, 500, 2000]), { given, worker } = thread(), ridges = opened(land, () => worker), [ring, picture] = ridges.meshes;
  const go = (x, seconds = 1 / 60) => ridges.update(eyeAt(x, 0), at(x, 0), Math.round(x / pitch) * pitch, 0, { from: 780, seconds, battle: false });
  const shader = { uniforms: {} }; picture.material.onBeforeCompile(shader);
  const { ridgeNow, ridgeLast, ridgeFade, ridgeEyeNow } = shader.uniforms, sets = [ridgeNow.value, ridgeLast.value], buffers = sets.map(({ image }) => image.data.buffer);
  go(0);
  assert.deepEqual([ring.visible, picture.visible, ridgeFade.value, given.length], [true, true, 1, 1], '첫 장부터 서 있고 스레드에는 높이만 보냈다');
  assert.equal(given[0].data.land, land);
  go(redo - 1);
  assert.equal(given.length, 1);
  go(redo + 1);
  assert.deepEqual([given.length, given[1].moved.length], [2, 1]);
  assert.ok(buffers.includes(given[1].moved[0]), '처음에 만든 배열을 보낸다');
  go(redo * 2 + 30);
  assert.deepEqual([given.length, ridgeEyeNow.value.x], [2, 0], '답이 올 때까지는 앞의 윤곽을 쓰고 또 부르지 않는다');
  worker.answer(land);
  assert.deepEqual([ridgeEyeNow.value.x, ridgeFade.value], [redo + 1, 0]);
  go(redo * 2 + 30, blend / 2);
  assert.deepEqual([ridgeFade.value, given.length], [.5, 2], '섞는 동안에는 새로 부르지 않는다');
  go(redo * 2 + 30, blend);
  assert.deepEqual([ridgeFade.value, given.length], [1, 2]);
  go(redo * 2 + 30);
  assert.equal(given.length, 3);
  worker.answer(land);
  assert.ok(sets.every(set => set.image.data.length === width * 8 && buffers.includes(set.image.data.buffer)) && sets.includes(ridgeNow.value) && sets.includes(ridgeLast.value), '텍스처 둘과 배열 둘을 번갈아 쓴다');
  ridges.dispose();
  assert.equal(worker.ended, true);
});
test('작업 스레드가 멈추면 화면의 스레드에서 이어 구한다', t => {
  t.mock.method(console, 'warn', () => {});
  const land = plain([0, -6000, 500, 2000]), { given, worker } = thread(), ridges = opened(land, () => worker), [, picture] = ridges.meshes;
  const go = x => ridges.update(eyeAt(x, 0), at(x, 0), 0, 0, { from: 780, seconds: 1, battle: false }), shader = { uniforms: {} };
  picture.material.onBeforeCompile(shader);
  go(0); go(150);
  worker.onerror({ message: '없음' });
  go(150); go(150);
  assert.deepEqual([shader.uniforms.ridgeEyeNow.value.x, given.length, worker.ended], [150, 2, true]);
});
test('위에서 볼 때와 많이 내려다볼 때는 그리지 않는다', () => {
  const ridges = opened(plain()), seen = (down, battle, from = 780) => { ridges.update(eyeAt(0, 0, { down }), at(0, 0), 0, 0, { from, seconds: 0, battle }); return ridges.meshes.map(mesh => mesh.visible); };
  for (const battle of [false, true]) {
    const { fall } = drawRules({ battle }).ridge;
    assert.deepEqual([seen(fall - 1, battle), seen(fall + 1, battle), seen(0, battle, 0)], [[true, true], [false, false], [false, false]]);
  }
});
test('방위 칸의 상자가 눈에서 본 그 칸의 땅을 모두 가리고, 화면 밖의 칸은 보내지 않는다', () => {
  const land = plain([0, -2500, 400, 900], [900, -9000, 700, 2500]), ridges = opened(land), [ring, picture] = ridges.meshes, shader = { uniforms: {} }, still = new THREE.Matrix4(), box = new THREE.Box3(), ray = new THREE.Ray(), hit = new THREE.Vector3();
  picture.material.onBeforeCompile(shader);
  /** 눈에서 `point` 를 보는 줄이 칸의 상자를 지나는가. */
  const covers = (mesh, sector, eye, point) => {
    const { boxes } = mesh.geometry.userData.spans;
    box.min.fromArray(boxes, sector * 6).add(mesh.position).subScalar(.5); box.max.fromArray(boxes, sector * 6 + 3).add(mesh.position).addScalar(.5);
    ray.origin.copy(eye); ray.direction.copy(point).sub(eye).normalize();
    return Boolean(ray.intersectBox(box, hit));
  };
  for (const [x, z, y] of [[0, 0, 15], [1500, -750, 60], [-2250, 3000, 5], [0, -1500, 180]]) for (const side of [[0, -1], [1, 0], [-.6, .8]]) {
    const camera = eyeAt(x - side[0] * 34 + 20, z - side[1] * 34 - 30, { y, side }), target = at(x + 20, z - 30), from = 540;
    for (let i = 0; i < 2; i++) ridges.update(camera, target, x, z, { from, seconds: 1, battle: true });
    // 화면에 땅이 한 점이라도 드는 칸은 재우지 않는다.
    const { spans: rested } = ring.geometry.userData, spot = new THREE.Vector3(), shown = point => { const { x, y, z } = spot.copy(point).project(camera); return Math.abs(x) <= 1 && Math.abs(y) <= 1 && z <= 1; };
    ring.updateMatrixWorld(); rested.pick(camera);
    assert.ok(rested.asleep.some(Boolean) && !rested.asleep.every(Boolean));
    for (let sector = 0; sector < sectors; sector++) for (let turn = 0; turn <= 10; turn++) for (let away = from; away <= 4000; away = away === from ? 600 : away + 85) {
      const angle = (sector + turn / 10) / sectors * Math.PI * 2, middle = away === from ? target : ring.position, px = middle.x + Math.cos(angle) * away, pz = middle.z + Math.sin(angle) * away;
      const point = new THREE.Vector3(px, ridgeGround(land, px, pz), pz);
      assert.ok(covers(ring, sector, camera.position, point), `${x} ${z} ${sector} ${away}`);
      assert.ok(!rested.asleep[sector] || !shown(point), `재운 칸 ${sector} 의 땅이 화면에 든다`);
    }
    const { ridgeNow: { value: { image: { data } } }, ridgeEyeNow: { value: from0 } } = shader.uniforms;
    // 자료를 구한 눈에서 68m까지 비켜 서 있다. 봉우리는 지금 눈에서 본 방위의 칸에 그려진다.
    assert.ok(from0.distanceTo(camera.position) < redo);
    for (let i = 0; i < width * 2; i++) {
      const angle = i % width / width * Math.PI * 2, r = data[i * 4 + 1], peak = new THREE.Vector3(from0.x + Math.cos(angle) * r, from0.y + data[i * 4] * r, from0.z + Math.sin(angle) * r);
      const seen = Math.atan2(peak.z - camera.position.z, peak.x - camera.position.x) / (Math.PI * 2) * sectors;
      assert.ok(covers(picture, Math.floor(seen + sectors) % sectors, camera.position, peak), `${i}`);
    }
    // 가로 시야가 78°라 22.5° 칸은 다섯까지 걸리고, 고리는 눈이 가운데에서 비켜 서 하나가 더 걸릴 수 있다.
    const starts = new Int32Array(sectors), counts = new Int32Array(sectors), sent = mesh => { const { spans } = mesh.geometry.userData; mesh.updateMatrixWorld(); chooseSpans(spans, still.copy(mesh.matrixWorld), camera, 664, starts, counts, undefined, 0, undefined, 2, undefined, undefined, ridge); return spans.total / spans.sizes[0]; };
    assert.ok(sent(picture) <= 5 && sent(picture) >= 4 && sent(ring) <= 6 && sent(ring) >= 4, `${sent(ring)} ${sent(picture)}`);
  }
});
test('화면 위로 벗어난 능선은 보내지 않는다', () => {
  // 20m 높이의 들판을 31m 높이에서 내려다본다. 780m 밖의 땅은 지평선보다 0.9도 아래에 보인다.
  const land = Object.assign(plain(), { heights: new Uint16Array(size * size).fill(200) }), ridges = opened(land), [ring] = ridges.meshes, { spans } = ring.geometry.userData;
  const awake = down => { const camera = eyeAt(0, 0, { y: 31, down }); ridges.update(camera, at(0, -60), 0, 0, { from: 780, seconds: 1, battle: false }); ring.updateMatrixWorld(); spans.pick(camera); return spans.asleep.reduce((sum, asleep) => sum + !asleep, 0); };
  assert.ok(awake(22) >= 4);
  assert.deepEqual([24, 28].map(awake), [0, 0]);
  // 눈보다 낮은 땅도 상자가 가린다. 상자의 밑은 땅에서 눈높이의 여유만큼만 내려간다.
  for (let i = 0; i < sectors; i++) assert.ok(spans.boxes[i * 6 + 1] <= 18.5 && spans.boxes[i * 6 + 1] >= 18.5 - 5.5, `${spans.boxes[i * 6 + 1]}`);
});
test('꼭짓점이 모두 화면 한쪽 밖인 칸은 보내지 않고, 화면에 걸친 칸은 재우지 않는다', () => {
  const heights = new Uint16Array(size * size);
  for (let row = 0; row < size; row++) for (let column = 0; column < size; column++) {
    const cone = Math.max(0, 300 * (1 - Math.hypot(column * pitch - half - 900, row * pitch - half + 2200) / 900));
    heights[row * size + column] = Math.round((40 + 30 * Math.sin(column / 3) * Math.cos(row / 4) + cone) * 10);
  }
  const land = { heights, size, pitch, west: -half, north: -half, edge: 20, sink: 1.5 }, metres = Float32Array.from(heights, value => value / 10), corner = new THREE.Vector2(-half, -half);
  const texture = new THREE.DataTexture(metres, size, size, THREE.RedFormat, THREE.FloatType), farAim = { value: new THREE.Vector2() };
  const uniforms = { farHeights: { value: texture }, farFirst: { value: corner }, farPitch: { value: pitch }, farSize: { value: size }, farAim, farCorner: { value: corner }, farSpan: { value: size * pitch } };
  const map = new THREE.DataTexture(new Uint8Array(4), 1, 1), ridges = farRidges(map, uniforms, land, heightLots(metres, size)), [ring] = ridges.meshes, { spans } = ring.geometry.userData, { index } = ring.geometry;
  // 꼭짓점의 자리는 게임의 GLSL 로 구한다. 투영과 보기가 단위 행렬인 카메라를 주면 잘라내기 좌표가 곧 세상 좌표다.
  const flat = new THREE.Camera(), places = new Map();
  /** 줄과 눈높이, 첫 줄의 가운데가 같으면 한 번 구한 자리를 다시 쓴다. */
  function placed(key) {
    if (!places.has(key)) {
      const run = runner({ object: ring, geometry: ring.geometry, material: ring.material }, { camera: flat, scene: {} });
      places.set(key, Array.from({ length: ring.geometry.attributes.position.count }, (_, i) => new THREE.Vector3(...run.stand(0, i).clip.slice(0, 3))));
    }
    return places.get(key);
  }
  const clip = new THREE.Vector4(), seen = new THREE.Matrix4();
  /** 점이 벗어난 화면의 면(왼쪽, 오른쪽, 아래, 위, 눈의 뒤)을 비트로 적는다. */
  const beyond = point => { const { x, y, w } = clip.set(point.x, point.y, point.z, 1).applyMatrix4(seen); return (x < -w) | (x > w) << 1 | (y < -w) << 2 | (y > w) << 3 | (w <= 0) << 4; };
  let slept = 0, sent = 0;
  for (const [x, z] of [[20, -30], [1510, -760]]) for (const down of [.08, .2, .32, .42]) for (let turn = 0; turn < 90; turn++) {
    const yaw = turn / 90 * Math.PI * 2, camera = new THREE.PerspectiveCamera(44, 1440 / 663, 1, 9500), snapped = [Math.round(x / pitch) * pitch, Math.round(z / pitch) * pitch];
    camera.position.set(x - Math.cos(yaw) * 60, ridgeGround(land, x, z) + 2 + Math.sin(down) * 60, z - Math.sin(yaw) * 60);
    camera.lookAt(camera.position.x + Math.cos(yaw) * Math.cos(down), camera.position.y - Math.sin(down), camera.position.z + Math.sin(yaw) * Math.cos(down));
    camera.updateMatrixWorld();
    farAim.value.set(x, z);
    ridges.update(camera, at(x, z), ...snapped, { from: 540, seconds: 1, battle: true });
    assert.ok(ring.visible);
    ring.updateMatrixWorld(); spans.pick(camera);
    seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const sides = placed(`${x} ${z} ${Math.round(camera.position.y / 25)}`).map(beyond);
    for (let sector = 0; sector < sectors; sector++) {
      const corners = index.array.subarray(spans.start[sector], spans.start[sector] + index.count / sectors);
      if (spans.asleep[sector]) {
        slept++;
        for (let i = 0; i < corners.length; i += 3) assert.ok(sides[corners[i]] & sides[corners[i + 1]] & sides[corners[i + 2]], `재운 칸 ${sector} 의 삼각형이 화면에 걸친다: ${x} ${down} ${turn}`);
      } else {
        sent++;
        assert.ok(!corners.reduce((all, i) => all & sides[i], 31), `화면 밖의 칸 ${sector} 를 보낸다: ${x} ${down} ${turn}`);
      }
    }
  }
  assert.ok(slept && sent);
});

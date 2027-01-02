// 정본: [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 읽어야 하는 표시(걷는 길, 고른 장소)가 화면 안에서 사라지지 않는지, 새와 화면 판이 유한한 경계로 걸러지는지 본다.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { drawRules, pixelScale } from './shared/draw-rules.js';
import { drawBuildingCover } from './shared/building-cover.js';
import { towedBanner } from './ads/cloth.js';
import { adTowGeometry } from './ads/flight.js';
import { ink } from './battle/ink.js';
import { makeBeacon } from './world-real/beacon.js';
import { makeBirds } from './world-real/birds.js';
import { markStage } from './world-real/mark-stage.js';
import { makeRouteLine } from './world-real/route-line.js';
import { openStages } from './world-real/stage-pick.js';
import { seasonUniform } from './world-real/season.js';
import { setSky } from './world-real/sky-state.js';
import { makeWeather } from './world-real/weather.js';

const { mark, bird } = drawRules(), height = 663;
/** `from` 에서 `to` 를 보는 카메라. `above` 는 위에서 내려다보는 지도다. */
function eye(from, to, above = false) {
  const camera = new THREE.PerspectiveCamera(44, 1440 / height, .8, 9500);
  camera.position.set(...from);
  camera.lookAt(...to);
  camera.updateMatrixWorld();
  Object.assign(camera.userData, { mapAerial: above, mapHeight: above ? from[1] : 0 });
  openStages(camera, height, {});
  return camera;
}
const frustumOf = camera => new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
/** three.js 가 한 장에 보내는 메시. */
function sent(root, camera) {
  root.updateMatrixWorld();
  const frustum = frustumOf(camera), found = [];
  root.traverseVisible(object => {
    if (!object.isMesh && !object.isPoints && !object.isLine) return;
    assert.equal(object.frustumCulled, true, object.name);
    if (object.intersectsFrustum(frustum)) found.push(object);
  });
  return found;
}
/** 한 메시가 보내는 삼각형의 꼭짓점들. */
function* corners({ geometry }) {
  const { position } = geometry.attributes, { index, drawRange } = geometry, point = new THREE.Vector3();
  for (let i = 0; i < Math.min(drawRange.count, index.count); i++) yield [point.fromBufferAttribute(position, index.array[i]), index.array[i]];
}
/** 굽고 오르내리는 길 1.2km. */
const way = Array.from({ length: 25 }, (_, i) => [i * 50, Math.sin(i / 3) * 60]), hills = { levels: (x, z) => [Math.sin(x / 90) * 4 + Math.cos(z / 40)] };
function openLine() {
  const scene = new THREE.Scene(), line = makeRouteLine(scene, hills);
  line.show(way);
  return { scene, line };
}

// 끝은 땅에서 볼 때 카메라에서, 위에서 내려다볼 때 카메라 바로 아래 땅에서 잰다.
test('걷는 길은 어느 거리에서나 화면 안의 모든 자리에 이어져 있다', () => {
  const { scene, line } = openLine();
  for (const [name, camera] of [
    ['골목', eye([-12, 6, 10], [40, 0, 20])], ['가운데에서 뒤를 봄', eye([600, 30, 60], [500, 0, 0])],
    ['위 300m', eye([600, 300, 250], [600, 0, 0], true)], ['위 1,400m', eye([600, 1400, 500], [600, 0, 0], true)],
  ]) {
    line.follow(camera);
    const drawn = sent(scene, camera), frustum = frustumOf(camera), point = new THREE.Vector3(), { mapAerial: above } = camera.userData, end = (above ? mark.end.above : mark.end.m) * .92;
    // 앞의 띠와 건물 뒤에 비치는 띠가 저마다 화면 안의 모든 줄을 지나야 한다.
    for (const behind of [false, true]) {
      const joined = new Set();
      for (const mesh of drawn) if (mesh.userData.behind === behind) {
        const ids = [...corners(mesh)].map(([, id]) => Math.floor(id / 4));
        for (let i = 0; i < ids.length; i += 3) for (let row = Math.min(...ids.slice(i, i + 3)); row <= Math.max(...ids.slice(i, i + 3)); row++) joined.add(row);
      }
      const { position } = scene.children[0].children[0].geometry.attributes;
      let inside = 0;
      for (let row = 0; row < position.count / 4; row++) if (frustum.containsPoint(point.fromBufferAttribute(position, row * 4)) && Math.hypot(point.x - camera.position.x, above ? 0 : point.y - camera.position.y, point.z - camera.position.z) < end) { inside++; assert.ok(joined.has(row), `${name}: ${row}번째 줄이 빠졌다`); }
      assert.ok(inside > 5, `${name}: 화면에 든 줄이 ${inside}개뿐이다`);
    }
  }
  line.dispose();
});

test('걷는 길은 멀수록 적은 삼각형으로 그리고 띠의 자리는 반 화소 안에서 같다', () => {
  const { scene, line } = openLine(), counts = [];
  // 휴대폰 전투의 그림(1m 앞의 1m가 820화소)에서 폭 3.5m가 68화소와 10화소가 되는 거리는 42m와 287m다.
  const at = px => 3.5 * pixelScale(eye([0, 9, 0], [0, 0, 1]), height) / px, card = at(mark.impostor.px);
  assert.deepEqual([at(mark.lod.px[0]), card].map(Math.round), [42, 287]);
  for (const [far, most] of [[8, 0], [at(mark.lod.px[0]) + 40, .015], [card + 60, .16]]) {
    const camera = eye([600, far, -44], [600, 0, -45], true);
    // 너비는 높이에 따라 달라지므로 같은 너비로 견준다.
    camera.userData.mapHeight = 0;
    line.follow(camera);
    const drawn = sent(scene, camera).filter(({ userData }) => !userData.behind);
    assert.equal(drawn.length, 1);
    assert.equal(drawn[0].name, far > card ? 'Impostor mark route' : 'Route line');
    const kept = [...new Set([...corners(drawn[0])].map(([, id]) => Math.floor(id / 4)))].sort((a, b) => a - b), { position } = drawn[0].geometry.attributes;
    counts.push(drawn[0].geometry.drawRange.count / 3 / (kept.at(-1) - kept[0]));
    const [a, b, p] = [0, 1, 2].map(() => new THREE.Vector3()), part = new THREE.Line3(), near = new THREE.Vector3();
    for (let i = 1; i < kept.length; i++) for (let row = kept[i - 1] + 1; row < kept[i]; row++) for (const side of [0, 1]) {
      part.set(a.fromBufferAttribute(position, kept[i - 1] * 4 + side), b.fromBufferAttribute(position, kept[i] * 4 + side));
      part.closestPointToPoint(p.fromBufferAttribute(position, row * 4 + side), true, near);
      assert.ok(near.distanceTo(p) <= most + 1e-3, `${far}m: ${near.distanceTo(p)}m`);
    }
  }
  assert.equal(counts[0], 4);
  assert.ok(counts[1] < counts[0] && counts[2] < counts[1] / 2, counts.join(' '));
  line.dispose();
});

test('위에서 볼 때 길의 임포스터와 끝은 넓힌 띠의 화소와 땅에서 잰 거리로 정한다', () => {
  // 높이마다 임포스터가 시작하는 땅의 반지름(m)과 띠를 넓힌 배율. 1,400m에서는 화면 전체가 임포스터다.
  for (const [high, radius] of [[300, 620], [800, 902], [1400, 0]]) {
    const scene = new THREE.Scene(), line = makeRouteLine(scene, { levels: () => [0] }, () => height), camera = eye([0, high, 0], [900, 0, 0], true);
    camera.fov = 130; camera.updateProjectionMatrix();
    const wide = pixelScale(camera, height);
    // 옆까지 한 장에 담으려고 시야만 넓힌다. 화소는 휴대폰 전투의 그림으로 셈한다.
    const tall = 820 / wide * height, seen = makeRouteLine(scene, { levels: () => [0] }, () => tall);
    line.dispose();
    seen.show([[0, 0], [2400, 0]]); seen.follow(camera);
    const reach = name => { const xs = sent(scene, camera).filter(mesh => mesh.name === name && !mesh.userData.behind).flatMap(mesh => [...corners(mesh)].map(([, id]) => mesh.geometry.attributes.position.getX(id))); return [Math.min(...xs), Math.max(...xs)]; };
    const [first, last] = reach('Impostor mark route');
    assert.ok(Math.abs(first - radius) <= 48, `${high}m: ${first}`);
    assert.ok(Math.abs(last - mark.end.above) <= 48, `${high}m의 끝: ${last}`);
    if (radius) assert.ok(Math.abs(reach('Route line')[1] - radius) <= 48);
    seen.dispose();
  }
  // 데스크톱(1337)은 땅에서 69m와 468m다.
  const street = eye([0, 2, 0], [1, 2, 0]);
  assert.deepEqual([60, 75, 460, 475, 790, 810].map(metres => markStage(undefined, street, 1337, 3.5, metres, metres)), [0, 1, 1, 2, 2, 3]);
});

test('걷는 길의 임포스터는 가까운 모습과 같은 색으로 칠한다', () => {
  const { scene, line } = openLine(), layer = (card, behind) => scene.children[0].children.find(({ userData }) => userData.card === card && userData.behind === behind);
  const { opacity: thin } = layer(false, true).material, colors = layer(false, false).geometry.attributes.color, [rim, middle] = [0, 2].map(i => new THREE.Vector3().fromBufferAttribute(colors, i)), under = new THREE.Vector3(.2, .3, .4);
  const over = (below, color, alpha) => below.clone().lerp(color, alpha), painted = behind => {
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: '' };
    layer(true, behind).material.onBeforeCompile(shader);
    return [shader.uniforms.routeRim.value, shader.uniforms.routeCore.value].map(({ x, y, z, w }) => [new THREE.Vector3(x, y, z), w]);
  };
  // 앞: 테두리는 그대로 보이고, 가운데에는 6cm 아래에 놓인 비치는 테두리가 한 겹 덧칠된다. 뒤: 테두리 위에 가운데가 겹친다.
  const wanted = { false: [rim, over(middle, rim, thin)], true: [over(under, rim, thin), over(over(under, rim, thin), middle, thin)] };
  for (const behind of [false, true]) painted(behind).forEach(([color, alpha], i) => assert.ok(over(under, color, alpha).distanceTo(wanted[behind][i]) < 1e-6, `${behind} ${i}`));
  line.dispose();
});

test('건물 뒤의 길은 앞의 띠만 빼고, 비치는 띠는 남긴다', () => {
  const { scene, line } = openLine(), camera = eye([-60, 4, 0], [40, 2, 0]);
  const rows = () => Object.fromEntries([false, true].map(behind => [behind, sent(scene, camera).filter(({ userData }) => userData.behind === behind).reduce((sum, { geometry }) => sum + geometry.drawRange.count, 0)]));
  line.follow(camera);
  const open = rows();
  assert.ok(open.false > 0 && open.true === open.false);
  // 눈앞 30m에 선 넓은 벽 하나.
  drawBuildingCover(camera, Float64Array.of(0, -30, -300, -30, 300, -20, 90), 7);
  line.follow(camera);
  const shut = rows();
  assert.ok(shut.false < open.false / 4, `${open.false} → ${shut.false}`);
  assert.equal(shut.true, open.true);
  // 건카메라처럼 다른 눈으로 그리는 그림에서는 빼지 않는다.
  const other = eye([-60, 40, 0], [40, 2, 0]);
  openStages(camera, height, {});
  assert.ok(sent(scene, other).some(({ userData }) => !userData.behind));
  drawBuildingCover(camera, new Float64Array(0), 0);
  line.dispose();
});

test('고른 장소의 표시는 화면 안에 있으면 어느 단계든 하나는 그린다', () => {
  const scene = new THREE.Scene(), beacon = makeBeacon(scene, (x, z) => (x + z) * .02);
  beacon.show([10, 20]);
  const names = [];
  for (const [from, above] of [[[10, 12, 45], false], [[10, 60, 90], false], [[10, 500, 420], true], [[10, 1900, 900], true]]) {
    const camera = eye(from, [10, 0, 20], above);
    beacon.draw(false, camera);
    const drawn = sent(scene, camera);
    assert.ok(drawn.length, from.join());
    names.push(drawn.map(({ name }) => name).join());
    // 뒤를 보면 보내지 않는다.
    assert.equal(sent(scene, eye(from, [from[0], from[1], from[2] + 100], above)).length, 0);
  }
  assert.deepEqual(names, ['Place mark rings,Place mark shaft', 'Place mark rings,Place mark shaft', 'Place mark rings,Place mark shaft', 'Impostor mark place']);
  // 땅에서 본 끝은 표의 값이다.
  beacon.draw(false, eye([10, 30, 20 + mark.end.m * 1.2], [10, 0, 20]));
  assert.equal(scene.children[0].children.filter(({ visible }) => visible).length, 0);
  beacon.dispose();
});

test('새는 화소로 모습을 고르고 끝을 넘으면 보내지 않으며, 화면에 드는 새는 하나도 빠지지 않는다', () => {
  const group = new THREE.Group(), ring = Array.from({ length: 10 }, (_, i) => [i * 40, 0]);
  const update = makeBirds(group, { surface: { water: [{ ring }] }, elevation: { waterY: 0 } });
  const seen = new Set(), at = new THREE.Vector3(), matrix = new THREE.Matrix4();
  for (let second = 0; second < 40; second += .5) for (const [from, to] of [[[-20, 14, 0], [40, 14, 0]], [[60, 60, 90], [120, 10, 0]], [[-400, 30, 0], [0, 10, 0]]]) {
    const camera = eye(from, to), frustum = frustumOf(camera), drawn = [];
    update(second, camera, height);
    for (const mesh of sent(group, camera)) for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      drawn.push([mesh.name, at.setFromMatrixPosition(matrix).distanceTo(camera.position), mesh.geometry.attributes.which.array[i]]);
    }
    for (const [name, metres] of drawn) { seen.add(name); assert.ok(metres < bird.end.m * 1.08, `${metres}m`); }
    assert.equal(new Set(drawn.map(([, , which]) => which)).size, drawn.length, '한 마리를 두 번 보냈다');
    // 자리를 스스로 셈해 화면에 들고 끝보다 가까운 새가 모두 있는지 본다.
    for (let index = 0; index < 16; index++) {
      const x = ring.filter((_, i) => i % 2 === 0)[index % 5][0], radius = 26 + index * 7 % 34, turn = second * (3.6 / radius) + index * 1.9, side = index % 2 ? 1 : -1;
      at.set(x + Math.cos(turn) * radius * 1.5, 9 + index * 5 % 17 + Math.sin(turn * 2 + index) * 2, Math.sin(turn) * side * radius);
      if (frustum.containsPoint(at) && at.distanceTo(camera.position) < bird.end.m * .92) assert.ok(drawn.some(([, , which]) => which === index), `${second}초: ${index}번 새가 빠졌다`);
    }
  }
  assert.deepEqual([...seen].sort(), ['Herons', 'Impostor bird']);
  const sizes = group.children.map(({ geometry }) => geometry.attributes.position.count / 3);
  assert.ok(sizes[1] < sizes[0] && sizes[2] < sizes[1], sizes.join(' '));
});

test('눈과 꽃잎은 화면에 드는 것을 하나도 빠뜨리지 않고, 눈 뒤의 것은 보내지 않는다', () => {
  const kept = seasonUniform.value, wrap = (value, eyeAt) => value - eyeAt + 30 - Math.floor((value - eyeAt + 30) / 60) * 60 - 30 + eyeAt, point = new THREE.Vector3();
  // 계절마다 개수, 떨어지는 빠르기, 흔들리는 폭(weather.js 의 kinds).
  for (const [season, count, fall, drift, sky] of [[0, 176, .55, 1.1], [2, 86, .9, .9], [3, 1600, 1.1, .35], [1, 1600, 9, .05, 'rain']]) {
    seasonUniform.value = season;
    setSky(sky ?? 'clear');
    const air = makeWeather(), { geometry } = air.points, { position } = geometry.attributes, room = new THREE.Group();
    room.position.set(120, 3, -45); room.add(air.points); room.updateMatrixWorld(true);
    // 셰이더(weather.js)가 점을 놓는 자리.
    const placed = (i, from, seconds) => {
      const [px, py, pz] = [position.getX(i), position.getY(i), position.getZ(i)];
      return point.set(wrap(px * 60 + Math.sin(seconds * .7 + py * 40) * drift, from.x), wrap(py * 60 - seconds * fall * (.7 + .6 * pz), from.y), wrap(pz * 60 + Math.cos(seconds * .5 + px * 30) * drift, from.z)).add(room.position);
    };
    for (const [x, z, turn, seconds] of [[900, -300, 0, 1], [917.4, -311.2, 1.3, 7.7], [-52.1, 8.8, 2.6, 33], [3.3, 61.9, -2, 120.4]]) {
      const camera = eye([x, 40, z], [x + Math.sin(turn) * 50, 34, z + Math.cos(turn) * 50], false), from = camera.position.clone().sub(room.position);
      air.update(from, seconds);
      const frustum = frustumOf(camera);
      assert.equal(air.points.intersectsFrustum(frustum), true);
      const sent = new Set(geometry.index.array.subarray(0, geometry.drawRange.count));
      assert.equal(sent.size, geometry.drawRange.count, '같은 점을 두 번 보내지 않는다');
      for (let i = 0; i < count; i++) {
        if (frustum.containsPoint(placed(i, from, seconds))) assert.ok(sent.has(i), `${season} ${seconds}초 ${i}번`);
      }
      assert.ok(sent.size < count * .62, `${sent.size} / ${count}`);
    }
    // 0.1초 사이 다섯 장에 고개를 36도씩 돌리며 걷는다. 장마다 화면에 드는 점이 모두 있어야 눈송이가 늦게 나타나지 않는다.
    for (let shot = 0; shot < 5; shot++) {
      const seconds = 50 + shot * .1, turn = shot * Math.PI / 5, at = [30 + shot * .5, 20, -9], camera = eye(at, [at[0] + Math.sin(turn) * 50, 17, at[2] + Math.cos(turn) * 50], false), from = camera.position.clone().sub(room.position);
      air.update(from, seconds);
      const frustum = frustumOf(camera);
      air.points.intersectsFrustum(frustum);
      const sent = new Set(geometry.index.array.subarray(0, geometry.drawRange.count));
      for (let i = 0; i < count; i++) if (frustum.containsPoint(placed(i, from, seconds))) assert.ok(sent.has(i), `${season} 돌리는 ${shot}번째 장 ${i}번`);
    }
    air.update(new THREE.Vector3(5, 1500, 5), 2, true);
    air.points.intersectsFrustum(frustumOf(eye([125, 1500, -40], [125, 0, -40], true)));
    assert.equal(geometry.drawRange.count, count, '위에서 볼 때는 그림 전체에 흩어지므로 모두 보낸다');
    air.dispose();
  }
  seasonUniform.value = kept;
  setSky('clear');
});

test('비는 여름에만 따로 내리고 겨울에는 눈이며, 멈춘 화면에는 걸지 않는다', () => {
  const kept = seasonUniform.value;
  seasonUniform.value = 1;
  const air = makeWeather();
  air.update(new THREE.Vector3(), 1);
  assert.equal(air.points.visible, false);
  setSky('rain');
  air.update(new THREE.Vector3(), 2);
  assert.equal(air.points.visible, true);
  assert.equal(air.points.material.size, .34);
  air.update(new THREE.Vector3(), 0);
  assert.equal(air.points.visible, false);
  seasonUniform.value = 3;
  air.update(new THREE.Vector3(), 3);
  assert.equal(air.points.material.size, .085, '겨울에 내리는 것은 눈이다');
  assert.equal(air.points.frustumCulled, true);
  air.dispose();
  setSky('clear');
  seasonUniform.value = kept;
});

test('눈과 꽃잎, 화면을 칠하는 판, 끄는 현수막은 유한한 경계로 거른다', () => {
  const kept = seasonUniform.value;
  seasonUniform.value = 3;
  const air = makeWeather();
  for (const [from, to, above] of [[[900, 40, -300], [950, 30, -300], false], [[0, 1500, 10], [0, 0, 0], true]]) {
    const camera = eye(from, to, above);
    camera.near = above ? 12 : .8;
    camera.updateProjectionMatrix();
    air.update(camera.position, 1, above);
    assert.ok(air.points.intersectsFrustum(frustumOf(camera)) && air.points.geometry.boundingSphere.radius < 60);
  }
  air.dispose();
  seasonUniform.value = kept;
  assert.ok(ink.mesh.frustumCulled && ink.mesh.intersectsFrustum(frustumOf(new THREE.Camera())));
  const banner = towedBanner({ sheets: { value: null, rows: 1 }, size: [60, 15] });
  const spec = { speed: 60 };
  const flight = { spec, tow: adTowGeometry(spec), behind(s, out, at) { out[at] = 500 - s; out[at + 1] = 200; out[at + 2] = 0; } };
  banner.lay(flight, 5, 3);
  const { center, radius } = banner.group.children[0].geometry.boundingSphere;
  assert.ok(radius > 60 && radius < 120 && Math.abs(center.x - (500 - 5 - (flight.tow.span + 60 + 2) / 2)) < 1, `${center.x} ${radius}`);
  banner.dispose();
});

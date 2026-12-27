import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { drawBuildingCover } from './shared/building-cover.js';
import { coverChooser, coverHouseSteps } from './world-real/occlusion-houses.js';
import { drain } from './world-real/steps.js';
import { waterMirror } from './world-real/water-mirror.js';
import { staged } from './world-real/stage-paint.js';

const gl = { createQuery: () => ({}), beginQuery() {}, endQuery() {}, deleteQuery() {}, getQueryParameter: () => true };
/** 카메라는 원점의 물을 북쪽에서 내려다본다. 조각은 가운데 자리(m)와 물의 갈래로 적는다. */
function site(spots, water, broken) {
  const box = new THREE.Box3(new THREE.Vector3(-30, -1, -30), new THREE.Vector3(30, 0, 30)), wet = { box, area: 3600, level: 12 };
  const tiles = spots.map((offset, at) => ({ offset, group: { id: at, visible: true, children: [] }, river: water === 'river' && !at, waterBoxes: [wet], streams: water === 'stream' && !at ? [wet] : undefined }));
  const camera = new THREE.PerspectiveCamera(50, 1.5, 1, 4000); camera.position.set(0, 20, 60); camera.lookAt(0, 0, 0);
  const cast = () => {}, renderer = { shadowMap: { render: cast } }, drawn = [];
  const mirror = { draw(...args) {
    if (broken) throw new Error('그림 실패');
    if (renderer.skip) return;
    if (renderer.info) renderer.info.render.frame++;
    drawn.push({ shown: tiles.map(tile => tile.group.visible), y: Math.round(args[4] * 100) / 100, stream: args[6] ?? false, shadows: renderer.shadowMap.render === cast });
  } };
  const waters = waterMirror(gl, { mirror, tiles: () => tiles, reach: 2000, riverLevel: () => 2 });
  const scene = {}, mesh = { userData: { stream: water === 'stream' }, onBeforeRender() {} };
  waters.watch(mesh);
  function frame(battle = true) {
    waters.draw(renderer, scene, camera, { x: 0, z: 0 }, battle);
    if (tiles[0].group.visible) { mesh.onBeforeRender(renderer, scene, camera); mesh.onAfterRender(); }
  }
  return { tiles, drawn, renderer, cast, camera, frame };
}
const around = [[0, 0], [780, 0], [1920, 0], [1920, 1920], [0, -960]];

const far = { river: [420, 560], stream: [308, 480] };
test('거울은 끝 밖의 조각을 빼고 그린 뒤 그대로 돌려놓고, 그림자는 본 그림에 맡긴다', () => {
  for (const [water, y] of [['river', 2.07], ['stream', 12]]) for (const battle of [true, false]) {
    const end = far[water][battle ? 0 : 1], { tiles, drawn, frame } = site([[0, 0], [480 + end - 1, 0], [480 + end + 1, 0], [0, -960], [0, 60 - 480 - end - 1]], water);
    tiles[3].group.visible = false;
    frame(battle);
    assert.deepEqual(drawn, [{ shown: [true, true, false, false, false], y, stream: water === 'stream', shadows: false }], water + battle);
    assert.deepEqual(tiles.map(tile => tile.group.visible), [true, true, true, false, true]);
  }
});

test('끝 밖의 조각에서도 100m 넘게 솟은 전용 모형은 비춘다', () => {
  const { tiles, drawn, frame } = site([[0, 0], [2000, 0]], 'river'), box = (name, tall, kind) => {
    const material = new THREE.MeshStandardMaterial();
    if (kind) staged(material, kind, () => {});
    return Object.assign(new THREE.Mesh(new THREE.BoxGeometry(20, tall, 20), material), { name });
  };
  const group = tiles[1].group = new THREE.Group(), shown = [];
  group.add(box('탑', 249, 'landmark'), box('낮은 명소', 60, 'landmark'), box('높은 아파트', 120, 'wall'));
  const [tower] = group.children, push = drawn.push;
  drawn.push = row => { shown.push(group.children.filter(child => group.visible && child.visible).map(child => child.name)); return push.call(drawn, row); };
  frame();
  assert.deepEqual(shown, [['탑']]);
  assert.ok(group.children.every(child => child.visible));
  // 조각에 무엇이 떠나면 다시 찾는다.
  tower.removeFromParent();
  for (let i = 0; i < 6; i++) frame();
  assert.equal(drawn.at(-1).shown[1], false);
});

test('거울이 실패해도 조각과 그림자를 돌려놓는다', () => {
  const { tiles, renderer, cast, frame } = site(around, 'stream', true);
  assert.throws(frame, /그림 실패/);
  assert.ok(tiles.every(tile => tile.group.visible));
  assert.equal(renderer.shadowMap.render, cast);
});

test('시점이 움직이면 가까운 하천은 두 장에 한 번, 강은 매 장 거울을 그린다', () => {
  for (const [water, count] of [['stream', 5], ['river', 10]]) {
    const { camera, drawn, frame } = site(around, water);
    for (let i = 0; i < 10; i++) { camera.position.x += .1; frame(); }
    assert.equal(drawn.length, count, water);
  }
});

test('시점이 그대로면 반사 그림을 다시 쓰되 움직이는 물체를 여섯 장마다 따라간다', () => {
  for (const water of ['stream', 'river']) for (const battle of [true, false]) {
    const { drawn, frame } = site(around, water);
    for (let i = 0; i < 12; i++) frame(battle);
    assert.equal(drawn.length, 2, water);
  }
});

test('시선과 렌즈, 빛, 가까운 조각이 바뀌거나 수면이 다시 보이면 첫 차례에 거울을 그린다', () => {
  const { tiles, camera, drawn, frame } = site(around, 'stream');
  const pair = () => { frame(); frame(); };
  pair(); pair();
  assert.equal(drawn.length, 1);
  for (const change of [
    () => camera.lookAt(2, 0, 0),
    () => { camera.zoom = 1.2; camera.updateProjectionMatrix(); },
    () => { tiles[0].waterLight = {}; },
    () => { tiles[1].group.visible = false; },
    () => { tiles[0].group.children.push({}); },
    () => { tiles[0].streams[0].level += 3; },
  ]) {
    const before = drawn.length;
    change();
    pair();
    assert.equal(drawn.length, before + 1, String(change));
  }
  const before = drawn.length;
  tiles[0].group.visible = false;
  pair();
  assert.equal(drawn.length, before);
  tiles[0].group.visible = true;
  frame();
  assert.equal(drawn.length, before + 1);
});

test('거울 자체가 쉰 장은 다음 차례에 다시 그리고 GPU에 같은 수로 올라가는 높이와 렌즈는 그대로 쓴다', () => {
  const { tiles, drawn, renderer, camera, frame } = site(around, 'stream');
  renderer.info = { render: { frame: 0 } };
  renderer.skip = true;
  frame(); frame();
  assert.equal(drawn.length, 0);
  renderer.skip = false;
  frame(); frame();
  assert.equal(drawn.length, 1);
  camera.zoom += 1e-10;
  camera.updateProjectionMatrix();
  tiles[0].streams[0].level += 1e-8;
  frame(); frame();
  assert.equal(drawn.length, 1);
  camera.zoom = 1.01;
  camera.updateProjectionMatrix();
  frame();
  assert.equal(drawn.length, 2);
});

test('같은 120m 칸에서 물높이가 다르면 보고 있는 곳의 수면을 쓴다. 물 밖이면 보이는 칸을 따른다', () => {
  for (const [focus, expected] of [[11.47, 11.47], [undefined, 12], [-Infinity, 12], [100, 12]]) {
    const { tiles, drawn, frame } = site(around, 'stream');
    tiles[0].streamHeight = (x, z) => x === 0 && z === 0 ? focus : undefined;
    frame();
    assert.equal(drawn[0].y, expected);
  }
});

test('시야에 든 물이 모두 건물에 가리면 거울을 그리지 않고, 드러난 장에 바로 그린다', () => {
  for (const water of ['river', 'stream']) {
    const { camera, drawn, frame } = site(around, water), chooser = coverChooser();
    const wall = heightM => { const tile = { id: 't', offset: [0, 0], group: { visible: true }, housesGroup: { visible: true, parent: {} } }; tile.coverHouses = drain(coverHouseSteps([{ id: 'a', ring: [[-60, 60], [60, 60], [60, 72], [-60, 72], [-60, 60]], holes: [], baseY: 0, heightM, floors: 5, roof: 'flat' }], new Set(), tile.offset)); return tile; };
    const cover = tiles => { camera.updateMatrixWorld(); drawBuildingCover(camera, chooser.faces, chooser.choose(camera, tiles, () => true)); };
    const high = [wall(70)];
    camera.position.set(0, 60, 200); camera.lookAt(0, 0, 0);
    for (let i = 0; i < 8; i++) { camera.position.x += .1; cover(high); frame(); }
    assert.equal(drawn.length, 0, water);
    camera.position.x += .1; cover([]); frame();
    assert.equal(drawn.length, 1, water);
    // 드러난 칸에서 물의 화소는 몇 장 뒤에 나올 수 있다. 여섯 장에 한 번 그리는 거리에서도 그때까지 매 장 그린다.
    for (let i = 0; i < 5; i++) { camera.position.x += .1; cover([]); frame(); }
    assert.equal(drawn.length, 6, water);
  }
});

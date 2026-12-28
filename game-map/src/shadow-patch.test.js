// 정본: [그림자](../../design/RENDERING-STRATEGY-CANON.md#그림자)
import assert from 'node:assert/strict';
import test from 'node:test';
import { BoxGeometry, DepthTexture, DirectionalLight, DoubleSide, Group, InstancedMesh, LessEqualCompare, Matrix4, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, UnsignedShortType, WebGLRenderTarget } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { apart, softRenderer } from '../../verification/shadow-patch/soft-depth.mjs';
import { groups, poseTable } from './battle/cut-batch.js';
import { bindPiece, mountPieces, piece, stockPieces } from './battle/cut.js';
import { enroll, spanBox } from './battle/ruin-merged.js';
import { emptyBox, shadowPatches } from './battle/shadow-patch.js';
import { unitShadows } from './battle/shadow.js';
import { flatWhileDrawing } from './battle/shown.js';
import { sceneLifetime } from './webgl-resources.js';
import { GeometryBatch, ownership } from './world-real/geometry.js';
import { depthOnly } from './world-real/depth-target.js';
import { cellSpans, spanSender } from './world-real/part-spans.js';
import { fitShadow, shadowSteps } from './world-real/shadow-steps.js';
import { openStages } from './world-real/stage-pick.js';
import { castLayer, stillLayer } from './shared/unit-layers.js';

/** 위에서 내려다보는 해. 반폭 128m, 한 텍셀은 `256 / size` m 다. */
function sunAt(position, size) {
  const sun = new DirectionalLight();
  sun.position.set(...position);
  sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(size);
  fitShadow(sun.shadow, { left: -128, right: 128, top: 128, bottom: -128, near: 10, far: 900, bias: 0, normalBias: 0 });
  sun.shadow.updateMatrices(sun);
  return sun;
}
const above = () => sunAt([0, 400, .001], 2048), eye = new PerspectiveCamera();
const square = (x, z, half = 2) => [x - half, 0, z - half, x + half, 5, z + half];

test('사라진 것의 상자에서 사방 3텍셀 넓은 네모를 얻고, 가까운 것끼리 합쳐 0.2초 뒤에 한 장에 하나씩 내준다', () => {
  const patches = shadowPatches(above());
  patches.ask(square(0, 0));
  assert.equal(patches.take(eye), undefined, '전투의 걸음이 내주기 전에는 그리지 않는다');
  assert.equal(patches.due(1000), false);
  const { x0, y0, x1, y1 } = patches.take(eye);
  // 4m 는 32텍셀이다. 해가 아주 조금 기울어 5m 의 높이가 세로로 한 텍셀을 더한다.
  assert.deepEqual([x1 - x0, y1 - y0].map(Math.round), [38, 39]);
  assert.equal(patches.take(eye), undefined);
  patches.ask(square(0, 0)); patches.ask(square(5, 0)); patches.ask(square(60, 0));
  patches.due(1100);
  assert.equal(patches.take(eye), undefined, '앞서 내준 지 0.2초가 지나지 않았다');
  assert.equal(patches.waiting, 2, '틈이 16텍셀보다 좁은 둘은 합친다');
  patches.due(1201);
  assert.ok(patches.take(eye));
  assert.ok(patches.take(eye), '남은 네모는 다음 장에 바로 그린다');
  assert.equal(patches.take(eye), undefined);
  patches.ask(square(1000, 0));
  assert.equal(patches.waiting, 0, '지도 밖은 지울 것이 없다');
});

test('네모 하나가 지도의 8%를 넘거나, 여섯을 넘거나, 모두 더해 25%를 넘으면 지도를 다시 그린다', () => {
  const cases = { '큰 네모': [square(0, 0, 38)], '일곱': Array.from({ length: 7 }, (_, i) => square(i * 30 - 100, 0)), '넓이의 합': [[-80, -80], [0, -80], [80, -80], [-80, 60]].map(([x, z]) => square(x, z, 33)) };
  for (const [name, boxes] of Object.entries(cases)) {
    const patches = shadowPatches(above());
    for (const box of boxes) patches.ask(box);
    assert.equal(patches.due(1000), true, name);
    patches.flush();
    assert.equal(patches.due(2000), false, name);
    assert.equal(patches.take(eye), undefined, name);
  }
  const six = shadowPatches(above());
  for (let i = 0; i < 6; i++) six.ask(square(i * 30 - 100, 0));
  assert.equal(six.due(1000), false);
  assert.equal(six.waiting, 6);
});

test('지도를 나눠 그리는 동안 사라진 것은 새 지도로 갈아 끼운 뒤 한 번 더 지운다', () => {
  const sun = above(), patches = shadowPatches(sun);
  patches.ask(square(-60, 0));
  sun.userData.casting = true;
  patches.ask(square(0, 0));
  patches.due(1000);
  assert.ok(patches.take(eye)); assert.ok(patches.take(eye));
  sun.userData.casting = false;
  patches.recast();
  assert.ok(patches.take(eye));
  assert.equal(patches.take(eye), undefined);
});

test('제 자리의 그림자가 그사이 지워졌는지 되짚는다', () => {
  const patches = shadowPatches(above()), mark = patches.turns;
  assert.equal(patches.lost(square(0, 0), mark), false);
  patches.ask(square(60, 0)); patches.due(1000);
  assert.ok(patches.take(eye));
  assert.equal(patches.lost(square(0, 0), mark), false, '다른 자리의 네모다');
  assert.equal(patches.lost(square(61, 1), mark), true);
  assert.equal(patches.lost(square(61, 1), patches.turns), false, '네모를 그린 뒤의 일이다');
  patches.flush();
  assert.equal(patches.lost(square(0, 0), mark), true, '지도를 통째로 다시 그렸다');
});

/** 상자 건물과 나무판, 멈춘 잔해, 달리는 전차가 선 작은 거리. 실제 그림자 패스와 전투의 덧그리기를 소프트웨어 렌더러로 돌린다. */
function street(position) {
  const { renderer, depthOf } = softRenderer({ poseTable: () => poseTable }), size = 512, sun = sunAt(position, size), world = new Scene(), units = new Group(), camera = new PerspectiveCamera(44, 2, .8, 4000);
  sun.shadow.map = new WebGLRenderTarget(size, size);
  sun.shadow.map.depthTexture = Object.assign(new DepthTexture(size, size, UnsignedShortType), { compareFunction: LessEqualCompare });
  depthOnly(renderer, sun.shadow.map);
  spanSender(renderer);
  const shadows = unitShadows(renderer, sun, units, camera), brick = new MeshStandardMaterial(), thin = new MeshStandardMaterial({ side: DoubleSide });
  const stand = (geometry, material, x, y, z, layer) => { const mesh = new Mesh(geometry, material); mesh.position.set(x, y, z); if (layer === undefined) { mesh.castShadow = true; world.add(mesh); } else { mesh.layers.set(layer); units.add(mesh); } return mesh; };
  stand(new PlaneGeometry(256, 256).rotateX(-Math.PI / 2), thin, 0, 0, 0);
  const houses = [];
  for (let x = -3; x <= 3; x++) for (let z = -3; z <= 3; z++) houses.push(stand(new BoxGeometry(14, 12 + (x * x + z) * 1.3, 11), brick, x * 24 + z, 6, z * 21 - x));
  const trees = new InstancedMesh(new PlaneGeometry(6, 9), thin, 40), at = new Matrix4();
  trees.castShadow = true;
  for (let i = 0; i < 40; i++) trees.setMatrixAt(i, at.makeRotationY(i).setPosition(i % 8 * 24 - 84, 5, Math.floor(i / 8) * 40 - 85));
  world.add(trees);
  const rubble = stand(new BoxGeometry(17, 3, 5), brick, 11, 1.5, 8, castLayer), tank = stand(new BoxGeometry(4, 3, 7), brick, -30, 1.5, 11, castLayer);
  camera.position.set(0, 40, 60); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  let now = 0;
  const frame = () => {
    now += 25; world.updateMatrixWorld(); units.updateMatrixWorld();
    if (shadows.due(now)) renderer.shadowMap.needsUpdate = true;
    shadows.moved();
    renderer.shadowMap.render([sun], world, camera);
    return depthOf(sun.shadow.map).slice();
  };
  shadows.rest(rubble);
  renderer.shadowMap.needsUpdate = true;
  frame();
  return { renderer, units, brick, shadows, houses, trees, rubble, tank, frame, whole() { renderer.shadowMap.needsUpdate = true; return frame(); } };
}
const boxOf = ({ geometry, position: { x, y, z } }) => { geometry.computeBoundingBox(); const { min, max } = geometry.boundingBox; return [min.x + x, min.y + y, min.z + z, max.x + x, max.y + y, max.z + z]; };

for (const [name, position] of [['정오', [120, 380, 90]], ['낮은 해', [380, 90, -110]]]) test(`네모만 다시 그린 그림자 지도가 통째로 다시 그린 것과 같다: ${name}`, () => {
  const { shadows, houses, tank, rubble, frame, whole } = street(position), before = frame();
  // 잔해와 나무가 반쯤 걸친 집, 붙어 있는 두 집, 먼 집. 그사이에도 전차는 달린다.
  const gone = [houses[24], houses[25], houses[31], houses[3]];
  for (const house of gone) { house.visible = false; shadows.clear(boxOf(house)); }
  const turns = shadows.turns;
  let after;
  for (let i = 0; i < 12; i++) { tank.position.x += .3; after = frame(); }
  assert.ok(shadows.turns > turns, '네모를 다시 그렸다');
  assert.ok(apart(before, after) > 300, '집의 그림자가 지워졌다');
  assert.equal(apart(after, whole(), 0), 0);
  // 멈춘 잔해가 치워지면 그 자리도 지운다.
  rubble.visible = false;
  shadows.stir(rubble, true, boxOf(rubble));
  for (let i = 0; i < 10; i++) after = frame();
  assert.equal(apart(after, whole(), 0), 0);
  assert.equal(rubble.layers.isEnabled(stillLayer), false);
});

test('네모를 다시 그리는 장에도 네모 밖의 전차 그림자가 옛 자리에 남지 않는다', () => {
  const { shadows, houses, tank, frame, whole } = street([120, 380, 90]);
  houses[24].visible = false;
  shadows.clear(boxOf(houses[24]));
  tank.position.set(-70, 1.5, -60);
  const turns = shadows.turns, after = frame();
  assert.equal(shadows.turns, turns + 1);
  assert.equal(apart(after, whole(), 0), 0);
});

/** 눈에서 멀어지는 쪽으로 벽이 늘어선 거리. 벽의 끝(308m, 여유까지 331m)이 해의 지도를 가로지른다. 지도는 게임처럼 나눠 그리기(shadow-steps.js)와 전투의 덧그리기를 모두 거친다. `fights` 가 거짓이면 전투의 덧그리기를 뺀다. `start` 는 처음 굽는 눈의 x 다.
 * `sent` 는 그 장에 그림자 지도로 나간 [물체, 구간들]이다. */
function avenue({ fights = true, start = -250 } = {}) {
  const sent = [], { renderer, depthOf } = softRenderer({ note: ({ object, ranges }) => sent.push([object, ranges]) }), size = 512, sun = sunAt([0, 400, .001], size), world = new Scene(), camera = new PerspectiveCamera(44, 2, .8, 4000);
  const make = texels => { const map = new WebGLRenderTarget(texels, texels); map.depthTexture = Object.assign(new DepthTexture(texels, texels, UnsignedShortType), { compareFunction: LessEqualCompare }); depthOnly(renderer, map); return map; };
  sun.shadow.map = make(size);
  const boxes = [];
  for (let x = 40; x <= 120; x += 10) for (let z = -60; z <= 60; z += 30) boxes.push(new BoxGeometry(8, 10, 8).translate(x, 5, z));
  const walls = new Mesh(mergeGeometries(boxes), new MeshStandardMaterial());
  walls.geometry.userData.spans = Object.assign(cellSpans(walls.geometry), { kind: 'wall' });
  walls.castShadow = true;
  world.add(walls);
  spanSender(renderer).attach(walls);
  const towers = [0, 30].map(z => { const tower = new Mesh(new BoxGeometry(12, 30, 12), new MeshStandardMaterial()); tower.position.set(105, 15, z); tower.castShadow = true; world.add(tower); return tower; });
  const steps = shadowSteps(renderer, world, sun, 2, make), shadows = fights ? unitShadows(renderer, sun, new Group(), camera) : { due: () => false, moved() {}, dispose() {} };
  let now = 0;
  const frame = x => {
    now += 25; sent.length = 0;
    camera.position.set(x, 20, 0); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(); world.updateMatrixWorld();
    openStages(camera, 663, { battle: true, touch: true });
    if (shadows.due(now)) { steps.stop(); renderer.shadowMap.needsUpdate = true; }
    steps.next(); shadows.moved();
    renderer.shadowMap.render([sun], world, camera);
    return depthOf(sun.shadow.map).slice();
  };
  const whole = x => { steps.stop(); renderer.shadowMap.needsUpdate = true; return frame(x); };
  whole(start);
  /** 이 장에 나간 벽의 삼각형 번호. */
  const wallsSent = () => sent.filter(([object]) => object === walls).flatMap(([, ranges]) => ranges).flatMap(([from, count]) => Array.from({ length: count / 3 }, (_, i) => from / 3 + i)).sort((a, b) => a - b);
  return { sun, renderer, world, walls, sent, wallsSent, shadows, towers, frame, whole,
    /** 지금 자리의 지도를 네 조각으로 나눠 굽기 시작한다. */
    begin() { steps.start(sun.position, { left: -128, right: 128, top: 128, bottom: -128, near: 10, far: 900, bias: 0, normalBias: 0 }); },
    close() { shadows.dispose(); steps.dispose(); },
    fell(tower) { tower.visible = false; shadows.clear(boxOf(tower)); }, eye: () => sun.shadow.camera.userData.eye };
}

test('눈이 움직인 뒤에 네모만 다시 그려도, 지도를 구운 눈에서 끝을 재어 통째로 그린 것과 같다', () => {
  const { sun, shadows, towers, frame, whole, fell, eye } = avenue(), before = frame(-250), { turns } = shadows;
  // 16m 옮기면 앞서 끝 밖이던 칸이 지금 눈에서는 여유 안에 든다. 네모가 그 칸을 새로 담으면 네모 안팎이 어긋난다.
  fell(towers[0]);
  let after;
  for (let i = 0; i < 12; i++) after = frame(-234);
  assert.ok(shadows.turns > turns && apart(before, after) > 100, '네모를 다시 그렸다');
  assert.deepEqual([eye().x, sun.userData.stepped], [-250, undefined]);
  assert.equal(apart(after, whole(-234), 0), 0);
  // 여유를 넘어 옮기면 기준 눈은 두고, 그 장에 끝 안에 든 벽의 그림자가 선다.
  const moved = frame(-200);
  assert.deepEqual([eye().x, eye().count, sun.userData.stepped], [-250, 1, undefined]);
  assert.ok(apart(after, moved) > 100, '끝 안에 든 벽이 그림자를 드리운다');
  assert.equal(apart(moved, whole(-200), 0), 0);
  // 덧붙인 칸에 걸친 네모도 같은 칸으로 다시 그린다. 눈이 되돌아가 있어도 같다.
  const again = shadows.turns;
  fell(towers[1]);
  for (let i = 0; i < 12; i++) after = frame(-250);
  assert.ok(shadows.turns > again && apart(moved, after) > 100, '네모를 다시 그렸다');
  assert.equal(apart(after, whole(-250), 0), 0);
  assert.equal(eye().count, 1);
});

for (const fights of [true, false]) test(`여유를 넘은 장에는 새로 든 칸만 덧붙이고, 처음부터 그 눈으로 구운 지도와 같다: ${fights ? '전투' : '탐색'}`, () => {
  const { walls, sent, wallsSent, frame, whole, eye } = avenue({ fights }), first = wallsSent(), near = avenue({ fights, start: -200 }).frame(-200);
  assert.ok(first.length > 0);
  const moved = frame(-200), added = wallsSent();
  assert.ok(sent.every(([object]) => object === walls), '탑은 다시 그리지 않는다');
  assert.ok(added.length > 0 && added.every(triangle => !first.includes(triangle)), '앞서 그린 칸은 다시 보내지 않는다');
  assert.equal(apart(moved, near, 0), 0);
  // 오가는 동안에는 아무것도 보내지 않고 지도도 그대로다.
  for (const x of [-230, -250, -215, -200]) { assert.equal(apart(frame(x), moved, 0), 0); assert.equal(sent.length, 0, `${x}m`); }
  assert.equal(eye().count, 1);
  whole(-200);
  assert.deepEqual(wallsSent(), [...first, ...added].sort((a, b) => a - b), '통째로 구워도 같은 칸이다');
});

test('네 조각을 굽는 동안 눈이 다가가고 탑이 부서져도, 갈아 끼운 장부터 빠진 벽이 없고 부서진 것이 남지 않는다', () => {
  const { sun, towers, begin, frame, whole, fell, eye, wallsSent } = avenue(), near = avenue({ start: -200 }).frame(-200);
  begin();
  frame(-250); frame(-240);
  assert.equal(sun.userData.casting, true);
  assert.equal(apart(frame(-200), near, 0), 0, '굽는 동안에도 쓰고 있는 지도에 덧붙인다');
  const swapped = frame(-200);
  assert.deepEqual([sun.userData.casting, sun.userData.stepped, eye().x, eye().count], [false, 1, -250, 1]);
  assert.ok(wallsSent().length > 0);
  assert.equal(apart(swapped, near), 0, '갈아 끼운 장에 바로 맞춘다');
  begin();
  frame(-200); fell(towers[1]);
  let after;
  for (let i = 0; i < 14; i++) after = frame(-200);
  assert.deepEqual([sun.userData.casting, sun.userData.stepped, eye().x, eye().count], [false, 2, -200, 0], '새 지도는 더한 눈을 비운다');
  assert.equal(apart(after, whole(-200)), 0);
});

test('빠진 조각의 메시는 덧붙이지 않고, 다시 들어온 조각은 통째로 구울 때 더한 눈의 칸까지 드리운다', () => {
  const { world, walls, sent, wallsSent, frame, whole, eye } = avenue();
  world.remove(walls);
  frame(-200);
  assert.deepEqual([sent.length, eye().count, eye().room], [0, 1, Infinity]);
  world.add(walls);
  const back = whole(-250);
  assert.equal(new Set(wallsSent()).size, walls.geometry.index.count / 3);
  assert.equal(apart(back, avenue({ start: -200 }).frame(-200), 0), 0);
});

for (const fights of [true, false]) for (const [when, hook] of [['그리기 전', 'onBeforeShadow'], ['칸을 그린 뒤', 'onAfterShadow']]) test(`덧붙이다 ${when}에 실패하면 상태를 되돌리고, 눈이 나아가든 되돌아가든 다음 장의 지도가 맞다: ${fights ? '전투' : '탐색'}`, () => {
  for (const x of [-200, -250]) {
    const { renderer, sun, world, walls, frame, eye } = avenue({ fights }), onto = sun.userData.still ?? sun.shadow.map, screen = new WebGLRenderTarget(8, 8), own = walls[hook], { room } = eye(), { parent } = walls;
    assert.equal(Boolean(sun.userData.still), fights);
    renderer.setRenderTarget(screen); onto.scissor.set(3, 4, 5, 6);
    walls[hook] = (...given) => { own.apply(walls, given); throw new Error('그리기 실패'); };
    assert.throws(() => frame(-200), /그리기 실패/);
    assert.equal(renderer.getRenderTarget(), screen);
    assert.deepEqual([eye().count, eye().room, eye().adding, renderer.shadowMap.autoUpdate, renderer.shadowMap.needsUpdate, onto.scissorTest, onto.scissor.toArray(), walls.parent === parent && world.children.includes(walls)], [0, room, false, false, true, false, [3, 4, 5, 6], true]);
    walls[hook] = own;
    assert.equal(apart(frame(x), avenue({ fights, start: x }).frame(x), 0), 0);
    assert.equal(renderer.shadowMap.needsUpdate, false);
  }
});

test('덧붙인 뒤에도 타깃의 가위가 그대로이고, 해를 복제해도 메시의 목록을 옮기지 않으며, 갈아 끼우거나 닫으면 목록을 놓는다', () => {
  const { sun, walls, begin, frame, close, eye } = avenue(), { still } = sun.userData, first = eye();
  assert.deepEqual(first.meshes, [walls]);
  walls.toJSON = () => { throw new Error('메시를 JSON 으로 옮겼다'); };
  const copy = sun.shadow.camera.clone();
  assert.deepEqual([copy.userData.eye.x, copy.userData.eye.meshes], [-250, undefined]);
  still.scissor.set(3, 4, 5, 6);
  frame(-200);
  assert.deepEqual([first.count, still.scissor.toArray(), still.scissorTest], [1, [3, 4, 5, 6], false]);
  begin();
  for (let i = 0; i < 4; i++) frame(-250);
  const second = eye();
  assert.ok(second !== first && first.meshes.length === 0 && second.meshes[0] === walls);
  close();
  assert.deepEqual([second.meshes.length, sun.shadow.camera.userData.eye, sun.userData.still], [0, undefined, undefined]);
});

test('묶은 조각의 그림자는 표에 적힌 자리에 지고, 표의 자리나 칸 번호가 어긋나면 달라진다', t => {
  const { units, brick, frame } = street([120, 380, 90]), list = flatWhileDrawing(units), lifetime = sceneLifetime(), box = new BoxGeometry(9, 3, 6).toNonIndexed(), { position, normal, uv } = box.attributes;
  /** 한 장. `spoil` 은 자리를 표에 적은 뒤, 그리기 앞에서 부른다. */
  const shot = spoil => { list.begin(); try { spoil?.(); return frame(); } finally { list.end(); } };
  t.after(() => lifetime.close());
  stockPieces();
  mountPieces(units, lifetime, brick, () => {}, [[[brick], groups.ruin, ['wall', 'plain']]]);
  const bare = shot(), part = { count: position.count, position: position.array, normal: normal.array, uv: uv.array };
  // 집보다 높이 뜬 조각 셋. 벽 둘은 칸 번호가 이웃하고, 셋째는 첫 칸 번호가 0이 아닌 종류다.
  const cuts = [['wall', -14, 52, 6], ['wall', 9, 57, -11], ['plain', 21, 49, 17]].map(([kind, ...at], i) => {
    const carrier = new Group(), mesh = piece(part, brick, [0, 0, 0], true, kind);
    carrier.position.set(...at); carrier.rotation.set(.3 + i, .7 * i, .2); units.add(carrier);
    bindPiece(mesh, carrier, {});
    return { mesh, carrier };
  });
  const packed = shot();
  assert.ok(cuts.every(({ mesh }) => mesh.grouped), '셋 모두 묶음이 그린다');
  assert.ok(apart(bare, packed) > 300, '조각의 그림자가 진다');
  // 같은 도형을 같은 자리에 하나씩 세운 것과 견준다. 표를 거치지 않으므로 표를 잘못 읽으면 여기서 달라진다.
  const alone = cuts.map(({ mesh, carrier }) => { const own = new Mesh(box, brick); mesh.visible = false; own.applyMatrix4(carrier.matrixWorld); own.layers.set(castLayer); units.add(own); return own; });
  const single = shot(), away = map => apart(map, single);
  assert.ok(away(bare) > 300);
  assert.ok(away(packed) <= 4, `묶은 것과 하나씩 세운 것이 ${away(packed)}텍셀 다르다`);
  for (const own of alone) own.visible = false;
  for (const { mesh } of cuts) mesh.visible = true;
  for (const { mesh: { geometry: { userData: { kind }, drawRange: { start } } }, carrier } of cuts) {
    const shade = units.children.find(({ sheaves, geometry, userData }) => sheaves && userData.shadowOnly && geometry.userData.kind === kind), { spans } = shade.geometry.userData, line = spans.start.indexOf(start);
    // 표에 3m 옆의 자리가 적힌 것. 어긋난 자리도 게임의 함수로 적는다.
    const shader = { uniforms: {}, vertexShader: 'void main() {' }, moved = poseTable(1), matrix = carrier.matrixWorld.clone();
    matrix.elements[12] += 3; moved.write(0, matrix.elements);
    shade.material.onBeforeCompile(shader);
    assert.ok(away(shot(() => shader.uniforms.piecePose.value.image.data.set(moved.data, (spans.first + line) * moved.data.length))) > 50, `${kind}: 표의 자리가 어긋난 것을 잡지 못한다`);
    // 이웃한 칸의 자리를 읽은 것.
    assert.ok(away(shot(() => { spans.first++; })) > 50, `${kind}: 칸 번호가 어긋난 것을 잡지 못한다`);
    spans.first--;
    assert.ok(away(shot()) <= 4, '되돌리면 다시 같다');
  }
});

test('묶음은 주인마다의 상자를 적어 두어, 좌표를 GPU에만 둔 뒤에도 그 건물의 자리를 안다', () => {
  const batch = new GeometryBatch(), group = new Group(), tile = {}, roof = (x, y) => batch.triangle([x, y, 0], [x + 2, y, 0], [x, y, 3]);
  ownership.on = true;
  try {
    ownership.id = 'a'; roof(0, 5); roof(4, 9);
    ownership.id = 'b'; roof(20, 1);
    group.add(batch.mesh(new MeshStandardMaterial(), { cast: true }));
  } finally { ownership.on = false; ownership.id = undefined; }
  const [mesh] = group.children;
  mesh.position.set(100, 0, 0); group.updateMatrixWorld();
  enroll(tile, group);
  mesh.geometry.attributes.position.resting = true;
  assert.deepEqual([...spanBox(emptyBox(new Float64Array(6)), tile, 'a')], [100, 5, 0, 106, 9, 3]);
  assert.deepEqual([...spanBox(emptyBox(new Float64Array(6)), tile, 'b')], [120, 1, 0, 122, 1, 3]);
});

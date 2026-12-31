import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import * as THREE from 'three';
import { flatWhileDrawing } from './battle/shown.js';
import { copyOf, levelsOf } from './battle/unit-copy.js';
import { castLayer } from './shared/unit-layers.js';
import { streetCards } from './world-real/detail-range.js';
import { box, streetBoxes } from './world-real/detail-range/boxes.js';
import { neverCovers } from './world-real/stage-paint.js';

// 게임의 장면 대신 물체 몇 개만 둔다. 끄고 켜는 코드는 게임의 코드를 고치지 않으므로, 끼어든 것을 모두 되돌리는지를 본다.
const group = () => new THREE.Group(), world = globalThis.switchWorld = {
  enemies: [{ alive: true }, { alive: false }], enemySharedMuzzleLight: { intensity: 0 }, crushedWrecks: [], enemyGroup: group(), fcsLinesGroup: group(),
  muzzleFlashes: [{ light: { intensity: 3 } }], shtoraLight: { intensity: 1 }, tankRoot: group(), batches: { sync() {} }, sprites: { sync() {} }, scene: group(), camera: new THREE.PerspectiveCamera(), ink: { mesh: {} },
  field: { puff: () => 'puff', flame: () => 'flame', muzzle: () => world.field.puff(0, 0, 0), refreshRoads: () => 'road', status: () => 'status' },
};
world.drawn = flatWhileDrawing(world.scene);
const stubs = { '/enemies/assets.js': ['enemies', 'enemySharedMuzzleLight', 'crushedWrecks', 'enemyGroup', 'fcsLinesGroup', 'applyScorchedWreckMaterials'], '/units/index.js': ['fleet'], '/escort/mesh.js': ['escortMoves'], '/tank/hull.js': ['muzzleFlashes', 'shtoraLight', 'tankRoot'], '/battle/scene.js': ['batches', 'sprites', 'drawn', 'scene', 'camera'], '/battle/ink.js': ['ink'], '/field/hook.js': ['field'] };
const hook = registerHooks({
  resolve(id, context, next) {
    const end = context.parentURL?.includes('/cheat/gate/') && Object.keys(stubs).find(each => id.endsWith(each));
    return end ? { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(stubs[end].map(name => `export const ${name} = globalThis.switchWorld.${name};`).join('')) } : next(id, context);
  },
  // 묶는 도구만 아는 부르기를 빈 표로 바꾼다. 먼 화소 칠이 없는 판(h5)과 같다.
  load(url, context, next) { const found = next(url, context); return url.endsWith('/gate/acts.js') ? { ...found, source: String(found.source).replace(/import\.meta\.glob\([^)]*\)/, '({})') } : found; },
});
const { openSwitches } = await import('./cheat/gate/switches.js').finally(() => hook.deregister());

const { scene, drawn, field, enemies } = world, map = new THREE.Scene(), camera = { userData: {} };
map.add(scene); scene.add(world.enemyGroup, world.tankRoot, world.fcsLinesGroup);
function mesh(name, parent, material = new THREE.MeshStandardMaterial()) {
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3).setUsage(THREE.DynamicDrawUsage)), made = new THREE.Mesh(geometry, material);
  made.name = name; parent.add(made);
  return made;
}
const dust = mesh('Battle dust', scene), flak = mesh('Battle flak', scene), foe = mesh('', world.enemyGroup.add(group()).children[0]), words = mesh('Road words', map), wall = mesh('', map);
wall.userData.part = 'facade';

/** 새 창구 하나. `sent` 는 그리기 명령을 받은 물체와 재질이다. */
function opened(t) {
  const sent = [], closing = [], box = { value: true }, shadows = [];
  const renderer = { properties: { get: material => ({ uniforms: material === wall.material ? { coverOn: box } : {} }) }, shadowMap: { needsUpdate: false }, info: { render: { calls: 0 } }, getRenderTarget: () => null, render() {}, renderBufferDirect: (_camera, _scene, _geometry, material, object) => { sent.push([object.name || object.userData.part, material.name]); } };
  const battle = { view: { coverCell: () => [] }, picture() {} }, plain = { ...renderer, begin: drawn.begin, picture: battle.picture, cell: battle.view.coverCell, field: { ...field } };
  const { switches } = openSwitches({ battle, renderer, navigation: { draw() {} }, lifetime: { defer: work => closing.push(work) }, shadows: on => shadows.push(on), unitShade: { rest: ({ name }) => shadows.push('rest ' + name), stir: ({ name }) => shadows.push('stir ' + name) } });
  t.after(() => closing.forEach(work => work()));
  const send = object => renderer.renderBufferDirect(camera, map, object.geometry, object.material, object, null);
  /** 한 장의 그릴 목록에 든 이름. */
  const listed = () => { drawn.begin(); const names = scene.children.map(({ name }) => name); drawn.end(); return names; };
  return { sent, box, shadows, renderer, battle, plain, switches, send, listed };
}

test('전투의 물체는 끈 동안만 그릴 목록에서 빠지고, 다시 켜면 밀린 버퍼를 통째로 올린다', t => {
  const { switches, listed } = opened(t), live = switches.open(), { version } = dust.geometry.attributes.position;
  assert.ok(listed().includes('Battle dust'));
  live.counts();
  live.set(['effects.dust']);
  assert.deepEqual([listed().includes('Battle dust'), listed().includes('Battle flak')], [false, true]);
  assert.deepEqual(live.counts().hide, { dust: 1 }, '한 장에 빠진 수');
  assert.equal(dust.visible, true, '물체의 값은 건드리지 않음');
  live.set([]);
  assert.ok(listed().includes('Battle dust'));
  assert.ok(dust.geometry.attributes.position.version > version);
  assert.equal(flak.geometry.attributes.position.version, 0, '끄지 않은 것은 다시 올리지 않음');
});
test('스위치를 연 뒤에 생겨 먼저 그려진 물체도 끈다', t => {
  const { switches, listed, send, sent } = opened(t), live = switches.open(), late = mesh('Battle grit', scene);
  t.after(() => late.removeFromParent());
  send(late);
  assert.equal(sent.length, 1);
  live.set(['effects.grit']);
  assert.equal(listed().includes('Battle grit'), false);
});
test('부품을 합친 메쉬는 이름이 같아도 붙어 있는 유닛으로 가른다', t => {
  const fused = parent => { const made = mesh('Fused', parent); made.material.name = 'Fused steel'; t.after(() => made.removeFromParent()); return made; };
  const escort = scene.children.find(({ name }) => name === 'Battle escorts') ?? group(), whole = world.enemyGroup.add(group()).children.at(-1), burnt = world.enemyGroup.add(group()).children.at(-1);
  escort.name = 'Battle escorts'; scene.add(escort);
  fused(whole); fused(burnt); fused(world.tankRoot); fused(escort);
  world.crushedWrecks.push({ root: burnt });
  t.after(() => { world.crushedWrecks.length = 0; for (const each of [escort, whole, burnt]) each.removeFromParent(); });
  const { switches } = opened(t), live = switches.open();
  drawn.begin(); drawn.end(); live.counts();
  const without = id => { live.set([id]); drawn.begin(); drawn.end(); const { hide } = live.counts(); live.set([]); return hide; };
  assert.equal(without('enemies.foes').enemies, 2, '이름 없는 적 하나와 합친 적 하나');
  assert.equal(without('enemies.wrecks').wrecks, 1);
  assert.equal(without('escort.draw').escorts, 1);
});
test('적과 부서진 적을 가른다', t => {
  const { switches, listed } = opened(t), live = switches.open(), all = listed().length;
  live.set(['enemies.foes']);
  assert.equal(listed().length, all - 1);
  world.crushedWrecks.push({ root: foe.parent });
  t.after(() => { world.crushedWrecks.length = 0; });
  assert.equal(listed().length, all, '부서진 뒤에는 적이 아님');
  live.set(['enemies.wrecks']);
  assert.equal(listed().length, all - 1);
});
test('지도의 물체는 그리기 명령을 보내지 않고, 한 가지 색으로만 칠할 수도 있다. 구워 두는 그림자는 거르지 않는다', t => {
  const { switches, sent, send, renderer } = opened(t), live = switches.open();
  live.set(['ground.words']); send(words);
  assert.deepEqual(sent, []);
  renderer.renderBufferDirect(camera, null, words.geometry, new THREE.MeshDepthMaterial({ name: '그늘' }), words, null);
  assert.deepEqual(sent.splice(0), [['Road words', '그늘']]);
  live.set(['cheap.walls']); send(wall); send(words);
  assert.deepEqual(sent.splice(0), [['facade', 'lq-cheat plain'], ['Road words', '']]);
  live.set([]); send(wall);
  assert.deepEqual(sent, [['facade', '']]);
});
test('먼 차, 간판, 시설이 함께 든 메시는 끈 종류의 상자만 빼고 보낸다. 모두 끄면 보내지 않고 그림자는 거르지 않는다', t => {
  const boxes = streetBoxes(streetCards, { room: 128 }), own = boxes.owner(), one = [box([1, 1, 1], [0, 0, 0], '#808080')], place = new THREE.Matrix4(), { mesh: far, send: plain } = boxes;
  ['Shop signs', 'Car paint', 'Street lamps', 'Street signs'].forEach((from, i) => own.put(one, place.makeTranslation(i, 0, 0).elements, 0, [0, 0], undefined, 0, 0, from));
  boxes.send(); map.add(boxes.group);
  globalThis.__battle = { world: { boxes } };
  t.after(() => { delete globalThis.__battle; boxes.group.removeFromParent(); boxes.dispose(); });
  const { switches, sent, send, renderer } = opened(t), live = switches.open(), at = () => Array.from({ length: far.count }, (_, i) => far.instanceMatrix.array[i * 16 + 12]);
  live.counts();
  for (const [id, kept, hidden] of [['props.signs', [1, 2], { signs: 1 }], ['props.cars', [0, 2, 3], { cars: 1 }], ['props.props', [0, 1, 3], { props: 1 }], ['props', [], { signs: 1, cars: 1, props: 1 }], ['ground', [0, 1, 2, 3], {}]]) {
    live.set([id]); send(far);
    assert.deepEqual([at(), sent.splice(0).length, live.counts().hide], [kept, kept.length ? 1 : 0, hidden], id);
    renderer.renderBufferDirect(camera, null, far.geometry, new THREE.MeshDepthMaterial(), far, null);
    assert.equal(sent.splice(0).length, 1, '그림자');
    live.set([]); send(far);
    assert.deepEqual([at(), sent.splice(0).length], [[0, 1, 2, 3], 1], id + ' 다시 켬');
  }
  live.set(['props.cars']);
  switches.close();
  assert.deepEqual([at(), boxes.send], [[0, 1, 2, 3], plain]);
});
test('셰이더 글만 바꾸는 항목은 보낼 때만 재질을 바꾸고, 함께 켤 수 없는 것은 바꾸기 전에 거절한다', t => {
  const { switches, sent, send, renderer, plain } = opened(t), live = switches.open(), ground = mesh('', map);
  t.after(() => ground.removeFromParent());
  ground.geometry.userData.pooled = true;
  ground.material.customProgramCacheKey = () => 'far-ground';
  live.look(); live.counts();
  live.set(['far.farCut']); send(ground);
  assert.deepEqual([live.counts().acts, sent.length], [{ cutFar: 1 }, 1]);
  assert.throws(() => live.set(['far.farCut', 'far.far']), /함께 켤 수 없는 스위치 far\.farCut와 far\.far/);
  send(ground);
  assert.deepEqual(live.counts().acts, { cutFar: 1 }, '거절하면 앞의 상태 그대로');
  switches.close();
  assert.deepEqual([renderer.renderBufferDirect === plain.renderBufferDirect, renderer.render === plain.render], [true, true]);
});
test('적의 계산만 멈추고, 폭발이 닿은 적을 찾는 순서는 그대로 돈다', t => {
  const { switches } = opened(t), live = switches.open();
  let stepped = 0, hit = 0;
  const step = () => enemies.forEach(e => { stepped++; if (e.hpGroup) e.hpGroup.visible = false; });
  live.set(['enemies.step']); step(); enemies.forEach(() => { hit++; });
  assert.deepEqual([stepped, hit, field.refreshRoads()], [0, 2, undefined]);
  live.set([]); step();
  assert.deepEqual([stepped, field.refreshRoads(), Object.hasOwn(enemies, 'forEach')], [2, 'road', false]);
});
test('주포 연기와 불티는 만드는 곳에서 거른다', t => {
  const { switches } = opened(t), live = switches.open(), spark = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, true];
  assert.deepEqual([field.puff(...spark), field.puff(0), field.muzzle()], ['puff', 'puff', 'puff']);
  live.set(['effects.sparks']);
  assert.deepEqual([field.puff(...spark), field.puff(0)], [undefined, 'puff']);
  live.set(['effects.muzzleSmoke']);
  assert.deepEqual([field.puff(...spark), field.puff(0), field.muzzle()], ['puff', 'puff', undefined]);
});
test('건물 가림은 재질이 읽는 값과 찾는 계산을 함께 끄고 되돌린다', t => {
  const { switches, box, battle, plain, send } = opened(t), live = switches.open();
  send(wall);
  assert.equal(live.counts().seen.cover, 1);
  live.set(['occlusion']); send(wall);
  assert.deepEqual([box.value, battle.view.coverCell, live.counts().seen.cover], [false, undefined, undefined]);
  live.set([]);
  assert.deepEqual([box.value, battle.view.coverCell], [true, plain.cell]);
});
test('늘 꺼 둔 원의 임포스터가 앞뒤에 섞여도 건물 가림의 원래 값을 끄고 되돌린다', t => {
  const { switches, box, renderer, send } = opened(t), rim = mesh('', map), { get } = renderer.properties, live = switches.open();
  t.after(() => rim.removeFromParent());
  rim.userData.part = 'facade';
  renderer.properties.get = material => material === rim.material ? { uniforms: { coverOn: neverCovers } } : get(material);
  const all = () => { send(rim); send(wall); send(rim); }, untouched = () => assert.deepEqual(Object.getOwnPropertyDescriptor(neverCovers, 'value'), { value: false, writable: true, enumerable: true, configurable: true });
  all();
  assert.equal(live.counts().seen.cover, 1, '꺼 둔 재질은 세지 않는다');
  live.set(['occlusion']);
  assert.equal(box.value, false);
  all();
  assert.deepEqual([box.value, live.counts().seen.cover], [false, undefined]);
  untouched();
  live.set([]); all();
  assert.deepEqual([box.value, live.counts().seen.cover], [true, 1]);
  switches.close();
  assert.deepEqual(Object.getOwnPropertyDescriptor(box, 'value'), { value: true, writable: true, enumerable: true, configurable: true });
  untouched();
});
test('원인을 가리는 스위치는 MSAA와 그림의 화소 수만 바꾸고 끄면 되돌린다', t => {
  const { switches, renderer } = opened(t), steps = [], film = { picture: { samples: 4 }, lower(step, on = true) { steps.push(step + ' ' + on); }, resize(on) { steps.push('resize ' + on); } };
  let ratio = 1.2, flushed = 0;
  const context = { flush() { flushed++; } };
  Object.assign(renderer, { getPixelRatio: () => ratio, setPixelRatio(next) { ratio = next; }, getContext: () => context });
  globalThis.__battle = { world: { film } };
  t.after(() => { delete globalThis.__battle; });
  const live = switches.open(), frame = () => { drawn.begin(); drawn.end(); };
  live.set(['msaa', 'half', 'flush']); frame();
  context.flush();
  assert.deepEqual([steps, ratio, flushed], [['samples true', 'resize true'], .6, 0]);
  assert.deepEqual(live.counts().acts, { msaa: 1, halfPicture: 1, flush: 1 });
  live.set(['ratio1']);
  assert.equal(ratio, 1);
  live.set([]);
  context.flush();
  assert.deepEqual([ratio, flushed, steps.includes('samples false')], [1.2, 1, true]);
  // 휴대폰처럼 MSAA가 없거나 배율이 이미 1이면 바꾸지 않고 세지도 않는다.
  film.picture.samples = 0; ratio = 1; steps.length = 0; live.counts();
  live.set(['msaa', 'ratio1']); frame();
  assert.deepEqual([steps, ratio, live.counts().acts], [[], 1, {}]);
  live.set([]);
});
test('거리 단계를 바꾸는 스위치는 닫으면 게임의 함수로 되돌아온다', t => {
  const root = group(), fill = new THREE.Mesh(), body = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial());
  levelsOf.set(body, [body.geometry, new THREE.BoxGeometry(), new THREE.BoxGeometry()]);
  root.add(body, fill);
  const copy = copyOf({ spec: { id: 'one', size: { length: 9 } }, root, fill, fillMat: fill.material, body }, () => {}), { see } = copy, level = () => levelsOf.get(body).indexOf(copy.made.body.geometry);
  copy.renew(); copy.made.root.position.set(10, 0, 0); world.enemyGroup.add(copy.made.root); world.camera.position.set(0, 0, 0);
  const field = { clock: 0 }, roll = scale => copy.see(scale * 9 / world.camera.position.distanceTo(copy.made.root.position), field.clock, world.camera.position.distanceTo(copy.made.root.position)), units = { owner: new Map([[copy.made.root, copy]]), roll };
  globalThis.__battle = { units, field };
  t.after(() => { delete globalThis.__battle; copy.made.root.removeFromParent(); });
  const { switches, battle } = opened(t), live = switches.open(), frame = () => { units.roll(1000); drawn.begin(); drawn.end(); battle.picture(); };
  frame(); assert.equal(level(), 0); live.set(['enemies.lowest']); live.counts(); frame(); assert.equal(level(), 2);
  const { acts, lod } = live.counts();
  assert.deepEqual([acts, lod.levels.enemies, lod.plain.frames, live.missing('enemies.lowest')], [{ foeLowest: 1 }, [0, 0, 1], 1, false]);
  switches.close();
  assert.deepEqual([units.roll, copy.see, level()], [roll, see, 0]);
});
test('이 판에 없는 것은 없다고 답하고, 닫으면 끼어든 것을 모두 되돌린다', t => {
  const { switches, renderer, battle, plain, shadows, box } = opened(t), live = switches.open();
  assert.deepEqual([live.missing('farPaint'), live.missing('far.sky'), live.missing('ground.words'), live.missing('enemies.wrecks')], [true, true, false, false]);
  live.set(['shadow', 'occlusion', 'enemies', 'effects', 'escort']);
  switches.close();
  assert.equal(switches.on, false);
  assert.deepEqual(shadows, [false, true]);
  assert.deepEqual([renderer.render, renderer.renderBufferDirect, drawn.begin, battle.picture, battle.view.coverCell], [plain.render, plain.renderBufferDirect, plain.begin, plain.picture, plain.cell]);
  for (const [name, own] of Object.entries(plain.field)) assert.equal(field[name], own, name);
  assert.deepEqual([box.value, Object.hasOwn(enemies, 'forEach')], [true, false]);
});

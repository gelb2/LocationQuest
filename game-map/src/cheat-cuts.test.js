import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as THREE from 'three';
import './world-real/cut-away.js';
import { cutFamily, cuts, openCutActs } from './cheat/gate/cut-acts.js';
import { clashes, overlaps, switchOf, switches } from './cheat/parts/kinds.js';
import { limitReach } from './world-real/draw-reach.js';
import { groundPaint, ridgePaint } from './world-real/far-shaders.js';
import { groundOf } from './world-real/materials.js';
import { cameraOcclusion } from './world-real/occlusion.js';
import { waterFragment } from './world-real/water-shader.js';

const picture = new THREE.Texture(), box = value => ({ value }), count = text => (text.match(/\bdiscard;/g) ?? []).length, stock = count(THREE.ShaderLib.standard.fragmentShader);
const without = text => text.replace(/\bif \((?! cutAway)[^;{}]*\) discard;/g, '');
/** 셰이더를 엮을 때 넘기는 글. three.js 의 글은 `#include` 로 남아 있어 게임이 더한 것만 보인다. */
function compiled(material) {
  if (material.isShaderMaterial) return material;
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  material.onBeforeCompile(shader, {});
  return shader;
}
const mesh = (name, material) => Object.assign(new THREE.Mesh(new THREE.BufferGeometry(), material), { name });

/** 게임이 만드는 차례 그대로 만든 재질. `tiled` 는 조각 지도의 땅이다. */
function yard(tiled) {
  const near = () => ({ texture: box(picture), area: box(new THREE.Vector4()), paved: box(picture), plan: box(picture), planTexel: box(1) }), light = new Proxy({}, { get: () => box(0) });
  const ground = groundOf({ groundOptions: { map: picture, normalMap: picture }, detail: picture, turf: { map: picture, normalMap: picture, roughnessMap: picture }, wet: box(0) }, near(), near(), undefined, undefined, { tiled });
  const bridge = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide }), wall = new THREE.MeshStandardMaterial({ name: 'Street walls' }), cover = cameraOcclusion(bridge);
  const water = new THREE.ShaderMaterial({ name: 'GyeonganSurveyWater', lights: true, clipping: true, uniforms: { drawEnd: box(800) }, fragmentShader: waterFragment(false) });
  const all = {
    ground: mesh('', ground.terrain), bank: mesh('Wet banks', ground.wetBank), concrete: mesh('Bridge sides', bridge), foundation: mesh('Building foundations', bridge), walls: mesh('Street walls', wall),
    water: mesh('GyeonganSurveyWater', water), far: mesh('Far ground', groundPaint(picture, {}, false, light)), farHan: mesh('Far ground', groundPaint(picture, {}, true, light)), ridge: mesh('Far ridges', ridgePaint(picture, {}, false)),
  };
  if (tiled) all.solid = mesh('', ground.terrainSolid);
  const reach = limitReach(new THREE.Group());
  for (const name of ['ground', 'bank', 'concrete', 'walls', 'water', ...tiled ? ['solid'] : []]) reach.add(all[name]);
  cover.add(all.walls);
  return all;
}
/** 보낸 재질과 그때의 색·깊이 적기를 남기는 그리개. 처음 보는 재질은 진짜처럼 셰이더 글을 엮는다. */
function stage() {
  const sent = [], counts = {}, acts = new Set(), texts = new Map();
  const renderBufferDirect = (_camera, _from, _geometry, material, object) => { if (!texts.has(material)) texts.set(material, compiled(material).fragmentShader); sent.push({ material, object, color: material.colorWrite, depth: material.depthWrite }); };
  const renderer = { renderBufferDirect }, cut = openCutActs(renderer, acts, name => { counts[name] = (counts[name] ?? 0) + 1; }), scene = new THREE.Scene();
  const send = (object, from = scene) => { renderer.renderBufferDirect({}, from, object.geometry, object.material, object, null); return sent.splice(0); };
  const only = (...names) => { acts.clear(); for (const name of names) acts.add(name); cut.changed(); };
  return { renderer, renderBufferDirect, cut, counts, texts, send, only };
}

test('화면을 넓게 덮는 재질마다 게임이 더한 버리는 명령의 수', () => {
  const all = yard(), own = name => { const { material } = all[name], text = compiled(material).fragmentShader; return count(text) - (material.isShaderMaterial ? 0 : stock); };
  assert.deepEqual(Object.fromEntries(Object.keys(all).map(name => [name, own(name)])), { ground: 2, bank: 1, concrete: 1, foundation: 1, walls: 2, water: 1, far: 2, farHan: 3, ridge: 1 });
  // three.js 가 땅에 넣는 버리는 명령은 오려 내기와 자르는 면뿐이고 땅은 어느 것도 쓰지 않는다.
  const { alphaTest, alphaHash, clippingPlanes, transparent } = all.ground.material;
  assert.deepEqual([alphaTest, alphaHash, clippingPlanes, transparent], [0, false, null, false]);
  // 먼 강과 먼 다리는 지도 자료가 있어야 만들어져 글에서 센다.
  assert.equal(count(readFileSync(new URL('./world-real/far-han.js', import.meta.url), 'utf8')), 2);
});
test('재질과 물체로 무리를 가른다. 기초와 거리 기록물은 건드리지 않는다', () => {
  const all = yard();
  assert.deepEqual(Object.entries(all).map(([name, { material }]) => [name, cutFamily(material, all[name])]),
    [['ground', 'ground'], ['bank', 'bank'], ['concrete', 'concrete'], ['foundation', ''], ['walls', 'walls'], ['water', 'water'], ['far', 'far'], ['farHan', 'far'], ['ridge', 'ridge']]);
  const records = mesh('Street records', all.concrete.material.clone());
  assert.deepEqual([count(compiled(records.material).fragmentShader) - stock, cutFamily(records.material, records)], [0, ''], '사본에는 가림 점묘가 따라가지 않는다');
});
for (const [name, object, left] of [['cutEdge', 'ground', 1], ['cutBoth', 'ground', 0], ['cutBank', 'bank', 0], ['cutConcrete', 'concrete', 0], ['cutWalls', 'walls', 0], ['cutWater', 'water', 0], ['cutFar', 'far', 0], ['cutFar', 'farHan', 0], ['cutRidge', 'ridge', 0]])
  test(`${name}: ${object} 의 버리는 명령만 빠지고, 끄면 원래 재질이다`, () => {
    const all = yard(), own = all[object].material, { counts, texts, send, only, cut, renderer, renderBufferDirect } = stage();
    assert.equal(send(all[object])[0].material, own);
    only(name);
    const [{ material: twin }] = send(all[object]), base = own.isShaderMaterial ? 0 : stock;
    assert.notEqual(twin, own);
    assert.equal(count(texts.get(twin)) - base, left);
    // 가림 점묘는 이름과 셈까지 함께 빠진다. 나머지는 버리는 명령 말고 한 글자도 다르지 않다.
    if (cuts[name][1]) assert.equal(without(texts.get(twin)), without(texts.get(own)));
    if (own.isMeshStandardMaterial) assert.notEqual(twin.customProgramCacheKey(), own.customProgramCacheKey());
    else assert.equal(twin.uniforms, own.uniforms, '유니폼은 원본의 것 그대로');
    assert.deepEqual(['side', 'depthWrite', 'transparent', 'polygonOffset', 'roughness', 'map', 'lights', 'clipping'].filter(key => twin[key] !== own[key]), []);
    assert.deepEqual([counts[name], all[object].material], [1, own], '물체의 재질은 그대로');
    for (const [other, each] of Object.entries(all)) if (cutFamily(each.material, each) !== cuts[name][0]) assert.equal(send(each)[0].material, each.material, other + ' 은 그대로');
    assert.equal(send(all[object], null)[0].material, own, '그림자는 원래 재질');
    own.roughness = .123;
    if (own.isMeshStandardMaterial) assert.equal(send(all[object])[0].material.roughness, .123, '원본의 지금 값을 따른다');
    only();
    assert.equal(send(all[object])[0].material, own);
    only(name); cut.close();
    assert.equal(renderer.renderBufferDirect, renderBufferDirect);
    assert.equal(send(all[object])[0].material, own);
  });
test('켜기 전에 색도 깊이도 적지 않고 물체마다 한 번 그려 엮고, 켠 뒤에는 엮은 것을 그대로 쓴다', () => {
  for (const [name, object] of [['cutEdge', 'ground'], ['cutConcrete', 'concrete'], ['cutWater', 'water']]) {
    const all = yard(), own = all[object].material, { counts, texts, send, only, cut } = stage();
    cut.ready(new Set([name]));
    const [first, second, ...rest] = send(all[object]), { size } = texts;
    assert.deepEqual([first.material === own, first.color, first.depth, second.material === own, second.color, second.depth, rest.length], [false, false, false, true, true, true, 0]);
    assert.deepEqual([send(all[object]).length, counts], [1, {}], '두 번째부터는 한 번만 그리고 세지 않는다');
    only(name);
    const [on] = send(all[object]);
    assert.deepEqual([on.material === first.material, on.color, on.depth, texts.size], [true, true, own.depthWrite, size]);
  }
});
test('조각이 재질을 지우면 쌍둥이도 지운다', () => {
  const { ground } = yard(), { send, only } = stage();
  only('cutBoth');
  const [{ material: twin }] = send(ground);
  let gone = 0;
  twin.addEventListener('dispose', () => gone++);
  ground.material.dispose();
  assert.equal(gone, 1);
  assert.notEqual(send(ground)[0].material, twin);
});
test('셰이더 글에서 뺄 줄을 찾지 못하면 세지 않는다', () => {
  const { counts, send, only } = stage(), own = new THREE.MeshStandardMaterial();
  own.customProgramCacheKey = () => 'gyeongan-ground-surface';
  only('cutEdge'); send(mesh('', own)); send(mesh('', own));
  assert.deepEqual(counts, {});
});
test('조각 지도의 땅: 물 칸의 버리는 명령만 빼고 세며, 뺄 것이 없는 재질은 원래대로 그리고 세지 않는다', () => {
  const { ground, solid } = yard(true), { counts, texts, send, only } = stage(), sent = mesh => send(mesh)[0].material;
  only('cutBoth');
  // 마른 칸을 먼저 만나도 뒤에 오는 물 칸을 센다.
  for (let i = 0; i < 3; i++) sent(solid);
  assert.equal(sent(solid), solid.material);
  assert.deepEqual(counts, {});
  const twin = sent(ground);
  assert.deepEqual([twin === ground.material, count(texts.get(twin)) - stock, counts.cutBoth], [false, 0, 1]);
  // 조각의 땅에는 평면도 밖을 버리는 줄이 없다.
  only('cutEdge');
  for (const mesh of [ground, solid]) { sent(mesh); assert.equal(sent(mesh), mesh.material); }
  assert.deepEqual(counts, { cutBoth: 1 });
});
test('나누기 전의 땅: 마른 칸에 물 자리를 버리는 줄을 되돌려 놓고, 이미 그 줄이 있는 물 칸은 그대로 그린다', () => {
  const { ground, solid } = yard(true), { counts, texts, send, only } = stage(), sent = mesh => send(mesh)[0].material;
  only('cutOld');
  for (let i = 0; i < 3; i++) { sent(solid); sent(ground); }
  const twin = sent(solid);
  assert.deepEqual([twin === solid.material, count(texts.get(twin)) - stock], [false, 1]);
  assert.equal(sent(ground), ground.material);
  assert.deepEqual(Object.keys(counts), ['cutOld']);
});
test('같은 땅을 건드리는 항목은 함께 켜거나 재지 않고, 서로 다른 것은 함께 잰다', () => {
  const no = list => clashes(list.map(each => switchOf(each).id)).length;
  for (const pair of [['10.edge', '10.bare'], ['10.old', '10.edge'], ['10.old', '10.bare'], ['10.old', '10.ground'], ['10.edge', '10'], ['10.bare', '10.ground'], ['10.bank', '10.ground'], ['cheap.ground', '10.edge'], ['10.concrete', '10.bridges'], ['11.cut', '11'], ['11.cut', '11.water'], ['12.fences', '12.props'], ['13.farCut', '13'], ['13.ridgeCut', '13.far'],
    ['2.reads', '2.joined'], ['2.reads', '2.bloom'], ['2.joined', '2.bloom'], ['2.reads', '2.finish'], ['2.joined', '2.finish'], ['2.reads', '2'], ['2.joined', '2']]) {
    assert.deepEqual([no(pair), no(pair.toReversed()), overlaps(pair).length], [1, 1, 1], pair.join());
  }
  assert.deepEqual(overlaps(['10.edge', '10.bank', '10.concrete', '11.cut', '12.fences', '13.farCut', '13.ridgeCut', '2.reads', '2.air', '2.edges', '1', '3']), []);
  assert.deepEqual(clashes(['2', '2.bloom']), [], '예전부터 함께 켤 수 있던 것은 그대로');
  const known = new Set(Object.keys(cuts));
  assert.deepEqual(switches.flatMap(({ acts = [] }) => acts).filter(name => name.startsWith('cut')).toSorted(), [...known].toSorted());
});

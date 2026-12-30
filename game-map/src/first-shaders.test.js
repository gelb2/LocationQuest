// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 로딩에서 엮는 셰이더가 실제로 그리는 것과 같은지 본다. 그리지 않을 것을 엮으면 아이폰이 첫 로딩에서 멈추고, 그릴 것을 빠뜨리면 플레이 중에 끊긴다. 셰이더의 수는 진짜 three.js 가 센다.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as T from 'three';
import { makeGl } from '../../verification/three-frame-cost/blank-gl.mjs';
import { groups } from './battle/cut-batch.js';
import { bindPiece, giveBack, mountPieces, piece, pieceSamples, stockPieces } from './battle/cut.js';
import { view } from './render/effect-view.js';
import { cardRenderer } from './cards.fixture.mjs';
import { openStudio } from './cards/shoot.js';
import { viewsOf } from './cards/views.js';
import { coverRegion, coverSplit, withSolid } from './world-real/cover-split.js';
import { detailLayer } from './world-real/detail-range/names.js';
import { patchMaterial } from './world-real/lod.js';
import { cameraOcclusion } from './world-real/occlusion.js';
import { shaderKind } from './world-real/program-ready.js';
import { edgeOf, stagesOf, staged, withStages } from './world-real/stage-paint.js';
import { openStages } from './world-real/stage-pick.js';
import { outsideRing, resetRing, setRing } from './world-real/stand-ring.js';
import { tileWarmth } from './world-real/tile-warm.js';
import { farColour } from './world-real/wall-far.js';

/** 옅어지는 건물의 처리(occlusion.js)와 이름이 같은, 화소를 버리는 처리. */
const cover = material => { patchMaterial(material, 'battle-cover', shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\nif (gl_FragCoord.x < 0.) discard;'); }); return material; };
const paint = kind => staged(new T.MeshStandardMaterial(), kind, farColour());
/** 메시 하나를 준비할 때 드는 재질. 첫째는 메시의 재질이다. */
function prepared(mesh) {
  const held = [], hold = () => held.push(mesh.material);
  hold(); withSolid(mesh, hold); withStages(mesh, hold);
  return held;
}
/** 로딩의 준비를 진짜 three.js 로 돌리고, 그때까지 엮은 셰이더의 수를 준다. */
function loading(t) {
  const gl = Object.assign(makeGl(), { deleteFramebuffer() {}, deleteRenderbuffer() {} }), renderer = new T.WebGLRenderer({ canvas: gl.canvas, context: gl }), scene = new T.Scene(), sun = new T.DirectionalLight(), camera = new T.PerspectiveCamera(44, 1, .5, 900), output = new T.WebGLRenderTarget(8, 8), closing = [];
  scene.add(sun, sun.target); camera.updateMatrixWorld();
  const { warm } = tileWarmth({ renderer, scene, standing: { watch: () => () => false }, sunLayers: 1, lifetime: { defer: work => closing.push(work) } });
  t.after(() => { for (const work of closing) work(); output.dispose(); renderer.dispose(); });
  return async (meshes, options) => { await warm(meshes, camera, output, work => work(), () => false, options); return renderer.info.programs.length; };
}
const keysOf = materials => new Set(materials.map(material => material.customProgramCacheKey()));

/** 가로와 높이가 10m 인 벽 조각. */
const wall = () => ({ count: 6, position: new Float32Array([-5, 0, 0, 5, 0, 0, 5, 10, 0, -5, 0, 0, 5, 10, 0, -5, 10, 0]), normal: new Float32Array(18).fill(1), uv: new Float32Array(12) });

for (const covered of [true, false]) test(`무너진 조각의 묶음은 그릴 단계만 엮고, 그릴 때 새로 엮지 않는다: 옅어지는 처리가 ${covered ? '있음' : '없음'}`, async t => {
  stockPieces(); resetRing();
  const programs = loading(t), camera = new T.PerspectiveCamera(44, 1440 / 663, .5, 9500), scene = new T.Scene(), after = [], brick = paint('ruin'), lane = new T.MeshStandardMaterial();
  camera.position.set(0, 5, 0); camera.updateMatrixWorld();
  view.look(camera, 663);
  t.after(() => { view.rest(); resetRing(); for (const each of after) each(); });
  mountPieces(scene, { defer: each => after.push(each) }, brick, () => {}, [[[brick], groups.deck, ['plain']], [[brick], groups.ruin, ['plain']], [[lane], groups.lane, ['plain']]]);
  // 옅어지는 처리는 묶음을 세운 뒤에도 붙는다. 표본은 엮을 때의 재질을 따라야 한다.
  if (covered) cover(brick);
  const samples = pieceSamples().filter(({ userData }) => !userData.shadowOnly);
  assert.equal(samples.length, 2, '재질과 버퍼마다 표본 하나');
  const [first, second] = samples, set = stagesOf(first.material), ready = prepared(first);
  assert.deepEqual(ready.map(({ uuid }) => uuid), [first.material, set.pick(1, covered), set.pick(2, covered), edgeOf(first.material)].map(({ uuid }) => uuid));
  assert.deepEqual(prepared(second).map(({ uuid }) => uuid), [second.material, edgeOf(second.material)].map(({ uuid }) => uuid));

  const alone = await programs([first]), whole = await programs([second]);
  assert.equal(alone, keysOf(ready).size, '표본이 엮은 셰이더는 준비한 재질의 것뿐이다');

  const seen = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)), drawn = new Set();
  function draw(metres, material, owner = {}) {
    const mesh = piece(wall(), material), carrier = new T.Group();
    carrier.position.z = -metres; carrier.userData = owner; carrier.updateMatrixWorld();
    bindPiece(mesh, carrier); mesh.parent.updateMatrixWorld(true);
    openStages(camera, 663, { battle: true, touch: true });
    for (const batch of scene.children) if (batch.sheaves && !batch.userData.shadowOnly && batch.intersectsFrustum(seen)) {
      batch.onBeforeRender({ getRenderTarget: () => ({ height: 663 }) }, scene, camera);
      for (const sheaf of batch.sheaves) if (sheaf.drawn) drawn.add(sheaf.material);
    }
    giveBack(mesh);
  }
  for (const metres of [20, 50, 120]) draw(metres, brick);
  draw(20, lane, { house: { isDeck: true, state: 'intact' } });
  camera.layers.enable(detailLayer); setRing(camera, 200, 560, 1);
  // 묶음은 조각의 상자로 잰다. 가운데는 199.95m로 원 안이고, 5m 옆의 끝은 200.01m로 원 밖이다.
  draw(199.95, brick); draw(199.95, lane, { house: { isDeck: true, state: 'intact' } });
  assert.deepEqual([...drawn].map(({ uuid }) => uuid).sort(), [...ready, ...prepared(second)].map(({ uuid }) => uuid).sort(), '그린 것과 준비한 것이 같다');
  const again = [...drawn].filter(material => material !== first.material).map(material => Object.assign(new T.Mesh(first.geometry, material), { receiveShadow: true }));
  assert.equal(await programs(again), whole, '그릴 때 새로 엮지 않는다');
});

test('쌍둥이로 바꿔 그리는 메시에서만 버리는 명령이 없는 가까운 셰이더를 엮는다', () => {
  const material = cover(new T.MeshStandardMaterial()), box = () => new T.BoxGeometry(), slot = box();
  slot.userData.cutSlot = true;
  const split = coverSplit(coverRegion(), () => true), meshes = { 보통: new T.Mesh(box(), material), 여럿: new T.InstancedMesh(box(), material, 2), 모음: new T.BatchedMesh(1, 3, 3, material), 뼈대: new T.SkinnedMesh(box(), material), 조각: new T.Mesh(slot, material) };
  for (const [name, mesh] of Object.entries(meshes)) {
    const { entries } = split.counts();
    split.add(mesh);
    const swapped = split.counts().entries - entries, held = [];
    withSolid(mesh, () => held.push(mesh.material));
    assert.equal(swapped, Number(name === '보통'), name);
    assert.equal(held.length, swapped, name + ': 바꿔 그리는 것과 엮는 것이 같다');
    assert.equal(mesh.material, material);
  }
});

test('원에 걸친 칸의 셰이더는 그 칸을 그릴 수 있는 메시에서 엮는다', () => {
  const brick = paint('wall'), span = paint('bridge'), ground = new T.MeshStandardMaterial(), box = new T.BoxGeometry();
  const mesh = (material, many, ringed) => { const made = many ? new T.InstancedMesh(box, material, 1) : new T.Mesh(box, material); if (ringed) made.userData.ringed = true; return made; };
  const edges = (material, many, ringed) => prepared(mesh(material, many, ringed)).filter(each => each === edgeOf(material)).length;
  // 낱개로 그리는 벽은 원에 걸치지 않아도 남긴다. 무너질 때 잘린 조각이 같은 재질로 원에 걸친다.
  assert.deepEqual([edges(brick, false, true), edges(brick, false, false), edges(brick, true, true), edges(brick, true, false)], [1, 1, 1, 0]);
  assert.deepEqual([edges(span, false, true), edges(span, false, false), edges(ground, false, true), edges(ground, false, false)], [1, 0, 1, 0], '임포스터로 자르지 않는 재질은 원래 글에 버리는 줄을 더한다');
  assert.equal(prepared(mesh(ground, false, false)).length, 1);
});

test('한 재질을 나눠 쓰는 두 묶음 가운데 하나만 원에 걸쳐도 그 셰이더를 빠뜨리지 않는다', async t => {
  const programs = loading(t), brick = paint('wall'), box = new T.BoxGeometry(), plain = new T.InstancedMesh(box, brick, 1), rim = new T.InstancedMesh(box, brick, 1);
  rim.userData.ringed = true;
  assert.notEqual(shaderKind(plain), shaderKind(rim));
  assert.equal(shaderKind(plain), shaderKind(new T.InstancedMesh(box, brick, 1)));
  const alone = await programs([plain], { once: true }), both = await programs([plain, rim], { once: true });
  assert.equal(both, alone + 1);
  assert.equal(await programs([new T.InstancedMesh(box, edgeOf(brick), 1)]), both, '원에 걸친 장에 새로 엮지 않는다');
});

/** 재질이 엮을 글과 유니폼. */
const written = material => { const { vertexShader, fragmentShader } = T.ShaderLib.standard, shader = { uniforms: {}, vertexShader, fragmentShader }; material.onBeforeCompile(shader); return shader; };

test('옅어지는 임포스터와 원에 걸친 임포스터는 셰이더 하나를 쓰고, 저마다 버리던 화소만 버린다', async t => {
  resetRing(); t.after(resetRing);
  const occlusion = cameraOcclusion(new T.MeshStandardMaterial()), brick = paint('wall'), box = new T.BoxGeometry(), set = stagesOf(brick), early = set.edge.customProgramCacheKey();
  t.after(() => occlusion.dispose());
  assert.equal(written(set.pick(2, true)).fragmentShader, written(set.pick(2, false)).fragmentShader, '옅어지는 처리가 없으면 버리는 줄을 더하지 않는다');
  const always = `if (${outsideRing}) discard;`, asked = `if (standRing.y >= 0. && ${outsideRing}) discard;`;
  assert.ok(written(set.edge).fragmentShader.includes(always), '함께 쓰지 않는 원은 원래 글이다');
  assert.ok(written(edgeOf(cover(new T.MeshStandardMaterial()))).fragmentShader.includes(always), '단계가 없는 재질의 원도 원래 글이다');
  // 옅어지는 처리는 단계의 재질을 만든 뒤에도 붙는다.
  occlusion.prepare([brick]); set.refresh(1);
  const cut = set.pick(2, true), { edge } = set, [fading, rim, whole] = [cut, edge, set.pick(2, false)].map(written);
  assert.deepEqual([rim.vertexShader, rim.fragmentShader, Object.keys(rim.uniforms).sort()], [fading.vertexShader, fading.fragmentShader, Object.keys(fading.uniforms).sort()]);
  assert.equal(edge.customProgramCacheKey(), cut.customProgramCacheKey());
  assert.ok(rim.fragmentShader.includes(asked) && !rim.fragmentShader.includes(always), '반지름을 먼저 보고 거리를 잰다');
  assert.notEqual(edge.customProgramCacheKey(), early);
  assert.doesNotMatch(whole.fragmentShader, /discard|standRing|coverOn/, '버리는 명령이 없는 재질은 그대로다');
  assert.doesNotMatch(written(set.pick(1, true)).fragmentShader, /standRing/);
  const programs = loading(t), one = await programs([new T.Mesh(box, cut)]);
  assert.equal(await programs([new T.Mesh(box, edge)]), one, '원에 걸친 장에 새로 엮지 않는다');

  // 셰이더가 같은 두 재질을 번갈아 그려도 드로우콜마다 제 값을 읽는다.
  const gl = makeGl(), renderer = new T.WebGLRenderer({ canvas: gl.canvas, context: gl }), scene = new T.Scene(), camera = new T.PerspectiveCamera(50, 2, .5, 500), held = {}, seen = [];
  camera.position.z = 20; setRing(camera, 200, 560, 1);
  fading.uniforms.coverOn.value = true; fading.uniforms.coverCount.value = 2;
  scene.add(new T.DirectionalLight(), ...[cut, edge, cut].map((material, i) => Object.assign(new T.Mesh(box, material), { renderOrder: i })));
  gl.log = { push(line) { const at = line.match(/^uniform\w+\(#\d+:(coverOn|coverCount|standRing),(.*)\)$/); if (at) held[at[1]] = at[2]; else if (/^draw(Elements|Arrays)/.test(line)) seen.push([/true|1/.test(held.coverOn), Number(held.coverCount), Number(held.standRing.split(',')[1])]); } };
  renderer.render(scene, camera); renderer.render(scene, camera);
  assert.equal(renderer.info.programs.length, 1);
  assert.deepEqual(seen, [0, 1].flatMap(() => [[true, 2, -1], [false, 0, 200], [true, 2, -1]]));
  resetRing(); seen.length = 0;
  renderer.render(scene, camera);
  assert.deepEqual(seen.map(([, , radius]) => radius), [-1, 0, -1], '반지름 0 은 쓰지 않는다는 뜻의 -1 과 섞이지 않는다');
  renderer.dispose();
});

test('그림판을 찍는 재질은 다 적은 글이 같을 때만 셰이더 하나를 함께 쓴다', async () => {
  const written = (key, text, options) => { const material = new T.MeshStandardMaterial(options); material.onBeforeCompile = shader => { shader.fragmentShader = `// ${text}\n${shader.fragmentShader}`; }; material.customProgramCacheKey = () => key; return material; };
  const sources = { 첫째: written('a', '강철'), 이름만다름: written('b', '강철'), 글이다름: written('a', '고무'), 유리: written('a', '강철', { transparent: true }), 빛없음: new T.MeshBasicMaterial() };
  const list = Object.values(sources), meshes = list.map(material => new T.Mesh(new T.BoxGeometry(), material)), shots = [];
  const renderer = Object.assign(cardRenderer(), {
    render(scene) { const held = scene.children.map(({ material }) => material); if (held[0].name === 'Card shot') shots.push(held.map(material => material.customProgramCacheKey())); },
    async readRenderTargetPixelsAsync() {},
  });
  const studio = openStudio(renderer, 8), shoot = () => studio.take({ meshes, burnt: list, centre: new T.Vector3(), reach: 1, views: viewsOf({ turns: 1, rises: 1 }), asked: [0], scale: 1 }, work => work());
  await shoot(); await shoot();
  studio.close();
  const [live, burnt, ...later] = shots;
  assert.deepEqual(later, [live, burnt], '다시 찍어도 같은 셰이더다');
  assert.equal(live[1], live[0], '이름만 다르면 함께 쓴다');
  assert.equal(new Set(live).size, 4, '글이 다르거나 비치거나 빛을 받지 않으면 가른다');
  assert.ok(burnt.every(key => !live.includes(key)), '그을린 재질은 다른 글이다');
  assert.equal(burnt[1], burnt[0]);
  assert.notEqual(burnt[2], burnt[0]);
  assert.deepEqual(meshes.map(({ material }) => material), list, '찍은 뒤 원래 재질로 되돌린다');
});

test('같은 셰이더 변형을 쓰는 다른 조각 메시는 중복 컴파일과 보조 재질 재그리기를 건너뛴다', async t => {
  const gl = Object.assign(makeGl(), { deleteFramebuffer() {}, deleteRenderbuffer() {} });
  const renderer = new T.WebGLRenderer({ canvas: gl.canvas, context: gl }), scene = new T.Scene(), sun = new T.DirectionalLight();
  const camera = new T.PerspectiveCamera(44, 1, .5, 900), output = new T.WebGLRenderTarget(8, 8), closing = [];
  scene.add(sun, sun.target); camera.updateMatrixWorld();
  const { warm } = tileWarmth({ renderer, scene, standing: { watch: () => () => false }, sunLayers: 1, lifetime: { defer: work => closing.push(work) } });
  t.after(() => { for (const work of closing) work(); output.dispose(); renderer.dispose(); });

  let compiles = 0, renders = 0;
  const origCompile = renderer.compile.bind(renderer), origCompileAsync = renderer.compileAsync.bind(renderer), origRender = renderer.render.bind(renderer);
  renderer.compile = (...args) => { compiles++; return origCompile(...args); };
  renderer.compileAsync = (...args) => { compiles++; return origCompileAsync(...args); };
  renderer.render = (...args) => { renders++; return origRender(...args); };

  const brick = cover(paint('wall'));
  const first = new T.Mesh(new T.BoxGeometry(), brick), second = new T.Mesh(new T.BoxGeometry(), brick);
  await warm([first], camera, output, work => work(), () => false);
  const firstCompiles = compiles, firstRenders = renders, programsAfterFirst = renderer.info.programs.length;
  assert.ok(firstCompiles >= 4 && firstRenders >= 4, `${firstCompiles} ${firstRenders}`);

  compiles = 0; renders = 0;
  await warm([second], camera, output, work => work(), () => false);
  assert.equal(compiles, 0, '이미 준비된 셰이더 변형은 중복 컴파일을 부르지 않는다');
  assert.equal(renders, 1, '버퍼 업로드용 기본 1회 그리기만 수행하고 보조 단계 재질은 건너뛴다');
  assert.equal(renderer.info.programs.length, programsAfterFirst);
});

test('warmedVariants는 wireframe·clippingPlanes·aoMap·lightMap·premultipliedAlpha·alphaToCoverage 등 서로 다른 셰이더 변형을 건너뛰지 않는다', async t => {
  const gl = Object.assign(makeGl(), { deleteFramebuffer() {}, deleteRenderbuffer() {} });
  const renderer = new T.WebGLRenderer({ canvas: gl.canvas, context: gl });
  renderer.localClippingEnabled = true;
  const scene = new T.Scene(), sun = new T.DirectionalLight();
  const camera = new T.PerspectiveCamera(44, 1, .5, 900), output = new T.WebGLRenderTarget(8, 8), closing = [];
  scene.add(sun, sun.target); camera.updateMatrixWorld();
  const { warm } = tileWarmth({ renderer, scene, standing: { watch: () => () => false }, sunLayers: 1, lifetime: { defer: work => closing.push(work) } });
  t.after(() => { for (const work of closing) work(); output.dispose(); renderer.dispose(); });

  const tex = new T.DataTexture(new Uint8Array(4), 1, 1);
  t.after(() => tex.dispose());
  const pairs = [
    ['wireframe+bumpMap', () => new T.MeshStandardMaterial({ bumpMap: tex, wireframe: false }), () => new T.MeshStandardMaterial({ bumpMap: tex, wireframe: true })],
    ['clippingPlanes', () => new T.MeshStandardMaterial(), () => new T.MeshStandardMaterial({ clippingPlanes: [new T.Plane(new T.Vector3(0, 1, 0), 1)] })],
    ['aoMap', () => new T.MeshStandardMaterial(), () => new T.MeshStandardMaterial({ aoMap: tex })],
    ['lightMap', () => new T.MeshStandardMaterial(), () => new T.MeshStandardMaterial({ lightMap: tex })],
    ['premultipliedAlpha', () => new T.MeshStandardMaterial({ transparent: true, premultipliedAlpha: false }), () => new T.MeshStandardMaterial({ transparent: true, premultipliedAlpha: true })],
    ['alphaToCoverage', () => new T.MeshStandardMaterial({ alphaToCoverage: false }), () => new T.MeshStandardMaterial({ alphaToCoverage: true })],
  ];

  let compiles = 0;
  const origCompile = renderer.compile.bind(renderer), origCompileAsync = renderer.compileAsync.bind(renderer);
  renderer.compile = (...args) => { compiles++; return origCompile(...args); };
  renderer.compileAsync = (...args) => { compiles++; return origCompileAsync(...args); };

  for (const [label, makeA, makeB] of pairs) {
    await warm([new T.Mesh(new T.BoxGeometry(), makeA())], camera, output, w => w(), () => false);
    compiles = 0;
    const beforeProgs = renderer.info.programs.length;
    await warm([new T.Mesh(new T.BoxGeometry(), makeB())], camera, output, w => w(), () => false);
    assert.ok(renderer.info.programs.length > beforeProgs, `${label}: 실제로 다른 셰이더 프로그램을 만든다`);
    assert.ok(compiles >= 1, `${label}: 새 변형 compile을 건너뛰면 안 된다 (compiles=${compiles})`);
  }
});

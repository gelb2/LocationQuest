import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import * as THREE from 'three';
import { mirrorOf, readMirror } from './world-real/material-mirror.js';
import { shaderKind } from './world-real/program-ready.js';
import './world-real/shadow-filter.js';
import './world-real/atmosphere.js';
import './world-real/frame-values.js';
import './world-real/surface-light.js';

const { shadowmap_pars_fragment: shadows, lights_fragment_begin: lights } = THREE.ShaderChunk;
const { airless, guarded, openShadowReads } = await import('./cheat/gate/shadow-reads.js');
const { overlaps, switchOf } = await import('./cheat/parts/kinds.js');

/** 이 파일이 넣은 이름만 푼다. 나머지 `#if` 는 글로 둔다. 빈 줄과 들여쓰기는 셰이더에 뜻이 없다. */
function settled(text, name) {
  const out = [], open = [];
  for (const line of text.split('\n').map(each => each.trim()).filter(Boolean)) {
    const own = line.match(/^#ifdef (LQ_SHADOW_\w+)$/)?.[1];
    if (/^#if/.test(line)) { open.push(own ? { own, on: own === name } : {}); if (own) continue; }
    else if (/^#else/.test(line) && open.at(-1).own) { open.at(-1).on = !open.at(-1).on; continue; }
    else if (/^#endif/.test(line) && open.pop().own) continue;
    if (open.every(({ own: mine, on }) => !mine || on)) out.push(line);
  }
  assert.equal(open.length, 0, '짝이 맞지 않는 #if');
  return out.join('\n');
}
const patched = THREE.ShaderChunk, plainOf = text => settled(text);
/** 그림자 하나를 비교로 읽는 getShadow 의 몸. */
function reader(name) {
  const text = settled(patched.shadowmap_pars_fragment, name), from = text.indexOf('float getShadow( sampler2DShadow shadowMap,');
  return text.slice(from, text.indexOf('\n#elif', from));
}
const reads = text => [text.match(/SHADOW_TAP\( (?!at \))/g)?.length ?? 0, text.replace(/#define SHADOW_TAP.*/, '').match(/texture\( shadowMap,/g)?.length ?? 0];

test('스위치가 꺼져 있으면 셰이더의 글이 원래와 같다', () => {
  assert.notEqual(patched.shadowmap_pars_fragment, shadows);
  assert.equal(plainOf(patched.shadowmap_pars_fragment), plainOf(shadows));
  assert.equal(plainOf(patched.lights_fragment_begin), plainOf(lights));
  assert.equal(guarded('void main() {}', lights), undefined, '글이 바뀐 판에는 넣지 않음');
});
test('그림자 지도를 읽는 횟수: 원래 4번, 한 번, 0번. 등진 면 건너뛰기는 4번 그대로다', () => {
  assert.deepEqual(reads(reader()), [4, 0]);
  assert.deepEqual(reads(reader('LQ_SHADOW_ONE')), [0, 1]);
  assert.deepEqual(reads(reader('LQ_SHADOW_NONE')), [0, 0]);
  assert.match(reader('LQ_SHADOW_NONE'), /\{\nreturn 1\.0;\n\}$/);
  assert.deepEqual(reads(reader('LQ_SHADOW_FACING')), [4, 0]);
});
test('등진 면은 화면 미분을 구한 뒤에 가르고, 그 면의 해는 0을 곱한다', () => {
  const text = reader('LQ_SHADOW_FACING'), lit = settled(patched.lights_fragment_begin, 'LQ_SHADOW_FACING');
  const at = [text.indexOf('dFdx( shadowCoord.xyz )'), text.indexOf('if ( frustumTest && shadowFacing ) {'), text.indexOf('SHADOW_TAP( low )')];
  assert.ok(at[0] > 0 && at[0] < at[1] && at[1] < at[2], at.join());
  assert.equal(lit.match(/shadowFacing = dot\( geometryNormal, directLight\.direction \) > 0\.0;/g).length, 1);
  assert.ok(lit.indexOf('shadowFacing =') < lit.indexOf('getShadow( directionalShadowMap[ i ]'));
  assert.equal(text.replace('if ( frustumTest && shadowFacing ) {', 'if ( frustumTest ) {'), reader(), '다른 줄은 같음');
  // 그림자를 곱한 해의 색은 이 두 식에서만 쓴다. three.js 가 바꾸면 화면이 같다는 말이 깨진다.
  for (const name of ['lights_lambert_pars_fragment', 'lights_physical_pars_fragment']) {
    const chunk = patched[name], body = chunk.slice(chunk.search(/void RE_Direct_(?:Lambert|Physical)\(/));
    assert.match(body, /float dotNL = saturate\( dot\( geometryNormal, directLight\.direction \) \);\s*vec3 irradiance = dotNL \* directLight\.color;/, name);
  }
});
test('유닛을 합친 재질(render/merge.js)이 글을 바꿔도 가르는 줄이 남는다', () => {
  const merged = settled(patched.lights_fragment_begin.replaceAll('receiveShadow', '( receiving > 0.5 )'), 'LQ_SHADOW_FACING');
  assert.match(merged, /shadowFacing = dot\([^\n]*\n(?:#ifdef USE_CLEARCOAT\n[^\n]*\n#endif\n)?directLight\.color \*= \( directLight\.visible && \( receiving > 0\.5 \) \) \? getShadow\(/);
});
test('안개는 걸음마다 읽는 한 번만 빠진다', () => {
  const film = readFileSync(new URL('./world-real/film.js', import.meta.url), 'utf8'), cut = airless(film);
  assert.equal(film.match(/texture\(shadowMap/g).length, 1);
  assert.equal(cut.includes('texture(shadowMap'), false);
  assert.equal(cut.replace('float lit = 1.;', ''), film.replace(/float lit = mix\(1\., texture\(shadowMap.*;/, ''));
});
test('셋은 1번 그림자 패스와 따로이고, 서로는 함께 재지 않는다', () => {
  const ids = ['shadowRead.one', 'shadowRead.none', 'shadowRead.facing'];
  assert.equal(overlaps(ids).length, 3);
  for (const id of ids) { assert.deepEqual(overlaps(['1', '2', id]), []); assert.match(switchOf(id).name, /그림자 읽기/); }
});

/** three.js 가 셰이더를 고르는 규칙만 옮긴 그리개. 판(version)이 달라졌을 때만 다시 고르고, 재질마다 엮은 것을 모두 갖고 있는다. */
function machine(roots) {
  const kept = new WeakMap(), made = [], picked = [];
  const get = material => { if (!kept.has(material)) kept.set(material, {}); return kept.get(material); };
  function choose(material, object, at = get(material)) {
    const key = JSON.stringify([material.defines, object.isInstancedMesh]);
    at.programs ??= new Map();
    if (!at.programs.has(key)) { at.programs.set(key, { key }); made.push(key); }
    picked.push(at.current = at.programs.get(key));
  }
  const renderer = { properties: { get }, compiled: 0, compile(list, camera, from) { this.compiled++; assert.equal(from, roots[0]); list.traverse(object => choose(object.material, object)); } };
  const acts = new Set(), counts = {}, gate = openShadowReads({ renderer, acts, count: name => { counts[name] = (counts[name] ?? 0) + 1; }, root: () => roots[0] });
  return { renderer, counts, gate, made, picked,
    turn(...names) { acts.clear(); for (const name of names) acts.add(name); gate.changed(); },
    send(object, material = object.material) { gate.mark(material); const at = get(material); if (at.version !== material.version) { at.version = material.version; choose(material, object); } return at.current; } };
}
const box = new THREE.BoxGeometry(), meshOf = material => new THREE.Mesh(box, material);
function field() {
  const root = new THREE.Scene(), wall = meshOf(new THREE.MeshStandardMaterial()), grass = meshOf(new THREE.MeshLambertMaterial()), water = meshOf(new THREE.ShaderMaterial({ lights: true })), sky = meshOf(new THREE.ShaderMaterial()), flat = meshOf(new THREE.MeshBasicMaterial());
  wall.material.version = 3;
  root.add(wall, grass, water, sky, flat);
  return { root, wall, grass, water, sky, flat, all: [wall, grass, water, sky, flat] };
}
const state = ({ material }) => [material.defines, Object.hasOwn(material, 'defines'), material.version];

test('켠 동안만 재질을 바꾸고, 끄면 그 자리에서 같은 물건과 같은 셰이더로 돌아온다', () => {
  const world = field(), { all, wall, grass, water, sky, flat } = world, stage = machine([world.root]), first = all.map(state), programs = all.map(each => stage.send(each));
  assert.deepEqual(stage.counts, {}, '꺼져 있으면 아무것도 하지 않음');
  for (const act of ['shadowOne', 'shadowNone', 'shadowFacing']) {
    stage.turn('shadowRead', act);
    const own = all.map(each => stage.send(each)), changed = act === 'shadowFacing' ? [true, true, false, false, false] : [true, true, true, false, false];
    assert.deepEqual(own.map((program, i) => program !== programs[i]), changed, act);
    assert.deepEqual([wall.material.defines.STANDARD, Object.keys(grass.material.defines).length], ['', 1]);
    assert.equal(stage.counts.shadowRead, changed.filter(Boolean).length); stage.counts.shadowRead = 0;
    stage.turn();
    all.forEach((each, i) => { const now = state(each); assert.equal(now[0], first[i][0], '같은 defines'); assert.deepEqual(now.slice(1), first[i].slice(1)); assert.equal(stage.send(each), programs[i], '같은 셰이더'); });
  }
  assert.equal(stage.made.length, 5 + 3 + 3 + 2, '되돌릴 때 새로 엮지 않음');
  assert.deepEqual([water, sky, flat].map(({ material }) => material.version), [0, 0, 0]);
});
test('하나에서 다른 하나로 바로 바꿔도 셰이더를 다시 고르고, 그동안 게임이 올린 판은 지킨다', () => {
  const world = field(), { wall } = world, stage = machine([world.root]), plain = stage.send(wall);
  stage.turn('shadowRead', 'shadowOne'); const one = stage.send(wall);
  stage.turn('shadowRead', 'shadowNone'); const none = stage.send(wall);
  assert.equal(new Set([plain, one, none]).size, 3);
  assert.deepEqual([one, none].map(({ key }) => key.match(/LQ_SHADOW_\w+/g)), [['LQ_SHADOW_ONE'], ['LQ_SHADOW_NONE']]);
  wall.material.needsUpdate = true;
  const before = stage.picked.length;
  assert.equal(stage.send(wall), none); assert.equal(stage.send(wall), none);
  assert.equal(stage.picked.length, before + 1, '한 번만 다시 고름');
  stage.gate.close();
  assert.equal(wall.material.version, 4);
  assert.equal(stage.send(wall), plain);
});
test('원본을 비추는 재질은 그릴 때마다 원본을 베껴도 한 번만 고르고, 끄면 함께 돌아온다', () => {
  const world = field(), { wall } = world, own = wall.material, stage = machine([world.root]), { id, uuid } = new THREE.Material(), glass = mirrorOf(own, { id, uuid, onBeforeCompile() {}, customProgramCacheKey: () => 'glass' });
  const draw = () => { readMirror(glass, own); return stage.send(wall, glass); }, plain = draw(), { defines, version } = own;
  for (const both of [false, true]) {
    stage.turn('shadowRead', 'shadowOne');
    if (both) stage.send(wall);
    const from = stage.picked.length, one = draw();
    assert.notEqual(one, plain); assert.equal(draw(), one);
    assert.equal(stage.picked.length, from + 1);
    stage.turn();
    assert.deepEqual([glass.defines === defines, glass.version, own.defines === defines, own.version], [true, version, true, version], both ? '원본도 바뀐 뒤' : '비춘 것만');
    assert.equal(draw(), plain);
  }
});
test('켠 다음 장을 그리기 전에, 이미 엮은 재질의 셰이더를 종류마다 한 번 엮는다', () => {
  const world = field(), { root, wall, grass } = world, stage = machine([root]), twin = meshOf(wall.material), late = meshOf(new THREE.MeshStandardMaterial()), many = new THREE.InstancedMesh(box, wall.material, 2);
  root.add(twin, late, many);
  assert.equal(shaderKind(twin), shaderKind(wall));
  for (const each of [wall, grass, twin]) stage.send(each);
  stage.gate.before(root, {});
  assert.equal(stage.renderer.compiled, 0, '켜지 않았으면 엮지 않음');
  stage.turn('shadowRead', 'shadowNone');
  const { length } = stage.made;
  stage.gate.before(new THREE.Scene(), {});
  assert.equal(stage.renderer.compiled, 0, '다른 장면에서는 기다림');
  stage.gate.before(root, {}); stage.gate.before(root, {});
  assert.equal(stage.renderer.compiled, 1);
  assert.equal(stage.made.length - length, 3, '벽과 인스턴스 벽, 풀. 아직 쓰지 않은 재질은 뺌');
  for (const each of [wall, many, grass, twin]) stage.send(each);
  assert.equal(stage.made.length - length, 3, '그릴 때 새로 엮지 않음');
});
test('안개는 그리는 동안만 읽지 않는 셰이더를 들고, 값은 원본과 함께 쓴다', () => {
  const stage = machine([new THREE.Scene()]), fragmentShader = readFileSync(new URL('./world-real/film.js', import.meta.url), 'utf8');
  const own = new THREE.ShaderMaterial({ name: 'Film air', uniforms: { steps: { value: 20 } }, vertexShader: 'v', fragmentShader, depthTest: false, depthWrite: false }), quad = { isMesh: true, material: own }, seen = [];
  const draw = mesh => { seen.push(mesh.material); }, air = () => stage.gate.air(quad, {}, draw);
  assert.equal(air(), false);
  stage.turn('shadowRead', 'shadowOne'); assert.equal(air(), false, '한 번 읽기는 이미 걸음마다 한 번인 안개를 바꾸지 않음');
  stage.turn('shadowRead', 'shadowNone'); assert.deepEqual([air(), air()], [true, true]);
  const [twin] = seen;
  assert.deepEqual([seen[1] === twin, twin.uniforms === own.uniforms, twin.fragmentShader.includes('texture(shadowMap'), twin.depthTest, quad.material === own], [true, true, false, false, true]);
  assert.throws(() => stage.gate.air(quad, {}, () => { throw new Error('그리다 멈춤'); }));
  assert.equal(quad.material, own);
  assert.equal(stage.counts.shadowReadAir, 2);
  stage.turn(); assert.equal(air(), false);
});

test('스위치 창구로 켜고 끈다. 건카메라와 그림자를 그리는 재질은 건드리지 않는다', async t => {
  const group = () => new THREE.Group(), given = globalThis.shadowReadWorld = { enemies: [], enemySharedMuzzleLight: {}, crushedWrecks: [], enemyGroup: group(), fcsLinesGroup: group(), muzzleFlashes: [], shtoraLight: {}, tankRoot: group(), batches: { sync() {} }, sprites: { sync() {} }, scene: group(), ink: { mesh: {} }, field: {}, drawn: { begin() {}, end() {} } };
  const stubs = { '/enemies/assets.js': ['enemies', 'enemySharedMuzzleLight', 'crushedWrecks', 'enemyGroup', 'fcsLinesGroup', 'applyScorchedWreckMaterials'], '/units/index.js': ['fleet'], '/escort/mesh.js': ['escortMoves'], '/tank/hull.js': ['muzzleFlashes', 'shtoraLight', 'tankRoot'], '/battle/scene.js': ['batches', 'sprites', 'drawn', 'scene', 'camera'], '/battle/ink.js': ['ink'], '/field/hook.js': ['field'] };
  const hook = registerHooks({
    resolve(id, context, next) { const end = context.parentURL?.includes('/cheat/gate/') && Object.keys(stubs).find(each => id.endsWith(each)); return end ? { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(stubs[end].map(name => `export const ${name} = globalThis.shadowReadWorld.${name};`).join('')) } : next(id, context); },
    load(url, context, next) { const found = next(url, context); return url.endsWith('/gate/acts.js') ? { ...found, source: String(found.source).replace(/import\.meta\.glob\([^)]*\)/, '({})') } : found; },
  });
  const { openSwitches } = await import('./cheat/gate/switches.js').finally(() => hook.deregister());
  const world = field(), { root, wall } = world, sent = [], kept = new Map(), camera = { userData: {} };
  root.add(given.scene);
  const renderer = { properties: { get: material => { if (!kept.has(material)) kept.set(material, { uniforms: {}, programs: new Map() }); return kept.get(material); } }, shadowMap: {}, getRenderTarget: () => null, compile() { sent.push('엮기'); }, render() { sent.push('그리기'); }, renderBufferDirect: (_camera, _from, _geometry, material) => { sent.push(Object.keys(material.defines ?? {}).filter(name => name.startsWith('LQ')).join()); } };
  const battle = { view: { coverCell: () => [] }, picture() { send(); } }, send = (material = wall.material) => renderer.renderBufferDirect(camera, root, box, material, wall, null);
  const { switches } = openSwitches({ battle, renderer, navigation: { draw() {} }, lifetime: { defer: work => t.after(work) }, shadows() {} }), live = switches.open(), { defines, version } = wall.material;
  for (const id of ['shadowRead.one', 'shadowRead.none', 'shadowRead.facing']) assert.equal(live.missing(id), false);
  live.set(['shadowRead.one']);
  battle.picture();
  renderer.render(root, { userData: { mirrored: true } });
  renderer.render(root, camera); renderer.render(root, camera);
  send();
  send(Object.assign(new THREE.MeshDepthMaterial(), { defines: {} }));
  assert.deepEqual(sent.splice(0), ['', '그리기', '엮기', '그리기', '그리기', 'LQ_SHADOW_ONE', '']);
  assert.equal(live.counts().acts.shadowRead, 1);
  live.set([]);
  assert.deepEqual([wall.material.defines === defines, wall.material.version], [true, version]);
  send();
  assert.deepEqual(sent, ['']);
});

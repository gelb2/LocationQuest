// 정본: [기여도 분해](../../design/BATTLE-CANON.md#기여도-분해)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { makeGl } from '../../verification/three-frame-cost/blank-gl.mjs';
import { yard } from '../../verification/three-frame-cost/yard.mjs';
import { openPrecision } from './cheat/gate/precision-acts.js';
import { bare, lowered } from './cheat/parts/precision.js';

/** 붙인 셰이더와 그 글을 돌려주는 빈 WebGL2. */
function glWithSources() {
  const gl = makeGl(), attach = gl.attachShader;
  gl.attachShader = (program, shader) => { (program.shaders ??= []).push(shader); attach(program, shader); };
  gl.getAttachedShaders = program => program.shaders;
  gl.getShaderSource = shader => shader.text;
  return gl;
}
/** three.js 가 흉내 장면에서 실제로 만든 셰이더들. */
function drawnYard() {
  const gl = glWithSources(), made = yard(THREE, gl);
  made.frame();
  return { gl, ...made };
}
const textsOf = ({ program }) => program.shaders.map(({ text }) => text), pairOf = own => { const [vertex, fragment] = textsOf(own); return { vertex, fragment }; };
const words = text => text.replace(/precision (?:highp|mediump) (?:float|sampler2D);/g, '').replace(/\b(?:highp|mediump|lowp)\s+/g, '').replace(/\s+/g, ' ');
/** 살아 있는 줄에서 `이름` 을 선언한 곳의 정밀도. 적지 않았으면 그 자리의 기본 정밀도다. */
function levelOf(text, name) {
  const { code } = bare(text), at = code.search(new RegExp(`\\b(?:float|vec\\d|mat\\d|sampler\\w+)\\s+(?:\\w+\\s*,\\s*)*${name}\\b`));
  assert.ok(at >= 0, name + ' 의 선언이 없다');
  const said = code.slice(0, at).match(/\b(highp|mediump)\s+$/)?.[1], kind = code.slice(at).match(/^\w+/)[0], type = kind.startsWith('sampler') ? kind : 'float';
  return said ?? [...code.slice(0, at).matchAll(new RegExp(`\\bprecision\\s+(\\w+)\\s+${type}\\b`, 'g'))].at(-1)?.[1];
}

const head = 'precision highp float;\nprecision highp int;\nprecision highp sampler2D;\nprecision highp sampler2DShadow;\n';
const vertex = head + 'uniform float shared;\nstruct Lamp { vec3 place; float glow; };\nuniform Lamp lamps[ 2 ];\nuniform vec2 both, pair;\nvoid main() { gl_Position = vec4(shared); }';
const fragment = head + `uniform float shared, opacity;
struct Lamp { vec3 place; float glow; };
struct Spot { vec3 position; vec3 color; };
uniform Lamp lamps[ 2 ];
uniform vec3 diffuse; // 색
uniform sampler2D map; uniform sampler2D depthMap;
uniform sampler2DShadow shadowMap;
varying vec3 worldPosition; varying vec3 vNormal;
#define FEATURE 1
#if FEATURE > 1 || defined( MISSING )
  uniform vec2 nothing {
#endif
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float grey(vec3 rgb) { return dot(rgb, vec3(.3, .6, .1)); }
float along(vec3 p) { float sum = p.x + p.z; return sum; }
void main() {
  vec3 tint = diffuse * texture2D(map, vec2(.5)).rgb;
  vec3 from = worldPosition - lamps[0].place;
  float away = length(from); float dim = clamp(1. - away / 80., 0., 1.);
  float deep = texture2D(depthMap, vec2(.5)).r;
  vec3 facing = normalize(from);
  float carried; carried = along(from);
  gl_FragColor = vec4(tint * dim * grey(facing) * hash(worldPosition.xz) + deep, opacity);
}`;

test('색은 mediump 로 내리고 자리와 거리와 깊이와 해시는 highp 로 남긴다', () => {
  const low = lowered(fragment, vertex);
  assert.equal(words(low), words(fragment), '정밀도를 적는 낱말 말고는 글이 같다');
  for (const name of ['diffuse', 'tint', 'dim', 'map', 'vNormal', 'rgb', 'facing']) assert.equal(levelOf(low, name), 'mediump', name);
  for (const name of ['worldPosition', 'from', 'away', 'depthMap', 'deep', 'carried', 'sum', 'shadowMap']) assert.equal(levelOf(low, name), 'highp', name);
  assert.match(low, /precision highp float; precision highp sampler2D; mediump float hash\(vec2 p\)[^\n]*\} precision mediump float; precision mediump sampler2D;/, '해시는 통째로 highp 이고 그 뒤는 다시 mediump 다');
  assert.match(low, /highp float along\(highp vec3 p\)/, '자리를 받는 함수는 인자와 답을 함께 지킨다');
  assert.match(low, /\nfloat grey\(vec3 rgb\)/);
  assert.match(low, /precision highp int;/); assert.match(low, /precision highp sampler2DShadow;/);
});

test('꼭짓점 셰이더와 함께 쓰는 유니폼과 구조체는 정밀도가 같다', () => {
  const low = lowered(fragment, vertex);
  for (const name of ['shared', 'place', 'glow']) assert.equal(levelOf(low, name), levelOf(vertex, name), name);
  assert.match(low, /struct Spot \{ highp vec3 position; vec3 color; \}/, '혼자 쓰는 구조체는 자리만 지킨다');
});

test('풀지 못하는 글은 undefined 라 원래 셰이더를 그대로 쓴다', () => {
  assert.equal(lowered(head + 'void main() { gl_FragColor = vec4(1.);', vertex), undefined, '괄호의 짝');
  assert.equal(lowered(head + '#if WHAT ? 1 : 0\n#endif\n#if (1\n#endif\nvoid main() {}', vertex), undefined, '조건');
  assert.equal(lowered('precision mediump float;\nvoid main() {}', vertex), undefined, '이미 낮은 글');
});

test('three.js 가 만든 셰이더에서 두 단계가 함께 쓰는 유니폼의 정밀도가 모두 같다', () => {
  const { renderer } = drawnYard();
  let compared = 0;
  for (const own of renderer.info.programs) {
    const { vertex, fragment } = pairOf(own), low = lowered(fragment, vertex);
    assert.ok(low, own.type); assert.equal(words(low), words(fragment));
    const names = text => new Set([...bare(text).code.matchAll(/^\s*uniform\s+(?:highp\s+)?(?:float|vec\d|mat\d|sampler2D)\s+(\w+)/gm)].map(([, name]) => name)), other = names(vertex);
    for (const name of names(fragment)) if (other.has(name)) { compared++; assert.equal(levelOf(low, name), levelOf(vertex, name), `${own.type} ${name}`); }
    if (own.type !== 'MeshStandardMaterial') continue;
    for (const name of ['vViewPosition', 'fogFar', 'lightDistance']) assert.equal(levelOf(low, name), 'highp', name);
    for (const name of ['diffuse', 'roughness', 'vNormal']) assert.equal(levelOf(low, name), 'mediump', name);
  }
  assert.ok(compared > 10, String(compared));
});

/** 셰이더가 가리키는 것 전부. 켜고 끈 뒤 같은 물건인지 견준다. */
function snapshot(renderer) {
  const leaves = tree => tree.seq.flatMap(each => each.seq ? leaves(each) : [each]);
  return renderer.info.programs.map(own => ({ own, program: own.program, uniforms: own.getUniforms(), seen: leaves(own.getUniforms()).map(each => [each, each.addr, each.cache]) }));
}
const same = (now, before) => { assert.equal(now.length, before.length); now.forEach((each, i) => { for (const key of ['own', 'program', 'uniforms']) assert.equal(each[key], before[i][key]); each.seen.forEach((row, k) => row.forEach((value, j) => assert.equal(value, before[i].seen[k][j]))); }); };

test('켜면 그 셰이더로 그리고 끄면 같은 물건이 제자리로 돌아온다', () => {
  const { gl, renderer, frame } = drawnYard(), counted = [], said = [], before = snapshot(renderer), own = Object.hasOwn(gl, 'useProgram'), { useProgram } = gl;
  const precision = openPrecision(renderer, name => counted.push(name), text => said.push(text));
  let compiled = 0;
  const compile = gl.compileShader; gl.compileShader = shader => { compiled++; compile(shader); };
  const stop = precision.start(), deep = renderer.info.programs.filter(({ type }) => type === 'MeshDepthMaterial');
  assert.equal(compiled, before.length - deep.length, '깊이만 적는 셰이더 말고 모두 낮춘다');
  assert.ok(deep.length); for (const each of deep) assert.equal(each.program, before.find(({ own }) => own === each).program);
  assert.match(said.join(), /낮춤/);
  assert.equal(renderer.info.programs.length, before.length, 'three.js 가 세는 셰이더의 수는 그대로다');

  // 유니폼은 그때 걸린 셰이더의 자리로만 간다.
  gl.log = []; frame();
  let using, sent = 0;
  for (const line of gl.log) {
    using = line.match(/^useProgram\(#(\d+)/)?.[1] ?? using;
    const at = line.match(/^uniform\w+\(#(\d+):/)?.[1];
    if (at) { sent++; assert.equal(at, using, line); }
  }
  gl.log = null;
  assert.ok(sent > 100); assert.ok(counted.length > 0 && counted.every(name => name === 'precision'));

  stop();
  assert.equal(gl.useProgram, useProgram); assert.equal(Object.hasOwn(gl, 'useProgram'), own);
  same(snapshot(renderer), before);
  const count = counted.length; frame(); assert.equal(counted.length, count, '끈 뒤에는 세지 않는다');

  const again = compiled; precision.start()(); assert.equal(compiled, again, '다시 켤 때 새로 엮지 않는다');
  const gone = []; gl.deleteProgram = program => gone.push(program);
  precision.close(); precision.close();
  assert.equal(gone.length, before.length - deep.length, '쌍둥이만 지운다'); for (const { program } of before) assert.ok(!gone.includes(program));
  same(snapshot(renderer), before);
});

test('연결하지 못한 셰이더는 원래 것으로 두고 알린다', () => {
  const { gl, renderer } = drawnYard(), said = [], before = snapshot(renderer), ask = gl.getProgramParameter;
  gl.getProgramParameter = (program, name) => name === gl.LINK_STATUS && !before.some(each => each.program === program) ? false : ask(program, name);
  gl.getProgramInfoLog = () => '정밀도가 다름';
  const precision = openPrecision(renderer, () => {}, text => said.push(text));
  assert.equal(precision.start(), undefined, '바꾼 것이 없으면 되돌릴 것도 없다');
  same(snapshot(renderer), before);
  assert.match(said.join(), /연결 실패.*정밀도가 다름/); precision.close();
});

// 정본: [안개와 그리는 끝](../../design/RENDERING-STRATEGY-CANON.md#안개와-그리는-끝)
// 그리는 끝을 더한 재질과 더하지 않은 재질이 셰이더 하나를 함께 쓰면서 저마다 제 값으로 그리는지 본다. 셰이더의 수와 드로우콜은 진짜 three.js 가 준다.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as T from 'three';
import { makeGl } from '../../verification/three-frame-cost/blank-gl.mjs';
import { limitReach } from './world-real/draw-reach.js';
import { shareFrame } from './world-real/frame-values.js';
import { copyMaterial, mirrorOf } from './world-real/material-mirror.js';
import { stagesOf, staged } from './world-real/stage-paint.js';
import { farColour } from './world-real/wall-far.js';

const box = new T.BoxGeometry(), end = 432;
const paint = () => staged(new T.MeshStandardMaterial(), 'wall', (shader, stage) => { farColour()(shader); shader.fragmentShader += `\n// ${stage}`; });
const levels = material => { const set = stagesOf(material); set.refresh(1); return [material, set.pick(1, false), set.pick(2, false)]; };
const ending = () => { const reach = limitReach(new T.Group()); reach.aim(new T.Vector3(3, 0, 4), end); return reach; };
const written = (material, from = T.ShaderLib.standard) => { const { vertexShader, fragmentShader } = from, shader = { uniforms: {}, vertexShader, fragmentShader }; material.onBeforeCompile(shader); return shader; };
const times = (text, part) => text.split(part).length - 1;

/** `draw(재질들)` 은 재질을 차례대로 그리고, 드로우콜마다 그 셰이더가 쥔 [reachOn, drawEnd] 를 준다. */
function screen(t, shared) {
  const gl = Object.assign(makeGl(), { deleteFramebuffer() {}, deleteRenderbuffer() {} }), renderer = new T.WebGLRenderer({ canvas: gl.canvas, context: gl }), frame = shared ? shareFrame(renderer) : undefined, camera = new T.PerspectiveCamera(50, 2, .5, 500), light = new T.DirectionalLight(), held = {};
  let program, seen = [];
  camera.position.z = 20;
  t.after(() => { frame?.dispose(); renderer.dispose(); });
  gl.log = { push(line) {
    const used = line.match(/^useProgram\((#\d+)\)$/), value = line.match(/^uniform1f\((#\d+):(reachOn|drawEnd),(.*)\)$/);
    if (used) program = used[1];
    else if (value) (held[value[1]] ??= {})[value[2]] = Number(value[3]);
    else if (/^draw(Elements|Arrays)/.test(line)) seen.push([held[program]?.reachOn, held[program]?.drawEnd]);
  } };
  return {
    count: () => renderer.info.programs.length,
    programOf: material => renderer.properties.get(material).currentProgram,
    draw(materials) {
      const scene = new T.Scene();
      scene.add(light, ...materials.map((material, i) => Object.assign(new T.Mesh(box, material), { renderOrder: i })));
      seen = [];
      renderer.render(scene, camera);
      return seen;
    },
  };
}

for (const shared of [false, true]) test(`그리는 끝을 더한 벽과 더하지 않은 벽은 단계마다 셰이더 하나를 쓰고, 번갈아 그려도 제 값을 읽는다: 공용 값 ${shared ? '있음' : '없음'}`, t => {
  const { draw, count, programOf } = screen(t, shared), limited = paint(), whole = paint();
  ending().add(new T.Mesh(box, limited));
  const near = levels(limited), far = levels(whole), turns = near.flatMap((material, i) => [material, far[i], material, far[i]]);
  for (let turn = 0; turn < 2; turn++) {
    const seen = draw(turns);
    assert.deepEqual(seen.map(([on]) => on), [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0]);
    // 공용 값이 있으면 끝은 묶음에서 읽는다. 켜고 끄는 값은 그때도 재질마다 따로 올린다.
    for (const [on, at] of seen) if (shared) assert.equal(at, undefined); else if (on) assert.equal(at, end);
  }
  assert.equal(count(), 3, '가까움, LOD, 임포스터');
  near.forEach((material, i) => {
    assert.equal(programOf(material), programOf(far[i]));
    assert.equal(material.customProgramCacheKey(), far[i].customProgramCacheKey());
    const [one, other] = [material, far[i]].map(each => written(each));
    assert.deepEqual([one.vertexShader, one.fragmentShader], [other.vertexShader, other.fragmentShader]);
  });
});

test('이미 그린 벽에 나중에 더해도 새로 엮지 않고 다음 그림부터 모든 단계가 잘린다', t => {
  const { draw, count } = screen(t), wall = paint(), all = levels(wall), before = copyMaterial(wall);
  assert.deepEqual(draw([...all, before]).map(([on]) => on), [0, 0, 0, 0]);
  const programs = count(), reach = ending();
  reach.add(new T.Mesh(box, wall));
  const after = copyMaterial(wall);
  assert.deepEqual(draw([...all, before, after]).map(([on, at]) => on ? at : on), [end, end, end, 0, end], '더하기 전에 뜬 사본은 그대로고, 더한 뒤에 뜬 사본은 함께 잘린다');
  assert.equal(count(), programs);
  reach.aim(new T.Vector3(), 210);
  assert.deepEqual(draw(all), [[1, 210], [1, 210], [1, 210]], '움직인 끝을 따라간다');
});

test('단계가 없는 재질은 더했을 때만 다시 엮고, 더하지 않은 재질의 글과 열쇠는 그대로다', t => {
  const { draw, count, programOf } = screen(t), late = new T.MeshStandardMaterial(), other = new T.MeshStandardMaterial(), key = other.customProgramCacheKey(), wall = paint();
  assert.deepEqual(draw([late, other]), [[undefined, undefined], [undefined, undefined]]);
  assert.equal(count(), 1);
  const reach = ending();
  for (const material of [late, wall]) reach.add(new T.Mesh(box, material));
  assert.deepEqual(draw([late, other, late, wall]), [[1, end], [undefined, undefined], [1, end], [1, end]]);
  assert.equal(programOf(late), programOf(wall), '가까운 글이 같은 두 재질은 전처럼 함께 쓴다');
  assert.equal(count(), 2);
  assert.equal(other.customProgramCacheKey(), key);
  assert.equal(written(other).vertexShader, T.ShaderLib.standard.vertexShader);
});

test('단계 재질만 불러오면 three.js 의 기본 셰이더가 바뀌지 않는다', () => {
  // 이 파일은 셰이더를 고치는 frame-values.js 를 이미 불렀으므로 새 프로세스에서 본다.
  const code = `import * as T from 'three';
    const read = () => JSON.stringify([T.ShaderChunk, Object.entries(T.ShaderLib).map(([name, { vertexShader, fragmentShader }]) => [name, vertexShader, fragmentShader])]), before = read();
    await import('./world-real/stage-paint.js');
    process.stdout.write(String(read() === before));`;
  assert.equal(execFileSync(process.execPath, ['--input-type=module', '-e', code], { cwd: fileURLToPath(new URL('.', import.meta.url)), encoding: 'utf8' }), 'true');
});

test('그리는 끝의 글은 한 번만 적고, 깊이와 제 셰이더를 가진 재질에는 켜고 끄는 값을 넣지 않는다', () => {
  const reach = ending(), wall = paint(), { id, uuid } = new T.Material();
  const mirror = mirrorOf(wall, { id, uuid, onBeforeCompile: (shader, renderer) => wall.onBeforeCompile(shader, renderer), customProgramCacheKey: () => wall.customProgramCacheKey() + '|mirror' });
  const depth = new T.MeshDepthMaterial(), own = new T.ShaderMaterial({ uniforms: { drawEnd: { value: 9 } } }), stranger = new T.ShaderMaterial();
  for (const material of [mirror, depth, own, stranger]) reach.add(new T.Mesh(box, material));
  const [glass, base] = [mirror, wall].map(material => written(material));
  for (const { vertexShader } of [glass, base]) {
    for (const part of ['uniform float reachOn;', 'uniform float drawEnd;', '> drawEnd', 'batchingMatrix * reachAt', 'instanceMatrix * reachAt']) assert.equal(times(vertexShader, part), 1, part);
  }
  assert.deepEqual([glass.uniforms.reachOn.value, base.uniforms.reachOn.value], [1, 0], '비춘 재질에만 더하면 원본은 꺼진 채다');
  const deep = written(depth, T.ShaderLib.depth);
  assert.deepEqual([times(deep.vertexShader, '> drawEnd'), times(deep.vertexShader, 'reachOn'), 'reachOn' in deep.uniforms, deep.uniforms.drawEnd.value], [1, 0, false, end]);
  assert.deepEqual([own.uniforms.drawEnd.value, 'reachOn' in own.uniforms, Object.keys(stranger.uniforms)], [end, false, []]);
});

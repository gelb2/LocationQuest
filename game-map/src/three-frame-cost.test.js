// 정본: [three.js의 한 장 계산](../../design/RENDERING-STRATEGY-CANON.md#threejs의-한-장-계산)
// 고친 three.js 와 원래 three.js 로 같은 장면을 그려, 드로우콜마다 GPU가 갖는 값과 명령이 같은지 본다.
import assert from 'node:assert/strict';
import { readFileSync, rmSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { depthEdits } from '../tools/three-depth-programs.mjs';
import { edits, lighten } from '../tools/three-frame-cost.mjs';
import { makeGl } from '../../verification/three-frame-cost/blank-gl.mjs';
import { yard } from '../../verification/three-frame-cost/yard.mjs';

const build = join(dirname(createRequire(import.meta.url).resolve('three')), 'three.module.js'), text = readFileSync(build, 'utf8');
/** 깊이 항목은 셰이더의 수를 바꾸고, 빈 WebGL 은 쓰지 않는 그림도 살아 있는 유니폼으로 센다. 그래서 깊이 항목을 양쪽에서 빼고 한 번, 양쪽에 넣고 한 번 견준다. 깊이 항목과 원래 three.js 는 depth-programs.test.js 에서 견준다. */
const pairs = [
  ['원래 three.js 와 깊이 항목을 뺀 빌드', async () => THREE, t => lighter(t, edits.filter(edit => !depthEdits.includes(edit)))],
  ['깊이 항목만 넣은 three.js 와 전체 빌드', t => lighter(t, depthEdits), t => lighter(t)],
];
/** 같은 시험을 두 쌍으로 돌린다. */
function paired(name, run) {
  for (const [pair, base, changed] of pairs) test(`${name}: ${pair}`, async t => run(await base(t), await changed(t)));
}
async function lighter(t, list) {
  const folder = mkdtempSync(join(tmpdir(), 'three-')), file = join(folder, 'three.mjs');
  t.after(() => rmSync(folder, { recursive: true }));
  writeFileSync(file, lighten(text, list).replaceAll('./three.core.js', pathToFileURL(join(dirname(build), 'three.core.js')).href));
  return import(pathToFileURL(file).href);
}
/** 유니폼은 셰이더마다 마지막에 올린 값을 드로우콜 앞에 펼치고, 나머지 명령은 그대로 둔다. */
function drawn(log) {
  const held = new Map(), out = [];
  let program = '', sent = 0;
  for (const line of log) {
    const name = line.slice(0, line.indexOf('('));
    if (/^uniform/.test(name)) { if (line.includes(':lightProbe')) sent++; held.get(program).set(line.slice(line.indexOf('(') + 1, line.indexOf(',')), line); continue; }
    if (name === 'useProgram') { program = line; if (!held.has(program)) held.set(program, new Map()); }
    if (/^draw(Arrays|Elements)/.test(name)) out.push([...held.get(program).values()].sort().join('\n'));
    out.push(line);
  }
  return { out, sent };
}
function film(three, frames, during) {
  const gl = makeGl(), place = yard(three, gl), log = gl.log = [];
  for (let i = 0; i < frames; i++) { place.frame(); during?.(place, i, three); }
  return drawn(log);
}
function same(a, b) {
  const at = a.out.findIndex((line, i) => line !== b.out[i]);
  assert.equal(at, -1, at < 0 ? '' : `${at}번째 명령이 다르다\n${a.out[at]}\n${b.out[at]}`);
  assert.equal(a.out.length, b.out.length);
}

paired('같은 장면에서 드로우콜마다 명령과 셰이더의 값이 원래와 같다', (base, other) => {
  const plain = film(base, 24), light = film(other, 24);
  assert.ok(plain.out.length > 5e4);
  same(plain, light);
});

paired('도형과 재질을 치우고 다시 만들어도, 그림을 그리다 다른 그림을 그려도 원래와 같다', (base, other) => {
  const during = ({ renderer, scene, meshes, mats, other: eye, target }, i, three) => {
    if (i % 4 === 1) { const mesh = meshes[i * 3]; mesh.geometry.dispose(); mesh.geometry = new three.BoxGeometry(i, 2, 3); mesh.geometry.setAttribute('color', new three.BufferAttribute(new Float32Array(72).fill(.4), 3)); }
    if (i % 5 === 2) { mats[i].dispose(); meshes[522 + i].dispose(); meshes[i * 11].geometry.dispose(); }
    if (i === 6) { let inside = false; meshes[200].onBeforeRender = () => { if (inside) return; inside = true; const back = renderer.getRenderTarget(); renderer.setRenderTarget(target); renderer.render(scene, eye); renderer.setRenderTarget(back); inside = false; }; }
  };
  same(film(base, 20, during), film(other, 20, during));
});

paired('같은 재질을 이어 그리는 묶음 메시, 뼈대, 모양 바꿈, 직접 쓴 셰이더도 원래와 같다', (base, other) => {
  const kinds = new Set();
  const during = (place, i, three) => {
    const { scene, camera } = place;
    if (!i) {
      const picture = new three.DataTexture(new Uint8Array(16).fill(90), 2, 2), standard = new three.MeshStandardMaterial({ map: picture, normalMap: picture }), box = new three.BoxGeometry(3, 3, 3), add = mesh => { mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh); kinds.add(mesh.isBatchedMesh ? 'BatchedMesh' : mesh.type); return mesh; };
      picture.needsUpdate = true;
      for (let n = 0; n < 2; n++) {
        const batched = add(new three.BatchedMesh(2, 48, 72, standard)), id = batched.addGeometry(box);
        batched.addInstance(id); batched.setMatrixAt(batched.addInstance(id), new three.Matrix4().makeTranslation(n, 4, 0));
        const bone = new three.Bone(), skin = box.clone();
        skin.setAttribute('skinIndex', new three.BufferAttribute(new Uint16Array(96), 4)); skin.setAttribute('skinWeight', new three.BufferAttribute(new Float32Array(96).fill(.25), 4));
        const skinned = add(new three.SkinnedMesh(skin, standard)); skinned.add(bone); skinned.bind(new three.Skeleton([bone]));
        const bent = box.clone(); bent.morphAttributes.position = [box.attributes.position.clone()]; add(new three.Mesh(bent, standard)).morphTargetInfluences[0] = n;
        const woven = new three.BufferGeometry(), rows = new three.InterleavedBuffer(new Float32Array(18).fill(n), 6);
        woven.setAttribute('position', new three.InterleavedBufferAttribute(rows, 3, 0)); woven.setAttribute('normal', new three.InterleavedBufferAttribute(rows, 3, 3)); add(new three.Mesh(woven, standard));
      }
      const own = new three.ShaderMaterial({ lights: true, uniforms: three.UniformsUtils.merge([three.UniformsLib.lights, { tone: { value: 0 }, picture: { value: null } }]), vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: '#include <common>\n#include <lights_pars_begin>\nuniform float tone; uniform sampler2D picture;\nvoid main() { gl_FragColor = texture2D(picture, vec2(tone)) + vec4(ambientLightColor, 1.); }' });
      own.uniforms.picture.value = picture;
      for (let n = 0; n < 3; n++) add(new three.Mesh(box, own)).onBeforeRender = () => { own.uniforms.tone.value = n + camera.position.x; own.uniformsNeedUpdate = true; };
    }
  };
  const plain = film(base, 9, during);
  same(plain, film(other, 9, during));
  assert.deepEqual([...kinds].sort(), ['BatchedMesh', 'Mesh', 'SkinnedMesh']);
});

paired('한 그림에서 셰이더를 다시 고를 때 빛의 값을 되풀이해 올리지 않는다', (base, other) => {
  const sent = three => {
    const gl = makeGl(), place = yard(three, gl);
    place.meshes.forEach((mesh, i) => { mesh.renderOrder = i % 5; });
    for (let i = 0; i < 3; i++) place.frame();
    gl.log = [];
    place.frame();
    return drawn(gl.log);
  };
  const plain = sent(base), light = sent(other);
  same(plain, light);
  assert.ok(light.sent && light.sent < plain.sent / 2, `빛의 값을 올린 횟수 ${plain.sent} → ${light.sent}`);
});

test('three.js 의 글이 달라지면 빌드를 멈춘다', () => {
  assert.throws(() => lighten(text.replace('refreshLights = true;', 'refreshLights = 1;')), /찾지 못했습니다/);
  assert.throws(() => lighten(lighten(text)), /찾지 못했습니다/);
});

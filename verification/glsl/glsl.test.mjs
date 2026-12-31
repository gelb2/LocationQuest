// 정본: [모든 오브젝트의 네 조건](../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
import assert from 'node:assert/strict';
import test from 'node:test';
import { DataTexture, Float32BufferAttribute, InstancedBufferGeometry, Mesh, OrthographicCamera, ShaderMaterial } from 'three';
import { readPicture } from '../../game-map/src/ads/art.js';
import { compile } from './compile.mjs';
import { canvasOf, programOf } from './draw.mjs';
import { gone, runtime } from './runtime.mjs';

const run = (text, values = {}) => { const all = { out1: 0, ...values }; compile(`varying float out1; ${text}`).run(runtime)(all); return all.out1; };

test('셰이더 글을 기기처럼 셈하고 형이 맞지 않는 글은 에러로 멈춘다', () => {
  assert.equal(run('float twice(float a) { return a * 2.; } void main() { vec2 p = vec2(1., 2.); p.xy += vec2(3., twice(p.y)); out1 = p.x * 10. + p.y; }'), 46);
  assert.equal(run('void main() { mat2 m = mat2(1., 2., 3., 4.); out1 = (m * vec2(1., 1.)).y; }'), 6);
  assert.equal(run('void main() { int i = 7; out1 = 0.; for (int k = 0; k < 3; k++) out1 += float(i / 2); if (out1 > 8.) { out1 = -out1; } }'), -9);
  assert.throws(() => run('void main() { if (1. > 0.) discard; }'), error => error === gone);
  for (const wrong of ['out1 = 1;', 'out1 = 1. + 1;', 'vec2 p = vec3(1.);', 'out1 = missing;', 'vec3 p = vec2(1.) + vec3(1.);', 'float a = 1.; float a = 2.;', 'vec2 p = vec2(0.); p.xx = p;', 'out1 = mod(3, 2);']) assert.throws(() => compile(`varying float out1; void main() { ${wrong} }`), TypeError, wrong);
});

test('아르고스 광고 셰이더의 텍셀 경계는 두 축을 각각 반 텍셀 안쪽으로 자른다', () => {
  const boundary = readPicture.match(/vec2 point = origin \+ clamp\([^;]+;/u)?.[0];
  assert.ok(boundary);
  const result = run(`void main() {
    vec2 origin = vec2(6., 6.), pixel = vec2(-4., 100.);
    vec4 cell = vec4(24., 32., 0., 0.);
    ${boundary}
    out1 = point.x * 100. + point.y;
  }`);
  assert.equal(result, 687.5);
});

test('네모 하나를 그리면 화소를 빈틈과 겹침 없이 한 번씩 칠하고 읽은 수를 센다', () => {
  const quad = new InstancedBufferGeometry();
  quad.setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  quad.setIndex([0, 1, 2, 0, 2, 3]);
  quad.instanceCount = 2;
  const texture = new DataTexture(new Uint8Array([255, 0, 0, 255]), 1, 1);
  const mesh = new Mesh(quad, new ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { map: { value: texture } },
    vertexShader: 'varying vec2 at; void main() { at = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform sampler2D map; varying vec2 at; void main() { if (at.x > 0.) discard; gl_FragColor = vec4(texture2D(map, at).rgb, .5); }' }));
  // 직교 카메라의 w 는 1 이라 가까운 면을 그보다 앞에 둔다.
  const camera = new OrthographicCamera(-1, 1, 1, -1, .5, 10);
  camera.position.z = 5;
  const canvas = canvasOf(16, 16), counts = canvas.draw(mesh, camera, { program: programOf(mesh.material) });
  assert.deepEqual(counts, { instances: 2, vertices: 8, vertexReads: 0, started: 512, kept: 256, reads: 256 });
  assert.deepEqual(canvas.mean().map(value => Number(value.toFixed(4))), [.375, 0, 0, .375]);
});

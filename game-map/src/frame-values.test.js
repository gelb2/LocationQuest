import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { forgetLight, frameFloats, frameLight, giveFrame, orShared, shareFrame, writeFrame } from './world-real/frame-values.js';

const near = (got, want) => got.forEach((value, i) => assert.ok(Math.abs(value - want[i]) < 1e-5, `${got} ≠ ${want}`));
function stage() {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(), lamp = frameLight(new THREE.PointLight(0xffffff, 3, 18, 2)), sun = frameLight(new THREE.DirectionalLight());
  camera.position.set(0, 0, 10); lamp.position.set(1, 2, 3); lamp.color.setRGB(1, .5, .25);
  sun.castShadow = true; sun.shadow.matrix.makeTranslation(7, 8, 9);
  scene.add(lamp, sun); scene.updateMatrixWorld(); camera.updateMatrixWorld();
  return { scene, camera, lamp, sun, done() { forgetLight(lamp); forgetLight(sun); } };
}

test('카메라와 점광과 그림자를 정한 자리에 적는다', () => {
  const { scene, camera, lamp, done } = stage(), out = new Float32Array(frameFloats);
  giveFrame({ drawAim: { value: new THREE.Vector3(4, 5, 6) }, drawEnd: { value: 800 } });
  writeFrame(out, scene, camera);
  near([...out.slice(12, 15)], [0, 0, -10]);
  near([...out.slice(16, 19)], [0, 0, 10]);
  near([...out.slice(32, 35)], [7, 8, 9]);
  near([...out.slice(36, 44)], [1, 2, -7, 18, 3, 1.5, .75, 2]);
  near([...out.slice(44, 100)], Array(56).fill(0));
  near([...out.slice(100, 104)], [4, 5, 6, 800]);
  assert.equal(out[19], 1, '켜진 점광의 수');
  lamp.visible = false; writeFrame(out, scene, camera);
  near([...out.slice(36, 44)], Array(8).fill(0));
  assert.equal(out[19], 0);
  lamp.visible = true; writeFrame(out, new THREE.Scene(), camera);
  near([...out.slice(36, 44)], Array(8).fill(0));
  done();
});

test('그림마다 한 번 올리고, 안에서 다른 그림을 그린 뒤에는 바깥 값을 다시 올린다', () => {
  const { scene, camera, done } = stage(), other = camera.clone(), sent = [], bound = [], shaders = [];
  other.position.x = 50; other.updateMatrixWorld();
  const gl = { UNIFORM_BUFFER: 1, createBuffer: () => ({}), bindBuffer() {}, bufferData() {}, bindBufferBase: (kind, slot, buffer) => bound.push(buffer), bufferSubData: (kind, from, data) => sent.push(data[16]), deleteBuffer() {}, shaderSource: (shader, text) => shaders.push(text) };
  const drawn = [], renderer = { getContext: () => gl, renderBufferDirect: (eye, from, geometry, material, object) => { drawn.push(object); object?.(); }, render(from, eye) { this.renderBufferDirect(eye, null); this.renderBufferDirect(eye, from, 0, 0, inside); inside = undefined; this.renderBufferDirect(eye, from); this.renderBufferDirect(eye, from); } };
  let inside = () => renderer.render(scene, other);
  const outside = inside, plain = renderer.render, shared = shareFrame(renderer, 3);
  inside = () => { inside = undefined; outside(); };
  renderer.render(scene, camera);
  assert.deepEqual(sent, [0, 50, 0]);
  assert.equal(new Set(bound.slice(1)).size, 3);
  gl.shaderSource(null, '#version 300 es\nvoid main(){}');
  assert.match(shaders[0], /^#version 300 es\n#define FRAME_VALUES\n/);
  shared.dispose();
  assert.equal(renderer.render, plain);
  done();
});

test('화면에 색을 내는 재질만 묶음을 읽는다', () => {
  for (const name of ['standard', 'physical', 'lambert', 'basic']) assert.match(THREE.ShaderLib[name].fragmentShader, /^#define FRAME_SURFACE/);
  for (const name of ['depth', 'distance', 'points']) assert.doesNotMatch(THREE.ShaderLib[name].fragmentShader, /FRAME_SURFACE/);
  assert.match(orShared('uniform float a;'), /#include <common>\n#ifndef FRAME_SHARED\nuniform float a;\n#endif/);
});

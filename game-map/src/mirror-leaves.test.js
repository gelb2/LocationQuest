// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { leaveMirror, mirrorPixels } from './world-real/mirror-leaves.js';
import { detailLayer, skywardLayer } from './world-real/detail-range.js';
import { narrowest, spanPixels, spanSender, steps } from './world-real/part-spans.js';
import { sharedMirror } from './world-real/water.js';

const paint = () => new THREE.MeshStandardMaterial();
const flat = new Set([paint()]);
const mesh = (name, material = paint()) => { const made = new THREE.Mesh(new THREE.BoxGeometry(), material); made.name = name; return made; };
const sees = (camera, made) => camera.layers.test(made.layers);
/** 화면 카메라가 보는 층을 모두 켜고 거울의 카메라를 받는다. */
function eyes() {
  const eye = new THREE.PerspectiveCamera(), sun = new THREE.OrthographicCamera();
  for (const layer of [detailLayer, skywardLayer]) eye.layers.enable(layer);
  sun.layers.enable(skywardLayer);
  const drawn = [], shared = sharedMirror(64), blank = { getRenderTarget: () => null, setRenderTarget() {}, clear() {}, render: (_, camera) => drawn.push(camera), xr: { enabled: false }, shadowMap: {}, state: { buffers: { depth: { setMask() {} } } }, outputColorSpace: '', toneMapping: 0 };
  eye.position.set(0, 20, 30); eye.lookAt(0, 0, 0); eye.updateMatrixWorld();
  shared.draw(blank, new THREE.Scene(), eye, 0, 0, 0);
  shared.dispose();
  return { eye, sun, mirror: drawn[0] };
}

test('건물, 다리, 나무와 물가의 땅, 벽, 갈대는 물에 비치고 물결에서 알아볼 수 없는 것은 비치지 않는다', () => {
  const root = new THREE.Group(), moving = new THREE.Group(), { eye, sun, mirror } = eyes();
  moving.userData.moving = true;
  moving.add(mesh('Moving cars'));
  const keep = ['Building parts', 'Building part walls', 'Viaduct concrete', 'Distant trees', 'Brook walls', 'Bank stones', ''].map(name => mesh(name)), lamps = new THREE.Points();
  const drop = [...['Close grass', 'Street records', 'Road words', 'Building foundations', 'Tunnel earth'].map(name => mesh(name)), mesh('', [...flat][0])];
  root.add(moving, lamps, ...keep, ...drop);
  leaveMirror(root, flat);
  for (const made of [...keep, lamps]) assert.ok(sees(mirror, made), made.name);
  for (const made of [...drop, moving.children[0]]) {
    assert.ok(!sees(mirror, made), made.name);
    assert.ok(sees(eye, made) && sees(sun, made), `${made.name}: 화면과 그림자에는 나온다`);
  }
});

test('세부 층에 있는 것은 그 층에 남는다', () => {
  const root = new THREE.Group(), detail = mesh('Close grass');
  detail.layers.set(detailLayer);
  root.add(detail);
  leaveMirror(root, flat);
  assert.equal(detail.layers.mask, 1 << detailLayer);
});

test('거울의 그림에만 더 굵은 화소로 고른 구간을 보낸다', () => {
  assert.ok(mirrorPixels > spanPixels);
  assert.equal(narrowest(eyes().mirror, false), mirrorPixels);
  const asked = [], gl = { getExtension: () => ({ multiDrawElementsWEBGL: (mode, counts, from, type, starts, begin, drawn) => asked.push([...counts].slice(0, drawn)) }), drawElements() {}, drawArrays() {} };
  const renderer = { getContext: () => gl, info: { update() {} }, properties: { get: () => ({}) }, getRenderTarget: () => ({ height: 640 }), getDrawingBufferSize: size => size.set(640, 640) };
  const sender = spanSender(renderer), geometry = new THREE.BufferGeometry();
  geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(300), 1));
  // 단계마다 꼭짓점이 18개씩 준다.
  const sizes = Uint32Array.from({ length: steps }, (_, level) => 300 - level * 18);
  geometry.userData.spans = { count: 1, start: new Uint32Array([0]), sizes, boxes: new Float32Array([-1, -1, -1, 1, 1, 1]) };
  const made = new THREE.Mesh(geometry, paint()), camera = new THREE.PerspectiveCamera(50, 1, .1, 1000);
  camera.position.z = 60; camera.updateMatrixWorld();
  sender.attach(made);
  const send = () => { made.onBeforeRender(renderer, null, camera); gl.drawElements(4, 300, 5123, 0); made.onAfterRender(); return asked.at(-1)[0]; };
  const plain = send();
  camera.userData.mirrored = true;
  const mirrored = send();
  sender.close();
  assert.ok(mirrored < plain, `거울 ${mirrored}, 화면 ${plain}`);
});

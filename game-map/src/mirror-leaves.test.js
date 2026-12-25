import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { leaveMirror } from './world-real/mirror-leaves.js';
import { detailLayer, skywardLayer } from './world-real/detail-range.js';
import { mirrorPixels, spanPixels, spanSender, steps } from './world-real/part-spans.js';
import { sharedMirror } from './world-real/water.js';

const paint = () => new THREE.MeshStandardMaterial();
const flat = new Set([paint()]), ground = { terrain: paint(), wetBank: paint() }, rules = { flat, ground, waterY: 4 };
const mesh = (name, material = paint(), change = () => {}) => { const made = new THREE.Mesh(new THREE.BoxGeometry(), material); made.name = name; change(made); return made; };
const sees = (camera, made) => camera.layers.test(made.layers);
/** 거울이 그리는 카메라. 화면 카메라가 보는 층을 모두 켜고 거울을 거친다. */
function eyes() {
  const eye = new THREE.PerspectiveCamera(), sun = new THREE.OrthographicCamera();
  for (const layer of [detailLayer, skywardLayer]) eye.layers.enable(layer);
  sun.layers.enable(skywardLayer);
  const mirror = new THREE.PerspectiveCamera();
  mirror.layers.enable(detailLayer); mirror.layers.enable(skywardLayer);
  mirror.layers.disable(detailLayer); mirror.layers.disable(skywardLayer);
  return { eye, sun, mirror };
}

test('건물, 다리, 나무, 하늘은 물에 비치고 물결에서 알아볼 수 없는 것은 비치지 않는다', () => {
  const root = new THREE.Group(), moving = new THREE.Group(), { eye, sun, mirror } = eyes();
  moving.userData.moving = true;
  moving.add(mesh('Moving cars'));
  const keep = [mesh('Building parts'), mesh('Building part walls'), mesh('Viaduct concrete'), mesh('Distant trees'), mesh('', paint(), made => { made.userData.support = true; }), mesh('')];
  const drop = [mesh('Close grass'), mesh('Street records'), mesh('Road words'), mesh('Building foundations'), mesh('Brook walls'), mesh('Shore reeds'), mesh('Shore stones'),
    mesh('', [...flat][0]), mesh('', ground.wetBank), mesh('', paint(), made => { made.userData.rails = true; }), mesh('', new THREE.MeshBasicMaterial({ transparent: true })), new THREE.Points()];
  root.add(moving, ...keep, ...drop);
  leaveMirror(root, rules);
  for (const made of keep) assert.ok(sees(mirror, made), made.name);
  for (const made of [...drop, moving.children[0]]) {
    assert.ok(!sees(mirror, made), made.name);
    assert.ok(sees(eye, made) && sees(sun, made), `${made.name}: 화면과 그림자에는 나온다`);
  }
});

test('땅은 수면에서 25m 넘게 솟은 조각에서만 물에 비친다', () => {
  const land = top => { const made = mesh('', ground.terrain); made.geometry.translate(0, top - .5, 0); made.geometry.computeBoundingBox(); return made; };
  const low = land(20), high = land(60), root = new THREE.Group();
  root.add(low, high);
  leaveMirror(root, rules);
  assert.equal(low.layers.isEnabled(skywardLayer), true);
  assert.equal(high.layers.mask, 1);
});

test('세부 층에 있는 것은 그 층에 남는다', () => {
  const root = new THREE.Group(), detail = mesh('Close grass');
  detail.layers.set(detailLayer);
  root.add(detail);
  leaveMirror(root, rules);
  assert.equal(detail.layers.mask, 1 << detailLayer);
});

test('거울의 그림에만 더 굵은 화소로 고른 구간을 보낸다', () => {
  assert.ok(mirrorPixels > spanPixels);
  const asked = [], gl = { getExtension: () => ({ multiDrawElementsWEBGL: (mode, counts, from, type, starts, begin, drawn) => asked.push([...counts].slice(0, drawn)) }), drawElements() {}, drawArrays() {} };
  let now = null;
  const renderer = { getContext: () => gl, info: { update() {} }, properties: { get: () => ({}) }, getRenderTarget: () => now, getDrawingBufferSize: size => size.set(640, 640) };
  const sender = spanSender(renderer), geometry = new THREE.BufferGeometry();
  geometry.setIndex(new THREE.BufferAttribute(new Uint16Array(300), 1));
  // 단계마다 꼭짓점이 18개씩 준다.
  const sizes = Uint32Array.from({ length: steps }, (_, level) => 300 - level * 18);
  geometry.userData.spans = { count: 1, start: new Uint32Array([0]), sizes, boxes: new Float32Array([-1, -1, -1, 1, 1, 1]) };
  const made = new THREE.Mesh(geometry, paint()), camera = new THREE.PerspectiveCamera(50, 1, .1, 1000);
  camera.position.z = 60; camera.updateMatrixWorld();
  sender.attach(made);
  const send = () => { made.onBeforeRender(renderer, null, camera); gl.drawElements(4, 300, 5123, 0); made.onAfterRender(); return asked.at(-1)[0]; };
  now = { height: 640 };
  const plain = send();
  now = { height: 640, mirrored: true };
  const mirrored = send();
  sender.close();
  assert.ok(mirrored < plain, `거울 ${mirrored}, 화면 ${plain}`);
});

test('강의 거울은 자기 그림에 거울 표시를 단다', () => {
  const mirror = sharedMirror(64);
  assert.equal(mirror.texture.renderTarget.mirrored, true);
  mirror.dispose();
});

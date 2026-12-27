import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { environmentLight, evenRuns, parts } from './world-real/environment-light.js';
import { sunLight } from './lighting.js';

/** 그리기를 실행하지 않고 어디에 무엇을 그렸는지만 적는 렌더러. */
function recorder() {
  const drawn = [], held = new Map();
  let bound = [null, 0, 0];
  const properties = { get(key) { if (!held.has(key)) held.set(key, {}); return held.get(key); } };
  const setUp = target => { const own = properties.get(target); if (own.__webglFramebuffer) return; own.__webglFramebuffer = [{}]; properties.get(target.texture).__webglTexture = {}; };
  return {
    drawn, properties, coordinateSystem: THREE.WebGLCoordinateSystem, isWebGLRenderer: true, autoClear: true, xr: { enabled: false },
    state: { buffers: { depth: { getReversed: () => false } } },
    getRenderTarget: () => bound[0], getActiveCubeFace: () => bound[1], getActiveMipmapLevel: () => bound[2],
    setRenderTarget(target, face = 0, level = 0) { bound = [target, face, level]; if (target) setUp(target); },
    initRenderTarget: setUp,
    render(object, camera) {
      const [target, face, level] = bound, { material } = object;
      drawn.push({ target, gpu: properties.get(target.texture).__webglTexture, face, level, name: material.name, size: target.viewport.z, turn: camera.matrixWorld.toArray().join(),
        values: Object.entries(material.uniforms).filter(([name]) => name !== 'envMap').map(([name, { value }]) => name + JSON.stringify(value)).join(), source: material.uniforms.envMap?.value });
    },
  };
}
const at = minute => sunLight({ day: 225, minute });
const told = ({ face, level, name, size, turn, values, source }) => ({ face, level, name, size, turn, values, source: source?.uuid });

test('나눠 만든 하늘은 한 번에 만든 하늘과 같은 그리기를 같은 순서로 한다', () => {
  const renderer = recorder(), sky = environmentLight(renderer);
  sky.draw(at(540));
  renderer.drawn.length = 0;
  sky.draw(at(600));
  const once = renderer.drawn.splice(0);
  sky.start(at(600));
  while (sky.busy) sky.step();
  assert.deepEqual(renderer.drawn.map(told), once.map(told));
});

test('다 만든 뒤에만 갈아 끼우고, 재질이 잡고 있는 텍스처는 그대로다', () => {
  const renderer = recorder(), sky = environmentLight(renderer);
  sky.draw(at(540));
  const { texture } = sky, gpu = () => renderer.properties.get(texture).__webglTexture;
  for (const minute of [560, 580, 600]) {
    const shown = gpu();
    renderer.drawn.length = 0;
    sky.start(at(minute));
    for (let i = 0; i < parts; i++) {
      assert.equal(gpu(), shown);
      assert.ok(sky.busy);
      sky.step();
    }
    assert.ok(!sky.busy);
    assert.notEqual(gpu(), shown);
    assert.ok(renderer.drawn.every(draw => draw.gpu !== shown));
    assert.equal(sky.texture, texture);
  }
});

test('나누던 중에 한 번에 만들면 나누던 것을 버린다', () => {
  const renderer = recorder(), sky = environmentLight(renderer);
  sky.draw(at(540));
  const { texture } = sky, shown = renderer.properties.get(texture).__webglTexture;
  sky.start(at(560));
  sky.step();
  sky.draw(at(700));
  assert.ok(!sky.busy);
  assert.equal(renderer.properties.get(texture).__webglTexture, shown);
});

test('네 번의 일은 고르다', () => {
  // 256² 하늘: 단계마다 한 면의 화소 수 x 화소마다 읽는 수.
  const costs = [[256, 1], [128, 256], [64, 256], [32, 768], [16, 768], [8, 768]].flatMap(([size, reads]) => Array(6).fill(size * size * reads)), first = 256 * 256 * 6 * 4;
  const ends = evenRuns(costs, parts, first), whole = costs.reduce((sum, cost) => sum + cost, first);
  assert.equal(ends.at(-1), costs.length);
  let from = 0;
  ends.forEach((end, n) => {
    const run = costs.slice(from, end).reduce((sum, cost) => sum + cost, n ? 0 : first);
    assert.ok(run < whole / parts * 1.3, `${n}번째 ${(run / whole).toFixed(2)}`);
    from = end;
  });
});

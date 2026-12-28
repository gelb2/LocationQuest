// 정본: [묶어 그리는 적](../../design/BATTLE-CANON.md#묶어-그리는-적)
import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import * as T from 'three';
import { assets, fleet, game, stockAll } from './battle-unit-stock.fixture.mjs';

const { drawn } = await import('./battle/scene.js'), { ShaderLib } = T;
const made = await stockAll(), { crowd } = made, all = Object.entries(fleet).flatMap(([kind, specs]) => specs.map(spec => ({ kind, spec }))), tiers = new Map();
// 잇기 전에 기종마다 따로 그리던 구간의 삼각형을 적어 둔다.
for (const kind of crowd.kinds) tiers.set(kind, kind.wreck.map(([{ meshes }]) => meshes.reduce((sum, { geometry }) => sum + geometry.drawRange.count, 0)));
crowd.together();
const camera = new T.PerspectiveCamera(44, 1440 / 663, .5, 9500); let now = 0;
camera.position.set(0, 260, 1); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
drawn.placed = () => crowd.arrange(camera, { clear() {}, lay() {} }, now += 1 / 60);
after(() => made.dispose());
const units = all.map(({ kind, spec }, i) => {
  const unit = game.late.takeUnit(kind, spec), { root } = unit;
  root.visible = true; root.position.set(i % 8 * 12 - 42, 0, (i >> 3) * 14 - 28);
  assets.applyScorchedWreckMaterials({ root, kind: kind === 'jet' ? 'air' : kind, hpGroup: unit.hpGroup });
  const copy = made.owner.get(root), group = crowd.kinds.find(({ units }) => units.some(each => each.copy === copy));
  return { copy, group, row: group.units.find(each => each.copy === copy).row };
});
const heaps = () => crowd.group.children.filter(({ name, visible }) => visible && name.startsWith('Wrecks together'));
const see = (pixels, time) => { for (const { copy } of units) copy.see(pixels, time, 200); };
function frame() { drawn.begin(); drawn.end(); }

test('중간과 먼 잔해는 기종이 섞여도 재질마다 한 번에 그리고, 기체마다 제 구간과 제 줄을 쓴다', () => {
  let time = 10;
  for (const [level, pixels] of [[1, 500], [2, 150]]) {
    see(pixels, time += 2); see(pixels, time += 2); frame();
    assert.ok(units.every(({ copy }) => copy.level === level && copy.blend < 0));
    assert.ok(crowd.kinds.every(({ wreck }) => wreck.flat().every(({ count }) => count === 0)), '따로 그리는 목록은 비어 있다');
    const meshes = heaps(), found = new Map();
    assert.ok(meshes.length <= 3, `드로우콜 ${meshes.length}번`);
    for (const { _multiDrawCount: count, _multiDrawCounts: counts, _multiDrawStarts: starts, geometry: { index }, material } of meshes) {
      const shader = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader };
      material.onBeforeCompile(shader, {});
      assert.ok(shader.vertexShader.indexOf('#undef USE_BATCHING') < shader.vertexShader.indexOf('#include <batching_pars_vertex>') && !shader.vertexShader.includes('attribute vec2 place'));
      const { data } = shader.uniforms.rowsOf.value.image;
      for (let i = 0; i < count; i++) { assert.equal(data[i * 2 + 1], 0); assert.ok(starts[i] / 4 + counts[i] <= index.count); found.set(data[i * 2], counts[i]); }
    }
    assert.equal(found.size, units.length);
    for (const { row, group } of units) assert.equal(found.get(row), tiers.get(group)[level]);
  }
});

test('단계를 바꾸는 동안에는 두 구간이 점을 나눠 그리고, 가까운 잔해는 기종마다 그린다', () => {
  see(500, 40); see(500, 42); see(500, 44); see(150, 46); see(150, 46.1); frame();
  const fading = heaps().filter(({ name }) => name.endsWith('fade'));
  assert.equal(fading.reduce((sum, { _multiDrawCount: count }) => sum + count, 0), units.length * 2);
  see(900, 50); see(900, 52); see(900, 54); frame();
  assert.deepEqual([heaps().length, units.every(({ copy }) => copy.level === 0)], [0, true]);
  assert.equal(crowd.kinds.filter(({ wreck: [[{ count }]] }) => count).length, new Set(units.map(({ group }) => group)).size);
});

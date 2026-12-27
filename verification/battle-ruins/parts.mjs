// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
// node verification/battle-ruins/parts.mjs 1 a=http://127.0.0.1:포트
// 40채가 무너진 정지 화면에서 한 종류씩만 뺀다. 앞뒤에 모두 켠 값을 따로 재서 비교한다.
import assert from 'node:assert/strict';
import { runChrome, ready, choose, aim, fell, save } from './browser.mjs';
import { timers, sample, viewpoints } from './timers.mjs';
import * as layers from '../../game-map/src/shared/unit-layers.js';

const [turn, target] = process.argv.slice(2), [side, origin] = target.split('=');
const place = '을지로', head = '자리-' + place, name = ['부분', side, turn].join('-');
const kinds = ['wall', 'ground', 'frame', 'shadow'], skip = 60, take = 160;
const median = v => v.sort((a, b) => a - b)[v.length >> 1];
const report = { place, side, turn: Number(turn), rows: [] };

// 지도의 건물이나 그림자 전체가 바뀌지 않도록 맞은 건물의 칸이 가리키는 물체만 고른다.
function select({ unitLayer, ...layers }) {
  const { scene, game } = window.__battle;
  const targets = new Map(), shadowBits = Object.values(layers).reduce((bits, i) => bits | 1 << i, 0);
  const parts = { wall: 0, ground: 0, frame: 0, shadow: 0, bars: 0 };
  const include = (mesh, kind) => {
    if (!mesh || targets.has(mesh)) return;
    targets.set(mesh, { kind, bits: mesh.layers.mask, draw: mesh.onBeforeRender });
    if (mesh.layers.mask & shadowBits) parts.shadow++;
  };
  for (const b of window.__fell.slice(0, 40)) {
    const data = b.rubbleMesh.userData;
    if (data.cuts.length) parts.wall++;
    for (const piece of data.cuts) if (piece.isMesh) include(piece, 'wall');
    for (const slot of data.scraps) if (slot?.set) {
      const { mesh, lent, material } = slot.set;
      const kind = material === game.exposedCoreMat || material === game.rebarMat ? 'frame' : 'ground';
      parts[kind]++;
      if (material === game.rebarMat) parts.bars++;
      include(mesh, kind);
      include(mesh.shade, kind);
      for (const m of lent || []) if (m) { include(m, kind); include(m.shade, kind); }
    }
  }
  include(scene.getObjectByName('Ruin walls'), 'wall');
  include(scene.getObjectByName('Ruin wall shadows'), 'wall');
  window.__parts = { targets, unitLayer, shadowBits };
  return parts;
}

// 그리는 층만 바꾼다. 화면의 벽을 빼도 그 벽이 드리운 그림자는 남는다.
// 이전 그림자가 남는 것을 막으려고 켜고 끌 때마다 해 그림자를 다시 그린다. 이 구간은 시간 표본에서 뺀다.
async function toggle(off) {
  const { targets, unitLayer, shadowBits } = window.__parts;
  const { renderer, camera } = window.__battle;
  const calls = { wall: 0, ground: 0, frame: 0, shadow: 0 };
  for (const [m, { bits, kind, draw }] of targets) {
    m.layers.mask = bits & ~(off === kind ? 1 << unitLayer : off === 'shadow' ? shadowBits : 0);
    m.onBeforeRender = function (renderer, scene, eye, geometry, material) {
      if (eye.layers.mask & shadowBits && (material.isMeshDepthMaterial || scene.overrideMaterial)) calls.shadow++;
      else if (eye === camera && !scene.overrideMaterial) calls[kind]++;
      return draw.apply(this, arguments);
    };
  }
  renderer.shadowMap.needsUpdate = true;
  for (let i = 0; i < 3; i++) await new Promise(resolve => requestAnimationFrame(resolve));
  for (const [mesh, { draw }] of targets) mesh.onBeforeRender = draw;
  const e = camera.matrixWorld.elements;
  return { calls, yaw: Math.round(Math.atan2(e[8], e[10]) * 180 / Math.PI), position: camera.position.toArray(),
    error: window.__battle.field.stats.errors, pending: renderer.shadowMap.needsUpdate };
}

await runChrome(origin, name, true, async (page, browser) => {
  report.browser = browser;
  report.utc = new Date().toISOString();
  await timers(page);
  const start = report.start = await ready(page, origin, place);
  const eyes = report.eyes = viewpoints(start, head);
  const picked = await choose(page, head + '-건물', 128);
  report.keys = picked.slice(0, 40).map(b => b.key);
  report.fell = await fell(page, 40);
  console.log(name, start, report.fell);
  assert.equal(report.fell.n, 40);
  for (const [k, eye] of eyes.entries()) {
    await aim(page, eye);
    const parts = await page.evaluate(select, { ...layers });
    assert.equal(parts.wall, report.fell.walls);
    assert.ok(parts.shadow && parts.frame > parts.bars && parts.ground > 0);
    const order = kinds.map((_, i) => kinds[(i + k + report.turn - 1) % kinds.length]);
    const states = ['all', ...order.flatMap(kind => [kind, 'all'])];
    console.log(name, k, parts);
    for (const [step, off] of states.entries()) {
      const seen = await page.evaluate(toggle, off);
      assert.deepEqual(seen.error, []);
      assert.deepEqual(seen.position, eye[0]);
      assert.equal(seen.pending, false);
      if (off !== 'all') assert.equal(seen.calls[off], 0, off + ' 제외');
      const frames = await page.evaluate(sample, { skip, take });
      assert.equal(frames.length, take);
      const row = { k, step, off, ...seen, parts, frames: frames.length };
      for (const key of ['gpu', 'w', 'd', 't']) {
        const values = frames.map(r => r[key]);
        assert.ok(values.every(v => v > 0 && Number.isFinite(v)), '표본 확인 ' + key);
        row[key] = median(values);
      }
      report.rows.push(row);
      save([name, k, step, '원본'].join('-'), frames);
      save(name + '-진행', report);
      console.log(name, k, step, off, row.gpu.toFixed(3), row.d, row.t, seen.calls);
    }
  }
  assert.equal(new Set(report.rows.map(row => row.yaw)).size, 6);
  for (const kind of kinds) assert.ok(report.rows.some(r => r.off === 'all' && r.calls[kind] > 0), kind + ' 그리기를 확인하지 못했다');
});
save(name, report);

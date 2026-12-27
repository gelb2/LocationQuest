// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
// battleProbe를 켜고 빌드한 판에서만 실행한다. 시간은 재지 않는다.
// node verification/battle-ruins/probe.mjs 주소 을지로 summer
import assert from 'node:assert/strict';
import { installMeter, changes } from '../battle-hotpath/meter.mjs';
import { runChrome, ready, choose, aim, fell, save } from './browser.mjs';

const [origin, place = '을지로', season = 'summer'] = process.argv.slice(2);
const name = [place, season, '준비'].join('-');

// 지도와 잔해가 같은 GL을 쓴다. 첫 장부터 실제 버퍼 원본과 연결한 프로그램을 구분해 둔다.
function observe() {
  const proto = WebGL2RenderingContext.prototype, arrays = new WeakMap(), linked = new WeakMap();
  const log = window.__ruinsTrace = { arrays, linked, phase: 'warm', warm: {}, play: {} };
  for (const method of ['createBuffer', 'bufferData', 'bufferSubData', 'createProgram', 'createShader', 'linkProgram']) {
    const first = proto[method];
    proto[method] = function (...args) {
      const { phase } = log;
      log[phase][method] = (log[phase][method] || 0) + 1;
      if (method === 'bufferData' && ArrayBuffer.isView(args[1])) arrays.set(args[1], phase);
      if (method === 'linkProgram') linked.set(args[0], phase);
      return first.apply(this, args);
    };
  }
}

function loaded() {
  const { renderer, scene, batches } = window.__battle;
  const { arrays, linked, warm, play, prepared } = window.__ruinsTrace;
  const front = scene.getObjectByName('Ruin walls'), depth = scene.getObjectByName('Ruin wall shadows');
  const painted = new Set([front, depth]), geometry = new Set(), materials = new Set(), programs = new Set();
  for (const b of window.__fell) {
    const owner = b.rubbleMesh?.userData;
    for (const slot of owner?.scraps || []) {
      if (!slot) continue;
      const { mesh, lent } = slot.set;
      painted.add(mesh);
      for (const m of lent || []) if (m) painted.add(m);
    }
  }
  const missing = [];
  for (const m of painted) {
    const label = m.name + ' #' + m.id;
    if (!prepared.has(m)) missing.push(label + ' 메쉬');
    geometry.add(m.geometry);
    for (const mat of [m.material].flat()) materials.add(mat);
    const { attributes, index } = m.geometry;
    for (const [key, a] of Object.entries({ ...attributes, index, matrix: m.instanceMatrix })) {
      if (a && arrays.get(a.array) !== 'warm') missing.push(label + ' ' + key + ' ' + arrays.get(a.array));
    }
  }
  for (const mat of materials) {
    if (!prepared.has(mat)) missing.push('재질 #' + mat.id);
    for (const p of renderer.properties.get(mat).programs?.values() || []) {
      programs.add(p);
      if (linked.get(p.program) !== 'warm') missing.push('프로그램 #' + p.id);
    }
  }
  for (const g of geometry) if (!prepared.has(g)) missing.push('도형 #' + g.id);
  return { warm, play, batches: batches.inventory(), geometry: geometry.size, meshes: painted.size, materials: materials.size,
    programs: programs.size, front: front.geometry.groups.length, missing };
}

await runChrome(origin, name, false, async (page, browser) => {
  await page.addInitScript(installMeter);
  await page.addInitScript(observe);
  const stats = await ready(page, origin, place, season);
  const picked = await choose(page, '자리-' + place + '-건물', 128);
  await page.evaluate(() => {
    const { scene } = window.__battle, log = window.__ruinsTrace;
    const prepared = log.prepared = new Set();
    scene.traverse(m => {
      if (!m.isMesh) return;
      prepared.add(m);
      prepared.add(m.geometry);
      for (const mat of [m.material].flat()) prepared.add(mat);
    });
    window.hotpathMeter.begin();
    log.phase = 'play';
  });
  const result = await fell(page, 128);
  const [x, y, z] = stats.t;
  const views = [];
  for (const [dx, dy, dz] of [[0, 25, 50], [0, 125, -135], [60, 50, 0]]) {
    await aim(page, [[x + dx, y + dy, z + dz], [x, y + 1, z]]);
    views.push(await page.evaluate(loaded));
  }
  const meter = await page.evaluate(() => window.hotpathMeter.finish());
  const summary = changes(meter);
  const hits = Object.entries(meter.events).filter(([s]) => /^(?:new|clone) game-map\/src\/battle\/(?:ruin[^/]*|batch|cut|work)\.js:/.test(s));
  const report = { name, stats, browser, picked, result, summary, hits, views, meter };
  save(name, report);
  console.log(name, result.stock, summary, hits, views.at(-1));
  assert.ok(meter.warm > 0 && summary.ticks > 0);
  assert.ok(result.stock.active && result.ground.active);
  assert.deepEqual(hits, []);
  for (const v of views) {
    assert.ok(v.play.bufferSubData && v.warm.createBuffer && v.warm.linkProgram);
    assert.ok(v.meshes > 2 && v.programs && v.front);
    assert.deepEqual(v.missing, []);
    assert.deepEqual(v.batches.overflow, []);
  }
});

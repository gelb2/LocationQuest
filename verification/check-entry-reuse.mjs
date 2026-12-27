// 정본: [서비스 화면](../design/UI-CANON.md#서비스-화면)
// node verification/check-entry-reuse.mjs <로컬 Cloudflare 주소> <기록 폴더> [왕복 횟수]
/* global __battle */
import { strict as assert } from 'node:assert';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { takeSlot } from '../game-map/tools/capture-slot.mjs';
import { skipOpening } from './skip-opening.mjs';

const [origin, folder, times = '3'] = process.argv.slice(2);
const turns = Number(times), fixed = turns >= 5;
assert.ok(Number.isInteger(turns) && turns >= 3 && turns <= 10);
assert.ok(folder && ['localhost', '127.0.0.1'].includes(new URL(origin).hostname));
await mkdir(folder, { recursive: true });
await takeSlot(console.log, { handleSignals: false });
let browser;
const states = [], issues = [];
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => {
  await browser?.close();
  process.exit(130);
});

function track() {
  const session = window.__battle, { renderer, world, units } = session;
  const original = renderer.setRenderTarget, buffers = new Map(), programs = new Map(), shared = new WeakSet();
  const released = [], relinked = [], sample = /factory-facade-v1|tree-leaves|tree-bark/;
  function trackShared(object) {
    for (const material of [object.material].flat()) {
      if (!material || shared.has(material)) continue;
      shared.add(material);
      const key = material.customProgramCacheKey();
      if (sample.test(key)) material.addEventListener('dispose', () => released.push([material.id, key]));
    }
  }
  function programsNow() {
    const added = [];
    for (const { id, name, cacheKey } of renderer.info.programs) {
      const last = programs.get(cacheKey);
      if (last === id) continue;
      added.push([id, name, cacheKey]);
      if (last !== undefined && sample.test(cacheKey)) relinked.push([last, id, cacheKey]);
      programs.set(cacheKey, id);
    }
    return added;
  }
  renderer.setRenderTarget = function (target, ...args) {
    if (target && !target.depthBuffer && !target.texture.generateMipmaps &&
        target.width === Math.ceil(world.film.picture.width / 4) && target.height === Math.ceil(world.film.picture.height / 4)) {
      if (!buffers.has(target)) {
        const item = { writes: 0, releases: 0 };
        buffers.set(target, item);
        target.addEventListener('dispose', () => item.releases++);
      }
      buffers.get(target).writes++;
    }
    return original.call(this, target, ...args);
  };
  window.measureEntry = () => {
    world.scene.traverse(trackShared);
    const { tiles, slots, held, built } = world.count();
    const marks = performance.getEntriesByName('서울 진입 준비 완료');
    const { modelSteps } = __battle.trace.report();
    return {
      same: session === __battle && renderer === __battle.renderer && units === __battle.units && world === __battle.world,
      field: __battle.field.id, errors: [...__battle.field.stats.errors], clock: __battle.field.clock,
      ready: units.ready, bytes: units.bytes, memory: { ...renderer.info.memory }, held,
      ratio: renderer.getPixelRatio(), models: Object.entries(modelSteps).map(([id, steps]) => ({
        id, levels: [0, 1, 2].map(level => steps['tier:' + level]?.count),
        copies: steps.copy?.count, submitted: steps.copyDraw?.count, textures: steps.texture?.count,
        draws: ['mainDraw', 'gunDraw', 'shadowDraw', 'wreckDraw', 'gunWreckDraw'].map(name => steps[name]?.count),
      })),
      programs: renderer.info.programs.length,
      added: programsNow(), relinked, released,
      ids: [...__battle.field.tiles.keys()].sort(), tank: __battle.view.tank.toArray(),
      picture: [world.film.picture.width, world.film.picture.height],
      canvas: [renderer.domElement.width, renderer.domElement.height],
      buffers: [...buffers.values()], tiles, slots, built,
      entries: marks.length, submitted: marks.at(-1)?.detail?.tiles,
      sounds: performance.getEntriesByType('resource').filter(e => e.name.includes('/audio/sfx/')).length,
    };
  };
}

try {
  browser = await chromium.launch({ channel: 'chrome', headless: true,
    args: ['--use-angle=metal', '--enable-gpu', '--mute-audio', '--lq-reuse=' + process.pid] });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await page.addInitScript(skipOpening);
  page.on('pageerror', error => issues.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' || /GL_INVALID|context lost|WebGL: INVALID/i.test(message.text())) issues.push(message.text().slice(0, 240));
  });
  await page.addInitScript(fixed => {
    performance.setResourceTimingBufferSize(10000);
    if (fixed) localStorage.setItem('lq-battle-drive-lock', '1');
  }, fixed);
  const menu = () => page.waitForSelector('#boot:not([data-loading]) [data-entry=battle]', { timeout: 90000 });
  async function read(phase) {
    const state = await page.evaluate(() => window.measureEntry());
    states.push({ phase, ...state });
    console.log(phase, state.entries, state.picture, state.buffers, state.tiles, state.memory, state.programs);
    assert.ok(state.same && state.ready === 32 && state.field === 'map');
    assert.equal(state.ratio, 1);
    assert.equal(state.models.length, 32);
    for (const model of state.models) {
      assert.deepEqual(model.levels, [1, 1, 1]);
      assert.ok(model.copies === 7 || model.copies === 8);
      assert.equal(model.submitted, model.copies);
      assert.equal(model.textures, 3);
      assert.ok(model.draws.every(count => count > 0));
    }
    assert.deepEqual(state.models, states[0].models);
    assert.equal(state.bytes, states[0].bytes);
    assert.equal(state.sounds, states[0].sounds);
    assert.deepEqual(state.errors, []);
    assert.deepEqual(state.picture, state.canvas);
    assert.ok(state.tiles <= state.slots);
    assert.ok(state.submitted.includes('-12_-1'));
  }
  await page.goto(new URL('/?debug&seed=2&spawnTrace=1', origin).href, { waitUntil: 'domcontentloaded' });
  await menu();
  await page.evaluate(track);
  await read('menu');
  for (let turn = 1; turn <= turns; turn++) {
    await page.locator('#boot [data-entry=battle]').click();
    await page.locator('.argos-operation [data-place=hongdae_daeheung]').click();
    await page.locator('.argos-operation [data-go]').click();
    await page.waitForFunction(() => document.querySelector('#boot').hidden && __battle.field.clock > 0, null, { timeout: 60000 });
    await page.waitForTimeout(2100);
    await read('battle');
    if (turn === 2 || fixed) {
      if (fixed) await page.evaluate(() => __battle.hold(true));
      for (const [width, height] of [[1280, 800], [1440, 900]]) {
        await page.setViewportSize({ width, height });
        await page.waitForFunction(w => __battle.world.film.picture.width === w, width);
        await read('resize');
      }
      if (fixed) {
        await page.waitForFunction(() => {
          const { built, tiles } = __battle.world.count();
          return built === tiles && tiles > 0 && !__battle.world.roadPending;
        }, null, { timeout: 45000 });
        await page.waitForTimeout(1500);
        await read('settled');
        await page.evaluate(() => __battle.hold(false));
      }
    }
    await page.goBack();
    await menu();
    await read('return');
    assert.equal(states.at(-1).entries, turn + 1);
  }
  assert.deepEqual(issues, []);
  assert.ok(states[1].buffers.length >= 1 && states[1].buffers.length <= 2);
  assert.ok(states.at(-1).buffers.length <= 2);
  assert.ok(states.at(-1).buffers.every(b => b.releases === 2 * (fixed ? turns : 1) && b.writes > 0));
  assert.deepEqual(states.at(-1).relinked, []);
  assert.deepEqual(states.at(-1).released, []);
  if (fixed) {
    const recent = states.filter(s => s.phase === 'settled').slice(-3);
    for (const state of recent) {
      assert.deepEqual(state.ids, recent[0].ids);
      assert.deepEqual(state.canvas, [1440, 900]);
      assert.ok(state.tank.every((v, i) => Math.abs(v - recent[0].tank[i]) < .1));
    }
    const growing = values => values.every((v, i) => i === 0 || v > values[i - 1]);
    for (const name of ['geometries', 'textures', 'programs']) {
      const values = recent.map(s => s.memory[name] ?? s[name]);
      assert.ok(!growing(values), name + ' ' + values.join(' → '));
    }
  }
  assert.equal(await page.evaluate(() => {
    __battle.destroy();
    return Object.hasOwn(window, '__battle');
  }), false);
} finally {
  await browser?.close();
  await writeFile(join(folder, 'reuse.json'), JSON.stringify({ states, issues }));
}

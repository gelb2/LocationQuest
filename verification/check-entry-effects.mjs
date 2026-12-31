// 정본: [전투 효과음과 불길](../design/BATTLE-CANON.md#전투-효과음과-불길)
// node verification/check-entry-effects.mjs <로컬 Cloudflare 주소> <기록 폴더>
/* global __battle, top */
import { strict as assert } from 'node:assert';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { webkit } from 'playwright-core';
import { takeSlot } from '../game-map/tools/capture-slot.mjs';
import { skipOpening } from './skip-opening.mjs';

const [origin, folder] = process.argv.slice(2);
assert.ok(folder && ['localhost', '127.0.0.1'].includes(new URL(origin).hostname));
await mkdir(folder, { recursive: true });
const lib = JSON.parse(await readFile(new URL('../game-mode/public/audio/sounds.json', import.meta.url)));
const sounds = Object.values(lib.sounds).filter(({ name }) => name !== 'LoFiBGM');
await takeSlot(console.log, { handleSignals: false });
let browser, load = 0;
const requests = new Map(), events = [], states = [], issues = [], losses = [];
const log = (type, detail) => events.push({ at: Date.now(), load, type, detail });
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => {
  await browser?.close();
  process.exit(130);
});

try {
  browser = await webkit.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 790 }, deviceScaleFactor: 1 });
  await page.addInitScript(skipOpening);
  page.on('request', request => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      load++;
      log('navigation', null);
    }
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/game-mode/audio/')) requests.set(request, { path, load, start: Date.now() });
  });
  page.on('response', response => {
    const file = requests.get(response.request());
    if (file) file.status = response.status();
  });
  for (const event of ['requestfinished', 'requestfailed']) page.on(event, request => {
    const file = requests.get(request);
    if (!file) return;
    file.end = Date.now();
    file.error = request.failure()?.errorText;
    if (file.error || file.status >= 400) issues.push(file);
  });
  page.on('console', message => {
    const text = message.text();
    if (text.startsWith('loss:')) losses.push(JSON.parse(text.slice(5)));
    else if (text.startsWith('entry:')) log(text, null);
    else if (message.type() === 'error' && /sfx|audio|access control/i.test(text)) issues.push(text);
  });
  page.on('pageerror', error => issues.push(error.message));
  await page.addInitScript(() => {
    if (window !== top) return;
    performance.setResourceTimingBufferSize(6000);
    let saved = history.state?.mapRecovery;
    function position() {
      const { field, navigation, tankRoot } = window.__battle;
      const route = navigation.checkpoint();
      return { x: tankRoot.position.x, z: tankRoot.position.z, yaw: tankRoot.rotation.y,
        wave: field.waves.number, seed: field.seed, plan: route.plan, stops: route.stops, at: performance.now() };
    }
    window.addEventListener('webglcontextlost', () => {
      if (window.__battle) console.log('loss:' + JSON.stringify(position()));
    }, true);
    function observeRecovery() {
      saved ??= history.state?.mapRecovery;
      if (!saved) return;
      const first = () => {
        if (!window.__battle?.field.waves?.number || !document.body.dataset.battle || history.state?.mapRecovery) {
          requestAnimationFrame(first);
          return;
        }
        window.restoredBattle = { saved, first: position(), shift: __battle.world.frame.shift(saved.region) };
      };
      requestAnimationFrame(first);
    }
    if (saved) observeRecovery();
    else addEventListener('DOMContentLoaded', observeRecovery, { once: true });
    for (const event of ['webglcontextlost', 'webglcontextrestored', 'pagehide']) {
      window.addEventListener(event, e => { if (e.isTrusted) console.log('entry:' + event); }, true);
    }
  });
  async function read(stage) {
    const state = await page.evaluate(async stage => {
      const files = performance.getEntriesByType('resource').filter(r => /\/assets\/audio-[^/]+\.js$/.test(r.name));
      const { audio } = Object.assign({}, ...await Promise.all(files.map(r => import(r.name))));
      const effects = [...audio.lib.defs].filter(([name]) => name !== 'LoFiBGM');
      const before = audio.ctx.state;
      let peak = 0, samples = 0;
      if (stage !== 'menu' && before === 'running') {
        const tap = audio.ctx.createAnalyser();
        const wave = new Float32Array(tap.fftSize);
        const outputs = [audio.outlet, audio.mainGunOutlet];
        for (const source of outputs) source.connect(tap);
        try {
          for (let i = 0; i < 40; i++) {
            await new Promise(resolve => setTimeout(resolve, 40));
            tap.getFloatTimeDomainData(wave);
            for (const value of wave) peak = Math.max(peak, Math.abs(value));
            samples++;
          }
        } finally {
          for (const source of outputs) source.disconnect(tap);
          tap.disconnect();
        }
      }
      return { id: __battle.field.id, models: __battle.units.ready, state: audio.ctx.state, modeGain: audio.modeGain,
        before, peak, samples, clock: __battle.field.clock, restored: window.restoredBattle, errors: __battle.field.stats.errors,
        counts: effects.map(([name, def]) => [name, def.urls.length, audio.lib.buffers.get(name)?.length ?? 0]),
        voices: [...audio.lib.voices.values()].reduce((sum, active) => sum + active.length, 0) };
    }, stage);
    const missing = state.counts.filter(([, n, ready]) => ready !== n);
    const pending = [...requests.values()].filter(r => r.load === load && !r.end).length;
    console.log(stage, load, state.id, state.models, state.state, state.voices, 'missing', missing.length, 'pending', pending);
    states.push({ stage, load, at: Date.now(), pending, missing, ...state });
  }
  const ready = () => page.waitForFunction(() => window.__battle?.field.clock > 0 && __battle.field.waves.number > 0 && !history.state?.mapRecovery &&
    !__battle.renderer.getContext().isContextLost(), null, { timeout: 90000 });
  await page.goto(origin + '/?debug&seed=2', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#boot:not([data-loading]) [data-entry=battle]', { timeout: 90000 });
  await read('menu');
  await page.locator('#boot [data-entry=battle]').click();
  await page.locator('.argos-operation [data-plan=short]').click();
  await page.locator('.argos-operation [data-go]').click();
  await ready();
  await read('battle');
  for (let i = 0; i < 2; i++) {
    const loaded = page.waitForEvent('domcontentloaded', { timeout: 30000 });
    await page.evaluate(() => {
      __battle.renderer.getContext().getExtension('WEBGL_lose_context').loseContext();
    });
    await loaded;
    await ready();
    await read('restored');
    if (states.at(-1).state !== 'running') {
      await page.keyboard.press('ArrowUp');
      await read('unlocked');
    }
    if (!i) await page.waitForTimeout(1400);
  }
  await page.waitForTimeout(3000);
  await read('final');
  assert.equal(load, 3);
  assert.equal(losses.length, 2);
  // 지도는 연결을 되살려 달라고 청하지 않고 끊긴 즉시 다시 열린다.
  assert.equal(events.filter(event => event.type === 'entry:webglcontextrestored').length, 0);
  assert.equal(states[0].models, 32);
  assert.equal(states[0].voices, 0);
  assert.equal(states[1].state, 'running');
  assert.equal(states.at(-1).state, 'running');
  assert.ok(states.at(-1).peak > 0);
  assert.deepEqual(issues, []);
  for (const state of states) {
    assert.equal(state.id, 'map');
    assert.equal(state.models, 32);
    assert.deepEqual(state.errors, []);
    if (state.stage !== 'menu' && state.before === 'running') assert.ok(state.peak > 0);
    if (state.stage === 'restored') {
      const loss = losses[state.load - 2];
      const { saved, first, shift: [dx, dz] } = state.restored;
      assert.deepEqual(saved.start.at, [loss.x, loss.z]);
      assert.equal(saved.start.yaw, loss.yaw);
      assert.equal(saved.start.wave, loss.wave);
      assert.deepEqual(saved.start.navigation.stops, loss.stops);
      assert.equal(first.plan, loss.plan);
      assert.deepEqual(first.stops, loss.stops);
      assert.equal(first.seed, loss.seed);
      assert.equal(first.wave, loss.wave);
      assert.ok(Math.hypot(first.x - dx - loss.x, first.z - dz - loss.z) < .5);
      const turn = first.yaw - loss.yaw;
      assert.ok(Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) < .05);
    }
    assert.equal(state.modeGain, state.stage === 'menu' ? 0 : 1);
    assert.equal(state.counts.length, sounds.length);
    assert.equal(state.counts.reduce((n, [, files]) => n + files, 0), sounds.flatMap(row => row.files).length);
    assert.equal(state.pending, 0);
    assert.deepEqual(state.missing, []);
  }
} finally {
  await browser?.close();
  await writeFile(join(folder, 'effects.json'), JSON.stringify({ events, states, losses, requests: [...requests.values()], issues }));
}

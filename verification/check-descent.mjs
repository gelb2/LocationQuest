// 정본: [서비스 화면](../design/UI-CANON.md#서비스-화면)
// node verification/check-descent.mjs <로컬 Cloudflare 주소> <기록 폴더> [횟수] [explore|hongdae|auto|all] [1920x1080|1440x900]
import { strict as assert } from 'node:assert';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { takeSlot } from '../game-map/tools/capture-slot.mjs';
import { needFps, showFps } from './fps-meter.mjs';
import { skipOpening } from './skip-opening.mjs';

const [origin, folder, count = '10', which = 'all', size = '1920x1080'] = process.argv.slice(2);
const only = which === 'all' ? undefined : which;
const scenarios = ['explore', 'hongdae', 'auto'];
assert.ok(folder && ['localhost', '127.0.0.1'].includes(new URL(origin).hostname));
assert.ok((!only || scenarios.includes(only)) && Number.isInteger(+count) && +count > 0);
assert.ok(['1920x1080', '1440x900'].includes(size));
const [width, height] = size.split('x').map(Number);
await mkdir(folder, { recursive: true });
await takeSlot(console.log, { handleSignals: false });
let browser;
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => {
  await browser?.close();
  process.exit(130);
});

function observe({ width, height }) {
  performance.setResourceTimingBufferSize(6000);
  const frames = [], inputs = [], long = [];
  let canvas, arrived, changed = false;
  const log = window.landingLog = { frames, inputs, long, fences: [], elements: [], viewport: [width, height, devicePixelRatio] };
  const show = HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal = function (...args) {
    const result = show.apply(this, args);
    if (this.open && this.classList.contains('argos-operation')) log.opened = performance.now();
    return result;
  };
  // deploy()가 출발점을 확정하고 작전창을 닫는 순간이다. 다음 프레임까지 기다리면 첫 지연이 빠진다.
  const close = HTMLDialogElement.prototype.close;
  HTMLDialogElement.prototype.close = function (...args) {
    if (this.open && this.classList.contains('argos-operation')) log.confirmed = performance.now();
    return close.apply(this, args);
  };
  new PerformanceObserver(list => {
    for (const e of list.getEntries()) log.elements.push([e.identifier, e.startTime]);
  }).observe({ type: 'element', buffered: true });
  const proto = WebGL2RenderingContext.prototype, wait = proto.clientWaitSync;
  proto.clientWaitSync = function (...args) {
    const state = wait.apply(this, args);
    if (state !== this.TIMEOUT_EXPIRED) log.fences.push([performance.now(), state]);
    return state;
  };
  addEventListener('pointerdown', event => {
    const control = event.target.closest('[data-entry], [data-go], [data-place]');
    if (!control) return;
    inputs.push([control.dataset.entry || control.dataset.place || 'go', event.timeStamp]);
    if (!canvas) canvas = document.querySelector('#scene canvas');
  }, true);
  addEventListener('lq:mode-sound', event => {
    if (event.detail.next) log.mix = { at: performance.now(), seconds: event.detail.seconds };
  });
  new PerformanceObserver(list => {
    for (const frame of list.getEntries()) long.push([frame.startTime, frame.duration, frame.scripts.map(s =>
      [s.sourceURL.split('/').pop(), s.sourceCharPosition, s.invoker, s.duration])]);
  }).observe({ type: 'long-animation-frame' });
  function tick(t) {
    const now = performance.now();
    frames.push([t, now]);
    if (!log.menu && document.querySelector('#boot:not([data-loading])')) {
      const shown = ['battle', 'explore'].every(name => {
        const button = document.querySelector('#boot [data-entry=' + name + ']');
        return button && !button.disabled && !button.closest('[inert]') &&
          button.getBoundingClientRect().height && getComputedStyle(button).visibility === 'visible';
      });
      if (shown) {
        log.menu = now;
        log.counts = Object.fromEntries([...document.querySelectorAll('#boot [data-work] progress')].map(bar =>
          [bar.closest('[data-work]').dataset.work, [bar.value, bar.max]]));
        log.tiles = performance.getEntriesByName('서울 진입 준비 완료').at(-1)?.detail?.tiles;
        log.previews = performance.getEntriesByName('서울 비행 화면 제출').at(-1)?.detail?.frames;
        log.paints = performance.getEntriesByType('paint').map(e => [e.name, e.startTime]);
      }
    }
    const current = (log.menu || canvas) && document.querySelector('#scene canvas');
    if (current && (current.width !== width || current.height !== height)) {
      log.resized ??= [now, current.width, current.height];
    }
    if (canvas) {
      if (!log.active && document.body.dataset.battle === 'seoul' && document.getElementById('battle-hud')?.hidden === false) log.active = now;
      if (!log.dialog && inputs[0][0] === 'battle' && document.querySelector('.argos-operation[open]')) log.dialog = now;
      changed ||= canvas !== current;
      if (!arrived && document.querySelector('#boot').hidden && !document.querySelector('[data-entry][aria-busy=true]')) {
        log.arrived = arrived = now;
      }
      if (arrived && t >= arrived + 2000) {
        log.changed = changed;
        log.operation = history.state?.argosOperation?.origin.id;
        log.plan = history.state?.argosOperation?.plan;
        log.auto = history.state?.argosOperation?.automatic;
        log.marks = Object.fromEntries(performance.getEntriesByType('mark').map(e => [e.name, e.startTime]));
        log.openingRequests = performance.getEntriesByType('resource').flatMap(request => {
          const id = new URL(request.name).pathname.match(/\/tiles\/(-?\d+_-?\d+)[/-]/)?.[1];
          return id && request.startTime >= log.marks['첫 화면 준비 완료'] && request.startTime < inputs[0][1]
            ? [{ id, at: request.startTime, end: request.responseEnd }] : [];
        });
        const gl = canvas.getContext('webgl2');
        log.gpu = gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
        log.done = true;
        return;
      }
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

function summary({ frames, inputs, arrived }, clock, start = inputs[0][1], end = arrived + 2000) {
  const gaps = [];
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1][clock], b = frames[i][clock];
    if (b >= start && a < end) gaps.push(Math.round((b - a) * 1000) / 1000);
  }
  gaps.sort((a, b) => a - b);
  return { start, end, count: gaps.length, fps: 1000 * gaps.length / gaps.reduce((sum, gap) => sum + gap, 0), min: gaps[0], max: gaps.at(-1), p95: gaps[Math.ceil(.95 * gaps.length) - 1], over50: gaps.filter(ms => ms > 50).length };
}

// 계측을 끝낸 뒤에만 이미 실행된 모듈에서 지도와 효과음 상태를 읽는다.
async function inspectEntry() {
  const files = performance.getEntriesByType('resource').map(r => r.name)
    .filter(url => /\/assets\/(hook|audio|scene)-[^/]+\.js$/.test(url));
  const { field, audio, scene } = Object.assign({}, ...await Promise.all([...new Set(files)].map(file => import(file))));
  let draft = 0;
  scene?.traverse(mesh => {
    const p = mesh.geometry?.parameters;
    if (p?.width === 480 && p.height === 480 && p.widthSegments === 144 && p.heightSegments === 144) draft++;
  });
  let sounds = 0, decoded = 0;
  for (const [name, def] of audio?.lib.defs ?? []) if (name !== 'LoFiBGM') {
    sounds += def.urls.length;
    decoded += audio.lib.buffers.get(name)?.length ?? 0;
  }
  const report = field?.report();
  if (window.landingLog.auto && !window.landingLog.scanObserved) {
    const log = window.landingLog;
    log.scanObserved = true;
    addEventListener('lq:argos-place', ({ detail }) => {
      if (detail.id === 'euljiro_3ga' && detail.phase === 'scanned' && log.scannedAt === undefined) {
        log.scannedAt = field.clock;
        log.scannedDriven = field.stats.driven;
      }
    });
  }
  const shown = id => {
    const element = document.getElementById(id);
    if (!element || !element.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    const { top, left, right, bottom, width, height } = element.getBoundingClientRect();
    return width > 0 && height > 0 && top < innerHeight && left < innerWidth && right > 0 && bottom > 0;
  };
  const landing = performance.getEntriesByName('서울 출발지 준비 완료').at(-1)?.detail?.tiles ?? [];
  const landingTiles = landing.map(id => {
    const tile = field?.tiles?.get(id);
    return { id, built: tile?.state === 'built', warmed: tile?.flightWarmed === true, shown: tile?.group.visible === true };
  });
  return { field: field?.id, ready: field?.ready, draft, scene: scene?.name, landingTiles,
    locked: field?.driveLocked?.(), manual: field?.driven?.(), storedLock: localStorage.getItem('lq-battle-drive-lock'),
    readingArchive: Boolean(field?.readingArchive), scannedDriven: window.landingLog.scannedDriven,
    scanned: field?.navigation?.hasScanned?.('euljiro_3ga'), scannedAt: window.landingLog.scannedAt,
    battle: document.body.dataset.battle ?? null, hud: shown('battle-map') && shown('battle-ammo'),
    clock: field?.clock, tick: field?.tick, driven: report?.driven, waves: report?.waves,
    alive: report?.alive, spawned: Object.values(report?.spawned ?? {}).reduce((n, count) => n + count, 0),
    errors: field?.stats.errors, audio: audio?.ctx?.state, modeGain: audio?.modeGain, sounds, decoded,
    lastEffect: Math.max(...performance.getEntriesByType('resource')
      .filter(r => r.name.includes('/game-mode/audio/sfx/')).map(r => r.responseEnd)) };
}

async function run(scenario, number) {
  const stem = join(folder, scenario + '-' + number);
  const issues = [];
  let page, phase = '첫 비행 준비';
  browser = await chromium.launch({ channel: 'chrome', headless: true,
    args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--disable-gpu-shader-disk-cache', '--lq-descent=' + process.pid] });
  try {
    page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    await page.addInitScript(skipOpening);
    await page.addInitScript(showFps);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.clearBrowserCache');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    page.on('pageerror', e => issues.push(e.message));
    page.on('console', m => { if (m.type() === 'error' || /GL_INVALID|context lost|WebGL: INVALID/i.test(m.text())) issues.push(m.text().slice(0, 240)); });
    page.on('response', r => { if (r.status() >= 400) issues.push([r.status(), new URL(r.url()).pathname]); });
    await page.addInitScript(observe, { width, height });
    if (scenario === 'auto') await page.addInitScript(() => {
      if (window === window.top) localStorage.setItem('lq-battle-drive-lock', '1');
    });
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => performance.getEntriesByName('서울 비행 시작').length || document.querySelector('#boot[data-error]'), null, { timeout: 60000 });
    if (await page.locator('#boot[data-error]').count()) throw new Error(JSON.stringify(issues));
    await page.waitForTimeout(530);
    phase = '첫 메뉴 선택';
    await page.locator(scenario === 'explore' ? '[data-entry=explore]' : '[data-entry=battle]').click();
    if (scenario === 'hongdae') {
      phase = '홍대 출발 확정';
      await page.locator('[data-place=hongdae_daeheung]').click();
      await page.locator('[data-go]').click();
    }
    phase = '도착 뒤 2초까지 계측';
    await page.waitForFunction(() => window.landingLog.done, null, { timeout: 90000, polling: 200 });
    const data = await page.evaluate(() => window.landingLog);
    phase = '도착한 화면 확인';
    data.entry = await page.evaluate(inspectEntry);
    if (scenario !== 'explore') {
      await needFps(page, '도착한 전투');
      // 도착 뒤의 입력 없는 정상 진행도 확인한다. 정류장에서 스캔하는 동안은 움직이지 않는다.
      const motion = ({ clock, driven, readingArchive, locked, manual, storedLock, scanned, scannedAt }) =>
        ({ clock, driven, readingArchive, locked, manual, storedLock, scanned, scannedAt });
      if (scenario === 'auto') data.drive = [motion(data.entry)];
      for (let i = 0; i < 12; i++) {
        await page.waitForTimeout(i ? 500 : 250);
        data.later = await page.evaluate(inspectEntry);
        data.drive?.push(motion(data.later));
        if (data.later.driven > 0 && data.later.spawned > 0) break;
      }
    }
    const interval = (start, end) => ({ display: summary(data, 0, start, end), callback: summary(data, 1, start, end) });
    const whole = interval(), { display, callback } = whole;
    const flight = interval(data.marks['서울 비행 시작'], data.inputs[0][1]);
    const opening = data.opened && interval(data.inputs[0][1], data.opened);
    const waiting = data.confirmed && interval(data.opened, data.confirmed);
    const departure = data.confirmed && interval(data.confirmed);
    const phases = { ...whole, flight, opening, waiting, departure, flightFromTarget: data.marks['서울 비행 시작'] - 3000 };
    console.log(scenario, number, JSON.stringify({ ...phases, issues, menu: data.menu, fences: data.fences, entry: data.entry, marks: data.marks, operation: data.operation, plan: data.plan, resized: data.resized }));
    await writeFile(stem + '.json', JSON.stringify({ ...data, ...phases, issues, version: browser.version() }));
    if (number === 1) await page.screenshot({ path: stem + '.jpg', type: 'jpeg', quality: 88 });
    assert.deepEqual(issues, []);
    assert.match(data.gpu, /Metal/);
    assert.ok(!data.changed && !data.resized);
    assert.deepEqual(data.inputs.map(([name]) => name), scenario === 'explore' ? ['explore'] :
      scenario === 'auto' ? ['battle'] : ['battle', 'hongdae_daeheung', 'go']);
    const { marks, entry } = data;
    const submitted = data.fences.filter(([at]) => at <= marks['서울 진입 준비 완료']);
    assert.ok(submitted.length && submitted.every(([, state]) => state === 0x911a || state === 0x911c));
    assert.equal(data.previews?.length, 3);
    assert.ok(data.previews.every((time, i) => time > (data.previews[i - 1] ?? 0) &&
      data.frames.some(([at]) => at === time) && time <= submitted.at(-1)[0]));
    assert.ok(submitted.at(-1)[0] <= marks['서울 비행 화면 제출'] && marks['서울 비행 화면 제출'] <= marks['서울 진입 준비 완료']);
    assert.ok(data.menu >= marks['서울 진입 준비 완료'] && data.menu <= data.inputs[0][1]);
    assert.deepEqual(data.counts.models, [32, 32]);
    assert.deepEqual(data.counts.effects, [entry.sounds, entry.sounds]);
    assert.ok(data.tiles.length <= 16 && ['-12_4', '-16_4', '-12_-1', '-12_-2', '-17_3', '-18_3'].every(id => data.tiles.includes(id)));
    assert.deepEqual(data.openingRequests.filter(({ id }) => data.tiles.includes(id)), [],
      '메뉴를 연 뒤 첫 시야나 출발지의 지도 자료를 다시 받았습니다.');
    assert.ok(marks['서울 진입 준비 완료'] <= marks['서울 비행 첫 장면'] &&
      marks['첫 화면 준비 완료'] <= data.inputs[0][1] && marks['서울 비행 시작'] <= data.inputs[0][1]);
    // 탐색은 하늘에서 내려앉고, 전투는 오프닝이 덮은 동안 준비해 시작 지점에서 밝힌다.
    const [left, landed] = scenario === 'explore' ? ['서울 하강 시작', '서울 하강 완료'] : ['오프닝 시작', '오프닝에서 전투로'];
    assert.ok(marks[left] >= data.inputs[0][1] && data.arrived >= marks[landed]);
    if (scenario === 'explore') assert.ok(marks[landed] - marks[left] >= 2000 && marks[landed] - marks[left] <= 3000);
    else assert.equal(marks['서울 하강 시작'], undefined, '전투로 가는 길에 도시를 내려가며 보였습니다.');
    assert.ok(data.frames.at(-1)[0] >= data.arrived + 2000 && display.count && callback.count);
    assert.equal(entry.field, 'map');
    assert.equal(entry.scene, 'Battle');
    assert.equal(entry.ready, true);
    assert.equal(entry.draft, 0);
    assert.deepEqual(entry.errors, []);
    assert.equal(entry.audio, 'running');
    assert.equal(entry.modeGain, scenario === 'explore' ? 0 : 1);
    assert.ok(entry.sounds > 0 && entry.decoded === entry.sounds);
    assert.ok(entry.lastEffect > 0 && entry.lastEffect <= data.menu);
    if (scenario === 'auto') assert.ok(data.confirmed - data.opened >= 10000);
    if (scenario !== 'explore') {
      const expected = scenario === 'auto' ? ['-12_-1', '-12_-2'] : ['-18_0', '-18_-1'];
      assert.ok(marks['서울 출발지 준비 완료'] <= marks['오프닝 뒤 준비 끝']);
      assert.ok(expected.every(id => entry.landingTiles.some(tile => tile.id === id)),
        '출발지 주변 조각이 빠졌습니다. ' + JSON.stringify(entry.landingTiles));
      assert.ok(entry.landingTiles.every(tile => tile.built && tile.warmed && tile.shown),
        '출발지 주변 조각을 표시하지 못했습니다. ' + JSON.stringify(entry.landingTiles));
      assert.ok(data.opened >= data.inputs[0][1] && marks['작전 화면 열기'] >= data.opened && marks['작전 화면 열기'] <= data.confirmed);
      assert.ok(data.dialog >= data.inputs[0][1] && data.dialog <= data.confirmed && data.confirmed <= marks['모드 전환 누름']);
      assert.ok(data.mix.at >= marks['오프닝 뒤 준비 끝'] && data.mix.at <= data.arrived);
      assert.ok(data.active >= data.mix.at && data.active <= data.arrived);
      assert.equal(entry.battle, 'seoul');
      assert.equal(entry.hud, true);
      assert.ok(entry.clock > 0 && data.later.clock > entry.clock && data.later.tick > entry.tick);
      assert.ok(data.later.waves >= 1 && data.later.spawned > 0 && data.later.driven > 0);
      assert.deepEqual(data.later.errors, []);
      assert.equal(data.operation, scenario === 'auto' ? 'euljiro_3ga' : 'hongdae_daeheung');
      assert.equal(data.plan, 'middle');
      assert.equal(data.auto, scenario === 'auto');
      if (scenario === 'auto') {
        for (const sample of data.drive) {
          assert.equal(sample.storedLock, '0');
          assert.equal(sample.locked, false);
          assert.equal(sample.manual, false);
        }
        assert.equal(entry.scanned, false);
        assert.ok(data.later.scannedAt >= 4.5 && data.later.scannedAt <= data.later.clock,
          '자동 출발이 을지로3가 정차 4.5초를 건너뛰었거나 스캔을 기록하지 못했다');
        assert.ok(data.later.driven > data.later.scannedDriven, '자동 출발이 스캔 뒤에 이동하지 않았다');
      }
    } else {
      assert.equal(data.active, undefined);
      assert.equal(entry.battle, null);
      assert.equal(entry.hud, false);
      assert.equal(entry.clock, 0);
      assert.equal(entry.spawned, 0);
    }
    const intervals = scenario === 'auto' ? [whole, waiting, departure] : [whole];
    return flight.display.count > 0 && flight.display.p95 <= 16.8 && intervals.every(({ display, callback }) => display.count && callback.count &&
      display.max <= 50 && display.p95 <= 16.8 && callback.max <= 50);
  } catch (error) {
    const progress = await page?.evaluate(() => ({
      marks: performance.getEntriesByType('mark').map(e => [e.name, e.startTime]),
      inputs: window.landingLog?.inputs, opened: window.landingLog?.opened,
      confirmed: window.landingLog?.confirmed, arrived: window.landingLog?.arrived,
      loading: document.querySelector('#boot')?.dataset.loading,
      counts: [...document.querySelectorAll('#boot progress')].map(bar => [bar.value, bar.max]),
    })).catch(() => undefined);
    await writeFile(stem + '.failure', JSON.stringify({ phase, progress, issues, error: error.stack }));
    console.error(scenario, number, phase, issues);
    throw error;
  } finally {
    await browser.close();
    browser = undefined;
  }
}
const failed = [];
for (let n = 1; n <= +count; n++) for (const scenario of only ? [only] : scenarios) {
  if (!await run(scenario, n)) failed.push(scenario + '-' + n);
}
assert.deepEqual(failed, []);

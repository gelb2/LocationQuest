// 정본: [웨이브](../design/BATTLE-CANON.md#웨이브)
// npm run check:spawn -- <주소> <폴더> chrome|webkit gwangju|argos
import { strict as assert } from 'node:assert';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { takeSlot } from '../game-map/tools/capture-slot.mjs';
import { needFps, showFps } from './fps-meter.mjs';
import { chooseBattle, chooseExplore, daylight, goHome, homePage, measureChosenBattle, openHome, turnClock } from './mode-entry.mjs';
import { skipOpening } from './skip-opening.mjs';
import { spawnWindows } from './spawn-windows.mjs';

const [origin, folder, engine, city] = process.argv.slice(2);
assert.ok(folder && ['chrome', 'webkit'].includes(engine) && ['argos', 'gwangju'].includes(city));
const stem = join(folder, engine + '-' + city);
const query = 'debug&spawnTrace=1&seed=2', url = new URL(origin);
await mkdir(folder, { recursive: true });
await takeSlot(console.log, { handleSignals: false });
const browser = await (engine === 'chrome' ? chromium.launch({ channel: 'chrome', headless: true,
  args: ['--use-angle=metal', '--mute-audio'] }) : webkit.launch({ headless: true }));
const issues = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => issues.push(e.message));
  page.on('console', m => {
    if (issues.length < 100 && /GL_INVALID|not big enough|셰이더 링크 오류|context lost|WebGL: INVALID/i.test(m.text())) issues.push(m.text().slice(0, 250));
  });
  page.on('response', r => {
    const u = new URL(r.url());
    if (u.origin === url.origin && r.status() >= 400 && /^\/(?:game-map|game-mode)\//.test(u.pathname)) issues.push(r.status() + ' ' + u.pathname);
  });
  await page.addInitScript(() => localStorage.setItem('lq-battle-drive-lock', '1'));
  await page.addInitScript(showFps);
  await page.addInitScript(skipOpening);
  // 첫 무리의 프레임부터 재므로 시각은 전투가 시작되기 전에 맞춘다. 두 도시 모두 운영 기록과 같은 13:51(light=day)이다.
  if (city === 'gwangju') await measureChosenBattle(page, query + '&light=day');
  await openHome(page, url.origin, query, { path: homePage });
  if (city === 'argos') {
    // 둘러보기에서 돌린 시계는 첫 화면을 거쳐 투입해도 이어진다. 출발 자리는 작전 화면의 기본값 그대로다.
    await chooseExplore(page);
    await turnClock(page, daylight);
    await goHome(page);
  }
  await chooseBattle(page, { city: city === 'argos' ? 'seoul' : 'gwangju' });
  await page.waitForFunction(() => window.__battle?.field.clock > .1 && window.__battle.field.stats.waves >= 1, null, { timeout: 90000 });
  await needFps(page, '재기 전');
  const start = await page.evaluate(() => {
    const { field, game, view, renderer, units } = window.__battle;
    const original = field.spawnTrace.spawn;
    const groups = window.spawnGroups = { '1:1': { time: field.clock, ready: units.ready } };
    let last = '1:1';
    field.spawnTrace.spawn = (spec, wave, group) => {
      last = wave + ':' + group;
      groups[last] ??= { time: field.clock, ready: units.ready };
      original(spec, wave, group);
    };
    // 시계와 편성·위치·준비는 게임 그대로 둔다. 여덟 초가 지난 뒤 남은 적만 치워 다음 무리를 부른다.
    function next() {
      const item = groups[last];
      if (field.clock >= item.time + 8 && !item.cleared) {
        item.cleared = field.clock;
        for (const e of game.enemies) { e.alive = false; e.shadowMesh?.removeFromParent(); }
      }
      if (field.waves.number < 7) requestAnimationFrame(next);
    }
    next();
    return { x: view.tank.x, z: view.tank.z, pixels: [renderer.domElement.width, renderer.domElement.height],
      seed: field.seed, ready: units.ready, entry: field.id, minute: Number(document.querySelector('#timeline .time-dial').getAttribute('aria-valuenow')) };
  });
  console.log(engine, city, start);
  const [hour, minute] = daylight.split(':').map(Number);
  assert.ok(Math.abs(start.minute - hour * 60 - minute) <= 1, '재는 시각이 ' + daylight + '이 아니다: ' + start.minute + '분');
  await page.waitForFunction(() => window.__battle.field.waves.number >= 7, null, { polling: 500, timeout: 200000 });
  await needFps(page, '재는 동안');
  const result = await page.evaluate(() => {
    const b = window.__battle, { spawnTrace, spawned, waves, errors, seed } = b.field.report();
    return { spawned, waves, errors, seed, groups: window.spawnGroups, failures: b.field.stats.spawnFailures,
      reservations: b.field.stats.spawnReservationFailures, rechecks: b.field.stats.spawnRecheckFailures, slots: b.field.stats.spawnSlots,
      ready: b.units.ready, pixels: [b.renderer.domElement.width, b.renderer.domElement.height], spawnTrace };
  });
  const { fields, faults, p95, windows } = result.spawnTrace;
  const events = windows.filter(e => e.wave < 7).map(e => {
    const read = i => Object.fromEntries(fields.map((k, index) => [k, e.frames[i]?.[index]]));
    const actual = read(e.frame - e.from);
    const slowest = e.frames.reduce((best, row, i) => row[1] > e.frames[best][1] ? i : best, 0);
    const peak = { offset: slowest + e.from - e.frame, ...read(slowest) };
    return { wave: e.wave, group: e.group, frame: e.frame, units: e.units, complete: e.complete, ms: actual.ms, actual,
      peak, over25: e.over25, over33: e.over33, consecutive: e.consecutive, max: e.max, failed: e.failed, uploads: e.uploads };
  });
  const timing = spawnWindows(result.spawnTrace);
  await writeFile(stem + '.json', JSON.stringify({ engine, city, start, ...result, events, timing, issues }));
  console.log(JSON.stringify({ p95, faults, issues, ready: result.ready, failures: result.failures, slots: result.slots,
    measured: timing.measured, missing: timing.missing.length, late: timing.late.map(e => [e.wave, e.group, e.offset, e.ms]),
    events: events.map(e => [e.wave, e.group, e.ms, e.max, e.over25, e.over33, e.failed, e.actual.bufferData, e.actual.linkProgram, e.peak.offset]) }));
  await page.screenshot({ path: stem + '.jpg', type: 'jpeg', quality: 86, timeout: 30000 });
  for (const wave of [1, 2, 6]) for (const group of [1, 2])
    assert.ok(events.some(e => e.wave === wave && e.group === group), '무리 기록 없음 ' + wave + ':' + group);
  assert.deepEqual([...issues, ...result.errors, ...faults], []);
  assert.equal(start.entry, 'map');
  assert.equal(start.ready, 32, '첫 무리 등장 전에 적 기종 전부 준비');
  assert.equal(result.ready, 32);
  const models = Object.entries(result.spawnTrace.modelSteps);
  assert.equal(models.length, 32);
  assert.equal(models.reduce((n, [, steps]) => n + steps.copy?.count, 0), 232, '기종별 사본 수 합계');
  for (const [id, steps] of models) {
    assert.deepEqual([0, 1, 2].map(level => steps['tier:' + level]?.count), [1, 1, 1], id);
    assert.ok([7, 8].includes(steps.copy?.count), id);
    assert.equal(steps.copyDraw?.count, steps.copy.count, id + ' 사본의 GPU 제출');
    assert.equal(steps.texture?.count, 3, id);
  }
  const { planned, spawned, pending, excluded } = result.slots;
  assert.ok(planned > 0 && spawned > 0);
  assert.equal(planned, spawned + pending + excluded.tile + excluded.outside + excluded.candidate, '편성에서 사라진 적');
  assert.equal(windows.reduce((n, entry) => n + entry.units.length, 0), spawned, '등장 시각이 빠진 유닛');
  for (const counts of [result.reservations, result.rechecks, result.failures]) {
    assert.equal(counts.model, 0, '미준비 모형');
    assert.equal(counts.pool, 0, '재사용할 사본 부족');
  }
  assert.ok(events.every(e => e.peak.ms === e.max && e.ms > 0), '등장 전후 소요 시간 누락');
  assert.deepEqual(result.pixels, start.pixels);
  assert.ok(events.filter(e => e.wave > 1).every(e => e.complete), '프레임 기록 부족');
  assert.deepEqual(timing.missing, [], '등장 전후에 빠진 프레임');
  assert.ok(p95 > 0 && p95 <= 16.8 && !timing.late.length, 'p95 또는 등장 전후 지연 ' + JSON.stringify([p95, timing.late]));
} finally {
  await browser.close();
}

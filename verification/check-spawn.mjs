// 정본: [웨이브](../design/BATTLE-CANON.md#웨이브)
// npm run check:spawn -- <주소> <폴더> chrome|webkit gwangju|argos
import { strict as assert } from 'node:assert';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium, webkit } from 'playwright-core';
import { takeSlot } from '../game-map/tools/capture-slot.mjs';

const [origin, folder, engine, city] = process.argv.slice(2);
assert.ok(folder && ['chrome', 'webkit'].includes(engine) && ['argos', 'gwangju'].includes(city));
const stem = join(folder, engine + '-' + city);
const query = city === 'argos' ? 'city=seoul&view=3d&operation=1' : 'city=gwangju&view=3d&battle=1';
const url = new URL('/game-map/index.html?' + query + '&light=day&debug&spawnTrace=1&seed=2', origin);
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
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__battle?.field.clock > .1 && window.__battle.field.stats.waves >= 1, null, { timeout: 90000 });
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
    return { x: view.tank.x, z: view.tank.z, pixels: [renderer.domElement.width, renderer.domElement.height], seed: field.seed };
  });
  console.log(engine, city, start);
  await page.waitForFunction(() => window.__battle.field.waves.number >= 7, null, { polling: 500, timeout: 200000 });
  const result = await page.evaluate(() => {
    const b = window.__battle, { spawnTrace, spawned, waves, errors, seed } = b.field.report();
    return { spawned, waves, errors, seed, groups: window.spawnGroups, failures: b.field.stats.spawnFailures,
      ready: b.units.ready, pixels: [b.renderer.domElement.width, b.renderer.domElement.height], spawnTrace };
  });
  const { fields, faults, p95, windows } = result.spawnTrace;
  const events = windows.filter(e => e.wave < 7).map(e => {
    const actual = Object.fromEntries(fields.map((k, index) => [k, e.frames[e.frame - e.from]?.[index]]));
    return { wave: e.wave, group: e.group, frame: e.frame, units: e.units, complete: e.complete, ms: actual.ms, actual,
      over25: e.over25, over33: e.over33, consecutive: e.consecutive, max: e.max, failed: e.failed, uploads: e.uploads };
  });
  const slow = events.filter(e => !(e.ms <= 25));
  await writeFile(stem + '.json', JSON.stringify({ engine, city, start, ...result, events, issues }));
  console.log(JSON.stringify({ p95, faults, issues, ready: result.ready, failures: result.failures,
    events: events.map(e => [e.wave, e.group, e.ms, e.max, e.over25, e.over33, e.failed, e.actual.bufferData, e.actual.linkProgram]) }));
  await page.screenshot({ path: stem + '.jpg', type: 'jpeg', quality: 86, timeout: 30000 });
  for (const wave of [1, 2, 6]) for (const group of [1, 2])
    assert.ok(events.some(e => e.wave === wave && e.group === group), '무리 기록 없음 ' + wave + ':' + group);
  assert.deepEqual([...issues, ...result.errors, ...faults], []);
  assert.deepEqual(result.pixels, start.pixels);
  assert.ok(events.filter(e => e.wave > 1).every(e => e.complete), '프레임 기록 부족');
  assert.ok(p95 > 0 && p95 <= 16.8 && !slow.length, 'p95 또는 등장 순간 지연 ' + JSON.stringify([p95, slow.map(e => [e.wave, e.group, e.ms])]));
} finally {
  await browser.close();
}

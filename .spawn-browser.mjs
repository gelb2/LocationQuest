import { chromium, webkit } from 'playwright-core';
import { strict as assert } from 'node:assert';
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, resolve } from 'node:path';
const root = resolve('public'), types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.wasm': 'application/wasm' };
const server = createServer((req, res) => {
  const path = resolve(root, '.' + decodeURI(new URL(req.url, 'http://localhost').pathname));
  try {
    assert.ok(path.startsWith(root + '/'));
    const stat = statSync(path); assert.ok(stat.isFile());
    res.writeHead(200, { 'Content-Type': types[extname(path)] ?? 'application/octet-stream', 'Content-Length': stat.size });
    createReadStream(path).pipe(res);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const [name = 'chrome', city = 'gwangju', label = 'before'] = process.argv.slice(2);
let browser;
try {
  browser = name === 'chrome'
    ? await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--mute-audio'] })
    : await webkit.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const errors = [], pageErrors = [];
  page.on('pageerror', error => { console.log('페이지 오류', error.message); pageErrors.push(error.message); });
  page.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/i.test(m.text())) console.log(m.text().slice(0, 900)); if (/GL_INVALID|not big enough|셰이더 링크 오류|context lost/i.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(() => { localStorage.setItem('lq-battle-drive-lock', '1'); });
  const query = city === 'argos' ? 'city=seoul&view=3d&operation=1' : 'city=' + city + '&view=3d&battle=1';
  await page.goto('http://127.0.0.1:' + server.address().port + '/game-map/index.html?' + query + '&light=day&debug&spawnTrace=1&seed=2');
  const timeout = 85000;
  let observed;
  const monitor = setInterval(async () => {
    try {
      const status = await page.evaluate(() => {
        const b = window.__battle;
        return { clock: b && Math.round(b.field.clock), ready: b?.units.ready, wave: b?.field.waves?.number,
          faults: b?.field.stats.errors.slice(0, 3), heading: document.querySelector('#stage h2')?.textContent };
      });
      const json = JSON.stringify(status);
      if (json !== observed) { observed = json; console.log(json); }
    } catch {}
  }, 10000);
  monitor.unref();
  await page.waitForFunction(() => window.__battle?.field.clock > .1, null, { timeout });
  await page.waitForFunction(() => window.__battle.field.stats.waves >= 1, null, { timeout });
  await page.screenshot({ path: '.git/spawn-check/' + [label, name, city].join('-') + '.jpg', type: 'jpeg', quality: 84, timeout: 45000 });
  if (label === 'natural') {
    await page.waitForFunction(() => {
      const { spawned } = window.__battle.field.stats;
      return spawned.heavy + spawned.light + spawned.air + spawned.jet >= 10;
    }, null, { timeout, polling: 250 });
    const jet = await page.evaluate(() => {
      const { game, field } = window.__battle;
      const plane = game.enemies.find(e => e.isJet && e.alive);
      if (!plane) return null;
      const { id } = plane.spec, steps = field.report().spawnTrace.modelSteps[id];
      game.damageEnemy(plane, plane.hp + 1, plane.root.position);
      return { id, active: plane.alive, rehearsed: steps.wreckDraw.count > 0 && steps.gunWreckDraw.count > 0 };
    });
    console.log('실시간 둘째 무리와 전투기 격추', JSON.stringify(jet));
    assert.ok(jet?.rehearsed && jet.active === false);
  }
  if (label === 'after') {
    await page.evaluate(() => window.__battle.hold(true));
    await page.waitForFunction(() => window.__battle.units.ready === 32, null, { timeout });
    await page.evaluate(() => {
      const b = window.__battle, { field, game } = b;
      b.rate = 6;
      b.hold(false);
      window.spawnGroups = {};
      const record = field.spawnTrace.spawn;
      field.spawnTrace.spawn = (spec, wave, group) => {
        const key = wave + ':' + group;
        (window.spawnGroups[key] ??= { first: field.clock, specs: [] }).specs.push(spec.id);
        record(spec, wave, group);
      };
      let lastRound = '';
      function next() {
        const wave = field.waves.number, group = field.waves.group;
        const key = wave + ':' + (group + 1), event = window.spawnGroups[key];
        if (wave === 1 && group === 1 && !event || event && field.clock >= event.first + 8 || wave === 1 && group === 0) {
          if (lastRound !== key) {
            lastRound = key;
            for (const e of game.enemies) { e.alive = false; e.shadowMesh?.removeFromParent(); }
          }
        }
        if (wave < 7) requestAnimationFrame(next);
      }
      next();
    });
    await page.waitForFunction(() => window.__battle.field.waves.number >= 7, null, { timeout });
  }
  const result = await page.evaluate(() => {
    const { spawnTrace, spawned, waves, errors, seed } = window.__battle.field.report();
    return { spawned, waves, errors, seed, groups: window.spawnGroups, failures: window.__battle.field.stats.spawnFailures,
      resolution: window.__battle.renderer.getPixelRatio(), records: spawnTrace.windows.map(e => ({ wave: e.wave, group: e.group, units: e.units })), faults: spawnTrace.faults, ready: window.__battle.units.ready };
  });
  console.log(JSON.stringify({ name, city, label, ...result, pageErrors, glErrors: errors.length,
    glMessages: [...new Set(errors.map(x => x.replace(/^\[.*?\] /, '')))] }));
  if (label === 'after') {
    for (const wave of [2, 6]) for (const group of [1, 2]) assert.ok(result.groups[wave + ':' + group]?.specs.length, '빠진 무리 ' + wave + ':' + group);
  }
  clearInterval(monitor);
  assert.ok(result.records.length, '등장 기록이 없습니다');
  assert.deepEqual([...result.errors, ...pageErrors, ...result.faults], []);
} finally {
  await browser?.close();
  console.log('브라우저 정상 종료');
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}

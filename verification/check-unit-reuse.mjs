// 안내: [탱크와 적을 그리는 방법](../game-mode/README.md#탱크와-적을-그리는-방법)
// node verification/check-unit-reuse.mjs <로컬 주소> <기록 폴더> chrome|webkit
import assert from 'node:assert/strict';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { webkit } from 'playwright-core';
import { launchBrowser } from './browser.mjs';
import { chooseBattle, daylight, homePage, openHome, turnClock } from './mode-entry.mjs';
import { skipOpening } from './skip-opening.mjs';
import { takeSlot } from '../game-map/tools/capture-slot.mjs';

const [origin, folder, engine] = process.argv.slice(2);
assert.ok(folder && ['chrome', 'webkit'].includes(engine));
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname));
const path = new URL('../game-mode/src/enemies/units/', import.meta.url);
const kinds = { tank: 'heavy', carrier: 'light', heli: 'air', jet: 'jet' };
const roster = [];
for (const file of (await readdir(path)).filter(name => name.endsWith('.json')).sort()) {
  const { id, kind } = JSON.parse(await readFile(new URL(file, path)));
  assert.ok(id && kinds[kind]);
  roster.push({ id, kind: kinds[kind] });
}
assert.equal(new Set(roster.map(entry => entry.id)).size, 32);
await mkdir(folder, { recursive: true });
await takeSlot(console.log, { handleSignals: false });
const report = { engine, errors: [], passed: false };
const save = () => writeFile(join(folder, engine + '-reuse.json'), JSON.stringify(report, null, 2));
const browser = engine === 'webkit' ? await webkit.launch({ headless: true })
  : await launchBrowser({ gpu: true, args: ['--use-angle=metal', '--mute-audio'] });
for (const [event, code] of [['SIGINT', 130], ['SIGTERM', 143]]) {
  process.once(event, async () => { try { await browser.close(); } finally { await save(); process.exit(code); } });
}

// 원본 부품 수와 그림자 전용·점묘 전환용 사본을 뺀 메시 수를 같은 기준으로 센다.
function inventory(entries) {
  const b = window.__battle;
  function meshes(root) {
    const found = [];
    root.traverse(o => {
      if (o.isMesh && !o.userData.isHitProxy && !o.userData.shadowOnly && !o.userData.lodOutgoing) found.push(o);
    });
    return found;
  }
  const tank = meshes(b.tankRoot).length;
  if (!entries) return tank;
  const enemies = [];
  for (const { id, kind } of entries) {
    const a = b.late.takeUnit(kind, { id }), c = b.late.takeUnit(kind, { id });
    if (a?.spec?.id !== id || c?.spec?.id !== id) throw new Error('준비된 사본 두 개가 필요합니다. ' + id);
    const parts = kind === 'jet' ? b.game.buildFighterJetMesh(0, a.spec) : b.game.createEnemyMesh(kind, 0, a.spec);
    const one = meshes(a.root), two = meshes(c.root);
    const shared = new Set(two.map(o => o.geometry));
    const chunks = one.filter(o => o.userData.part);
    const copy = b.units.owner.get(a.root);
    const lod = [0, 1, 2].map(tier => {
      const main = [...copy.meshes(tier, true)].filter(({ object }) => object.userData.part);
      return new Set(main.map(({ object }) => object)).size;
    });
    // 아직 장면에 붙이지 않은 사본을 반납한 뒤 같은 사본이 다시 배정되는지 본다.
    b.units.collect();
    const again = b.late.takeUnit(kind, { id });
    enemies.push({ id, kind, raw: meshes(parts.root).length, fused: one.length, lod,
      chunks: chunks.length, shared: chunks.filter(o => shared.has(o.geometry)).length,
      distinct: a.root !== c.root, reused: again?.root === a.root || again?.root === c.root });
    b.units.collect();
  }
  return { tank, enemies };
}

// 실제 전투 화면에서 Three가 실행한 그리기만 센다. 사본 대조는 이 측정이 끝난 뒤에 한다.
async function countDraws() {
  const b = window.__battle, r = b.renderer;
  const original = r.renderBufferDirect, frames = [];
  let frame;
  r.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    const calls = this.info.render.calls;
    const result = original.call(this, camera, scene, geometry, material, object, group);
    const added = this.info.render.calls - calls;
    if (added && frame) {
      let owner;
      for (let p = object; p; p = p.parent) {
        if (p === b.tankRoot) { owner = 'player'; break; }
        const copy = b.units.owner.get(p);
        if (copy) { owner = copy.made.spec.id + '/' + p.id; break; }
      }
      if (owner) {
        const pass = camera === b.camera ? 'main' : 'other';
        frame[pass][owner] = (frame[pass][owner] ?? 0) + added;
      }
    }
    return result;
  };
  const next = () => new Promise(resolve => requestAnimationFrame(resolve));
  try {
    let previous = await next();
    for (let i = 0; i < 360; i++) {
      frame = { main: {}, other: {}, live: b.game.enemies.filter(e => e.alive).length };
      const now = await next();
      frame.dt = now - previous;
      previous = now;
      frames.push(frame);
    }
  } finally { r.renderBufferDirect = original; }
  return frames;
}

async function open(unmerged) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  page.on('pageerror', error => report.errors.push(String(error)));
  page.on('console', message => {
    if (/GL_INVALID|INVALID_OPERATION|buffer is not big enough|context lost/i.test(message.text()))
      report.errors.push(message.text().slice(0, 250));
  });
  await page.addInitScript(() => localStorage.setItem('lq-battle-drive-lock', '1'));
  await page.addInitScript(skipOpening);
  await openHome(page, origin, 'debug&seed=2' + (unmerged ? '&parts=1' : ''), { path: homePage, wait: { timeout: 120000 } });
  await chooseBattle(page, { wait: { timeout: 120000 } });
  await turnClock(page, daylight);
  await page.waitForFunction(() => window.__battle?.field.clock > .1, null, { timeout: 120000 });
  return page;
}
try {
  const page = await open(false);
  report.ready = await page.evaluate(() => window.__battle.units.ready);
  report.frames = await page.evaluate(countDraws);
  await save();
  report.inventory = await page.evaluate(inventory, roster);
  await page.close();
  await save();
  const original = await open(true);
  report.originalTank = await original.evaluate(inventory);
  await original.close();
  assert.equal(report.ready, roster.length);
  assert.ok(report.frames.some(f => f.main.player));
  assert.ok(report.frames.some(f => Object.keys(f.main).some(id => id !== 'player')));
  assert.ok(report.inventory.tank < report.originalTank);
  for (const row of report.inventory.enemies) {
    assert.ok(row.fused < row.raw && row.lod.every(n => n > 0), row.id);
    assert.ok(row.distinct && row.reused && row.shared === row.chunks && row.shared > 0, row.id);
  }
  assert.deepEqual(report.errors, []);
  report.passed = true;
} catch (error) {
  report.failure = String(error);
  throw error;
} finally {
  try { await browser.close(); }
  finally { await save(); console.log(JSON.stringify({ engine, ready: report.ready, passed: report.passed, failure: report.failure })); }
}

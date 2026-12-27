// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
// RESULTS=... node verification/battle-ruins/drive.mjs 1 을지로 a=http://127.0.0.1:포트
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { runChrome, ready, choose, aim, fell, read, save, spots } from './browser.mjs';
import { timers, sample, viewpoints } from './timers.mjs';
import { attachUploads, drive, checkDrive } from './motion.mjs';
import { inventory, submitted } from './inventory.mjs';

export const driveName = (place, run, side, n) => ['주행', place, run, side, n].join('-');

export async function record(page, browser, { origin, place, run, side, n, phone = false, compare = false }) {
  assert.ok(Object.hasOwn(spots, place));
  assert.ok((compare ? [0, 20, 40, 100, 128] : [40, 128]).includes(n) && Number.isInteger(run) && run >= 1 && run <= 6);
  assert.match(side, /^[abc]$/);
  assert.match(origin, /^http:\/\/(?:localhost|127\.0\.0\.1):[1-9][0-9]*$/);
  const name = driveName(place, run, side, n), head = '자리-' + place;
  const utc = new Date().toISOString();
  const start = await ready(page, origin, place, 'summer', phone);
  const eyes = viewpoints(start, head);
  const selected = await choose(page, head + '-건물', 128);
  const groups = [], still = [];
  for (const level of phone && !compare ? n === 40 ? [0, 20, 40] : [100, 128] : [n]) {
    const group = await fell(page, level);
    group.assets = await page.evaluate(inventory, level);
    assert.equal(group.assets.houses, group.walls);
    if (level > 0) assert.ok(group.assets.pieces && group.assets.wall.geometry && group.assets.ground.materials);
    groups.push(group);
    if (side !== 'a') {
      assert.equal(group.ground.overflow, 0);
      assert.equal(group.stock.overflow, 0);
    }
    if (phone || compare) for (const [k, eye] of eyes.entries()) {
      await aim(page, eye);
      const rows = await page.evaluate(sample, { skip: 60, take: 160 });
      assert.equal(rows.length, 160);
      const seen = await page.evaluate(submitted);
      if (side === 'b') assert.equal(seen.wall, seen.wallMaterials);
      still.push({ level, k, rows, seen });
    }
    if (phone || compare) {
      const views = still.filter(s => s.level === level);
      assert.equal(new Set(views.map(s => s.seen.yaw)).size, 6);
      if (level) assert.ok(views.some(s => s.seen.wall) && views.some(s => s.seen.ground));
    }
    console.log(name, '정지', level, '남은 벽', group.walls, '파편', group.ground.active);
  }
  const base = { place, run, side, n, phone, browser, utc, start, eyes, selected, groups, still };
  if (![40, 128].includes(n)) return base;
  const sources = await page.evaluate(attachUploads);
  const result = await page.evaluate(drive, n);
  if (!phone) assert.ok(result.timed);
  const movement = checkDrive(result);
  assert.deepEqual(await page.evaluate(() => {
    const { renderer } = window.__battle;
    return [innerWidth, innerHeight, devicePixelRatio, renderer.domElement.width, renderer.domElement.height];
  }), [start.width, start.height, start.dpr, ...start.canvas], '측정 중 화면 크기 변경');
  const raw = { ...base, sources, movement, result };
  console.log(name, '주행', movement.metres.toFixed(2), 'm', movement.degrees.toFixed(1), '도',
    result.frames.length, '장', result.frames.reduce((total, r) => total + r.matrixBytes, 0), '행렬 바이트');
  return raw;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [turn, place, input, only] = process.argv.slice(2);
  const run = Number(turn), [side, origin] = input.split('=');
  for (const n of only ? [Number(only)] : [40, 128]) {
    const name = driveName(place, run, side, n);
    if (read(name)) {
      assert.deepEqual(read(name + '-chrome').left, []);
      checkDrive(read(name).result);
      continue;
    }
    let raw;
    await runChrome(origin, name, true, async (page, browser) => {
      await timers(page);
      raw = await record(page, browser, { origin, run, place, side, n });
    });
    save(name, raw);
  }
}

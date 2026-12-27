// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
// GPU 시간과 사진 모두 창 없는 Chrome에서 같은 자리와 건물 번호를 쓴다.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { skipOpening } from '../skip-opening.mjs';

export const spots = {
  을지로: ['yongsan', '37.566344,126.990997'],
  강남: ['gangnam', '37.4989,127.0276'],
  홍대: ['mapo', '37.5556,126.9235'],
};
export const output = resolve(process.env.RESULTS || '.local-data/ruins');
mkdirSync(output, { recursive: true });
export const save = (name, obj) => writeFileSync(join(output, name + '.json'), JSON.stringify(obj) + '\n');
export const read = name => existsSync(join(output, name + '.json')) && JSON.parse(readFileSync(join(output, name + '.json')));
export const pause = ms => new Promise(r => setTimeout(r, ms));

export async function runChrome(origin, name, timing, run) {
  const args = ['--use-angle=metal', '--mute-audio'];
  if (timing) args.push('--disable-frame-rate-limit', '--disable-gpu-vsync');
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args });
  const pids = new Set(), errors = [];
  const session = await browser.newBrowserCDPSession();
  const collect = async () => {
    const { processInfo } = await session.send('SystemInfo.getProcessInfo');
    for (const p of processInfo) if (Number.isInteger(p.id) && p.id > 1) pids.add(p.id);
    save(name + '-chrome', { pids: [...pids] });
  };
  let closing;
  const finish = async () => {
    await Promise.race([collect().catch(() => {}), new Promise(resolve => setTimeout(resolve, 1500).unref())]);
    await browser.close();
    const live = () => [...pids].filter(pid => { try { process.kill(pid, 0); return true; } catch { return false; } });
    for (let i = 0; i < 40 && live().length; i++) await pause(100);
    const left = live();
    save(name + '-chrome', { pids: [...pids], left });
    console.log('검사 브라우저', pids.size, '남은 프로세스', left);
    assert.deepEqual(left, []);
  };
  const close = () => closing ??= finish();
  const quit = () => close().finally(() => process.exit(143));
  const signals = ['SIGALRM', 'SIGTERM', 'SIGHUP', 'SIGINT'];
  for (const sig of signals) process.once(sig, quit);
  try {
    await collect();
    assert.ok(pids.size, '브라우저 프로세스 기록');
    const page = await (await browser.newContext({
      viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true,
      locale: 'ko-KR', serviceWorkers: 'block',
    })).newPage();
    await collect();
    page.on('pageerror', e => errors.push(String(e).slice(0, 250)));
    page.on('console', msg => { if (msg.type() === 'error') console.error('브라우저', msg.text().slice(0, 250)); });
    page.on('response', res => { if (res.status() >= 400) console.warn('응답', res.status(), new URL(res.url()).pathname); });
    await run(page, browser.version());
    assert.deepEqual(errors, []);
  } finally {
    if (errors.length) console.error('화면 오류', errors.slice(0, 4));
    await close();
    for (const sig of signals) process.off(sig, quit);
  }
}

export async function ready(page, origin, place, season = 'summer', phone = false) {
  const [region, at] = spots[place];
  const clock = '14:00', timeout = phone ? 150000 : 70000;
  const url = `${origin}/game-map/index.html?city=seoul&view=3d&battle=1&region=${region}&at=${at}&clock=${clock}&debug&seed=2&season=${season}`;
  if (phone) await page.enter(url, timeout);
  else {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    const running = () => page.waitForFunction(() => window.__battle?.game && document.getElementById('boot')?.hidden !== false, null, { timeout });
    const go = page.locator('.argos-operation[open] [data-go]:enabled');
    await Promise.race([running(), go.waitFor({ timeout }).then(() => page.evaluate(skipOpening)).then(() => go.click()).catch(() => {})]);
    await running();
  }
  await page.evaluate(() => {
    const battle = window.__battle;
    battle.hold(true);
    battle.field.lockDrive(true);
    battle.field.tour.fight = false;
    battle.late.enemyFireEnabled = false;
    battle.game.clearAllEnemies();
  });
  await pause(5000);
  const stats = await page.evaluate(phone => {
    const { tankRoot, renderer, camera, field } = window.__battle, t = tankRoot.position, c = camera.position;
    const gl = renderer.getContext(), info = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    if (window.__still) {
      window.__still.gl = gl;
      window.__still.multi = gl.getExtension('WEBGL_multi_draw');
      window.__still.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
      window.__still.phone = phone;
      window.__still.cpuOnly = phone && !window.__still.ext;
    }
    return { gpu, t: t.toArray(), o: [c.x - t.x, c.y - t.y, c.z - t.z], width: innerWidth, height: innerHeight,
      dpr: devicePixelRatio, touch: navigator.maxTouchPoints, canvas: [renderer.domElement.width, renderer.domElement.height],
      fallen: Object.values(field.ruinsLeft().tiles).flat().length, errors: field.stats.errors };
  }, phone);
  if (phone) assert.ok(stats.width > 0 && stats.height > 0 && stats.dpr > 0);
  else assert.deepEqual([stats.width, stats.height, stats.dpr], [1180, 820, 2]);
  assert.ok(stats.touch > 0);
  assert.doesNotMatch(stats.gpu, /swiftshader|software|llvmpipe/i);
  assert.equal(stats.fallen, 0);
  assert.deepEqual(stats.errors, []);
  return stats;
}

export async function choose(page, name, n, pilotis = false) {
  const old = read(name);
  // 두 판에서 모양이 다른 건물(전용 모형을 새로 붙인 것)은 고르지 않는다. 건물 번호의 목록을 SKIP 파일로 준다.
  const skip = process.env.SKIP ? JSON.parse(readFileSync(process.env.SKIP, 'utf8')) : [];
  const picked = await page.evaluate(({ n, old, pilotis, skip }) => {
    const { field, tankRoot } = window.__battle, { x, z } = tankRoot.position;
    const inside = b => !b.isDeck && !b.isHalt && !b.lasting && !b.over && b.tile.state === 'built' && b.state === 'intact' && !skip.some(id => b.key.includes(id + ':'));
    const holds = b => !pilotis || b.item?.settings?.entrance?.type === 'pilotis' && b.item.floors >= 2 && b.item.heightM > 5.4;
    const near = field.near(x, z, pilotis ? 700 : 260).filter(b => inside(b) && holds(b));
    const nearest = (x, z) => (a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z) || a.key.localeCompare(b.key);
    near.sort(nearest(x, z));
    if (pilotis && near.length) near.sort(nearest(near[0].x, near[0].z));
    const byKey = new Map(near.map(b => [b.key, b]));
    const found = old ? old.map(b => byKey.get(b.key)).filter(Boolean) : near.slice(0, n);
    window.__fell = found;
    return found.map(b => ({ key: b.key, x: b.x, y: b.baseY, z: b.z, h: b.h }));
  }, { n, old, pilotis, skip });
  assert.equal(picked.length, n, '무너뜨릴 건물 수');
  assert.equal(new Set(picked.map(b => b.key)).size, n);
  if (old) assert.deepEqual(picked, old, '건물 번호와 위치');
  else save(name, picked);
  return picked;
}

export async function aim(page, eye) {
  await page.evaluate(eye => {
    window.__battle.eye = eye;
    window.__battle.hold(false);
  }, eye);
  await pause(900);
  await page.evaluate(() => window.__battle.hold(true));
  await pause(400);
  const eyeNow = await page.evaluate(() => window.__battle.camera.position.toArray());
  assert.deepEqual(eyeNow, eye[0], '카메라가 지정한 자리에 섰는지');
}

// FELL=n, 앞에서 부순 것에 이어 n채가 될 때까지 같은 건물을 때리고, 전체 피해 목록까지 확인한다.
export async function fell(page, n, capture) {
  await page.evaluate(() => window.__battle.hold(false));
  const end = Date.now() + 60000;
  let waiting, first = true;
  do {
    waiting = await page.evaluate(n => {
      const { tankRoot, game } = window.__battle;
      let left = 0;
      for (const b of window.__fell.slice(0, n)) {
        if (b.state !== 'ruined') left++;
        if (b.state === 'intact') game.damageBuilding(b, b.maxHp * 4, new tankRoot.position.constructor(b.x, b.baseY + 3, b.z));
      }
      return left;
    }, n);
    if (first && capture) { await pause(1200); await capture(); }
    first = false;
    await pause(700);
  } while (waiting && Date.now() < end);
  assert.equal(waiting, 0, '무너지지 않은 건물 수');
  await pause(capture ? 9000 : 6000);
  await page.evaluate(() => window.__battle.hold(true));
  const result = await page.evaluate(n => {
    const { field, game } = window.__battle, wanted = window.__fell.slice(0, n);
    const keys = new Set(wanted.map(b => b.key));
    const fallen = Object.entries(field.ruinsLeft().tiles).flatMap(([tile, ids]) => ids.map(id => tile + '|' + id));
    return { n: fallen.length, extra: fallen.filter(key => !keys.has(key)), missing: wanted.filter(b => b.state !== 'ruined' || !b.rubbleMesh).map(b => b.key),
      enemies: game.enemies.filter(e => e.alive).length, errors: field.stats.errors,
      walls: wanted.filter(b => b.rubbleMesh?.userData.cuts.length).length,
      ground: field.groundParts.counts(), stock: field.groundParts.wallCounts?.(), evicted: field.cutEvictions() };
  }, n);
  assert.equal(result.n, n);
  assert.deepEqual(result.extra, []);
  assert.deepEqual(result.missing, []);
  assert.deepEqual(result.errors, []);
  assert.equal(result.enemies, 0);
  return result;
}

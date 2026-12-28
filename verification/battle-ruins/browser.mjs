// 정본: [들이받기와 무너짐](../../design/BATTLE-CANON.md#들이받기와-무너짐)
// GPU 시간과 사진 모두 창 없는 Chrome에서 같은 자리와 건물 번호를 쓴다.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { battleUp, beforeEntry, chooseBattle, clockWheel, menuUp, moveToStart, openHome, turnClock } from '../mode-entry.mjs';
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

/** 투입이 단추가 아니라 전투 주소의 링크인 판이다. 견주는 두 판의 포트는 실행할 때 정해져 LQ_BEFORE_ENTRY 에 적을 수 없으므로 첫 화면의 HTML로도 가른다. 새 판을 잘못 갈라도 전투 주소가 거부되어 실패한다. */
const isOld = async origin => beforeEntry(origin) || /<a\b[^>]*data-entry="battle"/.test(await (await fetch(origin + '/game-map/home.html')).text());

/** 첫 화면을 거치지 않는 옛 판. 새 판의 첫 화면이 여는 지도와 좌표의 원점이 같도록 구역은 용산으로 적는다. 출발 자리는 `at` 에서 가장 가까운 곳이다. */
async function openOld(page, origin, at, { clock, season, phone, timeout }) {
  const url = `${origin}/game-map/index.html?city=seoul&view=3d&battle=1&region=yongsan&at=${at}&clock=${clock}&debug&seed=2&season=${season}`;
  if (phone) return page.enter(url, timeout);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  const running = () => page.waitForFunction(() => window.__battle?.game && document.getElementById('boot')?.hidden !== false, null, { timeout });
  const go = page.locator('.argos-operation[open] [data-go]:enabled');
  await Promise.race([running(), go.waitFor({ timeout }).then(() => page.evaluate(skipOpening)).then(() => go.click()).catch(() => {})]);
  await running();
}

/** 갤럭시 탭(phone.mjs)에는 Playwright의 기다리기가 없다. 문서가 바뀌는 사이의 오류만 넘기고 다시 묻는다. */
export const waitable = page => ({
  evaluate: page.evaluate,
  waitForTimeout: pause,
  async waitForFunction(test, arg, { timeout }) {
    const end = Date.now() + timeout;
    do {
      try { if (await page.evaluate(test, arg)) return; }
      catch (error) { if (!/context was destroyed|Cannot find context|navigated/i.test(error.message)) throw error; }
      await pause(200);
    } while (Date.now() < end);
    throw Error('갤럭시 화면을 기다리는 시간 초과');
  },
});

/** 갤럭시에서 첫 화면의 `아르고스 투입`과 작전 화면의 `출격하기`를 누르고, 화면의 시계를 휠로 돌린다. */
async function enterOnPhone(page, address, clock, timeout) {
  const tab = waitable(page), tap = selector => page.evaluate(selector => document.querySelector(selector).click(), selector, true);
  const healthy = async () => assert.equal(await page.evaluate(() => document.querySelector('dialog.frame-stalled, #boot[data-error], #overlay[data-error]')?.innerText ?? ''), '', '갤럭시에서 화면을 열지 못했다');
  await page.evaluate(address => { location.assign(address); }, address);
  await tab.waitForFunction(menuUp, null, { timeout });
  await healthy();
  await tap('#boot [data-entry=battle]');
  const go = '.argos-operation[open] [data-go]:enabled';
  await tab.waitForFunction(go => Boolean(document.querySelector(go)), go, { timeout });
  await tap(go);
  await tab.waitForFunction(battleUp, true, { timeout });
  await healthy();
  const { target, wheel } = clockWheel(clock, await page.evaluate(() => Number(document.querySelector('#timeline .time-dial').getAttribute('aria-valuenow'))));
  await page.evaluate(deltaY => { document.querySelector('#timeline .time-dial').dispatchEvent(new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true })); }, wheel);
  await tab.waitForFunction(target => Math.abs(Number(document.querySelector('#timeline .time-dial').getAttribute('aria-valuenow')) - target) <= 1, target, { timeout: 15000 });
  return tab;
}

export async function ready(page, origin, place, season = 'summer', phone = false) {
  const [, at] = spots[place], spot = at.split(',').map(Number);
  const clock = '14:00', timeout = phone ? 150000 : 70000, query = `debug&seed=2&season=${season}`;
  if (await isOld(origin)) await openOld(page, origin, at, { clock, season, phone, timeout });
  else if (phone) await moveToStart(await enterOnPhone(page, `${origin}/?${query}`, clock, timeout), spot);
  else {
    await openHome(page, origin, query, { wait: { timeout } });
    await page.evaluate(skipOpening);
    await chooseBattle(page, { origin: spot, wait: { timeout } });
    await turnClock(page, clock);
    // 옛 판과 같은 건물과 카메라를 쓰도록 길 위로 옮겨진 몇 m를 되돌린다.
    await moveToStart(page, spot);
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

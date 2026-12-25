// 정본: [메모리와 끊김](../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 투입 검사의 `모든 길`이 쓴다. 로딩 막이 걷힌 뒤 처음 나간 요청을 길과 단추마다 적는다.
import assert from 'node:assert/strict';
import { battleReadyAt } from './launch-health.mjs';

/** 막이 걷힌 뒤에도 나가도 되는 요청: 달리거나 둘러보는 자리의 지도 조각과 서버에 알리는 요청. */
export const allowedLate = path => path.startsWith('/api/') || /\/cities\/[a-z-]+\/(?:tiles|buildings\/meshes)\/-?\d+_-?\d+/.test(path);

/** `veils` 는 막이 덮이고 걷힌 때 [시각, 덮였는지]의 차례다. 그때 덮여 있었으면 참이다. */
export const covered = (veils, at) => veils.findLast(([time]) => time <= at)?.[1] ?? true;

/** 막이 걷힌 뒤 나간 요청을 단추마다 모은다. 옮기는 막 안에서 받아도 되는 단추(`behind`)만 덮인 동안의 요청을 뺀다. */
export function lateRequests(sent, veils, stages) {
  const found = [];
  for (const { path, at } of sent) {
    const stage = stages.findLast(one => one.at <= at);
    if (!stage || allowedLate(path) || stage.behind && covered(veils, at)) continue;
    found.push([stage.name, path]);
  }
  return found;
}

/** 페이지의 막과 요청을 본다. 여는 순서를 돌고 나서 `late()` 를 읽는다. */
export async function watchRequests(page) {
  const sent = [], veils = [], stages = [];
  await page.exposeFunction('lqVeil', (at, on) => { veils.push([at, on]); });
  await page.addInitScript(() => {
    let last;
    const seen = () => {
      const boot = document.getElementById('boot'), overlay = document.getElementById('overlay');
      const menu = boot && !boot.hidden && !boot.hasAttribute('data-loading') && !boot.hasAttribute('data-error');
      const map = document.getElementById('scene')?.dataset.mode && overlay?.hidden && ![...document.querySelectorAll('[data-loading]:not([hidden])')].some(node => node.checkVisibility({ visibilityProperty: true }));
      const on = !menu && !map;
      if (on !== last) { last = on; window.lqVeil(performance.timeOrigin + performance.now(), on); window.lqOpen = !on; }
      requestAnimationFrame(seen);
    };
    seen();
  });
  page.on('request', request => {
    const { protocol, pathname } = new URL(request.url());
    if (!protocol.startsWith('http')) return;
    const one = { path: pathname, at: Date.now() };
    // 새 페이지로 가는 길은 그 페이지의 막이 걷힐 때까지 다시 로딩이다.
    if (request.isNavigationRequest()) { veils.push([one.at, true]); if (stages.length) stages.push({ ...stages.at(-1), at: one.at, behind: true }); return; }
    sent.push(one);
    // 알림은 늦게 온다. 브라우저가 적은 시작 시각이 있으면 그것을 쓴다.
    page.waitForEvent('requestfinished', { predicate: done => done === request, timeout: 0 }).then(() => { const { startTime } = request.timing(); if (startTime > 0) one.at = Math.min(one.at, startTime); }, () => {});
  });
  const open = () => page.waitForFunction(() => window.lqOpen || document.querySelector('#boot[data-error], #overlay[data-error]'), null, { timeout: 90000 });
  return {
    open, veils, stages, sent,
    /** 여기부터 나간 요청은 `name` 의 것이다. 처음 여는 단계는 막이 걷힌 때부터 센다. */
    stage(name, behind = false) { stages.push({ name, at: Date.now(), behind }); },
    late: () => lateRequests(sent, veils, stages),
  };
}

const idle = 5000;
/** 여섯 길과 동네 옮기기. 모두 새 저장소로 처음 온 방문이다. */
export const journeys = {
  '첫 화면에서 탐색': async go => { await go.load('/?'); await go.enter('explore'); },
  '첫 화면에서 투입': async go => { await go.load('/?'); await go.enter('battle'); },
  '3D 주소': async go => { await go.load('/?city=seoul&region=jongno&view=3d&'); await go.deploy('투입'); },
  // 나온 뒤 다시 투입해야 전투 주소에서 작전 자료를 빠뜨린 것이 드러난다.
  '전투 주소': async go => { await go.load('/game-map/index.html?city=seoul&view=3d&battle=1&'); await go.leave(); await go.deploy('다시 투입'); },
  '2D 주소': async go => { await go.load('/game-map/index.html?city=seoul&region=jongno&view=2d&'); await go.view('3d'); await go.deploy('투입'); },
  '나왔다 다시 투입': async go => { await go.load('/?'); await go.enter('battle'); await go.leave(); await go.deploy('다시 투입'); },
  '동네 옮기기': async go => { await go.load('/?city=seoul&region=jongno&view=3d&'); await go.move('홍대'); await go.view('2d'); await go.view('3d'); },
};

/** 길 하나를 새 페이지에서 돌고 막이 걷힌 뒤의 요청을 돌려준다. */
export async function takeJourney(page, origin, name) {
  const watch = await watchRequests(page), rest = () => page.waitForTimeout(idle);
  const fighting = () => page.waitForFunction(() => document.body.hasAttribute('data-battle') && window.__battle?.field.clock > 0 && !document.querySelector('.argos-operation[open]') && !document.querySelector('#mode-switch[aria-busy=true]'), null, { timeout: 90000 });
  /** 막이 걷힌 바로 뒤에 부른다. 전투를 준비하지 못한 지도도 열리고 투입까지 되므로 화면만 보아서는 모른다. */
  const prepared = async () => assert.ok(await page.evaluate(battleReadyAt) > 0, '막이 걷힐 때까지 전투를 다 준비하지 못했다');
  const launch = async () => { await page.locator('.argos-operation[open] [data-go]:enabled').click(); await fighting(); await rest(); };
  await journeys[name]({
    async load(query) {
      watch.stage('여는 로딩 뒤', true);
      await page.goto(origin + query + 'debug&seed=2', { waitUntil: 'domcontentloaded' });
      await watch.open();
      assert.equal(await page.locator('#boot[data-error], #overlay[data-error]').count(), 0, '지도가 열리지 않았다');
      // 전투 주소는 준비를 마친 때를 남기지 않고, 2D 지도는 3D 단추 뒤에 본다.
      if (!/[?&](battle=1|view=2d)&/.test(query)) await prepared();
      await rest();
    },
    async enter(way) {
      watch.stage(way === 'battle' ? '투입' : '탐색');
      await page.locator(`[data-entry=${way}]`).first().click();
      if (way === 'battle') return launch();
      await page.waitForFunction(() => !document.body.hasAttribute('data-boot') && document.getElementById('scene').dataset.mode === '3d', null, { timeout: 60000 });
      await rest();
    },
    async deploy(stage) { watch.stage(stage); await page.locator('#mode-switch').click(); await launch(); },
    async leave() {
      watch.stage('나오기');
      await page.locator('#mode-switch').click();
      await page.locator('#battle-debrief[open] footer button').last().click();
      await page.waitForFunction(() => !document.body.hasAttribute('data-battle') && !document.querySelector('#mode-switch[aria-busy=true]'), null, { timeout: 60000 });
      await rest();
    },
    // 터치 기기는 2D와 3D 사이에서 페이지를 새로 연다. 새 페이지의 로딩은 watchRequests가 가른다.
    async view(mode) {
      watch.stage(mode === '2d' ? '2D 단추' : '3D 단추');
      await page.locator(`.modes [data-mode="${mode}"]`).click();
      await page.waitForFunction(on => window.lqOpen && document.getElementById('scene')?.dataset.mode === on, mode, { timeout: 90000 });
      if (mode === '3d') await prepared();
      await rest();
    },
    async move(title) {
      const views = page.locator('.region-views');
      for (let tap = 0; tap < 4 && !await views.isVisible(); tap++) { await page.locator('.place-name').click(); await page.waitForTimeout(500); }
      await page.locator('.region-views [data-view=places]').click();
      const row = page.locator('.region-list [role=option]', { hasText: title }).first();
      if (!await row.isVisible()) await page.locator('.region-list .pick-now').click();
      watch.stage('동네 단추', true);
      await row.click();
      await page.waitForTimeout(1000);
      await watch.open();
      await rest();
      const close = page.locator('.place-close').first();
      if (await close.isVisible()) await close.click();
    },
  });
  return watch;
}

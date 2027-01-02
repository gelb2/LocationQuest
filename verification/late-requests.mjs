// 정본: [메모리와 끊김](../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김) · [앱 아이콘](../design/UI-CANON.md#앱-아이콘)
// 투입 검사의 `모든 길`이 쓴다. 로딩 막이 걷힌 뒤 서버에서 내려받은 파일을 길과 단추마다 적는다. 브라우저에 둔 것을 읽은 요청은 서버가 본문을 보내지 않아 들지 않는다(kept-build.mjs).
import assert from 'node:assert/strict';
import { leaveBattle } from './leave-battle.mjs';
import { checkHomeAddress, chooseBattle, exploreReady, goHome, homeReady } from './mode-entry.mjs';

const tabIcon = path => path === '/icon.svg' || path === '/favicon.ico' || path === '/icon-192.png' || path === '/icons/atlas/icon-192.png';

/** 막이 걷힌 뒤에도 받아도 되는 것: 달리거나 둘러보는 자리의 지도 조각(낱개와 묶음), 서버에 알리는 요청, 주소가 바뀔 때 브라우저가 스스로 다시 묻는 탭 아이콘. 출발지 묶음(`starts/`)은 로딩에서 받아야 하므로 들지 않는다. */
export const allowedLate = path => tabIcon(path) || path.startsWith('/api/') || /\/cities\/[a-z-]+\/(?:tiles|buildings\/meshes|flight|wide|rest)\/-?\d+_-?\d+/.test(path);

/** `veils` 는 막이 덮이고 걷힌 때 [시각, 덮였는지]의 차례다. 그때 덮여 있었으면 참이다. */
export const covered = (veils, at) => veils.findLast(([time]) => time <= at)?.[1] ?? true;

/** 막이 걷힌 뒤의 것을 단추마다 모은다. 탭 아이콘은 서버가 기록한 시각과 바이트를 따로 적는다. */
export function classifyLateRequests(sent, veils, stages) {
  const late = [], tabIcons = [];
  for (const { path, at, bytes } of sent) {
    const stage = stages.findLast(one => one.at <= at);
    if (!stage || stage.behind && covered(veils, at)) continue;
    if (tabIcon(path)) tabIcons.push({ stage: stage.name, path, at, bytes: bytes ?? null });
    else if (!allowedLate(path)) late.push(bytes === undefined ? [stage.name, path] : [stage.name, path, bytes]);
  }
  return { late, tabIcons };
}

export const lateRequests = (sent, veils, stages) => classifyLateRequests(sent, veils, stages).late;

/** 페이지의 막과 요청을 본다. 여는 순서를 돌고 나서 `late()` 를 읽는다. `late(보낸 것)` 은 서버가 적은 것을, 인수가 없으면 브라우저가 부른 요청을 모두 가른다. */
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
    late: (served = sent) => lateRequests(served, veils, stages),
    classify: served => classifyLateRequests(served, veils, stages),
  };
}

const idle = 5000;
/** 여섯 길과 동네 옮기기. 모두 새 저장소로 처음 온 방문이고, 어느 주소로 열어도 첫 화면이 먼저 뜬다. `link` 는 코스 링크를 받아 첫 화면에서 둘러보기를 누른 것이다. */
export const journeys = {
  '첫 화면에서 탐색': async go => { await go.load('/?'); await go.enter('explore'); },
  '첫 화면에서 투입': async go => { await go.load('/?'); await go.enter('battle'); },
  '3D 주소': async go => { await go.link('city=seoul&region=jongno&view=3d'); await go.deploy('투입'); },
  // 나온 뒤 다시 투입해야 전투 주소로 연 첫 화면에서 작전 자료를 빠뜨린 것이 드러난다.
  '전투 주소': async go => { await go.load('/game-map/index.html?city=seoul&view=3d&battle=1&'); await go.enter('battle'); await go.leave(); await go.deploy('다시 투입'); },
  '2D 주소': async go => { await go.link('city=seoul&region=jongno&view=2d'); await go.view('3d'); await go.deploy('투입'); },
  '나왔다 다시 투입': async go => { await go.load('/?'); await go.enter('battle'); await go.leave(); await go.deploy('다시 투입'); },
  '동네 옮기기': async go => { await go.link('city=seoul&region=jongno&view=3d'); await go.move('홍대'); await go.view('2d'); await go.view('3d'); },
};

/** 길 하나를 새 페이지에서 돈다. 막이 걷힌 뒤의 것은 돌려준 값의 `late` 로 읽는다. */
export async function takeJourney(page, origin, name) {
  const watch = await watchRequests(page), rest = () => page.waitForTimeout(idle);
  // 운영 빌드를 여는 검사라 `__battle` 을 찾지 않는다.
  const launch = async () => { await chooseBattle(page, { inspect: false }); await rest(); };
  const steps = {
    async load(query) {
      watch.stage('여는 로딩 뒤', true);
      await page.goto(origin + query + 'debug&seed=2', { waitUntil: 'domcontentloaded' });
      await watch.open();
      await homeReady(page);
      checkHomeAddress(page.url());
      await rest();
    },
    async link(query) {
      await steps.load('/game-map/index.html?' + query + '&run=screen-check&');
      // 장소가 적힌 링크의 둘러보기는 새 페이지를 연다. 그 페이지의 로딩은 watchRequests가 가른다.
      watch.stage('링크의 둘러보기', true);
      await page.locator('#boot [data-entry=explore]').click();
      await exploreReady(page, new URLSearchParams(query).get('view'));
      await rest();
    },
    async enter(way) {
      watch.stage(way === 'battle' ? '투입' : '탐색');
      if (way === 'battle') return launch();
      await page.locator('#boot [data-entry=explore]').click();
      await exploreReady(page);
      await rest();
    },
    /** 둘러보기에 있으면 첫 화면으로 나간 뒤 투입한다. 첫 화면으로 나간 뒤의 요청은 그 이름으로 따로 적는다. */
    async deploy(stage) {
      if (await page.evaluate(() => !document.body.hasAttribute('data-boot'))) {
        watch.stage('메인화면으로 나가기');
        const { width, height } = page.viewportSize();
        await page.mouse.move(width / 2, height / 2, { steps: 3 });
        await goHome(page);
        await rest();
      }
      watch.stage(stage);
      await launch();
    },
    async leave() {
      watch.stage('나오기');
      await leaveBattle(page);
      await rest();
    },
    // 터치 기기는 2D와 3D 사이에서 페이지를 새로 연다. 새 페이지의 로딩은 watchRequests가 가른다.
    async view(mode) {
      watch.stage(mode === '2d' ? '2D 단추' : '3D 단추');
      // 탐색의 단추는 손을 떼고 있으면 숨는다. 빈 곳을 한 번 만진 뒤 누른다.
      const { width, height } = page.viewportSize();
      await page.mouse.move(width / 2, height / 2, { steps: 3 });
      await page.locator(`.tools [data-mode="${mode}"]`).click();
      await page.waitForFunction(on => window.lqOpen && document.getElementById('scene')?.dataset.mode === on, mode, { timeout: 90000 });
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
  };
  await journeys[name](steps);
  return watch;
}

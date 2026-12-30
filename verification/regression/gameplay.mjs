// 정본: [서비스 화면](../../design/UI-CANON.md#서비스-화면) · [지도 조작](../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
// 새 한국어 창에서 서울을 한 번 연다. 장면을 바꾸는 것은 화면 입력뿐이다.
import { readOpening, validateOpening } from './transition.mjs';

const operation = '.argos-operation[open]';
const shop = 'body[data-armory] .armory[open]';
const exit = '#battle-command[data-paused] [data-exit="home"]';
const confirm = '#battle-debrief[data-modal] .debrief-go';

function scene() {
  const visible = el => {
    if (!el || !el.getClientRects().length || !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.x < innerWidth && r.y < innerHeight;
  };
  const shown = query => visible(document.querySelector(query));
  // 부모를 감춰도 자식의 visibility가 따로 지정될 수 있다.
  const marks = [...document.querySelectorAll('.map-markers :is(.real-marker, svg, span, b:not(:empty))')].filter(visible);
  const count = query => marks.filter(el => el.matches(query)).length;
  const boot = document.querySelector('#boot');
  const view = window.__view?.();
  return {
    ms: Math.round(performance.now()), path: location.pathname, device: document.body.dataset.device,
    menu: document.body.hasAttribute('data-boot') && !boot?.hasAttribute('data-loading') &&
      !boot?.querySelector('nav')?.inert && shown('#boot [data-entry=explore]') && shown('#boot [data-entry=battle]'),
    city: document.querySelector('.boot-turn')?.dataset.city, live: boot?.hasAttribute('data-live'),
    explore: shown('#go-home') && document.querySelector('#scene')?.dataset.mode === '3d' && !!document.querySelector('#overlay[hidden]'),
    markers: marks.length, icons: count('.sign svg'), names: count('.sign[data-named] span:not(:empty)'),
    shop: shown('dialog.armory[open]'), route: shown('.argos-operation[open] [data-go]'),
    plan: document.querySelector('.argos-operation[open] [data-plan][aria-pressed=true]')?.dataset.plan,
    battle: document.body.hasAttribute('data-battle') && shown('#battle-hud #battle-pause') && !shown('#argos-opening'),
    clock: window.__battle?.field?.clock, paused: shown('#battle-command[data-paused] [data-exit=home]'),
    error: !!document.querySelector('#boot[data-error], #overlay[data-error], dialog.frame-stalled[open]'),
    camera: view && { target: view.target, metres: Math.hypot(...view.position.map((x, i) => x - view.target[i])),
      zoom: view.zoom, scale: window.visualViewport?.scale ?? 1 }
  };
}

// Playwright의 WebKit 터치 API는 탭만 보낸다. 이때 끌기는 실제 마우스로 따로 기록한다.
async function swipe(page, touch) {
  const { points, onPin } = await page.evaluate(() => {
    const pins = [...document.querySelectorAll('.map-signs .sign[data-named]:not([hidden]) svg')].map(icon => {
      const r = icon.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, onPin: true };
    });
    const middle = [.5, .6, .4].map(h => ({ x: innerWidth * .56, y: innerHeight * h, onPin: false }));
    for (const { x, y, onPin } of [...pins, ...middle]) {
      const step = innerWidth * (x > innerWidth / 2 ? -.012 : .012);
      const points = Array.from({ length: 11 }, (_, i) => ({ x: Math.round(x + i * step), y: Math.round(y) }));
      if (points.every(p => document.elementFromPoint(p.x, p.y)?.matches('#scene canvas'))) return { points, onPin };
    }
    throw Error('지도를 끌 수 있는 화면 가운데가 가려졌습니다.');
  });
  if (touch && page.context().browser()?.browserType().name() === 'chromium') {
    const cdp = await page.context().newCDPSession(page);
    const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    try {
      await send('touchStart', [points[0]]);
      try {
        for (const next of points.slice(1)) {
          await page.waitForTimeout(20);
          await send('touchMove', [next]);
        }
      } finally { await send('touchEnd', []); }
    } finally { await cdp.detach(); }
    return { input: 'single-touch', onPin };
  }
  const [start] = points, end = points.at(-1);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  try { await page.mouse.move(end.x, end.y, { steps: 10 }); }
  finally { await page.mouse.up(); }
  return { input: touch ? 'mouse-on-touch' : 'mouse', onPin };
}

export async function play(page, { origin, checkpoint, touch }) {
  const url = new URL('/game-map/home.html?debug&measure=1&seed=2', origin);
  if (!['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname) || !['http:', 'https:'].includes(url.protocol)) {
    throw Error('로컬 지도 주소가 필요합니다.');
  }
  const assertions = [], scenes = {}, report = { assertions, scenes };
  const check = (name, ok, detail) => assertions.push({ name, ok: Boolean(ok), detail });
  const show = (selector, timeout = 30000) => page.locator(selector).first().waitFor({ state: 'visible', timeout });
  const press = selector => page.locator(selector)[report.touch ? 'tap' : 'click']({ timeout: 15000 });
  const home = () => show('body[data-boot]:not([data-battle]) #boot:not([data-loading]) nav:not([inert]) [data-entry=explore]', 100000);
  let phase = 'menu';
  async function record(name, expected, labels = false) {
    const state = scenes[name] = await page.evaluate(scene);
    check(name + '-scene', !state.error && expected(state), state);
    check(name + '-labels', labels ? state.icons > 0 && state.names > 0 : state.markers === 0,
      { visible: state.markers, names: state.names, icons: state.icons });
    await checkpoint(name);
    return state;
  }
  const menu = s => s.menu && s.city === 'seoul' && !s.route && !s.shop && !s.battle && !s.explore;
  try {
    await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await home();
    report.touch = touch;
    await record(phase, menu);

    phase = 'explore';
    await press('#boot [data-entry=explore]');
    await show('body:not([data-boot]):not([data-battle]) #go-home', 60000);
    await show('.map-signs .sign[data-named]:not([hidden]) span', 12000).catch(error => {
      if (error.name !== 'TimeoutError') throw error;
    });
    await record(phase, s => s.path === '/game-map/explore.html' && s.explore && !s.menu, true);
    phase = 'swipe';
    const before = (await page.evaluate(scene)).camera;
    report.gesture = await swipe(page, report.touch);
    await page.waitForTimeout(450);
    const { camera: after } = await record(phase, s => s.explore && !s.menu, true);
    if (before && after) {
      const shift = Math.hypot(after.target[0] - before.target[0], after.target[2] - before.target[2]);
      const change = Math.abs(after.metres / before.metres - 1);
      check('map-moved', shift > 0.1, { ...report.gesture, metres: shift });
      check('zoom-unchanged', change < .001 && after.zoom === before.zoom && after.scale === before.scale, { before, after, change });
    } else check('map-camera', false, 'measure=1에서 카메라를 읽지 못했습니다.');

    phase = 'return-menu';
    await press('#go-home');
    await home();
    await record(phase, menu);
    const returned = await page.evaluate(scene);
    check('return-menu-held', menu(returned) && returned.markers === 0, returned);
    phase = 'shop';
    await press('#boot [data-entry=battle]');
    await show(operation + ' [data-armory-tab]:enabled');
    await press(operation + ' [data-armory-tab]');
    await show(shop);
    await record(phase, s => s.path === '/game-map/battle.html' && s.shop && !s.explore);
    await press(shop + ' [data-close]');

    phase = 'route';
    await show(operation + ' [data-armory-tab]:enabled');
    await press(operation + ' button[data-plan=short] b');
    await show(operation + ' [data-go]:enabled');
    await record(phase, s => s.route && !s.shop && s.plan === 'short');
    report.waypoints = await page.locator(operation).evaluate(box => {
      const names = box.querySelector('[data-plan=short] small').textContent.split('→');
      const pins = [...box.querySelectorAll('.operation-pins [data-place]')];
      return names.map(name => pins.find(pin => pin.textContent.trim() === name.trim())?.dataset.place ?? null);
    });
    phase = 'opening';
    await press(operation + ' [data-go]:enabled');
    await page.waitForFunction(() => document.querySelector('#argos-opening') &&
      performance.getEntriesByName('오프닝 뒤 준비 끝', 'mark').length > 0 && window.__openingTrace.done, null, { timeout: 90000 });
    report.opening = await page.evaluate(readOpening);
    const assets = validateOpening(report.opening);
    check('opening-timing', assets.timing, { start: report.opening.clickToStart, frame: report.opening.startToFrame });
    check('opening-assets', assets.loaded, assets);
    await checkpoint(phase);
    await press('#argos-opening');

    phase = 'battle';
    await page.waitForFunction(() => !document.querySelector('#argos-opening') &&
      document.body.hasAttribute('data-battle') && window.__battle?.field?.clock > 0, null, { timeout: 45000 });
    const battle = await record(phase, s => s.battle && !s.paused && !s.route);
    report.opening = await page.evaluate(readOpening);
    report.route = await page.evaluate(() => {
      const b = window.__battle;
      return { id: b.navigation.activePlan, stops: b.field.navigation.stops.map(s => typeof s === 'string' ? s : s.id),
        clock: b.field.clock, contextLost: b.renderer.getContext().isContextLost() };
    });
    check('battle-route', report.route.id === 'short' && !report.route.contextLost &&
      report.waypoints.length > 0 && report.route.stops.length === report.waypoints.length + 1 &&
      report.waypoints.every((id, i) => id && report.route.stops[i + 1] === id), report.route);
    check('battle-running', report.route.clock > battle.clock, [battle.clock, report.route.clock]);

    phase = 'pause';
    await press('#battle-pause');
    await show(exit);
    const paused = await record(phase, s => s.paused && s.battle);
    await page.waitForTimeout(400);
    const clock = await page.evaluate(() => window.__battle.field.clock);
    check('clock-paused', clock === paused.clock, [paused.clock, clock]);
    phase = 'exit-menu';
    await press(exit);
    await show(confirm);
    await page.waitForTimeout(400);
    await press(confirm);
    await home();
    await record(phase, menu);
  } catch (error) {
    check(phase + '-failed', false, String(error.message).slice(0, 900));
    report.stoppedAt = phase;
    report.lastScene = await page.evaluate(scene).catch(() => null);
  }
  return report;
}

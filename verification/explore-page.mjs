// 정본: [메모리와 끊김](../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 첫 화면에서 탐색으로 들어가는 검사가 함께 쓰는 여는 순서. 소리는 내지 않는다.
import assert from 'node:assert/strict';
import { devices, webkit } from 'playwright-core';
import { launchGameChrome } from './cheat/chrome.mjs';
import { skipOpening } from './skip-opening.mjs';

/** 브라우저를 띄우고 화면 크기에 맞춘 빈 페이지를 연다. `press` 는 휴대폰에서 두드리고 데스크톱에서 누른다. */
export async function openPage({ engine, shape, report }) {
  const browser = engine === 'webkit' ? await webkit.launch() : await launchGameChrome({ report });
  try {
    const { defaultBrowserType, ...phone } = devices[engine === 'webkit' ? 'iPhone 15 landscape' : 'Pixel 7 landscape'];
    const context = await browser.newContext({ ...shape === 'phone' ? phone : { viewport: { width: 1440, height: 900 } }, locale: 'ko-KR', serviceWorkers: 'block' });
    const page = await context.newPage();
    await page.addInitScript(skipOpening);
    // 맥이 바쁘면 화면이 몇 초씩 멎는다. 누름은 넉넉히 기다린다. 걸린 시간은 검사가 따로 잰다.
    page.setDefaultTimeout(60000);
    // WebKit에는 음소거 인수가 없다. 마지막 출력만 막는다.
    await page.addInitScript(() => {
      const { connect, disconnect } = AudioNode.prototype, silent = new WeakMap();
      AudioNode.prototype.connect = function (to, ...rest) {
        if (!(to instanceof AudioDestinationNode)) return connect.call(this, to, ...rest);
        if (!silent.has(to)) { const gain = to.context.createGain(); gain.gain.value = 0; connect.call(gain, to); silent.set(to, gain); }
        connect.call(this, silent.get(to), ...rest);
        return to;
      };
      AudioNode.prototype.disconnect = function (...args) {
        if (silent.has(args[0])) args[0] = silent.get(args[0]);
        return disconnect.apply(this, args);
      };
    });
    page.on('pageerror', error => report.errors.push(String(error)));
    page.on('console', line => { if (line.type() === 'error' && !line.text().startsWith('Failed to load resource')) report.errors.push(line.text().slice(0, 400)); });
    const press = target => shape === 'phone' ? target.tap() : target.click();
    return { browser, page, press };
  } catch (error) {
    await browser.close();
    throw error;
  }
}

/** 첫 화면을 열고 `서울 탐색` 단추로 들어간다. */
export async function enterExplore({ page, press }, origin, query = '') {
  await page.goto(origin + '/?measure=1' + query, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#boot[data-error], #boot:not([data-loading]) [data-entry=explore]'), null, { timeout: 90000 });
  assert.equal(await page.locator('#boot[data-error]').count(), 0, '첫 화면이 열리지 않았다');
  await press(page.locator('[data-entry=explore]').first());
  await page.waitForFunction(() => !document.body.hasAttribute('data-boot') && window.__view && window.__scene, null, { timeout: 60000 });
  await page.waitForTimeout(2000);
}

/** 동네 단추로 가는 곳. [목록 갈래, 이름] */
export const places = { hongdae: ['places', '홍대'], namsan: ['places', '남산'], jamsil: ['places', '잠실'], gangnam: ['places', '강남역·신논현'], nowon: ['districts', '노원구'] };

/** 동네 단추를 눌러 옮기고 장소 판을 닫는다. */
export async function pickPlace({ page, press }, id, report) {
  const [view, title] = places[id];
  const views = page.locator('.region-views');
  for (let tap = 0; tap < 4 && !await views.isVisible(); tap++) {
    if (tap) report.missedTaps++;
    await press(page.locator('.place-name'));
    await page.waitForTimeout(500);
  }
  await press(page.locator(`.region-views [data-view=${view}]`));
  const row = page.locator('.region-list [role=option]', { hasText: title }).first();
  if (!await row.isVisible()) await press(page.locator('.region-list .pick-now'));
  await press(row);
  const close = page.locator('.place-close').first();
  // 목록을 끝까지 밀어도 닫기 단추는 판 안에 남아 눌린다.
  if (await close.isVisible()) {
    const held = await close.evaluate(button => {
      const panel = button.closest('.trail-panel');
      panel.scrollTop = panel.scrollHeight;
      const box = button.getBoundingClientRect(), frame = panel.getBoundingClientRect();
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      return { scrolled: Math.round(panel.scrollTop), inside: box.top >= frame.top && box.bottom <= frame.bottom && button.contains(hit) };
    });
    report.close.push(held);
    await press(close);
  }
}

/** 페이지 안에서 부른다. 보는 곳(전투에서는 전차)에서 450~800m의 192곳 가운데 선 조각도 먼 땅도 그리지 않는 자리. `north` 는 북쪽에서, `off` 는 카메라가 보는 쪽에서 잰 각(도)이다. 주소에 `debug` 가 있어야 한다. */
export function bareGround() {
  const [x, , z] = document.body.hasAttribute('data-battle') ? window.__battle.view.tank.toArray() : window.__view().target, half = 480;
  const [eye, aim] = document.body.hasAttribute('data-battle') ? [window.__battle.camera.position.toArray(), window.__battle.target.toArray()] : [window.__view().position, window.__view().target];
  const ahead = Math.atan2(aim[0] - eye[0], eye[2] - aim[2]);
  const degrees = angle => Math.round(((angle * 180 / Math.PI) % 360 + 360) % 360);
  const tiles = [...window.__battle.field.tiles.values()].filter(tile => tile.state === 'built' && tile.group.visible);
  let far = false;
  const bare = [];
  window.__scene.traverseVisible(mesh => { if (mesh.name === 'Far ground') far = true; });
  for (let away = 450; away <= 800; away += 50) for (let turn = 0; turn < 24; turn++) {
    const px = x + Math.cos(turn * Math.PI / 12) * away, pz = z + Math.sin(turn * Math.PI / 12) * away;
    if (!far && !tiles.some(({ offset }) => Math.abs(offset[0] - px) <= half && Math.abs(offset[1] - pz) <= half)) {
      const north = Math.atan2(px - x, z - pz), off = degrees(north - ahead);
      bare.push({ away, north: degrees(north), off: Math.min(off, 360 - off) });
    }
  }
  return bare;
}

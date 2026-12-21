// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';

async function openBattle({ page, start }, touch = false) {
  const activate = locator => touch ? locator.tap() : locator.click();
  await start('/');
  await activate(page.locator('[data-entry=battle]'));
  await activate(page.locator('.argos-operation [data-go]'));
  await page.locator('#battle-hud:not([hidden]) #battle-helm').waitFor({ timeout: 90000 });
  assert.equal(await page.evaluate(() => Boolean(window.__battle)), false);
}

async function selectSection(page, id, touch = false) {
  const button = page.locator('#argos-archive button[data-section=' + id + ']');
  if (touch) await button.tap();
  else await button.click();
  // 글과 선택 표시를 같은 프레임에서 확인한다.
  await page.waitForFunction(kind => {
    const active = document.querySelectorAll('#argos-archive [aria-pressed=true]');
    return active.length === 1 && active[0].dataset.section === kind &&
      document.querySelector('#argos-archive .argos-page').dataset.section === kind;
  }, id);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

async function run({ page, start, record, capture }) {
  // 공개 첫 화면과 같은 주소로 연다. 디버그 변수나 가속을 사용하지 않는다.
  const enter = () => openBattle({ page, start });
  const panel = page.locator('#argos-archive');
  const read = () => panel.locator('.argos-page').innerText();
  const close = async () => {
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'hidden' });
  };
  await enter();
  await page.waitForFunction(() => {
    const bar = document.querySelector('#battle-ticker');
    return bar?.offsetHeight && bar.innerText.includes('워싱턴') && document.querySelector('#battle-log')?.innerText.includes('>');
  }, null, { timeout: 45000 });
  const view = await page.evaluate(() => {
    const info = id => {
      const node = document.getElementById(id), box = node.getBoundingClientRect();
      return { x: box.x, right: box.right, width: box.width, height: box.height, chars: node.innerText.length };
    };
    return { log: info('battle-log'), radio: info('battle-ticker'), map: info('battle-map') };
  });
  record('첫 뉴스와 작전 로그', view);
  assert.ok(view.log.chars && view.radio.chars && view.log.height && view.radio.height);
  assert.ok(view.log.right <= view.radio.x && view.radio.right <= view.map.x);
  await capture('live');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('lq:argos-journal'))?.radio.some(s => s.includes('워싱턴')));
  await page.keyboard.press('h');
  await panel.waitFor();
  const chapters = panel.locator('select');
  await chapters.selectOption('2');
  const scroll = panel.locator('.argos-page');
  const offset = await scroll.evaluate(n => { n.scrollTop = 132; return n.scrollTop; });
  assert.ok(offset > 0);
  await selectSection(page, 'radio');
  assert.match(await read(), /워싱턴/);
  await capture('radio');
  await selectSection(page, 'log');
  assert.match(await read(), /ROUTE_SELECTED/);
  await capture('log');
  await close();
  await page.keyboard.press('Tab');
  await page.locator('#battle-command [data-direction=down]').click();
  await page.locator('#battle-command [data-direction=left]').click();
  await panel.waitFor();
  assert.equal(await chapters.inputValue(), '2');
  assert.ok(Math.abs(await scroll.evaluate(n => n.scrollTop) - offset) <= 1);
  await capture('book');
  await close();
  await enter();
  await page.locator('#battle-records').click();
  await panel.waitFor();
  assert.equal(await chapters.inputValue(), '2');
  const after = await scroll.evaluate(n => n.scrollTop);
  assert.ok(Math.abs(offset - after) <= 1);
  await selectSection(page, 'radio');
  assert.match(await read(), /워싱턴/);
  await selectSection(page, 'log');
  assert.match(await read(), /ROUTE_SELECTED/);
  record('재접속 뒤 뉴스·작전 로그와 제로데이 2장 복원', { offset, after });
  await close();
  await page.keyboard.press('Escape');
  await page.locator('#battle-command [data-direction=left]').click();
  await panel.waitFor();
  await panel.getByRole('button', { name: '닫기' }).click();
  await panel.waitFor({ state: 'hidden' });
}
export const journal = { id: 'journal', title: '일반 접속에서 뉴스·무전과 작전 로그, 읽던 장 다시 열기',
  conditions: { width: 1330, height: 780, rate: 1 }, run };

async function tapJournal({ page, start, record, capture }) {
  await openBattle({ page, start }, true);
  await page.waitForFunction(() => document.body.hasAttribute('data-battle-idle') &&
    JSON.parse(localStorage.getItem('lq:argos-journal'))?.radio.some(s => s.includes('워싱턴')), null, { timeout: 60000 });
  const panel = page.locator('#argos-archive');
  for (const [width, height, shot] of [[360, 780, 'portrait'], [844, 390, 'landscape']]) {
    await page.setViewportSize({ width, height });
    const button = page.locator('#battle-records');
    await button.waitFor();
    const rect = await button.evaluate(n => {
      const r = n.getBoundingClientRect();
      const overlap = ['battle-log', 'battle-ticker'].filter(id => {
        const other = document.getElementById(id).getBoundingClientRect();
        return other.right > r.left && other.left < r.right && other.top < r.bottom && other.bottom > r.top;
      });
      return { width: r.width, height: r.height, overlap };
    });
    record(shot, rect);
    assert.ok(rect.width >= 44 && rect.height >= 44 && !rect.overlap.length);
    await button.tap();
    await selectSection(page, 'radio', true);
    assert.match(await panel.locator('.argos-page').innerText(), /워싱턴/);
    assert.ok(await panel.evaluate(n => n.scrollWidth <= n.clientWidth));
    await capture(shot);
    await selectSection(page, 'log', true);
    assert.match(await panel.locator('.argos-page').innerText(), /ROUTE_SELECTED/);
    await panel.getByRole('button', { name: '닫기' }).tap();
    await panel.waitFor({ state: 'hidden' });
  }
}
export const touchJournal = { id: 'journal-touch', title: '자동 조종 중 터치 화면에서 기록 열기와 화면 회전',
  conditions: { width: 360, height: 780, rate: 1 }, run: tapJournal };

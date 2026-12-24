// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';
import { argosCopy } from '../../game-map/src/battle/copy/argos.js';
import { SETTLE_MS } from '../../game-map/src/battle/command-input.js';

const washington = argosCopy().radio.NEWS_INTRO_WASHINGTON, intro = washington.text;
const phones = [[360, 780, 'portrait'], [844, 390, 'landscape']];

export function checkBroadcast(view) {
  assert.equal(view.text, intro);
  assert.ok(view.log.chars && view.radio.chars && view.log.height && view.radio.height);
  assert.ok(!view.clipped, '뉴스 본문 잘림');
  assert.deepEqual(view.ink, [], '표적 표시가 글자 위를 지나감');
  const sections = ['log', 'radio', 'pause', 'map', 'cam', 'music', 'time', 'status'];
  if (view.phone) sections.push('target');
  for (const [i, name] of sections.entries()) {
    const a = view[name];
    assert.ok(a.width && a.height, name);
    if (i >= 5) continue;
    assert.ok(a.x >= 0 && a.right <= view.width && a.top >= 0 && a.bottom <= view.height, name);
    for (const other of sections.slice(i + 1)) {
      const b = view[other];
      assert.ok(a.right <= b.x || a.x >= b.right || a.bottom <= b.top || a.top >= b.bottom, name + ' / ' + other);
    }
  }
}

// 티커는 아직 치지 않은 글을 투명한 칸에 미리 둔다. 첫 글 마디만 눈에 보이는 글이다.
async function liveBroadcast({ page, record, capture }, label) {
  await page.waitForFunction(expected => {
    const bar = document.querySelector('#battle-ticker');
    return bar?.offsetHeight && bar.lastElementChild?.firstChild?.data.replaceAll('\u2060', '') === expected &&
      document.querySelector('#battle-log')?.innerText.includes('>');
  }, intro, { timeout: 45000 });
  // 회전과 마지막 줄바꿈을 반영한 다음 화면에서 잰다.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const view = await page.evaluate(() => {
    const info = selector => {
      const node = document.querySelector(selector), box = node.getBoundingClientRect();
      return { x: box.x, top: box.top, right: box.right, bottom: box.bottom, width: box.width, height: box.height, chars: node.innerText.length };
    };
    const ticker = document.querySelector('#battle-ticker');
    const result = {
      width: innerWidth, height: innerHeight, text: ticker.lastElementChild.firstChild.data.replaceAll('\u2060', ''), phone: document.body.dataset.device === 'phone',
      clipped: ticker.scrollWidth > ticker.clientWidth || ticker.scrollHeight > ticker.clientHeight,
      log: info('#battle-log'), radio: info('#battle-ticker'), pause: info('#battle-pause'),
      map: info('#battle-map'), cam: info('#battle-cam'), music: info('.stage > .music-key'),
      time: info('#timeline'), status: info('#battle-display .field-status'), ink: [],
    };
    if (result.phone) result.target = info('#fire-pad [data-touch=target]');
    // 화면만 한 투명 캔버스를 겹치면 매 프레임 합치는 비용이 든다. 표적 표시는 게임 화면에 함께 그린다.
    result.ink = [...document.querySelectorAll('canvas:not(#gl)')].filter(node => node.checkVisibility() && node.width * node.height > innerWidth * innerHeight * .5).map(node => node.id || node.className);
    return result;
  });
  record(label, view);
  checkBroadcast(view);
  await capture(label);
  return view;
}

/** 기록은 멈춤 화면의 `열람 기록` 칸으로 연다. 닫으면 멈춤 화면이라 `계속`을 눌러 이어 간다. */
async function openRecords(page, activate) {
  await activate(page.locator('#battle-pause'));
  await page.waitForTimeout(SETTLE_MS);
  await activate(page.locator('#battle-command [data-direction=left]'));
}

async function openBattle({ page, start }, touch = false) {
  const activate = locator => touch ? locator.tap() : locator.click();
  await start('/');
  await activate(page.locator('[data-entry=battle]'));
  await activate(page.locator('.argos-operation [data-go]'));
  await page.locator('#battle-hud:not([hidden]) #battle-helm').waitFor({ timeout: 90000 });
  assert.equal(await page.evaluate(() => Boolean(window.__battle)), false);
}

async function waitForBroadcastEnd(page, touch = false) {
  // liveBroadcast에서 완성된 첫 방송을 본 뒤 닫힘 또는 다음 방송을 기다린다.
  await page.waitForFunction(({ text, touch }) => {
    const bar = document.querySelector('#battle-ticker');
    return bar && (bar.hidden || bar.lastElementChild?.firstChild?.data.replaceAll('\u2060', '') !== text) &&
      (!touch || document.body.hasAttribute('data-battle-idle'));
  }, { text: intro, touch }, { timeout: touch ? 60000 : 30000 });
}

export function checkJournal(saved) {
  const first = washington;
  assert.equal(saved?.version, 1, '열람 기록 저장 누락');
  assert.ok(saved.news.includes(first.channel + '\n' + first.text), '워싱턴 방송 저장 누락');
  assert.ok(saved.log.some(line => line.includes('경로 선택')), '작전 로그 저장 누락');
}

async function savedJournal(page) {
  await page.locator('#argos-archive').waitFor({ state: 'visible' });
  checkJournal(await page.evaluate(() => JSON.parse(localStorage.getItem('lq:argos-journal'))));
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
  // 글은 이미 바뀌었는데 밑줄이 앞 장에 남아 있는 프레임도 잡는다.
  const selected = await panelSelection(page);
  assert.deepEqual(selected, [id], '화면의 밑줄과 기록 본문이 다릅니다.');
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

function panelSelection(page) {
  return page.locator('#argos-archive button[data-section]').evaluateAll(buttons => buttons.filter(button => {
    const style = getComputedStyle(button);
    return style.borderBottomColor === style.color && parseFloat(style.borderBottomWidth) > 0;
  }).map(button => button.dataset.section));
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
  const view = await liveBroadcast({ page, record, capture }, 'live');
  assert.ok(view.log.right <= view.radio.x && view.radio.right <= view.map.x);
  await waitForBroadcastEnd(page);
  await page.keyboard.press('h');
  await savedJournal(page);
  const chapters = panel.locator('.argos-chapter');
  await chapters.locator('.pick-now').click();
  await chapters.locator('[role=option]').nth(1).click();
  const scroll = panel.locator('.argos-page');
  const offset = await scroll.evaluate(n => { n.scrollTop = 132; return n.scrollTop; });
  assert.ok(offset > 0);
  await selectSection(page, 'news');
  assert.match(await read(), /워싱턴/);
  await capture('radio');
  await selectSection(page, 'log');
  assert.match(await read(), /경로 선택/);
  await capture('log');
  await close();
  await page.keyboard.press('Tab');
  await page.locator('#battle-command [data-direction=down]').click();
  await page.waitForTimeout(SETTLE_MS);
  await page.locator('#battle-command [data-direction=left]').click();
  await savedJournal(page);
  const reading = await page.evaluate(() => JSON.parse(localStorage.getItem('lq:argos'))?.reading);
  assert.equal(reading?.chapter, 2);
  assert.ok(Math.abs(reading.offset - offset) <= 1);
  assert.equal(await chapters.evaluate(n => n.value), 2);
  assert.ok(Math.abs(await scroll.evaluate(n => n.scrollTop) - offset) <= 1);
  await capture('book');
  await close();
  await enter();
  await openRecords(page, locator => locator.click());
  await panel.waitFor();
  assert.equal(await chapters.evaluate(n => n.value), 2);
  const after = await scroll.evaluate(n => n.scrollTop);
  assert.ok(Math.abs(offset - after) <= 1);
  await selectSection(page, 'news');
  assert.match(await read(), /워싱턴/);
  await selectSection(page, 'log');
  assert.match(await read(), /경로 선택/);
  record('재접속 뒤 뉴스·작전 로그와 제로데이 2장 복원', { offset, after });
  await close();
  await page.locator('#battle-pause').click();
  await page.keyboard.press('Escape');
  await page.locator('#battle-command [data-direction=left]').click();
  await panel.waitFor();
  await panel.getByRole('button', { name: '닫기' }).click();
  await panel.waitFor({ state: 'hidden' });
}
export const journal = { id: 'journal', title: '일반 접속에서 뉴스와 작전 로그, 읽던 장 다시 열기',
  conditions: { width: 1330, height: 780, rate: 1 }, run };

async function tapJournal({ page, start, record, capture }) {
  await openBattle({ page, start }, true);
  for (const [width, height, shot] of phones) {
    await page.setViewportSize({ width, height });
    await liveBroadcast({ page, record, capture }, shot + '-live');
  }
  await waitForBroadcastEnd(page, true);
  const panel = page.locator('#argos-archive');
  for (const [width, height, shot] of phones) {
    await page.setViewportSize({ width, height });
    const button = page.locator('#battle-pause');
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
    await openRecords(page, locator => locator.tap());
    await savedJournal(page);
    await selectSection(page, 'news', true);
    assert.match(await panel.locator('.argos-page').innerText(), /워싱턴/);
    assert.ok(await panel.evaluate(n => n.scrollWidth <= n.clientWidth));
    await capture(shot);
    await selectSection(page, 'log', true);
    assert.match(await panel.locator('.argos-page').innerText(), /경로 선택/);
    await panel.getByRole('button', { name: '닫기' }).tap();
    await panel.waitFor({ state: 'hidden' });
    await button.tap();
  }
}
export const touchJournal = { id: 'journal-touch', title: '자동 조종 중 터치 화면에서 기록 열기와 화면 회전',
  conditions: { width: 360, height: 780, rate: 1 }, run: tapJournal };

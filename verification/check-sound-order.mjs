// 정본: [소리와 진동](../design/UI-CANON.md#소리와-진동) · [전투 효과음과 불길](../design/BATTLE-CANON.md#전투-효과음과-불길)
// 빌드한 지도에서 소리 네 가지를 차례로 확인한다: 구역을 옮긴 뒤의 배경음, 끈 소리를 지도에서 다시 켜기,
// 호위전차와 함께 쏠 때의 내 기관총, 재생기 문구의 네 언어. 실패가 있어도 끝까지 재고 마지막에 모아 알린다.
// 스피커로는 소리를 내지 않는다. 맥의 GPU를 쓴다.
// 사용: LOCATIONQUEST_MAP_URL=http://127.0.0.1:<포트>/game-map/index.html node verification/check-sound-order.mjs
import assert from 'node:assert/strict';
import { launchBrowser } from './browser.mjs';
import { chooseBattle, daylight, goHome, homePage, inspectChosenBattle, openHome, openPlace, turnClock } from './mode-entry.mjs';

const map = process.env.LOCATIONQUEST_MAP_URL;
assert.ok(map, 'LOCATIONQUEST_MAP_URL에 지도 주소를 적습니다');
const browser = await launchBrowser({ gpu: true, args: ['--mute-audio', '--use-angle=metal'] });
const failed = [];
const step = async (name, run) => {
  try { console.log('통과', name, JSON.stringify(await run())); }
  catch (error) { failed.push(name); console.log('실패', name, error.message.slice(0, 400)); }
};
const origin = new URL(map).origin;
const open = async enter => {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, locale: 'ko-KR' });
  await context.addInitScript(() => { window.cues = []; addEventListener('lq:cue', event => window.cues.push(event.detail)); });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => { failed.push('화면 오류'); console.log('화면 오류', error.message.slice(0, 300)); });
  await enter(page);
  return page;
};
const ambience = (page, region) => page.waitForFunction(region => window.cues.findLast(cue => cue.cue === 'ambience')?.region === region, region);

try {
  // 3D 지도는 페이지를 새로 열지 않고 구역을 옮긴다. 2D 지도는 새로 연다.
  const page = await open(page => openPlace(page, origin, 'city=gwangju&region=gyeongan&view=3d&light=day'));
  await page.waitForFunction(() => document.getElementById('scene')?.dataset.mode === '3d' && document.getElementById('overlay').hidden, null, { timeout: 60000 });
  await page.mouse.click(640, 360);
  await step('구역을 옮긴 뒤 배경음', async () => {
    await ambience(page, 'gyeongan');
    await page.evaluate(() => { window.stayed = true; });
    await page.locator('.place-name').click();
    await page.locator('.region-list .pick-now').click();
    const other = page.locator('.region-list [role=option]:not([aria-selected=true])').first(), name = await other.textContent();
    await other.click();
    await page.waitForFunction(() => !['gyeongan', undefined].includes(document.getElementById('scene').dataset.region));
    const region = await page.evaluate(() => document.getElementById('scene').dataset.region);
    await ambience(page, region);
    assert.ok(await page.evaluate(() => window.stayed), '구역을 옮기며 페이지를 새로 열었습니다');
    return { 고른구역: name, 배경음: region };
  });
  await step('끈 소리를 지도에서 다시 켜기', async () => {
    // 사이트의 다른 화면에서 스피커 단추로 끈 상태다.
    await page.evaluate(() => { localStorage.setItem('lq-sound', 'off'); dispatchEvent(new StorageEvent('storage', { key: 'lq-sound', newValue: 'off' })); });
    if (!await page.locator('.place-sound').isVisible()) await page.locator('.place-name').click();
    await page.locator('.place-sound').click();
    const key = page.locator('#map-sound [data-kind=sfx] button'), before = await key.textContent();
    assert.equal(before, '켜기', '다른 화면에서 끈 소리가 소리 창에 켜짐으로 보입니다');
    const count = await page.evaluate(() => window.cues.length);
    await key.click();
    assert.equal(await key.textContent(), '끄기');
    assert.notEqual(await page.evaluate(() => localStorage.getItem('lq-sound')), 'off');
    await page.waitForFunction(count => window.cues.slice(count).some(cue => cue.cue === 'ambience'), count);
    return { 끈뒤: before, 켠뒤: '배경음 다시 남' };
  });
  await step('메인화면으로 나가기', async () => {
    // 소리 창과 장소 판을 닫고 나간다.
    for (const close of ['#map-sound header button', '.place-close']) if (await page.locator(close).isVisible()) await page.locator(close).click();
    await page.mouse.move(640, 360);
    await goHome(page);
    return page.url();
  });
  await page.context().close();

  const battle = await open(async page => {
    await inspectChosenBattle(page);
    await openHome(page, origin, 'debug&seed=2', { path: homePage });
    await chooseBattle(page, { city: 'gwangju' });
    await turnClock(page, daylight);
  });
  await battle.waitForFunction(() => window.__battle?.field.ready && window.__battle.field.clock > 1 && document.getElementById('overlay').hidden, null, { timeout: 90000 });
  await battle.keyboard.press('KeyW');
  await step('호위전차와 함께 쏠 때 내 기관총', async () => {
    const heard = await battle.evaluate(async () => {
      const chunks = performance.getEntriesByType('resource').filter(({ name }) => /\/assets\/audio-[^/]+\.js$/.test(name));
      const { audio } = Object.assign({}, ...await Promise.all(chunks.map(({ name }) => import(name))));
      if (audio?.ctx?.state !== 'running') throw Error('전투 소리 장치가 돌지 않습니다: ' + audio?.ctx?.state);
      const { ctx, polyphony } = audio, mine = polyphony.sounds.get('HmgShot'), [x, y, z] = audio.lib.listener.matrixWorld.elements.slice(12, 15);
      // 중기관총의 발사 간격 0.16초로 우리 총 하나와 호위 총 둘을 4초 동안 쏜다.
      const guns = [undefined, { x: x + 8, y, z }, { x: x - 8, y, z }].map((at, i) => ({ at, next: ctx.currentTime + i * .03 })), end = ctx.currentTime + 4;
      let shots = 0, sounded = 0;
      while (ctx.currentTime < end) {
        for (const gun of guns) if (ctx.currentTime >= gun.next) {
          gun.next = ctx.currentTime + .16;
          const before = mine.played;
          audio.playHmgShot(gun.at);
          if (!gun.at) { shots++; sounded += mine.played - before; }
        }
        await new Promise(done => setTimeout(done, 5));
      }
      return { shots, sounded };
    });
    assert.ok(heard.shots >= 15, `4초에 ${heard.shots}발만 쏘았습니다`);
    assert.ok(heard.sounded >= heard.shots * .95, `내 기관총 ${heard.shots}발 가운데 ${heard.sounded}발만 났습니다`);
    return heard;
  });
  await step('재생기 문구의 네 언어', async () => {
    await battle.keyboard.press('Escape');
    await battle.locator('#battle-command[data-paused]').waitFor({ state: 'visible' });
    const said = {};
    for (const tongue of ['en', 'ja', 'de', 'ko']) {
      await battle.locator(`.command-language button[lang=${tongue}]`).click();
      await battle.waitForFunction(tongue => document.querySelector(`.command-language button[lang=${tongue}]`)?.getAttribute('aria-pressed') === 'true', tongue);
      const words = await battle.evaluate(() => [...document.querySelectorAll('.music-player, .music-player :is([aria-label], [data-say])')]
        .flatMap(element => [element.getAttribute('aria-label'), element.dataset.say && element.textContent]).filter(Boolean));
      assert.ok(words.length > 5, `재생기 문구를 ${words.length}개만 찾았습니다`);
      const left = words.filter(word => /[가-힣]/.test(word));
      if (tongue === 'ko') assert.ok(left.length > 5, '한국어로 돌아오지 않았습니다');
      else assert.deepEqual(left, [], `${tongue}에 한국어가 남았습니다`);
      said[tongue] = words.slice(0, 3);
    }
    return said;
  });
} catch (error) {
  failed.push('화면 열기');
  console.log('실패', error.message.slice(0, 400));
} finally {
  await browser.close();
}
console.log(failed.length ? '실패한 확인: ' + failed.join(', ') : '소리 네 가지와 나가기 모두 통과');
process.exitCode = failed.length ? 1 : 0;

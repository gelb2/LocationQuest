// 정본: [음악 플레이어](../design/BATTLE-CANON.md#음악-플레이어)
// node verification/check-music-recovery.mjs <로컬 공용 지도 주소> <기록 폴더> [chrome|webkit] [--real-20m]
// --real-20m을 명시할 때만 공식 플레이어로 실제 곡을 듣는다. 기본 검사는 로컬 대역으로 기본 유튜브 곡의 복구를 보고, 곡 목록에 그런 곡이 없으면 알리고 끝난다.
// 오류 5 이후 2분간 멈춘 경우 터미널에서 resume을 입력하면 재생 단추를 한 번 누른다. 실패 기록은 남는다.
/* global __battle, music, parent, top */
import assert from 'node:assert/strict';
import { appendFileSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { takeSlot } from '../game-map/tools/capture-slot.mjs';
import { enter, play, retryMusic, wait } from './web-instruments/route.mjs';
import { monitorLimits, musicStep } from './web-instruments/assess.mjs';
import { song } from './web-instruments/song.mjs';
import tracks from '../game-mode/src/ui/music-tracks.json' with { type: 'json' };
import { skipOpening } from './skip-opening.mjs';

const [origin, folder, engine = 'chrome', mode] = process.argv.slice(2);

// 유튜브 응답만 대신한다. 자동 재생을 거부하고 위치를 0초로 되돌리거나 그대로 둔다.
// 액자의 재생 시간은 위치 이동과 명시적인 진행 신호로만 바뀐다.
function embed(block) {
  const info = window.music = { currentTime: 0, duration: 180, playerState: -1, calls: 0, seeks: 0 };
  let waitForPlay = false;
  const tell = (event, data = info) => parent.postMessage(JSON.stringify({ event, info: data }), new URLSearchParams(location.search).get('origin'));
  addEventListener('message', event => {
    if (event.source !== parent) return;
    const { event: type, func, args } = JSON.parse(event.data);
    if (type === 'listening') return tell('initialDelivery');
    if (type === 'fail') return tell('onError', 5);
    if (type === 'rewind-error') {
      block = 'early-reset';
      tell('infoDelivery', { currentTime: 0 });
      return tell('onError', '5');
    }
    if (type === 'advance' && info.playerState === 1) info.currentTime++;
    if (type === 'end-twice') {
      info.currentTime = info.duration;
      info.playerState = 0;
      tell('onStateChange', 0);
      return tell('infoDelivery');
    }
    if (type === 'playing' && info.playerState === 3) {
      waitForPlay = false;
      info.playerState = 1;
    }
    if (func === 'setVolume') info.volume = args[0];
    if (func === 'mute' || func === 'unMute') info.muted = func === 'mute';
    if (func === 'seekTo') { info.seeks++; info.currentTime = args[0]; }
    if (func === 'pauseVideo') info.playerState = 2;
    if (func === 'loadVideoById' || func === 'playVideo') {
      if (func === 'loadVideoById') {
        info.loads = (info.loads ?? 0) + 1;
        info.load = args[0];
        info.currentTime = info.load.startSeconds;
      } else info.calls++;
      if (block) {
        waitForPlay = block === 'reset';
        if (waitForPlay || block === 'early-reset') info.currentTime = 0;
        info.playerState = 2;
        if (block === 'early-reset') {
          block = false;
          tell('infoDelivery');
          return tell('onAutoplayBlocked');
        }
        block = false;
        tell('onAutoplayBlocked');
      } else info.playerState = waitForPlay ? 3 : 1;
    }
    tell('infoDelivery');
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert.ok(['localhost', '127.0.0.1'].includes(new URL(origin).hostname) && folder && ['chrome', 'webkit'].includes(engine));
  assert.ok(mode === undefined || mode === '--real-20m');
  if (!mode && !tracks.some(track => track.videoId)) { console.log('곡 목록에 유튜브 곡이 없어 볼 것이 없습니다.'); process.exit(0); }
  await mkdir(folder, { recursive: true });
  await takeSlot(console.log, { handleSignals: false });
  let browser, limit;
  try {
    if (engine === 'chrome') {
      const { launchBrowser } = await import('./browser.mjs');
      browser = await launchBrowser({ gpu: true, args: ['--use-angle=metal', '--mute-audio'] });
    } else {
      const { webkit } = await import('playwright-core');
      for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => {
        await browser?.close();
        process.exit(130);
      });
      browser = await webkit.launch();
    }
    if (mode === '--real-20m') {
      const timeout = new Promise((_, reject) => {
        limit = setTimeout(() => reject(new Error('실곡 검사 시간 초과')), 23 * 60000);
      });
      await Promise.race([checkRealMusic(browser), timeout]);
    } else await checkRecovery(browser);
  } finally {
    clearTimeout(limit);
    await browser?.close();
  }
}

async function checkRecovery(browser) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 790 } });
  await page.addInitScript(skipOpening);
  const results = { engine, version: browser.version() };
  let block = false;
  await page.route('https://www.youtube.com/embed/**', route => route.fulfill({
    contentType: 'text/html', body: `<body><script>(${embed})(${JSON.stringify(block)})</script>`
  }));
  await page.addInitScript(() => {
    if (self !== top) return;
    addEventListener('lq:music-playing', ({ detail }) => {
      if (document.querySelector('#scene[data-mode]')) window.musicAfterScene = detail;
    });
    if (!localStorage.getItem('lq-game-mode-sound')) localStorage.setItem('lq-game-mode-sound', JSON.stringify({ music: .37, musicMute: true }));
    for (const name of ['webglcontextlost', 'webglcontextrestored']) document.addEventListener(name, event => {
      if (event.isTrusted) sessionStorage.setItem(name, 'yes');
    }, true);
  });
  const ready = () => page.waitForFunction(() => window.__battle?.field.clock > 0 && !__battle.renderer.getContext().isContextLost()
    && !history.state?.mapRecovery && document.querySelector('.music-key'), null, { timeout: 90000 });
  const frames = page.locator('.music-engine iframe');
  const signal = event => frames.evaluate((frame, event) => {
    frame.contentWindow.postMessage(JSON.stringify({ event }), 'https://www.youtube.com');
  }, event);
  const playing = () => page.locator('.music-player[data-playing=true]').waitFor({ state: 'attached' });
  const read = async () => {
    assert.equal(await frames.count(), 1);
    return frames.contentFrame().locator('body').evaluate(() => ({ ...window.music, song: location.pathname }));
  };
  async function lose() {
    const loaded = page.waitForEvent('domcontentloaded');
    await page.evaluate(() => {
      sessionStorage.removeItem('webglcontextlost');
      sessionStorage.removeItem('webglcontextrestored');
      __battle.renderer.getContext().getExtension('WEBGL_lose_context').loseContext();
    });
    await loaded;
    await ready();
    const events = await page.evaluate(() => ['webglcontextlost', 'webglcontextrestored'].map(name => sessionStorage.getItem(name)));
    // 지도는 연결을 되살려 달라고 청하지 않고 끊긴 즉시 다시 열린다.
    assert.deepEqual(events, ['yes', null]);
    // 장면이 열린 뒤에도 음소거 상태를 알린다.
    assert.equal(await page.evaluate(() => window.musicAfterScene), false);
    return events;
  }

  await page.goto(origin + '/?debug&seed=2', { waitUntil: 'domcontentloaded' });
  await page.locator('#boot:not([data-loading]) [data-entry=battle]').click({ timeout: 90000 });
  await page.locator('.argos-operation [data-plan=short]').click();
  await page.locator('.argos-operation [data-go]').click();
  await ready();
  const key = page.locator('.music-key'), toggle = page.locator('.music-player [data-do=play]');
  await key.click();
  await page.locator('.music-title').click();
  await page.locator('.music-list button').nth(1).click();
  await playing();
  await page.locator('.music-timeline input').fill('42.3');
  await page.waitForFunction(() => document.querySelector('.music-times span').textContent === '0:42');
  results.before = await read();
  assert.equal(results.before.currentTime, 42.3);
  assert.equal(results.before.volume, 37);
  assert.equal(results.before.muted, true);

  block = 'reset';
  results.reopened = await lose();
  await page.waitForFunction(() => document.querySelector('.music-status')?.textContent.includes('다시'));
  await page.evaluate(() => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })));
  results.blocked = await read();
  assert.equal(results.blocked.calls, 1);
  assert.equal(results.blocked.currentTime, 0);
  assert.notEqual(results.blocked.playerState, 1);
  assert.equal(await page.locator('.music-times span:first-child').textContent(), '0:42');
  await page.mouse.click(610, 390);
  // 재생 응답이 오기 전에 또 조작해도 같은 명령을 두 번 보내지 않는다.
  await page.keyboard.press('ArrowUp');
  await signal('playing');
  await playing();
  await page.keyboard.press('ArrowUp');
  results.resumed = await read();
  assert.deepEqual(results.resumed, { ...results.before, calls: 2, seeks: 2 });

  if (!await toggle.isVisible()) await key.click();
  await toggle.click();
  await page.waitForFunction(() => document.querySelector('.music-player').dataset.playing === 'false');
  block = 'keep';
  results.reopenedPaused = await lose();
  await page.keyboard.press('ArrowUp');
  assert.equal(await frames.count(), 0);
  assert.equal(await page.locator('.music-times span:first-child').textContent(), '0:42');
  if (!await toggle.isVisible()) await key.click();
  await toggle.click();
  await page.waitForFunction(() => document.querySelector('.music-status')?.textContent.includes('다시'));
  results.manualBlocked = await read();
  assert.equal(results.manualBlocked.currentTime, 42.3);
  assert.equal(results.manualBlocked.calls, 1);
  // 게임 배경음악을 선택하면 뒤이은 지도 입력이 두 음악을 함께 틀지 않는다.
  await page.evaluate(() => dispatchEvent(new CustomEvent('lq:music', { detail: 'game' })));
  await page.mouse.click(610, 390);
  results.game = await read();
  assert.equal(results.game.playerState, 2);
  assert.equal(results.game.calls, 1);
  await toggle.click();
  await playing();
  results.manual = await read();
  assert.deepEqual(results.manual, { ...results.before, calls: 2, seeks: 1 });

  const modeKey = page.locator('.music-player [data-do=mode]');
  await modeKey.click();
  assert.equal(await modeKey.getAttribute('aria-label'), '이어 듣기: 한 곡 반복');
  await signal('end-twice');
  const current = await (await frames.elementHandle()).contentFrame();
  await current.waitForFunction(() => music.currentTime === 0 && music.playerState === 1, null, { polling: 100 });
  results.repeat = await read();
  assert.deepEqual(results.repeat, { ...results.before, currentTime: 0, calls: 3, seeks: 2 });

  // WebKit에서 관측한 오류 5. 최초 재생을 허용받은 액자에서 같은 곡과 위치를 다시 요청한다.
  const reloadSong = async (count, event = 'fail') => {
    const old = await frames.elementHandle();
    const current = await old.contentFrame();
    await signal(event);
    await current.waitForFunction(n => music.loads === n, count, { polling: 100 });
    assert.ok(await old.evaluate(frame => frame.isConnected));
    await old.dispose();
  };
  const fail = async (event = 'fail') => {
    const old = await frames.elementHandle();
    await signal(event);
    await page.waitForFunction(frame => !frame.isConnected, old);
    await old.dispose();
  };
  block = false;
  await page.locator('.music-timeline input').fill('34.9');
  await current.waitForFunction(() => music.currentTime === 34.9 && music.playerState === 1, null, { polling: 100 });
  const beforeError = await read();
  const videoId = beforeError.song.split('/').at(-1);
  await reloadSong(1);
  await playing();
  results.recovered = await read();
  assert.deepEqual(results.recovered, { ...beforeError, loads: 1, load: { videoId, startSeconds: 34.9 } });
  // 같은 위치에서 다시 실패하면 재생 단추를 기다린다.
  await fail();
  await page.mouse.click(610, 390);
  assert.equal(await frames.count(), 0);
  assert.equal(await page.locator('.music-times span:first-child').textContent(), '0:34');
  await toggle.click();
  await playing();
  results.retried = await read();
  assert.deepEqual(results.retried, { ...results.before, currentTime: 34.9, calls: 1, seeks: 1 });
  await toggle.click();
  await fail();
  await page.mouse.click(610, 390);
  assert.equal(await frames.count(), 0);
  assert.equal(await page.locator('.music-times span:first-child').textContent(), '0:34');

  // 직접 재생 후 다시 복구할 때는 차단과 오류 직전의 0초 응답을 구별한다.
  await toggle.click();
  await playing();
  await page.mouse.click(610, 390);
  await reloadSong(1, 'rewind-error');
  await page.waitForFunction(() => document.querySelector('.music-status')?.textContent.includes('다시'));
  results.blockedReload = await read();
  assert.equal(await page.locator('.music-times span:first-child').textContent(), '0:34');
  assert.deepEqual(results.blockedReload, { ...results.retried, currentTime: 0, playerState: 2, loads: 1, load: { videoId, startSeconds: 34.9 } });
  await page.keyboard.press('ArrowUp');
  await playing();
  for (let i = 0; i < 7; i++) {
    await wait(1000);
    await signal('advance');
  }
  await page.waitForFunction(() => document.querySelector('.music-times span').textContent === '0:41');
  await reloadSong(2);
  await playing();
  results.laterError = await read();
  assert.deepEqual(results.laterError, { ...results.retried, currentTime: 41.9, calls: 2, seeks: 2, loads: 2, load: { videoId, startSeconds: 41.9 } });

  // 곡 시각이 멈춘 채 지도까지 복구되면 자동 재시도 횟수를 되돌리지 않는다.
  results.duringRecovery = await lose();
  await playing();
  assert.deepEqual(await read(), { ...results.retried, currentTime: 41.9 });
  await fail();
  await page.keyboard.press('ArrowUp');
  assert.equal(await frames.count(), 0);
  assert.equal(await page.locator('.music-times span:first-child').textContent(), '0:41');
  if (!await toggle.isVisible()) await key.click();
  await page.locator('.music-title').click();
  await page.locator('.music-list button').first().click();
  await playing();
  results.changed = await read();
  assert.notEqual(results.changed.song, results.before.song);
  assert.equal(results.changed.currentTime, 0);
  assert.equal(results.changed.volume, 37);
  assert.equal(results.changed.muted, true);

  // 첫 화면에서 음악 모듈을 못 읽으면 시작 메뉴 대신 다시 시도를 보여 준다.
  // WebKit이 앞에서 이미 읽은 모듈을 쓰지 않도록 새 브라우저 컨텍스트에서 연다.
  await page.close();
  const entry = await browser.newPage();
  let refused = false;
  await entry.route(url => /\/music-player(?:-[\w-]+)?\.js$/.test(url.pathname), route => {
    refused = true;
    return route.abort();
  });
  await entry.goto(origin + '/?debug&seed=3', { waitUntil: 'domcontentloaded' });
  await entry.locator('#boot[data-loading][data-error] .boot-retry').waitFor({ state: 'visible', timeout: 10000 });
  assert.ok(refused);
  results.retry = true;
  await writeFile(join(folder, 'music-' + engine + '.json'), JSON.stringify(results, null, 2));
  console.log(results);
}

// 재생 표시나 광고 영상의 시각 하나만으로는 고른 곡이 진행됐다고 판정하지 않는다.
export function musicClockStep(a, b) {
  const step = musicStep(a, b);
  if (!a || !b) return 'unmeasured';
  if (a.frames > 1 || b.frames > 1) return 'duplicate';
  if (a.document !== b.document) return 'transition';
  if (step !== 'advanced' && step !== 'rewind') return step;
  for (const { media } of [a, b]) {
    if (!Number.isFinite(media?.seconds)) return 'unmeasured';
    if (media.error || media.paused || media.muted || media.volume === 0 || media.ready < 2) return 'stopped';
    if (media.rate !== 1) return 'rate';
  }
  const delta = b.media.seconds - a.media.seconds;
  const wrapped = (before, after) => Math.abs(before.seconds - before.duration) <= 3 && after.seconds <= 3;
  if (step === 'rewind' && delta < 0 && b.ends === a.ends + 1 &&
      wrapped(a.music.player, b.music.player) && wrapped(a.media, b.media)) return 'repeat';
  if (step === 'rewind' || delta < 0) return 'rewind';
  if (delta === 0) return 'still';
  return delta > (b.ms - a.ms) / 1000 * 1.2 + .15 ? 'jump' : 'advanced';
}

// 실곡 검사에서는 요청을 대체하거나 플레이어로 명령을 보내지 않는다.
function observeSong(videoId) {
  if (self !== top) return;
  // WebKit에서 같은 문서의 timeOrigin이 1ms 변했다. 다시 읽을 때마다 문서가 바뀐 것으로 세지 않는다.
  const documentStart = performance.timeOrigin;
  let source, player = {}, generation = 0, ends = 0;
  const events = [];
  const record = (type, data) => events.push({ type, t: performance.now(), generation, ...data });
  for (const name of ['visibilitychange', 'webglcontextlost', 'webglcontextrestored']) {
    document.addEventListener(name, () => record(name, { hidden: document.hidden }), true);
  }
  addEventListener('message', e => {
    if (e.origin !== 'https://www.youtube.com' || typeof e.data !== 'string' ||
        e.source !== document.querySelector('.music-player iframe')?.contentWindow) return;
    let msg;
    try { msg = JSON.parse(e.data); } catch { return; }
    if (source !== e.source) {
      source = e.source;
      player = {};
      generation++;
      record('frame');
    }
    if (msg.event === 'onError') {
      const code = Number(msg.info);
      return record('player-error', { code: Number.isInteger(code) ? code : null, valueType: typeof msg.info, lastTime: player.seconds });
    }
    if (msg.event === 'onAutoplayBlocked') return record('blocked');
    const info = msg.event === 'onStateChange' ? { playerState: msg.info } : msg.info;
    if (!info || typeof info !== 'object') return;
    if (Number.isFinite(info.currentTime)) {
      player.seconds = info.currentTime;
      player.measuredAt = performance.now();
    }
    if (Number.isFinite(info.duration)) player.duration = info.duration;
    if (Number.isFinite(info.volume)) player.volume = info.volume;
    if (typeof info.muted === 'boolean') player.muted = info.muted;
    if (Number.isInteger(info.playerState) && player.state !== info.playerState) {
      player.state = info.playerState;
      if (player.state === 0) ends++;
      record('state', { state: player.state, seconds: player.seconds });
    }
  });
  window.readSong = () => {
    const dock = document.querySelector('.music-player');
    const frames = dock?.querySelectorAll('iframe');
    const iframe = Boolean(source && frames?.[0]?.contentWindow === source);
    return {
      t: performance.now(), document: documentStart, hidden: document.hidden, ends,
      events: events.splice(0), frames: frames?.length ?? 0,
      music: { generation, iframe, playing: dock?.dataset.playing === 'true', player: iframe ? player : null,
        machinery: Boolean(frames?.[0]?.src.includes('/embed/' + videoId)) }
    };
  };
}

// 원문에는 주소가 들어갈 수 있다. 실패 종류만 남긴다.
export function musicRequestFailure(text = '') {
  if (/cancelled|canceled|abort/i.test(text)) return 'cancelled-or-aborted';
  if (/timed[ _-]?out|timeout/i.test(text)) return 'timeout';
  return 'unknown';
}

async function checkRealMusic(browser) {
  const { isMusicFrame, errorType } = await import('./web-instruments/observe.mjs');
  const page = await browser.newPage({ viewport: { width: 1920, height: 960 }, deviceScaleFactor: 2, locale: 'ko-KR' });
  const file = join(folder, 'music-' + engine + '-20m.ndjson');
  await writeFile(file, '', { flag: 'wx' });
  const zero = performance.now();
  const elapsed = () => Math.round(performance.now() - zero);
  const log = (kind, data) => appendFileSync(file, JSON.stringify({ ms: elapsed(), kind, ...data }) + '\n');
  const provider = request => /(^|\.)(youtube\.com|googlevideo\.com)$/.test(new URL(request.url()).hostname);
  page.on('response', response => {
    if (response.status() >= 400 && provider(response.request()))
      log('http-error', { status: response.status(), type: response.request().resourceType() });
  });
  page.on('requestfailed', request => {
    if (provider(request)) log('incomplete', { type: request.resourceType(), reason: musicRequestFailure(request.failure()?.errorText) });
  });
  page.on('pageerror', error => log('page-error', { name: errorType(error) }));
  page.on('framenavigated', frame => { if (frame === page.mainFrame()) log('document'); });
  await page.addInitScript(observeSong, song.videoId);
  const terminal = process.stdin.isTTY ? process.stdin : null;
  terminal?.unref();
  log('browser', { engine, version: browser.version(), interactive: Boolean(terminal) });
  await enter(page, { origin, route: 'manual' }, log);
  await play(page, log);
  const requested = elapsed(), failures = new Set();
  let previous, start, lastProgress, initialClick = false, repeats = 0;
  let errorAt, offered = false, intervenedAt;
  let durationMs = 0, songSeconds = 0, mediaSeconds = 0;
  const intervals = {};
  for (;;) {
    const ms = elapsed();
    const frame = page.frames().find(f => f.parentFrame() === page.mainFrame() && isMusicFrame(f.url()));
    const media = frame && await frame.evaluate(() => {
      const v = document.querySelector('video,audio');
      const ranges = times => Array.from({ length: times.length }, (_, i) => [times.start(i), times.end(i)]);
      return v && { seconds: v.currentTime, duration: v.duration, paused: v.paused, muted: v.muted, volume: v.volume,
        ready: v.readyState, rate: v.playbackRate, error: v.error?.code, ended: v.ended,
        bufferedRanges: ranges(v.buffered), seekable: ranges(v.seekable), played: ranges(v.played),
        buffered: v.buffered.length ? v.buffered.end(v.buffered.length - 1) : 0 };
    }).catch(() => null);
    const sample = { ms, media, ...await page.evaluate(() => window.readSong()) };
    for (const event of sample.events) {
      if (event.type === 'player-error' || event.type === 'webglcontextlost') failures.add(event.type);
      if (event.type === 'player-error' && event.code === 5) errorAt ??= ms;
    }
    if (media?.error) failures.add('media-error');
    if (sample.frames > 1) failures.add('duplicate');
    const step = musicClockStep(previous, sample);
    log('sample', { ...sample, step });
    if (step === 'advanced' && start == null) {
      start = lastProgress = previous.ms;
      log('start', { start });
    }
    if (start == null) {
      // 첫 선택에서 자동 재생이 차단된 경우에만 재생 단추를 한 번 누른다.
      if (!initialClick && !failures.size && ms - requested > 6000 && !sample.music.playing &&
          sample.music.iframe && !sample.music.player?.seconds)
        initialClick = await retryMusic(page, 1, log);
      if (ms - requested > 30000) { failures.add('no-start'); break; }
    } else {
      durationMs = ms - start;
      intervals[step] = (intervals[step] ?? 0) + 1;
      if (ms - lastProgress > monitorLimits.heartbeat) failures.add('stopped');
      if (step === 'advanced' || step === 'repeat') {
        lastProgress = ms;
        if (step === 'repeat') repeats++;
        const delta = (a, b) => b.seconds - a.seconds + (step === 'repeat' ? a.duration : 0);
        songSeconds += delta(previous.music.player, sample.music.player);
        mediaSeconds += delta(previous.media, sample.media);
      } else if (step !== 'still' && step !== 'stopped') failures.add(step);
      // 수동 재개 구간을 무입력 구간과 나눈다. 명령이 오기 전에는 재생을 다시 요청하지 않는다.
      const command = terminal?.read()?.toString().trim();
      if (intervenedAt == null && errorAt != null && ms - Math.max(lastProgress, errorAt) >= 120000) {
        if (!offered) {
          offered = true;
          log('input-ready', { errorAt, lastProgress });
          if (terminal) console.log('오류 5 후 2분 이상 정지했습니다. 재생 단추를 누르려면 resume을 입력하세요.');
        } else if (command === 'resume') {
          failures.add('manual-input');
          log('input-requested', { generation: sample.music.generation, frames: sample.frames });
          const clicked = await retryMusic(page, initialClick ? 2 : 1, log);
          log('input-result', { clicked });
          intervenedAt = elapsed();
        }
      }
      if (intervenedAt != null && lastProgress < intervenedAt && ms - intervenedAt >= 120000) {
        failures.add('recovery-stalled');
        break;
      }
      if (durationMs >= 1200000) break;
    }
    previous = sample;
    await wait(Math.max(0, ms + 1000 - elapsed()));
  }
  for (const seconds of [songSeconds, mediaSeconds]) {
    if (Math.abs(seconds * 1000 - durationMs) > monitorLimits.heartbeat) failures.add('clock-gap');
  }
  const summary = { durationMs, songSeconds, mediaSeconds, intervals, repeats, failures: [...failures] };
  log('finish', summary);
  console.log(summary);
  assert.deepEqual(summary.failures, []);
}

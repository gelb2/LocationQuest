// 정본: [음악 플레이어](../design/BATTLE-CANON.md#음악-플레이어)
// 정식 사운드트랙을 새 사용자로 틀어 본다. 소리는 스피커로 내지 않는다.
// 주소 없이: 실제 플레이어를 작은 화면에 올려, 들리는 소리가 납품한 파일을 푼 것과 같은지 처음과 끝까지 견준다.
// 주소를 적으면: 그 주소의 첫 화면에서 전투에 들어가 여섯 곡을 목록에서 고르고, 옮기고, 되풀이하고, 다시 골라 재생 시간과 네트워크 기록을 본다.
// 사용: node verification/check-soundtrack.mjs [주소] [chromium|webkit] [그림 폴더]
/* global heard, soundAlign, songEnding, songGap, mountMusicPlayer, setVolume, songContext, songElement, songLoudness, songTaps */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { webkit } from 'playwright-core';
import { launchBrowser, newSiteContext } from './browser.mjs';
import { alignSound } from './music-file/align.js';
import { songEnding, songGap } from './music-file/ending.js';
import { skipOpening } from './skip-opening.mjs';

const songs = JSON.parse(readFileSync(new URL('../game-mode/src/ui/music-tracks.json', import.meta.url), 'utf8')).filter(track => track.audio);
const FOLDER = '/game-mode/audio/ost/', original = name => readFileSync(new URL('../game-mode/public/audio/ost/' + name, import.meta.url));
const site = process.argv.slice(2).find(each => /^https?:/u.test(each)), picked = process.argv.slice(2).filter(each => ['chromium', 'webkit'].includes(each));
const shots = process.argv.slice(2).find(each => each !== site && !picked.includes(each)), engines = picked.length ? picked : ['chromium', 'webkit'];
// WebKit은 플레이어 없이 `<audio>`로 틀어도 시작 뒤 첫 0.25초를 파일과 다르게 풀고(셋째 곡 0.890, 넷째 곡 0.966) 1.5초까지 조금 어긋난다(넷째 곡 0.992. 2026-12-26 측정).
// 그래서 WebKit은 0.25초 뒤부터 견준다. 크기 차의 기준은 두 브라우저가 같다.
// `floor` 는 여운으로 세는 가장 작은 소리(16비트 칸)다. 여운 자리에서 잰 두 소리의 차이가 Chromium 0.0098칸, WebKit 0.0005칸이라 Chromium은 그 세 배로 둔다(2026-12-27 측정).
const near = { chromium: { match: .999, step: 1, skip: 0, floor: .03 }, webkit: { match: .99, step: 4, skip: 1, floor: .01 } };
const sleep = ms => new Promise(done => setTimeout(done, ms));
if (shots) mkdirSync(shots, { recursive: true });

/** 스피커로 나가는 소리를 0으로 낮추고, 음악 장치의 소리만 따로 읽는다. */
const listen = () => {
  const { connect, disconnect } = AudioNode.prototype, taps = new WeakMap(), make = AudioContext.prototype.createMediaElementSource;
  AudioContext.prototype.createMediaElementSource = function (element) { window.songElement = element; window.songContext = this; return make.call(this, element); };
  AudioNode.prototype.connect = function (to, ...rest) {
    if (!(to instanceof AudioDestinationNode) || to.context instanceof OfflineAudioContext) return connect.call(this, to, ...rest);
    if (!taps.has(to)) {
      const tap = to.context.createGain(), quiet = to.context.createGain(), meter = to.context.createAnalyser();
      meter.fftSize = 2048; quiet.gain.value = 0;
      connect.call(connect.call(tap, quiet), to); connect.call(tap, meter);
      taps.set(to, tap); (window.songTaps ??= new Map()).set(to.context, { tap, quiet, meter });
    }
    connect.call(this, taps.get(to), ...rest);
    return to;
  };
  AudioNode.prototype.disconnect = function (...args) { if (taps.has(args[0])) args[0] = taps.get(args[0]); return disconnect.apply(this, args); };
  /** 지금 음악 장치에서 나가는 소리의 크기. */
  window.songLoudness = () => { const { meter } = window.songTaps.get(window.songContext), part = new Float32Array(meter.fftSize); meter.getFloatTimeDomainData(part); return Math.sqrt(part.reduce((sum, v) => sum + v * v, 0) / part.length); };
};
const player = page => {
  const dock = page.locator('.music-player');
  return { dock, button: name => dock.locator(`[data-do=${name}]:visible`).first(), titles: () => dock.locator('.music-list > li:not(.music-add) > button:first-child').allTextContents(),
    title: () => dock.locator('.music-title').textContent(), at: () => page.evaluate(() => window.songElement?.currentTime ?? 0),
    shown: () => dock.locator('.music-times').textContent(),
    async open(on) { const hidden = await dock.locator('.music-list').isHidden(); if (hidden === on) await dock.locator('.music-title').click(); },
    async pick(title) { await this.open(true); await dock.locator('.music-list button', { hasText: title }).first().click(); },
    playing: title => page.waitForFunction(title => { const dock = document.querySelector('.music-player'); return dock.dataset.playing === 'true' && dock.querySelector('.music-title').textContent === title; }, title, { timeout: 20_000 }),
    seek: seconds => dock.locator('.music-timeline input').evaluate((input, value) => { input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); }, seconds) };
};

/** 들리는 소리와 파일을 푼 소리를 견준다. */
async function sameSound(engine) {
  const { build } = await import('vite'), here = fileURLToPath(new URL('.', import.meta.url)), work = mkdtempSync(join(tmpdir(), 'lq-ost-')), asked = [];
  await build({ root: here, configFile: false, logLevel: 'error', build: { outDir: work, minify: false, cssCodeSplit: false, copyPublicDir: false,
    lib: { entry: resolve(here, 'music-file/entry.js'), formats: ['es'], fileName: () => 'player.js', cssFileName: 'player' } } });
  const tap = `registerProcessor('tap', class extends AudioWorkletProcessor { process([[left, right]]) { if (left) this.port.postMessage([left.slice(), (right ?? left).slice()]); return true; } });`;
  const type = { js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', m4a: 'audio/mp4' };
  const server = createServer((request, response) => {
    const path = new URL(request.url, 'http://localhost').pathname;
    if (path.startsWith(FOLDER)) asked.push(path.slice(FOLDER.length));
    if (path === '/tap.js') return response.writeHead(200, { 'Content-Type': 'text/javascript' }).end(tap);
    if (path === '/') return response.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/player.css"><body data-battle><script type="module" src="/player.js"></script>');
    try {
      const file = readFileSync(path.startsWith('/game-mode/audio/') ? resolve(here, '../game-mode/public' + path.slice(10)) : join(work, path));
      response.writeHead(200, { 'Content-Type': type[path.split('.').at(-1)] ?? 'application/octet-stream' }).end(file);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const browser = engine === 'webkit' ? await webkit.launch() : await launchBrowser({ args: ['--mute-audio'] });
  try {
    const page = await (await newSiteContext(browser)).newPage(), music = player(page);
    page.setDefaultTimeout(20_000);
    page.on('pageerror', error => console.error(engine, error.message));
    page.on('response', response => { if (response.status() >= 400) console.error(engine, response.status(), response.url()); });
    await page.addInitScript(listen);
    await page.addInitScript(`window.soundAlign = ${alignSound}; window.songEnding = ${songEnding}; window.songGap = ${songGap}`);
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    await page.waitForFunction(() => window.mountMusicPlayer);
    await page.evaluate(async () => { setVolume('music', 1); window.player = mountMusicPlayer(document.body, { bounded: true }); await player.soundtrack(); });
    if (await music.dock.isHidden()) await page.locator('.music-key').click();
    const loaded = asked.length, table = [], ends = [], faults = [], caught = ({ lost, gap }) => lost.length ? `여운 ${lost.length * 10}ms` : gap < 0 ? `다음 곡이 ${(-gap).toFixed(3)}초 먼저` : '같은 소리', hold = (ok, text) => { if (!ok) faults.push(text); };
    /** 소리 장치의 시계가 벽시계보다 뒤진 시간(초). 녹음하는 동안 이 값이 늘었으면 그 곡만 다시 녹음한다. */
    const clock = () => page.evaluate(() => performance.now() / 1000 - songContext.currentTime), late = [];
    for (const [i, song] of songs.entries()) for (let turn = 1; ; turn++) {
      await page.evaluate(() => { window.heard = []; });
      await music.pick(song.title);
      if (!i && turn === 1) await page.evaluate(async () => {
        const { tap, quiet } = songTaps.get(songContext);
        await songContext.audioWorklet.addModule('/tap.js');
        const reader = new AudioWorkletNode(songContext, 'tap');
        reader.port.onmessage = ({ data }) => heard?.push(data);
        tap.connect(reader); reader.connect(quiet);
      });
      await music.playing(song.title);
      if (!i || turn > 1) { await page.evaluate(() => { window.heard = []; }); await music.button('restart').click(); await music.playing(song.title); }
      const began = await clock();
      await sleep(4000);
      // WebKit은 옮긴 뒤에도 옮기기 전 자리의 소리를 1.1초까지 더 낸다(2026-12-27 측정). 견줄 끝 3.25초가 모두 녹음되도록 7초 앞으로 옮긴다.
      await music.seek(song.seconds - 7);
      const next = songs[i + 1]?.title;
      // 다음 곡으로 넘어간 뒤 3초를 더 녹음해 앞 곡의 끝과 다음 곡의 1초 자리까지 담는다. WebKit에서 다음 곡의 소리는 0.4~0.6초 늦게 나왔다(2026-12-27 측정). 끝이 잘리면 그 자리에 다음 곡이 담겨 견줄 때 드러난다.
      if (next) { await music.playing(next); await sleep(3000); } else { if (turn === 1) await music.button('mode').click(); await sleep(12000); }
      const lag = await clock() - began;
      if (lag > .02) { late.push(`${song.title} ${lag.toFixed(3)}초`); if (turn < 5) continue; }
      const found = await page.evaluate(async ({ name, follower, folder, skip, floor }) => {
        const parts = heard, rate = songContext.sampleRate; window.heard = null;
        const joined = side => { const all = new Float32Array(parts.length * 128); parts.forEach((part, i) => all.set(part[side], i * 128)); return all; }, played = [joined(0), joined(1)];
        const open = async name => { const file = await (await caches.open('lq-soundtrack')).match(folder + name), decoded = await new OfflineAudioContext(2, 1, rate).decodeAudioData(await file.arrayBuffer()); return [0, 1].map(side => decoded.getChannelData(Math.min(side, decoded.numberOfChannels - 1))); };
        const known = await open(name), after = await open(follower);
        const win = Math.round(.25 * rate);
        const score = (at, from, step, song = known) => { let xy = 0, xx = 0, yy = 0; for (let i = 0; i < win; i += step) { const x = played[0][at + i], y = song[0][from + i]; xy += x * y; xx += x * x; yy += y * y; } return xy / Math.sqrt(xx * yy + 1e-20); };
        /** 파일의 `from` 표본이 들은 소리의 어디에 있는가. */
        const seek = (from, low, high, song = known) => {
          let best = -2, at = low;
          for (let i = low; i < high; i += 3) { const s = score(i, from, 7, song); if (s > best) { best = s; at = i; } }
          best = -2; let near = at;
          for (let i = Math.max(low, at - 4); i <= at + 4; i++) { const s = score(i, from, 1, song); if (s > best) { best = s; near = i; } }
          return { at: near, match: best };
        };
        /** 이어지는 구간을 0.25초씩 견준다: 닮은 정도의 가장 작은 값, 크기 차의 폭. 파형 크기가 0.001에 못 미치는 조용한 대목은 두 소리의 차이를 16비트 한 칸(1/32768)의 배수로 잰다. */
        const follow = (from, seconds, offset, first = 0) => {
          let match = 1, low = Infinity, high = -Infinity, quiet = 0;
          const { shift, known: moved } = soundAlign(known, played, from, offset, seconds * rate);
          for (let i = first; i < seconds * 4; i++) for (const side of [0, 1]) {
            let xy = 0, xx = 0, yy = 0;
            for (let k = i * win; k < (i + 1) * win; k++) { const x = played[side][offset + k], y = moved[side][k]; xy += x * y; xx += x * x; yy += y * y; }
            if (Math.sqrt(yy / win) < 1e-3) { quiet = Math.max(quiet, Math.sqrt(Math.max(0, xx - 2 * xy + yy) / win) * 32768); continue; }
            match = Math.min(match, xy / Math.sqrt(xx * yy)); const gain = 10 * Math.log10(xx / yy); low = Math.min(low, gain); high = Math.max(high, gain);
          }
          return { match, low, high, quiet, shift, moved, short: Math.max(0, offset + seconds * rate - played[0].length) / rate };
        };
        // 처음 3초는 파일의 1초 자리를 찾아 맨 앞까지 되짚는다. 끝은 파일의 끝 3.25초 앞을 찾아 마지막 표본까지 간다.
        const one = seek(rate, 0, Math.min(played[0].length - win, 6 * rate)), start = one.at - rate, tail = known[0].length - Math.round(3.25 * rate), end = seek(tail, 3 * rate, played[0].length - win);
        const head = follow(Math.max(0, -start), 3, Math.max(0, start), skip), { moved, ...foot } = follow(tail, 3.25, end.at); delete head.moved;
        /** 어긋났으면 0.25초마다 제자리에서 얼마나 밀렸는지 찾는다. 재생이 끊기면 그 뒤가 끊긴 만큼 늦게 나온다. */
        const slips = (from, offset) => Array.from({ length: 12 }, (_, i) => { const own = offset + i * win, room = played[0].length - win, one = seek(from + i * win, Math.max(0, Math.min(room, own - rate / 2)), Math.max(0, Math.min(room, own + rate / 2))); return `${((one.at - own) / rate * 1000).toFixed(1)}ms(${one.match.toFixed(3)})`; });
        if (head.match < .99) head.slips = slips(Math.max(0, -start), Math.max(0, start)); if (foot.match < .99) foot.slips = slips(tail, end.at);
        // 곡의 끝: 다음 곡이 앞 곡의 마지막 표본보다 먼저 나왔는지와, 끝 1초의 여운이 마지막 표본까지 남았는지를 본다. 다음 곡의 자리는 그 곡의 1초 자리를 찾아 되짚는다.
        const second = moved.map(side => side.subarray(-rate)), last = end.at + moved[0].length - rate, next = seek(rate, last + rate, played[0].length - win, after);
        const judge = (sound, start) => ({ ...songEnding(second, sound, last, rate, floor), gap: songGap(end.at, moved[0].length, start, rate) });
        // 이 녹음에서 끝 0.1초를 없앤 사본과 0으로 바꾼 사본도 같은 자로 잰다. 둘 다 걸려야 이 검사를 믿는다.
        const tenth = Math.round(.1 * rate), stop = last + rate, cutOut = played.map(side => { const copy = new Float32Array(side.length); copy.set(side.subarray(0, stop - tenth)); copy.set(side.subarray(stop), stop - tenth); return copy; }), hushed = played.map(side => side.slice().fill(0, stop - tenth, stop));
        return { rate, lead: start / rate, head, foot, seconds: known[0].length / rate, cut: Math.max(0, -start) / rate, close: { ...judge(played, next.at - rate), next: next.match }, cutOut: judge(cutOut, next.at - rate - tenth), hushed: judge(hushed, next.at - rate) };
      }, { name: song.audio, follower: (songs[i + 1] ?? song).audio, folder: FOLDER, skip: near[engine].skip, floor: near[engine].floor });
      table.push([song.title, found.seconds.toFixed(3), found.head.match.toFixed(5), found.foot.match.toFixed(5), [found.head.low, found.head.high, found.foot.low, found.foot.high].map(v => v.toFixed(2)).join(' '), Math.max(found.head.quiet, found.foot.quiet).toFixed(2), `${found.head.shift.toFixed(2)} ${found.foot.shift.toFixed(2)}`]);
      const { close, cutOut, hushed } = found, silent = Number.isFinite(close.reverb ?? NaN) ? close.reverb : 1000;
      ends.push([song.title, silent, close.noise.toFixed(4), close.gap.toFixed(3), caught(cutOut), caught(hushed)]);
      hold(!close.lost.length, `${engine} ${song.title}: 여운이 빠졌습니다. 곡의 끝에서 ${close.lost.join(' ')}ms 앞`);
      hold(!close.stray.length, `${engine} ${song.title}: 무음 자리에 다른 소리가 있습니다. 곡의 끝에서 ${close.stray.join(' ')}ms 앞`);
      hold(close.next > .99 && close.gap > -.001, `${engine} ${song.title}: 다음 곡이 앞 곡의 끝보다 ${(-close.gap).toFixed(3)}초 먼저 나왔습니다(다음 곡 닮음 ${close.next.toFixed(3)})`);
      // 여운이 끝 0.1초 안까지 있는 곡은 두 사본이 모두 걸려야 한다. 원본이 이미 무음이면 0으로 바꿔도 같은 소리이고, 없앤 사본은 다음 곡이 바로 이어질 때만 드러난다.
      if (silent < 100) hold(cutOut.lost.length && hushed.lost.length, `${engine} ${song.title}: 끝 0.1초를 없앤 사본을 잡지 못했습니다`);
      else hold(!hushed.lost.length && (cutOut.gap < 0) === (close.gap < .1), `${engine} ${song.title}: 무음을 여운으로 셌습니다`);
      for (const [part, { match, low, high, quiet, short, slips }] of [['처음', found.head], ['끝', found.foot]]) {
        hold(!short, `${engine} ${song.title} ${part}: 녹음이 ${short.toFixed(3)}초 모자랍니다`);
        hold(match > near[engine].match, `${engine} ${song.title} ${part}: 들은 소리가 파일과 다릅니다 ${match}${slips ? ' 밀린 정도 ' + slips.join(' ') : ''}`);
        hold(quiet < near[engine].step, `${engine} ${song.title} ${part}: 조용한 대목이 16비트 ${quiet}칸만큼 다릅니다`);
        hold(Math.abs(low) < .1 && Math.abs(high) < .1, `${engine} ${song.title} ${part}: 크기가 다릅니다 ${low} ${high}dB`);
      }
      hold(found.cut < .03, `${engine} ${song.title}: 앞이 ${found.cut}초 잘렸습니다`);
      break;
    }
    if (late.length) console.log(`${engine}: 소리 장치가 밀려 다시 녹음한 곡 ${late.join(', ')}`);
    assert.deepEqual([loaded, asked.length], [songs.length, songs.length], engine + ': 받은 횟수');
    console.log(`\n${engine}\n| 곡 | 길이(초) | 처음 3초 닮음 | 끝 3초 닮음 | 크기 차(dB, 처음과 끝의 최소·최대) | 조용한 대목의 차이(16비트 칸) | 맞춘 칸(처음, 끝) |\n| --- | --- | --- | --- | --- | --- | --- |\n` + table.map(row => `| ${row.join(' | ')} |`).join('\n'));
    console.log(`\n| 곡의 끝 | 끝의 무음(ms, 1000은 1초 이상) | 여운 자리의 가장 큰 차이(16비트 칸) | 다음 곡까지(초) | 끝 0.1초를 없앤 사본 | 0으로 바꾼 사본 |\n| --- | --- | --- | --- | --- | --- |\n` + ends.map(row => `| ${row.join(' | ')} |`).join('\n'));
    // 한 곡이 어긋나도 끝까지 본 뒤 한꺼번에 알린다.
    assert.deepEqual(faults, []);
  } finally { await browser.close(); server.close(); rmSync(work, { recursive: true, force: true }); }
}

/** 그 주소의 게임에서 새 사용자로 듣는다. */
async function inGame(engine) {
  const local = /^http:\/\/(?:127\.|localhost)/u.test(site), phone = engine === 'webkit';
  // WebKit 은 보통 창처럼 저장소가 남는 폴더로 연다. 임시 문맥은 비공개 창이라 페이지를 옮기면 저장소가 빈다.
  const folder = phone && mkdtempSync(join(tmpdir(), 'lq-soundtrack-')), phoneSize = { viewport: { width: 746, height: 420 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true };
  const kept = phone && await webkit.launchPersistentContext(folder, { locale: 'ko-KR', ...phoneSize }), browser = kept || await launchBrowser({ gpu: true, args: ['--use-angle=metal', '--mute-audio'] });
  const context = kept || await newSiteContext(browser, site, { viewport: { width: 1440, height: 900 } });
  const page = await context.newPage(), music = player(page), log = [], errors = [], began = Date.now(), stamp = () => ((Date.now() - began) / 1000).toFixed(1);
  await page.addInitScript(skipOpening);
  page.on('request', request => { const { pathname, origin, protocol } = new URL(request.url()); if (protocol !== 'blob:' && origin === new URL(site).origin) log.push({ path: pathname, at: stamp(), request }); });
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(listen);
  const ost = () => log.filter(({ path }) => path.startsWith(FOLDER)), shot = async name => { if (shots) await page.screenshot({ path: join(shots, `${engine}-${name}.jpg`), type: 'jpeg', quality: 80 }); };
  const enter = async () => {
    const start = Date.now();
    await page.goto(new URL(local ? '/game-map/home.html' : '/', site).href, { waitUntil: 'domcontentloaded' });
    await page.locator('#boot:not([hidden]):not([data-loading]) [data-entry=battle]').first().waitFor({ timeout: 180_000 });
    const home = ost().length;
    await page.locator('[data-entry=battle]').first().click();
    await page.locator('.argos-operation[open] [data-go]:enabled').waitFor({ timeout: 90_000 });
    await page.locator('.argos-operation[open] [data-go]').click();
    await page.waitForFunction(() => document.body.dataset.battle != null && document.getElementById('boot')?.hidden !== false && !document.querySelector('.argos-operation[open]'), null, { timeout: 120_000 });
    if (await music.dock.isHidden()) await page.locator('.music-key').click();
    return { loading: ((Date.now() - start) / 1000).toFixed(1), home, before: ost().length - home };
  };
  /** 5초 동안 흐른 시각. WebKit 은 소리가 나기 전에 시각을 0.36초까지 먼저 올리고 0.3초쯤 세워 둔다. 소리는 처음부터 빈 틈 없이 나온다(2026-12-26 녹음). 그 구간을 지난 뒤부터 잰다. */
  const advance = () => page.evaluate(async () => {
    const wait = ms => new Promise(done => setTimeout(done, ms)), first = songElement.currentTime;
    for (let i = 0; i < 100 && songElement.currentTime < first + .6; i++) await wait(50);
    const from = songElement.currentTime, start = performance.now();
    await wait(5000);
    return (songElement.currentTime - from) / (performance.now() - start) * 5000;
  });
  try {
    // 새 사용자: 첫 로딩에서 곡마다 한 번 통째로 받는다.
    const { loading, home, before } = await enter();
    assert.equal(home, 0, engine + ': 홈에서 곡을 받았다');
    assert.equal(before, songs.length, `${engine}: 첫 로딩에서 받은 곡 ${before}`);
    const table = [];
    for (const { path, request, at } of ost()) {
      const response = await request.response(), name = path.slice(FOLDER.length), song = songs.find(each => each.audio === name), size = original(name).length;
      const body = await response.body().catch(() => undefined), headers = await response.allHeaders();
      if (body) assert.equal(createHash('sha256').update(body).digest('hex'), createHash('sha256').update(original(name)).digest('hex'), name);
      assert.ok(!request.headers().range && response.status() === 200, name);
      if (!local) assert.match(headers['cache-control'] ?? '', /immutable/u, name);
      table.push({ song: song.title, 요청: `${at}초 GET ${response.status()}`, 크기: `${body ? body.length : headers['content-length'] ?? '?'} / ${size}`, 원본대조: body ? '같음' : '본문을 읽지 못함', 저장규칙: headers['cache-control'] });
    }
    assert.equal(await music.title(), songs[0].title);
    await music.open(true);
    assert.deepEqual((await music.titles()).slice(0, songs.length), songs.map(song => song.title));
    await shot('목록');
    const mark = log.length;
    for (const [i, song] of songs.entries()) {
      await music.pick(song.title);
      await music.playing(song.title);
      const gone = await advance(), loud = await page.evaluate(() => songLoudness());
      assert.ok(Math.abs(gone - 5) < .15, `${engine} ${song.title}: 5초 동안 ${gone}초`);
      assert.ok(loud > 1e-4, `${engine} ${song.title}: 소리가 없습니다 ${loud}`);
      assert.equal(await page.evaluate(() => songElement.playbackRate), 1);
      Object.assign(table.find(row => row.song === song.title), { 재생: `5초에 ${gone.toFixed(2)}초 흐름`, 표시: await music.shown() });
      await shot(`곡${i + 1}`);
      // 처음부터, 탐색
      await music.button('restart').click(); await music.playing(song.title);
      await sleep(700);
      assert.ok(await music.at() < 3, `${engine} ${song.title}: 처음부터 ${await music.at()}`);
      await music.seek(100);
      await sleep(1500);
      assert.ok(Math.abs(await music.at() - 101.5) < 1.5, `${engine} ${song.title}: 옮긴 자리 ${await music.at()}`);
    }
    // 한 곡 반복, 저절로 다음 곡, 앞 곡 다시 고르기
    await music.pick(songs[0].title); await music.playing(songs[0].title);
    await music.button('mode').click();
    await music.seek(songs[0].seconds - 2); await sleep(4500);
    const again = await music.at();
    assert.ok(again > .5 && again < 5 && await music.title() === songs[0].title, `${engine}: 한 곡 반복 ${again}`);
    await music.button('mode').click(); await music.button('mode').click();
    await music.seek(songs[0].seconds - 2);
    await music.playing(songs[1].title);
    const passed = await advance();
    assert.ok(passed > 4, `${engine}: 저절로 넘어간 곡 ${passed}`);
    await music.pick(songs[3].title); await music.playing(songs[3].title);
    const phase = log.slice(mark), others = Object.entries(Object.groupBy(phase, ({ path }) => path.replace(/\/[^/]*$/u, '/'))).map(([where, list]) => `${where} ${list.length}`);
    const refetched = phase.filter(({ path }) => path.startsWith(FOLDER)).length, api = phase.filter(({ path }) => path.startsWith('/api/')).map(({ path }) => path);
    assert.equal(refetched, 0, engine + ': 듣는 동안 곡을 다시 받았습니다');
    // 같은 기기로 다시 온다.
    const old = ost().length;
    const second = await enter();
    await music.pick(songs[1].title); await music.playing(songs[1].title);
    const later = await advance();
    assert.ok(later > 4, `${engine}: 다시 온 뒤 ${later}`);
    assert.equal(ost().length, old, engine + ': 다시 왔을 때 곡을 다시 받았습니다');
    assert.deepEqual(errors, []);
    console.log(`\n${engine} ${phone ? '휴대폰 크기' : '데스크톱'} ${site}`);
    console.table(table);
    console.log(JSON.stringify({ '첫 로딩(초)': loading, '첫 로딩에서 받은 곡': before, '고르기·탐색·반복·다음 곡·다시 고르기 동안 곡 요청': refetched, '그동안 서버 API 요청': api, '그동안 다른 요청': others, '다시 왔을 때 로딩(초)': second.loading, '다시 왔을 때 곡 요청': ost().length - old }, null, 1));
  } catch (error) { await shot('실패').catch(() => {}); console.log(JSON.stringify({ 곡요청: ost().map(({ path, at }) => at + ' ' + path), 오류: errors }, null, 1)); throw error; } finally { await browser.close(); if (folder) rmSync(folder, { recursive: true, force: true }); }
}

for (const engine of engines) await (site ? inGame : sameSound)(engine);

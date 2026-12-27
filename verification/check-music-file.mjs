// 정본: [음악 플레이어](../design/BATTLE-CANON.md#음악-플레이어)
// 우리 서버에 둔 곡을 실제 플레이어로 틀어, 조각과 반복의 이음매, 단추의 동작, 받는 파일, 곡의 최고점과 효과음 장치의 출력을 잰다.
// 소리는 스피커로 내지 않는다: 출력 앞에서 표본을 읽고 크기를 0으로 낮춘다. 유튜브 액자는 빈 쪽으로 대신해 밖으로 나가는 요청이 없다.
// 사용: npm run check:music. 하나만 볼 때는 뒤에 chromium, webkit, webkit-m4a 가운데 하나를 적는다.
/* global audio, hide, loudness, mountMusicPlayer, musicAudioContext, offline, record, rendering, setMute, setVolume, tracks */
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { webkit } from 'playwright-core';
import { launchBrowser } from './browser.mjs';
import { holdGpuMeasureLock } from './machine-lock.mjs';

const filed = JSON.parse(readFileSync(new URL('../game-mode/src/ui/music-tracks.json', import.meta.url), 'utf8')).find(track => track.file);
if (!filed) { console.log('곡 목록에 파일 곡이 없어 잴 것이 없습니다.'); process.exit(0); }
const here = fileURLToPath(new URL('.', import.meta.url)), work = mkdtempSync(join(tmpdir(), 'lq-music-'));
await build({ root: here, configFile: false, logLevel: 'error', build: { outDir: work, minify: false, cssCodeSplit: false, copyPublicDir: false,
  lib: { entry: resolve(here, 'music-file/entry.js'), formats: ['es'], fileName: () => 'player.js', cssFileName: 'player' } } });
const type = { js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', ogg: 'audio/ogg', m4a: 'audio/mp4' };
const tap = `registerProcessor('tap', class extends AudioWorkletProcessor {
  part = new Float32Array(4096); at = 0;
  process([[left]]) {
    if (left) this.part.set(left, this.at);
    this.at += 128;
    if (this.at === 4096) { this.port.postMessage(this.part.slice()); this.part.fill(0); this.at = 0; }
    return true;
  }
});`;
const server = createServer((request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  if (path === '/tap.js') return response.writeHead(200, { 'Content-Type': 'text/javascript' }).end(tap);
  if (path === '/') return response.writeHead(200, { 'Content-Type': 'text/html' })
    .end('<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/player.css"><body><script type="module" src="/player.js"></script>');
  try {
    // 운영 서버처럼 Range 요청에도 파일 전체를 준다.
    const file = readFileSync(path.startsWith('/game-mode/audio/') ? resolve(here, '../game-mode/public' + path.slice(10)) : join(work, path));
    response.writeHead(200, { 'Content-Type': type[path.split('.').at(-1)] ?? 'application/octet-stream' }).end(file);
  } catch { response.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
// 브라우저를 띄우기 전에 이 Mac의 측정 잠금을 잡고, 브라우저를 모두 닫고 이 프로세스가 끝날 때 놓는다. 4분을 넘기면 닫고 실패한다.
const opened = new Set();
const launch = async engine => {
  const browser = engine.startsWith('webkit') ? await webkit.launch() : await launchBrowser({ args: ['--mute-audio'] });
  opened.add(browser);
  return browser;
};
await holdGpuMeasureLock(30 * 60_000);
const limit = setTimeout(async () => {
  console.error('4분 안에 끝나지 않았습니다.');
  await Promise.allSettled([...opened].map(browser => browser.close()));
  rmSync(work, { recursive: true, force: true });
  process.exit(1);
}, 4 * 60_000);
const origin = `http://127.0.0.1:${server.address().port}/`;

/** 출력으로 나가는 소리를 읽어 두고 0으로 낮춰 내보낸다. */
const listen = () => {
  const { connect, disconnect } = AudioNode.prototype, taps = new WeakMap();
  // 효과음과 음악의 장치를 따로 듣는다.
  window.heard = new Map(); window.devices = 0;
  window.AudioContext = class extends AudioContext { constructor(...rest) { super(...rest); window.devices++; } };
  AudioNode.prototype.connect = function (to, ...rest) {
    if (!(to instanceof AudioDestinationNode) || to.context instanceof OfflineAudioContext) return connect.call(this, to, ...rest);
    if (!taps.has(to)) {
      const tap = to.context.createGain(), quiet = to.context.createGain();
      quiet.gain.value = 0;
      connect.call(connect.call(tap, quiet), to);
      taps.set(to, tap);
      to.context.audioWorklet.addModule('/tap.js').then(() => {
        const reader = new AudioWorkletNode(to.context, 'tap');
        reader.port.onmessage = ({ data }) => { if (window.recording) window.heard.get(to.context).push(data); };
        connect.call(connect.call(tap, reader), quiet);
        window.heard.set(to.context, []);
      });
    }
    connect.call(this, taps.get(to), ...rest);
    return to;
  };
  AudioNode.prototype.disconnect = function (...args) { if (taps.has(args[0])) args[0] = taps.get(args[0]); return disconnect.apply(this, args); };
  window.record = async seconds => {
    const parts = []; window.heard.set(musicAudioContext(), parts); window.recording = true;
    await new Promise(done => setTimeout(done, seconds * 1000));
    window.recording = false;
    // 쉬는 장치는 표본을 내지 않는다.
    if (!parts.length) return new Float32Array(1);
    const all = new Float32Array(parts.length * 4096);
    parts.forEach((part, i) => all.set(part, i * 4096));
    return all;
  };
  window.loudness = async seconds => { const all = await window.record(seconds); return Math.sqrt(all.reduce((sum, v) => sum + v * v, 0) / all.length); };
  window.hide = hidden => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden }); document.dispatchEvent(new Event('visibilitychange')); };
};

async function check(engine) {
  const browser = await launch(engine);
  try {
    const context = await browser.newContext(), page = await context.newPage(), asked = [], errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await context.route(url => url.origin !== new URL(origin).origin, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
    page.on('request', request => { if (request.url().includes(filed.file)) asked.push(request.url().split('/').at(-1)); });
    await page.addInitScript(listen);
    // Ogg Opus를 못 읽는 Safari처럼 m4a를 고르게 한다.
    if (engine === 'webkit-m4a') await page.addInitScript(() => { HTMLMediaElement.prototype.canPlayType = () => ''; });
    await page.goto(origin);
    await page.waitForFunction(() => window.mountMusicPlayer);
    const song = await page.evaluate(() => { const box = document.body.appendChild(document.createElement('div')); window.player = mountMusicPlayer(box); return tracks.find(item => item.file); });
    const dock = page.locator('.music-player'), button = name => dock.locator(`[data-do=${name}]`), range = dock.locator('.music-timeline input');
    const at = () => page.evaluate(() => Number(document.querySelector('.music-timeline input').value));
    const playing = on => page.waitForFunction(on => document.querySelector('.music-player').dataset.playing === String(on), on, { timeout: 10_000 });
    const seek = seconds => range.evaluate((input, value) => { input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); }, seconds);
    const pick = async title => { await button('list').click(); await dock.locator('.music-list button', { hasText: title }).click(); };
    const device = state => page.waitForFunction(state => musicAudioContext().state === state, state, { timeout: 5000 });
    const frames = () => dock.locator('iframe').count(), silent = async why => { await page.waitForTimeout(200); const left = await page.evaluate(() => loudness(.4)); assert.ok(left < 1e-6, `${engine}: ${why} ${left}`); };

    // 플레이어를 펴고 만지고 유튜브 곡을 틀어도 받지 않는다. 고르면 첫 조각과 다음 조각만 받는다.
    await dock.hover();
    await button('play').click();
    await page.waitForTimeout(500);
    assert.deepEqual(asked, [], '곡을 틀기 전에 받았습니다');
    assert.equal(await frames(), 1);
    await pick(song.title);
    await playing(true);
    assert.equal(await frames(), 0, '유튜브 액자가 남았습니다');
    await page.waitForFunction(() => window.heard.has(musicAudioContext()));
    await page.waitForTimeout(1500);
    assert.deepEqual(asked.map(name => name.slice(0, 2)), ['00', '01']);
    assert.equal(await dock.locator('.music-list a').count(), (await page.evaluate(() => tracks.length)) - 1);
    assert.equal(await dock.locator('.music-times span').nth(1).textContent(), '4:51');

    // 음량과 음소거. 음소거 중에도 곡은 이어진다.
    const loud = await page.evaluate(async () => { setVolume('music', 1); await new Promise(done => setTimeout(done, 200)); return loudness(1); });
    const half = await page.evaluate(async () => { setVolume('music', .5); await new Promise(done => setTimeout(done, 200)); return loudness(1); });
    assert.ok(loud > .001 && half < loud * .8, `${engine}: 음량 ${loud} ${half}`);
    const before = await at();
    await page.evaluate(() => { setMute('music', true); return new Promise(done => setTimeout(done, 400)); });
    await silent('음소거에서 소리가 납니다');
    await page.waitForTimeout(500);
    assert.ok(await at() > before);
    await page.evaluate(() => { setMute('music', false); setVolume('music', 1); });

    // 멈춤과 이어 듣기, 이동, 탭 숨기기
    await button('play').click();
    await playing(false);
    await page.waitForTimeout(150);
    const stopped = await at();
    await silent('멈춤에서 소리가 납니다');
    await device('suspended');
    assert.equal(await at(), stopped);
    await button('play').click();
    await playing(true);
    await device('running');
    assert.ok(Math.abs(await at() - stopped) < 1.5, engine + ': 멈춘 자리에서 이어지지 않습니다');
    await seek(100);
    await page.waitForTimeout(1200);
    assert.ok(Math.abs(await at() - 101) < 1.2, engine + ': 옮긴 자리 ' + await at());
    await page.evaluate(() => hide(true));
    await playing(false);
    await device('suspended');
    await page.evaluate(() => hide(false));
    await page.waitForTimeout(300);
    await playing(false);
    await button('play').click();
    await playing(true);

    // 한 곡 반복: 끝에서 처음으로 넘어가는 소리를 원래 조각과 표본 단위로 맞춘다. 조각 사이의 이음매도 같은 방법으로 잰다.
    await button('mode').click();
    const joins = {};
    for (const [name, from, first, second] of [['한 곡 반복', song.seconds - 3, song.parts - 1, 0], ['조각 사이', song.seconds / song.parts * 8 - 3, 7, 8]]) {
      await seek(from);
      await page.waitForTimeout(400);
      joins[name] = await page.evaluate(async ({ song, first, second }) => {
        const all = await record(5), kind = document.createElement('audio').canPlayType('audio/ogg; codecs="opus"') ? 'ogg' : 'm4a', context = musicAudioContext(), rate = context.sampleRate;
        const [one, two] = await Promise.all([first, second].map(async index => (await context.decodeAudioData(await (await fetch(`/game-mode/audio/music/${song.file}/${String(index).padStart(2, '0')}.${kind}`)).arrayBuffer())).getChannelData(0)));
        const length = song.seconds / song.parts * rate, edge = .1 * rate, win = Math.round(.2 * rate);
        /** 들은 소리 `from` 부터 0.2초가 조각의 어느 표본에서 왔는가. */
        const place = (part, from) => {
          const score = shift => { let xy = 0, xx = 0, yy = 0; for (let i = 0; i < win; i += 3) { const x = all[from + i], y = part[shift + i]; xy += x * y; xx += x * x; yy += y * y; } return xy / Math.sqrt(xx * yy + 1e-20); };
          let best = -2, found = 0;
          for (let shift = 0; shift < part.length - win; shift += 4) { const s = score(shift); if (s > best) { best = s; found = shift; } }
          for (let shift = Math.max(0, found - 5); shift <= Math.min(part.length - win, found + 5); shift++) { const s = score(shift); if (s > best) { best = s; found = shift; } }
          return { match: best, start: from - found };
        };
        const a = place(one, 4096), seam = Math.round(a.start + edge + length), b = place(two, seam + win);
        // 이음매 앞뒤 0.1초를 5밀리초씩 나눠 앞 조각의 소리와 견준다. 앞 조각은 이음매 뒤 0.1초까지 담고 있다.
        let scale = 0, worst = 0; const step = Math.round(.005 * rate);
        for (let pass = 0; pass < 2; pass++) for (let from = seam - edge; from < seam + edge * .7; from += step) {
          let x = 0, y = 0; for (let i = Math.round(from); i < from + step; i++) { x += all[i] ** 2; y += one[i - a.start] ** 2; }
          if (!pass) scale += x / y / (edge * 1.7 / step); else worst = Math.max(worst, Math.abs(10 * Math.log10(x / y / scale)));
        }
        return { gapMs: (b.start + edge - (a.start + edge + length)) / rate * 1000, match: [a.match, b.match], unevenDb: worst, kind, rate };
      }, { song, first, second });
      const { gapMs, match, unevenDb } = joins[name];
      assert.ok(match.every(value => value > .99), `${engine} ${name}: 들은 소리가 조각과 다릅니다 ${match}`);
      assert.ok(Math.abs(gapMs) < 1, `${engine} ${name}: 틈 ${gapMs.toFixed(2)}ms`);
      assert.ok(unevenDb < 1.5, `${engine} ${name}: 이음매 크기 차 ${unevenDb.toFixed(2)}dB`);
    }
    await seek(song.seconds - 1.5);
    await page.waitForTimeout(3000);
    assert.ok(await at() < 4, engine + ': 처음으로 돌아가지 않았습니다');
    await playing(true);

    // 처음 조각을 걸어 둔 뒤 반복을 끄면 끝에서 멈추고 첫 곡으로 돌아간다. 전체 반복은 다음 곡을 튼다.
    await seek(song.seconds - 3);
    await page.waitForTimeout(1200);
    await button('mode').click();
    await page.waitForTimeout(3000);
    await playing(false);
    await silent('목록 끝에서 소리가 남았습니다');
    assert.equal(await dock.locator('.music-title').textContent(), await page.evaluate(() => tracks[0].title));
    await button('mode').click();
    await pick(song.title);
    await playing(true);
    await seek(song.seconds - 1.5);
    await page.waitForFunction(() => document.querySelector('.music-title').textContent === tracks[0].title);
    assert.equal(await frames(), 1);
    await silent('유튜브 곡으로 넘어간 뒤 파일 곡이 남았습니다');
    await device('suspended');
    // 다음 곡 단추로 유튜브에서 이 곡으로 온다.
    await button('next').click(); await button('next').click();
    await playing(true);
    assert.equal(await frames(), 0);
    assert.deepEqual([...new Set(asked.map(name => name.split('.')[1]))], [engine === 'webkit-m4a' ? 'm4a' : 'ogg'], engine + ': 받은 형식');

    // 파일을 받지 못하면 알리고, 다시 누르면 같은 곡을 튼다.
    await page.route(`**/${filed.file}/**`, route => route.fulfill({ status: 404 }));
    await pick(song.title);
    await dock.locator('.music-status', { hasText: '재생할 수 없습니다' }).waitFor();
    await page.unroute(`**/${filed.file}/**`);
    await button('play').click();
    await playing(true);
    // 곡을 멈추고 바꾸고 다시 틀어도 장치는 효과음 하나와 음악 하나다.
    const devices = await page.evaluate(() => window.devices);
    assert.ok(devices <= 2, `${engine}: 오디오 장치 ${devices}개`);
    assert.deepEqual(errors, []);
    return joins;
  } finally { await browser.close(); }
}

/** 게임의 주포·착탄 변주를 모두 낸 효과음 장치의 출력. `playing` 이면 파일 곡을 음악 음량 100%로 튼 채로 낸다. */
async function effects(browser, playing) {
  const page = await browser.newPage();
  await page.addInitScript(() => {
    // 두 번 돌린 출력을 견주게 임의 값의 차례를 고정한다.
    let seed = 1;
    Math.random = () => (seed = seed * 48271 % 2147483647) / 2147483647;
    // 먼저 만드는 효과음 장치만 파일로 돌리고, 음악 장치는 그대로 둔다.
    const Real = window.AudioContext;
    window.AudioContext = function (...rest) {
      window.AudioContext = Real;
      const context = window.offline = new OfflineAudioContext(2, 48000 * 41, 48000);
      window.rendering = { start: context.startRendering.bind(context), resume: OfflineAudioContext.prototype.resume.bind(context) };
      Object.defineProperty(context, 'state', { get: () => 'running' });
      context.resume = async () => {};
      return context;
    };
  });
  await page.goto(origin);
  await page.waitForFunction(() => window.audio);
  const title = await page.evaluate(async () => {
    await audio.lib.loadManifest(); audio.init(); await audio.lib.prepareEffects(); setVolume('music', 1); audio._applyMix();
    // 변주는 먼저 풀린 차례로 담긴다. 두 번 모두 같은 변주를 내도록 소리의 내용으로 차례를 맞춘다.
    const mark = buffer => buffer.getChannelData(0).reduce((sum, v) => sum + Math.abs(v), buffer.length);
    for (const list of audio.lib.buffers.values()) list.sort((a, b) => mark(a) - mark(b));
    mountMusicPlayer(document.body.appendChild(document.createElement('div')));
    return tracks.find(item => item.file).title;
  });
  const dock = page.locator('.music-player');
  await dock.hover();
  await dock.locator('[data-do=list]').click();
  if (playing) {
    await dock.locator('.music-list button', { hasText: title }).click();
    await page.waitForFunction(() => document.querySelector('.music-player').dataset.playing === 'true');
  }
  return page.evaluate(async playing => {
    for (let i = 0; i < 4; i++) for (const [when, play] of [[1 + i * 4, () => audio.playCannonBlast(0)], [17 + i * 6, () => audio.playImpactExplosion(1)]]) offline.suspend(when).then(() => { play(); rendering.resume(); });
    const heard = await rendering.start(), data = [0, 1].map(i => heard.getChannelData(i));
    const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', await new Blob(data).arrayBuffer()))].map(v => v.toString(16).padStart(2, '0')).join('');
    let top = 0;
    for (const part of data) for (const value of part) top = Math.max(top, Math.abs(value));
    return { digest, top, music: playing && musicAudioContext() !== offline && musicAudioContext().state };
  }, playing);
}

/** 곡을 틀기 전과 튼 뒤의 효과음 장치 출력, 그리고 푼 곡의 최고점. */
async function outputs() {
  const browser = await launch('chromium');
  try {
    const quiet = await effects(browser, false), loud = await effects(browser, true), page = await browser.newPage();
    await page.goto(origin);
    await page.waitForFunction(() => window.tracks);
    const song = await page.evaluate(async () => {
      const song = tracks.find(item => item.file), decoder = new OfflineAudioContext(2, 1, 48000), peaks = {};
      for (const kind of ['ogg', 'm4a']) for (let i = 0; i < song.parts; i++) {
        const buffer = await decoder.decodeAudioData(await (await fetch(`/game-mode/audio/music/${song.file}/${String(i).padStart(2, '0')}.${kind}`)).arrayBuffer());
        for (let side = 0; side < 2; side++) for (const value of buffer.getChannelData(side)) peaks[kind] = Math.max(peaks[kind] ?? 0, Math.abs(value));
      }
      return { peaks, gain: song.gain };
    });
    return { quiet, loud, ...song };
  } finally { await browser.close(); }
}

try {
  const only = process.argv[2], engines = ['chromium', 'webkit', 'webkit-m4a'].filter(name => !only || name === only);
  const [{ quiet, loud, peaks, gain }, ...joins] = await Promise.all([outputs(), ...engines.map(check)]);
  engines.forEach((engine, i) => { for (const [name, { gapMs, unevenDb, kind, rate }] of Object.entries(joins[i])) console.log(`${engine} ${kind} ${rate}Hz · ${name}: 틈 ${gapMs.toFixed(2)}ms, 이음매 크기 차 ${unevenDb.toFixed(2)}dB`); });
  for (const [kind, top] of Object.entries(peaks)) {
    console.log(`곡 최고 ${kind} ${top.toFixed(3)} × ${gain} = ${(top * gain).toFixed(3)}`);
    assert.ok(top * gain <= 1, '음악 음량 100%에서 곡이 1을 넘습니다');
  }
  console.log(`효과음 장치의 주포·착탄 출력: 곡 없이 최고 ${quiet.top.toFixed(4)}, 곡과 함께 ${loud.top.toFixed(4)}, 표본 ${quiet.digest === loud.digest ? '모두 같음' : '다름'}`);
  assert.equal(loud.music, 'running', '곡이 음악 장치에서 나지 않습니다');
  assert.ok(quiet.top > .5, '주포 소리가 나지 않았습니다');
  assert.equal(loud.digest, quiet.digest, '곡을 틀면 효과음 장치의 출력이 달라집니다');
} finally {
  clearTimeout(limit);
  await Promise.allSettled([...opened].map(browser => browser.close()));
  server.close();
  rmSync(work, { recursive: true, force: true });
}

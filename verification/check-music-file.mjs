// 정본: [음악 플레이어](../game-mode/README.md#음악-플레이어)
// 우리 서버에 둔 곡(〈Return Vector〉)을 실제 플레이어로 틀어, 조각과 반복의 이음매, 단추의 동작, 받는 파일, 주포와 겹친 크기를 잰다.
// 소리는 스피커로 내지 않는다: 출력 앞에서 표본을 읽고 크기를 0으로 낮춘다. 유튜브 액자는 빈 쪽으로 대신해 밖으로 나가는 요청이 없다.
// 사용: npm run check:music. 하나만 볼 때는 뒤에 chromium, webkit, webkit-m4a 가운데 하나를 적는다.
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

const here = fileURLToPath(new URL('.', import.meta.url)), work = mkdtempSync(join(tmpdir(), 'lq-music-'));
await build({ root: here, configFile: false, logLevel: 'error', build: { outDir: work, minify: false, cssCodeSplit: false, copyPublicDir: false,
  lib: { entry: resolve(here, 'music-file/entry.js'), formats: ['es'], fileName: () => 'player.js', cssFileName: 'player' } } });
const type = { js: 'text/javascript', css: 'text/css', json: 'application/json', ogg: 'audio/ogg', m4a: 'audio/mp4' };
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
  window.heard = [];
  AudioNode.prototype.connect = function (to, ...rest) {
    if (!(to instanceof AudioDestinationNode) || to.context instanceof OfflineAudioContext) return connect.call(this, to, ...rest);
    if (!taps.has(to)) {
      const tap = to.context.createGain(), quiet = to.context.createGain();
      quiet.gain.value = 0;
      connect.call(connect.call(tap, quiet), to);
      taps.set(to, tap);
      to.context.audioWorklet.addModule('/tap.js').then(() => {
        const reader = new AudioWorkletNode(to.context, 'tap');
        reader.port.onmessage = ({ data }) => { if (window.recording) window.heard.push(data); };
        connect.call(connect.call(tap, reader), quiet);
        window.tapped = true;
      });
    }
    connect.call(this, taps.get(to), ...rest);
    return to;
  };
  AudioNode.prototype.disconnect = function (...args) { if (taps.has(args[0])) args[0] = taps.get(args[0]); return disconnect.apply(this, args); };
  window.record = async seconds => {
    window.heard = []; window.recording = true;
    await new Promise(done => setTimeout(done, seconds * 1000));
    window.recording = false;
    const all = new Float32Array(window.heard.length * 4096);
    window.heard.forEach((part, i) => all.set(part, i * 4096));
    // 게임 출력의 제한 곡선이 내는 일정한 값(-0.001)은 소리가 아니라서 뺀다.
    const mean = all.reduce((sum, v) => sum + v, 0) / all.length;
    return all.map(v => v - mean);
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
    page.on('request', request => { if (request.url().includes('ReturnVector')) asked.push(request.url().split('/').at(-1)); });
    await page.addInitScript(listen);
    // Ogg Opus를 못 읽는 Safari처럼 m4a를 고르게 한다.
    if (engine === 'webkit-m4a') await page.addInitScript(() => { HTMLMediaElement.prototype.canPlayType = () => ''; });
    await page.goto(origin);
    await page.waitForFunction(() => window.mountMusicPlayer);
    const song = await page.evaluate(() => { const box = document.body.appendChild(document.createElement('div')); window.player = mountMusicPlayer(box); return tracks.find(item => item.file); });
    const dock = page.locator('.music-player'), button = name => dock.locator(`[data-do=${name}]`), range = dock.locator('input');
    const at = () => page.evaluate(() => Number(document.querySelector('.music-timeline input').value));
    const playing = on => page.waitForFunction(on => document.querySelector('.music-player').dataset.playing === String(on), on, { timeout: 10_000 });
    const seek = seconds => range.evaluate((input, value) => { input.value = value; input.dispatchEvent(new Event('input', { bubbles: true })); }, seconds);
    const pick = async title => { await button('list').click(); await dock.locator('.music-list button', { hasText: title }).click(); };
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
    await page.waitForFunction(() => window.tapped);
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
    assert.equal(await at(), stopped);
    await button('play').click();
    await playing(true);
    assert.ok(Math.abs(await at() - stopped) < 1.5, engine + ': 멈춘 자리에서 이어지지 않습니다');
    await seek(100);
    await page.waitForTimeout(1200);
    assert.ok(Math.abs(await at() - 101) < 1.2, engine + ': 옮긴 자리 ' + await at());
    await page.evaluate(() => hide(true));
    await playing(false);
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
        const all = await record(5), kind = document.createElement('audio').canPlayType('audio/ogg; codecs="opus"') ? 'ogg' : 'm4a', context = gameAudioContext(), rate = context.sampleRate;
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
    // 다음 곡 단추로 유튜브에서 이 곡으로 온다.
    await button('next').click(); await button('next').click();
    await playing(true);
    assert.equal(await frames(), 0);
    assert.deepEqual([...new Set(asked.map(name => name.split('.')[1]))], [engine === 'webkit-m4a' ? 'm4a' : 'ogg'], engine + ': 받은 형식');

    // 파일을 받지 못하면 알리고, 다시 누르면 같은 곡을 튼다.
    await page.route('**/ReturnVector/**', route => route.fulfill({ status: 404 }));
    await pick(song.title);
    await dock.locator('.music-status', { hasText: '재생할 수 없습니다' }).waitFor();
    await page.unroute('**/ReturnVector/**');
    await button('play').click();
    await playing(true);
    assert.deepEqual(errors, []);
    return joins;
  } finally { await browser.close(); }
}

/** 게임의 주포·착탄을 그대로 돌린 최고점과, 푼 곡의 최고점. */
async function loudest() {
  const browser = await launch('chromium');
  try {
    const page = await browser.newPage();
    await page.addInitScript(() => {
      window.AudioContext = function () {
        const context = window.offline = new OfflineAudioContext(2, 48000 * 41, 48000);
        window.rendering = { start: context.startRendering.bind(context), resume: OfflineAudioContext.prototype.resume.bind(context) };
        Object.defineProperty(context, 'state', { get: () => 'running' });
        context.resume = async () => {};
        return context;
      };
    });
    await page.goto(origin);
    await page.waitForFunction(() => window.audio);
    return await page.evaluate(async () => {
      const top = buffer => { let peak = 0; for (let i = 0; i < 2; i++) for (const value of buffer.getChannelData(i)) peak = Math.max(peak, Math.abs(value)); return peak; };
      await audio.lib.loadManifest(); audio.init(); await audio.lib.prepareEffects(); audio._applyMix();
      // 변주 네 개씩 모두 낸다.
      for (let i = 0; i < 4; i++) for (const [when, play] of [[1 + i * 4, () => audio.playCannonBlast(0)], [17 + i * 6, () => audio.playImpactExplosion(1)]]) offline.suspend(when).then(() => { play(); rendering.resume(); });
      const gun = top(await rendering.start()), song = tracks.find(item => item.file), decoder = new OfflineAudioContext(2, 1, 48000);
      let music = 0;
      for (let i = 0; i < song.parts; i++) music = Math.max(music, top(await decoder.decodeAudioData(await (await fetch(`/game-mode/audio/music/${song.file}/${String(i).padStart(2, '0')}.ogg`)).arrayBuffer())));
      return { gun, music, gain: song.gain };
    });
  } finally { await browser.close(); }
}

try {
  const only = process.argv[2], engines = ['chromium', 'webkit', 'webkit-m4a'].filter(name => !only || name === only);
  const [{ gun, music, gain }, ...joins] = await Promise.all([loudest(), ...engines.map(check)]);
  engines.forEach((engine, i) => { for (const [name, { gapMs, unevenDb, kind, rate }] of Object.entries(joins[i])) console.log(`${engine} ${kind} ${rate}Hz · ${name}: 틈 ${gapMs.toFixed(2)}ms, 이음매 크기 차 ${unevenDb.toFixed(2)}dB`); });
  console.log(`주포·착탄 최고 ${gun.toFixed(3)} + 곡 최고 ${music.toFixed(3)} × ${gain} = ${(gun + music * gain).toFixed(3)}`);
  assert.ok(gun + music * gain <= 1, '음악 음량 100%에서 주포와 겹치면 넘칩니다');
} finally {
  clearTimeout(limit);
  await Promise.allSettled([...opened].map(browser => browser.close()));
  server.close();
  rmSync(work, { recursive: true, force: true });
}

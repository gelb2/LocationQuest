// 정본: [전투 효과음과 불길](../design/BATTLE-CANON.md#전투-효과음과-불길)
// 게임의 소리 코드를 화면과 스피커 없이 돌려, 작은 스피커가 내는 250Hz 위에서 주포 발사음과 착탄음이 다른 무기보다 작지 않은지 잰다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { chromium } from 'playwright-core';

const root = new URL('../game-mode/', import.meta.url);
const server = createServer((request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  if (path === '/') return response.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><body>');
  try {
    const file = readFileSync(new URL(path.startsWith('/game-mode/audio/') ? 'public' + path.slice(10) : path.slice(11), root));
    response.writeHead(200, { 'Content-Type': path.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }).end(file);
  } catch { response.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const sounds = {
  '주포 발사': audio => audio.playCannonBlast(0), '주포 착탄': audio => audio.playImpactExplosion(1),
  'C-RAM 연사': audio => audio.lib.loop('CramFire_loop', { fadeIn: .008 }), '카쉬탄 연사': audio => audio.lib.loop('KashtanFire_loop', { fadeIn: .008 }),
  '2연장 기관포': audio => audio.playHmgShot(), '미사일 발사': audio => audio.playMissileLaunch(), '전투기 통과': audio => audio.playJetFlyby(),
};
const browser = await chromium.launch({ args: ['--mute-audio'] });
const measure = async (play, music) => {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const result = await page.evaluate(async ({ play, music }) => {
    const Offline = OfflineAudioContext, { resume, startRendering } = Offline.prototype;
    let context;
    window.AudioContext = function () {
      context = new Offline(2, 48000 * 3.5, 48000);
      Object.defineProperty(context, 'state', { get: () => 'running' });
      context.resume = async () => {};
      return context;
    };
    const { audio } = await import('/game-mode/src/audio/index.js');
    await audio.lib.loadManifest();
    audio.init();
    audio.playerPlaying = music;
    await audio.lib.prepareEffects();
    audio._applyMix();
    context.suspend(1.5).then(() => { (0, eval)('(' + play + ')')(audio); resume.call(context); });
    const whole = await startRendering.call(context);
    const small = new Offline(2, whole.length, 48000), source = small.createBufferSource();
    source.buffer = whole;
    let last = source;
    for (const q of [.54, 1.31]) {
      const cut = small.createBiquadFilter();
      cut.type = 'highpass'; cut.frequency.value = 250; cut.Q.value = 20 * Math.log10(q);
      last = last.connect(cut);
    }
    last.connect(small.destination); source.start();
    const heard = await startRendering.call(small);
    const channels = [0, 1].map(i => heard.getChannelData(i)), span = 19200;
    let best = 0, peak = 0;
    for (let from = 72000; from + span <= heard.length; from += 4800) {
      let sum = 0;
      for (const samples of channels) for (let i = from; i < from + span; i++) sum += samples[i] ** 2;
      best = Math.max(best, sum / span);
    }
    for (let i = 0; i < 2; i++) for (const sample of whole.getChannelData(i)) peak = Math.max(peak, Math.abs(sample));
    return { level: 10 * Math.log10(best), peak };
  }, { play: play.toString(), music });
  await page.close();
  return result;
};
try {
  for (const music of [false, true]) {
    const levels = Object.fromEntries(await Promise.all(Object.entries(sounds).map(async ([name, play]) => [name, await measure(play, music)])));
    console.log(music ? '음악 중' : '음악 없음', Object.entries(levels).map(([name, { level, peak }]) => `${name} ${level.toFixed(1)}dB(최대 ${peak.toFixed(2)})`).join(' · '));
    const { '주포 발사': fire, '주포 착탄': hit, ...others } = levels;
    const loudest = Math.max(...Object.values(others).map(({ level }) => level));
    for (const [name, main] of Object.entries({ '주포 발사': fire, '주포 착탄': hit })) {
      assert.ok(main.level >= loudest - .5, `${name}음이 다른 무기보다 작습니다: ${main.level.toFixed(1)}dB, 가장 큰 다른 소리 ${loudest.toFixed(1)}dB`);
      assert.ok(main.peak < 1, `${name}음이 넘칩니다: ${main.peak.toFixed(2)}`);
    }
  }
} finally {
  await browser.close();
  server.close();
}

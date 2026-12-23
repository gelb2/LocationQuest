// 정본: [전투 효과음과 불길](../design/BATTLE-CANON.md#전투-효과음과-불길)
// 게임의 소리 코드를 화면과 스피커 없이 돌려, 주포 발사음과 착탄음이 원래 파일의 음색 그대로이고, 귀에 잘 들리는 250Hz 위에서 다른 무기보다 큰지 잰다.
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
  '주포 발사': audio => audio.playCannonBlast(0), '주포 착탄': audio => audio.playImpactExplosion(1), '신의 지팡이 착탄': audio => audio.playRodImpact(), // 주포탄이 실제로 넘기는 세기
  'C-RAM 연사': audio => audio.lib.loop('CramFire_loop', { fadeIn: .008 }), '카쉬탄 연사': audio => audio.lib.loop('KashtanFire_loop', { fadeIn: .008 }),
  '2연장 기관포 연사': audio => audio.playHmgShot(), '개틀링 연사': audio => audio.playGatlingShot(), '자동포 연사': audio => audio.playAutocannonShot(),
  '미사일 발사': audio => audio.playMissileLaunch(), '전투기 통과': audio => audio.playJetFlyby(), '전투기 기총소사': audio => audio.playJetStrafe(), '타격 발동': audio => audio.playBreachLaunch(), '신의 지팡이 낙하': audio => audio.playRodDescent(),
};
const files = { '주포 발사': 'CannonBlast', '주포 착탄': 'ImpactExplosion_strong', '신의 지팡이 착탄': 'RodImpact' };
const browser = await chromium.launch({ args: ['--mute-audio'] });
const measure = async (play, music, file, burst) => {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const result = await page.evaluate(async ({ play, music, file, burst }) => {
    const Offline = OfflineAudioContext, { resume, startRendering } = Offline.prototype, start = 72000, span = 24000;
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
    const shots = burst ? 6 : 1, shoot = (0, eval)('(' + play + ')');
    for (let shot = 0; shot < shots; shot++) context.suspend(1.5 + shot * .08).then(() => { shoot(audio); resume.call(context); });
    const whole = await startRendering.call(context);
    /** 20Hz부터 1.28kHz까지 한 옥타브씩 나눈 처음 0.5초의 힘(dB). */
    const tone = async (buffer, from) => {
      const parts = [];
      for (let low = 20; low < 1280; low *= 2) {
        const part = new Offline(2, buffer.length, 48000), source = part.createBufferSource();
        source.buffer = buffer;
        let last = source;
        for (const [type, at] of [['highpass', low], ['highpass', low], ['lowpass', low * 2], ['lowpass', low * 2]]) {
          const cut = part.createBiquadFilter();
          cut.type = type; cut.frequency.value = at; cut.Q.value = 0;
          last = last.connect(cut);
        }
        last.connect(part.destination); source.start();
        const heard = await startRendering.call(part);
        let sum = 0;
        for (let i = 0; i < 2; i++) for (const sample of heard.getChannelData(i).subarray(from, from + span)) sum += sample ** 2;
        parts.push(10 * Math.log10(sum / span + 1e-12));
      }
      return parts;
    };
    const clear = new Offline(2, whole.length, 48000), source = clear.createBufferSource();
    source.buffer = whole;
    let last = source;
    for (let i = 0; i < 2; i++) {
      const cut = clear.createBiquadFilter();
      cut.type = 'highpass'; cut.frequency.value = 250; cut.Q.value = 0;
      last = last.connect(cut);
    }
    last.connect(clear.destination); source.start();
    const audible = await startRendering.call(clear);
    let sum = 0, peak = 0, drift;
    for (let i = 0; i < 2; i++) {
      for (const sample of audible.getChannelData(i).subarray(start, start + span)) sum += sample ** 2;
      for (const sample of whole.getChannelData(i)) peak = Math.max(peak, Math.abs(sample));
    }
    // 소리마다 네 가지 변주 가운데 하나를 튼다. 가장 가까운 파일과 견준다.
    if (file) {
      const heard = await tone(whole, start), drifts = [];
      for (const { ogg } of (await (await fetch('/game-mode/audio/sounds.json')).json()).sounds[file].files) {
        const data = await (await fetch('/game-mode/audio/' + ogg)).arrayBuffer(), own = await tone(await context.decodeAudioData(data), 0);
        const apart = heard.map((value, band) => value - own[band]), even = apart.reduce((all, value) => all + value, 0) / apart.length;
        drifts.push(Math.max(...apart.map(value => Math.abs(value - even))));
      }
      drift = Math.min(...drifts);
    }
    return { level: 10 * Math.log10(sum / span), peak, drift };
  }, { play: play.toString(), music, file, burst });
  await page.close();
  return result;
};
try {
  for (const music of [false, true]) {
    const levels = Object.fromEntries(await Promise.all(Object.entries(sounds).map(async ([name, play]) => [name, await measure(play, music, files[name], name.endsWith('연사') && !name.includes('C-RAM') && !name.includes('카쉬탄'))])));
    console.log(music ? '음악 중' : '음악 없음', Object.entries(levels).map(([name, { level, peak, drift }]) => `${name} ${level.toFixed(1)}dB(최대 ${peak.toFixed(2)}${drift === undefined ? '' : `, 음색 차 ${drift.toFixed(1)}dB`})`).join(' · '));
    const loudest = Math.max(...Object.entries(levels).filter(([name]) => !files[name]).map(([, { level }]) => level));
    for (const name of Object.keys(files)) {
      const { level, peak, drift } = levels[name];
      assert.ok(level >= loudest + 3, `${name}음이 작습니다: ${level.toFixed(1)}dB, 가장 큰 다른 소리 ${loudest.toFixed(1)}dB`);
      assert.ok(drift < 1, `${name}음이 원래 파일과 다르게 들립니다: 음색 차 ${drift.toFixed(1)}dB`);
      assert.ok(peak < 1, `${name}음이 넘칩니다: ${peak.toFixed(2)}`);
    }
  }
} finally {
  await browser.close();
  server.close();
}

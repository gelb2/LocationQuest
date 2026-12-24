// 정본: [전투 효과음과 불길](../design/BATTLE-CANON.md#전투-효과음과-불길)
// 게임의 소리 코드를 화면과 스피커 없이 돌려, 주포와 호위전차의 발사음과 착탄음이 원래 파일의 음색 그대로이고, 주포가 귀에 잘 들리는 250Hz 위에서 다른 무기보다 큰지 잰다.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { chromium } from 'playwright-core';

const root = new URL('../', import.meta.url);
const server = createServer((request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  if (path === '/') return response.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><body>');
  try {
    const file = readFileSync(new URL(path.replace('/game-mode/audio/', '/game-mode/public/audio/').slice(1), root));
    response.writeHead(200, { 'Content-Type': path.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }).end(file);
  } catch { response.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const sounds = {
  '주포 발사': audio => audio.playCannonBlast(0), '주포 착탄': audio => audio.playImpactExplosion(1), '신의 지팡이 착탄': audio => audio.playRodImpact(), // 주포탄이 실제로 넘기는 세기
  '호위전차 포성': audio => audio.playEscortCannon(), '호위전차 착탄': audio => audio.playEscortImpact(),
  'C-RAM 연사': audio => audio.lib.loop('CramFire_loop', { fadeIn: .008 }), '카쉬탄 연사': audio => audio.lib.loop('KashtanFire_loop', { fadeIn: .008 }),
  '2연장 기관포 연사': audio => audio.playHmgShot(), '개틀링 연사': audio => audio.playGatlingShot(), '자동포 연사': audio => audio.playAutocannonShot(),
  '미사일 발사': audio => audio.playMissileLaunch(), '전투기 통과': audio => audio.playJetFlyby(), '전투기 기총소사': audio => audio.playJetStrafe(), '타격 발동': audio => audio.playBreachLaunch(), '신의 지팡이 낙하': audio => audio.playRodDescent(),
};
const files = { '주포 발사': 'CannonBlast', '주포 착탄': 'ImpactExplosion_strong', '신의 지팡이 착탄': 'RodImpact', '호위전차 포성': 'CannonBlast', '호위전차 착탄': 'ImpactExplosion_strong' };
const browser = await chromium.launch({ args: ['--mute-audio'] });
const measure = async (play, music, file, burst) => {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const result = await page.evaluate(async ({ play, music, file, burst }) => {
    const Offline = OfflineAudioContext, { resume, startRendering } = Offline.prototype, start = 72064, span = 24000;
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
    let sum = 0, peak = 0, drift, press;
    for (let i = 0; i < 2; i++) {
      for (const sample of audible.getChannelData(i).subarray(start, start + span)) sum += sample ** 2;
      for (const sample of whole.getChannelData(i)) peak = Math.max(peak, Math.abs(sample));
    }
    // 소리마다 네 가지 변주 가운데 하나를 튼다. 가장 가까운 파일과 견준다.
    if (file) {
      const heard = await tone(whole, start), drifts = [], presses = [];
      for (const { ogg } of (await (await fetch('/game-mode/audio/sounds.json')).json()).sounds[file].files) {
        const data = await (await fetch('/game-mode/audio/' + ogg)).arrayBuffer(), original = await context.decodeAudioData(data), own = await tone(original, 0);
        const apart = heard.map((value, band) => value - own[band]), even = apart.reduce((all, value) => all + value, 0) / apart.length;
        // 크기만 곱했다면 원래 파일과의 차이가 처음부터 끝까지 같다. 압축기를 거치면 앞은 줄고 뒤의 울림은 커진다.
        const power = (buffer, from, to) => buffer.getChannelData(0).subarray(from, to).reduce((all, sample) => all + sample ** 2, 0);
        const gains = [0, .02, .05, .1, .2, .5, 1, 1.5].map(at => at * 48000).flatMap((from, i, all) => i + 1 < all.length ? [10 * Math.log10(power(whole, start + from, start + all[i + 1]) / power(original, from, all[i + 1]))] : []);
        presses.push(Math.max(...gains) - Math.min(...gains));
        drifts.push(Math.max(...apart.map(value => Math.abs(value - even))));
      }
      drift = Math.min(...drifts); press = Math.min(...presses);
    }
    return { level: 10 * Math.log10(sum / span), peak, drift, press };
  }, { play: play.toString(), music, file, burst });
  await page.close();
  return result;
};
try {
  for (const music of [false, true]) {
    const levels = Object.fromEntries(await Promise.all(Object.entries(sounds).map(async ([name, play]) => [name, await measure(play, music, files[name], name.endsWith('연사') && !name.includes('C-RAM') && !name.includes('카쉬탄'))])));
    console.log(music ? '음악 중' : '음악 없음', Object.entries(levels).map(([name, { level, peak, drift, press }]) => `${name} ${level.toFixed(1)}dB(최대 ${peak.toFixed(2)}${drift === undefined ? '' : `, 음색 차 ${drift.toFixed(1)}dB, 눌림 ${press.toFixed(1)}dB`})`).join(' · '));
    const loudest = Math.max(...Object.entries(levels).filter(([name]) => !files[name]).map(([, { level }]) => level));
    for (const name of Object.keys(files)) {
      const { level, peak, drift, press } = levels[name];
      if (!name.startsWith('호위전차')) assert.ok(level >= loudest + 3, `${name}음이 작습니다: ${level.toFixed(1)}dB, 가장 큰 다른 소리 ${loudest.toFixed(1)}dB`);
      assert.ok(drift < 1, `${name}음이 원래 파일과 다르게 들립니다: 음색 차 ${drift.toFixed(1)}dB`);
      assert.ok(press < .3, `${name}음의 크기가 도중에 바뀝니다: ${press.toFixed(1)}dB`);
      assert.ok(peak < 1, `${name}음이 넘칩니다: ${peak.toFixed(2)}`);
    }
  }
} finally {
  await browser.close();
  server.close();
}

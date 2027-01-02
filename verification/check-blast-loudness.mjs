// 정본: [전투 효과음과 불길](../design/BATTLE-CANON.md#전투-효과음과-불길)
// 게임의 소리 코드를 화면과 스피커 없이 돌려, 주포와 호위전차의 발사음과 착탄음이 원래 파일의 음색 그대로이고, 주포가 귀에 잘 들리는 250Hz 위에서 다른 무기보다 큰지 잰다.
// 잔해로 여는 부포는 원래 있던 부포보다 작지 않아야 한다.
// 터치 기기는 소리마다 첫 변주만 받고, ogg를 못 트는 기기는 m4a를 받는다. 기기마다 받는 파일로 따로 잰다.
// 게임은 변주를 차례로 돌려 가며 튼다. 변주마다 재고, 크기는 변주의 평균으로 견준다.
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
  '순항미사일 사출': audio => audio.playNamed('CruiseLaunch'), '자폭 드론 사출': audio => audio.playNamed('HaropLaunch'), '순항미사일 착탄': audio => audio.playNamed('CruiseImpact'), '자탄 분열': audio => audio.playNamed('LocaasSplit'),
  'LOSAT 발사': audio => audio.playNamed('LosatShot'), '박격포 발사': audio => audio.playNamed('Mortar120Shot'), '로켓 연사': audio => audio.playMlrsShot(), '로켓 공중폭발': audio => audio.playNamed('AirburstMlrs'),
  '30mm 연사': audio => audio.playNamed('Autocannon30Shot'), '20mm 연사': audio => audio.playNamed('Flak20Shot'), '20mm 공중폭발 연사': audio => audio.playNamed('FlakBurst'),
};
// 이어 쏘는 간격(초). 적지 않은 연사는 0.08초다.
const gaps = { '로켓 연사': .12, '30mm 연사': .24 };
// 잔해로 여는 부포마다 견줄 원래 부포. 이보다 1dB 넘게 작으면 묻힌다.
const peers = { '순항미사일 사출': '미사일 발사', '자폭 드론 사출': '미사일 발사', '순항미사일 착탄': '미사일 발사', '자탄 분열': '2연장 기관포 연사', 'LOSAT 발사': '미사일 발사', '박격포 발사': '미사일 발사', '로켓 연사': '2연장 기관포 연사', '로켓 공중폭발': '2연장 기관포 연사', '30mm 연사': '2연장 기관포 연사', '20mm 연사': '2연장 기관포 연사', '20mm 공중폭발 연사': '2연장 기관포 연사' };
const files = { '주포 발사': 'CannonBlast', '주포 착탄': 'ImpactExplosion_strong', '신의 지팡이 착탄': 'RodImpact', '호위전차 포성': 'CannonBlast', '호위전차 착탄': 'ImpactExplosion_strong' };
const browser = await chromium.launch({ args: ['--mute-audio'] });
const devices = [
  { device: '데스크톱 ogg', form: 'ogg' },
  { device: '터치 기기 ogg', form: 'ogg', touch: true },
  { device: '터치 기기 m4a', form: 'm4a', touch: true },
];
const measure = async ({ form, touch }, play, music, file, gap, variant) => {
  const view = await browser.newContext(touch ? { viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true } : {}), page = await view.newPage();
  if (form === 'm4a') await page.addInitScript(() => { HTMLMediaElement.prototype.canPlayType = () => ''; });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  const result = await page.evaluate(async ({ play, music, file, gap, variant }) => {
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
    const { defs, buffers, _turn: turns } = audio.lib;
    // 변주는 받은 차례대로 쌓여 화면마다 순서가 다르다. 소리의 힘으로 세워 `variant`가 늘 같은 파일을 가리키게 한다.
    const force = buffer => buffer.getChannelData(0).reduce((sum, sample) => sum + sample ** 2, 0);
    for (const list of buffers.values()) if (list.length > 1) { const by = new Map(list.map(buffer => [buffer, force(buffer)])); list.sort((a, b) => by.get(a) - by.get(b)); }
    for (const [name, { urls }] of defs) turns.set(name, (variant + urls.length - 1) % urls.length);
    const before = new Map(turns);
    const shots = gap ? 6 : 1, shoot = (0, eval)('(' + play + ')');
    for (let shot = 0; shot < shots; shot++) context.suspend(1.5 + shot * gap).then(() => { shoot(audio); resume.call(context); });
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
    if (file) {
      // 받은 파일 가운데 가장 가까운 것과 견준다.
      const heard = await tone(whole, start), drifts = [], presses = [];
      for (const url of defs.get(file).urls) {
        const data = await (await fetch(url)).arrayBuffer(), original = await context.decodeAudioData(data), own = await tone(original, 0);
        const apart = heard.map((value, band) => value - own[band]), even = apart.reduce((all, value) => all + value, 0) / apart.length;
        // 크기만 곱했다면 원래 파일과의 차이가 처음부터 끝까지 같다. 압축기를 거치면 앞은 줄고 뒤의 울림은 커진다.
        const power = (buffer, from, to) => buffer.getChannelData(0).subarray(from, to).reduce((all, sample) => all + sample ** 2, 0);
        const gains = [0, .02, .05, .1, .2, .5, 1, 1.5].map(at => at * 48000).flatMap((from, i, all) => i + 1 < all.length ? [10 * Math.log10(power(whole, start + from, start + all[i + 1]) / power(original, from, all[i + 1]))] : []);
        presses.push(Math.max(...gains) - Math.min(...gains));
        drifts.push(Math.max(...apart.map(value => Math.abs(value - even))));
      }
      drift = Math.min(...drifts); press = Math.min(...presses);
    }
    const variants = Math.max(1, ...[...turns].filter(([name, turn]) => turn !== before.get(name)).map(([name]) => defs.get(name).urls.length)), got = [...defs.values()].filter(({ loop }) => !loop).map(({ urls }) => urls);
    return { level: 10 * Math.log10(sum / span), peak, drift, press, variants, got };
  }, { play: play.toString(), music, file, gap, variant });
  await view.close();
  assert.ok(result.got.flat().every(url => url.endsWith('.' + form)), `${form}가 아닌 파일을 받았습니다`);
  assert.ok(touch ? result.got.every(urls => urls.length === 1) : result.got.some(urls => urls.length > 1), '기기에 맞는 변주 수가 아닙니다');
  return result;
};
try {
  for (const { device, ...kind } of devices) for (const music of [false, true]) {
    const levels = Object.fromEntries(await Promise.all(Object.entries(sounds).map(async ([name, play]) => {
      const gap = name.endsWith('연사') && !name.includes('C-RAM') && !name.includes('카쉬탄') ? gaps[name] ?? .08 : 0, one = variant => measure(kind, play, music, files[name], gap, variant);
      const first = await one(0), takes = [first];
      while (takes.length < first.variants) takes.push(await one(takes.length));
      return [name, { takes, level: 10 * Math.log10(takes.reduce((sum, { level }) => sum + 10 ** (level / 10), 0) / takes.length) }];
    })));
    const most = (takes, of) => Math.max(...takes.map(take => take[of]));
    console.log(`${device}, ${music ? '음악 중' : '음악 없음'}: ` + Object.entries(levels).map(([name, { takes, level }]) => `${name} ${level.toFixed(1)}dB(${takes.length > 1 ? `변주 ${takes.map(take => take.level).sort((a, b) => a - b).map(value => value.toFixed(1)).join(' ')}, ` : ''}최대 ${most(takes, 'peak').toFixed(2)}${files[name] ? `, 음색 차 ${most(takes, 'drift').toFixed(1)}dB, 눌림 ${most(takes, 'press').toFixed(1)}dB` : ''})`).join(' · '));
    const loudest = Math.max(...Object.entries(levels).filter(([name]) => !files[name]).map(([, { level }]) => level));
    for (const [name, peer] of Object.entries(peers)) assert.ok(levels[name].level >= levels[peer].level - 1, `${device}: ${name}음이 작습니다: ${levels[name].level.toFixed(1)}dB, ${peer} ${levels[peer].level.toFixed(1)}dB`);
    // 주포만 커지면 다른 무기와 전투기 소리가 묻힌다(2026-12-26 사용자 신고: 다른 소리가 거의 음소거 수준으로 작다).
    assert.ok(levels['주포 발사'].level <= loudest + 7, `${device}: 주포 발사음에 다른 소리가 묻힙니다: ${levels['주포 발사'].level.toFixed(1)}dB, 가장 큰 다른 소리 ${loudest.toFixed(1)}dB`);
    for (const name of Object.keys(files)) {
      const { takes, level } = levels[name], drift = most(takes, 'drift'), press = most(takes, 'press'), peak = most(takes, 'peak');
      if (!name.startsWith('호위전차')) assert.ok(level >= loudest + 3, `${device}: ${name}음이 작습니다: ${level.toFixed(1)}dB, 가장 큰 다른 소리 ${loudest.toFixed(1)}dB`);
      assert.ok(drift < 1, `${device}: ${name}음이 원래 파일과 다르게 들립니다: 음색 차 ${drift.toFixed(1)}dB`);
      assert.ok(press < .3, `${device}: ${name}음의 크기가 도중에 바뀝니다: ${press.toFixed(1)}dB`);
      assert.ok(peak < 1, `${device}: ${name}음이 넘칩니다: ${peak.toFixed(2)}`);
    }
  }
} finally {
  await browser.close();
  server.close();
}

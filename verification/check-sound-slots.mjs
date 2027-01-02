// 정본: [전투 효과음과 불길](../design/BATTLE-CANON.md#전투-효과음과-불길)
// 게임의 소리 코드를 화면과 스피커 없이 60프레임 간격으로 돌려 세 가지를 잰다.
// 1. 무기마다 5초를 쏘아 낸 발수, 난 소리 수, 도중에 잘린 소리 수. 2. 처음 끼운 다섯 문과 잔해로 여는 다섯 문을 주포와 함께 쏠 때의 같은 수.
// 3. 주포, 다섯 문, 호위전차 넷, 적 열셋, 폭발과 붕괴가 겹칠 때 합친 출력이 장치의 한계를 넘는 시간, 도중에 끊긴 수, 밀려난 소리. 데스크톱은 변주 순번 32벌로 잰다.
// 사용: npm run check:slots  ·  다른 사본과 견주기: npm run check:slots -- <저장소 사본의 절대 경로>  ·  표만 내기: 끝에 --table
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2), table = args.includes('--table'), other = args.find(arg => !arg.startsWith('--'));
const root = other ? pathToFileURL(other + '/') : new URL('../', import.meta.url);
const FRAME = 1 / 60, SHOOT = 5, BATTLE = 12;

// 무기의 재장전(초)은 화력관제의 값이다. 한 걸음마다 dt를 빼고 0이면 쏜다.
const guns = {
  '주포(세 발 일제사격)': { salvo: true }, '미사일포드(연달아 누름)': { pod: true },
  '중기관총': { reload: .16, call: ['playHmgShot'] }, '유탄발사기': { reload: .55, call: ['playAGLShot'] },
  'C-RAM': { reload: .058, call: ['playCramFire'] }, '카쉬탄': { reload: .11, call: ['playKashtanFire'], missile: 2.4 },
  '화염방사기': { reload: .052, call: ['playFlameBurst'] }, 'LOSAT': { reload: 6, call: ['playNamed', 'LosatShot'], also: ['playNamed', 'EndcapDrop'] },
  '6연장 로켓': { reload: .85, call: ['playMlrsShot'], ripple: 6 }, '30mm 쌍열 기관포': { reload: .24, call: ['playNamed', 'Autocannon30Shot'] },
  '토마호크': { reload: 14, call: ['playNamed', 'CruiseLaunch'], also: ['playNamed', 'EndcapDrop'] }, 'LOCAAS': { reload: 13, call: ['playNamed', 'CruiseLaunch'], also: ['playNamed', 'LocaasSplit'] }, 'HAROP': { reload: 16, call: ['playNamed', 'HaropLaunch'], also: ['playNamed', 'EndcapDrop'] },
  '120mm 박격포': { reload: 4.5, call: ['playNamed', 'Mortar120Shot'] }, '20mm 대공포': { reload: .075, call: ['playNamed', 'Flak20Shot'] },
};
const five = ['중기관총', '유탄발사기', 'C-RAM', '카쉬탄', '화염방사기'], later = ['LOSAT', '6연장 로켓', '30mm 쌍열 기관포', '120mm 박격포', '20mm 대공포'];
/** 내 주포와 내 무기의 소리. 적의 소리보다 나중에 빠져야 한다. */
const OWN = ['CannonBlast', 'MissileLaunch', 'HmgShot', 'AGLShot', 'FlameBurst', 'LosatShot', 'MlrsShot', 'Autocannon30Shot', 'Mortar120Shot', 'Flak20Shot', 'CruiseLaunch', 'HaropLaunch',
  'CramFire_start', 'CramFire_loop', 'CramFire_end', 'KashtanFire_start', 'KashtanFire_loop', 'KashtanFire_end'];

/** 한 무기가 `seconds` 동안 내는 호출을 [초, 함수, 인자…]로 적는다. */
function shoot({ reload, call, also, missile, ripple, salvo, pod }, seconds) {
  const events = [], frames = Math.round(seconds / FRAME);
  let wait = 0, next = 0, left = 4, recoil = [0, 0, 0], queue = [];
  for (let frame = 0; frame < frames; frame++) {
    const time = frame * FRAME;
    if (salvo) {
      recoil = recoil.map(value => Math.max(0, value - 2.1 * FRAME));
      if (!queue.length && recoil.every(value => value <= 0)) queue = [0, 1, 2].map(barrel => [time + barrel * .22, barrel]);
      while (queue.length && queue[0][0] <= time + 1e-9) {
        const [, barrel] = queue.shift();
        recoil[barrel] = 1;
        events.push([time, 'playCannonBlast', barrel], [time, 'playShellWhoosh', .08]);
      }
    } else if (pod) {
      left = Math.min(4, left + .36 * FRAME);
      wait = Math.max(0, wait - FRAME);
      if (left >= 1 && wait <= 0) { left--; wait = .14; events.push([time, 'playMissileLaunch']); }
    } else {
      wait = Math.max(0, wait - FRAME);
      next = Math.max(0, next - FRAME);
      if (wait > 0) continue;
      wait = reload;
      for (let i = 0; i < (ripple ?? 1); i++) events.push([time + i * .12, ...call]);
      if (also) events.push([time, ...also]);
      if (missile && next <= 0) { next = missile; events.push([time, 'playMissileLaunch']); }
    }
  }
  return events;
}

/** 가장 시끄러운 전투. 적 전차 여섯, 장갑차 넷, 헬기 셋의 사격 간격은 게임의 값이고 차례는 `seed`로 정해져 고치기 전과 후가 같다. */
function battle(names, seed) {
  let state = seed * 2654435761 >>> 0;
  const random = () => (state = Math.imul(state ^ state >>> 15, 2246822519) + 0x9e3779b9 >>> 0) / 2 ** 32;
  const at = { x: 0, y: 2, z: 0 }, events = names.flatMap(name => shoot(guns[name], BATTLE)), later = [];
  for (const [time, call] of events) {
    if (call === 'playCannonBlast') later.push([time + .8, 'playImpactExplosion', 1]);
    if (call === 'playAGLShot') later.push([time + .7, 'playImpactExplosion', .42]);
    if (call === 'playMissileLaunch') later.push([time + .9, 'playImpactExplosion', .55]);
    if (call === 'playHmgShot') later.push([time + .3, 'playBulletHit', random() < .5 ? 'metal' : 'concrete', at]);
  }
  for (let escort = 0; escort < 4; escort++) {
    for (let time = escort * .2; time < BATTLE; time += .916) later.push([time, 'playEscortCannon', at], [time + .8, 'playEscortImpact', at]);
    for (let time = escort * .04; time < BATTLE; time += .1667) later.push([time, 'playHmgShot', at]);
  }
  for (let time = .03; time < BATTLE; time += .0667) later.push([time, 'playCramFire', at]);
  const burst = (from, shots, gap, wait, vol) => { for (let time = random() * from; time < BATTLE; time += wait()) for (let i = 0; i < shots; i++) later.push([time + i * gap, 'playEnemyMG', vol]); };
  for (let i = 0; i < 6; i++) {
    for (let time = random() * 3; time < BATTLE; time += 3.5 + random() * 1.6) later.push([time, 'playEnemyCannon', .62], [time + .8, 'playImpactExplosion', .58]);
    burst(2, 5, .11, () => 2.95 + random() * 1.8, .4);
  }
  for (let i = 0; i < 4; i++) burst(2, 4, .15, () => 2.6 + random() * 1.4, .59);
  for (let i = 0; i < 3; i++) burst(2, 5, .1, () => 2.5 + random() * 1.5, .53);
  for (let i = 0; i < 7; i++) for (let time = random() * 5; time < BATTLE; time += 5.2 + random() * 2.4) later.push([time, 'playEnemyCannon', .32]);
  for (let time = .5; time < BATTLE; time += 2) later.push([time, 'playBuildingCollapse', random() < .5], [time + .3, 'playVehicleCrush', random() < .5], [time + .1, 'playImpactExplosion', 1.08]);
  for (let time = .1; time < BATTLE; time += .12) later.push([time, 'playBuildingChip'], [time + .05, 'playBulletWhiz', at], [time + .02, 'playArmorRicochet', false, at]);
  return events.concat(later.filter(([time]) => time < BATTLE));
}

const server = createServer((request, response) => {
  const path = new URL(request.url, 'http://localhost').pathname;
  if (path === '/') return response.writeHead(200, { 'Content-Type': 'text/html' }).end('<!doctype html><body>');
  try {
    const file = readFileSync(new URL(path.replace('/game-mode/audio/', '/game-mode/public/audio/').slice(1), root));
    response.writeHead(200, { 'Content-Type': /\.m?js$/.test(path) ? 'text/javascript' : 'application/octet-stream' }).end(file);
  } catch { response.writeHead(404).end(); }
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch({ args: ['--mute-audio'] });

/** 화면 안에서 `events`를 튼다. 시각은 소리 장치의 시계를 따르고, 타이머도 그 시계로 돈다. */
async function replay({ events, seconds, seed, salt }) {
  const FROM = 1, TAIL = 6, RATE = 48000, Offline = OfflineAudioContext, { resume, startRendering } = Offline.prototype;
  const real = setTimeout.bind(window), clock = performance.now.bind(performance);
  let state = seed + 1, context;
  Math.random = () => (state = state * 16807 % 2147483647) / 2147483647;
  window.AudioContext = function () {
    context = new Offline(2, RATE * (FROM + seconds + TAIL), RATE);
    Object.defineProperty(context, 'state', { get: () => 'running' });
    context.resume = async () => {};
    return context;
  };
  const { audio } = await import('/game-mode/src/audio/index.js');
  await audio.lib.loadManifest(); audio.init(); await audio.lib.prepareEffects(); audio._applyMix();
  const { lib, polyphony } = audio;
  // 변주 순번 `salt`가 있으면 소리마다 시작 변주를 따로 섞는다.
  const first = name => { let hash = 2166136261 ^ salt * 2654435761; for (const letter of name) hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619); return Math.imul(hash ^ hash >>> 15, 2246822519) >>> 0; };
  // 변주는 받은 차례대로 쌓인다. 길이로 세워 잴 때마다 같은 파일이 같은 차례에 나게 한다.
  for (const [name, list] of lib.buffers) { list.sort((a, b) => a.length - b.length || a.getChannelData(0)[4800] - b.getChannelData(0)[4800]); lib._turn?.set(name, (salt ? first(name) : seed) % list.length); }
  const now = () => context.currentTime * 1000, timers = new Map();
  let id = 1e6;
  performance.now = now;
  window.setTimeout = (run, ms = 0, ...rest) => { timers.set(++id, { at: now() + ms, run: () => run(...rest) }); return id; };
  window.clearTimeout = timer => { timers.delete(timer); };

  const voices = new Map(), wanted = {}, refused = {}, pushed = {}, nameOf = new Map([...polyphony.sounds].map(([name, sound]) => [sound, name]));
  const count = (box, name) => { box[name] = (box[name] ?? 0) + 1; };
  const { permit, started } = polyphony, { _release, _stopNow } = lib;
  let by = '', most = 0;
  polyphony.permit = (name, ...rest) => {
    const near = polyphony.skippedCooldown, sound = permit.call(polyphony, name, ...rest);
    count(wanted, name);
    if (!sound) count(refused, name + (polyphony.skippedCooldown > near ? ' 간격' : ' 자리'));
    return sound;
  };
  polyphony.started = (slot, sound, source, synth) => {
    voices.set(source, { name: nameOf.get(sound), at: sound.request, length: source.buffer.duration, loop: source.loop });
    started.call(polyphony, slot, sound, source, synth);
    most = Math.max(most, polyphony.slots.filter(slot => slot.source).length);
  };
  // 자리 관리자를 거치지 않고 울린 재생원. 같은 소리를 겹쳐 울리면 작은 소리는 넘는 시간으로 드러나지 않는다.
  let begun = 0;
  const { start } = AudioBufferSourceNode.prototype;
  AudioBufferSourceNode.prototype.start = function (...rest) { begun++; return start.apply(this, rest); };
  const cut = (source, hard) => {
    const voice = voices.get(source), played = context.currentTime - voice?.at;
    if (!voice || voice.loop || played >= voice.length - .005) return;
    if (hard && voice.cut === undefined) count(pushed, by + ' ← ' + voice.name + ' 바로 끊음');
    else if (!hard) count(pushed, by + ' ← ' + voice.name);
    voice.cut ??= Math.max(0, played);
  };
  lib._release = voice => { cut(voice.src, false); return _release.call(lib, voice); };
  lib._stopNow = source => { cut(source, true); return _stopNow.call(lib, source); };
  const { play, loop } = lib;
  lib.play = (name, options) => { by = options?.as ?? name; return play.call(lib, name, options); };
  lib.loop = (name, options) => { by = options?.as ?? name; return loop.call(lib, name, options); };

  const queue = events.map(([time, ...call]) => [time + FROM, ...call]).sort((a, b) => a[0] - b[0]);
  let spent = 0, worst = 0;
  const step = time => {
    const from = clock();
    for (const [key, timer] of [...timers]) if (timer.at <= now() + 1e-6 && timers.delete(key)) timer.run();
    while (queue.length && queue[0][0] <= time + 1e-9) { const [, call, ...rest] = queue.shift(); audio[call](...rest); }
    const took = clock() - from;
    spent += took; worst = Math.max(worst, took);
  };
  for (let frame = FROM * 60; frame < (FROM + seconds + TAIL) * 60 - 2; frame++) context.suspend(frame / 60).then(async () => {
    await new Promise(done => real(done, 0));
    step(context.currentTime);
    resume.call(context);
  });
  const whole = await startRendering.call(context);
  await new Promise(done => real(done, 30));
  const [left, right] = [whole.getChannelData(0), whole.getChannelData(1)];
  let over = 0, peak = 0;
  for (let i = 0; i < left.length; i++) { const value = Math.max(Math.abs(left[i]), Math.abs(right[i])); if (value > 1) over++; if (value > peak) peak = value; }
  // 쏘기 시작하고 0.2초 뒤부터 끝날 때까지 0.02초 칸의 크기. 연사하는 소리 사이의 빈틈을 센다.
  const cells = [], cell = RATE / 50;
  for (let i = (FROM + .2) * RATE; i < (FROM + seconds) * RATE; i += cell) { let sum = 0; for (let j = 0; j < cell; j++) sum += left[i + j] ** 2; cells.push(10 * Math.log10(sum / cell + 1e-12)); }
  const heard = {}, cuts = {};
  for (const voice of voices.values()) { count(heard, voice.name); if (voice.cut !== undefined) (cuts[voice.name] ??= []).push(+voice.cut.toFixed(2)); }
  let bytes = 0;
  for (const list of lib.buffers.values()) for (const buffer of list) bytes += buffer.length * buffer.numberOfChannels * 4;
  return { strayed: { count: begun - voices.size }, wanted, refused, heard, cuts, pushed, over: over / RATE * 1000, peak, cells, most, spent: spent / (seconds * 60), worst, megabytes: bytes / 1e6, slots: polyphony.slots.length, groups: Object.fromEntries(Object.entries(polyphony.groups).map(([name, { peak, limit }]) => [name, peak + '/' + limit])) };
}
async function measure(events, seconds, { touch, form = 'ogg' } = {}, seed = 1, salt = 0) {
  const view = await browser.newContext(touch ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : {});
  try {
    const page = await view.newPage();
    if (form === 'm4a') await page.addInitScript(() => { HTMLMediaElement.prototype.canPlayType = () => ''; });
    await page.goto(`http://127.0.0.1:${server.address().port}/`);
    return await page.evaluate(replay, { events, seconds, seed, salt });
  } finally { await view.close(); }
}
const devices = { '데스크톱 ogg': {}, '터치 기기 ogg': { touch: true }, '터치 기기 m4a': { touch: true, form: 'm4a' } };
const soundsOf = events => [...new Set(events.map(([, call, name]) => call === 'playNamed' ? name : call.slice(4)))].filter(name => !/Whoosh|Endcap/.test(name));
/** 거의 들리지 않는(가운데 크기보다 20dB 넘게 작은) 0.02초 칸이 이어진 가장 긴 시간(초). */
function silence(cells) {
  const middle = [...cells].sort((a, b) => a - b)[cells.length >> 1];
  let run = 0, longest = 0;
  for (const level of cells) longest = Math.max(longest, run = level < middle - 20 ? run + 1 : 0);
  return longest / 50;
}
const line = (result, name) => /Fire$/.test(name)
  ? `${name} 시작·반복·꼬리 ${['_start', '_loop', '_end'].map(part => result.heard[name + part] ?? 0).join('·')}`
  : `${name} ${result.heard[name] ?? 0}/${result.wanted[name] ?? 0}${result.cuts[name] ? ` 잘림 ${result.cuts[name].length}(${Math.min(...result.cuts[name])}초부터)` : ''}`;
/** 데스크톱은 변주가 여럿이라 어느 변주가 겹치느냐에 따라 넘는 시간이 달라진다. 순번 하나로는 판이 아니라 그 순번의 운을 재므로 순번 32벌로 잰다.
 *  상한은 7e8b62251을 같은 순번으로 잰 값(1435.4, 1396.2)에 10ms를 더한 값이다. 기준 판은 바꾸지 않는다. 직전 판을 기준으로 삼으면 고칠 때마다 10ms씩 늘 수 있다.
 *  2026-12-25까지의 상한은 순번 하나로 잰 1410과 1365였다. 7e8b62251도 처음 다섯 문에서 순번 16벌 중 12벌이 1410을 넘었다. 터치 기기는 소리마다 변주가 하나라 순번에 따라 달라지지 않는다. */
const salts = Array.from({ length: 32 }, (_, index) => 101 + index);
const most = { '데스크톱 ogg': { '처음 끼운 다섯 문': 1445.4, '잔해로 여는 다섯 문': 1406.2 }, '터치 기기 ogg': { '처음 끼운 다섯 문': 995, '잔해로 여는 다섯 문': 990 } };
/** 데스크톱에서 7e8b62251이 같은 32벌에서 도중에 끊은 수. 어느 하나라도 1% 넘게 늘면 떨어진다. */
const cutsBefore = {
  '처음 끼운 다섯 문': { CannonBlast: 0, ImpactExplosion_strong: 4608, ImpactExplosion_weak: 4110, BuildingCollapse_low: 0, BuildingCollapse_tall: 42 },
  '잔해로 여는 다섯 문': { CannonBlast: 0, ImpactExplosion_strong: 4608, ImpactExplosion_weak: 960, BuildingCollapse_low: 0, BuildingCollapse_tall: 17 },
};
const wrong = [], expect = (ok, text) => { if (!ok) wrong.push(text); };

try {
  for (const [device, kind] of Object.entries(devices)) {
    console.log('\n## ' + device);
    const alone = Object.entries(guns).map(([name, gun]) => [name, shoot(gun, SHOOT)]);
    const together = [['처음 끼운 다섯 문', five], ['처음 끼운 다섯 문과 주포', [...five, '주포(세 발 일제사격)']], ['잔해로 여는 다섯 문과 주포', [...later, '주포(세 발 일제사격)']]].map(([name, list]) => [name, list.flatMap(gun => shoot(guns[gun], SHOOT))]);
    const jobs = [...alone, ...together];
    while (jobs.length) for (const [name, events, result] of await Promise.all(jobs.splice(0, 5).map(async ([name, events]) => [name, events, await measure(events, SHOOT, kind)]))) {
      const names = soundsOf(events), quiet = guns[name]?.reload < .1 ? silence(result.cells) : 0;
      console.log(`${name}: ${names.map(sound => line(result, sound)).join(' · ')}${quiet ? ` · 가장 긴 빈틈 ${quiet.toFixed(2)}초` : ''} · 자리 ${result.most}`);
      for (const sound of names) if (/Fire$/.test(sound)) expect(result.heard[sound + '_loop'] >= 1, `${device} ${name}: ${sound} 반복음이 나지 않는다`);
      else if (sound !== 'FlameBurst') expect(result.heard[sound] === result.wanted[sound], `${device} ${name}: ${sound} ${result.wanted[sound]}발 가운데 ${result.heard[sound] ?? 0}발만 난다`);
      expect(!result.cuts.CannonBlast, `${device} ${name}: 주포 ${result.cuts.CannonBlast?.length}발의 울림이 도중에 잘린다`);
      expect(quiet < .04, `${device} ${name}: ${quiet.toFixed(2)}초 동안 거의 들리지 않는다`);
    }
  }
  for (const [device, kind] of Object.entries(devices).slice(0, 2)) for (const [name, list] of [['처음 끼운 다섯 문', five], ['잔해로 여는 다섯 문', later]]) {
    console.log(`\n## 가장 시끄러운 전투 ${BATTLE}초 · ${device} · 주포와 ${name}`);
    const rounds = kind.touch ? [0] : salts, jobs = rounds.flatMap(salt => [1, 2, 3, 4].map(seed => [seed, salt])), runs = [];
    while (jobs.length) runs.push(...await Promise.all(jobs.splice(0, 6).map(([seed, salt]) => measure(battle(['주포(세 발 일제사격)', ...list], seed), BATTLE, kind, seed, salt))));
    const each = rounds.map((_, round) => runs.slice(round * 4, round * 4 + 4).reduce((sum, run) => sum + run.over, 0) / 4);
    const mean = key => runs.reduce((sum, run) => sum + run[key], 0) / runs.length, sum = key => { const all = {}; for (const run of runs) for (const [name, value] of Object.entries(run[key])) all[name] = (all[name] ?? 0) + value; return all; };
    const heard = sum('heard'), wanted = sum('wanted'), pushed = sum('pushed'), refused = sum('refused');
    console.log(`한계를 넘은 시간 평균 ${mean('over').toFixed(1)}ms(자리를 세지 않은 소리 ${sum('strayed').count}번, 변주 순번 ${rounds.length}벌, ${Math.min(...each).toFixed(1)}~${Math.max(...each).toFixed(1)}ms) · 최고점 ${Math.max(...runs.map(run => run.peak)).toFixed(2)}`);
    console.log(`동시에 난 소리 최대 ${Math.max(...runs.map(run => run.most))}/${runs[0].slots} · 갈래 ${JSON.stringify(runs[0].groups)} · 한 걸음의 스크립트 ${mean('spent').toFixed(3)}ms, 가장 긴 걸음 ${mean('worst').toFixed(2)}ms · 풀어 둔 소리 ${runs[0].megabytes.toFixed(1)}MB`);
    console.log('난 소리/부른 소리: ' + Object.keys(wanted).map(name => `${name} ${heard[name] ?? 0}/${wanted[name]}`).join(' · '));
    console.log('자리가 없어 빠짐: ' + Object.entries(refused).filter(([name]) => name.endsWith('자리')).map(([name, value]) => `${name.split(' ')[0]} ${value}`).join(' · '));
    console.log('밀려난 소리: ' + Object.entries(pushed).sort((a, b) => b[1] - a[1]).map(([name, value]) => `${name} ${value}`).join(' · '));
    expect(mean('over') <= most[device][name], `${device} ${name}: 한계를 넘은 시간 ${mean('over').toFixed(1)}ms가 상한 ${most[device][name]}ms를 넘는다`);
    expect(!sum('strayed').count, `${device} ${name}: 자리를 세지 않고 울린 소리가 ${sum('strayed').count}번 있다`);
    if (!kind.touch) {
      const cut = sound => runs.reduce((sum, run) => sum + (run.cuts[sound]?.length ?? 0), 0);
      console.log('도중에 끊긴 수(기준 판): ' + Object.entries(cutsBefore[name]).map(([sound, before]) => `${sound} ${cut(sound)}(${before})`).join(' · '));
      for (const [sound, before] of Object.entries(cutsBefore[name])) expect(cut(sound) <= before * 1.01, `${device} ${name}: ${sound}이 도중에 끊긴 수가 ${before}에서 ${cut(sound)}로 1% 넘게 는다`);
    }
    for (const own of OWN) expect(own.startsWith('Flame') || !refused[own + ' 자리'], `${device} ${name}: ${own}이 자리가 없어 ${refused[own + ' 자리']}번 빠진다`);
    for (const [pair, value] of Object.entries(pushed)) { const [by, , gone] = pair.split(' '); expect(!OWN.includes(gone) || OWN.includes(by), `${device} ${name}: ${gone}이 ${by}에 ${value}번 밀려난다`); }
  }
} finally { await browser.close(); server.close(); }
console.log(wrong.length ? '\n실패 ' + wrong.length + '\n' + wrong.join('\n') : '\n통과');
if (!table) assert.equal(wrong.length, 0, '동시 재생 자리 검사 실패');

// 정본: [전투 효과음과 불길](../../design/BATTLE-CANON.md#전투-효과음과-불길)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { gameAudioContext } from '../../game-mode/src/audio/context.js';
import { HeavyTankAudio } from '../../game-mode/src/audio/synth.js';
import { EVERY_SHOT, SoundLibrary } from '../../game-mode/src/audio/library.js';

const { sounds } = JSON.parse(readFileSync(new URL('../../game-mode/public/audio/sounds.json', import.meta.url)));

const EVERY = ['CannonBlast', 'ImpactExplosion_strong'];

// 연결 시점과 실제 종료 알림 사이의 재생원을 제품 카운터와 독립적으로 센다.
function device() {
  const param = () => ({
    value: 1, cancelScheduledValues() {}, setTargetAtTime() {}, setValueAtTime() {},
    exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {},
  });
  const node = () => ({
    connect(next) { return next; }, disconnect() { this.disconnected = true; },
    gain: param(), frequency: param(), Q: param(), playbackRate: param(), pan: param(),
    threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(),
  });
  const playing = new Set();
  const source = () => {
    const s = Object.assign(node(), {
      stops: [], stop(t) { this.stops.push(t); if (!(t > ctx.currentTime)) playing.delete(this); },
      start(t) {
        if (ctx.fail) throw new Error('재생 실패');
        this.at = t;
        playing.add(this);
        ctx.peak = Math.max(ctx.peak, playing.size);
      },
      finish() { playing.delete(this); this.onended?.({ currentTarget: this }); },
    });
    ctx.sources.push(s);
    return s;
  };
  const ctx = {
    sampleRate: 2000, currentTime: 0, state: 'running', destination: node(),
    gains: 0, pans: 0, peak: 0, playing, sources: [],
    createBuffer: (_, n) => ({ getChannelData: () => new Float32Array(n) }),
    createConvolver: node, createBiquadFilter: node, createDynamicsCompressor: node,
    createWaveShaper: node, createBufferSource: source, createOscillator: source,
    createStereoPanner() { this.pans++; return node(); },
    createGain() { this.gains++; return node(); },
    finish() { for (const s of playing) s.finish(); },
  };
  return ctx;
}

function fixture(t) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'location');
  globalThis.location = { origin: 'https://example.invalid' };
  t.after(() => original ? Object.defineProperty(globalThis, 'location', original) : delete globalThis.location);
  const audio = new HeavyTankAudio(), ctx = device();
  Object.assign(audio, { ctx, master: ctx.destination, reverbSend: ctx.destination,
    blast: { input: ctx.destination, reverb: ctx.destination } });
  audio.polyphony.prepare(ctx);
  const lib = new SoundLibrary(audio);
  for (const [name, def] of Object.entries(sounds)) {
    lib.defs.set(name, def);
    lib.buffers.set(name, [{ duration: 4 }]);
  }
  return { audio, ctx, lib, read: () => audio.polyphony.snapshot() };
}

test('한 문서에서 탐색과 전투가 같은 재생 장치를 계속 쓴다', t => {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'window');
  let created = 0;
  globalThis.window = { webkitAudioContext: class { constructor() { created++; return device(); } } };
  t.after(() => before ? Object.defineProperty(globalThis, 'window', before) : delete globalThis.window);
  const ambient = gameAudioContext(), battle = new HeavyTankAudio();
  for (let i = 0; i < 100; i++) {
    battle.init();
    assert.equal(battle.ctx, ambient);
    assert.equal(gameAudioContext(), ambient);
  }
  assert.equal(created, 1);
});

test('효과음 전체를 재생하고 반복음을 포함해 같은 소리의 간격을 50ms 이상으로 유지한다', t => {
  const { lib, ctx, read } = fixture(t);
  for (const [name, def] of Object.entries(sounds)) {
    if (name === 'LoFiBGM') continue;
    const play = () => def.loop ? lib.loop(name) : lib.play(name);
    const before = ctx.sources.length;
    play();
    ctx.finish();
    ctx.currentTime += .049;
    play();
    assert.equal(ctx.sources.length, before + 1, name);
    ctx.currentTime += .001;
    play();
    assert.equal(ctx.sources.length, before + 2, name);
    ctx.finish();
  }
  const expected = Object.keys(sounds).filter(name => name !== 'LoFiBGM');
  assert.ok(expected.includes('SalvoRush') && expected.includes('SalvoBurst'));
  assert.ok(expected.includes('AS03Exit'));
  assert.equal(expected.length, 65);
  assert.equal(read().skippedCooldown, expected.length);
  assert.equal(read().played, 2 * expected.length);
  assert.equal(read().active, 0);
  assert.equal(ctx.gains, 68);
  assert.equal(ctx.pans, 68);
});

test('감쇠·예약·합성·반복을 모두 포함한다. 54개가 차면 순위가 낮은 소리는 재생원도 추가하지 않는다', t => {
  const { lib, ctx, audio, read } = fixture(t);
  const motor = lib.loop('Drive_slow');
  motor.stop(.25);
  lib.loop('Drive_fast');
  lib.loop('Drive_pivot');
  lib.loop('WaterWade');
  lib.play('ShellWhoosh', { delay: .4 });
  audio.playCannonBlast(0);
  assert.equal(read().active, 10);
  for (let i = 0; i < 2; i++) { ctx.currentTime += .05; lib.play('ImpactExplosion_strong'); }
  for (let i = 0; i < 30; i++) {
    ctx.currentTime += .05;
    for (const [name, def] of Object.entries(sounds)) if (!def.loop && !EVERY_SHOT.has(name)) lib.play(name);
  }
  const report = read();
  assert.equal(report.active, 54);
  assert.equal(report.peak, 54);
  assert.ok(ctx.peak <= 68);
  const { length } = ctx.sources;
  ctx.currentTime += .06;
  for (const [name, def] of Object.entries(sounds)) if (!def.loop && def.priority > 2) lib.play(name);
  assert.equal(ctx.sources.length, length);
  assert.ok(report.skippedLimit > 0);
  assert.equal(report.groups.drive.active, 3);
  assert.equal(report.groups.main.peak, 5);
  // 순항탄의 급강하음이 전체 54자리를 함께 써서 폭발 가족은 넷까지 찬다.
  assert.equal(report.groups.blast.peak, 4);
  for (const g of Object.values(report.groups)) assert.ok(g.peak <= g.limit);
  ctx.finish();
  assert.equal(read().active, 0);
  assert.ok(ctx.sources.every(src => src.disconnected));
});

test('합성 효과의 층을 중간에 자르지 않으며 층별로 끝나고 음량 채널을 반환한다', t => {
  const { audio, ctx, read, lib } = fixture(t);
  audio.playVehicleCrush(true);
  assert.equal(read().groups.debris.peak, 8);
  audio.playBuildingCollapse(true);
  assert.equal(ctx.playing.size, 8);
  ctx.finish();
  audio.playBuildingCollapse(true);
  assert.equal(ctx.playing.size, 6);
  ctx.finish();
  for (let i = 0; i < 40; i++) {
    ctx.currentTime += .051;
    if (i % 2) audio.playImpactExplosion(1);
    else lib.play('ImpactExplosion_strong');
    assert.equal(ctx.playing.size, i % 2 ? 3 : 1);
    audio.playImpactExplosion(1);
    assert.equal(ctx.playing.size, i % 2 ? 3 : 1);
    ctx.finish();
  }
  assert.equal(read().skippedCooldown, 40);
  assert.equal(read().active, 0);
  assert.equal(ctx.gains, 68);
  assert.equal(ctx.pans, 68);
});

test('이름별 상한 및 시작 실패와 늦은 종료 뒤에도 같은 채널의 새 소리를 유지한다', t => {
  const { lib, ctx, read } = fixture(t);
  ctx.fail = true;
  assert.throws(() => lib.play('EnemyCannon'), /재생 실패/);
  ctx.fail = false;
  assert.equal(read().active, 0);
  for (let i = 0; i < 5; i++) { lib.play('EnemyCannon'); ctx.currentTime += .05; }
  assert.equal(read().active, sounds.EnemyCannon.maxVoices);
  const delayed = ctx.sources[1].onended;
  ctx.finish();
  for (let i = 0; i < 24; i++) { lib.play('EnemyCannon'); ctx.currentTime += .05; ctx.finish(); }
  lib.play('EnemyCannon');
  delayed();
  assert.equal(ctx.playing.size, 1);
  assert.equal(read().active, 1);
  lib.stopEffects();
  assert.equal(read().active, 0);
  assert.equal(ctx.sources.at(-1).disconnected, true);
});

test('주포를 연사해도 앞 소리가 끝나기를 기다리지 않고 발사음과 착탄음을 한 발마다 낸다', t => {
  const { lib, ctx, read } = fixture(t);
  // 다른 소리로 자리를 모두 채운 난전에서 1.5초마다 세 발씩 쏜다. 앞 소리는 끝나지 않는다.
  for (let i = 0; i < 4; i++) {
    ctx.currentTime += .06;
    for (const [name, def] of Object.entries(sounds)) if (!EVERY.includes(name) && !def.loop) lib.play(name);
  }
  for (let shot = 1; shot <= 30; shot++) {
    ctx.currentTime += shot % 3 === 1 ? 1.34 : .08;
    for (const src of [...ctx.playing]) if (src.stops[0] <= ctx.currentTime) src.finish();
    for (const name of EVERY) {
      lib.play(name);
      assert.equal(read().sounds[name].played, shot, `${name} ${shot}번째`);
      assert.ok(read().sounds[name].active <= sounds[name].maxVoices);
    }
    assert.ok(read().active <= 54);
    assert.ok(ctx.playing.size <= 68);
    for (const g of Object.values(read().groups)) assert.ok(g.active >= 0 && g.active <= g.limit);
  }
  lib.stopEffects();
  ctx.finish();
  assert.equal(read().active, 0);
  for (const g of Object.values(read().groups)) assert.equal(g.active, 0);
});

test('작은 폭발음·미사일·붕괴음도 앞 소리가 남아 있어도 새로 낸다', t => {
  for (const name of [...EVERY_SHOT].filter(name => !EVERY.includes(name))) {
    const { lib, ctx, read } = fixture(t);
    // 다연장 로켓은 파일이 따로 없고 미사일 파일을 자기 이름과 여섯 자리로 낸다.
    const rocket = name === 'MlrsShot';
    const voices = rocket ? 6 : sounds[name].maxVoices;
    for (let shot = 1; shot <= 12; shot++) {
      ctx.currentTime += .4;
      for (const src of [...ctx.playing]) if (src.stops[0] <= ctx.currentTime) src.finish();
      if (shot % 3 === 1) for (const main of EVERY) lib.play(main);
      if (rocket) lib.play('MissileLaunch', { as: name, voices, priority: 1 });
      else lib.play(name);
      assert.equal(read().sounds[name].played, shot, `${name} ${shot}번째`);
      assert.ok(read().sounds[name].active <= voices);
    }
  }
});

test('음량 이동 중에는 즉시 적용하고 조작 확정 시에만 한 번 저장한다', async t => {
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), writes = [];
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem() { return null; }, setItem(k, v) { writes.push(JSON.parse(v)); },
  } });
  t.after(() => storage ? Object.defineProperty(globalThis, 'localStorage', storage) : delete globalThis.localStorage);
  const sound = await import('../../game-mode/src/audio/mix.js?drag');
  for (let n = 1; n < 97; n++) sound.setVolume('music', n / 100, false);
  assert.equal(sound.soundLevel('music'), .96);
  assert.equal(writes.length, 0);
  sound.setVolume('music', .96);
  sound.setVolume('music', .96);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].music, .96);
});

test('모든 전투 합성음은 실제 층 수를 예약하고 같은 시각에 다시 만들지 않는다', t => {
  const { audio, ctx, read } = fixture(t);
  const effects = [
    ['playCannonBlast', 5, 0], ['playShellWhoosh', 1], ['playImpactExplosion', 3],
    ['playCasingPing', 3, true], ['playAGLShot', 2], ['playFlameBurst', 2], ['playAutocannonShot', 2],
    ['playGatlingShot', 2], ['playMissileLaunch', 1], ['playHatchSound', 2],
    ['playVehicleCrush', 8], ['playBuildingChip', 1], ['playBuildingCollapse', 4],
    ['playBuildingCollapse', 6, true], ['playEnemyCannon', 2], ['playEnemyMG', 1],
    ['playArmorRicochet', 1], ['playJetFlyby', 2], ['playBombWhistle', 1], ['ensureDriveAudio', 2],
  ];
  for (const [name, count, arg] of effects) {
    ctx.currentTime += .1;
    audio[name](arg);
    audio[name](arg);
    assert.equal(read().active, count, name);
    assert.equal(ctx.playing.size, count, name);
    ctx.finish();
    assert.equal(read().active, 0);
  }
  assert.equal(ctx.gains, 68);
  assert.equal(ctx.pans, 68);
});

test('난전에서도 주포 첫 발을 위한 자리를 남기며 중단 시에는 예약을 정리한다', t => {
  const { lib, ctx, audio, read } = fixture(t);
  for (let i = 0; i < 4; i++) {
    ctx.currentTime += .06;
    for (const [name, def] of Object.entries(sounds)) {
      if (name !== 'CannonBlast' && !def.loop) lib.play(name);
    }
  }
  assert.equal(read().active, 53);
  lib.play('CannonBlast');
  assert.equal(read().active, 54);
  assert.equal(read().sounds.CannonBlast.active, 1);
  lib.stopEffects();
  ctx.finish();
  assert.equal(read().active, 0);
  audio.playJetFlyby();
  audio.polyphony.stopSynth();
  audio.polyphony.stopSynth();
  assert.equal(read().active, 0);
  assert.ok(ctx.sources.every(s => s.disconnected));
});

test('호위전차 네 대가 함께 쏘아도 우리 전차 주포의 울림과 다음 발이 남는다', t => {
  const { lib, ctx, read } = fixture(t);
  const own = [];
  for (let i = 0; i < 3; i++) { ctx.currentTime += .22; lib.play('CannonBlast'); own.push(ctx.sources.at(-1)); }
  for (let i = 0; i < 4; i++) { ctx.currentTime += .06; lib.play('CannonBlast', { as: 'EscortCannon' }); lib.play('ImpactExplosion_strong', { as: 'EscortImpact' }); }
  assert.ok(own.every(source => !source.stops.length));
  assert.equal(read().sounds.CannonBlast.played, 3);
  assert.equal(read().groups.main.active, 3);
  assert.ok(read().groups.ally.peak <= read().groups.ally.limit);
  // 호위전차가 쏜 바로 뒤에도 우리 주포는 50ms를 기다리지 않는다.
  ctx.currentTime += .01;
  lib.play('CannonBlast');
  assert.equal(read().sounds.CannonBlast.played, 4);
  ctx.finish();
  assert.equal(read().active, 0);
});

test('우리 전차와 호위전차의 연사 반복음은 이름을 따로 세어 함께 난다', t => {
  const { lib, ctx, read } = fixture(t);
  for (const name of ['CramFire', 'KashtanFire']) {
    ctx.currentTime += .1;
    assert.ok(lib.loop(name + '_loop'));
    assert.ok(lib.loop(name + '_loop', { as: 'Escort' + name + '_loop' }));
    assert.equal(lib.loop(name + '_loop', { as: 'Escort' + name + '_loop' }), null);
  }
  assert.deepEqual([read().groups.gun.active, read().groups.allyGun.active], [2, 2]);
});

test('호위전차 네 대가 기관총 다섯 문을 함께 쏘아도 우리 기관총과 유탄은 한 발도 빠지지 않는다', t => {
  const { lib, ctx, read } = fixture(t);
  const LONG = .62, STEP = 1 / 60, ends = new Map();
  for (const [name, gap] of [['HmgShot', .16], ['AGLShot', .5]]) {
    const escort = Array.from({ length: 5 }, (_, i) => i * .031), before = read().sounds[name]?.played ?? 0;
    let own = 0, shots = 0;
    const from = ctx.currentTime;
    for (let time = 0; time < 20; time += STEP) {
      ctx.currentTime = from + time;
      for (const source of [...ctx.playing]) {
        if (!ends.has(source)) ends.set(source, source.at + LONG);
        if (ends.get(source) <= ctx.currentTime) source.finish();
      }
      // 호위 총이 먼저 쏘고 우리 총이 바로 뒤에 쏘는 차례가 가장 불리하다.
      escort.forEach((next, i) => { if (time >= next) { escort[i] = next + gap; lib.play(name, { as: 'Escort' + name, priority: 5 }); } });
      if (time >= own) { own += gap; shots++; lib.play(name); }
    }
    assert.equal(read().sounds[name].played - before, shots, name);
    assert.ok(read().sounds['Escort' + name].played > 0, name);
    ctx.finish();
  }
  const { allyGun } = read().groups;
  assert.ok(allyGun.peak <= allyGun.limit);
  // 호위 총의 자리는 우리와 적의 소리에 쓰는 47자리 밖에 있다.
  assert.equal(read().limit, 47 + allyGun.limit);
});

test('주포를 쉬지 않고 쏘아도 앞 발의 울림을 끝까지 낸다', t => {
  const { lib, ctx, read } = fixture(t);
  const LONG = 3.36, ends = new Map(), shots = [];
  // 세 발이 0.22초 간격으로 나가고 0.933초마다 되풀이된다. 가장 긴 발사음은 3.36초다.
  for (let salvo = 0; salvo < 8; salvo++) for (let barrel = 0; barrel < 3; barrel++) {
    ctx.currentTime = 10 + salvo * .933 + barrel * .22;
    for (const source of [...ctx.playing]) if (ends.get(source) <= ctx.currentTime) source.finish();
    lib.play('CannonBlast');
    shots.push(ctx.sources.at(-1));
    ends.set(shots.at(-1), ctx.currentTime + LONG);
  }
  assert.equal(read().sounds.CannonBlast.played, 24);
  assert.ok(shots.every(source => !source.stops.length), '앞 발의 꼬리를 줄이지 않는다');
});

test('적의 소리로 자리가 모두 차도 내 무기는 한 발도 빠지지 않고, 밀려난 소리는 0.12초 동안 잦아든다', t => {
  const { lib, ctx, read } = fixture(t);
  const own = { HmgShot: [.16, .64], AGLShot: [.55, 1.15], FlameBurst: [.0667, .4], MissileLaunch: [2.4, 2.06], LosatShot: [6, .92], Mortar120Shot: [4.5, .65] };
  const enemy = ['EnemyMG', 'EnemyCannon', 'BulletWhiz', 'BulletHit_metal', 'BulletHit_concrete', 'BulletHit_ground', 'VehicleCrush_small', 'BuildingChip', 'JetFlyby', 'BombWhistle', 'FlakBurst', 'WaterExit'];
  const next = {}, fired = {}, ends = new Map(), mine = new Set(), start = ctx.currentTime;
  const play = (name, long, options) => {
    const before = ctx.sources.length;
    lib.play(name, options);
    if (ctx.sources.length > before) ends.set(ctx.sources.at(-1), ctx.currentTime + long);
    return ctx.sources.length > before && ctx.sources.at(-1);
  };
  for (let frame = 0; frame < 600; frame++) {
    const time = frame / 60;
    ctx.currentTime = start + time;
    for (const source of [...ctx.playing]) if (Math.min(ends.get(source), source.stops[0] ?? Infinity) <= ctx.currentTime) source.finish();
    for (const name of enemy) play(name, 3);
    play('HmgShot', 3, { as: 'EscortHmgShot', priority: 5 });
    play('CannonBlast', 3, { as: 'EscortCannon' });
    for (const [name, [gap, long]] of Object.entries(own)) if (time >= (next[name] ?? 1)) {
      next[name] = (next[name] ?? 1) + gap;
      fired[name] = (fired[name] ?? 0) + 1;
      mine.add(play(name, long));
    }
  }
  for (const [name, shots] of Object.entries(fired)) assert.equal(read().sounds[name].played, shots, name);
  assert.ok([...mine].every(source => !source.stops.length), '내 무기의 소리를 다른 소리가 밀어내지 않는다');
  const pushed = ctx.sources.filter(source => source.stops.length);
  assert.ok(pushed.length > 0);
  for (const source of pushed) assert.ok(source.stops[0] > source.at + .1, '바로 끊지 않는다');
  assert.ok(read().peak <= read().limit);
});

test('내 연사 반복음은 적의 기관총이 자리를 채워도 첫 요청에 걸린다', t => {
  const { lib, ctx } = fixture(t);
  for (let i = 0; i < 40; i++) { ctx.currentTime += .06; for (const name of ['EnemyMG', 'JetStrafe', 'BulletWhiz', 'BulletHit_metal', 'BuildingChip', 'EnemyCannon', 'JetFlyby', 'FlakBurst', 'WaterExit']) lib.play(name); }
  assert.ok(lib.loop('CramFire_loop'));
  assert.ok(lib.loop('KashtanFire_loop'));
});

test('밀려난 소리가 여분 자리를 넘겨 쌓여도 새 소리가 오류를 내지 않는다', t => {
  const { lib, ctx, audio, read } = fixture(t);
  const small = Object.keys(sounds).filter(name => sounds[name].priority > 1 && !sounds[name].loop);
  for (let i = 0; i < 8; i++) { ctx.currentTime += .06; for (const name of small) lib.play(name); }
  // 종료 알림이 늦은 채 주포와 총이 자리를 계속 만든다.
  for (let i = 0; i < 40; i++) { ctx.currentTime += .051; for (const name of ['CannonBlast', 'ImpactExplosion_strong', 'HmgShot', 'Flak20Shot', 'ImpactExplosion_weak', 'BuildingCollapse_tall']) lib.play(name); }
  for (const source of [...ctx.playing].filter(source => !source.stops.length).slice(0, 20)) {
    source.finish();
    ctx.currentTime += .06;
    for (const name of small) lib.play(name);
    audio.playVehicleCrush(true);
  }
  assert.ok(read().active <= read().limit);
  assert.ok(ctx.playing.size <= audio.polyphony.slots.length);
  lib.stopEffects();
  audio.polyphony.stopSynth();
  assert.equal(read().active, 0);
  assert.equal(ctx.playing.size, 0);
});

test('같은 파일을 쓰는 호위전차의 포성은 주포의 열두 자리가 아니라 자기 상한을 따른다', t => {
  const { lib, ctx, read } = fixture(t);
  for (let i = 0; i < 10; i++) { ctx.currentTime += .06; lib.play('CannonBlast', { as: 'EscortCannon', voices: 3 }); lib.play('CannonBlast'); }
  assert.equal(read().sounds.EscortCannon.peak, 3);
  assert.equal(read().sounds.CannonBlast.peak, 10);
});

test('정밀공습 퇴장음은 한 자리만 예약하고 닫은 장치에 소리를 남기지 않는다', t => {
  const { lib, ctx, audio } = fixture(t);
  const sound = sounds.AS03Exit;
  assert.deepEqual([sound.gain, sound.maxVoices, sound.loop], [.42, 1, null]);
  for (const file of Object.values(sound.files[0])) {
    assert.ok(readFileSync(new URL('../../game-mode/public/audio/' + file, import.meta.url)).length > 0);
  }
  ctx.currentTime = 2;
  for (let i = 0; i < 2; i++) lib.play('AS03Exit', { delay: .18 });
  assert.equal(ctx.sources.length, 1);
  assert.equal(ctx.sources[0].at, 2.18);
  assert.equal(audio.polyphony.active, 1);
  ctx.finish();
  assert.equal(audio.polyphony.active, 0);
});

test('6연장 로켓은 0.12초 간격의 여섯 발이 앞 발을 자르지 않고 함께 울린다', t => {
  const { lib, ctx, read } = fixture(t);
  for (let shot = 0; shot < 6; shot++) { ctx.currentTime += .12; lib.play('MissileLaunch', { as: 'MlrsShot', voices: 6, priority: 1 }); }
  assert.equal(read().sounds.MlrsShot.peak, 6);
  assert.ok(ctx.sources.every(source => !source.stops.length));
});

const CUES = ['RadioSquelch_open', 'RadioSquelch_close', 'EscortCramFire_start', 'EscortCramFire_end', 'EscortKashtanFire_start', 'EscortKashtanFire_end'];
const cue = (lib, name) => name.startsWith('Escort') ? lib.play(name.slice(6), { as: name, priority: 5 }) : lib.play(name);

test('전체 54자리가 차도 무전과 호위전차의 연사 시작·끝음은 예약 자리에서 난다', t => {
  const { lib, ctx, read } = fixture(t);
  for (let i = 0; i < 4; i++) {
    ctx.currentTime += .06;
    for (const [name, def] of Object.entries(sounds)) if (!def.loop && !name.startsWith('RadioSquelch')) lib.play(name);
  }
  assert.equal(read().active, 54);
  const cut = () => ctx.sources.filter(source => source.stops.length).length, before = cut();
  for (const name of CUES) { ctx.currentTime += .06; cue(lib, name); assert.equal(read().sounds[name]?.played, 1, name); }
  // 예약 자리는 전체 54자리에 넣지 않는다.
  assert.equal(read().active, 54);
  assert.deepEqual([read().groups.radio.active, read().groups.allyCue.active], [2, 4]);
  assert.equal(cut(), before, '예약 자리의 소리는 다른 소리를 자르지 않는다');
  lib.stopEffects();
  assert.equal(read().active, 0);
  for (const group of Object.values(read().groups)) assert.equal(group.active, 0);
});

test('호위전차의 연사 시작음은 우리 연사 시작음 10ms 뒤에도 난다', t => {
  const { lib, ctx, read } = fixture(t);
  for (const name of ['CramFire_start', 'KashtanFire_start']) {
    ctx.currentTime += .1;
    lib.play(name);
    ctx.currentTime += .01;
    lib.play(name, { as: 'Escort' + name, priority: 5 });
    assert.deepEqual([read().sounds[name].played, read().sounds['Escort' + name].played], [1, 1], name);
  }
});

test('전체 자리가 찬 뒤 내 무기가 자리를 만들 때 예약 자리의 소리는 밀어내지 않는다', t => {
  const { lib, ctx, read } = fixture(t);
  for (const name of CUES) cue(lib, name);
  const cues = [...ctx.sources];
  assert.equal(cues.length, CUES.length);
  for (let i = 0; i < 4; i++) {
    ctx.currentTime += .06;
    for (const [name, def] of Object.entries(sounds)) if (!def.loop && def.priority > 1 && !name.startsWith('RadioSquelch')) lib.play(name);
  }
  for (let i = 0; i < 12; i++) { ctx.currentTime += .06; lib.play('CannonBlast'); lib.play('ImpactExplosion_strong'); }
  assert.ok(ctx.sources.some(source => source.stops.length), '다른 소리는 밀려난다');
  assert.ok(cues.every(source => !source.stops.length));
  assert.ok(read().active <= 54);
});

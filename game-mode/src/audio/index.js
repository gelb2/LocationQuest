// 정본: [전투 효과음과 불길](../../../design/BATTLE-CANON.md#전투-효과음과-불길)
// 소리 진입점. 원본 합성음(HeavyTankAudio)을 그대로 두고, 같은 이름의 소리 파일이 있으면 파일을 쓴다.
// 소리 이름은 원본 함수 이름에서 play 를 뺀 것이다(CannonBlast, ShellWhoosh, ImpactExplosion …). 파일 형식은 audio/README.md.
import { HeavyTankAudio } from './synth.js';
import { SoundLibrary } from './library.js';
import { mix, mixChanges, setMute, setVolume, soundLevel } from './mix.js';

// 압축기 뒤에서 줄여야 곡을 틀었을 때도 정한 크기 비율이 나온다.
const UNDER_MUSIC = 0.2;
const BLAST_UNDER_MUSIC = 1;
const BLAST_PEAK = .4;
// 주포 발사음과 착탄음은 힘이 250Hz 아래에 몰려 있어 작은 스피커에서 C-RAM 연사의 22% 크기로 났다.
// 250Hz 위를 따로 뽑아 다른 소리의 압축기를 거치지 않고 낸다.
const CRACK_HZ = 250, CRACK_DRIVE = 40, CRACK = .75, CRACK_UNDER_MUSIC = .38;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// 같은 소리를 갱신할 때마다 타이머를 만들지 않고 마지막 요청 시각만 바꾼다.
function watchQuiet(sound, delay, finish) {
  const check = () => {
    if (timer !== sound.quiet) return;
    const left = delay - (performance.now() - sound.lastAudio);
    if (left > 0) timer = sound.quiet = setTimeout(check, Math.ceil(left));
    else { sound.quiet = undefined; finish(); }
  };
  let timer = sound.quiet = setTimeout(check, delay);
}

function cancelQuiet(sound) {
  clearTimeout(sound.quiet);
  sound.quiet = undefined;
}

class GameAudio extends HeavyTankAudio {
  constructor() {
    super();
    this.lib = new SoundLibrary(this);
    this.fileDrive = null;
    this.fileBgm = null;
    this._bursts = {};
    this._passes = new Set();
    this._demoTimers = new Set();
    this._hidden = document.hidden;
    this._hitAt = {};
    this._casings = [];
    this.musicBus = null;
    this._forceSynth = false;
    this.mix = mix;
  }

  get underMusic() { return soundLevel('music') > 0 && Boolean(this.playerPlaying || this.fileBgm || this.bgmOn); }
  get _crackLevel() { return soundLevel('sfx') * (this.underMusic ? CRACK_UNDER_MUSIC : CRACK); }
  get _effectsActive() { return !this._hidden && this.modeGain !== 0; }
  get _canPlay() { return this._effectsActive && this.ctx?.state === 'running'; }

  _cancelTimers() {
    clearTimeout(this._fadeOut);
    this._fadeOut = undefined;
    clearTimeout(this._driveDemo);
    for (const timer of this._demoTimers) clearTimeout(timer);
    this._demoTimers.clear();
    for (const burst of Object.values(this._bursts)) {
      clearTimeout(burst.wait);
      cancelQuiet(burst);
    }
    for (const pass of this._passes) cancelQuiet(pass);
  }

  _stopSynthDrive() {
    if (!this.driveNodes) return;
    this.driveNodes.engSrc.stop();
    this.driveNodes.trkSrc.stop();
    this.polyphony.finishSynth(this.driveNodes.engSrc);
    this.polyphony.finishSynth(this.driveNodes.trkSrc);
    this.driveNodes.engLP.disconnect();
    this.driveNodes.trkBP.disconnect();
    this.driveNodes = null;
  }

  _stopDrive() {
    if (this.fileDrive) {
      for (const loop of Object.values(this.fileDrive)) loop?.stop(0);
      this.fileDrive = null;
    }
    this._stopSynthDrive();
  }

  // 음악은 탐색과 전투가 공유한다. 전투의 반복음과 짧은 효과음만 걷는다.
  _stopEffects() {
    this._fadeOut = undefined;
    this._hitAt = {};
    this._casings.length = 0;
    this._stopDrive();
    for (const burst of Object.values(this._bursts)) burst.loop?.stop(0);
    this._bursts = {};
    for (const pass of this._passes) { pass.loop?.stop(0); pass.loop = null; }
    this._passes.clear();
    this.lib.stopEffects();
    this.polyphony.stopSynth();
    this.polyphony.resetCooldown();
  }

  /** 전투를 멈출 때 주행음·연사음·효과음을 걷는다. 음악은 이어지고, 다음 걸음이 필요한 소리를 다시 건다. */
  holdEffects() {
    this._cancelTimers();
    this._stopEffects();
  }

  visibility(hidden) {
    if (this._hidden === hidden) return;
    this._hidden = hidden;
    if (hidden) {
      this._cancelTimers();
      this._stopEffects();
      this.ctx?.suspend?.();
    } else if (this.ctx) {
      this.ctx.resume?.();
      if (this.ctx.state !== 'running') listenForUnlock();
    }
  }

  fadeMode(on, seconds) {
    this.modeGain = on ? 1 : 0;
    if (!on) {
      this._cancelTimers();
      // 출력이 사라질 때까지 기존 소리는 그대로 줄이되, 새 소리는 예약하지 않는다.
      if (seconds > 0 && !this._hidden && this.outlet) this._fadeOut = setTimeout(() => this._stopEffects(), seconds * 1000);
      else this._stopEffects();
    } else if (this._fadeOut !== undefined) {
      this._cancelTimers();
      this._stopEffects();
    }
    if (!this.outlet) return;
    const { currentTime } = this.ctx;
    for (const [bus, level] of [[this.outlet, this.underMusic ? UNDER_MUSIC : 1], [this.blast.outlet, this.underMusic ? BLAST_UNDER_MUSIC : 0], [this.crack, this._crackLevel]]) {
      const { gain } = bus;
      gain.cancelScheduledValues(currentTime);
      gain.setValueAtTime(gain.value, currentTime);
      gain.linearRampToValueAtTime(this.modeGain * level, currentTime + seconds);
    }
  }
  /** 원본 합성음 모선(master)은 효과음 크기, musicBus 는 음악 크기를 맡는다. */
  init() {
    if (this._hidden && this.ctx) return;
    super.init();
    if (this.ctx && !this.musicBus) {
      // 포성 피크에 여유를 둬 음악과 동시에 울려도 출력이 넘치지 않게 한다.
      this.blastLimiter = this.ctx.createWaveShaper();
      const knee = .28, headroom = BLAST_PEAK - knee;
      this.blastLimiter.curve = Float32Array.from({ length: 2049 }, (_, i) => {
        const sample = i / 1024 - 1, excess = Math.abs(sample) - knee;
        return excess > 0 ? Math.sign(sample) * (knee + headroom * Math.tanh(excess / headroom)) : sample;
      });
      // 겹친 소리의 합이 1을 넘지 않게 마지막에 한 번 더 부드럽게 제한한다. 곡선은 ±2까지 받는다.
      this.exit = this.ctx.createGain();
      this.exit.gain.value = .5;
      const guard = this.ctx.createWaveShaper();
      guard.curve = Float32Array.from({ length: 4097 }, (_, i) => {
        const sample = i / 1024 - 2, excess = Math.abs(sample) - .8;
        return excess > 0 ? Math.sign(sample) * (.8 + .17 * Math.tanh(excess / .17)) : sample;
      });
      this.exit.connect(guard).connect(this.ctx.destination);
      this.outlet.disconnect(this.ctx.destination);
      this.outlet.connect(this.exit);
      this.blast.outlet.disconnect(this.ctx.destination);
      this.blast.outlet.connect(this.blastLimiter).connect(this.exit);
      this.mainGun = this.ctx.createGain();
      this.mainGun.connect(this.blast.input);
      let crack = this.mainGun;
      for (const q of [.54, 1.31]) {
        const cut = this.ctx.createBiquadFilter();
        cut.type = 'highpass'; cut.frequency.value = CRACK_HZ; cut.Q.value = 20 * Math.log10(q);
        crack = crack.connect(cut);
      }
      const drive = this.ctx.createGain(), round = this.ctx.createWaveShaper();
      drive.gain.value = 0;
      this.crackDrive = drive.gain;
      round.curve = Float32Array.from({ length: 4097 }, (_, i) => Math.tanh((i / 2048 - 1) * 4));
      this.crack = this.ctx.createGain();
      this.crack.gain.value = 0;
      crack.connect(drive).connect(round).connect(this.crack).connect(this.exit);
      this.musicBus = this.ctx.createGain();
      this.musicBus.connect(this.ctx.destination);
      // 통화 등으로 화면이 보이는 동안에도 오디오 시계가 멈출 수 있다.
      this.ctx.addEventListener?.('statechange', () => {
        if (this._hidden || this.ctx.state === 'running') return;
        this._cancelTimers();
        this._stopEffects();
        if (this.ctx.state !== 'closed') listenForUnlock();
      });
      this._applyMix();
      // 소리 파일은 첫 클릭을 기다리지 않고 로딩 중에 푼다. 늦으면 첫 몇 초 동안 원본 합성음이 대신 난다.
      this.lib.decodeAll();
      if (this._hidden) this.ctx.suspend?.();
    }
  }
  _applyMix() {
    if (!this.ctx) return;
    const level = 0.94 * soundLevel('sfx'), now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(level, now, 0.05);
    this.blast.input.gain.setTargetAtTime(level, now, 0.05);
    if (this.modeGain !== 0) {
      this.outlet.gain.setTargetAtTime(this.underMusic ? UNDER_MUSIC : 1, now, 0.15);
      this.blast.outlet.gain.setTargetAtTime(this.underMusic ? BLAST_UNDER_MUSIC : 0, now, 0.15);
      this.crack.gain.setTargetAtTime(this._crackLevel, now, 0.05);
    }
    this.blastToEffects.gain.setTargetAtTime(this.underMusic ? 0 : 1, now, 0.15);
    this.musicBus.gain.value = soundLevel('music');
  }
  /** kind: 'music' | 'sfx'. 0~1. */
  setVolume = setVolume;
  setMute = setMute;
  /** 듣는 카메라. 위치와 좌우를 소리 파일의 거리·방향 계산에 쓴다. */
  attach(camera) { this.lib.listener = camera; }

  /** 첫 터치·키·클릭에서 부른다(iOS 는 사용자 동작 안에서만 소리를 켠다). */
  unlock() {
    if (!this.musicBus) this.init();
    if (!this._hidden && (this.ctx?.state === 'suspended' || this.ctx?.state === 'interrupted')) this.ctx.resume();
    this.lib.decodeAll();
  }

  _file(name, opts) {
    if (!this.ctx && this._effectsActive) this.init();
    // 장치가 멈춘 동안에는 해독한 파일도 대체 합성음도 예약하지 않는다.
    return !this._canPlay || (!this._forceSynth && this.lib.play(name, opts));
  }

  /** 첫 0.3초를 세게 내고 빠르게 줄인다. 그대로 두면 꼬리까지 커져 터지는 소리가 이어지는 굉음이 된다. */
  _crackNow() {
    if (!this._canPlay || !this.crackDrive) return;
    const { currentTime } = this.ctx, full = CRACK_DRIVE / 4;
    this.crackDrive.cancelScheduledValues(currentTime);
    this.crackDrive.setValueAtTime(full, currentTime);
    this.crackDrive.setTargetAtTime(full * .06, currentTime + .3, .35);
  }
  playCannonBlast(i = 0, at) { this._crackNow(); if (!this._file('CannonBlast', { at, bus: this.mainGun })) super.playCannonBlast(i); }
  playShellWhoosh(delaySec = 0.08, at) { if (!this._file('ShellWhoosh', { at, delay: delaySec })) super.playShellWhoosh(delaySec); }
  playImpactExplosion(intensity = 1.0, at) {
    const weak = intensity < 1.0;
    const gain = clamp(intensity / (weak ? 0.6 : 1.4), 0.5, 1.5);
    if (!weak) this._crackNow();
    if (!this._file(weak ? 'ImpactExplosion_weak' : 'ImpactExplosion_strong', { at, gain, bus: weak ? this.blast?.input : this.mainGun })) super.playImpactExplosion(intensity);
  }
  playAGLShot(at) { if (!this._file('AGLShot', { at })) super.playAGLShot(); }
  playFlameBurst(at) { if (!this._file('FlameBurst', { at })) super.playFlameBurst(); }
  playAutocannonShot(at) { if (!this._file('AutocannonShot', { at })) super.playAutocannonShot(); }
  playGatlingShot(at) { if (!this._file('GatlingShot', { at })) super.playGatlingShot(); }
  playHmgShot(at) { if (!this._file('HmgShot', { at })) this.playAutocannonShot(at); }
  /** 연사 무기. 한 발마다 부른다: 첫 발에 시작음, 0.14초 뒤부터 반복음, 0.35초 동안 다음 발이 없으면 꼬리음. 파일이 없으면 원본처럼 한 발씩 낸다. */
  playBurst(name) {
    if (!this._canPlay) return;
    if (this._forceSynth || !this.lib.has(name + '_loop')) { this.playGatlingShot(); return; }
    let burst = this._bursts[name];
    if (!burst) {
      burst = this._bursts[name] = {};
      this._file(name + '_start');
      burst.wait = setTimeout(() => {
        if (this._canPlay && this._bursts[name] === burst)
          burst.loop = this.lib.loop(name + '_loop', { fadeIn: 0.008, fadeOut: 0.013 });
      }, 140);
      watchQuiet(burst, 350, () => {
        clearTimeout(burst.wait);
        burst.loop?.stop();
        delete this._bursts[name];
        this._file(name + '_end');
      });
    }
    burst.lastAudio = performance.now();
  }
  playKashtanFire() { this.playBurst('KashtanFire'); }
  playCramFire() { this.playBurst('CramFire'); }
  /** 탄환이 맞는 소리. what: concrete | metal | ground. 한꺼번에 쏟아지는 탄은 종류마다 0.05초에 한 번만 낸다. 파일이 없으면 false. */
  playBulletHit(what, at) { return this._spaced('BulletHit_' + what, at, 50); }
  /** 탄피가 바닥에 처음 닿을 때. 주포 탄피는 하나씩, 부포 탄피는 0.4초에 셋 넘게 떨어지면 낱개 대신 무더기 소리 하나로 낸다. 새 소리 파일이 없으면 내지 않는다(원본의 맑은 울림은 쓰지 않는다, 사용자 지시 2026-12-20). */
  playCasingDrop(isHeavy, at) {
    if (!this._canPlay) return true;
    if (isHeavy) return this._spaced('CasingDrop_large', at, 180);
    const now = performance.now();
    while (this._casings.length && now - this._casings[0] >= 400) this._casings.shift();
    if (this._casings.length === 4) this._casings.shift();
    this._casings.push(now);
    if (this._casings.length > 3) return this._spaced('CasingPile', at, 900);
    if (now - (this._hitAt.CasingPile ?? -1e9) < 900) return false;
    return this._spaced('CasingDrop_small', at, 140);
  }
  playBulletWhiz(at) { return this._spaced('BulletWhiz', at, 90); }
  _spaced(name, at, gap) {
    if (!this._canPlay) return true;
    if (this._forceSynth || !this.lib.has(name)) return false;
    const now = performance.now();
    if (now - (this._hitAt[name] ?? -1e9) < gap) return true;
    this._hitAt[name] = now;
    return this._file(name, { at });
  }
  /** 전폭기 한 번의 통과. `left` 는 머리 위까지 남은 시간(초), 지나면 음수다. 접근음은 기체를 따라 커지고, 통과음은 가장 큰 때(1.5초)가 머리 위에 오게, 이탈음은 1.2초 뒤에 낸다. */
  playJetPass(pass, left, at) {
    if (!this._canPlay) return;
    if (this._forceSynth || !this.lib.has('JetApproach_loop') || !this.lib.has('JetAway')) {
      if (!pass.over && left < 2.7) { pass.over = true; this.playJetFlyby(); }
      return;
    }
    if (!pass.over) { pass.loop ??= this.lib.loop('JetApproach_loop', { fadeIn: 0.1 }); pass.loop?.place(at); }
    if (!pass.over && left <= 1.5) { pass.over = true; this.playJetFlyby(); }
    if (pass.loop && left <= 1.02) { pass.loop.stop(); pass.loop = null; }
    if (!pass.away && left <= -1.2) { pass.away = true; this._file('JetAway'); }
    // 기체가 도중에 격추되면 부르는 쪽이 멈춘다: 접근음도 끈다.
    if (pass.loop) {
      pass.lastAudio = performance.now();
      if (!this._passes.has(pass)) {
        this._passes.add(pass);
        watchQuiet(pass, 250, () => { pass.loop?.stop(); pass.loop = null; this._passes.delete(pass); });
      }
    } else if (this._passes.delete(pass)) cancelQuiet(pass);
  }
  playMissileLaunch(at) { if (!this._file('MissileLaunch', { at, bus: this.blast?.input })) super.playMissileLaunch(); }
  playHatchSound(isOpen = true) { if (!this._file(isOpen ? 'HatchSound_open' : 'HatchSound_close')) super.playHatchSound(isOpen); }
  // 차 밟기, 건물 조각, 건물 붕괴는 합성음으로 대신하지 않는다(울리는 음이 있다).
  playVehicleCrush(isHeavy = false, at) { this._file(isHeavy ? 'VehicleCrush_large' : 'VehicleCrush_small', { at }); }
  playBuildingChip(at) { this._file('BuildingChip', { at }); }
  playBuildingCollapse(isTall = false, at) {
    this._file(isTall ? 'BuildingCollapse_tall' : 'BuildingCollapse_low', { at });
  }
  playEnemyCannon(vol = 0.45, at) { if (!this._file('EnemyCannon', { at, gain: vol / 0.45, bus: this.blast?.input })) super.playEnemyCannon(vol); }
  playEnemyMG(vol = 0.22, at) { if (!this._file('EnemyMG', { at, gain: vol / 0.22 })) super.playEnemyMG(vol); }
  playArmorRicochet(isHeavy = false, at) { if (!this._file('BulletHit_metal', isHeavy ? { at, gain: 1.5, rate: 0.62 } : { at })) super.playArmorRicochet(isHeavy); }
  playJetFlyby(at) { if (!this._file('JetFlyby', { at })) super.playJetFlyby(); }
  playBombWhistle(at) { if (!this._file('BombWhistle', { at })) super.playBombWhistle(); }

  // 주행음: 속도별 층(Drive_slow, Drive_fast, Drive_pivot) 반복음이 있으면 층 사이를 섞는다. 없으면 원본 합성음.
  _driveFiles() { return this.lib.has('Drive_slow') || this.lib.has('Drive_fast') || this.lib.has('Drive_pivot'); }
  ensureDriveAudio(demo = false) {
    if (!this._effectsActive) return;
    if (!demo) this._driveRequested = true;
    this.init();
    if (!this._canPlay) return;
    if (this._driveFiles()) { this._startFileDrive(); return; }
    super.ensureDriveAudio();
  }
  _startFileDrive() {
    const drive = this.fileDrive ??= {};
    if (!drive.slow && this.lib.has('Drive_slow')) drive.slow = this.lib.loop('Drive_slow');
    if (!drive.fast && this.lib.has('Drive_fast')) drive.fast = this.lib.loop('Drive_fast');
    if (!drive.pivot && this.lib.has('Drive_pivot')) drive.pivot = this.lib.loop('Drive_pivot');
    this._stopSynthDrive();
  }
  updateDriveAudio(vL, vR, isPivot) {
    if (!this._canPlay) return;
    if (this._driveRequested && !this.fileDrive && !this.driveNodes) this.ensureDriveAudio();
    const drive = this.fileDrive;
    const missing = drive && (!drive.slow || !drive.fast || !drive.pivot);
    if (missing || (this.driveNodes && this._driveFiles())) this._startFileDrive();
    if (!this.fileDrive) { super.updateDriveAudio(vL, vR, isPivot); return; }
    const mag = Math.min(1.0, (Math.abs(vL) + Math.abs(vR)) / 14.0);
    const scrub = isPivot ? Math.min(1.0, Math.abs(vL - vR) / 8.0) : 0.0;
    const moving = mag > 0.02 ? 1 : 0;
    const f = this.fileDrive;
    f.slow?.set(moving * (1 - smooth(0.25, 0.7, mag)) * (1 - scrub * 0.7), 0.9 + mag * 0.25);
    f.fast?.set(moving * smooth(0.3, 0.8, mag) * (1 - scrub * 0.7), 0.95 + mag * 0.1);
    f.pivot?.set(moving * scrub, 0.95 + scrub * 0.1);
  }

  /** 시험실에서 소리 하나를 듣는다. kind 'orig' 는 원본 합성음, 'new' 는 새 소리 파일(없으면 아무것도 내지 않는다). */
  audition(name, kind = 'new') {
    this.unlock();
    const fn = AUDITION[name];
    if (!fn) return null;
    if (kind === 'new' && !this.lib.has(name)) return null;
    this._forceSynth = kind === 'orig';
    let made;
    try { made = fn(this); } finally { this._forceSynth = false; }
    if (made === false) return null;   // 원본에 없던 소리
    return kind === 'orig' ? '원본 합성음' : '새 소리 파일';
  }
  /** 주행음 시연: 속도별 층을 3초 틀고 끈다. */
  driveDemo(kind) {
    if (!this._effectsActive) return;
    this.unlock(); this.ensureDriveAudio(true);
    if (!this._canPlay) return;
    const v = { Drive_slow: [3, 3, false], Drive_fast: [7, 7, false], Drive_pivot: [4, -4, true] }[kind];
    this.updateDriveAudio(...v);
    clearTimeout(this._driveDemo);
    this._driveDemo = setTimeout(() => {
      if (this._driveRequested) this.updateDriveAudio(0, 0, false);
      else this._stopDrive();
    }, 3000);
  }
  _scheduleDemo(play, delay) {
    const timer = setTimeout(() => { if (this._demoTimers.delete(timer) && this._canPlay) play(); }, delay);
    this._demoTimers.add(timer);
  }
  /** 시험실: 1.5초 연속 사격. */
  burstDemo(name) {
    if (!this._canPlay) return;
    const shot = this._forceSynth ? () => super.playGatlingShot() : () => this.playBurst(name);
    for (let t = 0; t <= 1500; t += 100) this._scheduleDemo(shot, t);
  }
  /** 시험실: 전폭기가 다가와 지나가고 멀어지는 5초. */
  jetDemo() {
    if (!this._canPlay) return;
    const pass = {}, from = performance.now();
    const tick = () => { const left = 3 - (performance.now() - from) / 1000; this.playJetPass(pass, left, null); if (left > -2) this._scheduleDemo(tick, 50); };
    tick();
  }
  /** 소리 이름이 파일로 올라와 있는지. */
  hasFile(name) { return this.lib.has(name); }

  /** BGM 켜기·끄기. kind 가 없으면 새 곡이 있을 때 새 곡, 없으면 원본 합성 로파이. 'orig' 는 원본 합성 로파이, 'new' 는 새 곡. 켜졌으면 true. */
  toggleLoFiBGM(kind) {
    this.init();
    if (!this.ctx) return false;
    if (this.fileBgm) {
      this.fileBgm.stop(); this.fileBgm = null;
      this._applyMix();
      if (!kind || kind === 'new') return false;
    }
    if (this._bgmPending) {
      this._bgmPending = null;
      if (kind !== 'orig') return false;
    }
    const file = kind === 'new' || (!kind && !this.bgmOn);
    if (file && this.lib.defs.has('LoFiBGM')) {
      if (this.bgmOn) { super.toggleLoFiBGM(); this._applyMix(); }
      const start = () => {
        if (this._bgmPending !== start) return;
        this._bgmPending = null;
        this.fileBgm = this.lib.loop('LoFiBGM', { gain: 1, bus: this.musicBus });
        this._applyMix();
      };
      this._bgmPending = start;
      if (this.lib.has('LoFiBGM')) start();
      else {
        this._bgmLoading ??= this.lib.ensure('LoFiBGM').finally(() => { this._bgmLoading = null; });
        this._bgmLoading.then(start);
      }
      return true;
    }
    if (kind === 'new') return false;
    const on = super.toggleLoFiBGM();
    this._applyMix();
    return on;
  }
}

// 소리 이름 → 원본 시연 호출(원본 28종 캡처와 같은 인자)
export const AUDITION = {
  CannonBlast: a => a.playCannonBlast(0), ShellWhoosh: a => a.playShellWhoosh(0.08),
  ImpactExplosion_weak: a => a.playImpactExplosion(0.6), ImpactExplosion_strong: a => a.playImpactExplosion(1.4),
  AGLShot: a => a.playAGLShot(), FlameBurst: a => a.playFlameBurst(), AutocannonShot: a => a.playAutocannonShot(), GatlingShot: a => a.playGatlingShot(),
  MissileLaunch: a => a.playMissileLaunch(), HatchSound_open: a => a.playHatchSound(true), HatchSound_close: a => a.playHatchSound(false),
  VehicleCrush_small: a => a.playVehicleCrush(false), VehicleCrush_large: a => a.playVehicleCrush(true), BuildingChip: a => a.playBuildingChip(),
  BuildingCollapse_low: a => a.playBuildingCollapse(false), BuildingCollapse_tall: a => a.playBuildingCollapse(true),
  EnemyCannon: a => a.playEnemyCannon(0.45), EnemyMG: a => a.playEnemyMG(0.22),
  ArmorRicochet_small: a => a.playArmorRicochet(false), ArmorRicochet_large: a => a.playArmorRicochet(true),
  HmgShot: a => a.playHmgShot(), KashtanFire_loop: a => a.burstDemo('KashtanFire'), CramFire_loop: a => a.burstDemo('CramFire'),
  CasingDrop_small: a => a.lib.play('CasingDrop_small'), CasingDrop_large: a => a.lib.play('CasingDrop_large'), CasingPile: a => a.lib.play('CasingPile'),
  BulletWhiz: a => a.playBulletWhiz(), BulletHit_concrete: a => a.playBulletHit('concrete'), BulletHit_metal: a => a.playBulletHit('metal'), BulletHit_ground: a => a.playBulletHit('ground'),
  JetApproach_loop: a => !a._forceSynth && a.jetDemo(), JetAway: a => !a._forceSynth && a.lib.play('JetAway'),
  JetFlyby: a => a.playJetFlyby(), BombWhistle: a => a.playBombWhistle(),
};

export const audio = new GameAudio();
mixChanges.addEventListener('change', () => audio._applyMix());
window.addEventListener('lq:music-playing', ({ detail }) => { audio.playerPlaying = detail; audio._applyMix(); });
audio.lib.loadManifest();

// 소리 켜기: 첫 사용자 동작에서 오디오 컨텍스트를 만들고 풀어 둔다. 탭이 숨었다 돌아오면(iOS 포함) 다시 켠다.
const unlockEvents = ['pointerdown', 'touchend', 'keydown', 'click'];
const unlockOnce = () => {
  audio.unlock();
  if (audio.ctx && audio.ctx.state === 'running') for (const type of unlockEvents) window.removeEventListener(type, unlockOnce, true);
};
function listenForUnlock() {
  for (const type of unlockEvents) window.addEventListener(type, unlockOnce, true);
}
listenForUnlock();
document.addEventListener('visibilitychange', () => audio.visibility(document.hidden));
window.addEventListener('pagehide', () => audio.visibility(true));
window.addEventListener('pageshow', () => audio.visibility(document.hidden));

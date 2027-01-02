// 정본: [전투 효과음과 불길](../../../design/BATTLE-CANON.md#전투-효과음과-불길)
// 소리 진입점. 원본 합성음(HeavyTankAudio)을 그대로 두고, 같은 이름의 소리 파일이 있으면 파일을 쓴다.
// 소리 이름은 원본 함수 이름에서 play 를 뺀 것이다(CannonBlast, ShellWhoosh, ImpactExplosion …). 파일 형식은 audio/README.md.
import { HeavyTankAudio } from './synth.js';
import { SoundLibrary } from './library.js';
import { mix, mixChanges, setMute, setVolume, soundLevel } from './mix.js';
import { deviceChanges, reviveAudio, watchAudioClock } from './context.js';

// 다른 무기의 소리는 원본 압축기를 거치며 두 배 넘게 커진다. 귀에 잘 들리는 250Hz 위에서 주포가 가장 크게 들리도록 압축기 뒤에서 낮춘다. 음악이 나와도 같다.
const OTHERS = 0.18;
// 주포 발사음과 폭발음은 파일의 소리에 이 값만 곱한다. 세 발 일제사격이 겹쳐도 장치의 한계를 넘지 않는 크기다.
const MAIN_GUN = .87, SMALL_BLAST = .5;
// 호위전차의 포성과 착탄음은 우리 주포에 이 값을 곱한 크기다. 압축기를 거치던 때와 250Hz 위에서 같은 크기로 들린다.
const ESCORT_GUN = .29, ESCORT_BLAST = .43;
// 호위전차 네 대의 포성은 우리 주포의 열두 자리를 따르지 않고 동시에 세 개까지 난다.
const ESCORT_GUN_VOICES = 3;
// 잔해로 여는 부포의 발사음과 공중폭발음. 압축기를 거치면 파일의 크기를 올려도 커지지 않아, 호위전차의 포성처럼 이 값만 곱해 주포와 같은 길로 낸다(2026-12-25 사용자 신고: 새 무기의 소리가 안 나거나 매우 작다). 250Hz 위에서 원래 부포만 하고 주포보다 3dB 이상 작은 값이다(npm run check:blast).
const ADDED = { LosatShot: .74, Mortar120Shot: .7, AirburstMlrs: .8, Autocannon30Shot: .53, Flak20Shot: .56, FlakBurst: .52, CruiseLaunch: .42, HaropLaunch: .9, CruiseImpact: .33, LocaasSplit: .62 };
// 자리를 넘기는 총소리는 호위전차의 것이다. 우리 총과 따로 세고, 자리가 모자라면 우리 총보다 먼저 줄인다.
const escortGun = (name, at) => at && { at, as: 'Escort' + name, priority: 5 };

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

  get _mainGunLevel() { return .94 * soundLevel('sfx'); }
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
    } else this.ctx?.resume?.()?.catch?.(() => { /* 다음 사용자 동작에서 다시 한다. */ });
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
    for (const [bus, level] of [[this.outlet, OTHERS], [this.mainGunOutlet, this._mainGunLevel]]) {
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
      // 주포는 파일의 소리에 크기만 곱해 바로 내보낸다. 압축기나 파형을 누르는 처리를 거치지 않는다(2026-12-24 사용자 지시).
      this.mainGun = this.ctx.createGain();
      this.mainGun.gain.value = MAIN_GUN;
      this.mainGunOutlet = this.ctx.createGain();
      this.mainGunOutlet.gain.value = 0;
      this.mainGun.connect(this.mainGunOutlet).connect(this.ctx.destination);
      // 파일이 풀리기 전에 대신 내는 합성 포성과 폭발음도 주포 자리로 보낸다.
      this.blastToEffects.disconnect();
      this.blast.outlet.disconnect(this.ctx.destination);
      this.blast.outlet.gain.value = 1;
      this.blast.outlet.connect(this.mainGunOutlet);
      this.musicBus = this.ctx.createGain();
      this.musicBus.connect(this.ctx.destination);
      // 통화 등으로 화면이 보이는 동안에도 오디오 시계가 멈출 수 있다.
      const ctx = this.ctx;
      ctx.addEventListener?.('statechange', () => {
        if (this.ctx !== ctx || this._hidden || ctx.state === 'running') return;
        this._cancelTimers();
        this._stopEffects();
      });
      this._applyMix();
      // 소리 파일은 첫 클릭을 기다리지 않고 로딩 중에 푼다. 늦으면 첫 몇 초 동안 원본 합성음이 대신 난다.
      this.lib.decodeAll();
      if (this._hidden) this.ctx.suspend?.();
    }
  }
  /** 장치를 새로 만든 뒤 부른다. 풀어 둔 소리와 음량 설정, 켜 둔 곡을 새 장치에 그대로 잇는다. */
  moveDevice() {
    if (!this.ctx) return;
    const synthSong = this.bgmOn, fileSong = Boolean(this.fileBgm || this._bgmPending);
    this._cancelTimers();
    if (synthSong) super.toggleLoFiBGM();
    this.fileBgm?.stop(0);
    this.fileBgm = this._bgmPending = null;
    this._stopEffects();
    this.lib.dropSources();
    this.ctx = this.musicBus = this.bgmGain = null;
    this.init();
    // 새 출력은 서서히 옮기지 않고 끊기기 전의 값에서 시작한다.
    const on = this.modeGain === 0 ? 0 : 1, now = this.ctx.currentTime;
    for (const [{ gain }, level] of [[this.master, 0.94 * soundLevel('sfx')], [this.outlet, on * OTHERS], [this.mainGunOutlet, on * this._mainGunLevel]]) {
      gain.cancelScheduledValues(0);
      gain.setValueAtTime(level, now);
    }
    if (synthSong) super.toggleLoFiBGM();
    if (fileSong) this.toggleLoFiBGM('new');
  }
  _applyMix() {
    if (!this.ctx) return;
    const level = 0.94 * soundLevel('sfx'), now = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(level, now, 0.05);
    if (this.modeGain !== 0) {
      this.outlet.gain.setTargetAtTime(OTHERS, now, 0.15);
      this.mainGunOutlet.gain.setTargetAtTime(this._mainGunLevel, now, 0.05);
    }
    this.musicBus.gain.value = soundLevel('music');
  }
  /** kind: 'music' | 'sfx'. 0~1. */
  setVolume = setVolume;
  setMute = setMute;
  /** 듣는 카메라. 위치와 좌우를 소리 파일의 거리·방향 계산에 쓴다. */
  attach(camera) { this.lib.listener = camera; }

  /** 터치·키·클릭마다 부른다(iOS 는 사용자 동작 안에서만 소리를 켠다). 멈춘 장치도 여기서 되살린다. */
  unlock() {
    if (!this.musicBus) this.init();
    if (!this._hidden) reviveAudio(this.ctx);
    this.lib.decodeAll();
  }

  _file(name, opts) {
    if (!this.ctx && this._effectsActive) this.init();
    watchAudioClock();
    // 장치가 멈춘 동안에는 해독한 파일도 대체 합성음도 예약하지 않는다.
    return !this._canPlay || (!this._forceSynth && this.lib.play(name, opts));
  }

  playCannonBlast(i = 0, at) { if (!this._file('CannonBlast', { at, bus: this.mainGun })) super.playCannonBlast(i); }
  /** 호위전차의 포성과 착탄음. 우리 전차 주포처럼 파일의 소리에 크기만 곱하고 동시 재생 수를 따로 센다. */
  playEscortCannon(at) { this._file('CannonBlast', { at, as: 'EscortCannon', voices: ESCORT_GUN_VOICES, gain: ESCORT_GUN, bus: this.mainGun }); }
  playEscortImpact(at) { this._file('ImpactExplosion_strong', { at, as: 'EscortImpact', gain: ESCORT_BLAST, bus: this.mainGun }); }
  playShellWhoosh(delaySec = 0.08, at) { if (!this._file('ShellWhoosh', { at, delay: delaySec })) super.playShellWhoosh(delaySec); }
  playImpactExplosion(intensity = 1.0, at) {
    const weak = intensity < 1.0;
    const gain = weak ? clamp(intensity / .6, .5, 1.5) * SMALL_BLAST : 1;
    if (!this._file(weak ? 'ImpactExplosion_weak' : 'ImpactExplosion_strong', { at, gain, bus: this.mainGun })) super.playImpactExplosion(intensity);
  }
  /** 파일만 있는 소리(잔해로 여는 부포). */
  playNamed(name, at) { const gain = ADDED[name]; this._file(name, gain ? { at, gain, bus: this.mainGun } : { at }); }

  /** 전략 타격. 발동 순간의 장치음과 신의 지팡이의 낙하·착탄이다. 착탄은 주포와 같은 길로 가장 크게 낸다. */
  playBreachLaunch() { this._file('BreachLaunch'); }
  playRodDescent() { this._file('RodDescent'); }
  playRodImpact() { if (!this._file('RodImpact', { bus: this.mainGun })) this.playImpactExplosion(1.4); }
  /** 전투기 기총소사 한 번(1초). 파일이 없으면 한 발만 낸다. */
  playJetStrafe(at) { if (!this._file('JetStrafe', { at })) this.playEnemyMG(.5, at); }
  /** 마지막 착탄 때 한 번 부른다. 재생 장치가 예약을 맡아 전투를 닫으면 함께 멈춘다. */
  playAS03Exit() { this._file('AS03Exit', { bus: this.mainGun, delay: .18 }); }
  playAGLShot(at) { if (!this._file('AGLShot', escortGun('AGLShot', at))) super.playAGLShot(); }
  playFlameBurst(at) { if (!this._file('FlameBurst', { at })) super.playFlameBurst(); }
  playAutocannonShot(at) { if (!this._file('AutocannonShot', { at })) super.playAutocannonShot(); }
  playGatlingShot(at) { if (!this._file('GatlingShot', { at })) super.playGatlingShot(); }
  playHmgShot(at) { if (!this._file('HmgShot', escortGun('HmgShot', at))) this.playAutocannonShot(at); }
  /** 연사 무기. 한 발마다 부른다: 첫 발에 시작음, 0.14초 뒤부터 반복음, 0.35초 동안 다음 발이 없으면 꼬리음. 파일이 없으면 원본처럼 한 발씩 낸다.
   *  `at`은 호위전차의 포구다. 우리 전차의 연사와 따로 세고, 쏘는 동안 그 자리에서 들린다. */
  playBurst(name, at) {
    if (!this._canPlay) return;
    if (this._forceSynth || !this.lib.has(name + '_loop')) { this.playGatlingShot(at); return; }
    const key = at ? 'Escort' + name : name;
    let burst = this._bursts[key];
    if (!burst) {
      burst = this._bursts[key] = { at: at && { x: 0, y: 0, z: 0 } };
      this._file(name + '_start', at ? { at, as: key + '_start', priority: 5 } : { at });
      burst.wait = setTimeout(() => {
        burst.due = true;
        if (this._bursts[key] === burst) this._burstLoop(name, key, burst);
      }, 140);
      watchQuiet(burst, 350, () => {
        clearTimeout(burst.wait);
        burst.loop?.stop();
        delete this._bursts[key];
        this._file(name + '_end', burst.at ? { at: burst.at, as: key + '_end', priority: 5 } : { at: undefined });
      });
    }
    if (at) { burst.at.x = at.x; burst.at.y = at.y; burst.at.z = at.z; burst.loop?.place(burst.at); }
    // 자리가 없어 반복음을 걸지 못했으면 다음 발에서 다시 건다.
    if (burst.due && !burst.loop) this._burstLoop(name, key, burst);
    burst.lastAudio = performance.now();
  }
  _burstLoop(name, key, burst) {
    if (!this._canPlay) return;
    burst.loop = this.lib.loop(name + '_loop', { fadeIn: 0.008, fadeOut: 0.013, as: key + '_loop' });
    if (burst.at) burst.loop?.place(burst.at);
  }
  playKashtanFire(at) { this.playBurst('KashtanFire', at); }
  playCramFire(at) { this.playBurst('CramFire', at); }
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
  /** 순항탄 한 발의 비행 반복음. 탄이 사라지거나 비행 단계가 바뀌어 부르지 않으면 0.25초 안에 멎는다. */
  playCruiseHum(hum, name, at) {
    if (!this._canPlay || this._forceSynth) return;
    hum.loop ??= this.lib.loop(name, { fadeIn: .15 });
    if (!hum.loop) return;
    hum.loop.place(at);
    hum.lastAudio = performance.now();
    if (!this._passes.has(hum)) {
      this._passes.add(hum);
      watchQuiet(hum, 250, () => { hum.loop?.stop(); hum.loop = null; this._passes.delete(hum); });
    }
  }
  /** 같은 미사일 소리를 쓰되 여섯 발의 잔향은 부포 자리에서만 겹친다. */
  playMlrsShot(at) {
    if (!this._file('MissileLaunch', { at, as: 'MlrsShot', voices: 6, priority: 1, gain: .27, bus: this.mainGun })) super.playMissileLaunch('MlrsShot');
  }
  playMissileLaunch(at) { if (!this._file('MissileLaunch', { at })) super.playMissileLaunch(); }
  playHatchSound(isOpen = true) { if (!this._file(isOpen ? 'HatchSound_open' : 'HatchSound_close')) super.playHatchSound(isOpen); }
  // 차 밟기, 건물 조각, 건물 붕괴는 합성음으로 대신하지 않는다(울리는 음이 있다).
  playVehicleCrush(isHeavy = false, at) { this._file(isHeavy ? 'VehicleCrush_large' : 'VehicleCrush_small', { at }); }
  playBuildingChip(at) { this._file('BuildingChip', { at }); }
  playBuildingCollapse(isTall = false, at) {
    this._file(isTall ? 'BuildingCollapse_tall' : 'BuildingCollapse_low', { at });
  }
  playEnemyCannon(vol = 0.45, at) { if (!this._file('EnemyCannon', { at, gain: vol / 0.45 })) super.playEnemyCannon(vol); }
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
    watchAudioClock();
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
  BreachLaunch: a => a.playBreachLaunch(), RodDescent: a => a.playRodDescent(), RodImpact: a => a.playRodImpact(), JetStrafe: a => a.playJetStrafe(), AS03Exit: a => a.playAS03Exit(),
  SalvoRush: a => a.playNamed('SalvoRush'), SalvoBurst: a => a.playNamed('SalvoBurst'),
  JetFlyby: a => a.playJetFlyby(), BombWhistle: a => a.playBombWhistle(),
  CruiseLaunch: a => a.playNamed('CruiseLaunch'), HaropLaunch: a => a.playNamed('HaropLaunch'), CruiseDive: a => a.playNamed('CruiseDive'),
  CruiseImpact: a => a.playNamed('CruiseImpact'), LocaasSplit: a => a.playNamed('LocaasSplit'),
  CruiseFly_loop: a => a.lib.play('CruiseFly_loop'), HaropLoiter_loop: a => a.lib.play('HaropLoiter_loop'),
};

export const audio = new GameAudio();
mixChanges.addEventListener('change', () => audio._applyMix());
audio.lib.loadManifest();

// 소리 켜기: 첫 사용자 동작에서 오디오 컨텍스트를 만들고 풀어 둔다. 그 뒤의 동작은 멈춘 장치를 되살린다.
deviceChanges.addEventListener('replaced', () => audio.moveDevice());
for (const type of ['pointerdown', 'touchend', 'keydown', 'click']) window.addEventListener(type, () => audio.unlock(), true);
document.addEventListener('visibilitychange', () => audio.visibility(document.hidden));
window.addEventListener('pagehide', () => audio.visibility(true));
window.addEventListener('pageshow', () => audio.visibility(document.hidden));

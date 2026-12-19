// 소리 진입점. 원본 합성음(HeavyTankAudio)을 그대로 두고, 같은 이름의 소리 파일이 있으면 파일을 쓴다.
// 소리 이름은 원본 함수 이름에서 play 를 뺀 것이다(CannonBlast, ShellWhoosh, ImpactExplosion …). 파일 형식은 audio/README.md.
import { HeavyTankAudio } from './synth.js';
import { SoundLibrary } from './library.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

class GameAudio extends HeavyTankAudio {
  constructor() {
    super();
    this.lib = new SoundLibrary(this);
    this.fileDrive = null;
    this.fileBgm = null;
    this._pingAt = 0;
    this.musicBus = null;
    this._forceSynth = false;
    this.mix = { music: 0.8, sfx: 1, musicMute: false, sfxMute: false };
    try { Object.assign(this.mix, JSON.parse(localStorage.getItem('lq-game-mode-sound') ?? '{}')); } catch { /* 저장값이 없거나 깨짐: 기본값 */ }
  }

  /** 원본 합성음 모선(master)은 효과음 크기, musicBus 는 음악 크기를 맡는다. */
  init() {
    super.init();
    if (this.ctx && !this.musicBus) {
      this.musicBus = this.ctx.createGain();
      this.musicBus.connect(this.ctx.destination);
      this._applyMix();
    }
  }
  _applyMix() {
    if (!this.ctx) return;
    const { music, sfx, musicMute, sfxMute } = this.mix;
    this.master.gain.value = 0.94 * (sfxMute ? 0 : sfx);
    this.musicBus.gain.value = musicMute ? 0 : music;
    if (this.bgmOn && this.bgmGain) this.bgmGain.gain.setTargetAtTime(0.22 * (musicMute ? 0 : music), this.ctx.currentTime, 0.05);
  }
  /** kind: 'music' | 'sfx'. 0~1. */
  setVolume(kind, v) { this.mix[kind] = clamp(v, 0, 1); this._saveMix(); this._applyMix(); }
  setMute(kind, on) { this.mix[kind + 'Mute'] = !!on; this._saveMix(); this._applyMix(); }
  _saveMix() { try { localStorage.setItem('lq-game-mode-sound', JSON.stringify(this.mix)); } catch { /* 저장 못 해도 재생에는 영향 없음 */ } }
  /** 듣는 카메라. 위치와 좌우를 소리 파일의 거리·방향 계산에 쓴다. */
  attach(camera) { this.lib.listener = camera; }

  /** 첫 터치·키·클릭에서 부른다(iOS 는 사용자 동작 안에서만 소리를 켠다). */
  unlock() {
    this.init();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    this.lib.decodeAll();
  }

  _file(name, opts) { return !this._forceSynth && this.lib.play(name, opts); }

  playCannonBlast(i = 0, at) { if (!this._file('CannonBlast', { at })) super.playCannonBlast(i); }
  playShellWhoosh(delaySec = 0.08, at) { if (!this._file('ShellWhoosh', { at, delay: delaySec })) super.playShellWhoosh(delaySec); }
  playImpactExplosion(intensity = 1.0, at) {
    const weak = intensity < 1.0;
    const gain = clamp(intensity / (weak ? 0.6 : 1.4), 0.5, 1.5);
    if (!this._file(weak ? 'ImpactExplosion_weak' : 'ImpactExplosion_strong', { at, gain })) super.playImpactExplosion(intensity);
  }
  playCasingPing(isHeavy = false, at) {
    const now = performance.now();
    if (this.lib.has(isHeavy ? 'CasingPing_large' : 'CasingPing_small') && now - this._pingAt < 60) return;
    this._pingAt = now;
    if (!this._file(isHeavy ? 'CasingPing_large' : 'CasingPing_small', { at })) super.playCasingPing(isHeavy);
  }
  playAGLShot(at) { if (!this._file('AGLShot', { at })) super.playAGLShot(); }
  playFlameBurst(at) { if (!this._file('FlameBurst', { at })) super.playFlameBurst(); }
  playAutocannonShot(at) { if (!this._file('AutocannonShot', { at })) super.playAutocannonShot(); }
  playGatlingShot(at) { if (!this._file('GatlingShot', { at })) super.playGatlingShot(); }
  playMissileLaunch(at) { if (!this._file('MissileLaunch', { at })) super.playMissileLaunch(); }
  playHatchSound(isOpen = true) { if (!this._file(isOpen ? 'HatchSound_open' : 'HatchSound_close')) super.playHatchSound(isOpen); }
  playVehicleCrush(isHeavy = false, at) { if (!this._file(isHeavy ? 'VehicleCrush_large' : 'VehicleCrush_small', { at })) super.playVehicleCrush(isHeavy); }
  playBuildingChip(at) { if (!this._file('BuildingChip', { at })) super.playBuildingChip(); }
  playBuildingCollapse(isTall = false, at) {
    if (!this._file(isTall ? 'BuildingCollapse_tall' : 'BuildingCollapse_low', { at })) super.playBuildingCollapse(isTall);
    this._file('Scream', { at, gain: 0.8 });          // 먼 곳의 군중 비명: 파일이 있을 때만
  }
  playEnemyCannon(vol = 0.45, at) { if (!this._file('EnemyCannon', { at, gain: vol / 0.45 })) super.playEnemyCannon(vol); }
  playEnemyMG(vol = 0.22, at) { if (!this._file('EnemyMG', { at, gain: vol / 0.22 })) super.playEnemyMG(vol); }
  playArmorRicochet(isHeavy = false, at) { if (!this._file(isHeavy ? 'ArmorRicochet_large' : 'ArmorRicochet_small', { at })) super.playArmorRicochet(isHeavy); }
  playJetFlyby(at) { if (!this._file('JetFlyby', { at })) super.playJetFlyby(); }
  playBombWhistle(at) { if (!this._file('BombWhistle', { at })) super.playBombWhistle(); }

  // 주행음: 속도별 층(Drive_slow, Drive_fast, Drive_pivot) 반복음이 있으면 층 사이를 섞는다. 없으면 원본 합성음.
  _driveFiles() { return this.lib.has('Drive_slow') || this.lib.has('Drive_fast') || this.lib.has('Drive_pivot'); }
  ensureDriveAudio() {
    this.init();
    if (!this.ctx) return;
    if (this._driveFiles()) { this._startFileDrive(); return; }
    super.ensureDriveAudio();
  }
  _startFileDrive() {
    if (this.fileDrive || !this.ctx) return;
    this.fileDrive = {
      slow: this.lib.loop('Drive_slow'), fast: this.lib.loop('Drive_fast'), pivot: this.lib.loop('Drive_pivot'),
    };
    if (this.driveNodes) super.updateDriveAudio(0, 0, false);   // 먼저 켜진 합성음은 끈다
  }
  updateDriveAudio(vL, vR, isPivot) {
    if (!this.ctx) return;
    if (!this.fileDrive && this.driveNodes && this._driveFiles()) this._startFileDrive();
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
    try { fn(this); } finally { this._forceSynth = false; }
    return kind === 'orig' ? '원본 합성음' : '새 소리 파일';
  }
  /** 주행음 시연: 속도별 층을 3초 틀고 끈다. */
  driveDemo(kind) {
    this.unlock(); this.ensureDriveAudio();
    const v = { Drive_slow: [3, 3, false], Drive_fast: [7, 7, false], Drive_pivot: [4, -4, true] }[kind];
    this.updateDriveAudio(...v);
    clearTimeout(this._driveDemo);
    this._driveDemo = setTimeout(() => this.updateDriveAudio(0, 0, false), 3000);
  }
  /** 소리 이름이 파일로 올라와 있는지. */
  hasFile(name) { return this.lib.has(name); }

  /** BGM 켜기·끄기. kind 가 없으면 새 곡이 있을 때 새 곡, 없으면 원본 합성 로파이. 'orig' 는 원본 합성 로파이, 'new' 는 새 곡. 켜졌으면 true. */
  toggleLoFiBGM(kind) {
    this.init();
    if (!this.ctx) return false;
    if (this.fileBgm) { this.fileBgm.stop(); this.fileBgm = null; if (!kind || kind === 'new') return false; }
    if (this.bgmOn && (!kind || kind === 'orig')) { super.toggleLoFiBGM(); return false; }
    if (this._bgmPending) { this._bgmPending = false; return false; }               // 곡을 푸는 중에 다시 누르면 취소
    if (kind !== 'orig' && this.lib.defs.has('LoFiBGM')) {
      if (this.bgmOn) super.toggleLoFiBGM();
      const start = () => { if (this._bgmPending) { this._bgmPending = false; this.fileBgm = this.lib.loop('LoFiBGM', { gain: 1, bus: this.musicBus }); } };
      this._bgmPending = true;
      if (this.lib.has('LoFiBGM')) start(); else this.lib.ensure('LoFiBGM').then(start);   // 새 곡(약 4MB)은 켤 때 받는다
      return true;
    }
    if (kind === 'new') return false;
    const on = super.toggleLoFiBGM();
    if (on) this._applyMix();
    return on;
  }
}

// 소리 이름 → 원본 시연 호출(원본 28종 캡처와 같은 인자)
export const AUDITION = {
  CannonBlast: a => a.playCannonBlast(0), ShellWhoosh: a => a.playShellWhoosh(0.08),
  ImpactExplosion_weak: a => a.playImpactExplosion(0.6), ImpactExplosion_strong: a => a.playImpactExplosion(1.4),
  CasingPing_small: a => a.playCasingPing(false), CasingPing_large: a => a.playCasingPing(true),
  AGLShot: a => a.playAGLShot(), FlameBurst: a => a.playFlameBurst(), AutocannonShot: a => a.playAutocannonShot(), GatlingShot: a => a.playGatlingShot(),
  MissileLaunch: a => a.playMissileLaunch(), HatchSound_open: a => a.playHatchSound(true), HatchSound_close: a => a.playHatchSound(false),
  VehicleCrush_small: a => a.playVehicleCrush(false), VehicleCrush_large: a => a.playVehicleCrush(true), BuildingChip: a => a.playBuildingChip(),
  BuildingCollapse_low: a => a.playBuildingCollapse(false), BuildingCollapse_tall: a => a.playBuildingCollapse(true),
  EnemyCannon: a => a.playEnemyCannon(0.45), EnemyMG: a => a.playEnemyMG(0.22),
  ArmorRicochet_small: a => a.playArmorRicochet(false), ArmorRicochet_large: a => a.playArmorRicochet(true),
  JetFlyby: a => a.playJetFlyby(), BombWhistle: a => a.playBombWhistle(),
  Scream: a => a.lib.play('Scream'),
};

export const audio = new GameAudio();
audio.lib.loadManifest();

// 소리 켜기: 첫 사용자 동작에서 오디오 컨텍스트를 만들고 풀어 둔다. 탭이 숨었다 돌아오면(iOS 포함) 다시 켠다.
const unlockEvents = ['pointerdown', 'touchend', 'keydown', 'click'];
const unlockOnce = () => {
  audio.unlock();
  if (audio.ctx && audio.ctx.state === 'running') for (const type of unlockEvents) window.removeEventListener(type, unlockOnce, true);
};
for (const type of unlockEvents) window.addEventListener(type, unlockOnce, true);
document.addEventListener('visibilitychange', () => {
  if (!audio.ctx) return;
  if (document.hidden) audio.ctx.suspend?.(); else audio.ctx.resume?.();
});

// 정본: [전투 효과음과 불길](../../../design/BATTLE-CANON.md#전투-효과음과-불길)
import { gameAudioContext } from './context.js';
import { Polyphony } from './polyphony.js';


// ============================================================
// 2. PHYSICAL ACOUSTIC HEAVY ARTILLERY, BLAST & DARK LO-FI AUDIO
//    (Zero retro synth oscillators for weapons/explosions/casings)
// ============================================================
// TODO(MediaRoom): 사운드(포격·폭발·화염방사·기관포 등)는 추후 미디어룸 프로젝트 파이프라인을 통해
// 실제 녹음/마스터링된 WAV·OGG 오디오 에셋으로 교체·고도화할 것. 현재는 프리뷰용 프로시저럴 임시 구현.
export class HeavyTankAudio {
  constructor() {
    this.polyphony = new Polyphony();
    this.ctx = null;
    this.master = null;
    this.reverbSend = null;
    this.whiteBuf = null;
    this.pinkBuf = null;
    this.rumbleBuf = null;
    this.blastNWaveBuf = null;
    this.lastPing = 0;
    this.bgmOn = false;
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.bgmGain = null;
    this.driveNodes = null;
  }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    this.ctx = gameAudioContext();
    if (!this.ctx) return;
    this.polyphony.prepare(this.ctx);
    const sr = this.ctx.sampleRate;

    // Dark 2.45s urban-canyon / open-sea thunder convolution reverb with discrete early slapbacks
    const revLen = Math.floor(sr * 2.45);
    const ir = this.ctx.createBuffer(2, revLen, sr);
    const slaps = [[0.055, 0.55], [0.118, 0.42], [0.195, 0.34], [0.31, 0.26], [0.46, 0.18]];
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp1 = 0, lp2 = 0;
      for (let i = 0; i < revLen; i++) {
        const u = i / revLen;
        const env = Math.pow(1 - u, 2.15);
        const w = Math.random() * 2 - 1;
        lp1 = lp1 * 0.84 + w * 0.16;
        lp2 = lp2 * 0.90 + lp1 * 0.10;
        d[i] = lp2 * env * 2.6;
      }
      slaps.forEach(([sec, amp]) => {
        const idx = Math.floor((sec + (ch ? 0.009 : 0)) * sr);
        for (let k = 0; k < 220 && idx + k < revLen; k++) {
          d[idx + k] += (Math.random() * 2 - 1) * amp * Math.exp(-k / 55);
        }
      });
    }
    const effects = this._effectsBus(ir);
    this.master = effects.input;
    this.outlet = effects.outlet;
    this.reverbSend = effects.reverb;
    this.blast = this._effectsBus(ir);
    // 곡이 없을 때는 기존처럼 모든 효과음을 합친 뒤 한꺼번에 압축한다.
    this.blast.outlet.gain.value = 0;
    this.blastToEffects = this.ctx.createGain();
    this.blast.input.connect(this.blastToEffects).connect(effects.shelf);

    // Buffer 1: Uncorrelated white noise (shock crack & high-pressure hiss)
    this.whiteBuf = this.ctx.createBuffer(1, sr * 2.5, sr);
    const wd = this.whiteBuf.getChannelData(0);
    for (let i = 0; i < wd.length; i++) wd[i] = Math.random() * 2 - 1;

    // Buffer 2: Paul Kellet 1/f pink noise (propellant roar body)
    this.pinkBuf = this.ctx.createBuffer(1, sr * 2.5, sr);
    const pd = this.pinkBuf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < pd.length; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      pd[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.14;
      b6 = w * 0.115926;
    }

    // Buffer 3: Deep double-integrated turbulent low-end thunder rumble (20-140Hz)
    this.rumbleBuf = this.ctx.createBuffer(1, sr * 3.2, sr);
    const rd = this.rumbleBuf.getChannelData(0);
    let r1 = 0, r2 = 0, mod = 0;
    for (let i = 0; i < rd.length; i++) {
      const w = Math.random() * 2 - 1;
      r1 = r1 * 0.965 + w * 0.035;
      r2 = r2 * 0.945 + r1 * 0.055;
      mod = mod * 0.9985 + (Math.random() * 2 - 1) * 0.0015;
      rd[i] = Math.tanh(r2 * 18.0 * (0.75 + Math.abs(mod) * 14.0));
    }

    // Buffer 4: Physical Friedlander Blast N-Wave Impulse (authentic pressure shock, zero pitch sweep)
    const nLen = Math.floor(sr * 1.1);
    this.blastNWaveBuf = this.ctx.createBuffer(1, nLen, sr);
    const nd = this.blastNWaveBuf.getChannelData(0);
    const Tpos = 0.032;
    let turb = 0;
    for (let i = 0; i < nLen; i++) {
      const sec = i / sr;
      const attack = Math.min(1.0, sec / 0.0018);
      // Friedlander overpressure wave + negative rarefaction suction phase
      const fried = (1 - sec / Tpos) * Math.exp(-2.1 * sec / Tpos);
      // Sub-38Hz air-displacement mass thump modulated by turbulence
      turb = turb * 0.92 + (Math.random() * 2 - 1) * 0.08;
      const disp = Math.sin(2 * Math.PI * 26 * sec * Math.exp(-sec * 1.4)) * Math.exp(-sec * 4.2) * 0.72;
      nd[i] = Math.tanh(attack * (fried * 1.35 + disp + turb * Math.exp(-sec * 7.5) * 1.6));
    }
  }
  _effectsBus(ir) {
    // Master bus: sub-bass low-shelf -> asymmetric field-mic overload -> glue compressor
    const input = this.ctx.createGain();
    input.gain.value = 0.94;

    const subShelf = this.ctx.createBiquadFilter();
    subShelf.type = 'lowshelf'; subShelf.frequency.value = 74; subShelf.gain.value = 6.5;

    const sat = this.ctx.createWaveShaper();
    const curve = new Float32Array(2048);
    for (let i = 0; i < 2048; i++) {
      const x = (i * 2) / 2048 - 1;
      // Asymmetric condenser-mic capsule saturation under blast overpressure
      curve[i] = x >= 0 ? Math.tanh(x * 2.15) : Math.tanh(x * 1.48);
    }
    sat.curve = curve;
    sat.oversample = '2x';

    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -11; comp.knee.value = 12;
    comp.ratio.value = 5.5; comp.attack.value = 0.002; comp.release.value = 0.24;
    input.connect(subShelf); subShelf.connect(sat); sat.connect(comp);
    const outlet = this.ctx.createGain(); comp.connect(outlet); outlet.connect(this.ctx.destination);

    const conv = this.ctx.createConvolver();
    conv.buffer = ir;
    const revLP = this.ctx.createBiquadFilter();
    revLP.type = 'lowpass'; revLP.frequency.value = 680;
    const reverb = this.ctx.createGain();
    reverb.gain.value = 0.72;
    reverb.connect(conv); conv.connect(revLP); revLP.connect(input);
    return { input, outlet, reverb, shelf: subShelf };
  }
  _layers(name, at, count) {
    if (this.ctx.state !== 'running') return null;
    this.polyphony.prepare(this.ctx);
    return this.polyphony.permit(name, at, count);
  }
  playCannonBlast(barrelIdx) {
    this.init(); if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const sound = this._layers('CannonBlast', t, 5);
    if (!sound) return;
    const rateJitter = 0.94 + (barrelIdx % 3) * 0.03 + (Math.random() - 0.5) * 0.03;

    // Layer 1: Physical Friedlander Blast N-Wave (massive chest-cavity pressure thump)
    const nWave = this.ctx.createBufferSource(); nWave.buffer = this.blastNWaveBuf;
    nWave.playbackRate.value = rateJitter;
    const nLP = this.ctx.createBiquadFilter(); nLP.type = 'lowpass'; nLP.frequency.value = 148;
    const nGain = this.polyphony.channel().gain;
    nGain.gain.setValueAtTime(1.55, t); nGain.gain.exponentialRampToValueAtTime(0.001, t + 1.05);
    nWave.connect(nLP); nLP.connect(nGain); nGain.connect(this.blast.input);
    this.polyphony.startSynth(sound, nWave, t); nWave.stop(t + 1.08);

    // Layer 2: Supersonic muzzle shock-front crack (18ms violent air snap)
    const crk = this.ctx.createBufferSource(); crk.buffer = this.whiteBuf;
    const cHP = this.ctx.createBiquadFilter(); cHP.type = 'bandpass'; cHP.Q.value = 0.75;
    cHP.frequency.setValueAtTime(1750, t); cHP.frequency.exponentialRampToValueAtTime(240, t + 0.09);
    const cGain = this.polyphony.channel().gain;
    cGain.gain.setValueAtTime(0.95, t); cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    crk.connect(cHP); cHP.connect(cGain); cGain.connect(this.blast.input); cGain.connect(this.blast.reverb);
    this.polyphony.startSynth(sound, crk, t, Math.random() * 0.8, 0.13);

    // Layer 3: Expanding cordite propellant blast body (1/f pink noise lowpass decay)
    const body = this.ctx.createBufferSource(); body.buffer = this.pinkBuf;
    const bLP = this.ctx.createBiquadFilter(); bLP.type = 'lowpass';
    bLP.frequency.setValueAtTime(1120, t); bLP.frequency.exponentialRampToValueAtTime(92, t + 0.72);
    const bGain = this.polyphony.channel().gain;
    bGain.gain.setValueAtTime(1.18, t); bGain.gain.exponentialRampToValueAtTime(0.001, t + 0.92);
    body.connect(bLP); bLP.connect(bGain); bGain.connect(this.blast.input); bGain.connect(this.blast.reverb);
    this.polyphony.startSynth(sound, body, t, Math.random() * 0.6, 0.98);

    // Layer 4: Battleship-scale rolling low-end thunder tail (deep turbulent rumble + canyon echo)
    const th = this.ctx.createBufferSource(); th.buffer = this.rumbleBuf;
    th.playbackRate.value = 0.86 + Math.random() * 0.14;
    const thLP = this.ctx.createBiquadFilter(); thLP.type = 'lowpass';
    thLP.frequency.setValueAtTime(235, t); thLP.frequency.exponentialRampToValueAtTime(52, t + 2.35);
    const thGain = this.polyphony.channel().gain;
    thGain.gain.setValueAtTime(0.01, t); thGain.gain.linearRampToValueAtTime(1.25, t + 0.035);
    thGain.gain.exponentialRampToValueAtTime(0.001, t + 2.45);
    th.connect(thLP); thLP.connect(thGain); thGain.connect(this.blast.input); thGain.connect(this.blast.reverb);
    this.polyphony.startSynth(sound, th, t, Math.random() * 0.4, 2.55);

    // Layer 5: Heavy steel breech-recoil hydraulic thud (filtered noise impact, no oscillator)
    const cl = this.ctx.createBufferSource(); cl.buffer = this.pinkBuf;
    const clBP = this.ctx.createBiquadFilter(); clBP.type = 'bandpass'; clBP.Q.value = 3.2;
    clBP.frequency.setValueAtTime(220, t + 0.17); clBP.frequency.exponentialRampToValueAtTime(74, t + 0.28);
    const clG = this.polyphony.channel().gain;
    clG.gain.setValueAtTime(0.42, t + 0.17); clG.gain.exponentialRampToValueAtTime(0.001, t + 0.30);
    cl.connect(clBP); clBP.connect(clG); clG.connect(this.blast.input);
    this.polyphony.startSynth(sound, cl, t + 0.17, Math.random() * 0.5, 0.15);
  }
  playShellWhoosh(delaySec = 0.08) {
    this.init(); if (!this.ctx) return;
    const t = this.ctx.currentTime + delaySec;
    const sound = this._layers('ShellWhoosh', t, 1);
    if (!sound) return;
    const n = this.ctx.createBufferSource(); n.buffer = this.pinkBuf;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2.8;
    bp.frequency.setValueAtTime(640, t); bp.frequency.exponentialRampToValueAtTime(155, t + 0.72);
    const g = this.polyphony.channel().gain;
    g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.24, t + 0.10);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.76);
    n.connect(bp); bp.connect(g); g.connect(this.master); this.polyphony.startSynth(sound, n, t, Math.random() * 0.5, 0.8);
  }
  playImpactExplosion(intensity = 1.0) {
    this.init(); if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const sound = this._layers(intensity < 1 ? 'ImpactExplosion_weak' : 'ImpactExplosion_strong', t, 3);
    if (!sound) return;

    // Distant heavy detonation pressure pulse
    const nw = this.ctx.createBufferSource(); nw.buffer = this.blastNWaveBuf;
    nw.playbackRate.value = 0.76 + Math.random() * 0.12;
    const nLP = this.ctx.createBiquadFilter(); nLP.type = 'lowpass'; nLP.frequency.value = 96;
    const nG = this.polyphony.channel().gain;
    nG.gain.setValueAtTime(1.25 * intensity, t); nG.gain.exponentialRampToValueAtTime(0.001, t + 1.25);
    nw.connect(nLP); nLP.connect(nG); nG.connect(this.blast.input); this.polyphony.startSynth(sound, nw, t); nw.stop(t + 1.3);

    // Deep earth-shaking rolling rumble & debris roar
    const rm = this.ctx.createBufferSource(); rm.buffer = this.rumbleBuf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(340, t); f.frequency.exponentialRampToValueAtTime(44, t + 2.35);
    const ng = this.polyphony.channel().gain;
    ng.gain.setValueAtTime(1.15 * intensity, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 2.45);
    rm.connect(f); f.connect(ng); ng.connect(this.blast.input); ng.connect(this.blast.reverb);
    this.polyphony.startSynth(sound, rm, t, Math.random() * 0.4, 2.55);

    // Debris crackle burst
    const deb = this.ctx.createBufferSource(); deb.buffer = this.pinkBuf;
    const df = this.ctx.createBiquadFilter(); df.type = 'bandpass'; df.frequency.value = 680; df.Q.value = 0.9;
    const dg = this.polyphony.channel().gain;
    dg.gain.setValueAtTime(0.55 * intensity, t); dg.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
    deb.connect(df); df.connect(dg); dg.connect(this.blast.reverb); this.polyphony.startSynth(sound, deb, t, Math.random() * 0.6, 0.6);
  }
  playCasingPing(isHeavy = false) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const sound = this._layers(isHeavy ? 'CasingDrop_large' : 'CasingDrop_small', t, 3);
    if (!sound) return;
    if (!isHeavy && t - this.lastPing < 0.045) return;
    this.lastPing = t;
    // Physical metallic shell resonance via noise impulse through 3 high-Q modal bandpass filters
    const modes = isHeavy
      ? [520 + Math.random() * 65, 1180 + Math.random() * 140, 2120 + Math.random() * 240]
      : [2320 + Math.random() * 340, 3810 + Math.random() * 420, 5420 + Math.random() * 520];
    modes.forEach((freq, idx) => {
      const src = this.ctx.createBufferSource(); src.buffer = this.whiteBuf;
      const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass';
      bp.frequency.value = freq; bp.Q.value = isHeavy ? 32 : 42;
      const g = this.polyphony.channel().gain;
      const amp = (isHeavy ? 0.55 : 0.24) / (idx + 1);
      g.gain.setValueAtTime(amp, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + (isHeavy ? 0.28 : 0.11));
      src.connect(bp); bp.connect(g); g.connect(this.master);
      this.polyphony.startSynth(sound, src, t, Math.random() * 0.8, isHeavy ? 0.30 : 0.13);
    });
  }
  playAGLShot() {
    this.init(); if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const sound = this._layers('AGLShot', t, 2);
    if (!sound) return;
    // Hollow 40mm 'THOOMP' tube pressure impulse + low propellant puff
    const nw = this.ctx.createBufferSource(); nw.buffer = this.blastNWaveBuf;
    nw.playbackRate.value = 2.15 + Math.random() * 0.15;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'bandpass'; lp.frequency.value = 112; lp.Q.value = 2.4;
    const g = this.polyphony.channel().gain; g.gain.setValueAtTime(1.15, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    nw.connect(lp); lp.connect(g); g.connect(this.master); g.connect(this.reverbSend); this.polyphony.startSynth(sound, nw, t); nw.stop(t + 0.25);

    const n = this.ctx.createBufferSource(); n.buffer = this.pinkBuf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(520, t);
    const ng = this.polyphony.channel().gain; ng.gain.setValueAtTime(0.45, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    n.connect(f); f.connect(ng); ng.connect(this.master); this.polyphony.startSynth(sound, n, t, Math.random() * 0.8, 0.14);
  }
  playFlameBurst() {
    this.init(); if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const sound = this._layers('FlameBurst', t, 2);
    if (!sound) return;
    if (this.lastFlame && t - this.lastFlame < 0.085) return;
    this.lastFlame = t;
    // Pressurized turbulent fuel-jet roar (bandpass pink noise, zero oscillators)
    const roar = this.ctx.createBufferSource(); roar.buffer = this.pinkBuf;
    const rBP = this.ctx.createBiquadFilter(); rBP.type = 'bandpass'; rBP.Q.value = 1.45;
    const baseF = 260 + Math.random() * 140;
    rBP.frequency.setValueAtTime(baseF, t);
    rBP.frequency.exponentialRampToValueAtTime(baseF * 0.72, t + 0.22);
    const rG = this.polyphony.channel().gain;
    rG.gain.setValueAtTime(0.008, t);
    rG.gain.linearRampToValueAtTime(0.44, t + 0.032);
    rG.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    roar.connect(rBP); rBP.connect(rG); rG.connect(this.master); rG.connect(this.reverbSend);
    this.polyphony.startSynth(sound, roar, t, Math.random() * 0.9, 0.26);
    // Subtle pressurized nozzle hiss
    const hiss = this.ctx.createBufferSource(); hiss.buffer = this.whiteBuf;
    const hBP = this.ctx.createBiquadFilter(); hBP.type = 'bandpass'; hBP.frequency.value = 1850 + Math.random() * 350; hBP.Q.value = 1.6;
    const hG = this.polyphony.channel().gain;
    hG.gain.setValueAtTime(0.005, t);
    hG.gain.linearRampToValueAtTime(0.11, t + 0.025);
    hG.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
    hiss.connect(hBP); hBP.connect(hG); hG.connect(this.master);
    this.polyphony.startSynth(sound, hiss, t, Math.random() * 0.9, 0.21);
  }
  playAutocannonShot() {
    this.init(); if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const sound = this._layers('AutocannonShot', t, 2);
    if (!sound) return;
    // Punchy 30mm autocannon mechanical bark + low-end thump
    const nw = this.ctx.createBufferSource(); nw.buffer = this.blastNWaveBuf;
    nw.playbackRate.value = 2.55 + Math.random() * 0.18;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 280;
    const g = this.polyphony.channel().gain; g.gain.setValueAtTime(0.92, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    nw.connect(lp); lp.connect(g); g.connect(this.master); g.connect(this.reverbSend); this.polyphony.startSynth(sound, nw, t); nw.stop(t + 0.18);

    const n = this.ctx.createBufferSource(); n.buffer = this.pinkBuf;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 920; bp.Q.value = 0.85;
    const ng = this.polyphony.channel().gain; ng.gain.setValueAtTime(0.68, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    n.connect(bp); bp.connect(ng); ng.connect(this.master); ng.connect(this.reverbSend); this.polyphony.startSynth(sound, n, t, Math.random() * 0.8, 0.11);
  }
  playGatlingShot() {
    this.init(); if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const sound = this._layers('GatlingShot', t, 2);
    if (!sound) return;
    // Heavy CIWS rotary cannon 'BRRRT' acoustic pulse
    const nw = this.ctx.createBufferSource(); nw.buffer = this.blastNWaveBuf;
    nw.playbackRate.value = 3.7 + Math.random() * 0.35;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 340;
    const g = this.polyphony.channel().gain; g.gain.setValueAtTime(0.42, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    nw.connect(lp); lp.connect(g); g.connect(this.master); this.polyphony.startSynth(sound, nw, t); nw.stop(t + 0.06);

    const n = this.ctx.createBufferSource(); n.buffer = this.whiteBuf;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1480; bp.Q.value = 1.1;
    const ng = this.polyphony.channel().gain; ng.gain.setValueAtTime(0.28, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.032);
    n.connect(bp); bp.connect(ng); ng.connect(this.master); this.polyphony.startSynth(sound, n, t, Math.random() * 0.8, 0.04);
  }
  playMissileLaunch(voice = 'MissileLaunch') {
    this.init(); if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const sound = this._layers(voice, t, 1);
    if (!sound) return;
    const n = this.ctx.createBufferSource(); n.buffer = this.pinkBuf;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.1;
    bp.frequency.setValueAtTime(1450, t); bp.frequency.exponentialRampToValueAtTime(340, t + 0.82);
    const g = this.polyphony.channel().gain; g.gain.setValueAtTime(0.01, t);
    g.gain.linearRampToValueAtTime(0.58, t + 0.05); g.gain.exponentialRampToValueAtTime(0.001, t + 0.90);
    n.connect(bp); bp.connect(g); g.connect(this.blast.input); g.connect(this.blast.reverb); this.polyphony.startSynth(sound, n, t, Math.random() * 0.4, 0.95);
  }
  playHatchSound(isOpen = true) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const sound = this._layers(isOpen ? 'HatchSound_open' : 'HatchSound_close', t, 2);
    if (!sound) return;
    // Pneumatic actuator hiss + heavy steel door latch clank (zero oscillators)
    const hiss = this.ctx.createBufferSource(); hiss.buffer = this.pinkBuf;
    const hbp = this.ctx.createBiquadFilter(); hbp.type = 'bandpass'; hbp.Q.value = 2.2;
    hbp.frequency.setValueAtTime(isOpen ? 980 : 620, t);
    hbp.frequency.exponentialRampToValueAtTime(isOpen ? 460 : 280, t + 0.14);
    const hg = this.polyphony.channel().gain;
    hg.gain.setValueAtTime(0.16, t); hg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    hiss.connect(hbp); hbp.connect(hg); hg.connect(this.master);
    this.polyphony.startSynth(sound, hiss, t, Math.random() * 0.5, 0.18);

    const clank = this.ctx.createBufferSource(); clank.buffer = this.whiteBuf;
    const cbp = this.ctx.createBiquadFilter(); cbp.type = 'bandpass'; cbp.Q.value = 5.5;
    cbp.frequency.value = isOpen ? 360 : 210;
    const cg = this.polyphony.channel().gain;
    const clT = t + (isOpen ? 0.02 : 0.12);
    cg.gain.setValueAtTime(isOpen ? 0.24 : 0.36, clT);
    cg.gain.exponentialRampToValueAtTime(0.001, clT + 0.09);
    clank.connect(cbp); cbp.connect(cg); cg.connect(this.master);
    this.polyphony.startSynth(sound, clank, clT, Math.random() * 0.5, 0.11);
  }
  toggleLoFiBGM() {
    this.init(); if (!this.ctx) return false;
    if (this.bgmOn) {
      this.bgmOn = false;
      if (this.bgmTimer) { clearInterval(this.bgmTimer); this.bgmTimer = null; }
      if (this.bgmGain) this.bgmGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.15);
      return false;
    }
    this.bgmOn = true;
    if (!this.bgmGain) {
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0.22;
      const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 920;
      this.bgmGain.connect(lp); lp.connect(this.musicBus ?? this.master);
    } else {
      this.bgmGain.gain.setTargetAtTime(0.22, this.ctx.currentTime, 0.2);
    }
    // Moody dark lo-fi chords (Cm9 -> Abmaj7 -> Fm9 -> G7b9) at ~76 BPM
    const chords = [
      [130.81, 155.56, 196.00, 233.08, 293.66],
      [103.83, 130.81, 155.56, 196.00, 246.94],
      [87.31,  103.83, 130.81, 155.56, 196.00],
      [98.00,  123.47, 146.83, 174.61, 207.65]
    ];
    const tick = () => {
      // 중단된 오디오 시계의 같은 시각에 여러 음을 겹쳐 예약하지 않는다.
      if (!this.bgmOn || this.ctx?.state !== 'running') return;
      const t = this.ctx.currentTime;
      const step = this.bgmStep % 64;
      const beat = step % 16;
      if (beat === 0) {
        const chord = chords[Math.floor(step / 16) % chords.length];
        chord.forEach((freq, idx) => {
          const o = this.ctx.createOscillator(); const g = this.ctx.createGain();
          o.type = idx === 0 ? 'sine' : 'triangle';
          o.frequency.setValueAtTime(freq, t); o.detune.setValueAtTime((Math.random() - 0.5) * 9, t);
          g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.075, t + 0.16);
          g.gain.exponentialRampToValueAtTime(0.001, t + 2.95);
          o.connect(g); g.connect(this.bgmGain); o.start(t); o.stop(t + 3.0);
        });
      }
      if (beat === 0 || beat === 7 || beat === 10) {
        // Soft acoustic lo-fi kick via low-passed N-wave impulse
        const k = this.ctx.createBufferSource(); k.buffer = this.blastNWaveBuf;
        k.playbackRate.value = 1.9;
        const klp = this.ctx.createBiquadFilter(); klp.type = 'lowpass'; klp.frequency.value = 115;
        const kg = this.ctx.createGain(); kg.gain.setValueAtTime(0.55, t); kg.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        k.connect(klp); klp.connect(kg); kg.connect(this.bgmGain); k.start(t); k.stop(t + 0.26);
      }
      if (beat === 4 || beat === 12) {
        const s = this.ctx.createBufferSource(); s.buffer = this.pinkBuf;
        const sf = this.ctx.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 820;
        const sg = this.ctx.createGain(); sg.gain.setValueAtTime(0.18, t); sg.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
        s.connect(sf); sf.connect(sg); sg.connect(this.bgmGain); s.start(t, Math.random() * 0.5, 0.15);
      }
      if (Math.random() < 0.35) {
        const h = this.ctx.createBufferSource(); h.buffer = this.whiteBuf;
        const hf = this.ctx.createBiquadFilter(); hf.type = 'highpass'; hf.frequency.value = 3400;
        const hg = this.ctx.createGain(); hg.gain.setValueAtTime(0.024, t); hg.gain.exponentialRampToValueAtTime(0.0005, t + 0.022);
        h.connect(hf); hf.connect(hg); hg.connect(this.bgmGain); h.start(t, Math.random() * 0.5, 0.03);
      }
      this.bgmStep++;
    };
    tick();
    this.bgmTimer = setInterval(tick, 197);
    return true;
  }
  ensureDriveAudio() {
    this.init(); if (!this.ctx || this.driveNodes) return;
    const t = this.ctx.currentTime;
    const sound = this._layers('Drive_synth', t, 2);
    if (!sound) return;
    const engSrc = this.ctx.createBufferSource();
    engSrc.buffer = this.rumbleBuf; engSrc.loop = true;
    const engLP = this.ctx.createBiquadFilter();
    engLP.type = 'lowpass'; engLP.frequency.value = 68; engLP.Q.value = 1.6;
    const engGain = this.polyphony.channel().gain; engGain.gain.value = 0.0001;
    engSrc.connect(engLP); engLP.connect(engGain); engGain.connect(this.master);
    this.polyphony.startSynth(sound, engSrc, t);

    const trkSrc = this.ctx.createBufferSource();
    trkSrc.buffer = this.pinkBuf; trkSrc.loop = true;
    const trkBP = this.ctx.createBiquadFilter();
    trkBP.type = 'bandpass'; trkBP.frequency.value = 210; trkBP.Q.value = 2.4;
    const trkGain = this.polyphony.channel().gain; trkGain.gain.value = 0.0001;
    trkSrc.connect(trkBP); trkBP.connect(trkGain); trkGain.connect(this.master);
    this.polyphony.startSynth(sound, trkSrc, t);

    this.driveNodes = { engSrc, engLP, engGain, trkSrc, trkBP, trkGain };
  }
  updateDriveAudio(vL, vR, isPivot) {
    if (!this.ctx || !this.driveNodes) return;
    const t = this.ctx.currentTime;
    const mag = Math.min(1.0, (Math.abs(vL) + Math.abs(vR)) / 14.0);
    const scrub = isPivot ? Math.min(1.0, Math.abs(vL - vR) / 8.0) : 0.0;
    const engVol = mag > 0.02 ? (0.14 + mag * 0.34 + scrub * 0.14) : 0.0001;
    const trkVol = mag > 0.02 ? (0.04 + mag * 0.14 + scrub * 0.22) : 0.0001;
    this.driveNodes.engGain.gain.setTargetAtTime(engVol, t, 0.09);
    this.driveNodes.engLP.frequency.setTargetAtTime(58 + mag * 76 + scrub * 32, t, 0.09);
    this.driveNodes.engSrc.playbackRate.setTargetAtTime(0.72 + mag * 0.55 + scrub * 0.18, t, 0.09);
    this.driveNodes.trkGain.gain.setTargetAtTime(trkVol, t, 0.07);
    this.driveNodes.trkBP.frequency.setTargetAtTime(165 + mag * 145 + scrub * 135, t, 0.07);
  }
  playVehicleCrush(isHeavy = false) {
    this.init(); if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const sound = this._layers(isHeavy ? 'VehicleCrush_large' : 'VehicleCrush_small', t, 8);
    if (!sound) return;
    const scale = isHeavy ? 1.25 : 0.9;

    // Layer 1: Massive low-end chassis impact thud (Friedlander N-wave, zero oscillators)
    const thud = this.ctx.createBufferSource(); thud.buffer = this.blastNWaveBuf;
    thud.playbackRate.value = isHeavy ? 0.72 : 1.05;
    const tLP = this.ctx.createBiquadFilter(); tLP.type = 'lowpass'; tLP.frequency.value = isHeavy ? 115 : 155;
    const tG = this.polyphony.channel().gain;
    tG.gain.setValueAtTime(1.15 * scale, t); tG.gain.exponentialRampToValueAtTime(0.001, t + (isHeavy ? 0.75 : 0.45));
    thud.connect(tLP); tLP.connect(tG); tG.connect(this.master); tG.connect(this.reverbSend);
    this.polyphony.startSynth(sound, thud, t); thud.stop(t + 0.8);

    // Layer 2: Heavy steel hull collapsing / grinding crunch (swept bandpass pink noise)
    const cr = this.ctx.createBufferSource(); cr.buffer = this.pinkBuf;
    const cBP = this.ctx.createBiquadFilter(); cBP.type = 'bandpass'; cBP.Q.value = 1.6;
    cBP.frequency.setValueAtTime(isHeavy ? 480 : 680, t);
    cBP.frequency.exponentialRampToValueAtTime(115, t + (isHeavy ? 0.52 : 0.34));
    const cG = this.polyphony.channel().gain;
    cG.gain.setValueAtTime(0.95 * scale, t); cG.gain.exponentialRampToValueAtTime(0.001, t + (isHeavy ? 0.56 : 0.38));
    cr.connect(cBP); cBP.connect(cG); cG.connect(this.master); cG.connect(this.reverbSend);
    this.polyphony.startSynth(sound, cr, t, Math.random() * 0.5, 0.62);

    // Layer 3: Modal steel-plate buckling & tearing groans (high-Q resonant noise impacts)
    const modes = isHeavy ? [440, 920, 1740] : [680, 1340, 2420];
    [0.0, 0.095].forEach((offset, hitIdx) => {
      modes.forEach((freq, mIdx) => {
        const src = this.ctx.createBufferSource(); src.buffer = this.whiteBuf;
        const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass';
        bp.frequency.setValueAtTime(freq * (0.94 + Math.random() * 0.12), t + offset);
        bp.frequency.exponentialRampToValueAtTime(freq * 0.62, t + offset + 0.24);
        bp.Q.value = 16;
        const g = this.polyphony.channel().gain;
        g.gain.setValueAtTime((0.36 * scale) / ((mIdx + 1) * (hitIdx + 1)), t + offset);
        g.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.28);
        src.connect(bp); bp.connect(g); g.connect(this.master);
        this.polyphony.startSynth(sound, src, t + offset, Math.random() * 0.8, 0.30);
      });
    });
  }
  playBuildingChip() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const sound = this._layers('BuildingChip', t, 1);
    if (!sound) return;
    const n = this.ctx.createBufferSource(); n.buffer = this.pinkBuf;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(520 + Math.random() * 140, t);
    bp.frequency.exponentialRampToValueAtTime(140, t + 0.24);
    const g = this.polyphony.channel().gain;
    g.gain.setValueAtTime(0.52, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    n.connect(bp); bp.connect(g); g.connect(this.master);
    this.polyphony.startSynth(sound, n, t, Math.random() * 0.6, 0.30);
  }
  playBuildingCollapse(isTall = false) {
    this.init(); if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const sound = this._layers(isTall ? 'BuildingCollapse_tall' : 'BuildingCollapse_low', t, isTall ? 6 : 4);
    if (!sound) return;
    const dur = isTall ? 2.65 : 1.75;
    const amp = isTall ? 1.35 : 0.98;

    const rm = this.ctx.createBufferSource(); rm.buffer = this.rumbleBuf;
    rm.playbackRate.value = isTall ? 0.68 : 0.86;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(isTall ? 260 : 320, t);
    lp.frequency.exponentialRampToValueAtTime(42, t + dur);
    const rg = this.polyphony.channel().gain;
    rg.gain.setValueAtTime(0.05, t); rg.gain.linearRampToValueAtTime(1.15 * amp, t + 0.14);
    rg.gain.exponentialRampToValueAtTime(0.001, t + dur);
    rm.connect(lp); lp.connect(rg); rg.connect(this.master); rg.connect(this.reverbSend);
    this.polyphony.startSynth(sound, rm, t, Math.random() * 0.4, dur + 0.1);

    const cracks = isTall ? [0.0, 0.22, 0.48, 0.82] : [0.0, 0.18];
    cracks.forEach((off, idx) => {
      const src = this.ctx.createBufferSource(); src.buffer = this.whiteBuf;
      const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.1;
      bp.frequency.setValueAtTime(920 - idx * 140, t + off);
      bp.frequency.exponentialRampToValueAtTime(160, t + off + 0.22);
      const g = this.polyphony.channel().gain;
      g.gain.setValueAtTime(0.45 * amp / (1 + idx * 0.2), t + off);
      g.gain.exponentialRampToValueAtTime(0.001, t + off + 0.26);
      src.connect(bp); bp.connect(g); g.connect(this.master); g.connect(this.reverbSend);
      this.polyphony.startSynth(sound, src, t + off, Math.random() * 0.7, 0.28);
    });

    const deb = this.ctx.createBufferSource(); deb.buffer = this.pinkBuf;
    const df = this.ctx.createBiquadFilter(); df.type = 'bandpass'; df.frequency.value = 460; df.Q.value = 0.75;
    const dg = this.polyphony.channel().gain;
    dg.gain.setValueAtTime(0.01, t); dg.gain.linearRampToValueAtTime(0.62 * amp, t + 0.24);
    dg.gain.exponentialRampToValueAtTime(0.001, t + dur * 0.92);
    deb.connect(df); df.connect(dg); dg.connect(this.reverbSend);
    this.polyphony.startSynth(sound, deb, t, Math.random() * 0.5, dur);
  }
  playEnemyCannon(vol = 0.45) {
    this.init(); if (!this.ctx || vol < 0.04) return;
    const t = this.ctx.currentTime;
    const sound = this._layers('EnemyCannon', t, 2);
    if (!sound) return;
    const v = Math.min(0.62, vol);
    const nw = this.ctx.createBufferSource(); nw.buffer = this.blastNWaveBuf;
    nw.playbackRate.value = 1.15 + Math.random() * 0.14;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, t); lp.frequency.exponentialRampToValueAtTime(65, t + 0.55);
    const ng = this.polyphony.channel().gain;
    ng.gain.setValueAtTime(0.75 * v, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.62);
    nw.connect(lp); lp.connect(ng); ng.connect(this.blast.input); ng.connect(this.blast.reverb);
    this.polyphony.startSynth(sound, nw, t);

    const cr = this.ctx.createBufferSource(); cr.buffer = this.whiteBuf;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 880; bp.Q.value = 0.9;
    const cg = this.polyphony.channel().gain;
    cg.gain.setValueAtTime(0.42 * v, t); cg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    cr.connect(bp); bp.connect(cg); cg.connect(this.blast.input);
    this.polyphony.startSynth(sound, cr, t, Math.random() * 0.8, 0.18);
  }
  playEnemyMG(vol = 0.22) {
    this.init(); if (!this.ctx || vol < 0.03) return;
    const t = this.ctx.currentTime;
    const sound = this._layers('EnemyMG', t, 1);
    if (!sound) return;
    const v = Math.min(0.35, vol);
    const src = this.ctx.createBufferSource(); src.buffer = this.whiteBuf;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1450 + Math.random() * 320, t); bp.Q.value = 1.6;
    const g = this.polyphony.channel().gain;
    g.gain.setValueAtTime(0.48 * v, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.055);
    src.connect(bp); bp.connect(g); g.connect(this.master);
    this.polyphony.startSynth(sound, src, t, Math.random() * 0.9, 0.065);
  }
  playArmorRicochet(isHeavy = false) {
    this.init(); if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const sound = this._layers('BulletHit_metal', t, 1);
    if (!sound) return;
    const dur = isHeavy ? 0.28 : 0.14;
    const src = this.ctx.createBufferSource(); src.buffer = this.whiteBuf;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.setValueAtTime(isHeavy ? 1280 : 2400 + Math.random() * 600, t);
    bp.frequency.exponentialRampToValueAtTime(isHeavy ? 420 : 980, t + dur);
    bp.Q.value = isHeavy ? 4.5 : 6.5;
    const g = this.polyphony.channel().gain;
    g.gain.setValueAtTime(isHeavy ? 0.34 : 0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(bp); bp.connect(g); g.connect(this.master);
    this.polyphony.startSynth(sound, src, t, Math.random() * 0.7, dur + 0.02);
  }
  playJetFlyby() {
    // TODO(MediaRoom): Replace procedural jet Doppler roar with mastered F-15K/KF-21 flyby WAV
    this.init(); if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const sound = this._layers('JetFlyby', t, 2);
    if (!sound) return;
    const dur = 3.2;
    const src = this.ctx.createBufferSource(); src.buffer = this.whiteBuf; src.loop = true;
    const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1650, t);
    bp.frequency.exponentialRampToValueAtTime(820, t + 1.5);
    bp.frequency.exponentialRampToValueAtTime(290, t + dur);
    bp.Q.value = 1.4;
    const g = this.polyphony.channel().gain;
    g.gain.setValueAtTime(0.005, t);
    g.gain.exponentialRampToValueAtTime(0.32, t + 1.45);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(bp); bp.connect(g); g.connect(this.master);
    this.polyphony.startSynth(sound, src, t); src.stop(t + dur + 0.05);

    // Turbine whine Doppler drop
    const osc = this.ctx.createOscillator(); osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(640, t);
    osc.frequency.exponentialRampToValueAtTime(490, t + 1.45);
    osc.frequency.exponentialRampToValueAtTime(215, t + dur);
    const og = this.polyphony.channel().gain;
    og.gain.setValueAtTime(0.002, t);
    og.gain.exponentialRampToValueAtTime(0.055, t + 1.4);
    og.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(og); og.connect(this.master);
    this.polyphony.startSynth(sound, osc, t); osc.stop(t + dur + 0.05);
  }
  playBombWhistle() {
    this.init(); if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const sound = this._layers('BombWhistle', t, 1);
    if (!sound) return;
    const dur = 1.05;
    const osc = this.ctx.createOscillator(); osc.type = 'sine';
    osc.frequency.setValueAtTime(1180 + Math.random() * 140, t);
    osc.frequency.exponentialRampToValueAtTime(340, t + dur);
    const g = this.polyphony.channel().gain;
    g.gain.setValueAtTime(0.004, t);
    g.gain.linearRampToValueAtTime(0.075, t + 0.25);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g); g.connect(this.master);
    this.polyphony.startSynth(sound, osc, t); osc.stop(t + dur + 0.04);
  }
}

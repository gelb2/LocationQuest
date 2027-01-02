// 소리 파일 모음. 소리마다 이름(원본 함수 이름에서 play 를 뺀 것)을 붙이고, 같은 이름의 파일이 있으면 그 파일을 재생한다.
// 파일이 없거나 아직 풀리지 않았으면 false 를 돌려주고, 부르는 쪽이 원본 합성음(HeavyTankAudio)을 낸다.
// 파일 목록은 audio/sounds.json 에 있다(형식은 audio/README.md).
import { fetchAgain } from '../fetch-again.js';
import { deviceTier } from '../../../game-map/src/world-real/picture-size.js';
import { MAX_EFFECT_SOURCES as MAX_VOICES_ALL } from './polyphony.js';
const MAX_IDLE_CONTROLS = 8;
// 꼬리가 길어 자리가 금방 차는 소리. 자리가 없으면 새 소리를 버리지 않고 먼저 난 소리의 꼬리를 줄인다.
export const EVERY_SHOT = new Set(['CannonBlast', 'ImpactExplosion_strong', 'ImpactExplosion_weak', 'RodImpact', 'MissileLaunch', 'BuildingCollapse_low', 'BuildingCollapse_tall',
  'LosatShot', 'Mortar120Shot', 'MlrsShot', 'AirburstMlrs', 'Autocannon30Shot', 'Flak20Shot', 'FlakBurst',
  'CruiseLaunch', 'HaropLaunch', 'CruiseImpact', 'LocaasSplit']);

// 터치 기기는 소리마다 변주 하나만 푼다. 163개를 모두 풀면 아이폰 설정 WebKit의 탭이 385MB를 더 쓴다.
const touch = deviceTier() !== 'desktop';
// 터치 기기는 높은 대역이 없는 소리를 sounds.json 의 touchRate(Hz)로 풀어 둔다. 채널 수는 파일 그대로다.

const pick = list => list[Math.floor(Math.random() * list.length)];

export class SoundLibrary {
  /** @param {{ctx: AudioContext|null, master: AudioNode|null}} owner  HeavyTankAudio. init() 뒤에 ctx 와 master 가 생긴다. */
  constructor(owner) {
    this.owner = owner;
    this.defs = new Map();      // 이름 -> { files, gain, loop, maxVoices, priority, refDistance, rolloff, urls }
    this.buffers = new Map();   // 이름 -> AudioBuffer[]
    this.levels = new Map();    // 주소 또는 AudioBuffer -> 그 파일에만 곱하는 크기. 적지 않은 파일은 1이다.
    this.voices = new Map();    // 이름 -> [{ src, gain, at }]
    this.listener = null;       // 듣는 쪽 카메라
    // 페이지 주소가 /game-mode(끝 빗금 없음)여도 파일 위치가 어긋나지 않게 빌드의 base 에서 잡는다.
    this.manifestUrl = new URL('/game-mode/audio/sounds.json', location.origin).href;
    this.state = 'idle';        // idle | none | listed | decoding | ready
    this._turn = new Map();
    this._done = new Map();
    this._tmp = { vol: 1, pan: 0 };
  }

  /** sounds.json 을 읽는다. 없으면 합성음만 쓴다. 읽지 못했으면 다음에 부를 때 다시 받는다. */
  loadManifest() { return this._manifest ??= this._loadManifest(); }

  async _loadManifest() {
    if (this.state !== 'idle') return;
    this.state = 'none';
    let json;
    try {
      const res = await fetchAgain(this.manifestUrl, { cache: 'no-cache' });
      json = res.ok && await res.json();
    } catch { /* 아래에서 처음 상태로 돌린다. */ }
    if (!json) { this.state = 'idle'; this._manifest = undefined; return; }
    const entries = Array.isArray(json.sounds) ? json.sounds.map(e => [e.name, e]) : Object.entries(json.sounds ?? json);
    const ogg = document.createElement('audio').canPlayType('audio/ogg; codecs="opus"') !== '';
    for (const [name, e] of entries) {
      const raw = e.files ?? e.variants ?? (e.file ? [e.file] : []);
      const urls = (touch ? raw.slice(0, 1) : raw).flatMap(f => {
        const file = typeof f === 'string' ? f : (ogg ? f.ogg : f.m4a) ?? f.m4a ?? f.ogg;
        if (!file) return [];
        const url = new URL(file, this.manifestUrl).href;
        if (f.gain !== undefined) this.levels.set(url, f.gain);
        return url;
      });
      if (!urls.length) continue;
      this.defs.set(name, {
        urls, voices: [],
        gain: e.gain ?? e.volume ?? 1,
        loop: e.loop ?? null,                  // { start, end } 초. 없으면 한 번 재생
        maxVoices: e.maxVoices ?? e.max ?? 6,
        priority: e.priority ?? 5,
        refDistance: e.refDistance ?? 18,
        rolloff: e.rolloff ?? 1.2,
        lowpass: e.lowpass ?? 0,               // Hz. 이 위를 자른다
        rate: touch ? e.touchRate : undefined, // Hz. 풀어 둘 표본화 주파수. 없으면 장치의 것
      });
    }
    if (this.defs.size) this.state = 'listed';
    this.decodeAll();
  }

  /** 오디오 컨텍스트가 있고 목록을 읽었으면 소리마다 첫 변주를 먼저 풀고, 나머지 변주는 잠시 뒤 천천히 푼다. 음악은 켤 때 푼다. 첫 터치·키 뒤에 부른다. */
  async decodeAll() {
    const ctx = this.owner.ctx;
    if (!ctx || this.state !== 'listed') return;
    this.state = 'decoding';
    const first = [], rest = [];
    for (const [name, def] of this.defs) {
      if (name === 'LoFiBGM') continue;
      def.urls.forEach((url, i) => (i === 0 ? first : rest).push([name, url]));
    }
    this._first = this._decodeJobs(first, touch ? 2 : 4);
    await this._first;
    this.state = 'ready';
    if (!this._preparing) this._deferred = setTimeout(() => this._decodeJobs(rest, 2), 2500);
  }

  /** 비행 전에는 첫 소리와 이미 요청한 변주를 모두 푼 뒤에 준비를 마친다. 끝내 못 받은 소리는 빼고 센다. */
  prepareEffects(onProgress) {
    if (onProgress) {
      const prior = this._effectsProgress;
      this._effectsProgress = prior ? progress => { prior(progress); onProgress(progress); } : onProgress;
    }
    if (this._prepareEffects) {
      if (this.defs.size) {
        const effects = [...this.defs].filter(([name]) => name !== 'LoFiBGM');
        const total = effects.reduce((sum, [, def]) => sum + def.urls.length, 0);
        const done = effects.reduce((sum, [name]) => sum + (this.buffers.get(name)?.length ?? 0), 0);
        if (total) onProgress?.({ done, total });
      }
      return this._prepareEffects;
    }
    this._prepareEffects = (async () => {
      this._preparing = true;
      clearTimeout(this._deferred);
      await this.loadManifest();
      if (!this.owner.ctx || !this.defs.size) throw new Error('효과음 목록을 열 수 없습니다.');
      const effects = [...this.defs].filter(([name]) => name !== 'LoFiBGM');
      const total = effects.reduce((sum, [, def]) => sum + def.urls.length, 0);
      let done = effects.reduce((sum, [name]) => sum + (this.buffers.get(name)?.length ?? 0), 0);
      if (!total) throw new Error('효과음 목록이 비어 있습니다.');
      this._effectsProgress?.({ done, total });
      if (done === total) return;
      this._decoded = () => this._effectsProgress?.({ done: ++done, total });
      try {
        await this._first;
        await this.ensureAll();
        // 소리 몇 개 때문에 지도와 전투를 막지 않는다. 못 받은 파일은 기억하지 않아 다음 준비에서 다시 받는다.
        const missing = effects.filter(([name, def]) => this.buffers.get(name)?.length !== def.urls.length).map(([name]) => name);
        if (!missing.length) return;
        if (!done) throw new Error('효과음을 준비하지 못했습니다. ' + missing.join(', '));
        console.error('받지 못한 효과음을 빼고 엽니다. ' + missing.join(', '));
        this._effectsProgress?.({ done, total: done });
      } finally {
        this._decoded = undefined;
        this._offline?.clear();
        this._offline = undefined;
      }
    })().finally(() => {
      this._prepareEffects = undefined;
      this._effectsProgress = undefined;
    });
    return this._prepareEffects;
  }

  async _decodeJobs(jobs, width) {
    const ctx = this.owner.ctx;
    const decode = async (name, url) => {
      try {
        const res = await fetchAgain(url);
        if (!res.ok) throw new Error(url + ' ' + res.status);
        const buf = await this._pcm(await res.arrayBuffer(), this.defs.get(name)?.rate);
        if (this.levels.has(url)) this.levels.set(buf, this.levels.get(url));
        if (!this.buffers.has(name)) this.buffers.set(name, []);
        this.buffers.get(name).push(buf);
      } catch { this._done.delete(url); return; } // 다음 준비에서 다시 받는다. 단독 실행과 시험실은 기존 합성음을 쓴다.
      if (name !== 'LoFiBGM') this._decoded?.();
    };
    let next = 0;
    const worker = async () => {
      while (next < jobs.length) {
        const [name, url] = jobs[next++];
        if (!this._done.has(url)) this._done.set(url, decode(name, url));
        await this._done.get(url);
      }
    };
    this._decoding = (this._decoding ?? 0) + 1;
    try {
      await Promise.all(Array.from({ length: width }, worker));
    } finally {
      if (--this._decoding === 0) this._offline?.clear();
    }
  }

  /** 파일을 푼다. `rate`가 있으면 그 주파수의 오프라인 컨텍스트가 풀면서 다시 표본화한다. 못 만드는 브라우저는 장치의 주파수로 푼다. */
  async _pcm(data, rate) {
    const Offline = rate && globalThis.OfflineAudioContext;
    if (Offline) {
      try { return await ((this._offline ??= new Map()).get(rate) ?? this._offline.set(rate, new Offline(1, 1, rate)).get(rate)).decodeAudioData(data.slice(0)); }
      catch { /* 아래에서 장치의 주파수로 푼다. */ }
    }
    return this.owner.ctx.decodeAudioData(data);
  }

  /** 한 이름의 모든 변주를 풀어 둔다(음악, 시험실). */
  ensure(name) {
    const def = this.defs.get(name);
    if (!def || !this.owner.ctx) return Promise.resolve();
    return this._decodeJobs(def.urls.map(url => [name, url]), 2);
  }

  /** 시험실을 열면 모든 소리를 풀어 둔다(음악 제외). */
  ensureAll() {
    const jobs = [];
    for (const [name, def] of this.defs) if (name !== 'LoFiBGM') for (const url of def.urls) jobs.push([name, url]);
    return this.owner.ctx ? this._decodeJobs(jobs, touch ? 2 : 3) : Promise.resolve();
  }

  has(name) { return (this.buffers.get(name)?.length ?? 0) > 0; }

  /** 소리 이름 → 풀린 변주 하나. 변주 파일을 번갈아 돌며 고른다(시작 번호만 무작위). */
  _variant(name) {
    const list = this.buffers.get(name);
    const next = ((this._turn.get(name) ?? Math.floor(Math.random() * list.length)) + 1) % list.length;
    this._turn.set(name, next);
    return list[next];
  }

  /** 소리 위치와 듣는 카메라로 음량 배율(0~1)과 좌우(-1~1)를 구한다. at 이 없으면 정면 중앙. */
  _spatial(def, at) {
    const result = this._tmp;
    if (!at || !this.listener) { result.vol = 1; result.pan = 0; return result; }
    const m = this.listener.matrixWorld.elements;
    const dx = at.x - m[12], dy = at.y - m[13], dz = at.z - m[14];
    const d = Math.hypot(dx, dy, dz);
    const ref = def.refDistance;
    result.vol = d <= ref ? 1 : ref / (ref + def.rolloff * (d - ref));
    result.pan = d > 0.001 ? Math.max(-1, Math.min(1, (dx * m[0] + dy * m[1] + dz * m[2]) / d)) * 0.85 : 0;
    return result;
  }

  /** 한 번 재생. 풀린 파일이 없거나 소리가 꺼져 있으면 false. `as` 는 같은 파일을 쓰되 동시 재생 수를 따로 세는 이름이고, 그때의 순위가 `priority`, 상한이 `voices` 다. */
  play(name, { gain = 1, at = null, rate = 1, delay = 0, bus = this.owner.master, as = name, priority: rank = 2, voices } = {}) {
    const def = this.defs.get(name);
    const ctx = this.owner.ctx;
    if (!def || !ctx || !bus || !this.has(name) || ctx.state !== 'running') return false;
    const { vol, pan } = this._spatial(def, at);
    const level = def.gain * gain * vol;
    if (level < 0.004) return true;                     // 너무 멀어 안 들리면 재생하지 않는다(합성음도 내지 않는다)
    const own = as === name, priority = own ? def.priority : rank;
    const list = this.voices.get(as) ?? (own ? def.voices : undefined) ?? [];
    const polyphony = this.owner.polyphony;
    let victim;
    if (!polyphony) {
      // 독립 사용자는 합성음·반복음이 없는 파일 전용 교체 규칙을 쓴다.
      let total = 0; for (const v of this.voices.values()) total += v.length;
      if (list.length >= def.maxVoices || total >= MAX_VOICES_ALL) {
        victim = list.length >= def.maxVoices ? list[0] : this._weakest(priority);
        if (!victim) return true;
      }
    }
    if (polyphony && (priority === 1 || EVERY_SHOT.has(as) || polyphony.sounds.get(as).group.kept) && !polyphony.cooling(as, ctx.currentTime + delay)) this._makeRoom(as, def, voices);
    const sound = polyphony?.permit(as, ctx.currentTime + delay, 1, voices ?? def.maxVoices);
    if (polyphony && !sound) return true; // 상한에 닿으면 합성음으로도 우회하지 않는다.
    polyphony?.prepare(ctx);
    const slot = polyphony?.channel();
    const src = ctx.createBufferSource();
    src.buffer = this._variant(name);
    src.playbackRate.value = rate;
    if (this._controlContext !== ctx) {
      this._idleGains.length = this._idlePans.length = 0;
      this._controlContext = ctx;
    }
    const g = slot ? slot.gain : this._idleGains.pop() ?? ctx.createGain(); g.gain.value = level * (this.levels.get(src.buffer) ?? 1);
    const p = pan === 0 ? undefined : (slot ? slot.pan : this._idlePans.pop() ?? ctx.createStereoPanner?.());
    if (p) p.pan.value = pan;
    const voice = slot?.voice ?? {};
    voice.src = src; voice.gain = g; voice.name = as; voice.priority = priority;
    this._start(src, g, p, bus, def.lowpass, ctx.currentTime + delay, undefined, voice, slot, sound);
    // 새 소리가 시작된 뒤에만 이전 소리를 교체한다.
    if (victim) this._release(victim);
    list.push(voice);
    this.voices.set(as, list);
    this._effects.add(src);
    return true;
  }

  // voices에는 교체할 수 있는 소리만, 여기에는 시작 예약과 종료 대기 중인 효과음까지 둔다.
  _effects = new Set();
  _fading = new Set();
  _idleGains = [];
  _idlePans = [];

  // 종료를 확인하고 모든 연결을 끊은 짧은 소리만 받는다. 재생원과 필터는 다시 쓰지 않는다.
  _recycle(node, param, pool) {
    if (pool.length >= MAX_IDLE_CONTROLS || node.context !== this._controlContext || node.context !== this.owner.ctx) return;
    try {
      // 교체 때 시작한 감쇠도 지운다. 다음 재생에서 새 음량과 방향을 연결 전에 지정한다.
      param.cancelScheduledValues(0);
      param.value = 0;
      pool.push(node);
    } catch { /* 예약을 지우지 못한 노드는 버린다. */ }
  }

  _removeVoice(voice) {
    const list = this.voices.get(voice.name);
    const i = list?.indexOf(voice) ?? -1;
    if (i < 0) return;
    for (let j = i + 1; j < list.length; j++) list[j - 1] = list[j];
    list.pop();
    if (!list.length) this.voices.delete(voice.name);
  }

  _start(src, gain, pan, bus, hz, when, offset, voice, slot, sound) {
    const nodes = slot?.nodes ?? [];
    nodes.push(src, gain);
    if (pan) nodes.push(pan);
    const end = src.onended = event => {
      if (!nodes.length || nodes[0] !== src) return;
      src.onended = null;
      if (voice) {
        this._removeVoice(voice);
        this._fading.delete(src);
      }
      this._effects.delete(src);
      let reusable = voice && event !== false;
      for (const node of nodes) {
        try { node.disconnect(); } catch { reusable = false; }
      }
      nodes.length = 0;
      if (slot) {
        this.owner.polyphony.release(slot, src);
        slot.voice.src = null;
      } else if (reusable) {
        this._recycle(gain, gain.gain, this._idleGains);
        if (pan) this._recycle(pan, pan.pan, this._idlePans);
      }
    };
    try {
      let head = src;
      // 8차 저역 통과 필터. 공용 출력과 해독한 원본은 이 소리의 소유가 아니다.
      if (hz) for (const q of [0.51, 0.6, 0.9, 2.56]) {
        const cut = this.owner.ctx.createBiquadFilter();
        nodes.push(cut);
        cut.type = 'lowpass'; cut.frequency.value = hz; cut.Q.value = q;
        head.connect(cut); head = cut;
      }
      head.connect(gain);
      if (pan) gain.connect(pan);
      (pan ?? gain).connect(bus);
      if (offset === undefined) src.start(when);
      else src.start(when, offset);
      if (slot) this.owner.polyphony.started(slot, sound, src);
    } catch (error) {
      end(false);
      throw error;
    }
  }

  _stopNow(src) {
    const end = src.onended;
    if (!end) return;
    src.onended = null;
    try { src.stop((src.context ?? this.owner.ctx).currentTime); } catch { /* 이미 끝남 */ }
    // 화면이 숨겨져 오디오 시계가 멈춰도 종료 알림을 기다리지 않는다.
    end(false);
  }

  stopEffects() {
    for (const src of this._effects) this._stopNow(src);
  }

  /** 장치를 바꾸기 전에 반복음까지 남은 파일 재생원을 모두 거둔다. */
  dropSources() {
    for (const slot of this.owner.polyphony?.slots ?? []) if (slot.source && !slot.synth) this._stopNow(slot.source);
    this.stopEffects();
  }

  /** 순위가 더 낮은 소리의 꼬리를 줄여 자리를 만든다. 순위 1은 우리 전차의 무기와 큰 폭발이라 적의 소리가 먼저 빠진다.
   *  EVERY_SHOT은 밀어낼 소리가 없으면 같은 이름의 앞 소리를 줄이고, 다른 소리는 자기 앞 소리를 자르지 않는다. */
  _makeRoom(name, def, limit = def.maxVoices) {
    const polyphony = this.owner.polyphony, group = polyphony.sounds.get(name).group, every = EVERY_SHOT.has(name);
    for (let i = 0; i < MAX_VOICES_ALL; i++) {
      const full = polyphony.blocked(name, 1, limit);
      if (!full) break;
      const own = every ? this.voices.get(name)?.[0] : undefined;
      const old = full === 'sound' ? own : this._weakest(def.priority, full === 'group' ? group : undefined) ?? own;
      if (!old) return;
      polyphony.leave(old.src);
      this._release(old);
    }
    // 잦아드는 소리까지 자리를 모두 채웠으면 가장 먼저 줄기 시작한 소리를 끊는다.
    if (polyphony.full) this._stopNow(this._fading.values().next().value);
  }

  _weakest(priority, group) {
    let best = null;
    for (const list of this.voices.values()) for (const v of list) {
      const own = this.owner.polyphony?.sounds.get(v.name).group;
      // 예약 갈래의 소리를 줄여도 전체 자리는 비지 않으므로 같은 갈래 안에서만 밀어낸다.
      if (v.priority > priority && (group ? own === group : !own?.kept) && (!best || v.priority > best.priority)) best = v;
    }
    return best;
  }

  _release(voice) {
    const ctx = this.owner.ctx;
    this._removeVoice(voice);
    // 종료 알림이 늦어지면 교체한 짧은 소리 중 가장 오래된 것부터 끊는다.
    if (this._fading.size >= MAX_VOICES_ALL) this._stopNow(this._fading.values().next().value);
    this._fading.add(voice.src);
    try { voice.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.02); voice.src.stop(ctx.currentTime + 0.12); }
    catch { this._stopNow(voice.src); }
  }

  /** 이음매 없는 반복음. 반환값으로 음량·속도를 바꾸고 멈춘다. 파일이 없으면 null. bus 로 연결할 모선을 고른다(기본은 효과음 모선).
   *  `as` 는 같은 파일을 쓰되 동시 재생 수를 따로 세는 이름이다.
   *  m4a 는 앞뒤에 빈 구간이 붙을 수 있으므로 AudioBuffer 로 푼 뒤 loopStart·loopEnd 를 sounds.json 의 정확한 길이로 맞춘다. */
  loop(name, { gain = 1, rate = 1, bus = null, fadeIn = 0.08, fadeOut = 0.12, as = name } = {}) {
    const def = this.defs.get(name);
    const ctx = this.owner.ctx, out = bus ?? this.owner.master;
    if (!def || !ctx || !out || !this.has(name)) return null;
    const polyphony = name === 'LoFiBGM' ? undefined : this.owner.polyphony;
    if (polyphony && as === name && def.priority === 1 && !polyphony.cooling(as, ctx.currentTime)) this._makeRoom(as, def);
    const sound = polyphony?.permit(as, ctx.currentTime, 1, def.maxVoices);
    if (polyphony && !sound) return null;
    polyphony?.prepare(ctx);
    const slot = polyphony?.channel();
    const src = ctx.createBufferSource();
    const buf = this._variant(name);
    src.buffer = buf;
    src.loop = true;
    const start = def.loop?.start ?? 0;
    const end = Math.min(def.loop?.end ?? buf.duration, buf.duration);
    if (end > start) { src.loopStart = start; src.loopEnd = end; }
    src.playbackRate.value = rate;
    const g = slot ? slot.gain : ctx.createGain(); g.gain.value = 0.0001;
    const pan = slot ? slot.pan : ctx.createStereoPanner?.();
    this._start(src, g, pan, out, def.lowpass, 0, start, undefined, slot, sound);
    let stopping = false;
    const set = (v, r) => {
      if (stopping || !src.onended) return;
      const t = ctx.currentTime;
      g.gain.setTargetAtTime(Math.max(0.0001, v * def.gain), t, fadeIn);
      if (r !== undefined) src.playbackRate.setTargetAtTime(r, t, 0.08);
    };
    set(gain, rate);
    /** 움직이는 소리를 `at` 자리에 놓는다. */
    const place = at => {
      if (stopping || !src.onended) return;
      const spot = this._spatial(def, at);
      set(gain * spot.vol);
      pan?.pan.setTargetAtTime(spot.pan, ctx.currentTime, 0.05);
    };
    const stop = (duration = fadeOut) => {
      if (!src.onended || stopping && duration !== 0) return;
      stopping = true;
      if (duration === 0) return this._stopNow(src);
      // 호출자가 반복음을 놓은 뒤 화면을 숨겨도 남은 잔향을 거둘 수 있게 한다.
      if (name !== 'LoFiBGM' && out !== this.owner.musicBus) this._effects.add(src);
      try {
        g.gain.setTargetAtTime(0.0001, ctx.currentTime, duration);
        src.stop(ctx.currentTime + duration * 5);
      } catch { this._stopNow(src); }
    };
    /** 끝났거나 거둔 반복음이다. */
    const ended = () => !src.onended;
    return { src, buffer: buf, set, place, stop, ended };
  }
}

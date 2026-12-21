// 소리 파일 모음. 소리마다 이름(원본 함수 이름에서 play 를 뺀 것)을 붙이고, 같은 이름의 파일이 있으면 그 파일을 재생한다.
// 파일이 없거나 아직 풀리지 않았으면 false 를 돌려주고, 부르는 쪽이 원본 합성음(HeavyTankAudio)을 낸다.
// 파일 목록은 audio/sounds.json 에 있다(형식은 audio/README.md).
const MAX_VOICES_ALL = 28;

const pick = list => list[Math.floor(Math.random() * list.length)];

export class SoundLibrary {
  /** @param {{ctx: AudioContext|null, master: AudioNode|null}} owner  HeavyTankAudio. init() 뒤에 ctx 와 master 가 생긴다. */
  constructor(owner) {
    this.owner = owner;
    this.defs = new Map();      // 이름 -> { files, gain, loop, maxVoices, priority, refDistance, rolloff, urls }
    this.buffers = new Map();   // 이름 -> AudioBuffer[]
    this.voices = new Map();    // 이름 -> [{ src, gain, at }]
    this.listener = null;       // 듣는 쪽 카메라
    // 페이지 주소가 /game-mode(끝 빗금 없음)여도 파일 위치가 어긋나지 않게 빌드의 base 에서 잡는다.
    this.manifestUrl = new URL('/game-mode/audio/sounds.json', location.origin).href;
    this.state = 'idle';        // idle | none | listed | decoding | ready
    this._turn = new Map();
    this._done = new Set();
    this._tmp = { px: 0, py: 0, pz: 0 };
  }

  /** sounds.json 을 읽는다. 없으면 합성음만 쓴다. */
  async loadManifest() {
    if (this.state !== 'idle') return;
    this.state = 'none';
    let json;
    try {
      const res = await fetch(this.manifestUrl, { cache: 'no-cache' });
      if (!res.ok) return;
      json = await res.json();
    } catch { return; }
    const entries = Array.isArray(json.sounds) ? json.sounds.map(e => [e.name, e]) : Object.entries(json.sounds ?? json);
    const ogg = document.createElement('audio').canPlayType('audio/ogg; codecs="opus"') !== '';
    for (const [name, e] of entries) {
      const raw = e.files ?? e.variants ?? (e.file ? [e.file] : []);
      const urls = raw.map(f => {
        if (typeof f === 'string') return f;
        return (ogg ? f.ogg : f.m4a) ?? f.m4a ?? f.ogg;
      }).filter(Boolean).map(f => new URL(f, this.manifestUrl).href);
      if (!urls.length) continue;
      this.defs.set(name, {
        urls,
        gain: e.gain ?? e.volume ?? 1,
        loop: e.loop ?? null,                  // { start, end } 초. 없으면 한 번 재생
        maxVoices: e.maxVoices ?? e.max ?? 6,
        priority: e.priority ?? 5,
        refDistance: e.refDistance ?? 18,
        rolloff: e.rolloff ?? 1.2,
        lowpass: e.lowpass ?? 0,               // Hz. 이 위를 자른다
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
    await this._decodeJobs(first, 4);
    this.state = 'ready';
    setTimeout(() => this._decodeJobs(rest, 2), 2500);
  }

  async _decodeJobs(jobs, width) {
    const ctx = this.owner.ctx;
    let next = 0;
    const worker = async () => {
      while (next < jobs.length) {
        const [name, url] = jobs[next++];
        if (this._done.has(url)) continue;
        this._done.add(url);
        try {
          const res = await fetch(url);
          if (!res.ok) continue;
          const buf = await ctx.decodeAudioData(await res.arrayBuffer());
          if (!this.buffers.has(name)) this.buffers.set(name, []);
          this.buffers.get(name).push(buf);
        } catch { /* 풀리지 않는 파일은 건너뛰고 그 소리는 합성음을 쓴다 */ }
      }
    };
    await Promise.all(Array.from({ length: width }, worker));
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
    return this.owner.ctx ? this._decodeJobs(jobs, 3) : Promise.resolve();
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
    if (!at || !this.listener) return { vol: 1, pan: 0 };
    const m = this.listener.matrixWorld.elements;
    const dx = at.x - m[12], dy = at.y - m[13], dz = at.z - m[14];
    const d = Math.hypot(dx, dy, dz);
    const ref = def.refDistance;
    const vol = d <= ref ? 1 : ref / (ref + def.rolloff * (d - ref));
    const pan = d > 0.001 ? Math.max(-1, Math.min(1, (dx * m[0] + dy * m[1] + dz * m[2]) / d)) * 0.85 : 0;
    return { vol, pan };
  }

  /** 한 번 재생. 풀린 파일이 없거나 소리가 꺼져 있으면 false. */
  play(name, { gain = 1, at = null, rate = 1, delay = 0, bus = this.owner.master, onStart } = {}) {
    const def = this.defs.get(name);
    const ctx = this.owner.ctx;
    if (!def || !ctx || !bus || !this.has(name) || ctx.state !== 'running') return false;
    const { vol, pan } = this._spatial(def, at);
    const level = def.gain * gain * vol;
    if (level < 0.004) return true;                     // 너무 멀어 안 들리면 재생하지 않는다(합성음도 내지 않는다)
    let list = this.voices.get(name);
    if (!list) this.voices.set(name, list = []);
    let total = 0; for (const v of this.voices.values()) total += v.length;
    if (list.length >= def.maxVoices || total >= MAX_VOICES_ALL) {
      // 가장 오래된, 같은 이름의 소리를 빠르게 줄여 끝낸다. 전체 한도에서는 낮은 우선순위가 먼저 밀려난다.
      const victim = list.length >= def.maxVoices ? list[0] : this._weakest(def.priority);
      if (!victim) return true;
      this._release(victim);
    }
    const src = ctx.createBufferSource();
    src.buffer = this._variant(name);
    src.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = level;
    let tail = g;
    if (pan !== 0 && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); tail = p; }
    this._cut(src, def.lowpass).connect(g); tail.connect(bus);
    const voice = { src, gain: g, name, priority: def.priority };
    list.push(voice);
    src.onended = () => { const i = list.indexOf(voice); if (i >= 0) list.splice(i, 1); try { tail.disconnect(); } catch { /* 이미 끊김 */ } };
    src.start(ctx.currentTime + delay);
    onStart?.(level);
    return true;
  }

  /** `hz` 위를 가파르게 자른다(8차). 0 이면 그대로 잇는다. */
  _cut(node, hz) {
    for (const q of hz ? [0.51, 0.6, 0.9, 2.56] : []) { const cut = this.owner.ctx.createBiquadFilter(); cut.type = 'lowpass'; cut.frequency.value = hz; cut.Q.value = q; node.connect(cut); node = cut; }
    return node;
  }

  _weakest(priority) {
    let best = null;
    for (const list of this.voices.values()) for (const v of list) if (v.priority > priority && (!best || v.priority > best.priority)) best = v;
    return best;
  }

  _release(voice) {
    const ctx = this.owner.ctx;
    try { voice.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.02); voice.src.stop(ctx.currentTime + 0.12); } catch { /* 이미 끝남 */ }
  }

  /** 이음매 없는 반복음. 반환값으로 음량·속도를 바꾸고 멈춘다. 파일이 없으면 null. bus 로 연결할 모선을 고른다(기본은 효과음 모선).
   *  m4a 는 앞뒤에 빈 구간이 붙을 수 있으므로 AudioBuffer 로 푼 뒤 loopStart·loopEnd 를 sounds.json 의 정확한 길이로 맞춘다. */
  loop(name, { gain = 1, rate = 1, bus = null, fadeIn = 0.08, fadeOut = 0.12 } = {}) {
    const def = this.defs.get(name);
    const ctx = this.owner.ctx, out = bus ?? this.owner.master;
    if (!def || !ctx || !out || !this.has(name)) return null;
    const src = ctx.createBufferSource();
    const buf = this._variant(name);
    src.buffer = buf;
    src.loop = true;
    const start = def.loop?.start ?? 0;
    const end = Math.min(def.loop?.end ?? buf.duration, buf.duration);
    if (end > start) { src.loopStart = start; src.loopEnd = end; }
    src.playbackRate.value = rate;
    const g = ctx.createGain(); g.gain.value = 0.0001;
    const pan = ctx.createStereoPanner?.();
    const head = this._cut(src, def.lowpass);
    head.connect(g); if (pan) { g.connect(pan); pan.connect(out); } else g.connect(out);
    src.start(0, start);
    const set = (v, r) => {
      const t = ctx.currentTime;
      g.gain.setTargetAtTime(Math.max(0.0001, v * def.gain), t, fadeIn);
      if (r !== undefined) src.playbackRate.setTargetAtTime(r, t, 0.08);
    };
    set(gain, rate);
    /** 움직이는 소리를 `at` 자리에 놓는다. */
    const place = at => { const spot = this._spatial(def, at); set(gain * spot.vol); pan?.pan.setTargetAtTime(spot.pan, ctx.currentTime, 0.05); };
    return { src, buffer: buf, set, place, stop: () => { try { g.gain.setTargetAtTime(0.0001, ctx.currentTime, fadeOut); src.stop(ctx.currentTime + fadeOut * 5); } catch { /* 이미 끝남 */ } } };
  }
}

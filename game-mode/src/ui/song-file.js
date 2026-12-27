// 정본: [음악 플레이어](../../../design/BATTLE-CANON.md#음악-플레이어)
// 우리 서버에 둔 곡을 흘려 재생한다. 곡을 짧은 조각 파일로 나눠 두고, 지금 조각과 다음 조각만 풀어 끝과 처음까지 맞물린다.
// 오디오 요소는 쓰지 않는다: 요소의 반복은 WebKit에서 1.6초를 쉬고, 운영 서버는 파일의 일부만 달라는 요청(Range)에 답하지 않는다.
import { musicAudioContext } from '../audio/context.js';
import { fetchAgain } from '../fetch-again.js';

/** 조각마다 앞뒤에 더 담은 길이, 조각을 맞물리는 길이, 재생을 걸어 둘 여유(초). [조각 만들기](../../tools/cut-music.sh) */
const EDGE = .1, FADE = .02, AHEAD = .04;

/**
 * `on`: again() 은 끝에서 처음으로 이을지 답한다. playing·waiting·time(초)·ended·failed·blocked·interrupted 는 바뀐 상태를 받는다.
 * 곡은 { file, seconds, parts } 이다.
 */
export function songFile(on) {
  let ctx, out, level = 0, kind, sleep;
  let song, packed = new Map();
  // 걸어 둔 조각은 지금 것과 다음 것, 둘까지다.
  // 다 쓴 자리는 다음 조각이 다시 쓴다. 조각마다 새 자리(4MB)를 만들면 WebKit이 치우기 전까지 200MB가 쌓인다.
  let spare = [], lines = [], turn = 0, active = false, loading = false, sounding = false, tick, gate;

  function wake() {
    clearTimeout(sleep);
    if (!ctx) {
      ctx = musicAudioContext();
      if (!ctx) return false;
      out = ctx.createGain();
      out.gain.value = level;
      out.connect(ctx.destination);
      // 전화처럼 기기가 소리를 가져가면 멈춘 것으로 알린다.
      ctx.addEventListener('statechange', () => { if (sounding && ctx.state !== 'running') on.interrupted(); });
      // 효과음 장치처럼 앱을 내리거나 페이지를 떠나면 바로 쉰다.
      const hide = () => { ctx.suspend().catch(() => {}); };
      document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); });
      window.addEventListener('pagehide', hide);
      kind = document.createElement('audio').canPlayType('audio/ogg; codecs="opus"') ? 'ogg' : 'm4a';
    }
    ctx.resume().catch(() => { /* 막히면 gate 가 알린다. */ });
    return true;
  }

  /** 줄어드는 소리가 끝나면 장치를 쉬게 한다. */
  // 같은 장치를 기기 파일이 쓰는 동안(on.held)에는 쉬지 않는다.
  const used = () => active || on.held?.();
  const rest = () => { clearTimeout(sleep); sleep = setTimeout(() => { if (!used()) ctx.suspend().then(() => { if (used()) return ctx.resume(); }).catch(() => {}); }, 100); };

  const now = () => ctx.currentTime;
  const partLength = () => song.seconds / song.parts;
  const place = line => line.from + Math.max(0, Math.min(now(), line.end) - line.when);

  function part(index) {
    const url = `/game-mode/audio/music/${song.file}/${String(index).padStart(2, '0')}.${kind}`, own = packed;
    if (!own.has(url)) own.set(url, fetchAgain(url).then(response => {
      if (!response.ok) throw new Error(url + ' ' + response.status);
      return response.arrayBuffer();
    }).catch(error => { own.delete(url); throw error; }));
    return own.get(url);
  }

  /** 푼 소리를 비어 있는 자리로 옮기고, 푸느라 쓴 메모리는 바로 돌려준다. */
  function store(decoded) {
    const { numberOfChannels, length, sampleRate } = decoded;
    const at = spare.findIndex(buffer => buffer.length === length && buffer.numberOfChannels === numberOfChannels && buffer.sampleRate === sampleRate);
    const buffer = at < 0 ? ctx.createBuffer(numberOfChannels, length, sampleRate) : spare.splice(at, 1)[0];
    for (let i = 0; i < numberOfChannels; i++) buffer.copyToChannel(decoded.getChannelData(i), i);
    release(decoded);
    return buffer;
  }
  function release(decoded) {
    try { for (let i = 0; i < decoded.numberOfChannels; i++) decoded.getChannelData(i).buffer.transfer?.(0); }
    catch { /* 떼어 낼 수 없는 브라우저에서는 저절로 치워진다. */ }
  }

  function glide({ gain }, value) {
    const at = now();
    gain.cancelScheduledValues(at);
    gain.setValueAtTime(gain.value, at);
    gain.linearRampToValueAtTime(value, at + FADE);
  }
  const cut = line => { glide(line.fader, 0); line.source.stop(now() + FADE); };

  /** 조각 하나를 풀어 앞 조각의 끝에 건다. 앞 조각이 없거나 이미 끝났으면 바로 건다. */
  async function add(index, within = 0) {
    const mine = turn;
    loading = true;
    let decoded;
    try {
      // 푸는 쪽이 넘겨받은 자료를 비우므로 사본을 준다. 압축한 조각은 되풀이할 때 다시 받지 않게 남긴다.
      decoded = await ctx.decodeAudioData((await part(index)).slice(0));
    } catch {
      if (mine === turn) { halt(); on.failed(); }
      return;
    }
    if (mine !== turn) return release(decoded);
    loading = false;
    const last = lines.at(-1), rate = ctx.sampleRate;
    if (last && index === 0 && !on.again()) return release(decoded);
    const buffer = store(decoded);
    const when = Math.max(last?.end ?? 0, Math.ceil((now() + AHEAD) * rate) / rate), end = when + partLength() - within;
    const source = ctx.createBufferSource(), fader = ctx.createGain();
    source.buffer = buffer;
    source.connect(fader).connect(out);
    source.onended = () => { source.disconnect(); fader.disconnect(); if (spare.length < 2 && song) spare.push(buffer); };
    // 이웃한 조각은 같은 대목을 담고 있어, 하나를 줄이는 동안 다른 하나를 같은 만큼 키우면 크기가 그대로다.
    fader.gain.setValueAtTime(0, when);
    fader.gain.linearRampToValueAtTime(1, when + FADE);
    fader.gain.setValueAtTime(1, Math.max(end, when + FADE));
    fader.gain.linearRampToValueAtTime(0, Math.max(end, when + FADE) + FADE);
    source.start(when, EDGE + within, end - when + FADE);
    lines.push({ index, from: index * partLength() + within, when, end, source, fader });
  }

  function step() {
    while (lines.length > 1 && lines[1].when <= now()) lines.shift();
    const [line] = lines;
    if (!line) return;
    const last = lines.at(-1), final = last.index === song.parts - 1;
    if (now() >= line.end) {
      if (lines.length === 1 && final && !on.again()) { halt(); return on.ended(); }
      if (sounding && lines.length === 1) { sounding = false; on.waiting(); }
    } else if (now() >= line.when) {
      if (!sounding) { sounding = true; clearTimeout(gate); on.playing(); }
      if (active) on.time(place(line));
    }
    if (!active || loading) return;
    // 처음으로 돌아가는 조각을 걸어 둔 뒤에 한 곡 반복을 끄면 그 조각을 걷는다.
    if (lines.length > 1) { if (last.index === 0 && last.when > now() && !on.again()) cut(lines.pop()); }
    else if (!final || on.again()) add((last.index + 1) % song.parts);
  }

  /** 멈추고 풀어 둔 조각을 놓는다. 소리가 나던 중이면 그 위치(초)를 돌려준다. */
  function halt() {
    if (!active) return;
    const at = sounding && lines[0] ? place(lines[0]) : undefined;
    turn++;
    active = loading = sounding = false;
    clearInterval(tick); clearTimeout(gate);
    for (const line of lines) cut(line);
    lines = [];
    rest();
    return at;
  }

  return {
    halt,
    /** 곡을 바꿀 때 받아 둔 조각까지 버린다. */
    drop() { halt(); song = undefined; packed = new Map(); spare = []; },
    play(item, from) {
      halt();
      if (song !== item) { song = item; packed = new Map(); }
      if (!wake()) return on.failed();
      active = true;
      const index = Math.max(0, Math.min(song.parts - 1, Math.floor(from / partLength())));
      add(index, Math.max(0, Math.min(from - index * partLength(), partLength() - FADE)));
      tick = setInterval(step, 250);
      gate = setTimeout(() => { if (active && ctx.state !== 'running') { halt(); on.blocked(); } }, 1000);
    },
    /** 누른 김에 장치를 만들어 깨워 둔다. 유튜브 곡이 끝나고 저절로 이 곡으로 넘어올 때 iOS가 막지 않는다. */
    unlock() { if (!ctx && navigator.userActivation?.isActive !== false && wake()) rest(); },
    set level(value) {
      level = value;
      if (out) glide(out, value);
    },
  };
}

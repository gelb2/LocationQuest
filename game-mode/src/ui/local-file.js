// 정본: [음악 플레이어](../../README.md#음악-플레이어)
// 기기의 음악 파일과 정식 사운드트랙을 오디오 요소로 흘려 음악 전용 장치에 잇는다. 긴 곡도 통째로 풀지 않는다.
// 파일 하나를 처음부터 끝까지 그대로 틀고, 사용자의 음악 음량만 곱한다.
import { musicAudioContext } from '../audio/context.js';
import { dropSong, songOf } from './soundtrack.js';

/** `on`: playing·waiting·time·duration·ended·failed·blocked·interrupted 는 바뀐 상태를 받고, busy() 는 장치를 다른 곡이 쓰는지 답한다. */
export function localFile(on) {
  // held: 요소에 걸었거나 걸려고 받는 곡(기기 파일은 Blob, 사운드트랙은 파일 이름). at: 받는 동안 기다리는 자리.
  let ctx, out, element, url, held, at = 0, level = 0, wanted = false, sleep, gate, ear, wave, tail;

  function wake() {
    clearTimeout(sleep);
    if (!element) {
      ctx = musicAudioContext();
      if (!ctx) return false;
      element = document.createElement('audio');
      element.preload = 'metadata';
      out = ctx.createGain();
      out.gain.value = level;
      const source = ctx.createMediaElementSource(element);
      source.connect(out);
      ear = ctx.createAnalyser();
      wave = new Float32Array(ear.fftSize);
      source.connect(ear);
      out.connect(ctx.destination);
      const hear = (type, run) => element.addEventListener(type, () => { if (wanted) run(); });
      hear('playing', () => { clearTimeout(tail); on.playing(); });
      hear('waiting', () => on.waiting());
      hear('timeupdate', () => on.time(element.currentTime));
      hear('durationchange', () => { if (Number.isFinite(element.duration)) on.duration(element.duration); });
      hear('ended', () => drain(performance.now() + 1000));
      hear('error', fail);
      // 끝에서도 pause 가 온다. 그때는 ended 가 맡는다.
      hear('pause', () => { if (element.paused && !element.ended) on.interrupted(); });
      ctx.addEventListener('statechange', () => { if (wanted && !element.paused && ctx.state !== 'running') on.interrupted(); });
      window.addEventListener('pagehide', () => { if (url) ctx.suspend().catch(() => {}); });
    }
    ctx.resume().catch(() => { /* 막히면 gate 가 알린다. */ });
    return true;
  }
  /** WebKit은 곡이 끝났다고 알린 뒤에도 장치에 남은 소리를 더 낸다. 그 소리가 다 나온 뒤에 끝을 알려 맨 끝이 잘리지 않게 한다. */
  function drain(until) {
    ear.getFloatTimeDomainData(wave);
    if (performance.now() < until && wave.some(value => value)) tail = setTimeout(drain, 20, until);
    else on.ended();
  }
  const rest = () => { clearTimeout(sleep); sleep = setTimeout(() => { if (!wanted && !on.busy()) ctx.suspend().catch(() => {}); }, 100); };
  function halt() {
    if (!wanted) return;
    wanted = false;
    clearTimeout(gate);
    clearTimeout(tail);
    const from = url ? element.currentTime : at;
    element.pause();
    rest();
    return from;
  }
  function fail() {
    const broken = held;
    halt();
    if (typeof broken === 'string') { empty(); dropSong(broken); }
    on.failed();
  }
  function sound() {
    // 이미 울리는 곡을 처음부터 다시 틀면 WebKit은 playing 을 보내지 않는다. 재생 요청이 받아들여진 때에도 알린다.
    element.play().then(() => { if (wanted && !element.paused && element.readyState > 2) on.playing(); }, error => {
      if (!wanted || error.name === 'AbortError') return;
      if (error.name !== 'NotAllowedError') return fail();
      halt();
      on.blocked();
    });
  }
  function hang(blob) {
    url = URL.createObjectURL(blob);
    element.src = url;
  }
  function begin(from) {
    if (from > 0 || element.currentTime > 0) element.currentTime = from;
    sound();
  }
  function empty() {
    held = undefined;
    if (!url) return;
    element.removeAttribute('src');
    element.load();
    URL.revokeObjectURL(url);
    url = undefined;
  }

  return {
    halt,
    drop() { halt(); empty(); },
    play(item, from) {
      if (!wake()) return on.failed();
      const song = item.blob ?? item.audio;
      if (held !== song) {
        empty();
        held = song;
        if (item.blob) hang(item.blob);
      }
      wanted = true;
      clearTimeout(tail);
      clearTimeout(gate);
      gate = setTimeout(() => { if (wanted && ctx.state !== 'running') { halt(); on.blocked(); } }, 1000);
      if (url) return begin(from);
      at = from;
      // 누른 김에 요소를 깨워 둔다. 파일이 온 뒤에 틀어도 iOS가 막지 않는다.
      element.load();
      on.waiting();
      const mine = () => held === song && !url;
      songOf(song).then(blob => {
        if (!mine()) return;
        hang(blob);
        if (wanted) begin(at);
      }, () => { if (mine() && wanted) { halt(); on.failed(); } });
    },
    seek(seconds) {
      if (!url) { at = seconds; return; }
      clearTimeout(tail);
      element.currentTime = seconds;
      // 위치를 끄는 동안 곡이 끝나면 요소가 멈춰 있다. 놓은 자리에서 잇고, 끝에 놓았으면 끝난 것으로 알린다.
      if (wanted && element.paused) { if (seconds >= element.duration) on.ended(); else sound(); }
    },
    /** 누른 김에 요소와 장치를 깨워 둔다. 다른 곡이 끝나고 저절로 넘어올 때 iOS가 막지 않는다. */
    unlock() { if (!element && navigator.userActivation?.isActive !== false && wake()) { element.load(); rest(); } },
    set level(value) { level = value; if (out) out.gain.value = value; }
  };
}

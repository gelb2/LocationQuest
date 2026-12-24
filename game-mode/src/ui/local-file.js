// 정본: [음악 플레이어](../../README.md#음악-플레이어)
// 기기의 음악 파일을 오디오 요소로 흘려 음악 전용 장치에 잇는다. 긴 곡도 통째로 풀지 않는다.
import { musicAudioContext } from '../audio/context.js';

/** `on`: playing·waiting·time·duration·ended·failed·blocked·interrupted 는 바뀐 상태를 받고, busy() 는 장치를 다른 곡이 쓰는지 답한다. */
export function localFile(on) {
  let ctx, out, element, url, blob, level = 0, wanted = false, sleep, gate;

  function wake() {
    clearTimeout(sleep);
    if (!element) {
      ctx = musicAudioContext();
      if (!ctx) return false;
      element = document.createElement('audio');
      element.preload = 'metadata';
      out = ctx.createGain();
      out.gain.value = level;
      ctx.createMediaElementSource(element).connect(out);
      out.connect(ctx.destination);
      const hear = (type, run) => element.addEventListener(type, () => { if (wanted) run(); });
      hear('playing', () => on.playing());
      hear('waiting', () => on.waiting());
      hear('timeupdate', () => on.time(element.currentTime));
      hear('durationchange', () => { if (Number.isFinite(element.duration)) on.duration(element.duration); });
      hear('ended', () => on.ended());
      hear('error', () => { halt(); on.failed(); });
      // 끝에서도 pause 가 온다. 그때는 ended 가 맡는다.
      hear('pause', () => { if (element.paused && !element.ended) on.interrupted(); });
      ctx.addEventListener('statechange', () => { if (wanted && !element.paused && ctx.state !== 'running') on.interrupted(); });
      window.addEventListener('pagehide', () => { if (url) ctx.suspend().catch(() => {}); });
    }
    ctx.resume().catch(() => { /* 막히면 gate 가 알린다. */ });
    return true;
  }
  const rest = () => { clearTimeout(sleep); sleep = setTimeout(() => { if (!wanted && !on.busy()) ctx.suspend().catch(() => {}); }, 100); };
  function halt() {
    if (!wanted) return;
    wanted = false;
    clearTimeout(gate);
    const at = element.currentTime;
    element.pause();
    rest();
    return at;
  }
  function sound() {
    element.play().catch(error => {
      if (!wanted || error.name === 'AbortError') return;
      halt();
      if (error.name === 'NotAllowedError') on.blocked(); else on.failed();
    });
  }
  function empty() {
    if (!url) return;
    element.removeAttribute('src');
    element.load();
    URL.revokeObjectURL(url);
    url = blob = undefined;
  }

  return {
    halt,
    drop() { halt(); empty(); },
    play(item, from) {
      if (!wake()) return on.failed();
      if (blob !== item.blob) {
        empty();
        blob = item.blob;
        url = URL.createObjectURL(blob);
        element.src = url;
      }
      wanted = true;
      if (from > 0 || element.currentTime > 0) element.currentTime = from;
      sound();
      clearTimeout(gate);
      gate = setTimeout(() => { if (wanted && ctx.state !== 'running') { halt(); on.blocked(); } }, 1000);
    },
    seek(seconds) {
      if (!url) return;
      element.currentTime = seconds;
      // 위치를 끄는 동안 곡이 끝나면 요소가 멈춰 있다. 놓은 자리에서 잇고, 끝에 놓았으면 끝난 것으로 알린다.
      if (wanted && element.paused) { if (seconds >= element.duration) on.ended(); else sound(); }
    },
    /** 누른 김에 요소와 장치를 깨워 둔다. 다른 곡이 끝나고 저절로 넘어올 때 iOS가 막지 않는다. */
    unlock() { if (!element && navigator.userActivation?.isActive !== false && wake()) { element.load(); rest(); } },
    set level(value) { level = value; if (out) out.gain.value = value; }
  };
}

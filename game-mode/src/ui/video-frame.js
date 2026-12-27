// 정본: [음악 플레이어](../../../design/BATTLE-CANON.md#음악-플레이어)
// 사용자가 연결한 유튜브 영상·재생목록을 보이는 칸의 액자로 연다. 재생과 멈춤은 유튜브의 조작 단추가 맡고,
// 기본 곡처럼 유튜브 스크립트 없이 메시지로 상태·제목·시각을 받는다.
const HOST = 'https://www.youtube.com';

/** 액자 주소. item 의 ID 는 youtube-link.mjs 가 형식을 검사한 값이다. */
export function videoSource(item, { origin, autoplay, start } = {}) {
  const list = item.kind === 'playlist', [first, ...rest] = item.videos ?? [];
  const path = first ? '/' + encodeURIComponent(first) : list ? '' : '/' + encodeURIComponent(item.id);
  return `${HOST}/embed${path}?` + new URLSearchParams({
    ...(list && !first && { listType: 'playlist', list: item.id }),
    // 영상 번호를 늘어놓은 목록은 액자의 playlist 매개변수로 잇는다.
    ...(rest.length && { playlist: rest.join(',') }),
    enablejsapi: 1, playsinline: 1, rel: 0, origin,
    ...(autoplay && { autoplay: 1 }),
    ...(!list && start >= 1 && { start: Math.floor(start) })
  });
}

/** `on`: ready·playing·paused·waiting·ended·failed(code)·blocked·title(글)·time(초, 길이, 목록 번호). */
export function videoFrame(box, on) {
  let frame, key, ready = false, beat, limit, state, index = 0, count = 0, resume, auto, sound;
  const post = data => frame?.contentWindow?.postMessage(JSON.stringify({ ...data, id: 1, channel: 'widget' }), HOST);
  const send = (func, ...args) => post({ event: 'command', func, args });
  const mix = () => {
    if (!ready || !sound) return;
    if (sound.muted) send('mute');
    send('setVolume', sound.volume);
    if (!sound.muted) send('unMute');
  };
  function drop() {
    clearInterval(beat); clearTimeout(limit);
    frame?.remove();
    frame = key = state = resume = undefined;
    ready = false; index = count = 0;
  }
  function load(item, { autoplay = false, start = 0, at } = {}) {
    drop();
    frame = document.createElement('iframe');
    key = item.key; auto = autoplay; resume = at > 0 ? at : undefined;
    frame.allow = 'autoplay; encrypted-media; fullscreen'; frame.title = 'YouTube'; frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.src = videoSource(item, { origin: location.origin, autoplay, start });
    const incoming = frame;
    incoming.addEventListener('load', () => {
      if (frame !== incoming || ready) return;
      post({ event: 'listening' });
      beat = setInterval(() => post({ event: 'listening' }), 250);
    }, { once: true });
    box.replaceChildren(incoming);
    // 답하지 않은 액자는 치운다. 재생을 다시 누르면 새로 연다.
    limit = setTimeout(() => { drop(); on.failed(); }, 15000);
  }

  addEventListener('message', ({ origin, source, data }) => {
    if (origin !== HOST || !frame || source !== frame.contentWindow || typeof data !== 'string') return;
    let told; try { told = JSON.parse(data); } catch { return; }
    if (!ready && (told.event === 'onReady' || told.event === 'initialDelivery')) {
      ready = true; clearInterval(beat); clearTimeout(limit);
      for (const event of ['onStateChange', 'onError', 'onAutoplayBlocked']) send('addEventListener', event);
      mix();
      if (resume !== undefined && auto) send('playVideoAt', resume);
      on.ready();
    }
    if (told.event === 'onError') return on.failed(told.info);
    if (told.event === 'onAutoplayBlocked') return on.blocked();
    const info = told.event === 'onStateChange' ? { playerState: told.info } : told.info;
    if (!info || typeof info !== 'object') return;
    if (Array.isArray(info.playlist)) count = info.playlist.length;
    if (Number.isInteger(info.playlistIndex) && info.playlistIndex >= 0) index = info.playlistIndex;
    const title = info.videoData?.title;
    if (typeof title === 'string' && title.trim()) on.title(title.trim().slice(0, 300));
    if (Number.isFinite(info.currentTime) && info.currentTime >= 0) on.time(info.currentTime, info.duration, index);
    const next = info.playerState;
    if (!Number.isInteger(next) || next === state) return;
    state = next;
    if (next === 1) on.playing();
    else if (next === 2) on.paused();
    else if (next === 3) on.waiting();
    // 재생목록의 중간 곡이 끝난 것은 액자가 다음 곡으로 잇는다.
    else if (next === 0 && !(index < count - 1)) on.ended();
  });

  return {
    drop,
    /** 칸을 보일 때 액자를 만들어 둔다. */
    prepare(item, from) { if (key !== item.key) load(item, from); },
    play(item, from) {
      if (key !== item.key) return load(item, { ...from, autoplay: true });
      if (ready) send('playVideo'); else auto = true;
    },
    replay(item) {
      if (item.kind === 'playlist') return send('playVideoAt', 0);
      send('seekTo', 0, true); send('playVideo');
    },
    halt() { auto = false; if (ready) send('pauseVideo'); },
    level(volume, muted) { sound = { volume, muted }; mix(); }
  };
}

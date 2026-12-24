// 정본: [음악 플레이어](../../README.md#음악-플레이어)
// 유튜브 곡과 우리 서버의 곡(song-file.js)을 트는 작은 플레이어. 모양과 동작은 sass.studio 매거진의 플레이어와 같고 색만 다르다. 지도와 게임 모드가 이 파일 하나를 쓴다.
// 화면과 단추는 두 종류가 같다. 곡을 바꿀 때 앞 곡의 액자나 조각을 걷어 함께 울리지 않는다.
// 유튜브 스크립트를 받지 않는다: 액자(iframe)에 정해진 메시지를 보내 재생하고, 액자가 보내는 시각과 상태를 받는다. 액자는 플레이어를 조작하거나 재생하던 곡을 복구할 때 만든다.
import tracks from './music-tracks.json' with { type: 'json' };
import { mix, mixChanges, soundLevel } from '../audio/mix.js';
import { musicErrorRecovery } from './music-recovery.mjs';
import { songFile } from './song-file.js';
import './music-player.css';
import { icon as battleIcon } from '../../../game-map/src/battle/icons.js';
import { boxOf, screenHeight, screenWidth } from '../landscape.js';

const HOST = 'https://www.youtube.com', PLACE = 'lq-music-position', TRACK = 'lq-music-track', OPEN = 'lq-music-open', MODE = 'lq-music-mode';
/** 곡이 끝난 뒤: 목록을 되풀이, 한 곡을 되풀이, 목록 끝에서 멈춤. */
const modes = [['all', '전체 반복'], ['one', '한 곡 반복'], ['once', '목록 끝까지 한 번']];
/** 곡이 끝나면 틀 곡의 번호. 멈출 때는 -1. */
export const musicNext = (mode, track, count) => mode === 'one' ? track : mode === 'once' && track === count - 1 ? -1 : (track + 1) % count;
const words = { loading: 'Loading', retry: '재생을 다시 눌러 주세요', error: '재생할 수 없습니다' };
const keep = { get: key => { try { return localStorage.getItem(key); } catch { return null; } }, set: (key, value) => { try { value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value); } catch { /* 저장 못 해도 재생에는 영향 없음 */ } } };

/** 저장하고 되찾을 때 쓰는 곡 이름. 유튜브 곡은 영상 ID, 우리 서버의 곡은 파일 이름이다. */
export const musicId = item => item.videoId ?? item.file;
export const musicTime = value => { const s = Math.max(0, Math.floor(value || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
export const musicPlace = (x, y, width, height, vw, vh) => ({ x: Math.max(8, Math.min(x, vw - width - 8)), y: Math.max(8, Math.min(y, vh - height - 8)) });

const icon = { play: '<path d="m8 5 11 7-11 7z"/>', pause: '<path d="M7 5h3v14H7zm7 0h3v14h-3z"/>',
  all: '<path d="M7 7h10v3l4-4-4-4v3H5v6h2zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2z"/>', one: '<path d="M7 7h10v3l4-4-4-4v3H5v6h2zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2zm-4-2V9h-1l-2 1v1h1.5v4z"/>', once: '<path d="M4 6h13v2H4zm0 4h13v2H4zm0 4h8v2H4zm10 0v7l6-3.5z"/>' };

/** `home` 은 ♪ 단추를 둘 요소. 좁은 화면에서는 접힌 채로 시작한다. */
export function mountMusicPlayer(home = document.body, { collapsed = false, bounded = false, recovery, recoverErrors = false } = {}) {
  const dock = document.createElement('aside'), key = document.createElement('button');
  const space = bounded ? document.createElement('div') : null;
  if (space) space.className = 'music-space';
  // 지도는 탐색과 전투가 한 페이지다. 상자는 처음부터 두고 지금 화면에 따라 자리와 저장 위치를 고른다(액자를 옮기면 곡이 끊긴다).
  const inBattle = () => Boolean(space) && document.body.hasAttribute('data-battle');
  const placeKey = () => inBattle() ? 'lq-battle-music-position' : PLACE;
  key.type = 'button'; key.className = 'music-key'; key.innerHTML = '<span aria-hidden="true">♪</span>' + battleIcon('music'); key.dataset.sayLabel = '음악 플레이어'; key.setAttribute('aria-label', '음악 플레이어');
  dock.className = 'music-player'; dock.setAttribute('aria-label', '음악 플레이어');
  dock.innerHTML = `
    <div class="music-heading">
      <button type="button" class="music-handle" aria-label="플레이어 이동. 방향키로 이동, Home 키로 위치 초기화" title="플레이어 이동"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 5h10M3 8h10M3 11h10"/></svg></button>
      <button type="button" class="music-title" data-do="list" aria-expanded="false" title="곡 목록"></button>
      <span class="music-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
    </div>
    <ul class="music-list" aria-label="곡 목록" hidden></ul>
    <div class="music-controls">
      <button type="button" data-do="play"><svg viewBox="0 0 24 24" aria-hidden="true"></svg></button>
      <button type="button" data-do="restart" aria-label="처음부터 재생" title="처음부터 재생"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h2v14H5zm13 0L8 12l10 7z"/></svg></button>
      <button type="button" data-do="next" aria-label="다음 곡" title="다음 곡"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 5h2v14h-2zM6 5l10 7L6 19z"/></svg></button>
      <button type="button" data-do="mode"><svg viewBox="0 0 24 24" aria-hidden="true"></svg></button>
      <div class="music-timeline"><input type="range" min="0" max="1" step="0.1" value="0" aria-label="재생 위치"><div class="music-times"><span>0:00</span><span>—:—</span></div></div>
    </div>
    <p role="status" class="music-status" hidden></p>
    <div class="music-engine" aria-hidden="true"></div>`;
  const at = selector => dock.querySelector(selector), title = at('.music-title'), list = at('.music-list'), modeKey = at('[data-do=mode]'), play = at('[data-do=play]'), range = at('input'), [now, full] = at('.music-times').children, note = at('.music-status'), engine = at('.music-engine');
  const restored = tracks.findIndex(item => musicId(item) === recovery?.videoId);
  if (restored < 0) recovery = undefined;
  let track = restored >= 0 ? restored : Math.max(0, tracks.findIndex(item => musicId(item) === keep.get(TRACK)));
  let frame, ready = false, wants = false, seeking = false, pending, failed = false, beat, limit, stall, flash;
  let mode = modes.some(([id]) => id === keep.get(MODE)) ? keep.get(MODE) : 'all';
  let audible, volume, muted;
  let live = recovery?.live ?? false, duration = recovery?.duration ?? tracks[track].seconds ?? 0;
  let resumeAt = recovery?.seconds, position = resumeAt ?? 0;
  let used = Boolean(recovery), retry, playerState;
  const errors = musicErrorRecovery(recovery?.recovering === true && recovery.playing);
  const cancelRetry = () => { retry?.abort(); retry = undefined; };
  const snapshot = () => {
    if (!used) return;
    const playing = wants || Boolean(retry);
    return { videoId: musicId(tracks[track]), seconds: live ? 0 : position, playing, live, duration,
      ...(playing && errors.pending && { recovering: true }) };
  };

  const filed = () => Boolean(tracks[track].file);
  const song = songFile({
    again: () => mode === 'one',
    playing() {
      if (!wants || document.hidden) return stop();
      resumeAt = undefined;
      cancelRetry();
      clearTimeout(limit);
      say('playing');
    },
    waiting() { say('loading'); limitFile(); },
    time: seconds => show(seeking ? +range.value : seconds),
    ended, failed: () => fail(), interrupted: () => stop(),
    blocked() { clearTimeout(limit); wants = false; say('retry'); }
  });
  const limitFile = () => { clearTimeout(limit); limit = setTimeout(fail, 15000); };
  const playFile = () => { limitFile(); song.play(tracks[track], position); };

  function announce(force = false) {
    const on = dock.dataset.playing === 'true' && soundLevel('music') > 0;
    if (!force && audible === on) return;
    audible = on;
    window.dispatchEvent(new CustomEvent('lq:music-playing', { detail: on }));
  }
  const say = status => {
    dock.dataset.playing = String(status === 'playing');
    announce();
    note.hidden = !words[status]; note.textContent = words[status] ?? '';
    play.querySelector('svg').innerHTML = wants ? icon.pause : icon.play;
    play.setAttribute('aria-label', wants ? '일시정지' : '재생'); play.title = wants ? '일시정지' : '재생';
    key.dataset.playing = String(status === 'playing');
  };
  const send = (func, ...args) => frame?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args, id: 1, channel: 'widget' }), HOST);
  function applyMix() {
    if (ready) {
      const nextVolume = Math.round(mix.music * 100), nextMuted = mix.musicMute || nextVolume === 0;
      if (nextMuted && !muted) send('mute');
      if (volume !== nextVolume) send('setVolume', nextVolume);
      if (!nextMuted && muted !== false) send('unMute');
      volume = nextVolume; muted = nextMuted;
    }
    if (filed()) song.level = soundLevel('music') * tracks[track].gain;
    announce();
  }
  mixChanges.addEventListener('change', applyMix);
  const show = seconds => {
    position = seconds;
    now.textContent = live ? 'LIVE' : musicTime(seconds); full.textContent = live ? '' : duration ? musicTime(duration) : '—:—';
    range.max = duration || 1; range.disabled = live || !duration; if (!seeking) range.value = live ? 0 : Math.min(seconds, duration || 1);
    range.style.setProperty('--played', (duration && !live ? seconds / duration * 100 : 0) + '%');
  };
  function name() {
    title.textContent = tracks[track].title;
    [...list.children].forEach((row, i) => row.firstElementChild.setAttribute('aria-current', String(i === track)));
  }
  function dropFrame() {
    cancelRetry();
    playerState = undefined;
    errors.interrupt();
    clearInterval(beat); clearTimeout(limit); clearTimeout(stall);
    song.drop();
    frame?.remove(); frame = undefined; ready = false; pending = undefined;
  }
  function fail(code) {
    // 영상 오류는 곡을 바꾼 것이 아니다. 사용자가 듣던 곡의 위치와 길이를 남긴다.
    if (used) resumeAt = live ? 0 : position;
    const recover = recoverErrors && wants && !document.hidden && errors.begin(code);
    if (recover && ready) {
      // 새 액자는 첫 재생을 다시 차단할 수 있다. 사용자가 재생한 액자에서 같은 곡만 다시 불러온다.
      playerState = undefined;
      pending = live ? undefined : { to: resumeAt, until: Date.now() + 15000 };
      allowRetry();
      say('loading');
      send('loadVideoById', { videoId: tracks[track].videoId, ...(!live && { startSeconds: resumeAt }) });
      return watchStart();
    }
    // 6초가 지나면 wants가 꺼져도 입력을 기다린다. 액자를 치우기 전에 그 요청을 읽는다.
    const requested = wants || Boolean(retry);
    dropFrame();
    if (recover) return start();
    failed = requested && !document.hidden;
    wants = false;
    if (!failed) say('paused');
    else say(code === 5 || code === '5' ? 'retry' : 'error');
  }
  /** 액자를 만든다. 액자가 답할 때까지 듣고 있다고 알린다. */
  function prepare() {
    if (frame || filed()) return;
    frame = document.createElement('iframe');
    frame.allow = 'autoplay; encrypted-media; fullscreen'; frame.tabIndex = -1; frame.title = 'YouTube'; frame.referrerPolicy = 'strict-origin-when-cross-origin';
    // 복구할 때는 음량을 적용하고 위치를 옮긴 뒤 재생한다.
    frame.src = `${HOST}/embed/${tracks[track].videoId}?` + new URLSearchParams({
      enablejsapi: 1, playsinline: 1, rel: 0, controls: 0, origin: location.origin,
      ...(wants && resumeAt === undefined && { autoplay: 1 }),
      ...(resumeAt && !live && { start: Math.floor(resumeAt) }),
      ...(soundLevel('music') === 0 && { mute: 1 })
    });
    const incoming = frame;
    incoming.addEventListener('load', () => {
      if (frame !== incoming || ready) return;
      const listen = () => incoming.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), HOST);
      listen();
      beat = setInterval(listen, 250);
    }, { once: true });
    engine.replaceChildren(incoming);
    limit = setTimeout(fail, 15000);
  }
  function playReady() {
    // 재생만 차단됐으면 이미 옮긴 위치를 다시 찾지 않는다.
    if (resumeAt !== undefined && !live && (pending?.to !== resumeAt || pending.offTarget)) seek(resumeAt);
    else send('playVideo');
  }
  function allowRetry() {
    if (retry) return;
    retry = new AbortController();
    // 자동 재생을 막는 브라우저에서는 다음 지도 조작으로 같은 액자에서 이어 듣는다.
    const continuePlaying = event => {
      if (wants || !event.isTrusted || event.repeat || document.hidden || key.contains(event.target) || dock.contains(event.target)) return;
      start();
    };
    for (const type of ['pointerup', 'keydown']) addEventListener(type, continuePlaying, { capture: true, signal: retry.signal });
  }
  function start() {
    if (failed) errors.reset();
    used = true;
    if (resumeAt !== undefined) allowRetry();
    wants = true; failed = false; window.dispatchEvent(new CustomEvent('lq:music', { detail: 'player' })); say('loading');
    if (filed()) return playFile();
    if (tracks.some(item => item.file)) song.unlock();
    prepare();
    if (ready) playReady();
    watchStart();
  }
  function watchStart() {
    clearTimeout(stall); stall = setTimeout(() => { if (wants && ready && dock.dataset.playing !== 'true') { wants = false; say('retry'); } }, 6000);
  }
  function stop() {
    cancelRetry();
    wants = failed = false;
    errors.reset();
    clearTimeout(stall);
    if (filed()) { clearTimeout(limit); show(song.halt() ?? position); } else send('pauseVideo');
    say('paused');
  }
  function seek(seconds) {
    if (live) return;
    errors.interrupt();
    if (filed()) {
      show(seconds);
      if (wants) playFile();
      return;
    }
    if (resumeAt !== undefined) {
      resumeAt = seconds;
      if (!wants || !ready) return show(seconds);
    }
    if (!ready) return;
    pending = { to: seconds, until: Date.now() + 15000 };
    send('seekTo', seconds, true);
    show(seconds);
    if (wants) send('playVideo');
  }
  function choose(index, picked = true) {
    wants ||= failed;
    failed = false;
    errors.reset();
    track = (index + tracks.length) % tracks.length;
    if (picked) keep.set(TRACK, musicId(tracks[track]));
    dropFrame();
    resumeAt = undefined; live = false; duration = tracks[track].seconds ?? 0;
    applyMix();
    show(0); name();
    if (wants) start(); else say('idle');
  }

  function ended() {
    if (!wants || document.hidden || seeking || resumeAt !== undefined) return;
    const next = musicNext(mode, track, tracks.length);
    if (next < 0) { wants = false; choose(0, false); } else if (next === track && ready) seek(0); else choose(next, false);
  }
  function setMode(id, tell) {
    mode = id; const label = modes.find(each => each[0] === id)[1];
    modeKey.querySelector('svg').innerHTML = icon[id]; modeKey.title = label; modeKey.setAttribute('aria-label', '이어 듣기: ' + label);
    if (!tell) return;
    keep.set(MODE, id); note.textContent = label; note.hidden = false;
    clearTimeout(flash); flash = setTimeout(() => { if (note.textContent === label) note.hidden = true; }, 1400);
  }
  function unfold(on) {
    list.hidden = !on; title.setAttribute('aria-expanded', String(on));
    if (!inBattle() && dock.style.top) placed();
    // 낮은 화면에서는 목록이 다 펴지지 않는다. 듣던 곡이 보이게 민다.
    if (on) { const row = list.children[track]; list.scrollTop = row.offsetTop + row.offsetHeight - list.offsetTop - list.clientHeight; }
  }

  addEventListener('message', ({ origin, source, data }) => {
    if (origin !== HOST || !frame || source !== frame.contentWindow || typeof data !== 'string') return;
    let told; try { told = JSON.parse(data); } catch { return; }
    if (!ready && (told.event === 'onReady' || told.event === 'initialDelivery')) {
      ready = true; clearInterval(beat); clearTimeout(limit);
      for (const event of ['onStateChange', 'onError', 'onAutoplayBlocked']) frame.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'addEventListener', args: [event], id: 1, channel: 'widget' }), HOST);
      volume = muted = undefined;
      applyMix();
      if (wants) playReady(); else say('idle');
    }
    if (told.event === 'onAutoplayBlocked' && retry) {
      errors.interrupt();
      clearTimeout(stall); wants = false; say('retry'); return;
    }
    if (told.event === 'onError') return fail(told.info);
    const info = told.event === 'onStateChange' ? { playerState: told.info } : told.info;
    if (!info || typeof info !== 'object') return;
    const previousState = playerState;
    if (Number.isInteger(info.playerState)) {
      playerState = info.playerState;
      if (playerState !== 1) errors.interrupt();
    }
    if (info.videoData) live = info.videoData.isLive === true;
    if (info.duration) duration = info.duration;
    if (Number.isFinite(info.currentTime) && info.currentTime >= 0) {
      if (resumeAt !== undefined) {
        // 차단 알림보다 먼저 0초를 받을 수도 있다. 마지막으로 확인한 위치가 다를 때만 다시 옮긴다.
        if (pending) pending.offTarget = Math.abs(info.currentTime - pending.to) > .5;
      } else {
        // 옮긴 자리로 갈 때까지 액자는 옛 시각을 보낸다.
        if (pending && Math.abs(info.currentTime - pending.to) > 2 && Date.now() < pending.until) return;
        // 오류 직전의 0초 응답으로 마지막 정상 위치를 덮지 않는다.
        // 직접 옮기거나 처음부터 반복할 때는 seek가 이미 위치를 바꿨다.
        if (recoverErrors && !live && !seeking && info.currentTime < position) {
          errors.interrupt();
        } else {
          pending = undefined;
          show(seeking ? +range.value : info.currentTime);
          if (errors.pending && !seeking && wants && !document.hidden && playerState === 1) {
            errors.progress(info.currentTime, performance.now());
          }
        }
      }
    }
    if (Number.isInteger(info.playerState)) {
      const state = info.playerState;
      // 종료 알림과 같은 상태를 담은 시각 보고가 연달아 와도 한 번만 반복한다.
      if (state === 0 && previousState !== 0) return ended();
      if (state === 1) {
        if ((!wants && !retry) || document.hidden) return stop();
        wants = true;
        resumeAt = undefined;
        cancelRetry();
        clearTimeout(stall);
        say('playing');
      } else if (state === 3 && wants) say('loading');
      else if (state === 2 && !wants && !retry) say('paused');
    }
  });

  // 조작
  const acts = { play: () => wants ? stop() : start(), restart: () => { seek(0); if (!wants || !filed()) start(); }, next: () => choose(track + 1), mode: () => setMode(modes[(modes.findIndex(([id]) => id === mode) + 1) % modes.length][0], true), list: () => unfold(list.hidden) };
  dock.addEventListener('click', event => acts[event.target.closest('[data-do]')?.dataset.do]?.());
  tracks.forEach((item, i) => {
    const row = document.createElement('li'), pick = document.createElement('button'), out = document.createElement('a');
    pick.type = 'button'; pick.textContent = item.title; pick.addEventListener('click', () => { wants = true; unfold(false); choose(i); });
    row.append(pick); list.append(row);
    if (!item.videoId) return;
    out.href = HOST + '/watch?v=' + item.videoId; out.target = '_blank'; out.rel = 'noopener'; out.textContent = '↗'; out.title = 'YouTube에서 열기'; out.setAttribute('aria-label', item.title + ' YouTube에서 열기');
    row.append(out);
  });
  range.addEventListener('pointerdown', () => { seeking = true; });
  range.addEventListener('input', () => { show(+range.value); if (!seeking) seek(+range.value); });
  const release = () => { if (seeking) { seeking = false; seek(+range.value); } };
  for (const type of ['pointerup', 'blur', 'change']) range.addEventListener(type, release);
  // 게임의 조작(키보드 주행, 지도 끌기)에 플레이어를 만진 것이 새지 않게 한다.
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'touchstart', 'wheel']) dock.addEventListener(type, event => event.stopPropagation(), { passive: true });
  // 음량·재생 위치를 만진 뒤에도 초점이 남는다. 플레이어가 쓰지 않는 주행 키(W·A·S·D)는 게임으로 보낸다.
  for (const type of ['keydown', 'keyup']) dock.addEventListener(type, event => { if (!/^Key[WASD]$/.test(event.code)) event.stopPropagation(); }, { passive: true });
  dock.addEventListener('pointerenter', prepare, { once: true });

  function place(to) {
    if (inBattle()) {
      dock.style.setProperty('--music-x', to.x + '%');
      dock.style.setProperty('--music-y', to.y + '%');
    } else {
      Object.assign(dock.style, { position: 'fixed', left: to.x + 'px', top: to.y + 'px', right: 'auto', bottom: 'auto' });
    }
  }
  function move(x, y) {
    const box = boxOf(dock);
    let to;
    if (inBattle()) {
      const area = boxOf(space);
      const share = (offset, room) => room > 0 ? Math.max(0, Math.min(100, 100 * offset / room)) : 0;
      to = { x: share(x - area.left, area.width - box.width), y: share(y - area.top, area.height - box.height) };
    } else {
      to = musicPlace(x, y, box.width, box.height, screenWidth(), screenHeight());
    }
    place(to);
    if (drag) drag.to = to;
    else keep.set(placeKey(), JSON.stringify(to));
  }
  const unplace = () => {
    Object.assign(dock.style, { position: '', left: '', top: '', right: '', bottom: '' });
    dock.style.removeProperty('--music-x'); dock.style.removeProperty('--music-y');
  };
  const home0 = () => { unplace(); keep.set(placeKey(), null); };
  const handle = at('.music-handle'); let drag;
  handle.addEventListener('pointerdown', event => { if (event.button) return; const box = boxOf(dock); drag = { x: event.clientX - box.x, y: event.clientY - box.y, id: event.pointerId }; handle.setPointerCapture(event.pointerId); event.preventDefault(); });
  handle.addEventListener('pointermove', event => { if (drag?.id === event.pointerId) move(event.clientX - drag.x, event.clientY - drag.y); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) handle.addEventListener(type, event => {
    if (event.pointerId !== drag?.id) return;
    const to = drag.to;
    drag = undefined;
    if (type === 'pointercancel') placed();
    else if (to) keep.set(placeKey(), JSON.stringify(to));
  });
  handle.addEventListener('keydown', event => {
    if (event.key === 'Home') { event.preventDefault(); return home0(); }
    const step = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[event.key];
    if (step) { event.preventDefault(); const box = boxOf(dock); move(box.x + step[0], box.y + step[1]); }
  });
  const placed = () => {
    try {
      const p = JSON.parse(keep.get(placeKey()));
      if (!Number.isFinite(p?.x) || !Number.isFinite(p?.y)) return;
      const box = boxOf(dock);
      const clamp = value => Math.max(0, Math.min(100, value));
      place(inBattle() ? { x: clamp(p.x), y: clamp(p.y) } : musicPlace(p.x, p.y, box.width, box.height, screenWidth(), screenHeight()));
    } catch { /* 저장값이 깨짐: 처음 자리 */ }
  };

  const open = on => { dock.hidden = !on; key.setAttribute('aria-expanded', String(on)); if (on) { placed(); if (resumeAt !== undefined || matchMedia('(pointer: coarse)').matches) prepare(); } };
  key.addEventListener('click', () => { open(dock.hidden); keep.set(OPEN, dock.hidden ? '0' : '1'); });
  addEventListener('resize', () => { if (!dock.hidden) placed(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && (wants || retry || failed)) stop(); });
  // 게임 배경음악이 켜지면 멈춘다. 이쪽을 틀면 게임 쪽이 멈춘다(ui/panel.js).
  addEventListener('lq:music', ({ detail }) => { if (detail === 'game' && (wants || retry || failed)) stop(); });

  applyMix(); name(); show(position); say('idle'); setMode(mode);
  if (space) space.append(dock);
  home.append(key, space ?? dock);
  const saved = keep.get(OPEN); open(!collapsed && (saved ? saved === '1' : matchMedia('(min-width: 768px) and (pointer: fine)').matches));
  if (recovery?.playing) {
    if (document.hidden) allowRetry();
    else start();
  }
  if (space) new MutationObserver(() => { unplace(); if (!dock.hidden) placed(); }).observe(document.body, { attributes: true, attributeFilter: ['data-battle'] });
  return { dock, key, snapshot, syncPlayback: () => announce(true), fold: () => open(false) };
}

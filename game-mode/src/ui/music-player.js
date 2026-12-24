// 정본: [음악 플레이어](../../README.md#음악-플레이어)
// 유튜브 곡과 우리 서버의 곡(song-file.js)을 트는 작은 플레이어. 모양과 동작은 sass.studio 매거진의 플레이어와 같고 색만 다르다. 지도와 게임 모드가 이 파일 하나를 쓴다.
// 화면과 단추는 두 종류가 같다. 곡을 바꿀 때 앞 곡의 액자나 조각을 걷어 함께 울리지 않는다.
// 유튜브 스크립트를 받지 않는다: 액자(iframe)에 정해진 메시지를 보내 재생하고, 액자가 보내는 시각과 상태를 받는다. 액자는 플레이어를 조작하거나 재생하던 곡을 복구할 때 만든다.
import tracks from './music-tracks.json' with { type: 'json' };
import { mix, mixChanges, soundLevel } from '../audio/mix.js';
import { musicErrorRecovery } from './music-recovery.mjs';
import { songFile } from './song-file.js';
import { localFile } from './local-file.js';
import { videoFrame } from './video-frame.js';
import { audioFile, fileRecord, fileTrack, removeFile, storeFile, storedFiles } from './user-files.mjs';
import { parseYouTube, removeYouTube, saveYouTube, unlinkYouTube, youtubeItems, youtubePage, youtubeTrack } from './youtube-link.mjs';
import { takeReturn } from './youtube-account.mjs';
import { youtubePanel } from './youtube-panel.js';
import './music-player.css';
import { ownIcon } from '../../../game-map/src/battle/icons.js';
import { sayBoth as word } from '../../../game-map/src/battle/copy/index.js';
import { boxOf, screenHeight, screenWidth } from '../landscape.js';

const HOST = 'https://www.youtube.com', PLACE = 'lq-music-position', TRACK = 'lq-music-track', OPEN = 'lq-music-open', MODE = 'lq-music-mode';
/** 곡이 끝난 뒤: 목록을 되풀이, 한 곡을 되풀이, 목록 끝에서 멈춤. */
const modes = [['all', '전체 반복'], ['one', '한 곡 반복'], ['once', '목록 끝까지 한 번']];
/** 곡이 끝나면 틀 곡의 번호. 멈출 때는 -1. */
export const musicNext = (mode, track, count) => mode === 'one' ? track : mode === 'once' && track === count - 1 ? -1 : (track + 1) % count;
const words = { loading: 'Loading', retry: '재생을 다시 눌러 주세요', error: '재생할 수 없습니다',
  file: '이 파일은 재생할 수 없습니다', unsaved: '저장하지 못했습니다', address: '유튜브 영상이나 재생목록 주소를 넣어 주세요',
  embed: '이 영상은 여기서 틀 수 없습니다', gone: '영상이 없거나 비공개입니다', wrong: '주소를 다시 확인해 주세요',
  player: 'YouTube 재생기를 열지 못했습니다', offline: '인터넷에 연결해 주세요' };
/** 유튜브 액자가 알린 오류의 말. 번호가 없으면 액자가 답하지 않은 것이다. */
const videoError = code => ({ 2: 'wrong', 5: 'retry', 100: 'gone', 101: 'embed', 150: 'embed' })[code] ?? (navigator.onLine === false ? 'offline' : 'player');
/** 휴대전화에서 영상 칸(200px)이 들어가는 화면 높이와 상자 너비, 곡 목록 두 줄까지 함께 들어가는 화면 높이. */
const VIDEO_TALL = 344, VIDEO_WIDE = 204, LIST_TALL = 357;
const keep = { get: key => { try { return localStorage.getItem(key); } catch { return null; } }, set: (key, value) => { try { value === null ? localStorage.removeItem(key) : localStorage.setItem(key, value); } catch { /* 저장 못 해도 재생에는 영향 없음 */ } } };

/** 저장하고 되찾을 때 쓰는 곡 이름. 유튜브 곡은 영상 ID, 우리 서버의 곡은 파일 이름, 직접 연결한 곡은 key 다. */
export const musicId = item => item.key ?? item.videoId ?? item.file;
export const musicTime = value => { const s = Math.max(0, Math.floor(value || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
export const musicPlace = (x, y, width, height, vw, vh) => ({ x: Math.max(8, Math.min(x, vw - width - 8)), y: Math.max(8, Math.min(y, vh - height - 8)) });

/** 화면의 글과 이름. 한국어를 표지로 남겨 언어를 바꿀 때 다시 적는다(copy/index.js relabel). */
const write = (element, text) => { element.dataset.both = ''; element.dataset.say = text; element.textContent = word(text); };
const label = (element, text) => { element.dataset.both = ''; element.dataset.sayLabel = text; element.setAttribute('aria-label', word(text)); };
/** 목록과 제목에 적는 곡 이름. 정해 둔 이름만 옮기고 곡에 붙은 제목은 그대로 둔다. */
const titled = ({ own, kind, named, title }) => kind === 'playlist' ? word('YouTube 재생목록') + (named ? ' · ' + named : '')
  : own === 'youtube' ? named || word('YouTube 영상') : title === '음악 파일' ? word('음악 파일') : title;

const icon = { play: '<path d="m8 5 11 7-11 7z"/>', pause: '<path d="M7 5h3v14H7zm7 0h3v14h-3z"/>',
  all: '<path d="M7 7h10v3l4-4-4-4v3H5v6h2zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2z"/>', one: '<path d="M7 7h10v3l4-4-4-4v3H5v6h2zm10 10H7v-3l-4 4 4 4v-3h12v-6h-2zm-4-2V9h-1l-2 1v1h1.5v4z"/>', once: '<path d="M4 6h13v2H4zm0 4h13v2H4zm0 4h8v2H4zm10 0v7l6-3.5z"/>' };

/** `home` 은 음악 단추를 둘 요소. 좁은 화면에서는 접힌 채로 시작한다. */
export function mountMusicPlayer(home = document.body, { collapsed = false, bounded = false, recovery, recoverErrors = false } = {}) {
  const dock = document.createElement('aside'), key = document.createElement('button');
  const space = bounded ? document.createElement('div') : null;
  if (space) space.className = 'music-space';
  // 지도는 탐색과 전투가 한 페이지다. 상자는 처음부터 두고 지금 화면에 따라 자리와 저장 위치를 고른다(액자를 옮기면 곡이 끊긴다).
  const inBattle = () => Boolean(space) && document.body.hasAttribute('data-battle');
  const placeKey = () => inBattle() ? 'lq-battle-music-position' : PLACE;
  key.type = 'button'; key.className = 'music-key'; key.innerHTML = ownIcon('music'); label(key, '음악 플레이어');
  dock.className = 'music-player'; label(dock, '음악 플레이어');
  const named = text => `aria-label="${word(text)}" data-say-label="${text}" data-both`;
  dock.innerHTML = `
    <div class="music-heading">
      <button type="button" class="music-handle" ${named('플레이어 이동. 방향키로 이동, Home 키로 위치 초기화')}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 5h10M3 8h10M3 11h10"/></svg></button>
      <button type="button" class="music-title" data-do="list" aria-expanded="false"></button>
      <span class="music-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
      <button type="button" class="music-skip" data-do="skip" ${named('다음 곡')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 5h2v14h-2zM6 5l10 7L6 19z"/></svg></button>
    </div>
    <ul class="music-list" ${named('곡 목록')} hidden></ul>
    <div class="music-video"></div>
    <div class="music-controls">
      <button type="button" data-do="play"><svg viewBox="0 0 24 24" aria-hidden="true"></svg></button>
      <button type="button" data-do="restart" ${named('처음부터 재생')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h2v14H5zm13 0L8 12l10 7z"/></svg></button>
      <button type="button" data-do="next" ${named('다음 곡')}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 5h2v14h-2zM6 5l10 7L6 19z"/></svg></button>
      <button type="button" data-do="mode"><svg viewBox="0 0 24 24" aria-hidden="true"></svg></button>
      <div class="music-timeline"><input type="range" min="0" max="1" step="0.1" value="0" ${named('재생 위치')}><div class="music-times"><span>0:00</span><span>—:—</span></div></div>
    </div>
    <p role="status" class="music-status" hidden></p>
    <div class="music-engine" aria-hidden="true"></div>
    <input type="file" class="music-file" accept="audio/*" multiple hidden>`;
  const at = selector => dock.querySelector(selector), title = at('.music-title'), list = at('.music-list'), modeKey = at('[data-do=mode]'), play = at('[data-do=play]'), range = at('.music-timeline input'), [now, full] = at('.music-times').children, note = at('.music-status'), engine = at('.music-engine'), box = at('.music-video'), picker = at('.music-file');
  // 기본 곡 뒤에 직접 연결한 곡을 붙인다. 기기 파일은 저장소에서 읽는 대로 더한다.
  const items = [...tracks, ...youtubeItems().map(youtubeTrack)], rows = [];
  const restored = items.findIndex(item => musicId(item) === recovery?.videoId);
  const waiting = restored < 0 && recovery?.videoId?.startsWith('file:') ? recovery : undefined;
  if (restored < 0) recovery = undefined;
  let track = restored >= 0 ? restored : Math.max(0, items.findIndex(item => musicId(item) === keep.get(TRACK)));
  const own = () => items[track].own;
  let frame, ready = false, wants = false, seeking = false, pending, failed = false, beat, limit, stall, flash;
  let mode = modes.some(([id]) => id === keep.get(MODE)) ? keep.get(MODE) : 'all';
  let audible, volume, muted;
  let live = recovery?.live ?? false, duration = recovery?.duration ?? items[track].seconds ?? 0;
  // 직접 연결한 곡은 position 에서 이어 듣는다. resumeAt 은 기본 곡의 액자가 쓴다.
  let resumeAt = own() ? undefined : recovery?.seconds, position = recovery?.seconds ?? 0, listed = own() === 'youtube' ? recovery?.index ?? 0 : 0;
  let used = Boolean(recovery), retry, playerState;
  // began: 기본 곡의 액자가 이번 재생을 시작했다. away: 미디어 키나 다른 앱이 그 재생을 멈췄다.
  let began = false, away = false;
  const errors = musicErrorRecovery(recovery?.recovering === true && recovery.playing);
  const cancelRetry = () => { retry?.abort(); retry = undefined; };
  const snapshot = () => {
    if (!used) return;
    const playing = wants || Boolean(retry);
    return { videoId: musicId(items[track]), seconds: live ? 0 : position, playing, live, duration,
      ...(items[track].kind === 'playlist' && { index: listed }), ...(playing && errors.pending && { recovering: true }) };
  };

  const filed = () => Boolean(items[track].file);
  const song = songFile({
    held: () => wants && own() === 'file',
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
  const playFile = () => { limitFile(); song.play(items[track], position); };
  /** 직접 연결한 곡이 멈춘 까닭을 알린다. */
  const halted = why => { clearTimeout(stall); wants = false; say(why); };
  const sounding = () => { clearTimeout(stall); say('playing'); };
  const local = localFile({
    busy: () => wants && filed(),
    playing() { if (document.hidden) return stop(); sounding(); },
    waiting: () => say('loading'),
    time: seconds => show(seeking ? +range.value : seconds),
    duration: value => { duration = value; show(position); },
    ended, failed: () => halted('file'), blocked: () => halted('retry'), interrupted: () => stop()
  });
  const video = videoFrame(box, {
    ready() { applyMix(); if (!wants) say('idle'); },
    // 액자의 단추를 눌러 시작한 재생도 받는다.
    playing() {
      if (dock.hidden || document.hidden) return stop();
      if (!wants) window.dispatchEvent(new CustomEvent('lq:music', { detail: 'player' }));
      wants = true; used = true;
      // 초점이 액자에 남으면 주행 키가 게임에 닿지 않는다.
      if (box.contains?.(document.activeElement)) document.activeElement.blur();
      sounding();
    },
    paused() { halted('paused'); },
    waiting() { if (wants) say('loading'); },
    time(seconds, length, index) { if (length) duration = length; listed = index; show(seconds); },
    title: heard,
    ended, failed: code => halted(videoError(code)), blocked: () => halted('retry')
  });
  /** 액자가 알려 준 제목을 저장하고 목록에 적는다. 재생목록은 처음 들은 영상의 제목을 목록에 남긴다. */
  function heard(value) {
    const item = items[track];
    if (item.own !== 'youtube') return;
    if (item.named !== value && (item.kind === 'video' || !item.named)) {
      saveYouTube({ kind: item.kind, id: item.id, title: value });
      Object.assign(item, youtubeTrack({ ...item, title: value }));
      print(rows[track], item);
    }
    title.textContent = value;
  }

  function announce(force = false) {
    const on = dock.dataset.playing === 'true' && soundLevel('music') > 0;
    if (!force && audible === on) return;
    audible = on;
    window.dispatchEvent(new CustomEvent('lq:music-playing', { detail: on }));
  }
  const say = status => {
    dock.dataset.playing = String(status === 'playing');
    announce();
    note.hidden = !words[status]; write(note, words[status] ?? '');
    play.querySelector('svg').innerHTML = wants ? icon.pause : icon.play;
    label(play, wants ? '일시정지' : '재생');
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
    if (filed()) song.level = soundLevel('music') * items[track].gain;
    local.level = soundLevel('music');
    video.level(Math.round(mix.music * 100), soundLevel('music') === 0);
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
    title.textContent = titled(items[track]);
    rows.forEach(({ pick }, i) => pick.setAttribute('aria-current', String(i === track)));
    if (own() === 'youtube') dock.dataset.video = ''; else delete dock.dataset.video;
  }
  /** 보이는 영상 칸에 액자를 만들어 둔다. */
  const showVideo = () => { if (own() === 'youtube' && !dock.hidden && dock.dataset.covered === undefined) video.prepare(items[track], { start: position }); };
  function dropFrame() {
    cancelRetry();
    playerState = undefined; began = away = false;
    errors.interrupt();
    clearInterval(beat); clearTimeout(limit); clearTimeout(stall);
    song.drop();
    local.drop();
    video.drop();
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
      send('loadVideoById', { videoId: items[track].videoId, ...(!live && { startSeconds: resumeAt }) });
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
    if (frame || filed() || own()) return;
    frame = document.createElement('iframe');
    frame.allow = 'autoplay; encrypted-media; fullscreen'; frame.tabIndex = -1; frame.title = 'YouTube'; frame.referrerPolicy = 'strict-origin-when-cross-origin';
    // 복구할 때는 음량을 적용하고 위치를 옮긴 뒤 재생한다.
    frame.src = `${HOST}/embed/${items[track].videoId}?` + new URLSearchParams({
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
    // 접었거나 목록에 가린 영상은 틀지 않는다.
    if (own() === 'youtube' && (dock.hidden || dock.dataset.covered !== undefined)) return halted('paused');
    if (failed) errors.reset();
    used = true; began = away = false;
    if (resumeAt !== undefined) allowRetry();
    wants = true; failed = false; window.dispatchEvent(new CustomEvent('lq:music', { detail: 'player' })); say('loading');
    if (filed()) return playFile();
    if (tracks.some(item => item.file)) song.unlock();
    if (own() === 'file') return local.play(items[track], position);
    if (items.some(item => item.own === 'file')) local.unlock();
    if (own() === 'youtube') {
      video.play(items[track], { start: position, at: listed });
      return watchStart(true);
    }
    prepare();
    if (ready) playReady();
    watchStart();
  }
  function watchStart(shown) {
    clearTimeout(stall); stall = setTimeout(() => { if (wants && (ready || shown) && dock.dataset.playing !== 'true') { wants = false; say('retry'); } }, 6000);
  }
  function stop() {
    cancelRetry();
    wants = failed = began = away = false;
    errors.reset();
    clearTimeout(stall);
    if (filed()) { clearTimeout(limit); show(song.halt() ?? position); }
    else if (own() === 'file') show(local.halt() ?? position);
    else if (own()) video.halt();
    else send('pauseVideo');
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
    if (own()) {
      show(seconds);
      if (own() === 'file') local.seek(seconds);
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
    track = (index + items.length) % items.length;
    if (picked) keep.set(TRACK, musicId(items[track]));
    dropFrame();
    resumeAt = undefined; live = false; duration = items[track].seconds ?? 0; listed = 0;
    applyMix();
    show(0); name();
    if (!inBattle() && dock.style.top) placed();
    if (wants) start(); else { say('idle'); showVideo(); }
  }

  function ended() {
    if (!wants || document.hidden || seeking || resumeAt !== undefined) return;
    let next = musicNext(mode, track, items.length);
    // 접힌 동안에는 영상 곡을 건너뛴다.
    for (let step = 1; dock.hidden && next >= 0 && items[next].own === 'youtube' && step < items.length; step++) next = musicNext(mode === 'one' ? 'all' : mode, next, items.length);
    if (next < 0) { wants = false; return choose(0, false); }
    if (next !== track) return choose(next, false);
    if (own() === 'youtube') return dock.hidden ? halted('paused') : video.replay(items[track]);
    if (own() === 'file') { position = 0; return local.play(items[track], 0); }
    if (ready) seek(0); else choose(next, false);
  }
  const modeName = () => modes.find(([id]) => id === mode)[1];
  const nameMode = () => modeKey.setAttribute('aria-label', word('이어 듣기: {MODE}', { MODE: word(modeName()) }));
  function setMode(id, tell) {
    mode = id;
    modeKey.querySelector('svg').innerHTML = icon[id]; nameMode();
    if (!tell) return;
    const chosen = modeName();
    keep.set(MODE, id); write(note, chosen); note.hidden = false;
    clearTimeout(flash); flash = setTimeout(() => { if (note.dataset.say === chosen) note.hidden = true; }, 1400);
  }
  function unfold(on) {
    list.hidden = !on; title.setAttribute('aria-expanded', String(on));
    if (!on) panel?.dismiss();
    // 전투와 낮은 화면에는 목록과 영상 칸이 함께 들어가지 않는다. 목록을 펴는 동안에는 영상을 멈춘다.
    if (on && own() === 'youtube' && (inBattle() || screenHeight() < LIST_TALL)) { stop(); dock.dataset.covered = ''; }
    else { delete dock.dataset.covered; if (!on) showVideo(); }
    if (!inBattle() && dock.style.top) placed();
    // 낮은 화면에서는 목록이 다 펴지지 않는다. 듣던 곡이 보이게 민다.
    if (on) { const row = rows[track].row; list.scrollTop = row.offsetTop + row.offsetHeight - list.offsetTop - list.clientHeight; }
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
      if (state === 0 && previousState !== 0) {
        // 곡 끝에서 멈춤을 먼저 알리는 액자도 다음 곡으로 잇는다.
        if (away && !document.hidden) { away = false; wants = true; }
        return ended();
      }
      if (state === 1) {
        if ((!wants && !retry && !away) || document.hidden) return stop();
        wants = began = true; away = false;
        resumeAt = undefined;
        cancelRetry();
        clearTimeout(stall);
        say('playing');
      } else if (state === 3 && wants) say('loading');
      else if (state === 2 && !wants && !retry) say('paused');
      else if (state === 2 && began && wants && !retry && !pending && resumeAt === undefined) {
        // 밖에서 멈춘 곡이다. 밖에서 다시 틀면 이어서 재생 중으로 바꾼다.
        clearTimeout(stall);
        wants = began = false; away = true;
        say('paused');
      }
    }
  });

  // 조작
  const acts = { play: () => wants ? stop() : start(), restart: () => { seek(0); if (!wants || !filed()) start(); }, next: () => choose(track + 1), skip: () => choose(track + 1), mode: () => setMode(modes[(modes.findIndex(([id]) => id === mode) + 1) % modes.length][0], true), list: () => unfold(list.hidden) };
  dock.addEventListener('click', event => acts[event.target.closest('[data-do]')?.dataset.do]?.());
  /** 목록 맨 아래의 두 단추와 주소 칸. */
  const adding = document.createElement('li'), addFile = document.createElement('button'), addVideo = document.createElement('button');
  const form = document.createElement('form'), address = document.createElement('input'), submit = document.createElement('button');
  adding.className = 'music-add';
  addFile.type = addVideo.type = 'button'; submit.type = 'submit';
  addFile.className = 'music-add-file'; write(addFile, '파일 추가');
  addVideo.className = 'music-add-video'; write(addVideo, 'YouTube 주소'); addVideo.setAttribute('aria-expanded', 'false');
  form.hidden = true; form.className = 'music-address';
  address.type = 'text'; address.inputMode = 'url'; address.autocomplete = 'off'; address.spellcheck = false; address.placeholder = 'https://youtu.be/…';
  label(address, 'YouTube 주소');
  write(submit, '추가');
  form.append(address, submit);
  adding.append(addFile, addVideo, form);
  list.append(adding);
  const addressOpen = on => { form.hidden = !on; addVideo.setAttribute('aria-expanded', String(on)); };
  const tell = why => { clearTimeout(flash); write(note, words[why]); note.hidden = false; flash = setTimeout(() => { note.hidden = true; }, 4000); };

  /** 한 줄에 곡 이름과 단추 이름을 적는다. */
  function print({ pick, out, remove }, item) {
    const TITLE = titled(item);
    pick.textContent = TITLE;
    out?.setAttribute('aria-label', word('{TITLE} YouTube에서 열기', { TITLE }));
    remove?.setAttribute('aria-label', word('{TITLE} 삭제', { TITLE }));
  }
  const nameList = () => { title.dataset.list = word('목록'); };
  const reword = () => {
    // 재생목록에서 듣는 영상의 제목은 목록의 이름과 달라 그대로 둔다.
    const own = title.textContent === rows[track].pick.textContent;
    rows.forEach((each, i) => print(each, items[i]));
    if (own) title.textContent = titled(items[track]);
    nameMode(); nameList();
  };
  nameList();
  for (const type of ['lq:language', 'lq:both']) addEventListener(type, reword);
  /** 목록에 한 줄을 더한다. */
  function enter(item) {
    const row = document.createElement('li'), pick = document.createElement('button'), made = { row, pick };
    pick.type = 'button';
    pick.addEventListener('click', () => { wants = true; unfold(false); choose(items.indexOf(item)); });
    row.append(pick);
    const link = item.videoId ? HOST + '/watch?v=' + item.videoId : item.own === 'youtube' ? youtubePage(item) : '';
    if (link) {
      const out = made.out = document.createElement('a');
      out.href = link; out.target = '_blank'; out.rel = 'noopener'; out.textContent = '↗';
      row.append(out);
    }
    if (item.own) {
      const remove = made.remove = document.createElement('button');
      remove.type = 'button'; remove.className = 'music-remove'; remove.textContent = '✕';
      remove.addEventListener('click', () => discard(item));
      row.append(remove);
    }
    print(made, item);
    rows.push(made);
    list.insertBefore?.(row, adding) ?? list.append(row);
  }
  function discard(item) {
    const index = items.indexOf(item);
    if (index < 0) return;
    if (item.own === 'file') removeFile(item.id); else removeYouTube(item);
    const current = index === track;
    if (current) { stop(); dropFrame(); }
    items.splice(index, 1);
    const [{ row }] = rows.splice(index, 1);
    row.remove();
    if (current) choose(Math.min(index, items.length - 1));
    else { if (index < track) track--; name(); }
  }
  const savedAs = item => youtubeItems().find(each => each.kind === item.kind && each.id === item.id) ?? item;
  /** 저장한 값이 바뀐 곡을 목록에도 적는다. 목록에 없는 곡은 그대로 둔다. */
  function renew(saved) {
    const index = items.findIndex(each => each.own === 'youtube' && each.kind === saved.kind && each.id === saved.id);
    if (index < 0) return -1;
    items[index] = youtubeTrack(savedAs(saved));
    print(rows[index], items[index]);
    return index;
  }
  /** 연결을 끊는다: 계정에서만 온 곡은 지우고, 직접 더한 곡은 계정에서 읽은 값만 뺀다. */
  function forget() {
    for (const item of items.filter(each => each.account)) {
      if (!item.direct) { discard(item); continue; }
      unlinkYouTube(item);
      const current = items.indexOf(item) === track;
      if (current) { stop(); dropFrame(); }
      renew(item);
      if (current) { name(); showVideo(); }
    }
  }
  /** 새 곡을 목록에 더하고 그 번호를 준다. 이미 있으면 있는 번호를 준다. */
  function connect(item) {
    const index = items.findIndex(each => musicId(each) === item.key);
    if (index >= 0) return index;
    enter(item);
    return items.push(item) - 1;
  }
  addVideo.addEventListener('click', () => {
    addressOpen(form.hidden);
    if (!form.hidden) { address.focus(); form.scrollIntoView?.({ block: 'nearest' }); }
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    const found = parseYouTube(address.value);
    if (!found) return tell('address');
    const saved = saveYouTube(found, true);
    const index = connect(youtubeTrack(savedAs(found)));
    renew(found);
    address.value = ''; addressOpen(false);
    wants = true; unfold(false); choose(index);
    if (!saved) tell('unsaved');
  });
  const panel = youtubePanel({
    list, adding, battle: inBattle,
    play(saved) {
      const kept = saveYouTube(saved);
      connect(youtubeTrack(savedAs(saved)));
      const index = renew(saved);
      wants = true; unfold(false); choose(index);
      if (!kept) tell('unsaved');
    },
    renew, forget,
    shown() { if (!inBattle() && dock.style.top) placed(); }
  });
  // 글을 치는 키는 주행 키까지 게임에 보내지 않는다.
  for (const type of ['keydown', 'keyup']) address.addEventListener(type, event => event.stopPropagation());
  addFile.addEventListener('click', () => picker.click());
  picker.addEventListener('change', async () => {
    const chosen = [...picker.files], playable = chosen.filter(audioFile);
    picker.value = '';
    const records = playable.map(file => fileRecord(file)), [first] = records.map(record => connect(fileTrack(record)));
    // 듣던 곡이 없으면 첫 새 곡을 골라 둔다.
    if (first !== undefined && !wants) { unfold(false); choose(first); }
    if (playable.length < chosen.length) tell('file');
    let saved = true;
    // 적기 전에 목록에서 지운 곡은 건너뛴다.
    for (const record of records) if (items.some(item => item.own === 'file' && item.id === record.id)) saved = await storeFile(record) && saved;
    if (!saved && playable.length === chosen.length) tell('unsaved');
  });
  items.forEach(enter);
  storedFiles().then(records => {
    for (const record of records) connect(fileTrack(record));
    // 앞서 고른 파일 곡, 지도를 다시 연 자리의 파일 곡으로 돌아간다. 그사이 곡을 만졌으면 그대로 둔다.
    const chosen = waiting?.videoId ?? keep.get(TRACK), index = items.findIndex(item => item.own === 'file' && musicId(item) === chosen);
    if (index < 0 || used || wants) return name();
    choose(index, false);
    if (!waiting) return;
    used = true; show(waiting.seconds);
    if (waiting.playing) start();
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
    // 옮기기만 하면 크기 관찰자가 부르지 않는다. 전차 말풍선이 영상 칸의 새 자리를 비키게 알린다.
    if (own() === 'youtube') window.dispatchEvent(new Event('lq:video-moved'));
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

  const open = on => {
    // 영상은 보이는 동안에만 튼다.
    if (!on && own() === 'youtube' && (wants || dock.dataset.playing === 'true')) stop();
    dock.hidden = !on; key.setAttribute('aria-expanded', String(on));
    // 전투의 자리 상자는 편 동안에만 있다.
    space?.toggleAttribute('data-open', on);
    if (on) { placed(); showVideo(); if (resumeAt !== undefined || matchMedia('(pointer: coarse)').matches) prepare(); }
  };
  /** 휴대전화 전투에 영상 칸이 들어갈 자리가 없는가. */
  const cramped = () => own() === 'youtube' && document.body.dataset?.device === 'phone'
    && (screenHeight() < VIDEO_TALL || (inBattle() && boxOf(space).width < VIDEO_WIDE));
  key.addEventListener('click', () => { open(dock.hidden); keep.set(OPEN, dock.hidden ? '0' : '1'); });
  addEventListener('resize', () => { if (!dock.hidden) placed(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && (wants || retry || failed)) stop(); });
  // 게임 배경음악이 켜지면 멈춘다. 이쪽을 틀면 게임 쪽이 멈춘다(ui/panel.js).
  addEventListener('lq:music', ({ detail }) => { if (detail === 'game' && (wants || retry || failed || away)) stop(); });

  applyMix(); name(); show(position); say('idle'); setMode(mode);
  if (space) space.append(dock);
  home.append(key, space ?? dock);
  const saved = keep.get(OPEN); open(!collapsed && !cramped() && (saved ? saved === '1' : matchMedia('(min-width: 768px) and (pointer: fine)').matches));
  // 구글 로그인에서 돌아왔으면 계정 화면을 편다.
  const back = panel && takeReturn();
  if (back) { open(true); unfold(true); panel.show(back.failed); }
  if (recovery?.playing) {
    if (document.hidden) allowRetry();
    else start();
  }
  if (space) new MutationObserver(() => { unplace(); if (dock.hidden) return; if (cramped()) return open(false); placed(); }).observe(document.body, { attributes: true, attributeFilter: ['data-battle'] });
  return { dock, key, snapshot, syncPlayback: () => announce(true), fold: () => open(false), video: () => !dock.hidden && own() === 'youtube' };
}

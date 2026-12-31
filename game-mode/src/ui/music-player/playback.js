// 정본: [음악 플레이어](../../../../design/BATTLE-CANON.md#음악-플레이어)
// 재생: 틀고 멈추고 옮기고 다음 곡으로 넘긴다. 사용자가 재생을 바라는지와 재생이 막혔는지를 여기서만 바꾼다.
import { musicErrorRecovery } from '../music-recovery.mjs';
import { songFrame } from './frame.js';
import { filed, playerOutlets } from './outlets.js';
import { playerResume } from './resume.js';
import { musicId, whole } from './values.js';

/** `recovery` 는 지도를 다시 열기 전에 듣던 곡, `ours` 는 플레이어를 누른 것인지 답한다. */
export function playback(skin, { shelf, timeline, order, face, settle, ours }, { recovery, recoverErrors, signal }) {
  const { dock } = skin, { say } = face;
  let wants = false, used = Boolean(recovery), failed = false, stall, limit;
  const own = () => shelf.item.own, solid = () => whole(shelf.item);
  const errors = musicErrorRecovery(recovery?.recovering === true && recovery.playing);
  const resume = playerResume(own() || solid() ? undefined : recovery?.seconds, target => wants || ours(target), () => start());
  /** 액자나 파일의 첫 답을 15초까지 기다린다. */
  const answer = { came() { clearTimeout(limit); }, wait() { clearTimeout(limit); limit = setTimeout(() => fail(), 15000); } };
  /** 직접 연결한 곡이 멈춘 까닭을 알린다. */
  const halted = why => { clearTimeout(stall); wants = false; say(why); };
  const sounding = () => { clearTimeout(stall); say('playing'); };
  const claim = () => window.dispatchEvent(new CustomEvent('lq:music', { detail: 'player' }));
  const frame = songFrame(skin.engine, { timeline, resume, errors, answer, recoverErrors, signal }, {
    wants: () => wants, ready: () => mixed(), idle: () => say('idle'), stop: () => stop(), failed: code => fail(code),
    playing() { wants = true; sounding(); },
    waiting: () => say('loading'), paused: () => say('paused'), left: () => halted('paused'), blocked: () => halted('retry'),
    // 곡 끝에서 멈춤을 먼저 알리는 액자도 다음 곡으로 잇는다.
    ended(back) { if (back) wants = true; ended(); }
  });
  const outlets = playerOutlets(skin, { shelf, timeline, answer, videoError: face.videoError }, {
    wants: () => wants, again: order.again, mix: () => mixed(), stop: () => stop(), failed: () => fail(), ended: () => ended(), say, halted, sounding,
    resumed() { resume.done(); resume.cancel(); },
    blocked() { wants = false; say('retry'); },
    shown() { if (!wants) claim(); wants = true; used = true; }
  });
  function mixed() { frame.mixed(); outlets.mixed(); face.announce(); }
  /** 영상이 접혔거나 목록에 가렸는가. */
  const covered = () => dock.hidden || dock.dataset.covered !== undefined;
  /** 보이는 영상 칸에 액자를 만들어 둔다. */
  const showVideo = () => { if (own() === 'youtube' && !covered()) outlets.video.prepare(shelf.item, { start: timeline.position }); };
  function drop() {
    resume.cancel(); errors.interrupt();
    frame.still(); clearTimeout(stall); answer.came();
    outlets.drop(); frame.drop();
  }
  function fail(code) {
    // 영상 오류는 곡을 바꾼 것이 아니다. 사용자가 듣던 곡의 위치와 길이를 남긴다.
    if (used) resume.from(timeline.live ? 0 : timeline.position);
    const recover = recoverErrors && wants && !document.hidden && errors.begin(code);
    if (recover && frame.ready) {
      // 새 액자는 첫 재생을 다시 차단할 수 있다. 사용자가 재생한 액자에서 같은 곡만 다시 불러온다.
      frame.aim();
      resume.allow();
      say('loading');
      frame.reload(shelf.item);
      return watchStart();
    }
    // 6초가 지나면 wants가 꺼져도 입력을 기다린다. 액자를 치우기 전에 그 요청을 읽는다.
    const requested = wants || resume.waiting;
    drop();
    if (recover) return start();
    failed = requested && !document.hidden;
    wants = false;
    if (!failed) say('paused');
    else say(code === 5 || code === '5' ? 'retry' : 'error');
  }
  function start() {
    // 접었거나 목록에 가린 영상은 틀지 않는다.
    if (own() === 'youtube' && covered()) return halted('paused');
    if (failed) errors.reset();
    used = true; frame.forget();
    if (resume.at !== undefined) resume.allow();
    wants = true; failed = false; claim(); say('loading');
    if (filed(shelf.item)) return outlets.playFile();
    if (shelf.some(item => item.file)) outlets.song.unlock();
    if (solid()) return outlets.local.play(shelf.item, timeline.position);
    if (shelf.some(whole)) outlets.local.unlock();
    if (own() === 'youtube') {
      outlets.video.play(shelf.item, { start: timeline.position, at: timeline.listed });
      return watchStart(true);
    }
    frame.prepare(shelf.item);
    if (frame.ready) frame.play();
    watchStart();
  }
  function watchStart(shown) {
    clearTimeout(stall); stall = setTimeout(() => { if (wants && (frame.ready || shown) && dock.dataset.playing !== 'true') { wants = false; say('retry'); } }, 6000);
  }
  function stop() {
    resume.cancel();
    wants = failed = false; frame.forget();
    errors.reset();
    clearTimeout(stall);
    if (filed(shelf.item)) timeline.show(outlets.haltFile() ?? timeline.position);
    else if (solid()) timeline.show(outlets.local.halt() ?? timeline.position);
    else if (own()) outlets.video.halt();
    else frame.pause();
    say('paused');
  }
  function seek(seconds) {
    if (timeline.live) return;
    errors.interrupt();
    if (filed(shelf.item)) {
      timeline.show(seconds);
      if (wants) outlets.playFile();
      return;
    }
    if (own() || solid()) {
      timeline.show(seconds);
      if (solid()) outlets.local.seek(seconds);
      return;
    }
    if (resume.at !== undefined) {
      resume.from(seconds);
      if (!wants || !frame.ready) return timeline.show(seconds);
    }
    if (frame.ready) frame.seek(seconds);
  }
  function choose(index, picked = true) {
    wants ||= failed;
    failed = false;
    errors.reset();
    shelf.turn(index);
    if (picked) shelf.remember();
    drop();
    resume.done(); timeline.fresh(shelf.item);
    mixed();
    timeline.show(0); shelf.mark();
    settle();
    if (wants) start(); else { say('idle'); showVideo(); }
  }
  function ended() {
    if (!wants || document.hidden || timeline.seeking || resume.at !== undefined) return;
    let next = order.next(shelf.track, shelf.count);
    // 끝이 없는 방송과, 접힌 동안의 영상 곡은 저절로 틀지 않는다.
    const passed = item => item.live || dock.hidden && item.own === 'youtube';
    for (let step = 1; next >= 0 && passed(shelf.at(next)) && step < shelf.count; step++) next = order.past(next, shelf.count);
    if (next < 0) { wants = false; return choose(shelf.first, false); }
    if (next !== shelf.track) return choose(next, false);
    if (own() === 'youtube') return dock.hidden ? halted('paused') : outlets.video.replay(shelf.item);
    if (solid()) { timeline.rewind(); return outlets.local.play(shelf.item, 0); }
    if (frame.ready) seek(0); else choose(next, false);
  }
  return {
    start, stop, seek, choose, drop, mixed, showVideo,
    toggle: () => wants ? stop() : start(),
    restart() { seek(0); if (!wants || !filed(shelf.item)) start(); },
    /** 곡을 고르기 전에 부르면 고른 곡을 바로 튼다. */
    want() { wants = true; },
    /** 탐색과 전투를 오가면 그 화면의 곡으로 바꾼다. 듣고 있거나 중간에 멈춘 곡은 그대로 둔다. */
    enter() { if (!wants && !resume.waiting && !failed && !frame.away && (timeline.live || !timeline.position) && shelf.home !== shelf.track) choose(shelf.home, false); },
    /** 기본 곡의 액자를 미리 만든다. */
    prepare: () => frame.prepare(shelf.item),
    /** 숨은 창에서 다시 열렸을 때 다음 누름을 기다린다. */
    await: () => resume.allow(),
    /** 저장소에서 늦게 읽은 곡을 듣던 자리에서 잇는다. */
    reopen({ seconds, playing }) { used = true; timeline.show(seconds); if (playing) start(); },
    snapshot() {
      if (!used) return;
      const playing = wants || resume.waiting, { live, position, duration, listed } = timeline;
      return { videoId: musicId(shelf.item), seconds: live ? 0 : position, playing, live, duration,
        ...(shelf.item.kind === 'playlist' && { index: listed }), ...(playing && errors.pending && { recovering: true }) };
    },
    get wants() { return wants; }, get touched() { return used || wants; }, get resuming() { return resume.at !== undefined; },
    /** 재생 중이거나 이어 틀 차례를 기다리는가. */
    get busy() { return wants || resume.waiting || failed; }, get left() { return frame.away; },
  };
}

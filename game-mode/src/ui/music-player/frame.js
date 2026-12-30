// 정본: [음악 플레이어](../../../../design/BATTLE-CANON.md#음악-플레이어)
// 기본 곡의 유튜브 액자. 유튜브 스크립트 없이 정해진 메시지를 보내 재생하고, 액자가 보내는 시각과 상태를 받는다.
import { mix, soundLevel } from '../../audio/mix.js';
import { HOST } from './values.js';

/** `on`: wants(재생을 바라는가)·ready·idle·playing·waiting·paused·left(밖에서 멈춤)·blocked·failed(code)·ended(밖에서 멈춘 곡이 끝났는가)·stop. */
export function songFrame(engine, { timeline, resume, errors, answer, recoverErrors, signal }, on) {
  let frame, ready = false, pending, beat, volume, muted, playerState;
  // began: 기본 곡의 액자가 이번 재생을 시작했다. away: 미디어 키나 다른 앱이 그 재생을 멈췄다.
  let began = false, away = false;
  const send = (func, ...args) => frame?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args, id: 1, channel: 'widget' }), HOST);
  function mixed() {
    if (!ready) return;
    const nextVolume = Math.round(mix.music * 100), nextMuted = mix.musicMute || nextVolume === 0;
    if (nextMuted && !muted) send('mute');
    if (volume !== nextVolume) send('setVolume', nextVolume);
    if (!nextMuted && muted !== false) send('unMute');
    volume = nextVolume; muted = nextMuted;
  }
  /** 액자를 만든다. 액자가 답할 때까지 듣고 있다고 알린다. */
  function prepare(item) {
    if (frame || !item.videoId) return;
    frame = document.createElement('iframe');
    frame.allow = 'autoplay; encrypted-media; fullscreen'; frame.tabIndex = -1; frame.title = 'YouTube'; frame.referrerPolicy = 'strict-origin-when-cross-origin';
    // 복구할 때는 음량을 적용하고 위치를 옮긴 뒤 재생한다.
    frame.src = `${HOST}/embed/${item.videoId}?` + new URLSearchParams({
      enablejsapi: 1, playsinline: 1, rel: 0, controls: 0, origin: location.origin,
      ...(on.wants() && resume.at === undefined && { autoplay: 1 }),
      ...(resume.at && !timeline.live && { start: Math.floor(resume.at) }),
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
    answer.wait();
  }
  /** 정한 자리로 옮긴다. */
  function seek(seconds) {
    pending = { to: seconds, until: Date.now() + 15000 };
    send('seekTo', seconds, true);
    timeline.show(seconds);
    if (on.wants()) send('playVideo');
  }
  function play() {
    // 재생만 차단됐으면 이미 옮긴 위치를 다시 찾지 않는다.
    if (resume.at !== undefined && !timeline.live && (pending?.to !== resume.at || pending.offTarget)) { errors.interrupt(); seek(resume.at); }
    else send('playVideo');
  }
  /** 같은 액자에서 곡을 다시 불러온다. */
  function reload(item) {
    send('loadVideoById', { videoId: item.videoId, ...(!timeline.live && { startSeconds: resume.at }) });
  }
  addEventListener('message', ({ origin, source, data }) => {
    if (origin !== HOST || !frame || source !== frame.contentWindow || typeof data !== 'string') return;
    let told; try { told = JSON.parse(data); } catch { return; }
    if (!ready && (told.event === 'onReady' || told.event === 'initialDelivery')) {
      ready = true; clearInterval(beat); answer.came();
      for (const event of ['onStateChange', 'onError', 'onAutoplayBlocked']) frame.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'addEventListener', args: [event], id: 1, channel: 'widget' }), HOST);
      volume = muted = undefined;
      on.ready();
      if (on.wants()) play(); else on.idle();
    }
    if (told.event === 'onAutoplayBlocked' && resume.waiting) {
      errors.interrupt();
      return on.blocked();
    }
    if (told.event === 'onError') return on.failed(told.info);
    const info = told.event === 'onStateChange' ? { playerState: told.info } : told.info;
    if (!info || typeof info !== 'object') return;
    const previousState = playerState;
    if (Number.isInteger(info.playerState)) {
      playerState = info.playerState;
      if (playerState !== 1) errors.interrupt();
    }
    if (info.videoData) timeline.airs(info.videoData.isLive === true);
    if (info.duration) timeline.lasts(info.duration);
    if (Number.isFinite(info.currentTime) && info.currentTime >= 0) {
      if (resume.at !== undefined) {
        // 차단 알림보다 먼저 0초를 받을 수도 있다. 마지막으로 확인한 위치가 다를 때만 다시 옮긴다.
        if (pending) pending.offTarget = Math.abs(info.currentTime - pending.to) > .5;
      } else {
        // 옮긴 자리로 갈 때까지 액자는 옛 시각을 보낸다.
        if (pending && Math.abs(info.currentTime - pending.to) > 2 && Date.now() < pending.until) return;
        // 오류 직전의 0초 응답으로 마지막 정상 위치를 덮지 않는다.
        // 직접 옮기거나 처음부터 반복할 때는 seek가 이미 위치를 바꿨다.
        if (recoverErrors && !timeline.live && !timeline.seeking && info.currentTime < timeline.position) {
          errors.interrupt();
        } else {
          pending = undefined;
          timeline.heard(info.currentTime);
          if (errors.pending && !timeline.seeking && on.wants() && !document.hidden && playerState === 1) {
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
        const back = away && !document.hidden;
        if (back) away = false;
        return on.ended(back);
      }
      if (state === 1) {
        if ((!on.wants() && !resume.waiting && !away) || document.hidden) return on.stop();
        began = true; away = false;
        resume.done();
        resume.cancel();
        on.playing();
      } else if (state === 3 && on.wants()) on.waiting();
      else if (state === 2 && !on.wants() && !resume.waiting) on.paused();
      else if (state === 2 && began && on.wants() && !resume.waiting && !pending && resume.at === undefined) {
        // 밖에서 멈춘 곡이다. 밖에서 다시 틀면 이어서 재생 중으로 바꾼다.
        began = false; away = true;
        on.left();
      }
    }
  }, { signal });
  return {
    prepare, play, seek, reload, mixed,
    pause() { send('pauseVideo'); },
    /** 다시 불러오기 전에 상태를 비우고 갈 자리를 정한다. */
    aim() { playerState = undefined; pending = timeline.live ? undefined : { to: resume.at, until: Date.now() + 15000 }; },
    /** 밖에서 멈춘 일을 잊는다. */
    forget() { began = away = false; },
    /** 기다리던 시계를 끈다. */
    still() { playerState = undefined; began = away = false; clearInterval(beat); answer.came(); },
    drop() { frame?.remove(); frame = undefined; ready = false; pending = undefined; },
    get ready() { return ready; }, get away() { return away; },
  };
}

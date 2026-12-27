// 정본: [음악 플레이어](../../../../design/BATTLE-CANON.md#음악-플레이어)
// 조각으로 나눈 곡, 통째로 트는 파일(정식 사운드트랙과 기기 파일), 보이는 영상 칸. 셋의 소식을 재생 쪽이 받는 몇 가지로 모은다.
import { mix, soundLevel } from '../../audio/mix.js';
import { localFile } from '../local-file.js';
import { songFile } from '../song-file.js';
import { videoFrame } from '../video-frame.js';
import { whole } from './values.js';

/** 조각으로 나눈 곡인가. */
export const filed = item => Boolean(item.file);

/** `on`: wants·again·playing·waiting·ended·failed·halted(까닭)·stop·say·resumed·shown(액자에서 틂)·heard(제목)·ready. */
export function playerOutlets({ dock, box }, { shelf, timeline, answer, videoError }, on) {
  const own = () => shelf.item.own;
  const song = songFile({
    held: () => on.wants() && whole(shelf.item),
    again: on.again,
    playing() {
      if (!on.wants() || document.hidden) return on.stop();
      on.resumed();
      answer.came();
      on.say('playing');
    },
    waiting() { on.say('loading'); answer.wait(); },
    time: timeline.heard,
    ended: () => on.ended(), failed: () => on.failed(), interrupted: () => on.stop(),
    blocked() { answer.came(); on.blocked(); }
  });
  const local = localFile({
    busy: () => on.wants() && filed(shelf.item),
    playing() { if (document.hidden) return on.stop(); on.sounding(); },
    waiting: () => on.say('loading'),
    time: timeline.heard,
    duration: value => { timeline.lasts(value); timeline.show(timeline.position); },
    ended: () => on.ended(), failed: () => on.halted(shelf.item.audio ? 'error' : 'file'), blocked: () => on.halted('retry'), interrupted: () => on.stop()
  });
  const video = videoFrame(box, {
    ready() { on.mix(); if (!on.wants()) on.say('idle'); },
    // 액자의 단추를 눌러 시작한 재생도 받는다.
    playing() {
      if (dock.hidden || document.hidden) return on.stop();
      on.shown();
      // 초점이 액자에 남으면 주행 키가 게임에 닿지 않는다.
      if (box.contains?.(document.activeElement)) document.activeElement.blur();
      on.sounding();
    },
    paused() { on.halted('paused'); },
    waiting() { if (on.wants()) on.say('loading'); },
    time(seconds, length, index) { if (length) timeline.lasts(length); timeline.lists(index); timeline.show(seconds); },
    title: shelf.heard,
    ended: () => on.ended(), failed: code => on.halted(videoError(code)), blocked: () => on.halted('retry')
  });
  return {
    song, local, video, own,
    playFile() { answer.wait(); song.play(shelf.item, timeline.position); },
    /** 파일을 멈추고 멈춘 자리를 준다. */
    haltFile() { answer.came(); return song.halt(); },
    mixed() {
      if (filed(shelf.item)) song.level = soundLevel('music') * shelf.item.gain;
      local.level = soundLevel('music');
      video.level(Math.round(mix.music * 100), soundLevel('music') === 0);
    },
    drop() { song.drop(); local.drop(); video.drop(); },
  };
}

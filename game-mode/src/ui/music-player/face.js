// 정본: [음악 플레이어](../../../../design/BATTLE-CANON.md#음악-플레이어)
// 플레이어가 적는 말과 재생 단추. 음악이 들리는지를 게임 화면에 알린다.
import { soundLevel } from '../../audio/mix.js';
import { label, write } from './words.js';

const words = { loading: '불러오는 중', retry: '재생을 다시 눌러 주세요', error: '재생할 수 없습니다',
  file: '이 파일은 재생할 수 없습니다', unsaved: '저장하지 못했습니다', address: '유튜브 영상이나 재생목록 주소를 넣어 주세요',
  embed: '이 영상은 여기서 틀 수 없습니다', gone: '영상이 없거나 비공개입니다', wrong: '주소를 다시 확인해 주세요',
  player: 'YouTube 재생기를 열지 못했습니다', offline: '인터넷에 연결해 주세요' };
/** 유튜브 액자가 알린 오류의 말. 번호가 없으면 액자가 답하지 않은 것이다. */
const videoError = code => ({ 2: 'wrong', 5: 'retry', 100: 'gone', 101: 'embed', 150: 'embed' })[code] ?? (navigator.onLine === false ? 'offline' : 'player');
const icon = { play: '<path d="m8 5 11 7-11 7z"/>', pause: '<path d="M7 5h3v14H7zm7 0h3v14h-3z"/>' };

/** `wants` 는 사용자가 재생을 바라는지 답한다. */
export function playerFace({ dock, key, play, note }, wants) {
  let audible, flash;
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
    play.querySelector('svg').innerHTML = wants() ? icon.pause : icon.play;
    label(play, wants() ? '일시정지' : '재생');
    key.dataset.playing = String(status === 'playing');
  };
  /** 안 된 까닭을 4초 동안 적는다. */
  const tell = why => { clearTimeout(flash); write(note, words[why]); note.hidden = false; flash = setTimeout(() => { note.hidden = true; }, 4000); };
  /** 고른 이름을 1.4초 동안 적는다. 그사이 다른 말을 적었으면 그대로 둔다. */
  const brief = text => {
    write(note, text); note.hidden = false;
    clearTimeout(flash); flash = setTimeout(() => { if (note.dataset.say === text) note.hidden = true; }, 1400);
  };
  return { say, announce, tell, brief, videoError };
}

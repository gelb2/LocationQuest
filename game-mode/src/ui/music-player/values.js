// 정본: [음악 플레이어](../../../../design/BATTLE-CANON.md#음악-플레이어)
// 음악 플레이어가 함께 쓰는 이름과 계산. 상태는 없다.
/** 이 기기에 저장하는 이름. */
export const PLACE = 'lq-music-position', TRACK = 'lq-music-track', BATTLE_TRACK = 'lq-music-track-battle', OPEN = 'lq-music-open', MODE = 'lq-music-mode';
export const HOST = 'https://www.youtube.com';
/** 곡이 끝난 뒤: 목록을 되풀이, 한 곡을 되풀이, 목록 끝에서 멈춤. */
export const modes = [['all', '전체 반복'], ['one', '한 곡 반복'], ['once', '목록 끝까지 한 번']];
/** 곡이 끝나면 틀 곡의 번호. 멈출 때는 -1. */
export const musicNext = (mode, track, count) => mode === 'one' ? track : mode === 'once' && track === count - 1 ? -1 : (track + 1) % count;
/** 저장하고 되찾을 때 쓰는 곡 이름. 유튜브 곡은 영상 ID, 우리 서버의 곡은 파일 이름, 직접 연결한 곡은 key 다. */
export const musicId = item => item.key ?? item.videoId ?? item.audio ?? item.file;
/** 파일 하나를 통째로 트는 곡인가: 기기 파일과 정식 사운드트랙. */
export const whole = item => item.own === 'file' || Boolean(item.audio);
export const musicTime = value => { const s = Math.max(0, Math.floor(value || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
export const musicPlace = (x, y, width, height, vw, vh) => ({ x: Math.max(8, Math.min(x, vw - width - 8)), y: Math.max(8, Math.min(y, vh - height - 8)) });

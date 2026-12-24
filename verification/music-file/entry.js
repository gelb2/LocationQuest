// [파일 곡 검사](../check-music-file.mjs)의 화면. 실제 플레이어와 게임의 소리 코드를 지도 없이 올린다.
import { mountMusicPlayer } from '../../game-mode/src/ui/music-player.js';
import { musicAudioContext } from '../../game-mode/src/audio/context.js';
import { audio } from '../../game-mode/src/audio/index.js';
import { setMute, setVolume } from '../../game-mode/src/audio/mix.js';
import tracks from '../../game-mode/src/ui/music-tracks.json';

Object.assign(window, { mountMusicPlayer, musicAudioContext, audio, setMute, setVolume, tracks });

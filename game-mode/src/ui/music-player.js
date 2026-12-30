// 정본: [음악 플레이어](../../../design/BATTLE-CANON.md#음악-플레이어)
// 정식 사운드트랙(soundtrack.js, local-file.js), 유튜브 곡, 조각으로 나눈 곡(song-file.js)을 트는 작은 플레이어. 모양과 동작은 sass.studio 매거진의 플레이어와 같고 색만 다르다. 지도와 게임 모드가 이 파일 하나를 쓴다.
// 화면과 단추는 모두 같다. 곡을 바꿀 때 앞 곡의 액자나 조각을 걷어 함께 울리지 않는다.
// 유튜브 스크립트를 받지 않는다: 액자(iframe)에 정해진 메시지를 보내 재생하고, 액자가 보내는 시각과 상태를 받는다. 액자는 플레이어를 조작하거나 재생하던 곡을 복구할 때 만든다.
// 상태는 music-player/ 의 파일이 하나씩 맡는다: 곡 목록(shelf)·시각(timeline)·이어 듣기 방식(order)·재생(playback)·자리(place). 이 파일은 그것들을 잇고 단추를 붙인다.
import { mixChanges } from '../audio/mix.js';
import { removeFile } from './user-files.mjs';
import { soundtrack } from './soundtrack.js';
import { removeYouTube } from './youtube-link.mjs';
import { playerAdding } from './music-player/adding.js';
import { playerFace } from './music-player/face.js';
import { playerFold } from './music-player/fold.js';
import { playerOrder } from './music-player/order.js';
import { playerPlace } from './music-player/place.js';
import { playback } from './music-player/playback.js';
import { playerShelf } from './music-player/shelf.js';
import { playerSkin } from './music-player/skin.js';
import { playerTimeline } from './music-player/timeline.js';
import { word } from './music-player/words.js';
import './music-player.css';

export { musicId, musicNext, musicPlace, musicTime } from './music-player/values.js';
export { soundtrack };

/** `home` 은 음악 단추를 둘 요소. 좁은 화면에서는 접힌 채로 시작한다. */
export function mountMusicPlayer(home = document.body, { collapsed = false, bounded = false, recovery, recoverErrors = false } = {}) {
  const skin = playerSkin(bounded), { dock, key, space } = skin;
  const life = new AbortController(), { signal } = life;
  // 전투 준비가 끝나면 자리와 저장 위치를 정한다.
  const inBattle = () => Boolean(space) && document.body.hasAttribute('data-battle');
  const filming = () => shelf.item.own === 'youtube';
  /** 고른 곡을 목록을 접고 튼다. */
  const play = index => { player.want(); fold.unfold(false); player.choose(index); };
  function discard(item) {
    const index = shelf.find(each => each === item), current = item === shelf.item;
    if (index < 0) return;
    if (item.own === 'file') removeFile(item.id); else removeYouTube(item);
    if (current) { player.stop(); player.drop(); }
    shelf.take(index);
    if (current) player.choose(Math.min(index, shelf.count - 1));
    else shelf.mark();
  }
  const shelf = playerShelf(skin, recovery?.videoId, { inBattle, pick: play, discard });
  const waiting = !shelf.restored && recovery?.videoId?.startsWith('file:') ? recovery : undefined;
  if (!shelf.restored) recovery = undefined;
  const timeline = playerTimeline(skin, { position: recovery?.seconds ?? 0, duration: recovery?.duration ?? shelf.item.seconds ?? 0, live: recovery?.live ?? false, listed: filming() ? recovery?.index ?? 0 : 0 }, seconds => player.seek(seconds));
  const face = playerFace(skin, () => player.wants), order = playerOrder(skin.modeKey, face.brief), place = playerPlace(skin, inBattle, filming);
  const player = playback(skin, { shelf, timeline, order, face, settle: place.settle, ours: target => key.contains(target) || dock.contains(target) }, { recovery, recoverErrors, signal });
  const fold = playerFold(skin, { inBattle, filming, shelf, player, place, signal });
  mixChanges.addEventListener('change', player.mixed, { signal });
  const next = () => player.choose(shelf.track + 1);
  const acts = { play: player.toggle, restart: player.restart, next, skip: next, mode: order.turn, list: () => fold.unfold(skin.list.hidden) };
  dock.addEventListener('click', event => acts[event.target.closest('[data-do]')?.dataset.do]?.());
  const adding = playerAdding(skin, { shelf, player, tell: face.tell, unfold: fold.unfold, play, signal });
  shelf.fill(adding.bottom);
  adding.restore(waiting);
  // 게임의 조작(키보드 주행, 지도 끌기)에 플레이어를 만진 것이 새지 않게 한다.
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'touchstart', 'wheel']) dock.addEventListener(type, event => event.stopPropagation(), { passive: true });
  // 음량·재생 위치를 만진 뒤에도 초점이 남는다. 플레이어가 쓰지 않는 주행 키(W·A·S·D)는 게임으로 보낸다.
  for (const type of ['keydown', 'keyup']) dock.addEventListener(type, event => { if (!/^Key[WASD]$/.test(event.code)) event.stopPropagation(); }, { passive: true });
  dock.addEventListener('pointerenter', player.prepare, { once: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden && player.busy) player.stop(); }, { signal });
  const nameList = () => { skin.title.dataset.list = word('목록'); };
  nameList();
  addEventListener('lq:language', () => { shelf.rename(); order.name(); nameList(); }, { signal });
  // 게임 배경음악이 켜지면 멈춘다. 이쪽을 틀면 게임 쪽이 멈춘다(ui/panel.js).
  addEventListener('lq:music', ({ detail }) => { if (detail === 'game' && (player.busy || player.left)) player.stop(); }, { signal });
  // 첫 화면으로 나가면 멈춘다. 그 화면에는 끌 단추가 없다. 페이지를 새로 열 때도 멈춘 채로 남는다.
  addEventListener('lq:home', () => { if (player.busy || player.left) player.stop(); }, { signal });
  // 투입하는 로딩 화면에는 그 화면의 음악이 있다. 듣던 곡은 멈췄다가 전투가 열리면 이어서 튼다.
  let paused = false;
  addEventListener('lq:opening', ({ detail }) => {
    if (detail.on) { paused = player.busy; if (paused) player.stop(); }
    else if (paused) { paused = false; player.start(); }
  }, { signal });

  player.mixed(); shelf.mark(); timeline.show(timeline.position); face.say('idle'); order.draw();
  if (space) space.append(dock);
  home.append(key, space ?? dock);
  fold.begin(collapsed);
  if (recovery?.playing) {
    if (document.hidden) player.await();
    else player.start();
  }
  // 곡은 로딩에서 이미 받았다. 그때 받지 못한 곡만 전투를 여는 동안 다시 받는다.
  const moved = () => { player.enter(); if (inBattle()) soundtrack(); };
  if (inBattle()) moved();
  fold.follow(moved);
  function dispose() {
    if (signal.aborted) return;
    life.abort();
    try { player.drop(); } finally { key.remove(); if (space) space.remove(); else dock.remove(); }
  }
  return { dock, key, soundtrack, snapshot: player.snapshot, syncPlayback: () => face.announce(true), fold: () => fold.open(false), video: () => !dock.hidden && filming(), dispose };
}

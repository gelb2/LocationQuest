// 정본: [음악 플레이어](../../../README.md#음악-플레이어)
// 플레이어의 뼈대: 음악 단추, 플레이어 상자, 전투에서 자리를 재는 상자.
import { ownIcon } from '../../../../game-map/src/battle/icons.js';

/** `bounded` 면 전투의 자리 상자도 만든다. */
export function playerSkin(bounded) {
  const dock = document.createElement('aside'), key = document.createElement('button');
  const space = bounded ? document.createElement('div') : null;
  if (space) space.className = 'music-space';
  key.type = 'button'; key.className = 'music-key'; key.innerHTML = ownIcon('music'); key.dataset.sayLabel = '음악 플레이어'; key.setAttribute('aria-label', '음악 플레이어');
  dock.className = 'music-player'; dock.setAttribute('aria-label', '음악 플레이어');
  dock.innerHTML = `
    <div class="music-heading">
      <button type="button" class="music-handle" aria-label="플레이어 이동. 방향키로 이동, Home 키로 위치 초기화"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 5h10M3 8h10M3 11h10"/></svg></button>
      <button type="button" class="music-title" data-do="list" aria-expanded="false"></button>
      <span class="music-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
      <button type="button" class="music-skip" data-do="skip" aria-label="다음 곡"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 5h2v14h-2zM6 5l10 7L6 19z"/></svg></button>
    </div>
    <ul class="music-list" aria-label="곡 목록" hidden></ul>
    <div class="music-video"></div>
    <div class="music-controls">
      <button type="button" data-do="play"><svg viewBox="0 0 24 24" aria-hidden="true"></svg></button>
      <button type="button" data-do="restart" aria-label="처음부터 재생"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h2v14H5zm13 0L8 12l10 7z"/></svg></button>
      <button type="button" data-do="next" aria-label="다음 곡"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 5h2v14h-2zM6 5l10 7L6 19z"/></svg></button>
      <button type="button" data-do="mode"><svg viewBox="0 0 24 24" aria-hidden="true"></svg></button>
      <div class="music-timeline"><input type="range" min="0" max="1" step="0.1" value="0" aria-label="재생 위치"><div class="music-times"><span>0:00</span><span>—:—</span></div></div>
    </div>
    <p role="status" class="music-status" hidden></p>
    <div class="music-engine" aria-hidden="true"></div>
    <input type="file" class="music-file" accept="audio/*" multiple hidden>`;
  const at = selector => dock.querySelector(selector), [now, full] = at('.music-times').children;
  return { dock, key, space, now, full, title: at('.music-title'), list: at('.music-list'), modeKey: at('[data-do=mode]'), play: at('[data-do=play]'), range: at('.music-timeline input'), note: at('.music-status'), engine: at('.music-engine'), box: at('.music-video'), picker: at('.music-file'), handle: at('.music-handle') };
}

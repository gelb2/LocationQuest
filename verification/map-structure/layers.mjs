// 정본: [지도·게임 코드의 층](../../WEB-ARCHITECTURE-CANON.md#지도게임-코드의-층)
// 층마다 부를 수 있는 층. 적지 않은 방향은 거꾸로 가는 의존이다.
export const allowed = {
  base: ['base'],
  data: ['base', 'data'],
  draw: ['base', 'data', 'draw'],
  rules: ['base', 'rules'],
  battle: ['base', 'data', 'draw', 'rules', 'battle'],
  screen: ['base', 'data', 'draw', 'rules', 'battle', 'screen'],
  cheat: ['base', 'data', 'draw', 'rules', 'battle', 'cheat'],
};

const folders = [
  ['game-map/src/cheat/', 'cheat'],
  ['game-map/src/shared/', 'base'],
  ['game-map/src/battle/', 'battle'],
  ['game-map/src/explore/', 'screen'],
  ['game-map/src/ads/', 'draw'],
  ['game-map/src/mapped/opening/', 'screen'],
  ['game-map/src/mapped/', 'data'],
  ['game-map/src/', 'draw'],
  ['game-mode/src/compat/', 'base'],
  ['game-mode/src/ui/music-player/', 'screen'],
  ['game-mode/src/', 'rules'],
];

/** 폴더와 층이 다른 파일. */
const files = {
  base: [
    'game-map/src/gpu-arrays.js', 'game-map/src/webgl-resources.js', 'game-map/src/layout.js', 'game-map/src/sun-path.js', 'game-map/src/pick-list.js',
    'game-map/src/mapped/buffer-pool.js', 'game-map/src/world-real/picture-size.js', 'game-map/src/pictures/fitted.js', 'game-map/src/world-real/steps.js',
    'game-map/src/battle/touch-pad.js', 'game-map/src/battle/host.js',
    'game-map/src/battle/ford.js', 'game-map/src/battle/navigation-graph.js', 'game-map/src/battle/navigation-avoid.js', 'game-map/src/battle/navigation-ring.js', 'game-map/src/battle/road-net.js', 'game-map/src/battle/road-spawn.js', 'game-map/src/battle/deck-gap.js',
    'game-mode/src/arrivals.js', 'game-mode/src/fetch-again.js', 'game-mode/src/landscape.js', 'game-mode/src/reuse-pool.js',
    'game-mode/src/audio/context.js', 'game-mode/src/audio/mix.js', 'game-mode/src/enemies/factory/astc.js',
  ],
  screen: [
    'game-map/src/main.js', 'game-map/src/boot.js', 'game-map/src/illustration-main.js', 'game-map/src/city-switch.js',
    'game-map/src/mapped/explorer.js', 'game-map/src/mapped/change-mode.js', 'game-map/src/mapped/overlay.js', 'game-map/src/mapped/credits.js', 'game-map/src/mapped/day-clock.js', 'game-map/src/mapped/explore-chrome.js', 'game-map/src/mapped/timeline.js', 'game-map/src/mapped/clock-place.js', 'game-map/src/mapped/region-list.js',
    'game-map/src/world-real/map.js', 'game-map/src/pixel-real/map.js',
    'game-mode/src/main.js', 'game-mode/src/ui/music-player.js', 'game-mode/src/ui/youtube-panel.js',
  ],
};
const own = new Map(Object.entries(files).flatMap(([layer, names]) => names.map(name => [name, layer])));

/** 치트로 들어가는 하나뿐인 문. 빌드 값으로 감싼 import() 라야 운영 빌드에서 빠진다. */
export const door = { from: 'game-map/src/battle/index.js', to: 'game-map/src/cheat/index.js', flag: '__LQ_CHEAT__' };

export const listed = [...own.keys()];
export const layerOf = file => own.get(file) ?? folders.find(([folder]) => file.startsWith(folder))?.[1];

/** 지도는 공용 하나다. 일반모드와 게임모드는 그 위에 얹고 서로 부르지 않는다. 모드를 고르고 바꾸는 시작 파일만 둘을 부른다. */
export const modes = { common: ['common'], explore: ['common', 'explore'], game: ['common', 'game'], app: ['common', 'explore', 'game', 'app'] };
export const modeNames = { common: '공용 지도', explore: '일반모드', game: '게임모드', app: '시작 파일' };
const starts = new Set(['game-map/src/main.js', 'game-map/src/boot.js', 'game-map/src/illustration-main.js', 'game-map/src/city-switch.js', 'game-map/src/mapped/explorer.js', 'game-map/src/mapped/change-mode.js']);
const modeFolders = [['game-map/src/explore/', 'explore'], ['game-map/src/battle/', 'game'], ['game-map/src/cheat/', 'game'], ['game-mode/src/', 'game']];
export function modeOf(file) {
  if (starts.has(file)) return 'app';
  return layerOf(file) === 'base' ? 'common' : modeFolders.find(([folder]) => file.startsWith(folder))?.[1] ?? 'common';
}

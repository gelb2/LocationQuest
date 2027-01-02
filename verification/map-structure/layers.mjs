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
    'game-map/src/render/slim-list.js',
    'game-map/src/gpu-arrays.js', 'game-map/src/webgl-resources.js', 'game-map/src/layout.js', 'game-map/src/sun-path.js', 'game-map/src/pick-list.js',
    'game-map/src/mapped/buffer-pool.js', 'game-map/src/world-real/picture-size.js', 'game-map/src/pictures/fitted.js', 'game-map/src/world-real/steps.js',
    'game-map/src/battle/touch-pad.js', 'game-map/src/battle/host.js',
    'game-map/src/battle/ford.js', 'game-map/src/battle/navigation-graph.js', 'game-map/src/battle/navigation-avoid.js', 'game-map/src/battle/navigation-ring.js', 'game-map/src/battle/road-net.js', 'game-map/src/battle/road-spawn.js', 'game-map/src/battle/deck-gap.js',
    'game-mode/src/arrivals.js', 'game-mode/src/fetch-again.js', 'game-mode/src/landscape.js', 'game-mode/src/reuse-pool.js',
    'game-mode/src/audio/context.js', 'game-mode/src/audio/mix.js', 'game-mode/src/enemies/factory/astc.js',
  ],
  screen: [
    'game-map/src/main.js', 'game-map/src/boot.js', 'game-map/src/illustration-main.js', 'game-map/src/city-switch.js',
    'game-map/src/explore-entry.js', 'game-map/src/battle-entry.js', 'game-map/src/mapped/home-flight.js', 'game-map/src/shared/page-entry.js', 'game-map/src/battle/on-page/page.js', 'game-map/src/battle/on-page/navigation.js', 'game-map/src/battle/on-page/music.js', 'game-map/src/mapped/overlay.js', 'game-map/src/mapped/day-clock.js', 'game-map/src/mapped/explore-chrome.js', 'game-map/src/mapped/timeline.js', 'game-map/src/mapped/clock-place.js', 'game-map/src/mapped/region-list.js',
    'game-map/src/world-real/map.js', 'game-map/src/pixel-real/map.js',
    'game-mode/src/main.js', 'game-mode/src/ui/music-player.js',
  ],
};
const own = new Map(Object.entries(files).flatMap(([layer, names]) => names.map(name => [name, layer])));

/** 치트로 들어가는 하나뿐인 문. 빌드 값으로 감싼 import() 라야 운영 빌드에서 빠진다. */
export const door = { from: 'game-map/src/battle/index.js', to: 'game-map/src/cheat/index.js', flag: '__LQ_CHEAT__' };

export const listed = [...own.keys()];
export const layerOf = file => own.get(file) ?? folders.find(([folder]) => file.startsWith(folder))?.[1];

/** 지도는 공용 하나다. 일반모드와 게임모드는 그 위에 얹고 서로 부르지 않는다. 모드를 고르고 바꾸는 시작 파일만 둘을 부른다. */
export const modes = {
  common: ['common'], explore: ['common', 'explore'], game: ['common', 'game'],
  home: ['common', 'home'], 'explore-app': ['common', 'explore'], 'battle-app': ['common', 'game'],
};
export const modeNames = { common: '공용 지도', explore: '일반모드', game: '게임모드', home: '첫 화면', 'explore-app': '둘러보기 진입', 'battle-app': '전투 진입' };

export function modeOf(file) {
  const owner = moduleOf(file);
  if (owner === 'entry-shell') return 'home';
  if (owner === 'explore-app' || owner === 'battle-app') return owner;
  if (owner?.startsWith('explore-')) return 'explore';
  if (/^(?:battle-|enemy-|player-kit$)/u.test(owner ?? '')) return 'game';
  return !owner && file.startsWith('game-mode/src/') && layerOf(file) !== 'base' ? 'game' : 'common';
}

export const tenModules = [
  'map-core', 'ads', 'platform-ports', 'explore-core', 'explore-ui',
  'battle-core', 'battle-ui', 'enemy-rules', 'enemy-assets', 'player-kit',
];

export const moduleAllowed = {
  'platform-ports': [],
  'enemy-rules': [],
  'map-core': ['platform-ports'],
  ads: ['map-core', 'platform-ports'],
  'explore-core': ['map-core', 'platform-ports'],
  'explore-ui': ['explore-core', 'map-core', 'platform-ports'],
  'enemy-assets': ['map-core', 'platform-ports'],
  'player-kit': ['map-core', 'platform-ports'],
  'battle-core': ['enemy-rules', 'enemy-assets', 'player-kit', 'map-core', 'platform-ports'],
  'battle-ui': ['battle-core', 'enemy-rules', 'enemy-assets', 'player-kit', 'map-core', 'platform-ports'],
  'entry-shell': ['map-core', 'platform-ports', 'ads'],
  'explore-app': ['explore-core', 'explore-ui', 'map-core', 'platform-ports', 'ads'],
  'battle-app': ['battle-core', 'battle-ui', 'enemy-rules', 'enemy-assets', 'player-kit', 'map-core', 'platform-ports', 'ads'],
};

export const moduleSourceRoots = ['game-map/src', 'game-mode/src'];
export const modulePublicFiles = ['public/source-reader/history.mjs', 'public/source-reader/reader.mjs'];
export const isModuleTestFile = file => /(?:^|\/)(?:__tests__|__fixtures__|tests?|fixtures?)\/|\.(?:test|fixture)\./u.test(file);

// Include unsupported kinds and unknown directories in the inventory so they fail ownership.
export const isProductModuleFile = file => !isModuleTestFile(file) && (
  modulePublicFiles.includes(file) || moduleSourceRoots.some(root => file.startsWith(root + '/'))
);

const moduleFileTypes = /\.(?:js|mjs|css|json|inc|jpg|mp3|txt|md)$/u;

const mapModuleExceptions = [
  ['explore-app', /^explore-entry\.js$/u],
  ['battle-app', /^battle-entry\.js$/u],
  ['entry-shell', /^(?:(?:main|boot|boot-city)\.js|boot\.inc|mapped\/(?:home-flight)\.js)$/u],
  ['platform-ports', /^(?:(?:file-fetch|pick-list|visits)\.js|(?:landscape|pick-list)\.css)$/u],
  ['map-core', /^shared\/(?:page-entry|building-cover|draw-counts|draw-kinds|draw-rules|mirror-sight|unit-layers|warm-view)\.js$/u],
  ['map-core', /^shared\/(?:astc|draw-profiles\/(?:battle|explore))\.js$/u],
  ['ads', /^(?:pixel-real\/(?:ad-[^/]*|ads)|world-real\/map\/billboards)\.js$/u],
  ['explore-core', /^(?:illustration-main|pixel-courses|pixel-land|pixel-map|world-3d)\.js$/u],
  ['explore-core', /^shared\/(?:draw-explore|seoul-events)\.js$/u],
  ['explore-core', /^mapped\/(?:course-[^/]*|my-location|region-pins|region-moves|opening\/(?:across|near-pin|pin-view))\.js$/u],
  ['explore-core', /^world-real\/(?:camera\/explore-zoom|markers|signs|map\/(?:marks|view|tour-editor|tour-walks))\.js$/u],
  ['explore-core', /^(?:mapped\/moving-routes\.(?:js|json)|pixel-real\/moving\.js|world-real\/(?:explore-life|moving-looks|trains|ferries|water-jets)\.js)$/u],
  ['explore-core', /^explore\/courses\/(?:find\.js|courses-gwangju\.json)$/u],
  ['explore-core', /^world-real\/map\/explore-tools\.js$/u],
  ['explore-ui', /^(?:city-switch\.js|(?:style|city-switch|explore)\.css|shared\/copy\/explore\/)/u],
  ['explore-ui', /^mapped\/(?:(?:explore-chrome|overlay|region-list)\.js)$/u],
  ['explore-ui', /^explore\/(?:(?:index|page|navigation)\.js$|courses\/(?:(?:index|view)\.js|courses\.css)$|events\/(?:index|marks)\.js$|places\/(?:regions|stops)\.js$|walk\/)/u],
  ['battle-core', /^(?:shared\/draw-battle|world-real\/(?:gate-ruin|launch-files))\.js$/u],
  ['battle-ui', /^shared\/copy\/(?:(?:ko|en|ja|de)\.js$|more\/)/u],
];

const battleModuleExceptions = [
  ['enemy-rules', /^(?:waves|approach|detour|roads\/(?:attackers|blocked|drive|fly|level|retire|spawns|spots))\.js$/u],
  ['enemy-assets', /^(?:unit-[^/]*|wreck-track-view)\.js$/u],
  ['player-kit', /^(?:(?:as03-|player-|precision-|salvo|rod-|escort)[^/]*|rods|pod-burst|flak|iff-spoof|target-lock|recoil|breach)\.js$/u],
  ['player-kit', /^(?:escort-slim|player-shape)\.json$/u],
  ['battle-core', /^argos\/(?:(?:state|saved|tables|journal|districts)\.js|(?:districts|rules)\.json)$/u],
  ['battle-ui', /^(?:index|on-map\/index)\.js$/u],
  ['battle-ui', /^(?:command|copy|gun-camera|navigation-maps|opening|operation|argos)\//u],
  ['battle-ui', /^(?:[^/]+|on-page\/mode-fade)\.css$/u],
  ['battle-ui', /^(?:armory|armory-panel|armory-tank|armory-view|breach-hud|breach-label|command|command-input|contacts|course-editor|course-title|debrief|debrief-panel|exits|hints|hud|idle|ink|panels|tank-mark|touch-pad|navigation-hud|navigation-label|operation|operation-ready)\.js$/u],
  ['battle-ui', /^(?:gun-[^/]*|lock-[^/]*|navigation-map[^/]*|on-map\/armory|on-page\/(?:plan|page|navigation|mode-fade|music))\.js$/u],
];

const mapModuleFolders = new Map([
  ['render', 'map-core'],
  ['ads', 'ads'], ['battle', 'battle-core'], ['cheat', 'battle-ui'],
  ['explore', 'explore-core'], ['illustration', 'explore-core'], ['sound', 'explore-core'],
  ['pixel-real', 'explore-core'], ['shared', 'platform-ports'], ['cards', 'map-core'],
  ['pictures', 'map-core'], ['mapped', 'map-core'], ['world-real', 'map-core'],
]);

const gameModuleOwners = [
  ['platform-ports', /^(?:arrivals|fetch-again|landscape|audio\/(?:context|mix))\.js$/u],
  ['map-core', /^reuse-pool\.js$/u],
  ['battle-ui', /^(?:(?:main|frame)\.js$|input\/|ui\/)/u],
  ['enemy-rules', /^enemies\/(?:combat|crush|floors|gunfire|jet-path|jets|step|rule-ports)\.js$/u],
  ['enemy-assets', /^(?:enemies\/|effects\/falling-wrecks\.js$)/u],
  ['player-kit', /^(?:tank|weapons|textures|escort)\//u],
  ['battle-core', /^(?:(?:late|scene|studio-sky|view-step|audio\/(?:index|library|polyphony|synth))\.js$|(?:compat|field|world|effects)\/)/u],
];

const matchingModule = (file, rules) => rules.find(([, pattern]) => pattern.test(file))?.[0];

export function moduleOf(file) {
  if (!isProductModuleFile(file) || !moduleFileTypes.test(file)) return;
  if (modulePublicFiles.includes(file)) return 'explore-core';
  const [tree, , ...parts] = file.split('/');
  const relative = parts.join('/');
  if (tree === 'game-mode') return matchingModule(relative, gameModuleOwners);
  const exception = matchingModule(relative, mapModuleExceptions);
  if (exception) return exception;
  const [folder, ...rest] = parts;
  if (parts.length === 1) return 'map-core';
  if (folder === 'battle') return matchingModule(rest.join('/'), battleModuleExceptions) ?? 'battle-core';
  return mapModuleFolders.get(folder);
}

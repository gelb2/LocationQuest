// 서울 건물 외벽 목록 50종과 설정에 쓰는 이름 목록. 설계서 5.1.
// 0~11은 game-map/src/mapped/spatial.js의 districtPalette 값 그대로다(벽 facade, 테 trim, 창틀 frame).
// 이 파일은 Node, Vite, Next.js가 같이 불러오므로 다른 모듈을 가져오지 않는다.

export const FINISHES = Object.freeze([
  'stucco', 'brick', 'tile', 'stone', 'panel', 'glass', 'tower',
  'long-brick', 'block', 'concrete', 'stone-rough', 'stone-large', 'metal-cassette', 'metal-rib',
  'terracotta', 'louver', 'wood', 'hanok', 'stucco-line', 'mosaic', 'glass-block',
]);

export const WINDOWS = Object.freeze([
  'none', 'pair', 'ribbon', 'curtain', 'punch', 'tall', 'grid', 'arch', 'balcony', 'corridor', 'slit', 'lattice',
]);

export const ENTRANCE_TYPES = Object.freeze([
  'auto', 'glass', 'steel', 'shops', 'shutter', 'pilotis', 'canopy', 'arch', 'gate', 'open', 'none',
]);

export const ROOF_SHAPES = Object.freeze([
  'flat', 'gable', 'hip', 'shed', 'vault', 'dome', 'mansard', 'sawtooth', 'pyramid', 'hanok',
]);

export const ROOF_MATERIALS = Object.freeze(['concrete', 'tile', 'slate', 'metal', 'glass', 'green', 'wood']);

export const ROOF_PROPS = Object.freeze([
  'stair', 'lift', 'tank', 'units', 'solar', 'garden', 'mast', 'helipad', 'chimney', 'billboard',
]);

export const SIGN_FACES = Object.freeze(['front', 'left', 'right', 'rear']);

export const TRIM_LEVELS = Object.freeze(['sill', 'hood', 'guard', 'rail', 'unit', 'pipe', 'band', 'fin']);

// [이름, 마감, 창, 벽, 테, 창틀]
const ROWS = [
  ['brick-red', 'brick', 'pair', '#9c5f48', '#cbb79a', '#e6e3da'],
  ['tile-beige', 'tile', 'pair', '#c6bfac', '#a89f8b', '#4b504e'],
  ['brick-brown', 'brick', 'pair', '#80503f', '#b79f86', '#dcd9cf'],
  ['stone-gray', 'stone', 'pair', '#a7a59f', '#8b8983', '#33393b'],
  ['stucco-ivory', 'stucco', 'pair', '#dcd6c8', '#b9a78b', '#3c4244'],
  ['glass-dark', 'glass', 'ribbon', '#59626a', '#3f474d', '#2a3034'],
  ['stucco-sand', 'stucco', 'pair', '#b3a88f', '#93876f', '#7d6a50'],
  ['glass-light', 'glass', 'ribbon', '#cfd2cf', '#7f9299', '#4c5c63'],
  ['panel-gray', 'panel', 'pair', '#aab4b8', '#7d898e', '#59646a'],
  ['apt-cream', 'tower', 'pair', '#dcd7c9', '#c5beae', '#59605f'],
  ['apt-white', 'tower', 'pair', '#d6d8d6', '#bcc2c3', '#4d575b'],
  ['apt-ivory', 'tower', 'pair', '#e0dcd2', '#c9c4b5', '#555b58'],
  ['brick-long-white', 'long-brick', 'tall', '#d9d4c8', '#c4beb2', '#2b2f31'],
  ['brick-long-gray', 'long-brick', 'tall', '#8c8a86', '#77746f', '#24282a'],
  ['brick-stonebase', 'brick', 'pair', '#94543f', '#b7ad9c', '#dedbd2'],
  ['brick-orange', 'brick', 'pair', '#b06a48', '#cdb89a', '#e3e0d6'],
  ['brick-wine', 'brick', 'pair', '#6e3d35', '#a98f7a', '#d8d4c9'],
  ['block-painted', 'block', 'punch', '#bdb6a5', '#a59d8c', '#7d6a50'],
  ['block-bare', 'block', 'punch', '#9d9c97', '#8a8984', '#6b6e6d'],
  ['concrete-bare', 'concrete', 'tall', '#a9a8a3', '#979690', '#2e3335'],
  ['concrete-old', 'concrete', 'pair', '#9a958a', '#868177', '#6a6d6b'],
  ['granite-rough', 'stone-rough', 'punch', '#a8a296', '#8f897d', '#3d4244'],
  ['granite-white', 'stone-large', 'grid', '#cfccc4', '#bab6ad', '#3a4246'],
  ['granite-pink', 'stone-large', 'grid', '#b9a398', '#a48f84', '#3b3f41'],
  ['marble-beige', 'stone-large', 'tall', '#d8cfbd', '#c3b9a5', '#3c4042'],
  ['stone-dark', 'stone-large', 'ribbon', '#5c5a57', '#4b4947', '#23282b'],
  ['mosaic-white', 'mosaic', 'pair', '#dfddd6', '#c9c6bd', '#55605f'],
  ['mosaic-brown', 'mosaic', 'pair', '#8a6a55', '#a18973', '#d9d5cb'],
  ['mosaic-blue', 'mosaic', 'pair', '#8fa3ab', '#7b8e96', '#4b5659'],
  ['render-white', 'stucco-line', 'pair', '#e6e2d8', '#cbc5b8', '#3b4143'],
  ['render-gray', 'stucco-line', 'pair', '#b9b8b2', '#a3a29c', '#33393b'],
  ['render-brown', 'stucco-line', 'pair', '#a58a72', '#8f7660', '#3f3a35'],
  ['metal-silver', 'metal-cassette', 'ribbon', '#b9bfc2', '#a3aaad', '#38424a'],
  ['metal-dark', 'metal-cassette', 'ribbon', '#4c5255', '#3e4447', '#202629'],
  ['metal-rib-white', 'metal-rib', 'slit', '#d5d8d6', '#b9bdbb', '#5a6468'],
  ['metal-rib-blue', 'metal-rib', 'slit', '#7f95a3', '#6c818e', '#4b5a63'],
  ['terracotta', 'terracotta', 'tall', '#b06d4c', '#965a3e', '#2e3031'],
  ['louver-gray', 'louver', 'ribbon', '#9ba0a1', '#848a8b', '#30373a'],
  ['wood-warm', 'wood', 'tall', '#9a6f48', '#7f5a39', '#2c2a27'],
  ['curtain-blue', 'glass', 'curtain', '#4a6b7c', '#6b808b', '#37464e'],
  ['curtain-green', 'glass', 'curtain', '#4f6f68', '#6d857f', '#34443f'],
  ['curtain-bronze', 'glass', 'curtain', '#6a5a48', '#7d6c58', '#3a3128'],
  ['curtain-clear', 'glass', 'curtain', '#7f98a3', '#a9b5ba', '#5b676d'],
  ['office-band', 'tile', 'ribbon', '#d6d5cf', '#c1c0b9', '#3a454b'],
  ['office-grid', 'stone', 'grid', '#a9a7a1', '#94928c', '#2f3639'],
  ['school-cream', 'stucco', 'grid', '#ddd2b4', '#b98f5f', '#5a6a6e'],
  ['apt-corridor', 'tower', 'corridor', '#d5cfbe', '#a8b3a0', '#59605f'],
  ['apt-stonebase', 'tower', 'balcony', '#d9d7d1', '#8d8a84', '#464c4f'],
  ['hanok-plaster', 'hanok', 'lattice', '#e8e1cf', '#7d4330', '#a8875c'],
  ['glass-block', 'glass-block', 'punch', '#b7c2c0', '#9aa5a3', '#4d575b'],
];

export const FACADE_PRESETS = Object.freeze(
  ROWS.map(([name, finish, window, color, trim, frame], index) =>
    Object.freeze({ index, name, finish, window, color, trim, frame })),
);

export const FACADE_PRESET_NAMES = Object.freeze(FACADE_PRESETS.map((preset) => preset.name));

const byName = new Map(FACADE_PRESETS.map((preset) => [preset.name, preset]));

export function facadePreset(name) {
  return byName.get(name) ?? null;
}

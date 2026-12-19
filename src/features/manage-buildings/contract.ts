// 정본: [건물 편집기 설계](../../../design/UI-CANON.md) · 설정 형식은 src/shared/buildings/contract.mjs 와 같다.
// What the buildings screens send and read: the setting values of one building, the 50 wall kinds, and the answers of /api/admin/buildings.

export type Finish = 'stucco' | 'brick' | 'tile' | 'stone' | 'panel' | 'glass' | 'tower' | 'long-brick' | 'block' | 'concrete' | 'stone-rough'
  | 'stone-large' | 'metal-cassette' | 'metal-rib' | 'terracotta' | 'louver' | 'wood' | 'hanok' | 'stucco-line' | 'mosaic' | 'glass-block'
export type WindowKind = 'none' | 'pair' | 'ribbon' | 'curtain' | 'punch' | 'tall' | 'grid' | 'arch' | 'balcony' | 'corridor' | 'slit' | 'lattice'
export type EntranceType = 'auto' | 'glass' | 'steel' | 'shops' | 'shutter' | 'pilotis' | 'canopy' | 'arch' | 'gate' | 'open' | 'none'
export type RoofShape = 'flat' | 'gable' | 'hip' | 'shed' | 'vault' | 'dome' | 'mansard' | 'sawtooth' | 'pyramid' | 'hanok'
export type RoofMaterial = 'concrete' | 'tile' | 'slate' | 'metal' | 'glass' | 'green' | 'wood'
export type RoofProp = 'stair' | 'lift' | 'tank' | 'units' | 'solar' | 'garden' | 'mast' | 'helipad' | 'chimney' | 'billboard'
export type TrimKey = 'sill' | 'hood' | 'guard' | 'rail' | 'unit' | 'pipe' | 'band' | 'fin'
export type Face = 'front' | 'left' | 'right' | 'rear'

export interface Sign { text: string; face: Face; along: number; y: number; size: [number, number]; ink: string; board: string | null; vertical: boolean }
export interface Level { from: number; to: number; preset?: string; finish?: Finish; window?: WindowKind; color?: string }

/** Only the items the operator set. An item that is left out follows the automatic rule. */
export interface Settings {
  v?: 1
  facts?: { floors?: number; heightM?: number; outline?: number[][] | null; roofRiseM?: number }
  facade?: { preset?: string; finish?: Finish; color?: string; trim?: string; frame?: string; window?: WindowKind; bay?: number; tone?: number; wear?: number; dirt?: number
    front?: number; rear?: 'same' | 'blank'; base?: { finish: Finish; heightM: number; color: string } | null; levels?: Level[] }
  entrance?: { type?: EntranceType; wall?: number; at?: number; steps?: number; canopy?: boolean; more?: { type: EntranceType; wall: number; at: number; steps: number }[] }
  roof?: { shape?: RoofShape; material?: RoofMaterial; color?: string; axis?: number; parapetM?: number; props?: RoofProp[] }
  trims?: Partial<Record<TrimKey, 'auto' | number>> & { cornice?: boolean; balcony?: boolean; columns?: number }
  signs?: Sign[]
  civic?: 'auto' | 'none'
  model?: { id: string } | null
}

export const finishes: Finish[] = ['stucco', 'brick', 'tile', 'stone', 'panel', 'glass', 'tower', 'long-brick', 'block', 'concrete', 'stone-rough', 'stone-large',
  'metal-cassette', 'metal-rib', 'terracotta', 'louver', 'wood', 'hanok', 'stucco-line', 'mosaic', 'glass-block']
export const finishLabel: Record<Finish, string> = {
  stucco: '회벽', brick: '벽돌', tile: '타일', stone: '석재', panel: '패널', glass: '유리', tower: '아파트 외벽', 'long-brick': '길쭉한 벽돌', block: '블록',
  concrete: '콘크리트', 'stone-rough': '거친 화강석', 'stone-large': '큰 석재', 'metal-cassette': '금속 카세트', 'metal-rib': '금속 골판', terracotta: '테라코타',
  louver: '루버', wood: '목재', hanok: '한옥 회벽', 'stucco-line': '줄눈 마감', mosaic: '모자이크', 'glass-block': '유리블록',
}
export const windows: WindowKind[] = ['none', 'pair', 'ribbon', 'curtain', 'punch', 'tall', 'grid', 'arch', 'balcony', 'corridor', 'slit', 'lattice']
export const windowLabel: Record<WindowKind, string> = {
  none: '창 없음', pair: '쌍창', ribbon: '가로 띠창', curtain: '커튼월', punch: '뚫린 창', tall: '세로 창', grid: '격자 창', arch: '아치 창',
  balcony: '발코니', corridor: '복도', slit: '가는 세로 창', lattice: '살창',
}
export const entranceTypes: EntranceType[] = ['auto', 'glass', 'steel', 'shops', 'shutter', 'pilotis', 'canopy', 'arch', 'gate', 'open', 'none']
export const entranceLabel: Record<EntranceType, string> = {
  auto: '자동', glass: '유리문', steel: '철문', shops: '상가 출입구', shutter: '셔터', pilotis: '필로티', canopy: '캐노피', arch: '아치', gate: '대문', open: '개방', none: '없음',
}
export const roofShapes: RoofShape[] = ['flat', 'gable', 'hip', 'shed', 'vault', 'dome', 'mansard', 'sawtooth', 'pyramid', 'hanok']
export const roofShapeLabel: Record<RoofShape, string> = {
  flat: '평지붕', gable: '박공', hip: '모임지붕', shed: '한쪽 경사', vault: '아치형', dome: '돔', mansard: '맨사드', sawtooth: '톱니', pyramid: '피라미드', hanok: '한옥 기와',
}
export const roofMaterials: RoofMaterial[] = ['concrete', 'tile', 'slate', 'metal', 'glass', 'green', 'wood']
export const roofMaterialLabel: Record<RoofMaterial, string> = { concrete: '콘크리트', tile: '기와', slate: '슬레이트', metal: '금속', glass: '유리', green: '녹색 방수', wood: '목재' }
export const roofProps: RoofProp[] = ['stair', 'lift', 'tank', 'units', 'solar', 'garden', 'mast', 'helipad', 'chimney', 'billboard']
export const roofPropLabel: Record<RoofProp, string> = {
  stair: '계단실', lift: '승강기탑', tank: '물탱크', units: '실외기', solar: '태양광', garden: '옥상정원', mast: '안테나', helipad: '헬리패드', chimney: '굴뚝', billboard: '옥상 광고판',
}
export const trimKeys: TrimKey[] = ['sill', 'hood', 'guard', 'rail', 'unit', 'pipe', 'band', 'fin']
export const trimLabel: Record<TrimKey, string> = { sill: '창턱', hood: '창 챙', guard: '창 난간', rail: '난간', unit: '실외기', pipe: '배관', band: '띠', fin: '세로 핀' }
export const faceLabel: Record<Face, string> = { front: '정면', left: '왼쪽', right: '오른쪽', rear: '뒷면' }
export const faces: Face[] = ['front', 'left', 'right', 'rear']

export interface Preset { id: number; name: string; finish: Finish; window: WindowKind; wall: string; trim: string; frame: string }
const row = (id: number, name: string, finish: Finish, window: WindowKind, wall: string, trim: string, frame: string): Preset => ({ id, name, finish, window, wall, trim, frame })
/** The 50 wall kinds in the order of the design's list (0–11 are today's palette). */
export const presets: Preset[] = [
  row(0, 'brick-red', 'brick', 'pair', '#9c5f48', '#cbb79a', '#e6e3da'), row(1, 'tile-beige', 'tile', 'pair', '#c6bfac', '#a89f8b', '#4b504e'),
  row(2, 'brick-brown', 'brick', 'pair', '#80503f', '#b79f86', '#dcd9cf'), row(3, 'stone-gray', 'stone', 'pair', '#a7a59f', '#8b8983', '#33393b'),
  row(4, 'stucco-ivory', 'stucco', 'pair', '#dcd6c8', '#b9a78b', '#3c4244'), row(5, 'glass-dark', 'glass', 'ribbon', '#59626a', '#3f474d', '#2a3034'),
  row(6, 'stucco-sand', 'stucco', 'pair', '#b3a88f', '#93876f', '#7d6a50'), row(7, 'glass-light', 'glass', 'ribbon', '#cfd2cf', '#7f9299', '#4c5c63'),
  row(8, 'panel-gray', 'panel', 'pair', '#aab4b8', '#7d898e', '#59646a'), row(9, 'apt-cream', 'tower', 'pair', '#dcd7c9', '#c5beae', '#59605f'),
  row(10, 'apt-white', 'tower', 'pair', '#d6d8d6', '#bcc2c3', '#4d575b'), row(11, 'apt-ivory', 'tower', 'pair', '#e0dcd2', '#c9c4b5', '#555b58'),
  row(12, 'brick-long-white', 'long-brick', 'tall', '#d9d4c8', '#c4beb2', '#2b2f31'), row(13, 'brick-long-gray', 'long-brick', 'tall', '#8c8a86', '#77746f', '#24282a'),
  row(14, 'brick-stonebase', 'brick', 'pair', '#94543f', '#b7ad9c', '#dedbd2'), row(15, 'brick-orange', 'brick', 'pair', '#b06a48', '#cdb89a', '#e3e0d6'),
  row(16, 'brick-wine', 'brick', 'pair', '#6e3d35', '#a98f7a', '#d8d4c9'), row(17, 'block-painted', 'block', 'punch', '#bdb6a5', '#a59d8c', '#7d6a50'),
  row(18, 'block-bare', 'block', 'punch', '#9d9c97', '#8a8984', '#6b6e6d'), row(19, 'concrete-bare', 'concrete', 'tall', '#a9a8a3', '#979690', '#2e3335'),
  row(20, 'concrete-old', 'concrete', 'pair', '#9a958a', '#868177', '#6a6d6b'), row(21, 'granite-rough', 'stone-rough', 'punch', '#a8a296', '#8f897d', '#3d4244'),
  row(22, 'granite-white', 'stone-large', 'grid', '#cfccc4', '#bab6ad', '#3a4246'), row(23, 'granite-pink', 'stone-large', 'grid', '#b9a398', '#a48f84', '#3b3f41'),
  row(24, 'marble-beige', 'stone-large', 'tall', '#d8cfbd', '#c3b9a5', '#3c4042'), row(25, 'stone-dark', 'stone-large', 'ribbon', '#5c5a57', '#4b4947', '#23282b'),
  row(26, 'mosaic-white', 'mosaic', 'pair', '#dfddd6', '#c9c6bd', '#55605f'), row(27, 'mosaic-brown', 'mosaic', 'pair', '#8a6a55', '#a18973', '#d9d5cb'),
  row(28, 'mosaic-blue', 'mosaic', 'pair', '#8fa3ab', '#7b8e96', '#4b5659'), row(29, 'render-white', 'stucco-line', 'pair', '#e6e2d8', '#cbc5b8', '#3b4143'),
  row(30, 'render-gray', 'stucco-line', 'pair', '#b9b8b2', '#a3a29c', '#33393b'), row(31, 'render-brown', 'stucco-line', 'pair', '#a58a72', '#8f7660', '#3f3a35'),
  row(32, 'metal-silver', 'metal-cassette', 'ribbon', '#b9bfc2', '#a3aaad', '#38424a'), row(33, 'metal-dark', 'metal-cassette', 'ribbon', '#4c5255', '#3e4447', '#202629'),
  row(34, 'metal-rib-white', 'metal-rib', 'slit', '#d5d8d6', '#b9bdbb', '#5a6468'), row(35, 'metal-rib-blue', 'metal-rib', 'slit', '#7f95a3', '#6c818e', '#4b5a63'),
  row(36, 'terracotta', 'terracotta', 'tall', '#b06d4c', '#965a3e', '#2e3031'), row(37, 'louver-gray', 'louver', 'ribbon', '#9ba0a1', '#848a8b', '#30373a'),
  row(38, 'wood-warm', 'wood', 'tall', '#9a6f48', '#7f5a39', '#2c2a27'), row(39, 'curtain-blue', 'glass', 'curtain', '#4a6b7c', '#6b808b', '#37464e'),
  row(40, 'curtain-green', 'glass', 'curtain', '#4f6f68', '#6d857f', '#34443f'), row(41, 'curtain-bronze', 'glass', 'curtain', '#6a5a48', '#7d6c58', '#3a3128'),
  row(42, 'curtain-clear', 'glass', 'curtain', '#7f98a3', '#a9b5ba', '#5b676d'), row(43, 'office-band', 'tile', 'ribbon', '#d6d5cf', '#c1c0b9', '#3a454b'),
  row(44, 'office-grid', 'stone', 'grid', '#a9a7a1', '#94928c', '#2f3639'), row(45, 'school-cream', 'stucco', 'grid', '#ddd2b4', '#b98f5f', '#5a6a6e'),
  row(46, 'apt-corridor', 'tower', 'corridor', '#d5cfbe', '#a8b3a0', '#59605f'), row(47, 'apt-stonebase', 'tower', 'balcony', '#d9d7d1', '#8d8a84', '#464c4f'),
  row(48, 'hanok-plaster', 'hanok', 'lattice', '#e8e1cf', '#7d4330', '#a8875c'), row(49, 'glass-block', 'glass-block', 'punch', '#b7c2c0', '#9aa5a3', '#4d575b'),
]
export const presetByName = new Map(presets.map(preset => [preset.name, preset]))

/** The settings laid over the automatic ones, item by item. An array is replaced whole. */
export function mergeSettings(auto: Settings, own: Settings): Settings {
  const plain = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value)
  const out: Record<string, unknown> = { ...auto }
  for (const [group, value] of Object.entries(own)) out[group] = plain(value) && plain(out[group]) ? { ...out[group], ...value } : value
  return out as Settings
}

export type StageState = '통과' | '실패' | '대기' | '안 함'
export const stageNames = ['1 자료', '2 대조', '3 모양', '4 메쉬', '5 검증', '6 지도', '7 기록'] as const
export const baselineNames = ['B1 층', 'B2 건물', 'B3 외벽', 'B4 1층', 'B5 구도', 'B6 비교'] as const

export interface SummaryAnswer {
  counts: { key: string; label: string; value: number }[]
  zones: { id: string; name: string; stages: StageState[]; baseline: StageState[]; notes: Record<string, { value: string; evidence?: string }> }[]
  sources: { id: string; name: string; layer: string; rows: number; adopted: number; fallbacks: number }[]
}
export interface ListRow { key: string; name: string | null; address: string; zone: string; state: string; mode: 'auto' | 'settings' | 'model' }
export interface ListAnswer { rows: ListRow[]; next?: string | null; total: number }
export interface Seen { source: string; value: string; row: string; rejected?: string }
export interface FactLine { item: string; used: string; from: string; differs: boolean; seen: Seen[] }
export interface Reference { id: string; face: Face; title: string; credit: string; takenOn: string; src: string; camera: Camera | null; unusedReason: string | null }
export interface Camera { bearing: number; away: number; middleAway?: number; eye: number; aim: number; fov: number; target: number[] | null }
export interface ItemAnswer {
  key: string; name: string | null; address: string; zone: string; point: [number, number]; mode: 'auto' | 'settings' | 'model'
  version: number; settings: Settings; auto: Settings
  versions: { version: number; savedAt: string; by: string; note: string }[]
  facts: FactLine[]
  references: Reference[]
  missing: { face: Face; nextStep: string }[]
  records: { drawn: string; compare: string | null; judgements: { item: string; ok: boolean; note: string }[]; failure: string | null }
}

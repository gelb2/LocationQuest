// 정본: [건물 편집기 설계](../../../design/UI-CANON.md) · 설정 형식은 src/shared/buildings/contract.mjs 와 같다.
// What the buildings screens send and read. The 50 wall kinds and the merge come from src/shared/buildings (the same files the map and the server use).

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

import { FACADE_PRESETS, FACADE_PRESET_NAMES } from '@/shared/buildings/catalog.mjs'
import { mergeSettings as mergeShared } from '@/shared/buildings/contract.mjs'

export interface Preset { id: number; name: string; finish: Finish; window: WindowKind; wall: string; trim: string; frame: string }
export const presets: Preset[] = FACADE_PRESETS.map(preset => ({ id: preset.index, name: preset.name, finish: preset.finish as Finish, window: preset.window as WindowKind,
  wall: preset.color, trim: preset.trim, frame: preset.frame }))
export const presetByName = new Map(presets.map(preset => [preset.name, preset]))
export const presetNames: readonly string[] = FACADE_PRESET_NAMES

/** The Korean name shown for each wall kind; the identifier is shown small beside it. */
export const presetLabel: Record<string, string> = {
  'brick-red': '붉은 벽돌', 'tile-beige': '베이지 타일', 'brick-brown': '갈색 벽돌', 'stone-gray': '회색 석재', 'stucco-ivory': '아이보리 회벽',
  'glass-dark': '짙은 유리', 'stucco-sand': '모래색 회벽', 'glass-light': '밝은 유리', 'panel-gray': '회색 패널', 'apt-cream': '크림색 아파트',
  'apt-white': '흰색 아파트', 'apt-ivory': '아이보리 아파트', 'brick-long-white': '흰 길쭉 벽돌', 'brick-long-gray': '회색 길쭉 벽돌',
  'brick-stonebase': '석재 기단 벽돌', 'brick-orange': '주황 벽돌', 'brick-wine': '와인색 벽돌', 'block-painted': '칠한 블록', 'block-bare': '맨 블록',
  'concrete-bare': '노출 콘크리트', 'concrete-old': '낡은 콘크리트', 'granite-rough': '거친 화강석', 'granite-white': '흰 화강석', 'granite-pink': '분홍 화강석',
  'marble-beige': '베이지 대리석', 'stone-dark': '짙은 석재', 'mosaic-white': '흰 모자이크', 'mosaic-brown': '갈색 모자이크', 'mosaic-blue': '푸른 모자이크',
  'render-white': '흰 줄눈 마감', 'render-gray': '회색 줄눈 마감', 'render-brown': '갈색 줄눈 마감', 'metal-silver': '은색 금속', 'metal-dark': '짙은 금속',
  'metal-rib-white': '흰 금속 골판', 'metal-rib-blue': '푸른 금속 골판', terracotta: '테라코타', 'louver-gray': '회색 루버', 'wood-warm': '따뜻한 목재',
  'curtain-blue': '푸른 커튼월', 'curtain-green': '녹색 커튼월', 'curtain-bronze': '청동색 커튼월', 'curtain-clear': '맑은 커튼월', 'office-band': '업무용 띠창',
  'office-grid': '업무용 격자', 'school-cream': '학교 크림색', 'apt-corridor': '복도식 아파트', 'apt-stonebase': '석재 기단 아파트', 'hanok-plaster': '한옥 회벽',
  'glass-block': '유리블록',
}

/** The settings laid over the automatic ones, item by item (the shared merge: arrays are replaced whole, null means automatic). */
export const mergeSettings = (auto: Settings, own: Settings) => mergeShared(auto as never, own as never) as Settings

export type StageState = '통과' | '실패' | '대기' | '안 함'
/** Stages 1–7 of a zone are the steps of the region procedure; B1–B6 are the comparisons with the Gwangju baseline (design 9.2). */
export const stageNames = ['1 구역 경계', '2 구역 자료', '3 2D·3D 검사', '4 촬영 지점의 주인공', '5 장소 그림', '6 성능 측정', '7 배포'] as const
export const baselineNames = ['B1 층별 자료량', 'B2 건물 항목', 'B3 촬영 지점과 그림', 'B4 부품 비율', 'B5 이름 있는 건물', 'B6 같은 구도 화면'] as const
export const referenceFaces = ['front', 'left', 'right', 'rear', 'roof', 'entrance', 'feature'] as const
export type ReferenceFace = typeof referenceFaces[number]
export const referenceFaceLabel: Record<ReferenceFace, string> = { front: '정면', left: '왼쪽', right: '오른쪽', rear: '뒷면', roof: '지붕', entrance: '입구', feature: '특징' }
export const landmarkStateLabel: Record<string, string> = { waiting: '대기', working: '작업 중', passed: '통과', deferred: '보류' }
export const kindLabel: Record<string, string> = { building: '건물', gate: '문', bridge: '다리', park: '공원', site: '터', statue: '동상' }

export interface CellDetail { value: string; evidence?: string }
export interface CountView { key: string; label: string; value: number; rows: 'landmarks' | 'checks' | 'stages' }
export interface ZoneView { id: string; name: string; stages: StageState[]; baseline: StageState[]; cells: Record<string, CellDetail> }
export interface SummaryView { counts: CountView[]; zones: ZoneView[]; revision: number | null }
export interface FoundBuilding { key: string; name: string | null; address: string | null; tile: string | null; version: number }
export interface FactLine { item: string; used: string; from: string; differs: boolean; seen: { source: string; value: string; row: string; rejected?: string }[] }
export interface LandmarkRow { id: string; latitude?: number; longitude?: number; name: string; zone: string; zoneName: string; kind: string; class: string; state: string; reason: string | null; buildingKeys: string[]; version: number | null }
export interface ListView { rows: LandmarkRow[]; next: string | null; buildings: FoundBuilding[] }
export interface Camera { bearing: number; away: number; middleAway?: number; eye: number; aim: number; fov: number; target: number[] | null }
export interface ReferenceView { id: string; faces: ReferenceFace[]; title: string; credit: string; takenOn: string; src: string | null; url: string | null; camera: Camera | null; state: string; unusedReason: string | null; oldLook: boolean }
export interface MissingFace { face: ReferenceFace; nextStep: string }
export interface Judgement { item: string; ok: boolean; note: string }
export interface ItemView {
  key: string; landmarkId: string | null; name: string | null; zone: string; zoneName: string; point: [number, number] | null; tile: string | null; mode: 'auto' | 'settings' | 'model'
  version: number; settings: Settings; auto: Settings | null; identity: object | null; facts: FactLine[] | null
  versions: { version: number; savedAt: string; by: string; note: string }[]
  references: ReferenceView[]; missing: MissingFace[]
  records: { drawn: string; compareSrc: string | null; judgements: Judgement[]; failure: string | null }
}

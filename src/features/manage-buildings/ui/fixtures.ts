// Test answers in the shape of the design's chapter 1 and 13.3, used only while the server has no /api/admin/buildings route.
import type { ItemAnswer, ListAnswer, ListRow, Settings, SummaryAnswer } from '../contract'

const picture = (wall: string, label: string, floors = 12) => {
  const windows = Array.from({ length: floors * 5 }, (_, i) => `<rect x="${24 + (i % 5) * 34}" y="${16 + Math.floor(i / 5) * 12}" width="18" height="7" fill="#37464e"/>`).join('')
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="180" viewBox="0 0 240 180"><rect width="240" height="180" fill="#cfd8dc"/><rect x="14" y="8" width="212" height="164" fill="${wall}"/>${windows}<text x="10" y="176" font-size="10" fill="#172c31">${label}</text></svg>`)
}

const zones: SummaryAnswer['zones'] = [
  { id: 'jongno', name: '종로', stages: ['통과', '통과', '통과', '통과', '실패', '통과', '통과'], baseline: ['실패', '통과', '통과', '대기', '대기', '대기'],
    notes: { 'B1': { value: 'street.fences 8.9 / 광주 99.0', evidence: '원천에서 그린 비율 0.4' }, '5': { value: '어긋난 건물 6채', evidence: '층수 3채, 윤곽 3채' } } },
  { id: 'namsan', name: '남산', stages: ['통과', '통과', '통과', '통과', '통과', '통과', '통과'], baseline: ['통과', '통과', '통과', '통과', '통과', '통과'], notes: {} },
  { id: 'jamsil', name: '잠실', stages: ['통과', '통과', '대기', '대기', '대기', '대기', '대기'], baseline: ['대기', '대기', '대기', '대기', '대기', '대기'], notes: {} },
  { id: 'hongdae', name: '홍대', stages: ['통과', '대기', '대기', '대기', '대기', '대기', '대기'], baseline: ['대기', '대기', '대기', '대기', '대기', '대기'], notes: {} },
  { id: 'dongdaemun', name: '동대문', stages: ['안 함', '안 함', '안 함', '안 함', '안 함', '안 함', '안 함'], baseline: ['안 함', '안 함', '안 함', '안 함', '안 함', '안 함'], notes: {} },
]
const summary: SummaryAnswer = {
  counts: [
    { key: 'auto-landmark', label: '자동 생성으로 남은 명소', value: 14 }, { key: 'empty-face', label: '자료가 빈 면이 있는 명소', value: 31 },
    { key: 'unused-reference', label: '안 쓴 자료', value: 57 }, { key: 'mismatch', label: '어긋난 건물', value: 6 },
    { key: 'fallback', label: '대신 일반 건물로 그린 곳', value: 2 }, { key: 'no-record', label: '기록 없는 단계', value: 18 },
    { key: 'below-baseline', label: '광주보다 낮은 항목', value: 9 },
  ],
  zones,
  sources: [
    { id: 'register-title', name: '서울 건축물대장 표제부', layer: '건물', rows: 0, adopted: 0, fallbacks: 0 },
    { id: 'vworld', name: 'GIS건물통합정보', layer: '건물', rows: 583085, adopted: 41210, fallbacks: 3120 },
    { id: 'ngii-building', name: '국토지리정보원 수치지도 건물', layer: '건물', rows: 120344, adopted: 9011, fallbacks: 8120 },
    { id: 'osm', name: 'OpenStreetMap', layer: '건물·길', rows: 98211, adopted: 5230, fallbacks: 700 },
    { id: 'shops', name: '상가(상권)정보', layer: '1층', rows: 31870, adopted: 12033, fallbacks: 0 },
  ],
}

const names = ['종로타워', '교보생명빌딩', '광화문빌딩', '서울YMCA', '종로구청', '세종문화회관', '조계사 대웅전', '청계천 한화빌딩']
const rows: ListRow[] = Array.from({ length: 120 }, (_, i) => ({
  key: 'gis_buildings/1111000019' + String(9930 + i), name: i < names.length ? names[i] : i % 3 === 0 ? null : `종로 ${i}번 건물`,
  address: `서울특별시 종로구 종로2가 ${6 + i}`, zone: 'jongno', state: i % 7 === 0 ? '어긋남' : '통과', mode: i === 0 ? 'model' : i % 5 === 0 ? 'settings' : 'auto',
}))

const auto: Settings = {
  v: 1, facts: { floors: 24, heightM: 133.5, roofRiseM: 0 },
  facade: { preset: 'curtain-blue', finish: 'glass', color: '#4a6b7c', trim: '#6b808b', frame: '#37464e', window: 'curtain', bay: 1.2, tone: 6, wear: 0.3, dirt: 0.2, front: 0, rear: 'same',
    base: { finish: 'stone-rough', heightM: 0.9, color: '#8f897d' }, levels: [{ from: 1, to: 2, preset: 'granite-white', window: 'tall' }] },
  entrance: { type: 'canopy', wall: 3, at: 0.5, steps: 2, canopy: true },
  roof: { shape: 'flat', material: 'concrete', color: '#8b8e88', axis: 0, parapetM: 1.1, props: ['stair', 'units', 'helipad'] },
  trims: { sill: 'auto', hood: 0, guard: 0, rail: 0, unit: 0, pipe: 0, band: 'auto', fin: 'auto', cornice: false, balcony: false, columns: 0 },
  signs: [{ text: '종로타워', face: 'front', along: 0.5, y: 126, size: [14, 3], ink: '#f4f4f0', board: null, vertical: false }], civic: 'none', model: null,
}
let saved: Settings = {}
let version = 3
const state = { conflicts: 0 }

function item(key: string): ItemAnswer {
  const row = rows.find(each => each.key === key) ?? rows[0]
  return {
    key: row.key, name: row.name, address: row.address, zone: row.zone, point: [37.570738, 126.983629], mode: row.mode === 'model' ? 'model' : Object.keys(saved).length ? 'settings' : 'auto',
    version, settings: saved, auto,
    versions: [{ version: 3, savedAt: '2026-12-19 14:02', by: 'operator', note: '유리 색을 바꿈' }, { version: 2, savedAt: '2026-12-18 17:40', by: 'operator', note: '입구 자리를 고침' }, { version: 1, savedAt: '2026-12-18 11:20', by: 'run', note: '자동 생성' }],
    facts: [
      { item: '층수', used: '24', from: '브이월드', differs: false, seen: [{ source: '브이월드', value: '24', row: '행 118204' }, { source: '대장 표제부', value: '24', row: '행 90311' }, { source: '국토지리정보원', value: '24', row: 'UFID 7731' }] },
      { item: '높이', used: '133.5 m', from: '브이월드', differs: true, seen: [{ source: '브이월드', value: '133.5', row: '행 118204' }, { source: '대장 표제부', value: '132.9', row: '행 90311', rejected: '브이월드와 0.5% 넘게 다름' }] },
      { item: '지붕', used: '평지붕 · 콘크리트', from: '대장 표제부', differs: false, seen: [{ source: '대장 표제부', value: '(철근)콘크리트 / 평슬래브', row: '행 90311' }] },
      { item: '입구', used: '벽 3 · 폭 12.4 m', from: '출입구 자료', differs: false, seen: [{ source: '출입구 자료', value: 'EH_IA · ED_EA', row: '식별자 E-4471' }] },
      { item: '이름', used: '종로타워', from: '대장 기본개요', differs: false, seen: [] },
    ],
    references: [
      { id: 'r1', face: 'front', title: '종로타워 정면', credit: '위키미디어 커먼즈', takenOn: '2019-05', src: picture('#4a6b7c', '정면'), camera: { bearing: 180, away: 89, eye: 1.6, aim: 8.3, fov: 62, target: null }, unusedReason: null },
      { id: 'r2', face: 'left', title: '종로타워 서쪽', credit: '서울시 열린데이터광장', takenOn: '2021-09', src: picture('#5a7b8c', '왼쪽'), camera: null, unusedReason: null },
    ],
    missing: [{ face: 'right', nextStep: '3단계 사진 사이트 검색' }, { face: 'rear', nextStep: '5단계 영어 이름 검색' }],
    records: { drawn: '전용 모형 code:jongno/종로타워 · 삼각형 21,034 · 부품 3', compare: picture('#4a6b7c', '비교'),
      judgements: [{ item: '창 간격', ok: false, note: '사진은 한 층에 14칸, 지도는 9칸' }, { item: '지붕 모양', ok: true, note: '평지붕 일치' }], failure: null },
  }
}

export function fixtureAnswer(path: string, method: string, value?: object): unknown {
  const url = new URL(path, 'http://x')
  const pathname = url.pathname
  if (pathname === '/api/admin/buildings/summary') return summary
  if (pathname === '/api/admin/buildings' && method === 'GET') {
    const q = (url.searchParams.get('q') ?? '').trim(), zone = url.searchParams.get('zone'), status = url.searchParams.get('state'), after = Number(url.searchParams.get('cursor') ?? 0)
    const hit = rows.filter(row => (!q || (row.name ?? '').includes(q) || row.address.includes(q) || row.key.includes(q)) && (!zone || row.zone === zone)
      && (!status || (status === 'mismatch' ? row.state === '어긋남' : status === 'auto-landmark' ? row.mode !== 'model' && !!row.name : true)))
    const page = hit.slice(after, after + 50)
    const answer: ListAnswer = { rows: page, next: after + 50 < hit.length ? String(after + 50) : null, total: hit.length }
    return answer
  }
  if (pathname === '/api/admin/buildings/item') return item(url.searchParams.get('key') ?? rows[0].key)
  if (pathname === '/api/admin/buildings/settings' && method === 'POST') {
    const body = value as { baseVersion: number; settings: Settings }
    if (state.conflicts > 0) { state.conflicts--; version++; throw new (class extends Error { code = 'BUILDING_CHANGED' })() }
    saved = body.settings; return { version: ++version }
  }
  if (pathname === '/api/admin/buildings/restore') return { version: ++version }
  if (pathname === '/api/admin/buildings/publish') return { revision: 13 }
  if (pathname === '/api/admin/buildings/rollback') return { revision: 12 }
  if (pathname === '/api/admin/buildings/reference') return {}
  return undefined
}
/** The next save answers 409, as when someone else saved first (a page opened with ?conflict=1). */
export const fixtureConflict = () => { state.conflicts = 1 }

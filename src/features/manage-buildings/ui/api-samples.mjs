// Answers in the shape of /api/admin/buildings (database rows, counts as strings). Used by the tests and by a local capture server, never by the screens.
const key = 'gis_buildings/11110000199930'
const picture = (wall, label) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="240" height="180"><rect width="240" height="180" fill="#cfd8dc"/><rect x="14" y="8" width="212" height="164" fill="${wall}"/><text x="10" y="176" font-size="10">${label}</text></svg>`)
export const pictures = { 'aaaaaaaa-0000-4000-8000-000000000001': picture('#4a6b7c', 'front'), 'aaaaaaaa-0000-4000-8000-000000000002': picture('#5a7b8c', 'left') }

export const summary = {
  counts: { autoLandmarks: '14', emptyFaceLandmarks: '31', unusedReferences: '57', mismatched: '6', fallbacks: '2', belowGwangju: '9', revision: 12 },
  zones: [
    { zone: 'jongno', stage: 1, checkId: 'region-edge', result: 'pass', summary: { value: '경계 일치' }, recordedAt: '2026-12-19T10:00:00Z' },
    { zone: 'jongno', stage: 2, checkId: 'facts', result: 'pass', summary: { value: '층수 24 일치' }, recordedAt: '2026-12-19T10:00:00Z' },
    { zone: 'jongno', stage: 3, checkId: 'sheet', result: 'fail', summary: { value: '오류 3건', evidence: '시트 3장' }, recordedAt: '2026-12-19T10:00:00Z' },
    { zone: 'jongno', stage: 7, checkId: 'B1', result: 'fail', summary: { value: 'street.fences 8.9 / 광주 99.0', evidence: '그린 비율 0.4' }, recordedAt: '2026-12-19T10:00:00Z' },
    { zone: 'namsan', stage: 1, checkId: 'region-edge', result: 'pass', summary: {}, recordedAt: '2026-12-19T10:00:00Z' },
    { zone: 'namsan', stage: 2, checkId: 'facts', result: 'waiting', summary: {}, recordedAt: '2026-12-19T10:00:00Z' },
  ],
  sources: [{ source: 'register-title', layer: '건물', rowsRead: '0', inZone: '0', adopted: '0', fallbacks: '0' }, { source: 'vworld', layer: '건물', rowsRead: '583085', inZone: '41210', adopted: '9011', fallbacks: '3120' }],
  landmarks: [{ zone: 'jongno', state: 'waiting', count: 8 }, { zone: 'namsan', state: 'passed', count: 3 }],
  missingStages: { jongno: [4, 5, 6], namsan: [3, 4, 5, 6, 7] },
}

const names = ['종로타워', '교보생명빌딩', '광화문빌딩', '서울YMCA', '종로구청', '세종문화회관']
export const landmarks = names.map((name, i) => ({ id: 'jongno-' + i + '-sample', name, zone: 'jongno', kind: 'building', class: 'landmark', state: i % 3 === 0 ? 'waiting' : 'working', reason: null,
  buildingKeys: ['gis_buildings/1111000019' + String(9930 + i)], version: i === 0 ? 3 : null }))

export const item = {
  key,
  versions: [{ version: 3, origin: 'operator', settings: { v: 1, facade: { color: '#4a6b7c' } }, identity: { tile: '-13_-2', pnu: '1111013800100060000' }, landmarkId: 'jongno-0-sample', actorName: '운영자', agentCall: null, note: '유리 색을 바꿈', createdAt: '2026-12-19T14:02:00Z' },
    { version: 2, origin: 'agent', settings: { v: 1 }, identity: { tile: '-13_-2' }, landmarkId: 'jongno-0-sample', actorName: null, agentCall: 'x', note: null, createdAt: '2026-12-18T17:40:00Z' }],
  landmark: { id: 'jongno-0-sample', name: '종로타워', zone: 'jongno', kind: 'building', class: 'landmark', state: 'working', reason: null, identity: { tile: '-13_-2' }, listedFrom: [], latitude: 37.570738, longitude: 126.983629 },
  references: [
    { id: 'r1', step: 1, faces: ['front'], url: null, sourceFile: 'photos/a.jpg', title: '종로타워 정면', credit: '위키미디어 커먼즈', takenOn: '2019-05', foundOn: '2026-12-19', oldLook: false, camera: { bearing: 180, away: 89, eye: 1.6, aim: 8.3, fov: 62, target: null }, photoKey: 'aaaaaaaa-0000-4000-8000-000000000001', state: 'used', unusedReason: null },
    { id: 'r2', step: 3, faces: ['left'], url: null, sourceFile: 'photos/b.jpg', title: '종로타워 서쪽', credit: '서울시', takenOn: '2021-09', foundOn: '2026-12-19', oldLook: false, camera: null, photoKey: 'aaaaaaaa-0000-4000-8000-000000000002', state: 'pending', unusedReason: null },
  ],
  searches: [{ face: 'right', round: 1, step: 3, queries: ['종로타워'], result: 'none', searchedAt: '2026-12-19T09:00:00Z' }],
  comparisons: [{ id: 'c1', against: 'photo', referenceId: 'r1', imageKey: 'bbbbbbbb-0000-4000-8000-000000000001', camera: {}, settingsHash: 'a1b2', verdict: 'fail', items: [{ item: '창 간격', ok: false, photo: '한 층에 14칸', ours: '9칸', change: 'facade.bay를 0.65로' }], createdAt: '2026-12-19T12:00:00Z' }],
  facts: { floors: { use: 24, from: 'v', seen: [['v', 24, '행 118204'], ['r', 24, '행 90311']], differs: false }, height: { use: 133.5, from: 'v', seen: [['v', 133.5, '행 118204'], ['r', 132.9, '행 90311', '브이월드와 0.5% 넘게 다름']], differs: true },
    roof: { use: 'flat', material: 'concrete', from: 'r', seen: [['r', '평슬래브', '행 90311']] }, entrance: { use: { point: [12.4, -31] }, from: 'e', seen: [] }, id: { pnu: '1' } },
  use: { revision: 12, kind: 'model', model: 'code:jongno/종로타워', fallback: null, checks: {}, recordedAt: '2026-12-19T13:00:00Z' },
  auto: { v: 1, facts: { floors: 24, heightM: 133.5, roofRiseM: 0 },
    facade: { preset: 'curtain-blue', finish: 'glass', color: '#4a6b7c', trim: '#6b808b', frame: '#37464e', window: 'curtain', bay: 1.2, tone: 6, wear: 0.3, dirt: 0.2, front: 0, rear: 'same' },
    entrance: { type: 'canopy', wall: 3, at: 0.5, steps: 2, canopy: true }, roof: { shape: 'flat', material: 'concrete', color: '#8b8e88', axis: 0, parapetM: 1.1, props: ['stair', 'units', 'helipad'] },
    trims: { sill: 'auto', hood: 0, guard: 0, rail: 0, unit: 0, pipe: 0, band: 'auto', fin: 'auto', cornice: false, balcony: false, columns: 0 }, civic: 'none' },
}

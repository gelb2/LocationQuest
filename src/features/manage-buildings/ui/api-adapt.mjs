// The answers of /api/admin/buildings (database rows, see web.server.ts) turned into what the screens show.

import regions from '../../../../game-map/geodata/cities/seoul/regions.json' with { type: 'json' }
import landmarkZones from '../../../../game-map/geodata/cities/seoul/landmark-zones.json' with { type: 'json' }

// 지도 구역의 이름이 먼저다. 명소 명단의 40구역 가운데 지도 구역에 없는 것은 명단의 이름을 쓴다.
const zoneNames = new Map([...Object.entries(landmarkZones), ...regions.map(region => [region.id, region.title])])
const zoneName = id => zoneNames.get(id) ?? id
const faces = ['front', 'left', 'right', 'rear', 'roof', 'entrance', 'feature']
const stateOf = rows => !rows.length ? '안 함' : rows.some(row => row.result === 'fail') ? '실패' : rows.some(row => row.result === 'waiting') ? '대기' : '통과'

function text(summary) {
  if (summary === null || summary === undefined) return { value: '' }
  if (typeof summary === 'string') return { value: summary }
  if (typeof summary === 'object' && !Array.isArray(summary)) {
    const value = summary.value ?? summary.message ?? summary.text
    const evidence = summary.evidence
    if (value !== undefined || evidence !== undefined) return { value: String(value ?? ''), ...(evidence ? { evidence: String(evidence) } : {}) }
  }
  return { value: JSON.stringify(summary).slice(0, 240) }
}

export function adaptSummary(raw) {
  const counts = raw.counts ?? {}
  const rows = raw.zones ?? []
  const ids = [...new Set([...rows.map(row => row.zone), ...(raw.landmarks ?? []).map(row => row.zone)])].sort()
  const zones = ids.map(id => {
    const own = rows.filter(row => row.zone === id)
    const cells = {}
    const stages = [1, 2, 3, 4, 5, 6, 7].map(stage => {
      const mine = own.filter(row => row.stage === stage && !String(row.checkId).startsWith('B'))
      if (mine.length) cells[String(stage)] = { value: mine.map(row => `${row.checkId} ${row.result === 'pass' ? '통과' : row.result === 'fail' ? '실패' : '대기'}${text(row.summary).value ? ' · ' + text(row.summary).value : ''}`).join(' / ') }
      return stateOf(mine)
    })
    const baseline = [1, 2, 3, 4, 5, 6].map(n => {
      const mine = own.filter(row => row.checkId === 'B' + n)
      if (mine.length) cells['B' + n] = text(mine[0].summary)
      return stateOf(mine)
    })
    return { id, name: zoneName(id), stages, baseline, cells }
  })
  const missing = Object.values(raw.missingStages ?? {}).reduce((sum, list) => sum + list.length, 0)
  const num = value => Number(value ?? 0)
  return {
    revision: counts.revision === null || counts.revision === undefined ? null : Number(counts.revision),
    zones,
    counts: [
      { key: 'autoLandmarks', label: '자동 생성으로 남은 명소', value: num(counts.autoLandmarks), rows: 'landmarks' },
      { key: 'emptyFaceLandmarks', label: '자료가 빈 면이 있는 명소', value: num(counts.emptyFaceLandmarks), rows: 'landmarks' },
      { key: 'unusedReferences', label: '안 쓴 자료', value: num(counts.unusedReferences), rows: 'landmarks' },
      { key: 'mismatched', label: '어긋난 건물', value: num(counts.mismatched), rows: 'checks' },
      { key: 'fallbacks', label: '대신 일반 건물로 그린 곳', value: num(counts.fallbacks), rows: 'landmarks' },
      { key: 'missingStages', label: '기록 없는 단계', value: missing, rows: 'stages' },
      { key: 'belowGwangju', label: '광주보다 낮은 항목', value: num(counts.belowGwangju), rows: 'checks' },
    ],
    sources: (raw.sources ?? []).map(row => ({ id: row.source, name: row.source, layer: row.layer, rows: Number(row.rowsRead), inZone: Number(row.inZone), adopted: Number(row.adopted), fallbacks: Number(row.fallbacks) }))
      .sort((a, b) => (a.rows === 0 ? 0 : 1) - (b.rows === 0 ? 0 : 1) || b.rows - a.rows),
    failing: rows.filter(row => row.result === 'fail').map(row => ({ zone: row.zone, zoneName: zoneName(row.zone), stage: row.stage, check: row.checkId, ...text(row.summary) })),
    missingStages: raw.missingStages ?? {},
  }
}

export function adaptList(raw) {
  return {
    next: raw.next ?? null,
    rows: (raw.items ?? []).map(row => ({ ...row, zoneName: zoneName(row.zone), version: row.version ?? null })),
    buildings: (raw.buildings ?? []).map(row => ({ key: row.key, name: row.name ?? null, address: row.address ?? null, tile: row.tile ?? null, version: row.version })),
  }
}

const factLabels = { floors: '층수', height: '높이', roof: '지붕', use: '용도', structure: '구조', approved: '사용승인', name: '이름', address: '주소', entrance: '입구', outline: '윤곽' }
const sourceLabels = { v: '브이월드', r: '대장 표제부', b: '대장 기본개요', n: '국토지리정보원', o: 'OpenStreetMap', e: '출입구', s: '상가', f: '공공시설', u: '사용자' }
const show = value => value !== null && typeof value === 'object' ? JSON.stringify(value) : String(value)

/** The comparison table of one building (design 1.3): one line per item with what each source says and where it was read. */
export function adaptFacts(entry, sources) {
  const names = { ...sourceLabels, ...(sources ?? {}) }
  const facts = entry?.facts ?? entry
  if (!facts || typeof facts !== 'object') return null
  const lines = []
  for (const [key, field] of Object.entries(facts)) {
    if (!field || typeof field !== 'object' || Array.isArray(field) || !('use' in field)) continue
    const seen = (field.seen ?? []).map(([source, value, row, rejected]) => ({ source: names[source] ?? String(source), value: show(value), row: String(row ?? ''), ...(rejected ? { rejected: String(rejected) } : {}) }))
    const used = key === 'outline' ? (names[field.use] ?? String(field.use)) : field.use !== null && typeof field.use === 'object' && 'point' in field.use ? '입구 ' + show(field.use.point) : show(field.use ?? '')
    lines.push({ item: factLabels[key] ?? key, used: field.material ? `${used} · ${field.material}` : used, from: names[field.from] ?? String(field.from ?? ''), differs: !!field.differs, seen })
  }
  return lines
}

const fallbackText = { module: '전용 모형을 불러오지 못해 일반 건물로 그렸습니다.', parts: '부품 모형을 쓰지 못해 일반 건물로 그렸습니다.', settings: '설정 파일이 없어 일반 건물로 그렸습니다.', error: '그리다 오류가 나 일반 건물로 그렸습니다.' }
const kindText = { auto: '자동 설정', settings: '직접 정한 설정', model: '전용 모형' }

function nextStep(face, searches) {
  const mine = searches.filter(row => row.face === face)
  if (!mine.length) return '1단계 사용자가 준 자료부터 찾기'
  const last = Math.max(...mine.map(row => row.step))
  return last >= 7 ? '7단계까지 찾았지만 자료가 없음. 다음 실행이 1단계부터 다시 찾음' : `${last + 1}단계`
}

const clean = settings => { const { v, ...rest } = settings ?? {}; return rest }

export function adaptItem(raw) {
  const versions = raw.versions ?? []
  const latest = versions[0]
  const landmark = raw.landmark
  const identity = latest?.identity ?? landmark?.identity ?? null
  const tile = identity && typeof identity.tile === 'string' ? identity.tile : null
  const references = (raw.references ?? []).map(row => ({
    id: row.id, faces: row.faces ?? [], title: row.title, credit: row.credit ?? '', takenOn: row.takenOn ?? '', oldLook: !!row.oldLook, state: row.state, unusedReason: row.unusedReason ?? null,
    src: row.photoKey ? '/api/admin/buildings/photo/' + row.photoKey : null, url: row.url ?? null, camera: row.camera ?? null,
  }))
  const have = new Set(references.filter(row => row.state !== 'unused' && !row.oldLook).flatMap(row => row.faces))
  const comparisons = raw.comparisons ?? []
  const judged = comparisons.find(row => row.verdict)
  const use = raw.use
  const mode = use?.kind ?? (versions.length ? 'settings' : 'auto')
  const latitude = landmark?.latitude, longitude = landmark?.longitude
  return {
    key: raw.key, landmarkId: landmark?.id ?? latest?.landmarkId ?? null, name: landmark?.name ?? null, zone: landmark?.zone ?? '', zoneName: landmark?.zone ? zoneName(landmark.zone) : '', tile, identity, mode,
    point: typeof latitude === 'number' && typeof longitude === 'number' ? [latitude, longitude] : null,
    version: latest?.version ?? 0, settings: clean(latest?.settings), auto: raw.auto ? clean(raw.auto) : null,
    versions: versions.map(row => ({ version: row.version, savedAt: String(row.createdAt ?? '').slice(0, 16).replace('T', ' '), by: row.actorName ?? row.origin, note: row.note ?? '' })),
    facts: raw.facts ? adaptFacts(raw.facts, raw.factSources) : null,
    references,
    missing: faces.filter(face => !have.has(face)).map(face => ({ face, nextStep: nextStep(face, raw.searches ?? []) })),
    records: {
      drawn: use ? `${kindText[use.kind] ?? use.kind}${use.model ? ' · ' + use.model : ''} · 발행 ${use.revision}` : '지도에 그린 기록이 없습니다.',
      compareSrc: comparisons[0]?.imageKey ? '/api/admin/buildings/compare/' + comparisons[0].imageKey : null,
      judgements: (judged?.items ?? []).map(row => ({ item: String(row.item ?? ''), ok: !!row.ok, note: [row.photo && `사진: ${row.photo}`, row.ours && `지도: ${row.ours}`, row.change && `고칠 것: ${row.change}`].filter(Boolean).join(' · ') })),
      failure: use?.fallback ? fallbackText[use.fallback] ?? use.fallback : null,
    },
  }
}

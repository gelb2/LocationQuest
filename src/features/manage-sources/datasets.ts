// 정본: [규칙 매핑](../../../SOURCE-PIPELINE-CANON.md#규칙-매핑)
// Turns a saved standard-data file into place candidates by fixed rules. No model call and no network.

export const parserVersion = 'standard-v1'
export const maxSourceBytes = 1_000_000

type Row = Record<string, unknown>

export interface Dataset {
  id: string
  title: string
  provider: string
  url: string
  reuseScope: string
  kind: string
  required: string[]
}

export interface Candidate {
  rowNo: number
  record: string
  name: string
  kind: string
  address: string
  latitude: number
  longitude: number
  labels: string[]
  facts: Record<string, string>
  row: Record<string, string>
}

export type Exclusion = '광주시 밖' | '좌표 없음' | '뺄 시설' | '걸어갈 수 없음' | '이름 없음' | '중복'

export interface Mapping {
  dataDate: string | null
  rowCount: number
  candidates: Candidate[]
  excluded: Partial<Record<Exclusion, number>>
}

const reuse = '공공데이터포털 이용허락범위 제한 없음'

export const datasets: Dataset[] = [
  { id: '15012890', title: '전국도시공원정보표준데이터', provider: '지방자치단체 · 공공데이터포털', kind: '공원',
    url: 'https://www.data.go.kr/data/15012890/standard.do', reuseScope: reuse, required: ['공원명', '공원구분', '관리번호', '위도', '경도'] },
  { id: '15028196', title: '전국교량표준데이터', provider: '국토교통부 · 공공데이터포털', kind: '다리',
    url: 'https://www.data.go.kr/data/15028196/standard.do', reuseScope: reuse, required: ['교량명', '도로종류', '교량시작점위도', '교량시작점경도', '교량종료점위도', '교량종료점경도'] },
  { id: '15013109', title: '전국도서관표준데이터', provider: '지방자치단체·교육청 · 공공데이터포털', kind: '도서관',
    url: 'https://www.data.go.kr/data/15013109/standard.do', reuseScope: reuse, required: ['도서관명', '도서관유형', '위도', '경도'] },
  { id: '15017323', title: '전국박물관미술관정보표준데이터', provider: '지방자치단체 · 공공데이터포털', kind: '박물관',
    url: 'https://www.data.go.kr/data/15017323/standard.do', reuseScope: reuse, required: ['시설명', '박물관미술관구분', '위도', '경도'] },
]

export function findDataset(id: unknown) {
  return datasets.find(dataset => dataset.id === id)
}

const text = (value: unknown) => typeof value === 'string' ? value.replace(/\s+/gu, ' ').trim() : typeof value === 'number' ? String(value) : ''
const number = (value: unknown) => {
  const parsed = Number(text(value))
  return Number.isFinite(parsed) && parsed !== 0 ? parsed : undefined
}
const inCity = (latitude?: number, longitude?: number): latitude is number =>
  latitude !== undefined && longitude !== undefined && latitude > 37.29 && latitude < 37.53 && longitude > 127.12 && longitude < 127.48

function inGwangju(row: Row) {
  const code = text(row['시군구코드']) || (text(row['관리번호']).match(/^(\d{5})-/u)?.[1] ?? '')
  if (code) return code === '41610'
  if (text(row['시군구명']) && text(row['시군구명']) !== '광주시') return false
  return ['소재지도로명주소', '소재지지번주소'].some(key => text(row[key]).startsWith('경기도 광주시')) ||
    (text(row['시도명']).startsWith('경기') && text(row['시군구명']) === '광주시')
}

/** 이 or 가, by the last syllable's final consonant. */
export function subjectParticle(word: string) {
  const code = word.charCodeAt(word.length - 1) - 0xac00
  return code >= 0 && code <= 11171 && code % 28 !== 0 ? '이' : '가'
}

function parkLabels(row: Row) {
  const facilities = Object.entries(row).filter(([key]) => key.startsWith('공원보유시설'))
    .flatMap(([, value]) => text(value).split(/[+,·]/u)).map(value => value.trim())
    .filter(value => value && value !== '화장실' && value.length <= 20)
  return [...new Set(facilities)].slice(0, 10).map(name => `안에서 ${name}${subjectParticle(name)} 보이게`)
    .concat('앞에서 공원 안쪽이 보이게')
}

/** Moves `meters` from the start toward the end on a flat local grid. */
function inward(start: [number, number], end: [number, number], meters: number): [number, number] {
  const north = (end[0] - start[0]) * 111_320
  const east = (end[1] - start[1]) * 111_320 * Math.cos(start[0] * Math.PI / 180)
  const length = Math.hypot(north, east)
  if (length <= meters) return start
  return [start[0] + (end[0] - start[0]) * meters / length, start[1] + (end[1] - start[1]) * meters / length]
}

const round = (value: number) => Math.round(value * 1e7) / 1e7
const factsOf = (row: Row, keys: string[]) => Object.fromEntries(keys.map(key => [key, text(row[key])]).filter(([, value]) => value))

type Mapped = Omit<Candidate, 'rowNo' | 'row'> | Exclusion

const mappers: Record<string, (row: Row) => Mapped> = {
  '15012890': row => {
    if (text(row['공원구분']) === '어린이공원') return '뺄 시설'
    const latitude = number(row['위도']), longitude = number(row['경도'])
    if (!inCity(latitude, longitude)) return '좌표 없음'
    return { record: 'std-park/' + text(row['관리번호']), name: text(row['공원명']), kind: '공원',
      address: text(row['소재지도로명주소']) || text(row['소재지지번주소']), latitude, longitude: longitude!,
      labels: parkLabels(row), facts: factsOf(row, ['공원구분', '공원면적', '지정고시일', '관리기관명', '데이터기준일자']) }
  },
  '15028196': row => {
    if (text(row['도로종류']) === '01') return '걸어갈 수 없음'
    const start: [number | undefined, number | undefined] = [number(row['교량시작점위도']), number(row['교량시작점경도'])]
    const end: [number | undefined, number | undefined] = [number(row['교량종료점위도']), number(row['교량종료점경도'])]
    if (!inCity(...start) || !inCity(...end)) return '좌표 없음'
    const walkway = (number(row['교량보도폭']) ?? 0) > 0
    const [latitude, longitude] = walkway ? inward(start as [number, number], end as [number, number], 1.5) : start as [number, number]
    return { record: `std-bridge/${text(row['교량명'])}/${start[0]},${start[1]}`, name: text(row['교량명']), kind: '다리',
      address: text(row['소재지지번주소']) || text(row['소재지도로명주소']), latitude: round(latitude), longitude: round(longitude),
      labels: ['앞에서 다리가 보이게'], facts: factsOf(row, ['교량준공연도', '교량연장', '교량폭', '교량보도폭', '도로노선명', '데이터기준일자']) }
  },
  '15013109': row => {
    if (text(row['도서관유형']).includes('학교')) return '뺄 시설'
    const latitude = number(row['위도']), longitude = number(row['경도'])
    if (!inCity(latitude, longitude)) return '좌표 없음'
    return { record: 'std-library/' + text(row['도서관명']), name: text(row['도서관명']), kind: '도서관',
      address: text(row['소재지도로명주소']) || text(row['소재지지번주소']), latitude, longitude: longitude!,
      labels: ['앞에서 건물이 보이게'], facts: factsOf(row, ['도서관유형', '자료수(도서)', '열람좌석수', '휴관일', '데이터기준일자']) }
  },
  '15017323': row => {
    if (text(row['박물관미술관구분']).includes('대학')) return '뺄 시설'
    const latitude = number(row['위도']), longitude = number(row['경도'])
    if (!inCity(latitude, longitude)) return '좌표 없음'
    return { record: 'std-museum/' + text(row['시설명']), name: text(row['시설명']), kind: '박물관',
      address: text(row['소재지도로명주소']) || text(row['소재지지번주소']), latitude, longitude: longitude!,
      labels: ['앞에서 건물이 보이게'], facts: factsOf(row, ['박물관미술관구분', '휴관정보', '데이터기준일자']) }
  },
}

export class SourceFileError extends Error {}

/** Every row is either a candidate or counted under one exclusion. Nothing is saved unless at least one row is usable. */
export function mapSource(dataset: Dataset, content: string): Mapping {
  let rows: unknown
  try {
    rows = JSON.parse(content)
  } catch {
    throw new SourceFileError('NOT_JSON')
  }
  if (!Array.isArray(rows) || !rows.length || rows.length > 20_000 || rows.some(row => !row || typeof row !== 'object' || Array.isArray(row))) {
    throw new SourceFileError('NOT_ROWS')
  }
  const columns = new Set(rows.flatMap(row => Object.keys(row as Row)))
  if (dataset.required.some(column => !columns.has(column))) throw new SourceFileError('MISSING_COLUMNS')
  const excluded: Mapping['excluded'] = {}
  const candidates: Candidate[] = []
  const seen = new Set<string>()
  const count = (reason: Exclusion) => { excluded[reason] = (excluded[reason] ?? 0) + 1 }
  let dataDate: string | null = null
  ;(rows as Row[]).forEach((row, rowNo) => {
    const date = text(row['데이터기준일자'])
    if (/^\d{4}-\d{2}-\d{2}$/u.test(date) && (!dataDate || date > dataDate)) dataDate = date
    if (!inGwangju(row)) return count('광주시 밖')
    const mapped = mappers[dataset.id](row)
    if (typeof mapped === 'string') return count(mapped)
    if (!mapped.name || mapped.name.length > 120) return count('이름 없음')
    if (seen.has(mapped.record)) return count('중복')
    seen.add(mapped.record)
    const original = Object.fromEntries(Object.entries(row).map(([key, value]) => [key.slice(0, 60), text(value).slice(0, 300)]).slice(0, 60))
    candidates.push({ ...mapped, address: (mapped.address || '경기도 광주시').slice(0, 200), rowNo, row: original })
  })
  if (!candidates.length) throw new SourceFileError('NO_CANDIDATES')
  return { dataDate, rowCount: rows.length, candidates, excluded }
}

/** Minutes for each mission from the walk since the previous place: straight line × 1.5 at 63 m a minute, plus 2, in steps of 5, at least 15. */
export function missionSeconds(points: { latitude: number; longitude: number }[]) {
  return points.map((point, index) => {
    if (!index) return 900
    const previous = points[index - 1]
    const meters = Math.hypot((point.latitude - previous.latitude) * 111_320,
      (point.longitude - previous.longitude) * 111_320 * Math.cos(previous.latitude * Math.PI / 180)) * 1.5
    return Math.max(15, Math.ceil((meters / 63 + 2) / 5) * 5) * 60
  })
}

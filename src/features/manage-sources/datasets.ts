// 정본: [규칙 매핑](../../../SOURCE-PIPELINE-CANON.md#규칙-매핑)
// Turns a saved standard-data file, a city shapefile or the city's rows of the national bus stop list into place candidates by fixed
// rules. No model call and no network.
import { readShapefile, ShapefileError, type Feature } from './shapefile'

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
  format: 'json' | 'shapefile' | 'csv'
  parser: string
}

/** A bridge's line from its start to its end, or the outline of a shape, in latitude and longitude. */
export interface Shape {
  line?: [number, number][]
  rings?: [number, number][][]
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
  shape?: Shape
}

export type Exclusion = '광주시 밖' | '좌표 없음' | '뺄 시설' | '걸어갈 수 없음' | '이름 없음' | '번호 없음' | '중복' | '다른 시설'

export interface Mapping {
  dataDate: string | null
  rowCount: number
  candidates: Candidate[]
  excluded: Partial<Record<Exclusion, number>>
}

const reuse = '공공데이터포털 이용허락범위 제한 없음'

const standard = 'standard-v2', city = 'city-shp-v1', stops = 'stops-csv-v1'

export const datasets: Dataset[] = [
  { id: '15012890', title: '전국도시공원정보표준데이터', provider: '지방자치단체 · 공공데이터포털', kind: '공원', format: 'json', parser: standard,
    url: 'https://www.data.go.kr/data/15012890/standard.do', reuseScope: reuse, required: ['공원명', '공원구분', '관리번호', '위도', '경도'] },
  { id: '15028196', title: '전국교량표준데이터', provider: '국토교통부 · 공공데이터포털', kind: '다리', format: 'json', parser: standard,
    url: 'https://www.data.go.kr/data/15028196/standard.do', reuseScope: reuse, required: ['교량명', '도로종류', '교량시작점위도', '교량시작점경도', '교량종료점위도', '교량종료점경도'] },
  { id: '15013109', title: '전국도서관표준데이터', provider: '지방자치단체·교육청 · 공공데이터포털', kind: '도서관', format: 'json', parser: standard,
    url: 'https://www.data.go.kr/data/15013109/standard.do', reuseScope: reuse, required: ['도서관명', '도서관유형', '위도', '경도'] },
  { id: '15017323', title: '전국박물관미술관정보표준데이터', provider: '지방자치단체 · 공공데이터포털', kind: '박물관', format: 'json', parser: standard,
    url: 'https://www.data.go.kr/data/15017323/standard.do', reuseScope: reuse, required: ['시설명', '박물관미술관구분', '위도', '경도'] },
  { id: '15120882', title: '경기도 광주시 공원(공간정보)', provider: '경기도 광주시 · 공공데이터포털', kind: '공원', format: 'shapefile', parser: city,
    url: 'https://www.data.go.kr/data/15120882/fileData.do', reuseScope: reuse, required: ['PARK_NAM', 'PARK_POS', 'PARK_FAC', 'PNU'] },
  { id: '15120675', title: '경기도 광주시 교량(공간정보)', provider: '경기도 광주시 · 공공데이터포털', kind: '다리', format: 'shapefile', parser: city,
    url: 'https://www.data.go.kr/data/15120675/fileData.do', reuseScope: reuse, required: ['FTR_IDN', 'BRG_NAM', 'ABR_DES', 'UBD_WID'] },
  { id: '15120682', title: '경기도 광주시 기호건물(공간정보)', provider: '경기도 광주시 · 공공데이터포털', kind: '도서관·박물관', format: 'shapefile', parser: city,
    url: 'https://www.data.go.kr/data/15120682/fileData.do', reuseScope: reuse, required: ['BLD_NAM'] },
  { id: '15067528', title: '국토교통부 전국 버스정류장 위치정보', provider: '국토교통부 · 공공데이터포털', kind: '버스정류장', format: 'csv', parser: stops,
    url: 'https://www.data.go.kr/data/15067528/fileData.do', reuseScope: reuse, required: ['정류장번호', '정류장명', '위도', '경도', '모바일단축번호', '도시명'] },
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

/** A view of each recorded facility except toilets, and of the park itself. A trailing `등` (and so on) is dropped. */
function parkLabels(values: string[]) {
  const facilities = values.flatMap(value => value.split(/[+,·/]/u)).map(value => value.replace(/\s*등$/u, '').trim())
    .filter(value => value && value !== '화장실' && value.length <= 20)
  return [...new Set(facilities)].slice(0, 10).map(name => `안에서 ${name}${subjectParticle(name)} 보이게`)
    .concat('앞에서 공원 안쪽이 보이게')
}

const metresNorth = 111_320

/** A point on a bridge outline's long axis, `inside` metres in from the end where the axis starts. */
function bridgeEnd(outline: [number, number][], inside: number): [number, number] {
  const [first, last] = [outline[0], outline.at(-1)!]
  const ring = first[0] === last[0] && first[1] === last[1] ? outline.slice(0, -1) : outline
  const latitude0 = ring.reduce((sum, [latitude]) => sum + latitude, 0) / ring.length
  const longitude0 = ring.reduce((sum, [, longitude]) => sum + longitude, 0) / ring.length
  const east = metresNorth * Math.cos(latitude0 * Math.PI / 180)
  const points = ring.map(([latitude, longitude]) => [(longitude - longitude0) * east, (latitude - latitude0) * metresNorth])
  const [xx, yy, xy] = points.reduce(([a, b, c], [x, y]) => [a + x * x, b + y * y, c + x * y], [0, 0, 0])
  const angle = Math.atan2(2 * xy, xx - yy) / 2, ux = Math.cos(angle), uy = Math.sin(angle)
  const along = Math.min(...points.map(([x, y]) => x * ux + y * uy)) + inside
  return [round(latitude0 + along * uy / metresNorth), round(longitude0 + along * ux / east)]
}

// Stops that are no place to send a walker, as db/places/build_walks.py leaves them out of the registered courses.
const unfitStop = /초교|중교|고교|학교|초등|중학|고등|여고|초중|[가-힣]중·|[가-힣]초·|유치원|어린이|경찰|지구대|파출소|치안|미정차|가상|임시|경유|부대|차고지|회차|장례/u

const buildingKind = (name: string) => /도서관/u.test(name) ? '도서관' : /박물관|미술관|기념관|역사관|문학관|전시관/u.test(name) ? '박물관' : ''

/** Moves `meters` from the start toward the end on a flat local grid. */
function inward(start: [number, number], end: [number, number], meters: number): [number, number] {
  const north = (end[0] - start[0]) * 111_320
  const east = (end[1] - start[1]) * 111_320 * Math.cos(start[0] * Math.PI / 180)
  const length = Math.hypot(north, east)
  if (length <= meters) return start
  return [start[0] + (end[0] - start[0]) * meters / length, start[1] + (end[1] - start[1]) * meters / length]
}

const round = (value: number) => Math.round(value * 1e7) / 1e7
// A shapefile writes numbers like 1.80000000000e+02. Facts show them as 180 and leave zeros out.
const plainNumber = (value: string) => /^-?\d+(\.\d+)?e[+-]\d+$/iu.test(value) ? (Number(value) ? String(Number(value)) : '') : value
const factsOf = (row: Row, keys: string[]) => Object.fromEntries(keys.map(key => [key, plainNumber(text(row[key]))]).filter(([, value]) => value))

type Mapped = Omit<Candidate, 'rowNo' | 'row'> | Exclusion

const mappers: Record<string, (row: Row, feature: Feature) => Mapped> = {
  '15012890': row => {
    if (text(row['공원구분']) === '어린이공원') return '뺄 시설'
    const latitude = number(row['위도']), longitude = number(row['경도'])
    if (!inCity(latitude, longitude)) return '좌표 없음'
    return { record: 'std-park/' + text(row['관리번호']), name: text(row['공원명']), kind: '공원',
      address: text(row['소재지도로명주소']) || text(row['소재지지번주소']), latitude, longitude: longitude!,
      labels: parkLabels(Object.entries(row).filter(([key]) => key.startsWith('공원보유시설')).map(([, value]) => text(value))),
      facts: factsOf(row, ['공원구분', '공원면적', '지정고시일', '관리기관명', '데이터기준일자']) }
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
      labels: ['앞에서 다리가 보이게'], facts: factsOf(row, ['교량준공연도', '교량연장', '교량폭', '교량보도폭', '도로노선명', '데이터기준일자']),
      shape: { line: [[round(start[0]!), round(start[1]!)], [round(end[0]!), round(end[1]!)]] } }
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
  '15120882': (row, { parts }) => {
    const name = text(row.PARK_NAM)
    if (name.includes('어린이공원')) return '뺄 시설'
    const [latitude, longitude] = parts[0]?.[0] ?? []
    if (!inCity(latitude, longitude)) return '좌표 없음'
    return { record: 'park/' + (text(row.PNU) || text(row.PARK_IDN)), name, kind: '공원', address: ('경기도 광주시 ' + text(row.PARK_POS)).trim(),
      latitude, longitude: longitude!, labels: parkLabels([text(row.PARK_FAC)]), facts: factsOf(row, ['PARK_CDE', 'PARK_MYU', 'PARK_STA', 'MNG_NAM']) }
  },
  '15120675': (row, { parts }) => {
    const name = text(row.BRG_NAM)
    if (name === '무명교') return '이름 없음'
    const ring = parts[0]
    if (!ring || ring.length < 4 || ring.some(([latitude, longitude]) => !inCity(latitude, longitude))) return '좌표 없음'
    const [latitude, longitude] = bridgeEnd(ring, (number(row.UBD_WID) ?? 0) > 0 ? 1.5 : 0)
    return { record: 'bridge/' + text(row.FTR_IDN), name, kind: '다리', address: ('경기도 광주시 ' + text(row.ABR_DES)).trim(), latitude, longitude,
      labels: ['앞에서 다리가 보이게'], facts: factsOf(row, ['TOT_LEN', 'ALL_WID', 'UBD_WID', 'CNT_FNS']), shape: { rings: parts } }
  },
  '15120682': (row, { parts, plane }) => {
    const name = text(row.BLD_NAM), kind = buildingKind(name)
    if (!kind) return '다른 시설'
    if (/학교|유치원|어린이집|기독교|교회|성당|사찰|연구동|온실|공원$/u.test(name)) return '뺄 시설'
    const [latitude, longitude] = parts[0]?.[0] ?? []
    if (!inCity(latitude, longitude)) return '좌표 없음'
    return { record: `symbol/${plane[0].toFixed(2)},${plane[1].toFixed(2)}`, name, kind, address: '경기도 광주시', latitude, longitude: longitude!,
      labels: ['앞에서 건물이 보이게'], facts: {} }
  },
  '15067528': row => {
    if (text(row['도시명']) !== '경기도 광주시') return '광주시 밖'
    const stop = text(row['모바일단축번호'])
    if (!/^\d{1,10}$/u.test(stop) || /^0+$/u.test(stop)) return '번호 없음'
    const name = text(row['정류장명']).replace(/[.,]/gu, '·')
    if (unfitStop.test(name)) return '뺄 시설'
    const latitude = number(row['위도']), longitude = number(row['경도'])
    if (!inCity(latitude, longitude)) return '좌표 없음'
    return { record: 'bus/' + stop, name: name && name + ' 정류장', kind: '버스정류장', address: '경기도 광주시', latitude, longitude: longitude!,
      labels: [stop + '번 승차장'], facts: factsOf(row, ['정류장번호', '관리도시명']) }
  },
}

export class SourceFileError extends Error {}

function jsonRows(bytes: Uint8Array) {
  let rows: unknown
  try {
    rows = JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes))
  } catch (error) {
    throw new SourceFileError(error instanceof SyntaxError ? 'NOT_JSON' : 'NOT_UTF8')
  }
  if (!Array.isArray(rows) || !rows.length || rows.length > 20_000 || rows.some(row => !row || typeof row !== 'object' || Array.isArray(row))) {
    throw new SourceFileError('NOT_ROWS')
  }
  return (rows as Row[]).map(row => ({ row, feature: { row: {}, parts: [], plane: [0, 0] } as Feature }))
}

/** A CSV file in UTF-8 or in the EUC-KR (CP949) the national lists come in, with a header row. Quoted fields may hold commas. */
function csvRows(bytes: Uint8Array) {
  let source: string
  try {
    source = new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes)
  } catch {
    source = new TextDecoder('euc-kr').decode(bytes)
  }
  const records: string[][] = []
  let field = '', record: string[] = [], quoted = false
  for (let index = 0; index < source.length; index++) {
    const character = source[index]
    if (quoted) {
      if (character === '"' && source[index + 1] === '"') field += source[++index]
      else if (character === '"') quoted = false
      else field += character
    } else if (character === '"') quoted = true
    else if (character === ',') record.push(field), field = ''
    else if (character === '\n' || character === '\r') {
      if (character === '\r' && source[index + 1] === '\n') index++
      record.push(field), field = ''
      if (record.some(value => value)) records.push(record)
      record = []
    } else field += character
  }
  record.push(field)
  if (record.some(value => value)) records.push(record)
  const [header, ...rows] = records
  if (!header || quoted || !rows.length || rows.length > 20_000) throw new SourceFileError('NOT_ROWS')
  return rows.map(values => ({ row: Object.fromEntries(header.map((key, column) => [key.trim(), values[column] ?? ''])) as Row,
    feature: { row: {}, parts: [], plane: [0, 0] } as Feature }))
}

function shapeRows(bytes: Uint8Array) {
  try {
    const features = readShapefile(bytes)
    if (!features.length || features.length > 50_000) throw new SourceFileError('NOT_ROWS')
    return features.map(feature => ({ row: feature.row as Row, feature }))
  } catch (error) {
    if (error instanceof ShapefileError) throw new SourceFileError(error.message)
    throw error
  }
}

/** Every row is either a candidate or counted under one exclusion. Nothing is saved unless at least one row is usable.
 * A city's own file holds only that city, so standard data is checked for 광주시 here and the bus stop list by its city name. */
export function mapSource(dataset: Dataset, bytes: Uint8Array): Mapping {
  const items = dataset.format === 'json' ? jsonRows(bytes) : dataset.format === 'csv' ? csvRows(bytes) : shapeRows(bytes)
  const columns = new Set(items.flatMap(({ row }) => Object.keys(row)))
  if (dataset.required.some(column => !columns.has(column))) throw new SourceFileError('MISSING_COLUMNS')
  const excluded: Mapping['excluded'] = {}
  const candidates: Candidate[] = []
  const seen = new Set<string>()
  const count = (reason: Exclusion) => { excluded[reason] = (excluded[reason] ?? 0) + 1 }
  let dataDate: string | null = null
  items.forEach(({ row, feature }, rowNo) => {
    const date = text(row['데이터기준일자']) || text(row['정보수집일'])
    if (/^\d{4}-\d{2}-\d{2}$/u.test(date) && (!dataDate || date > dataDate)) dataDate = date
    if (dataset.format === 'json' && !inGwangju(row)) return count('광주시 밖')
    const mapped = mappers[dataset.id](row, feature)
    if (typeof mapped === 'string') return count(mapped)
    if (!mapped.name || mapped.name.length > 120) return count('이름 없음')
    if (seen.has(mapped.record)) return count('중복')
    seen.add(mapped.record)
    const original = Object.fromEntries(Object.entries(row).map(([key, value]) => [key.slice(0, 60), text(value).slice(0, 300)]).slice(0, 60))
    candidates.push({ ...mapped, address: (mapped.address || '경기도 광주시').slice(0, 200), rowNo, row: original })
  })
  if (!candidates.length) throw new SourceFileError('NO_CANDIDATES')
  return { dataDate, rowCount: items.length, candidates, excluded }
}

// 정본: [아르고스 문구](../../../design/BATTLE-CANON.md#아르고스-문구) · [운영 API](../../../OPERATOR-SECURITY-CANON.md#아르고스-문구)
// 운영 화면과 서버가 함께 쓰는 칸, 검사, 올리고 내려받는 형식. 게임은 내보낸 자료를 game-map/src/battle/copy/ticker.js 로 읽는다.

export const languages = ['ko', 'en', 'ja', 'de']
export const languageLabel = { ko: '한국어', en: '영어', ja: '일본어', de: '독일어' }
export const genreLabel = { news: '뉴스', unit: '전투단 무전', place: '장소 무전' }
export const sourceLabel = { original: '사용자 원문', generated: '생성' }
export const statusLabel = { pending: '대기', approved: '승인' }
/** 전투 무전에 적는 나라. 게임 적 유닛의 표기와 같다. */
export const countryLabel = { KOR: '한국', USA: '미국', JPN: '일본', CHN: '중국', RUS: '러시아', GBR: '영국', FRA: '프랑스', GER: '독일' }

/** 상황 이름은 게임 코드의 조건 이름 그대로다. 상황마다 문구 묶음이 있고 원문이 첫 문구다. `mode` 는 timed(시각), queue(한 번에 하나), pool(되풀이해 하나). */
const timed = (key, label) => ({ key, label, mode: 'timed', group: '뉴스 시각', genre: 'news', once: true, gap: 22, addable: true })
const queue = (key, label, group, genre, priority) => ({ key, label, mode: 'queue', group, genre, once: true, priority, gap: 22, addable: true })
const water = (key, label) => ({ key, label, mode: 'pool', group: '도하', genre: 'place', once: false, priority: 2, gap: 22, addable: true })
const combat = (key, label) => ({ key, label, mode: 'pool', group: '전투', genre: 'unit', once: false, gap: 20, addable: true })
/** 그 일이 난 나라의 문구만 나온다(game-map/src/battle/argos/rules.json 의 `exactCountry`). 나라가 빈 문구는 나오지 않는다. */
const ofCountry = (key, label) => ({ ...combat(key, label + '(그 나라 문구만)'), needsCountry: true })
export const situations = [
  { key: 'atSec', label: '전투 시작 뒤 적은 초', mode: 'timed', group: '뉴스 시각', genre: 'news', once: true, addable: true },
  timed('NEWS_INTRO_WASHINGTON', '워싱턴 속보 자리(8초)'),
  timed('NEWS_CBC_NORTH_AMERICA', 'CBC 북미 속보 자리(45초)'),
  timed('NEWS_UN_HAWAII_SUMMIT', '하와이 UN 회의 자리(95초)'),
  timed('NEWS_SEOUL_BLACKOUT', '서울 공역 폐쇄 자리(경로 14%, 경로가 없으면 300초)'),
  timed('NEWS_COALITION_ROE', '연합 교전수칙 자리(경로 26%, 경로가 없으면 720초)'),
  timed('NEWS_ARMOR_ANALYSIS', '장갑 분석 자리(경로 38%, 경로가 없으면 1320초)'),
  timed('NEWS_PATTERN_LEAK', '이동 궤적 유출 자리(경로 50%, 경로가 없으면 2040초)'),
  timed('NEWS_UN_SPLIT', 'UN 분열 자리(경로 62%, 경로가 없으면 2760초)'),
  timed('NEWS_SEARCH_RUMOR', '조회 기록 소문 자리(경로 74%, 경로가 없으면 3600초)'),
  timed('NEWS_EMPTY_SEOUL', '빈 서울 자리(경로 86%, 경로가 없으면 4440초)'),
  timed('NEWS_EXPERT_PRE_DRIFT', '인지과학 자문단 자리(경로 8%, 경로가 없으면 180초)'),
  timed('NEWS_DOD_ZERODAY_PAYLOAD', '제로데이 감찰 자리(경로 20%, 경로가 없으면 540초)'),
  timed('NEWS_CYBER_UNPATCHABLE', '패치 불가 판정 자리(경로 32%, 경로가 없으면 960초)'),
  timed('NEWS_PENTAGON_TANK_DISPATCH', '전차 급파 확인 자리(경로 44%, 경로가 없으면 1620초)'),
  timed('NEWS_LINGUIST_MIRROR_LOOP', '언어학 연구팀 자리(경로 56%, 경로가 없으면 2400초)'),
  timed('NEWS_AI_MODEL_COLLAPSE_PANEL', '국방 AI 안전 평가단 자리(경로 68%, 경로가 없으면 3180초)'),
  timed('NEWS_DOD_DECLASSIFY_MEMO', '설계 노트 공개 자리(경로 80%, 경로가 없으면 4020초)'),
  timed('NEWS_PHILOSOPHY_IDENTITY', '철학 토론 자리(경로 92%, 경로가 없으면 4620초)'),
  queue('RADIO_EULJIRO_STOP', '을지로3가에 처음 들어설 때', '장소와 기억', 'place', 2),
  queue('NEWS_HONGDAE_WIRYE', '홍대입구에 들어설 때', '장소와 기억', 'place', 1),
  queue('RADIO_DAEHEUNG_ARSENAL', '홍대입구를 마치고 대흥동을 지날 때 세 채널을 차례로 방송', '장소와 기억', 'place', 1),
  queue('NEWS_EUROPE_HAMBURG', '신촌을 지날 때', '장소와 기억', 'place', 1),
  queue('NEWS_EAST_SEA_GANGWON', '이태원을 지날 때', '장소와 기억', 'place', 2),
  queue('NEWS_NSA_UTAH_BREACH', '복구한 채팅 0419 기록이 뜰 때', '장소와 기억', 'unit', 2),
  queue('RADIO_GANGNAM_TEHERAN', '강남 테헤란로를 지날 때', '장소와 기억', 'place', 3),
  queue('RADIO_ANAM_UNIV', '안암을 지날 때', '장소와 기억', 'place', 3),
  queue('RADIO_SAMCHEONG_CHEONGWADAE', '삼청동을 지날 때', '장소와 기억', 'place', 2),
  queue('RADIO_SEONGSU_SNS_BREACH', '성수동을 지날 때', '장소와 기억', 'place', 2),
  queue('RADIO_MAGOK_RD', '마곡을 지날 때', '장소와 기억', 'place', 3),
  queue('RADIO_HOEGI_STALL', '회기를 지날 때', '장소와 기억', 'place', 3),
  queue('RADIO_RIVER_CROSSING', '한강공원에 들어설 때', '장소와 기억', 'place', 3),
  queue('RADIO_SILLIM_RESET', '신림동 최종 기록 때', '장소와 기억', 'place', 1),
  queue('RADIO_SILLIM_EARLY', '신림동에 일찍 들어설 때', '장소와 기억', 'place', 2),
  queue('STAGE_1', '개인 흔적이 없는 구를 한 곳 지난 뒤', '단계', 'unit'),
  queue('STAGE_2', '장소 세 곳을 스캔한 뒤', '단계', 'unit'),
  queue('STAGE_3', '고리를 두 번 마친 뒤', '단계', 'unit'),
  queue('STAGE_HALFWAY', '거점 여섯 곳을 들른 순간(작전마다 한 번)', '단계', 'unit'),
  queue('STAGE_FINAL_LEG', '거점 아홉 곳을 들른 순간(작전마다 한 번)', '단계', 'unit'),
  queue('STAGE_ENDURANCE', '주행거리 25km를 넘는 순간(작전마다 한 번)', '단계', 'unit'),
  queue('STAGE_ATTRITION', '격파 80기를 넘는 순간(작전마다 한 번)', '단계', 'unit'),
  queue('STAGE_LOOP_DEEP', '고리를 세 번 마친 순간', '단계', 'unit'),
  water('river', '한강 본류를 건널 때'),
  water('bridge', '한강 다리에 들어설 때'),
  combat('FIRST_ENGAGEMENT', '첫 교전'),
  combat('MAIN_GUN_ELEVATE', '주포를 치켜들 때'),
  ofCountry('TANK_CRUSH', '전차를 밟고 넘을 때'),
  combat('BUILDING_COLLAPSE', '건물이 무너질 때'),
  ofCountry('AIR_STRIKE_INCOMING', '전투기가 강하할 때'),
  ofCountry('AIR_KILL', '전투기를 격추할 때'),
  ofCountry('HELI_DOWN', '공격헬기를 격추할 때'),
  combat('RICOCHET_SATURATION', '10초 안에 8발을 맞을 때'),
  combat('SQUAD_WIPE', '15초 안에 4기를 격파할 때'),
  combat('CLOSE_RANGE_PANIC', '지상 적이 35m 안에 들 때'),
  combat('OBSTRUCTION_RAM', '장애물을 밀고 지날 때'),
  combat('COALITION_REINFORCE', '증원 무리가 나올 때'),
]
export const situationOf = key => situations.find(item => item.key === key)
/** 나라를 적어야 나오는 상황인데 나라가 비었다. */
export const lacksCountry = item => Boolean(situationOf(item.situation)?.needsCountry) && !item.countries?.length

/** 가장 낮은 휴대폰 화면에 들어가는 글자 수. verification/check-battle-layout.mjs 가 이 길이의 글을 띄워 잰다. */
export const fits = { ticker: { ko: 235, en: 410, ja: 200, de: 402 }, log: { ko: 85, en: 95, ja: 80, de: 85 }, title: { ko: 48, en: 70, ja: 40, de: 72 }, name: 80 }
/** 넘친 글에 붙는 말. 들어가면 없다. */
export const tooLong = (text, most) => text.length > most ? `지금 ${text.length}자다. ${most}자까지 들어가니 ${text.length - most}자를 줄인다` : undefined
export const limits = { channel: 80, text: 1000, glitch: 500, rows: 500, uploadBytes: 2 * 1024 * 1024, total: 3000 }
/** 숫자 칸의 [가장 작은 값, 가장 큰 값, 정수만]. */
export const numberFields = { atSec: [0, 86400, true], seconds: [1, 120, false], weight: [0.01, 100, false], priority: [1, 9, true], gap: [0, 3600, false] }
export const numberLabel = { atSec: '전투 시작 뒤 초', seconds: '재생 시간(초)', weight: '가중치', priority: '우선순위', gap: '재생 간격(초)' }
export const newItemId = /^c-[a-z0-9._-]{1,60}$/u
export const itemId = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u

const fields = ['channel', 'text', 'glitch']
export const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const control = /[\u0000-\u0009\u000b-\u001f\u007f]/u

/** 저장소 문구의 종류. 적어 두지 않은 원문은 채널이 CNN·CBC면 기록 화면과 같이 뉴스다. */
const defaultGenre = fallback => fallback.genre ?? (/^(?:CNN|CBC)\b/u.test(fallback.text.ko?.channel ?? '') ? 'news' : situationOf(fallback.situation).genre)

const empty = () => ({ genre: null, situation: null, atSec: null, text: {}, seconds: null, weight: null, priority: null, gap: null, once: null,
  countries: null, enabled: true, deleted: false, source: 'generated' })

/** 저장한 판본(없으면 undefined)과 저장소 문구(새 문구면 undefined)를 합친 한 문구. */
export function fullItem(fallback, content) {
  const item = empty()
  if (fallback) Object.assign(item, { genre: defaultGenre(fallback), situation: fallback.situation, atSec: fallback.atSec ?? null, source: fallback.source ?? 'original',
    countries: fallback.countries ? [...fallback.countries] : null,
    text: Object.fromEntries(Object.entries(fallback.text).map(([lang, said]) => [lang, { ...said }])) })
  if (!content) return item
  for (const name of ['genre', 'atSec', 'seconds', 'weight', 'priority', 'gap', 'once', 'countries', 'enabled', 'deleted', 'source']) if (content[name] !== undefined) item[name] = content[name]
  if (!fallback) item.situation = content.situation
  for (const [lang, said] of Object.entries(content.text ?? {})) item.text[lang] = { ...item.text[lang], ...said }
  return item
}

const words = { true: true, false: false, 예: true, 아니요: false, 아니오: false }
export const boolean = value => typeof value === 'boolean' ? value : words[String(value).trim().toLowerCase()]
function choice(value, labels) {
  const found = Object.entries(labels).find(([key, label]) => value === key || value === label)
  return found?.[0]
}

/**
 * 올리기 형식의 한 줄(`row`)을 지금 문구에 얹고 검사한다. 적지 않은 칸은 그대로 두고, `null` 이나 빈 글자는 그 칸을 비운다.
 * 저장소 문구의 칸을 비우면 저장소 값으로 돌아간다. 돌려주는 `errors` 가 비어 있어야 저장한다.
 */
export function applyRow(current, row, fallback) {
  const errors = []
  const item = { ...current, text: Object.fromEntries(Object.entries(current.text).map(([lang, said]) => [lang, { ...said }])) }
  const base = fallback && fullItem(fallback)
  const given = name => Object.hasOwn(row, name) && row[name] !== undefined
  const blank = value => value === null || value === ''

  if (given('situation') && !blank(row.situation)) {
    if (fallback && row.situation !== fallback.situation) errors.push('저장소 문구의 상황은 바꾸지 않는다')
    else if (!fallback && !situationOf(row.situation)?.addable) errors.push(`상황 이름이 없다: ${String(row.situation).slice(0, 60)}`)
    else item.situation = row.situation
  }
  const at = situationOf(item.situation)
  if (!at) errors.push('상황을 적는다')

  if (given('genre')) {
    const genre = blank(row.genre) ? base?.genre ?? at?.genre ?? null : choice(row.genre, genreLabel)
    if (genre === undefined) errors.push('종류는 news, unit, place 가운데 하나다')
    else item.genre = genre
  }
  item.genre ??= at?.genre ?? null

  for (const [name, [low, high, whole]] of Object.entries(numberFields)) {
    if (!given(name)) continue
    if (blank(row[name])) { item[name] = name === 'atSec' ? base?.atSec ?? null : null; continue }
    const value = typeof row[name] === 'string' ? Number(row[name].trim() || NaN) : row[name]
    if (!Number.isFinite(value) || value < low || value > high || (whole && !Number.isInteger(value))) {
      errors.push(`${numberLabel[name]}: ${low}부터 ${high}까지${whole ? ' 정수' : ''}를 적는다`)
    } else item[name] = value
  }

  if (given('countries')) {
    const raw = typeof row.countries === 'string' ? row.countries.split(/[\s,]+/u).filter(Boolean) : row.countries
    if (blank(raw) || (Array.isArray(raw) && !raw.length)) item.countries = base?.countries ?? null
    else {
      const codes = Array.isArray(raw) ? raw.map(value => choice(value, countryLabel)) : [undefined]
      if (codes.includes(undefined)) errors.push(`나라는 ${Object.keys(countryLabel).join(', ')} 가운데 적는다`)
      else if (at?.group !== '전투') errors.push('나라는 전투 무전에만 적는다')
      else item.countries = Object.keys(countryLabel).filter(code => codes.includes(code))
    }
  }

  for (const name of fields) {
    if (!given(name) || blank(row[name])) continue
    if (!isObject(row[name])) { errors.push(`${name} 칸은 언어별로 적는다`); continue }
    for (const lang of languages) {
      if (!Object.hasOwn(row[name], lang) || row[name][lang] === undefined) continue
      const raw = row[name][lang]
      if (raw !== null && typeof raw !== 'string') { errors.push(`${languageLabel[lang]} ${name}: 글자를 적는다`); continue }
      const value = (raw ?? '').replace(/\r\n?/gu, '\n').trim()
      const label = `${languageLabel[lang]} ${name === 'channel' ? '채널' : name === 'text' ? '본문' : '깨진 화면 문구'}`
      if (value.length > limits[name]) errors.push(`${label}: ${tooLong(value, limits[name])}`)
      else if (name !== 'channel' && value !== current.text[lang]?.[name] && tooLong(value, fits.ticker[lang])) errors.push(`${label}: ${tooLong(value, fits.ticker[lang])}`)
      else if (control.test(value) || (name === 'channel' && value.includes('\n'))) errors.push(`${label}: 줄바꿈이나 제어 문자를 뺀다`)
      else if (value && name === 'glitch' && !base?.text.ko?.glitch) errors.push('깨진 화면 문구는 워싱턴 속보에만 있다')
      else {
        const said = item.text[lang] ?? {}
        if (value) said[name] = value
        else if (base?.text[lang]?.[name]) said[name] = base.text[lang][name]
        else delete said[name]
        if (Object.keys(said).length) item.text[lang] = said
        else delete item.text[lang]
      }
    }
  }

  for (const [name, label] of [['once', '한 번만'], ['enabled', '켜기'], ['deleted', '지움']]) {
    if (!given(name)) continue
    if (blank(row[name])) { item[name] = { enabled: true, deleted: false }[name] ?? null; continue }
    const value = boolean(row[name])
    if (value === undefined) errors.push(`${label}: true 나 false 를 적는다`)
    else item[name] = value
  }
  if (given('source') && !blank(row.source)) {
    const source = choice(row.source, sourceLabel)
    if (!source) errors.push('원문 출처는 original 이나 generated 다')
    else item.source = source
  }

  if (item.situation === 'atSec') {
    if (item.atSec === null) errors.push('전투 시작 뒤 초를 적는다')
  } else if (at && (at.mode !== 'timed' || fallback?.atSec === undefined) && item.atSec !== null) errors.push('전투 시작 뒤 초는 시각을 정하는 뉴스에만 적는다')
  // 끄거나 지우는 저장은 이 규칙이 생기기 전의 문구도 받는다.
  if (lacksCountry(item) && item.enabled && !item.deleted) errors.push('이 상황은 그 일이 난 나라의 문구만 나온다. 나라를 하나 이상 고른다')
  if (!fallback) {
    const spoken = Object.entries(item.text)
    if (!spoken.length) errors.push('한 언어라도 채널과 본문을 적는다')
    for (const [lang, said] of spoken) if (!said.channel || !said.text) errors.push(`${languageLabel[lang]}: 채널과 본문을 함께 적는다`)
  }
  return { item, errors }
}

const optional = ['seconds', 'weight', 'priority', 'gap', 'once']

/** DB에 남기는 내용. 저장소 문구는 달라진 칸만 남겨서 저장소 문구가 바뀌면 나머지 칸이 따라간다. */
export function storedContent(item, fallback) {
  const content = { situation: item.situation }
  for (const name of optional) if (item[name] !== null && item[name] !== undefined) content[name] = item[name]
  if (!fallback) {
    Object.assign(content, { genre: item.genre, enabled: item.enabled, source: item.source,
      text: Object.fromEntries(languages.filter(lang => item.text[lang]).map(lang => [lang, pick(item.text[lang])])) })
    if (item.atSec !== null) content.atSec = item.atSec
    if (item.countries?.length) content.countries = item.countries
    if (item.deleted) content.deleted = true
    return content
  }
  const base = fullItem(fallback)
  if (item.genre !== base.genre) content.genre = item.genre
  if (item.atSec !== null && item.atSec !== base.atSec) content.atSec = item.atSec
  if (item.enabled === false) content.enabled = false
  if (item.deleted) content.deleted = true
  if (item.source !== base.source) content.source = item.source
  if (item.countries?.length && item.countries.join() !== base.countries?.join()) content.countries = item.countries
  const text = {}
  for (const lang of languages) for (const name of fields) {
    const value = item.text[lang]?.[name]
    if (value && value !== base.text[lang]?.[name]) (text[lang] ??= {})[name] = value
  }
  if (Object.keys(text).length) content.text = text
  return content
}
const pick = said => Object.fromEntries(fields.filter(name => said[name]).map(name => [name, said[name]]))

/** 티커 문구를 다루는 함수 한 벌. 말풍선·로그 문구의 한 벌은 talk.mjs 의 것을 쓴다. */
const tickerForm = { full: fullItem, stored: storedContent }

/** 끄기와 켜기로 새로 남길 판본. `latest` 는 마지막 판본, `approved` 는 마지막으로 승인한 판본의 내용이고 없으면 저장소 문구를 본다.
 * 승인한 내용은 켜짐만 바꿔 승인으로 남기고, 승인을 기다리는 내용은 켜짐만 바꿔 대기로 그 뒤에 남긴다. 바뀌는 것이 없으면 비어 있다. */
export function switchedVersions(latest, approved, enabled, fallback, form = tickerForm) {
  const waiting = latest?.status === 'pending', versions = []
  const add = (status, content) => {
    const item = form.full(fallback, content)
    if (item.enabled !== enabled) versions.push({ status, content: form.stored({ ...item, enabled }, fallback) })
  }
  if (approved || fallback) add('approved', approved)
  if (!waiting) return versions
  const changed = versions.length > 0
  add('pending', latest.content)
  // 승인한 판본을 새로 남겼으면 대기 내용이 다시 마지막 판본이 되어야 한다.
  if (changed && versions.length === 1) versions.push({ status: 'pending', content: latest.content })
  return versions
}

/** 게임이 받는 한 줄. 저장소 문구와 같으면 없다. 운영자 정보, 출처, 승인 상태는 담지 않는다. */
export function publishedEntry(id, content, fallback) {
  const off = content.enabled === false || content.deleted === true
  if (off) return fallback ? { id, situation: fallback.situation, off: true } : null
  const entry = { id, situation: fallback?.situation ?? content.situation }
  for (const name of ['genre', 'atSec', ...optional, 'countries', 'text']) if (content[name] !== undefined && content[name] !== null) entry[name] = content[name]
  return Object.keys(entry).length > 2 ? entry : null
}

/** 내려받는 한 줄. 올리기 형식과 같다. */
export function uploadRow(id, item, status) {
  const by = name => Object.fromEntries(languages.filter(lang => item.text[lang]?.[name]).map(lang => [lang, item.text[lang][name]]))
  const glitch = by('glitch')
  return { id, genre: item.genre, situation: item.situation, atSec: item.atSec, channel: by('channel'), text: by('text'),
    ...(Object.keys(glitch).length ? { glitch } : {}), seconds: item.seconds, weight: item.weight, priority: item.priority, gap: item.gap,
    once: item.once, countries: item.countries, enabled: item.enabled, deleted: item.deleted, status, source: item.source }
}

export const csvColumns = ['id', 'genre', 'situation', 'atSec', ...languages.flatMap(lang => fields.map(name => `${name}_${lang}`)),
  'seconds', 'weight', 'priority', 'gap', 'once', 'countries', 'enabled', 'deleted', 'status', 'source']
const clearable = new Set(['atSec', 'seconds', 'weight', 'priority', 'gap', 'once', 'countries'])
// 표 계산 프로그램이 수식으로 실행하는 첫 글자 앞에 작은따옴표를 붙인다. 올릴 때 다시 뗀다.
const formula = /^'*[=+\-@\t\r]/u

/** 칸 이름 줄과 값 줄들을 CSV로 적는다. */
export function csvLines(columns, lines) {
  const cell = value => {
    let text = value === null || value === undefined ? '' : Array.isArray(value) ? value.join(' ') : String(value)
    if (formula.test(text)) text = "'" + text
    return /[",\r\n]/u.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text
  }
  return '\ufeff' + [columns.join(','), ...lines.map(cells => cells.map(cell).join(','))].join('\r\n') + '\r\n'
}
export const toCsv = rows => csvLines(csvColumns, rows.map(row => csvColumns.map(column => {
  const [name, lang] = column.split('_')
  return lang ? row[name]?.[lang] : row[column]
})))

function parseCsv(text) {
  const rows = []
  let row = [], value = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const letter = text[i]
    if (quoted) {
      if (letter !== '"') value += letter
      else if (text[i + 1] === '"') { value += '"'; i++ }
      else quoted = false
    } else if (letter === '"' && value === '') quoted = true
    else if (letter === ',') { row.push(value); value = '' }
    else if (letter === '\n' || letter === '\r') {
      if (letter === '\r' && text[i + 1] === '\n') i++
      row.push(value); value = ''
      rows.push(row); row = []
    } else value += letter
  }
  if (quoted) throw new Error('CSV의 따옴표가 닫히지 않았다')
  if (value !== '' || row.length) { row.push(value); rows.push(row) }
  return rows.filter(cells => cells.some(cell => cell.trim() !== ''))
}

/** CSV의 칸 이름과 값 줄. `known` 에 있는 칸 이름이 첫 줄에 하나도 없으면 Error 를 던진다. */
export function csvRows(text, known) {
  const [head, ...lines] = parseCsv(text.replace(/^\ufeff/u, ''))
  const columns = head?.map(name => name.trim()) ?? []
  if (!columns.some(name => known.includes(name))) throw new Error('CSV 첫 줄에 칸 이름이 필요하다')
  return { columns, lines: lines.map(cells => cells.map(value => value.startsWith("'") && formula.test(value.slice(1)) ? value.slice(1) : value)) }
}

/** 올린 파일을 올리기 형식의 줄로 바꾼다. 모양이 틀리면 Error 를 던진다. CSV의 줄은 `fromCsv` 가 읽는다. */
export function parseUpload(source, format, fromCsv = itemsFromCsv) {
  const text = source.replace(/^\ufeff/u, '')
  if (format === 'json') {
    let value
    try { value = JSON.parse(text) } catch { throw new Error('JSON을 읽지 못했다') }
    const rows = Array.isArray(value) ? value : value?.items
    if (!Array.isArray(rows) || !rows.every(isObject)) throw new Error('items 배열이 필요하다')
    return rows
  }
  if (format !== 'csv') throw new Error('JSON이나 CSV 파일을 올린다')
  return fromCsv(text)
}
/** 티커 문구의 CSV. 빈 칸은 글자 칸은 그대로 두고 숫자 칸은 비운다. */
function itemsFromCsv(text) {
  const { columns, lines } = csvRows(text, csvColumns)
  return lines.map(cells => {
    const row = {}
    for (const [index, column] of columns.entries()) {
      if (!csvColumns.includes(column)) continue
      const value = cells[index] ?? ''
      const [name, lang] = column.split('_')
      if (value === '') { if (clearable.has(column)) row[column] = null }
      else if (lang) (row[name] ??= {})[lang] = value
      else row[column] = value
    }
    return row
  })
}

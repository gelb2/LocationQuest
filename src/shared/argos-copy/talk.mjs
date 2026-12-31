// 정본: [말풍선·로그 문구](../../../design/BATTLE-CANON.md#말풍선로그-문구) · [운영 API](../../../OPERATOR-SECURITY-CANON.md#아르고스-문구)
// 말풍선, 왼쪽 로그, 브리치, 결산 판의 문구를 운영 화면과 서버가 함께 검사하는 자리. 게임은 내보낸 자료를 game-map/src/battle/copy/talks.js 로 읽는다.
import { boolean, csvLines, csvRows, fits, isObject, languageLabel, languages, tooLong } from './contract.mjs'
import table from './talk-slots.json' with { type: 'json' }

/** 자리의 이름, 묶음, 모양, 채워 넣는 자리와 문구 하나에 딸린 티커의 짝(`pairs`). scripts/argos-copy-defaults.mjs 가 게임의 표에서 만든다. */
export const { slots, names, pairs } = table
const byKey = new Map(slots.map(slot => [slot.key, slot]))
export const slotOf = key => byKey.get(key)
/** 운영 화면에서 더한 장소의 자리를 갈아 끼운다(own-places.mjs). */
export function replaceSlots(before, after) {
  for (const slot of before) { byKey.delete(slot.key); slots.splice(slots.indexOf(slot), 1) }
  for (const slot of after) { byKey.set(slot.key, slot); slots.push(slot) }
}

export const kindLabel = { line: '읽는 줄', own: '혼잣말', talk: '대화 제목', user: '사용자 말', sys: '시스템 말', self: '이름 없는 말', other: '다른 사람 말', radio: '무전' }
/** 모양마다 담는 줄. 게임의 표와 같다. */
export const shapes = {
  record: ['line', 'own', 'talk', 'user', 'sys', 'self', 'other'], chat: ['user', 'sys', 'self', 'other'], lines: ['line', 'own'], line: ['line', 'own'],
  sentence: ['line'], radio: ['radio'], call: ['radio'], name: ['line'],
}
export const single = shape => shape === 'line' || shape === 'call' || shape === 'name'
export const labelled = { other: '말하는 이', radio: '채널' }
export const talkLimits = { text: 500, label: 80, blocks: 60, pages: 32, rows: 8, bytes: 22000, order: 999 }
export const newTalkId = /^t-[a-z0-9._-]{1,60}$/u

const spoken = new Set(['user', 'sys', 'self', 'other'])
const pick = said => Object.fromEntries(languages.filter(lang => said?.[lang]).map(lang => [lang, said[lang]]))
const tidy = ({ kind, text, label }) => ({ kind, text: pick(text), ...(labelled[kind] ? { label: pick(label) } : {}) })
const same = (a, b) => JSON.stringify(a.map(tidy)) === JSON.stringify(b.map(tidy))
const tokens = text => text.match(/\{[^{}]*\}/gu) ?? []

export function fullTalk(fallback, content) {
  return {
    slot: fallback?.slot ?? content?.situation ?? null, blocks: (content?.blocks ?? fallback?.blocks ?? []).map(tidy),
    order: content?.order ?? fallback?.order ?? null, enabled: content?.enabled !== false, deleted: content?.deleted === true,
  }
}

const says = ({ text, label }, lang) => [label?.[lang], text[lang]].filter(Boolean).join(' ')

const isTitle = text => text.startsWith('[') || /^>\s*\[[^\]]*\]$/u.test(text)
/** 이 줄이 화면에 들어가는 글자 수. 여러 장으로 나뉘는 말풍선 본문과 밀어 보는 결산 판에는 없다. */
export function lineRoom(slot, kind, text, lang) {
  if (slot.shape === 'name') return fits.name
  if (kind === 'talk' || (slot.where === 'bubble' && isTitle(text))) return fits.title[lang]
  if (slot.where === 'radio') return fits.ticker[lang]
  if (slot.where === 'log') return fits.log[lang]
  // 다시 받는 알림은 대화 앞에 한 장으로만 뜬다.
  return slot.key === 'signal' ? Math.floor(pageRoom(lang, true) * wholeRooms) : undefined
}

function checkBlocks(blocks, slot, fallback, current) {
  const errors = [], allowed = shapes[slot.shape]
  if (blocks.length > talkLimits.blocks) return [`한 벌에 ${talkLimits.blocks}줄까지 적는다`]
  if (single(slot.shape) && blocks.length > 1) errors.push('이 자리는 한 줄만 적는다')
  let open = false
  for (const [i, { kind }] of blocks.entries()) {
    const at = `${i + 1}번째 줄`
    if (!allowed.includes(kind)) errors.push(`${at}: 이 자리에는 ${allowed.map(name => kindLabel[name]).join(', ')}만 쓴다`)
    else if (spoken.has(kind) && !open && slot.shape !== 'chat') errors.push(`${at}: 대화 앞에 대화 제목을 둔다`)
    else if (kind === 'talk' && !spoken.has(blocks[i + 1]?.kind)) errors.push(`${at}: 대화 제목 아래에 말을 적는다`)
    open = kind === 'talk' || (open && spoken.has(kind))
  }
  const written = languages.filter(lang => blocks.some(block => says(block, lang)))
  if (!written.length) errors.push('한 언어라도 글을 적는다')
  // 저장소 문구는 자기 자리를, 더한 문구는 그 자리에 늘 있는 것을 갖춘다.
  const needed = fallback ? [...new Set(fallback.blocks.flatMap(block => tokens(says(block, 'ko'))))] : slot.required
  for (const lang of written) {
    const name = languageLabel[lang], found = new Set()
    for (const [i, block] of blocks.entries()) {
      const at = `${name} ${i + 1}번째 줄`, able = spoken.has(block.kind) || block.kind === 'talk' ? [] : slot.tokens
      if (!block.text[lang]) errors.push(`${at}: 글이 비어 있다`)
      else if (!current.blocks.some(kept => kept.text[lang] === block.text[lang])) {
        const long = tooLong(block.text[lang], lineRoom(slot, block.kind, block.text[lang], lang))
        if (long) errors.push(`${at}: ${long}`)
      }
      if (labelled[block.kind] && !block.label?.[lang]) errors.push(`${at}: ${labelled[block.kind]} 칸이 비어 있다`)
      const all = says(block, lang)
      for (const token of tokens(all)) {
        if (able.includes(token)) found.add(token)
        else errors.push(`${at}: ${token}에는 채울 값이 없다. ${able.length ? `쓸 수 있는 자리: ${able.join(' ')}` : '채워 넣는 자리를 쓰지 않는 줄이다'}`)
      }
      if (/[{}]/u.test(all.replace(/\{[^{}]*\}/gu, ''))) errors.push(`${at}: 중괄호의 짝이 맞지 않는다`)
    }
    for (const token of needed) if (!found.has(token)) errors.push(`${name}: 채워 넣는 자리 ${token} 빠짐`)
    if (slot.where !== 'bubble') continue
    const count = talkPages(blocks, lang, { whole: slot.whole, phone: true, alone: slot.key === 'signal', bare: slot.shape === 'chat' }).length
    if (count > talkLimits.pages) errors.push(`${name}: 휴대폰에서 말풍선이 ${count}장이다. ${talkLimits.pages}장까지 적는다`)
  }
  return errors
}

function readBlocks(value, errors) {
  if (!Array.isArray(value)) { errors.push('blocks 배열이 필요하다'); return [] }
  return value.slice(0, talkLimits.blocks + 1).map((raw, i) => {
    const at = `${i + 1}번째 줄`
    if (!isObject(raw) || !Object.hasOwn(kindLabel, raw.kind ?? '')) { errors.push(`${at}: 갈래가 없다`); return { kind: 'line', text: {} } }
    const block = { kind: raw.kind, text: {}, label: {} }
    for (const name of labelled[raw.kind] ? ['text', 'label'] : ['text']) {
      if (raw[name] === undefined || raw[name] === null) continue
      if (!isObject(raw[name])) { errors.push(`${at}: 글은 언어별로 적는다`); continue }
      for (const lang of languages) {
        const said = raw[name][lang]
        if (said === undefined || said === null) continue
        if (typeof said !== 'string') { errors.push(`${languageLabel[lang]} ${at}: 글자를 적는다`); continue }
        const text = said.trimEnd()
        if (text.length > talkLimits[name]) errors.push(`${languageLabel[lang]} ${at}: ${tooLong(text, talkLimits[name])}`)
        else if (/[\u0000-\u001f\u007f]/u.test(text)) errors.push(`${languageLabel[lang]} ${at}: 줄바꿈이나 제어 문자를 뺀다`)
        else if (text.trim()) block[name][lang] = text
      }
    }
    return tidy(block)
  })
}

/** 올리기 형식의 한 문구(`row`)를 지금 문구에 얹고 검사한다. 적지 않은 칸은 그대로 둔다. `blocks` 는 통째로 바꾸고, `null` 이면 저장소 문구로 돌아간다. */
export function applyTalk(current, row, fallback) {
  const errors = [], item = { ...current }
  const given = name => Object.hasOwn(row, name) && row[name] !== undefined
  if (given('slot') && row.slot !== null && row.slot !== '') {
    if (fallback && row.slot !== fallback.slot) errors.push('저장소 문구의 자리는 바꾸지 않는다')
    else if (!fallback && !(slotOf(row.slot)?.mode !== 'one' && slotOf(row.slot))) errors.push(`문구를 더하는 자리가 아니다: ${String(row.slot).slice(0, 60)}`)
    else item.slot = row.slot
  }
  const slot = slotOf(item.slot)
  if (!slot) return { item, errors: errors.length ? errors : ['자리를 적는다'] }
  if (given('order')) {
    if (row.order === null || row.order === '') item.order = fallback?.order ?? null
    else {
      const value = Number(row.order)
      if (slot.mode !== 'order') errors.push('순서는 이름에 대한 답에만 적는다')
      else if (!Number.isInteger(value) || value < 1 || value > talkLimits.order) errors.push(`순서: 1부터 ${talkLimits.order}까지 정수를 적는다`)
      else item.order = value
    }
  }
  for (const [name, blank] of [['enabled', true], ['deleted', false]]) {
    if (!given(name)) continue
    const value = row[name] === null || row[name] === '' ? blank : boolean(row[name])
    if (value === undefined) errors.push(`${name}: true 나 false 를 적는다`)
    else item[name] = value
  }
  if (given('blocks')) item.blocks = row.blocks === null ? (fallback?.blocks ?? []).map(tidy) : readBlocks(row.blocks, errors)
  // 저장소 문구의 줄을 모두 지우면 그 자리를 비운 것이다. 되돌릴 때 볼 수 있게 줄은 저장소 것을 둔다.
  if (!errors.length && fallback && !item.blocks.length) { item.deleted = true; item.blocks = fallback.blocks.map(tidy) }
  if (slot.fixed && (item.deleted || !item.enabled)) errors.push('다른 문구 안에 들어가는 이름이라 고치기만 한다')
  if (!errors.length && !item.deleted) errors.push(...checkBlocks(item.blocks, slot, fallback, current))
  if (!errors.length && new TextEncoder().encode(JSON.stringify(storedTalk(item, fallback))).length > talkLimits.bytes) errors.push('한 벌의 글이 너무 길다. 줄을 줄인다')
  return { item, errors: errors.slice(0, 20) }
}

/** DB에 남기는 내용. 저장소 문구는 달라진 칸만 남긴다. */
export function storedTalk(item, fallback) {
  const content = { situation: item.slot }
  if (!fallback || !same(item.blocks, fallback.blocks)) content.blocks = item.blocks.map(tidy)
  if (item.order !== null && item.order !== (fallback?.order ?? null)) content.order = item.order
  if (!item.enabled) content.enabled = false
  if (item.deleted) content.deleted = true
  return content
}

/** 게임이 받는 한 줄. 저장소 문구와 같으면 없다. */
export function publishedTalk(id, content, fallback) {
  const slot = fallback?.slot ?? content.situation
  if (content.deleted || content.enabled === false) return fallback ? { id, slot, off: true } : null
  const entry = { id, slot }
  if (content.order !== undefined) entry.order = content.order
  if (content.blocks) entry.blocks = content.blocks
  return Object.keys(entry).length > 2 ? entry : null
}

export const talkRow = (id, item, status) => ({ id, slot: item.slot, order: item.order, blocks: item.blocks, enabled: item.enabled, deleted: item.deleted, status })

export const talkColumns = ['id', 'slot', 'order', 'enabled', 'deleted', 'status', 'block', 'kind', ...languages.flatMap(lang => ['label_' + lang, 'text_' + lang])]
/** 줄 하나가 CSV의 한 줄이다. 문구의 칸은 첫 줄에만 적는다. */
export function talkCsv(rows) {
  return csvLines(talkColumns, rows.flatMap(row => row.blocks.map((block, i) => talkColumns.map(column => {
    const [name, lang] = column.split('_')
    if (lang) return block[name]?.[lang]
    if (column === 'block') return i + 1
    if (column === 'kind') return block.kind
    return column === 'id' || i === 0 ? row[column] : undefined
  }))))
}
/** 이어진 줄을 번호가 같은 문구로 묶는다. 번호를 비운 새 문구는 `block` 이 1인 줄에서 새로 시작한다. */
export function talksFromCsv(text) {
  const { columns, lines } = csvRows(text, talkColumns), found = []
  let last
  for (const cells of lines) {
    const read = name => cells[columns.indexOf(name)]?.trim() ?? ''
    const id = read('id'), number = read('block')
    if (!last || (id ? id !== last.id : last.id !== undefined || number === '' || Number(number) === 1)) {
      last = { ...(id ? { id } : {}), blocks: [] }
      for (const name of ['slot', 'order', 'enabled', 'deleted', 'status']) if (read(name) !== '') last[name] = read(name)
      found.push(last)
    }
    const block = { kind: read('kind') || 'line', text: {}, label: {} }
    for (const [i, column] of columns.entries()) {
      const [name, lang] = column.split('_')
      if (lang && cells[i]) block[name][lang] = cells[i]
    }
    last.blocks.push(block)
  }
  return found
}

// 아래는 게임의 argos/talk.js 가 장을 나누는 규칙과 같다. 어긋나면 game-map/src/battle-argos-talks.test.js 가 찾는다.
const breaks = [/[.!?。！？]['"”’)\]」』]*(?:\s+|$)|[。！？][」』]*/gu, /[,;:、，](?:\s+|$)|、/gu, /\s+/gu]
function splitLine(text, room) {
  const parts = Math.ceil(text.length / room)
  if (parts < 2) return [text]
  const least = text.length - (parts - 1) * room, aim = text.length / parts
  let cut
  for (const kind of breaks) {
    for (const found of text.matchAll(kind)) {
      const at = found.index + found[0].length
      if (at < text.length && at <= room && at >= least && (cut === undefined || Math.abs(at - aim) < Math.abs(cut - aim))) cut = at
    }
    if (cut) break
  }
  cut ??= Math.floor(room)
  return [text.slice(0, cut).trimEnd(), ...splitLine(text.slice(cut).trimStart(), room)]
}
// 아래 티커 나누기도 게임의 argos/talk.js 와 같다. 어긋나면 game-map/src/battle-argos-pages.test.js 가 찾는다.
/** 티커 한 장에 담는 줄 수. */
export const tickerRows = 4
// 티커를 끊을 자리: 문장 끝, 쉼표나 줄바꿈, 낱말 사이. 독일어의 '3. Dezember'처럼 숫자 뒤의 점은 문장 끝으로 보지 않는다.
const tickerBreaks = [/(?:(?<!\d)\.|[!?。！？])['"”’)\]」』]*(?:\s+|$)|[。！？][」』]*/g, /[,;:、，](?:\s+|$)|、|\n\s*/g, /\s+/g]
/** 티커의 글을 네 줄씩 나눈다. `lineOf(i)` 는 나누지 않고 폈을 때 i번째 글자가 놓인 줄이다. 글자는 바꾸지 않고, 나눈 자리의 띄어쓰기만 사라진다. */
export function tickerPages(text, lineOf) {
  const pages = [], stop = text.trimEnd().length
  let from = text.length - text.trimStart().length
  while (from < stop) {
    const first = lineOf(from), within = end => lineOf(end - 1) - first < tickerRows
    let cut = within(stop) ? stop : 0
    for (const kind of tickerBreaks) {
      if (cut) break
      for (const found of text.matchAll(kind)) {
        const at = found.index + found[0].length, end = text.slice(0, at).trimEnd().length
        if (end <= from) continue
        if (at >= stop || !within(end)) break
        cut = at
      }
    }
    // 끊을 자리가 없는 긴 낱말은 넷째 줄 끝에서 끊는다.
    if (!cut) for (cut = from + 1; cut < stop && within(cut + 1);) cut++
    pages.push(text.slice(from, cut).trimEnd())
    from = cut + text.slice(cut).length - text.slice(cut).trimStart().length
  }
  return pages
}
/** 말풍선 한 장에 담는 글자 수. */
const pageRoom = (lang, phone) => (phone ? 64 : 110) / (lang === 'en' || lang === 'de' ? 0.55 : 1)
/** 한 장에 모두 담는 벌은 휴대폰 밖에서 이만큼까지 한 장이다. 넘으면 다른 벌처럼 나눈다. */
const wholeRooms = 4
const speaker = ({ kind, label }, lang) => kind === 'self' ? '' : kind === 'other' ? label?.[lang] ?? '' : names[kind][lang]
/** 말풍선의 장: 제목, 말하는 이, 줄과 그 줄이 혼잣말인지. 머리줄 없는 대화(bare)는 줄마다 말하는 이가 있다. */
export function talkPages(blocks, lang, { whole = false, phone = false, alone = false, bare = false } = {}) {
  const room = pageRoom(lang, phone), pages = []
  if (bare) {
    const said = blocks.filter(({ text }) => text[lang])
    if (said.length && said.length <= talkLimits.rows && said.map(({ text }) => text[lang]).join('\n').length <= room)
      return [{ title: '', who: '', rows: said.map(block => ({ text: block.text[lang], own: block.kind === 'self', who: speaker(block, lang) })) }]
  }
  // 휴대폰에서는 한 장짜리 벌도 나눈다. 다시 받는 알림(alone)은 어디서나 한 장이다.
  whole &&= !phone || alone
  if (whole) {
    const said = blocks.filter(({ kind, text }) => (kind === 'line' || kind === 'own') && text[lang] && !isTitle(text[lang])).map(({ text }) => text[lang].replace(/^>/u, '').trim()).filter(Boolean)
    whole = said.length <= talkLimits.rows && said.join('\n').length <= room * wholeRooms
  }
  let title = '', talk = '', open
  for (const { kind, text: { [lang]: text }, label } of blocks) {
    if (!text) continue
    if (kind === 'talk') { talk = text; open = undefined; continue }
    if (spoken.has(kind)) {
      const who = speaker({ kind, label }, lang)
      for (const part of splitLine(text, room)) pages.push({ title: talk, who, rows: [{ text: part, own: kind === 'self' }] })
      open = undefined
      continue
    }
    if (isTitle(text)) { title = text.replace(/^>\s*/u, '').slice(1, -1); open = undefined; continue }
    const said = text.replace(/^>/u, '').trim()
    if (!said) continue
    for (const part of whole ? [said] : splitLine(said, room)) {
      const row = { text: part, own: kind === 'own' }
      if (open && (whole || (open.rows.length < 3 && open.rows.reduce((sum, { text: each }) => sum + each.length + 1, -1) + part.length < room))) { open.rows.push(row); continue }
      pages.push(open = { title: title || names.log[lang], who: '', rows: [row] })
    }
  }
  return pages
}

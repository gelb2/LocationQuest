'use client'

import { useState } from 'react'
import Link from 'next/link'
import { languageLabel, languages, situationOf, type Lang, type Status } from '@/shared/argos-copy/contract.mjs'
import {
  kindLabel, labelled, lineRoom, pairs, shapes, single, slotOf, slots, talkLimits, talkPages, type Block, type Kind, type Slot, type TalkItem,
} from '@/shared/argos-copy/talk.mjs'
import { knowPlaces } from '@/shared/argos-copy/own-places.mjs'
import type { CopyList, ListedItem } from '../contract'
import { anyChoice, choicesOf, CopyBoard, CopyForm, inState, Room, stateChoices, statusChoices, useDraft } from './CopyBoard'
import { Picker } from './Picker'

/** 고를 수 있는 자리. 게임 코스 화면에서 더한 장소는 목록을 받은 뒤에 든다. */
function choices() {
  const slotChoices = slots.map(({ key, label, group }) => ({ value: key, label, group }))
  return { slotChoices, addable: slotChoices.filter(({ value }) => slotOf(value)?.mode !== 'one'), groups: [...new Set(slots.map(slot => slot.group))].map(value => ({ value, label: value })) }
}
const modeNote: Record<Slot['mode'], string> = {
  one: '이 자리에는 한 벌만 둡니다.', any: '여러 벌이면 나올 때마다 하나를 고릅니다.', order: '순서가 작은 것부터 나옵니다.',
  pool: '아직 나오지 않은 것 가운데 하나를 고릅니다.', list: '한 번 발동하는 동안 겹치지 않게 고릅니다.',
}

type Line = { key: number; kind: Kind; text: Record<Lang, string>; label: Record<Lang, string> }
type Draft = { slot: string; status: Status; enabled: boolean; order: string; lines: Line[] }
let made = 0
const every = (said?: Partial<Record<Lang, string>>) => Object.fromEntries(languages.map(lang => [lang, said?.[lang] ?? ''])) as Record<Lang, string>
const lineOf = (block: Block): Line => ({ key: ++made, kind: block.kind, text: every(block.text), label: every(block.label) })
const blank = (kind: Kind) => lineOf({ kind, text: {} })
const firstKind = (key: string) => shapes[slotOf(key)?.shape ?? 'line'][0]

function draftOf(row: ListedItem<'talk'> | null, slot: string): Draft {
  const item = row?.item, key = item?.slot ?? slot
  return { slot: key, status: row?.status ?? 'approved', enabled: item?.enabled ?? true, order: item?.order ? String(item.order) : '',
    lines: item ? item.blocks.map(lineOf) : [blank(firstKind(key))] }
}

/** 목록과 고친 기록에 쓰는 첫 언어의 글. */
function summary(item: TalkItem) {
  const lang = languages.find(each => item.blocks.some(block => block.text[each])) ?? 'ko'
  return item.blocks.map(({ kind, text, label }) => `${label?.[lang] ? label[lang] + ': ' : ''}${kind === 'talk' ? `[${text[lang] ?? ''}]` : text[lang] ?? ''}`).join('\n')
}

function pairOf(slot: Slot | undefined, id = '') {
  const at = situationOf(slot?.situation ?? pairs[id])
  return at ? <>함께 나오는 티커: <Link href={'/admin/argos-copy?situation=' + at.key}>{at.label}</Link></> : undefined
}

function Preview({ slot, lines, lang, phone }: { slot: Slot; lines: Line[]; lang: Lang; phone: boolean }) {
  const written = lines.filter(line => line.text[lang])
  if (!written.length) return <p className="argos-note">글이 없습니다.</p>
  if (slot.where === 'bubble') {
    const pages = talkPages(lines, lang, { whole: slot.whole, phone, alone: slot.key === 'signal', bare: slot.shape === 'chat' })
    return <ol className="argos-bubbles">{pages.map((page, i) => <li key={i} data-phone={phone ? '' : undefined}>
      {page.title && <b>{`${page.title} ${i + 1}/${pages.length}`}</b>}
      {page.rows.map((row, j) => <p key={j} data-own={row.own ? '' : undefined}>{(row.who || page.who && j === 0) && <i>{row.who || page.who} </i>}{row.text}</p>)}
    </li>)}</ol>
  }
  if (slot.where === 'radio') return <div className="argos-preview">{written.map(line => <div key={line.key} className="argos-ticker">
    <span>{line.label[lang] || '채널'}</span><p>{line.text[lang]}</p></div>)}</div>
  return <div className="argos-log">{slot.where === 'panel' ? <p>{written.map(line => line.text[lang]).join(lang === 'ja' ? '' : ' ')}</p>
    : written.map(line => <p key={line.key}>{line.text[lang]}</p>)}</div>
}

/** 이 탭에 남겼던 줄은 화면의 번호를 새로 받는다. */
const revive = (draft: Draft): Draft => ({ ...draft, lines: draft.lines.map(line => ({ ...line, key: ++made })) })

function Editor({ row, owner, slot: start, onDone, onClose }: {
  row: ListedItem<'talk'> | null; owner: string; slot: string; onDone: (message: string) => void; onClose: () => void
}) {
  const kept = useDraft(owner, 'talk', row, from => draftOf(from, start), revive), { draft, setDraft } = kept
  const [phone, setPhone] = useState(true), { slotChoices, addable } = choices()
  const slot = slotOf(draft.slot)
  if (!slot) return <p role="status">이 문구의 자리가 게임에 없습니다.</p>
  const kinds = shapes[slot.shape], one = single(slot.shape), { lines } = draft
  const set = (patch: Partial<Draft>) => setDraft(value => ({ ...value, ...patch }))
  const change = (key: number, patch: (line: Line) => Partial<Line>) => set({ lines: lines.map(line => line.key === key ? { ...line, ...patch(line) } : line) })
  // 말풍선과 로그는 줄 단위라 붙여 넣은 줄바꿈은 빈칸으로 바꾼다.
  const say = (key: number, name: 'text' | 'label', lang: Lang, value: string) =>
    change(key, line => ({ [name]: { ...line[name], [lang]: value.replace(/[\r\n]+/g, ' ') } }))
  function move(index: number, by: number) {
    const next = [...lines]
    next.splice(index + by, 0, ...next.splice(index, 1))
    set({ lines: next })
  }
  function add(index: number) {
    const before = lines[index]?.kind
    const kind = before === 'talk' ? 'user' : before && before !== 'own' ? before : kinds[0]
    set({ lines: lines.toSpliced(index + 1, 0, blank(kind)) })
  }

  return <CopyForm kind="talk" row={row} status={draft.status} kept={kept} fixed={slot.fixed} onDone={onDone} onClose={onClose}
    summary={version => summary(version.item as TalkItem)}
    item={() => ({ slot: draft.slot, enabled: draft.enabled, ...(slot.mode === 'order' ? { order: draft.order } : {}),
      blocks: lines.map(({ kind, text, label }) => ({ kind, text, ...(labelled[kind] ? { label } : {}) })) })}>
    <div className="argos-fields">
      <Picker label="자리" value={draft.slot} disabled={row !== null} choices={row ? slotChoices : addable}
        onChange={key => set({ slot: key, lines: slotOf(key)?.shape === slot.shape ? lines : [blank(firstKind(key))] })} />
      <Picker label="승인 상태" value={draft.status} choices={statusChoices} onChange={status => set({ status: status as Status })} />
      {slot.mode === 'order' && <label>순서<input type="number" min={1} max={talkLimits.order} value={draft.order} placeholder="맨 뒤"
        onChange={event => set({ order: event.target.value })} /></label>}
      {!slot.fixed && <label className="check"><input type="checkbox" checked={draft.enabled} onChange={event => set({ enabled: event.target.checked })} />게임에 내보내기 켜기</label>}
    </div>
    <p className="argos-note">{`${slot.when}. ${slot.fixed ? '다른 문구 안에 들어가는 이름이라 고치기만 합니다.' : modeNote[slot.mode]}`}
      {slot.tokens.length > 0 && ` 게임이 채우는 자리: ${slot.tokens.join(' ')}`}</p>
    {!row && pairOf(slot) && <p className="argos-pair">{pairOf(slot)}</p>}

    <ol className="argos-lines">{lines.map((line, i) => <li key={line.key}>
      <div className="argos-line-head">
        <strong>{`${i + 1}번째 줄`}</strong>
        {kinds.length > 1 && slot.where === 'bubble' && <Picker label="갈래" value={line.kind} choices={kinds.map(value => ({ value, label: kindLabel[value] }))}
          onChange={kind => change(line.key, () => ({ kind: kind as Kind }))} />}
        {!one && <>
          <button type="button" aria-label={`${i + 1}번째 줄 위로`} disabled={i === 0} onClick={() => move(i, -1)}>위로</button>
          <button type="button" aria-label={`${i + 1}번째 줄 아래로`} disabled={i === lines.length - 1} onClick={() => move(i, 1)}>아래로</button>
          <button type="button" aria-label={`${i + 1}번째 줄 빼기`} onClick={() => set({ lines: lines.filter(each => each !== line) })}>줄 빼기</button>
          <button type="button" aria-label={`${i + 1}번째 줄 아래에 줄 더하기`} disabled={lines.length >= talkLimits.blocks} onClick={() => add(i)}>아래에 줄 더하기</button>
        </>}
      </div>
      <div className="argos-langs">{languages.map(lang => <div key={lang} lang={lang}>
        {labelled[line.kind] && <label>{`${languageLabel[lang]} ${labelled[line.kind]}`}<input value={line.label[lang]}
          onChange={event => say(line.key, 'label', lang, event.target.value)} /></label>}
        {labelled[line.kind] && <Room text={line.label[lang]} most={talkLimits.label} />}
        <label>{languageLabel[lang]}<textarea value={line.text[lang]} rows={slot.fixed ? 1 : 3}
          onChange={event => say(line.key, 'text', lang, event.target.value)} /></label>
        <Room text={line.text[lang]} most={lineRoom(slot, line.kind, line.text[lang], lang) ?? talkLimits.text} />
      </div>)}</div>
    </li>)}</ol>
    {!lines.length && <div className="operator-actions">
      <span>{row?.isDefault ? '줄이 없는 채 저장하면 이 자리의 글이 나오지 않습니다.' : '줄을 하나 이상 적습니다.'}</span>
      <button type="button" onClick={() => add(-1)}>줄 더하기</button>
    </div>}

    <div className="argos-line-head"><strong>미리 보기</strong>
      {slot.where === 'bubble' && <Picker label="기기" value={phone ? 'phone' : 'wide'} choices={choicesOf({ phone: '휴대폰', wide: '태블릿과 컴퓨터' })} onChange={value => setPhone(value === 'phone')} />}
    </div>
    <div className="argos-langs">{languages.map(lang => <section key={lang} lang={lang}>
      <h3>{languageLabel[lang]}</h3><Preview slot={slot} lines={lines} lang={lang} phone={phone} />
    </section>)}</div>
  </CopyForm>
}

export function ArgosTalkHome({ data, owner, slot: asked = '', find = '' }: { data: CopyList<'talk'>; owner: string; slot?: string; find?: string }) {
  knowPlaces(data.places)
  const start = slotOf(asked), { slotChoices, addable, groups } = choices()
  const deleted = data.items.some(row => row.id === find && row.item.deleted)
  const [filter, setFilter] = useState({ group: start?.group ?? '', slot: start?.key ?? '', status: '', state: deleted ? 'deleted' : '', words: find })
  const narrow = (patch: Partial<typeof filter>) => setFilter(value => ({ ...value, ...patch }))
  const words = filter.words.trim().toLowerCase()
  const found = data.items.filter(row => {
    const { id, item, status } = row
    return (!filter.slot || item.slot === filter.slot) && (!filter.group || slotOf(item.slot)?.group === filter.group)
      && (!filter.status || status === filter.status) && inState(row, filter.state)
      && (!words || id.toLowerCase().includes(words) || (slotOf(item.slot)?.label ?? '').toLowerCase().includes(words)
        || item.blocks.some(({ text, label }) => languages.some(lang => `${label?.[lang] ?? ''}\n${text[lang] ?? ''}`.toLowerCase().includes(words))))
  })
  const fresh = addable.find(({ value }) => value === filter.slot) ?? addable.find(({ group }) => group === filter.group) ?? addable[0]

  return <CopyBoard kind="talk" data={data} found={found} search={JSON.stringify(filter)}
    filters={<>
      <Picker label="묶음" value={filter.group} choices={[anyChoice('모든 묶음'), ...groups]} onChange={group => narrow({ group, slot: '' })} />
      <Picker label="자리" value={filter.slot} choices={[anyChoice('모든 자리'), ...slotChoices.filter(({ group }) => !filter.group || group === filter.group)]}
        onChange={value => narrow({ slot: value })} />
      <Picker label="승인 상태" value={filter.status} choices={[anyChoice('모두'), ...statusChoices]} onChange={status => narrow({ status })} />
      <Picker label="켜짐" value={filter.state} choices={stateChoices} onChange={state => narrow({ state })} />
      <label>글자<input type="search" value={filter.words} onChange={event => narrow({ words: event.target.value })} placeholder="글, 말하는 이, 자리, 번호" /></label>
    </>}
    show={({ id, item }) => {
      const slot = slotOf(item.slot)
      return { meta: slot?.group ?? '', title: `${slot?.label ?? item.slot}${item.order ? ` ${item.order}` : ''}`, line: summary(item), pair: pairOf(slot, id) }
    }}
    editor={(row, done, close) => <Editor row={row} owner={owner} slot={fresh.value} onDone={done} onClose={close} />} />
}

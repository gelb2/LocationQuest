'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  countryLabel, fits, genreLabel, lacksCountry, languageLabel, languages, limits, numberFields, numberLabel, situationOf, situations, sourceLabel,
  type CopyItem, type Lang, type NumberField, type Status,
} from '@/shared/argos-copy/contract.mjs'
import { pairs, slots, tickerPages, tickerRows } from '@/shared/argos-copy/talk.mjs'
import { knowPlaces } from '@/shared/argos-copy/own-places.mjs'
import type { CopyList, ListedItem } from '../contract'
import { anyChoice, choicesOf, CopyBoard, CopyForm, inState, Room, stateChoices, statusChoices, useDraft } from './CopyBoard'
import { Picker } from './Picker'

/** 고를 수 있는 상황. 게임 코스 화면에서 더한 장소는 목록을 받은 뒤에 든다. */
function choices() {
  const situationChoices = situations.map(({ key, label, group }) => ({ value: key, label: `${label} (${key})`, group }))
  return { situationChoices, addable: situationChoices.filter(({ value }) => situationOf(value)?.addable) }
}

/** 목록과 검색에 쓰는 첫 언어. */
const said = (item: CopyItem) => item.text[languages.find(lang => item.text[lang]?.text) ?? 'ko'] ?? {}

type Draft = {
  genre: string; situation: string; source: string; status: Status; once: string; enabled: boolean; countries: string[]
  numbers: Record<NumberField, string>; text: Record<Lang, { channel: string; text: string; glitch: string }>
}

function draftOf(row: ListedItem | null, situation: string): Draft {
  const item = row?.item
  const number = (name: NumberField) => item?.[name] === null || item?.[name] === undefined ? '' : String(item[name])
  return {
    genre: item?.genre ?? '', situation: item?.situation ?? situation, source: item?.source ?? 'generated', status: row?.status ?? 'approved',
    once: item?.once === true ? 'true' : item?.once === false ? 'false' : '', enabled: item?.enabled ?? true, countries: item?.countries ?? [],
    numbers: { atSec: number('atSec'), seconds: number('seconds'), weight: number('weight'), priority: number('priority'), gap: number('gap') },
    text: Object.fromEntries(languages.map(lang => [lang, { channel: item?.text[lang]?.channel ?? '', text: item?.text[lang]?.text ?? '',
      glitch: item?.text[lang]?.glitch ?? '' }])) as Draft['text'],
  }
}

/** 낱말 안에서 줄을 끊지 않게 하는 폭 없는 글자. 게임의 game-map/src/shared/copy/bind.js 와 같다. */
const bound = (text: string, lang: Lang) => lang === 'ko' ? text.replace(/(\S)(?=\S)/gu, '$1\u2060') : text
const times = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열']

/** 티커가 가장 좁은 휴대폰에서 나뉘는 줄 수와 장 수. 게임(argos/hud.js)과 같은 폭과 글꼴의 보이지 않는 칸에 넣어 센다.
 * 깨진 화면 문구(`whole`)는 잠깐 한 번에 나오므로 장으로 나누지 않는다. */
function PhoneLines({ text, lang, whole = false }: { text: string; lang: Lang; whole?: boolean }) {
  const said = text.trim(), box = useRef<HTMLParagraphElement>(null), [[lines, pages], setLaid] = useState([0, 1])
  useLayoutEffect(() => {
    const { current } = box
    const words = current?.firstChild
    if (!current || !words) return
    const line = parseFloat(getComputedStyle(current).lineHeight), { top } = current.getBoundingClientRect(), range = document.createRange()
    setLaid([Math.round(current.offsetHeight / line), tickerPages(said, i => {
      const at = bound(said.slice(0, i + 1), lang).length - 1
      range.setStart(words, at)
      range.setEnd(words, at + 1)
      const box = range.getBoundingClientRect()
      return Math.floor(((box.top + box.bottom) / 2 - top) / line)
    }).length])
  }, [said, lang])
  if (!said) return null
  const over = lines > tickerRows
  return <>
    <div className="argos-phone" aria-hidden="true"><p ref={box}>{bound(said, lang)}</p></div>
    {lines > 0 && <span className="argos-room" data-over={over ? '' : undefined} role={over ? 'status' : undefined}>
      {!over ? `휴대폰에서 ${lines}줄` : `휴대폰에서 ${lines}줄입니다. ` + (whole ? `${tickerRows}줄을 넘으면 전차와 표적 글자를 덮습니다.`
        : `${times[pages] ?? pages} 번에 나눠 나옵니다.`)}</span>}
  </>
}

function Preview({ said }: { said: Draft['text'][Lang] }) {
  return <div className="argos-preview">
    {said.glitch && <div className="argos-ticker" data-glitch><span>{said.channel || '채널'}</span><p>{said.glitch}</p></div>}
    <div className="argos-ticker"><span>{said.channel || '채널'}</span><p>{said.text || '본문'}</p></div>
  </div>
}

function pairOf(situation: string | null) {
  const links = [...slots.filter(slot => slot.situation === situation).map(({ key, label }) => [`slot=${key}`, label]),
    ...Object.entries(pairs).filter(([, pair]) => pair === situation).map(([id]) => [`find=${id}`, id])]
  return situation && links.length ? <>함께 나오는 말풍선: {links.map(([query, label]) => <Link key={query} href={'/admin/argos-copy/talk?' + query}>{label}</Link>)}</> : undefined
}

function Editor({ row, owner, situation, onDone, onClose }: {
  row: ListedItem | null; owner: string; situation: string; onDone: (message: string) => void; onClose: () => void
}) {
  const kept = useDraft(owner, 'ticker', row, from => draftOf(from, situation)), { draft, setDraft } = kept
  const at = situationOf(draft.situation), { situationChoices, addable } = choices()
  const washington = draft.situation === 'NEWS_INTRO_WASHINGTON' && (row?.isDefault ?? false) && draft.source === 'original'
  const set = (patch: Partial<Draft>) => setDraft(value => ({ ...value, ...patch }))
  // 초를 정하는 것은 원문 뉴스 셋과 시각을 정해 더하는 뉴스뿐이다.
  const timedAt = draft.situation === 'atSec' || (at?.mode === 'timed' && row !== null && row.item.atSec !== null)
  const setSaid = (lang: Lang, name: 'channel' | 'text' | 'glitch', value: string) =>
    setDraft(current => ({ ...current, text: { ...current.text, [lang]: { ...current.text[lang], [name]: value } } }))

  function item() {
    const by = (name: 'channel' | 'text' | 'glitch') => Object.fromEntries(languages.map(lang => [lang, draft.text[lang][name]]))
    return {
      genre: draft.genre, situation: draft.situation, ...draft.numbers, atSec: timedAt ? draft.numbers.atSec : null,
      channel: by('channel'), text: by('text'), ...(washington ? { glitch: by('glitch') } : {}),
      once: draft.once, enabled: draft.enabled, source: draft.source, ...(at?.group === '전투' ? { countries: draft.countries } : {}),
    }
  }

  const placeholder: Record<NumberField, string> = {
    atSec: '', seconds: '글자 수에 맞춤', weight: '1', priority: String(at?.priority ?? 4), gap: String(at?.gap ?? 22),
  }
  const numbers = (Object.keys(numberFields) as NumberField[]).filter(name => name !== 'atSec' || timedAt)

  return <CopyForm kind="ticker" row={row} item={item} status={draft.status} kept={kept} onDone={onDone} onClose={onClose}
    summary={version => said(version.item as CopyItem).text ?? ''}>
    <div className="argos-fields">
      <Picker label="상황" value={draft.situation} disabled={row !== null} choices={row ? situationChoices : addable} onChange={situation => set({ situation })} />
      <Picker label="종류" value={draft.genre} choices={[...(row ? [] : [anyChoice('상황에 맞춤')]), ...choicesOf(genreLabel)]} onChange={genre => set({ genre })} />
      <Picker label="승인 상태" value={draft.status} choices={statusChoices} onChange={status => set({ status: status as Status })} />
      <Picker label="원문 출처" value={draft.source} choices={choicesOf(sourceLabel)} onChange={source => set({ source })} />
      <label className="check"><input type="checkbox" checked={draft.enabled} onChange={event => set({ enabled: event.target.checked })} />게임에 내보내기 켜기</label>
    </div>
    {!row && pairOf(draft.situation) && <p className="argos-pair">{pairOf(draft.situation)}</p>}
    {at?.group === '전투' && <fieldset className="argos-countries">
      <legend>{at.needsCountry ? '나라 (하나 이상)' : '나라'}</legend>
      {at.needsCountry && <p className="argos-note">그 일이 난 나라의 문구만 나옵니다. 나라를 고르지 않으면 저장하지 않습니다.</p>}
      {Object.entries(countryLabel).map(([code, label]) => <label key={code} className="check">
        <input type="checkbox" checked={draft.countries.includes(code)}
          onChange={event => set({ countries: event.target.checked ? [...draft.countries, code] : draft.countries.filter(value => value !== code) })} />{label}
      </label>)}
    </fieldset>}
    <div className="argos-langs">{languages.map(lang => <fieldset key={lang} lang={lang}>
      <legend>{languageLabel[lang]}</legend>
      <label>채널<input value={draft.text[lang].channel} onChange={event => setSaid(lang, 'channel', event.target.value)} /></label>
      <Room text={draft.text[lang].channel} most={limits.channel} />
      <label>본문<textarea value={draft.text[lang].text} rows={6} onChange={event => setSaid(lang, 'text', event.target.value)} /></label>
      <Room text={draft.text[lang].text} most={fits.ticker[lang]} />
      <PhoneLines text={draft.text[lang].text} lang={lang} />
      {washington && <><label>깨진 화면 문구<textarea value={draft.text[lang].glitch} rows={2}
        onChange={event => setSaid(lang, 'glitch', event.target.value)} /></label><Room text={draft.text[lang].glitch} most={fits.ticker[lang]} />
        <PhoneLines text={draft.text[lang].glitch} lang={lang} whole /></>}
      <Preview said={draft.text[lang]} />
    </fieldset>)}</div>
    <div className="argos-fields">
      {numbers.map(name => <label key={name}>{numberLabel[name]}<input type="number" value={draft.numbers[name]} placeholder={placeholder[name]}
        min={numberFields[name][0]} max={numberFields[name][1]} step={numberFields[name][2] ? 1 : 'any'} required={name === 'atSec' && draft.situation === 'atSec'}
        onChange={event => set({ numbers: { ...draft.numbers, [name]: event.target.value } })} /></label>)}
      <Picker label="한 번만" value={draft.once} onChange={once => set({ once })}
        choices={[anyChoice(`상황대로 (${at?.once ? '한 번' : '되풀이'})`), { value: 'true', label: '한 번만' }, { value: 'false', label: '되풀이' }]} />
    </div>
  </CopyForm>
}

/** 새 문구가 처음 고르는 상황: 거르기로 고른 상황, 없으면 나라나 시각을 더 적지 않아도 나오는 첫 교전. */
const firstSituation = (chosen: string) => situationOf(chosen)?.addable ? chosen : 'FIRST_ENGAGEMENT'

export function ArgosCopyHome({ data, owner, situation = '', find = '' }: { data: CopyList; owner: string; situation?: string; find?: string }) {
  knowPlaces(data.places)
  const { situationChoices } = choices()
  const deleted = data.items.some(row => row.id === find && row.item.deleted)
  const [filter, setFilter] = useState({ genre: '', situation: situationOf(situation) ? situation : '', status: '', state: deleted ? 'deleted' : '', words: find })
  const narrow = (patch: Partial<typeof filter>) => setFilter(value => ({ ...value, ...patch }))
  const words = filter.words.trim().toLowerCase()
  const found = data.items.filter(row => {
    const { id, item, status } = row
    return (!filter.genre || item.genre === filter.genre) && (!filter.situation || item.situation === filter.situation)
      && (!filter.status || status === filter.status) && inState(row, filter.state)
      && (!words || id.toLowerCase().includes(words) || languages.some(lang =>
        `${item.text[lang]?.channel ?? ''}\n${item.text[lang]?.text ?? ''}`.toLowerCase().includes(words)))
  })

  return <CopyBoard kind="ticker" data={data} found={found} search={JSON.stringify(filter)}
    filters={<>
      <Picker label="종류" value={filter.genre} choices={[anyChoice('모든 종류'), ...choicesOf(genreLabel)]} onChange={genre => narrow({ genre })} />
      <Picker label="상황" value={filter.situation} choices={[anyChoice('모든 상황'), ...situationChoices]} onChange={value => narrow({ situation: value })} />
      <Picker label="승인 상태" value={filter.status} choices={[anyChoice('모두'), ...statusChoices]} onChange={status => narrow({ status })} />
      <Picker label="켜짐" value={filter.state} choices={stateChoices} onChange={state => narrow({ state })} />
      <label>글자<input type="search" value={filter.words} onChange={event => narrow({ words: event.target.value })} placeholder="채널, 본문, 번호" /></label>
    </>}
    show={({ item }) => ({ meta: `${genreLabel[item.genre ?? 'news']} · ${situationOf(item.situation)?.label ?? item.situation}`,
      flag: lacksCountry(item) ? '나라 없음 · 게임에 안 나옴' : undefined, title: said(item).channel, line: said(item).text ?? '', pair: pairOf(item.situation) })}
    editor={(row, done, close) => <Editor row={row} owner={owner} situation={firstSituation(filter.situation)} onDone={done} onClose={close} />} />
}

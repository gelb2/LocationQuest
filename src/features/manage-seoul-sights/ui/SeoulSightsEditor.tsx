'use client'
import { useMemo, useState } from 'react'
import { limits, rowErrors, sightErrors, sightsFrom, storedBytes, type SightError, type SightList } from '@/shared/seoul-sights/contract.mjs'
import type { SightGroup } from '@/shared/seoul-sights/overlay.mjs'
import { CourseEditorAccess } from '@/shared/ui/CourseEditorAccess'
import { CourseVersions } from '@/shared/ui/CourseVersions'
import { useCourseSave, type CourseSave } from '@/shared/ui/course-save'
import '@/shared/ui/course-editor.css'
import type { SightsPage, SightVersion } from '../contract'
import { useCollected } from './collected'
import { added, itemsOf, matches, sameList, sending, type Item, type ItemState } from './draft'
import { kindLabel, SightForm } from './SightForm'
import './sights.css'

const pageSize = 50
const none: SightList = { events: [], places: [] }
const groupChoices: [SightGroup | '', string][] = [['', '모두'], ['events', '행사'], ['places', '명소']]
const stateChoices: [ItemState, string][] = [['', '모두'], ['own', '직접 넣음'], ['edited', '고침'], ['hidden', '숨김'], ['past', '지난 행사']]
const keyOf = ({ group, id }: Pick<Item, 'group' | 'id'>) => `${group}.${id}`

/** 저장하기 전에 화면에서 찾는 틀린 칸. 모은 값과 합쳐 보므로 서버보다 자세하다. */
function problemsOf(list: SightList, items: Item[]): SightError[] {
  const entries = new Map(items.map(item => [keyOf(item), item.entry]))
  const found = (['events', 'places'] as const).flatMap(group => list[group].flatMap(row => rowErrors(group, row, entries.get(keyOf({ group, id: row.id })))))
  return found.length ? found : sightErrors(list)
}

function about(item: Item) {
  const kind = String(item.row?.set.kind ?? item.entry?.kind ?? '')
  return [kindLabel[kind] ?? (item.group === 'events' ? '행사' : '명소'), item.place, item.start && `${item.start} ~ ${item.end}`].filter(Boolean).join(' · ')
}
const tags = (item: Item) => [item.own && '직접 넣음', item.edited && '고침', item.hidden && '숨김', item.past && '지난 행사', item.lost && '지금 모은 자료에 없음'].filter((tag): tag is string => Boolean(tag))

function Choices<Value extends string>({ label, choices, value, count, onPick }: { label: string; choices: [Value, string][]; value: Value; count: (value: Value) => number; onPick: (value: Value) => void }) {
  return <div className="course-choices" role="group" aria-label={label}>{choices.map(([choice, name]) =>
    <button type="button" key={choice} aria-pressed={value === choice} onClick={() => onPick(choice)}>{`${name} ${count(choice)}`}</button>)}</div>
}

export function SeoulSightsEditor({ page, owner }: { page: SightsPage; owner: string }) {
  const access = useCourseSave('/api/admin/sights', owner, page.revision)
  return <CourseEditorAccess access={access} href="/admin/sights"><SightsDraft page={page} access={access} /></CourseEditorAccess>
}

function SightsDraft({ page, access }: { page: SightsPage; access: CourseSave }) {
  const [list, setList] = useState(page.list)
  const [sent, setSent] = useState<SightList>()
  const [revision, setRevision] = useState(page.revision)
  const [filter, setFilter] = useState<{ group: SightGroup | ''; state: ItemState; words: string }>({ group: '', state: '', words: '' })
  const [open, setOpen] = useState(''), [count, setCount] = useState(pageSize)
  const [checked, setChecked] = useState(false), [note, setNote] = useState('')
  const { book, failed, again } = useCollected()
  const { baseRevision, busy, message, save, readVersion, wrong } = access
  // 저장한 뒤 새 판본이 오면 저장된 값에 맞춘다. 그 사이에 더 고쳤으면 고친 것을 둔다.
  if (revision !== page.revision && page.revision === baseRevision) { setRevision(page.revision); if (list === sent) setList(page.list) }

  const items = useMemo(() => itemsOf(list, book, page.today), [list, book, page.today])
  const next = useMemo(() => sending(list, book), [list, book])
  const problems = useMemo(() => checked ? problemsOf(next, items) : [], [checked, next, items])
  const dirty = !sameList(next, page.list), bytes = storedBytes(sightsFrom(next))
  const wrongIn = (field: string) => problems.find(problem => problem.field === field)?.message ?? wrong(field)
  const wrongRow = (item: Item) => problems.some(({ field }) => field.startsWith(keyOf(item) + '.'))

  const found = items.filter(item => keyOf(item) === open || matches(item, filter)), at = found.findIndex(item => keyOf(item) === open)
  const seen = found.slice(0, Math.max(count, at + 1))
  const pick = (part: Partial<typeof filter>) => { setFilter({ ...filter, ...part }); setOpen(''); setCount(pageSize) }
  const change = (to: SightList) => { setList(to); setNote('') }
  function add(group: SightGroup) {
    const made = added(list, group, page.today)
    change(made.list); setFilter({ group: '', state: '', words: '' }); setCount(pageSize); setOpen(`${group}.${made.id}`)
  }
  function send() {
    const errors = problemsOf(next, items)
    setChecked(errors.length > 0)
    if (!errors.length) { setNote(''); setSent(list); void save({ list: next }); return }
    const first = items.find(item => errors.some(({ field }) => field.startsWith(keyOf(item) + '.')))
    if (first) setOpen(keyOf(first))
    setNote(first ? `고칠 칸이 있습니다. ${first.name || '이름을 적지 않은 항목'}을 열었습니다.` : errors[0].message)
  }
  async function load({ revision: wanted }: SightVersion) {
    setNote(`${wanted}번 기록을 읽는 중입니다.`)
    try {
      const kept = await readVersion<{ list: SightList }>(wanted)
      if (!kept) { setNote(''); return }
      setList(kept.list); setOpen(''); setNote(`${wanted}번 기록을 불러왔습니다. 저장을 눌러야 나갑니다.`)
    } catch { setNote(`${wanted}번 기록을 읽지 못했습니다. 다시 누르세요.`) }
  }

  const collected = book ? `모은 자료: 행사 ${book.events.length}개, 명소 ${book.places.length}개${book.received ? ` · ${book.received.slice(0, 10)}에 모음` : ''}` : failed ? '모은 자료를 읽지 못했습니다. 고친 것과 직접 넣은 것만 보입니다.' : '모은 자료를 읽는 중입니다.'
  return <div className="course-editor">
    <section className="admin-panel course-group">
      <div className="course-head"><p className="course-note" role="status">{collected}</p>
        <div className="course-choices">
          {failed && <button type="button" onClick={again}>다시 읽기</button>}
          <button type="button" onClick={() => add('events')}>행사 넣기</button><button type="button" onClick={() => add('places')}>명소 넣기</button>
        </div></div>
      <label>이름이나 장소 찾기<input type="search" value={filter.words} maxLength={120} onChange={event => pick({ words: event.target.value })} /></label>
      <Choices label="행사와 명소" choices={groupChoices} value={filter.group} count={group => items.filter(item => matches(item, { ...filter, group })).length} onPick={group => pick({ group })} />
      <Choices label="상태" choices={stateChoices} value={filter.state} count={state => items.filter(item => matches(item, { ...filter, state })).length} onPick={state => pick({ state })} />
    </section>
    {seen.length ? <ul className="sight-list">{seen.map(item => {
      const key = keyOf(item), opened = key === open
      return <li key={key} className="admin-panel" data-hidden={item.hidden || undefined}>
        <button type="button" className="sight-row" aria-expanded={opened} onClick={() => setOpen(opened ? '' : key)}>
          <strong>{item.name || (item.own ? '이름을 적지 않음' : item.id)}</strong><span className="course-note">{about(item)}</span>
          <span className="sight-tags">{tags(item).map(tag => <span key={tag}>{tag}</span>)}{wrongRow(item) && <span className="course-wrong">고칠 칸 있음</span>}</span>
        </button>
        {opened && <SightForm item={item} list={list} onChange={change} wrong={wrongIn} />}
      </li>
    })}</ul> : <p className="course-note">{book || failed ? '찾는 항목이 없습니다.' : ''}</p>}
    {found.length > seen.length && <button type="button" onClick={() => setCount(seen.length + pageSize)}>{`더 보기 (${found.length - seen.length}개 남음)`}</button>}
    <div className="course-bar">
      <p role="status">{note || message || wrongIn('list') || (dirty ? '저장하지 않은 값이 있습니다.' : page.revision ? `${page.revision}번 기록을 쓰고 있습니다.` : '고친 것이 없습니다.')}
        {' '}<span className="course-note">{`${bytes.toLocaleString('ko-KR')} / ${limits.bytes.toLocaleString('ko-KR')}바이트`}</span></p>
      <button type="button" disabled={!dirty || busy} onClick={() => { change(page.list); setChecked(false) }}>되돌리기</button>
      <button type="button" className="course-primary" disabled={!dirty || busy} onClick={send}>저장</button>
    </div>
    <CourseVersions versions={page.versions} onLoad={load} onDefault={() => { change(none); setOpen('') }} />
  </div>
}

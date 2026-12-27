// 정본: [행사와 명소 고치기](../../../../OPERATOR-SECURITY-CANON.md#행사와-명소-고치기)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sightErrors } from '../../../shared/seoul-sights/contract.mjs'
import { added, itemsOf, matches, removed, restored, sameList, saidOf, sending, setHidden, setSaid, setValue, valueOf } from './draft.ts'

const none = { events: [], places: [] }, today = '2026-12-27'
const event = (id, more) => ({ id, kind: 'event', title: { ko: id, en: id + ' en' }, start: '2026-12-01', end: '2026-12-31', at: [37.5663, 126.9779], ...more })
const book = { events: [event('가'), event('나', { end: '2026-12-26' })], places: [{ id: '궁', kind: 'sight', name: { ko: '궁' }, at: [37.57, 126.98] }] }
const find = (list, id) => itemsOf(list, book, today).find(item => item.id === id)

test('모은 값과 같아지면 고침이 사라진다', () => {
  let list = setSaid(none, find(none, '가'), 'title', 'ko', '새 이름')
  assert.deepEqual(list.events, [{ id: '가', set: { title: { ko: '새 이름' } } }])
  assert.deepEqual([find(list, '가').name, find(list, '가').edited, saidOf(find(list, '가'), 'title', 'en')], ['새 이름', true, '가 en'])
  list = setSaid(list, find(list, '가'), 'title', 'ko', '가')
  assert.deepEqual(list, none)
  assert.deepEqual(setValue(setValue(none, find(none, '가'), 'hours', '10:00'), find(none, '가'), 'hours', ''), none)
})

test('모은 값으로 되돌려도 숨김은 남고, 직접 넣은 것은 지운다', () => {
  let list = setHidden(setValue(none, find(none, '가'), 'fee', null), find(none, '가'), true)
  assert.deepEqual([valueOf(find(list, '가'), 'fee'), find(list, '가').hidden], [null, true])
  list = restored(list, find(list, '가'))
  assert.deepEqual(list.events, [{ id: '가', hidden: true, set: {} }])
  assert.deepEqual(setHidden(list, find(list, '가'), false), none)
  const made = added(none, 'places', today)
  assert.match(made.id, /^own-[a-z0-9]{12}$/u)
  assert.deepEqual(removed(made.list, find(made.list, made.id)), none)
})

test('적은 자리와 금액을 숫자로 바꾸고, 직접 넣은 것의 빈칸은 보내지 않는다', () => {
  const made = added(none, 'events', today)
  const put = (list, field, value) => setValue(list, find(list, made.id), field, value)
  let list = setSaid(setSaid(made.list, find(made.list, made.id), 'title', 'ko', ' 넣은 것 '), find(made.list, made.id), 'place', 'en', '')
  list = put(put(put(list, 'at', '37.5663, 126.9779'), 'fee', [5000, NaN]), 'link', '')
  const next = sending(list, book)
  assert.deepEqual(next.events[0].set, { kind: 'event', start: today, end: today, title: { ko: '넣은 것' }, at: [37.5663, 126.9779], fee: [5000, 5000] })
  assert.deepEqual(sightErrors(next), [])
  assert.deepEqual(sightErrors(sending(put(list, 'at', '37.5663'), book)).map(({ field }) => field), [`events.${made.id}.at`])
  assert.deepEqual(sending(setValue(none, find(none, '가'), 'at', '37.5663, 126.9779'), book), none, '모은 자리를 다시 적은 것은 고침이 아니다')
})

test('고친 차례가 달라도 같은 고침이다', () => {
  const one = { events: [{ id: '가', set: { hours: '10:00', title: { ko: 'a', en: 'b' } } }, { id: '나', hidden: true, set: {} }], places: [] }
  assert.equal(sameList(one, { places: [], events: [{ id: '나', set: {}, hidden: true }, { id: '가', set: { title: { en: 'b', ko: 'a' }, hours: '10:00' } }] }), true)
  assert.equal(sameList(one, none), false)
})

test('모은 자료에서 빠진 고침도 보이고, 모은 자료를 받기 전에는 빠졌다고 하지 않는다', () => {
  const list = { events: [{ id: '사라짐', set: { title: { ko: '남은 고침' } } }], places: [] }
  assert.deepEqual([find(list, '사라짐').lost, find(list, '사라짐').name], [true, '남은 고침'])
  assert.deepEqual(itemsOf(list, undefined, today).map(({ id, lost }) => [id, lost]), [['사라짐', false]])
})

test('행사와 명소, 상태, 이름으로 거른다', () => {
  const items = itemsOf(setHidden(none, find(none, '궁'), true), book, today)
  const seen = more => items.filter(item => matches(item, { group: '', state: '', words: '', ...more })).map(({ id }) => id)
  assert.deepEqual([seen(), seen({ group: 'places' }), seen({ state: 'past' }), seen({ state: 'hidden' }), seen({ words: ' 가 EN ' })], [['가', '나', '궁'], ['궁'], ['나'], ['궁'], ['가']])
})

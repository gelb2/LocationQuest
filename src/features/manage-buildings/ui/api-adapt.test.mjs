import assert from 'node:assert/strict'
import { test } from 'node:test'
import landmarkZones from '../../../../game-map/geodata/cities/seoul/landmark-zones.json' with { type: 'json' }
import regions from '../../../../game-map/geodata/cities/seoul/regions.json' with { type: 'json' }
import { adaptItem, adaptList, adaptSummary } from './api-adapt.mjs'
import { item, landmarks, summary } from './api-samples.mjs'

test('summary: counts are numbers, a stage is failing when one of its checks failed, missing stages are summed', () => {
  const view = adaptSummary(summary)
  assert.equal(view.counts.find(each => each.key === 'autoLandmarks').value, 14)
  assert.equal(view.counts.find(each => each.key === 'missingStages').value, 8)
  const jongno = view.zones.find(zone => zone.id === 'jongno')
  assert.deepEqual(jongno.stages, ['통과', '통과', '실패', '안 함', '안 함', '안 함', '안 함'])
  assert.equal(jongno.baseline[0], '실패')
  assert.equal(jongno.cells.B1.value, 'street.fences 8.9 / 광주 99.0')
  assert.equal(view.zones.find(zone => zone.id === 'namsan').stages[1], '대기')
  assert.equal(view.failing.length, 2)
})

test('list: landmarks keep their building keys', () => {
  const view = adaptList({ items: landmarks, next: null })
  assert.equal(view.rows.length, 6)
  assert.equal(view.rows[0].buildingKeys[0], 'gis_buildings/111100001999' + '30')
})

test('item: tile and identity come from the latest version, faces without a used photo list the next step', () => {
  const view = adaptItem(item)
  assert.equal(view.tile, '-13_-2')
  assert.equal(view.version, 3)
  assert.deepEqual(view.settings, { facade: { color: '#4a6b7c' } })
  assert.equal(view.mode, 'model')
  assert.deepEqual(view.point, [37.570738, 126.983629])
  assert.equal(view.references[0].src, '/api/admin/buildings/photo/aaaaaaaa-0000-4000-8000-000000000001')
  const faces = view.missing.map(each => each.face)
  assert.ok(!faces.includes('front') && faces.includes('right') && faces.includes('rear'))
  assert.equal(view.missing.find(each => each.face === 'right').nextStep, '4단계')
  assert.equal(view.missing.find(each => each.face === 'rear').nextStep, '1단계 사용자가 준 자료부터 찾기')
  assert.equal(view.records.judgements[0].ok, false)
  assert.match(view.records.compareSrc, /compare\/bbbbbbbb/)
})

test('summary sources: a source that read no rows comes first', () => {
  const view = adaptSummary(summary)
  assert.deepEqual(view.sources.map(row => [row.id, row.rows]), [['register-title', 0], ['vworld', 583085]])
})

test('item facts: each item with the sources it was read from, a rejected value keeps its reason', () => {
  const view = adaptItem(item)
  const height = view.facts.find(line => line.item === '높이')
  assert.equal(height.differs, true)
  assert.deepEqual(height.seen[1], { source: '대장 표제부', value: '132.9', row: '행 90311', rejected: '브이월드와 0.5% 넘게 다름' })
  assert.equal(view.facts.find(line => line.item === '지붕').used, 'flat · concrete')
  assert.ok(!view.facts.some(line => line.item === 'id'))
  assert.equal(adaptItem({ ...item, facts: null }).facts, null)
})

const nameOf = zone => adaptSummary({ landmarks: [{ zone }] }).zones[0].name

test('zone names: all 40 landmark zones and every map region read a Korean name from the data files', () => {
  assert.equal(Object.keys(landmarkZones).length, 40)
  for (const id of new Set([...Object.keys(landmarkZones), ...regions.map(region => region.id)])) {
    assert.match(nameOf(id), /[가-힣]/, id)
    assert.notEqual(nameOf(id), id)
  }
})

test('zone names: a map region title comes before the landmark list title, an unknown zone keeps its ID', () => {
  assert.equal(nameOf('jongno'), '종로·광화문')
  assert.equal(nameOf('seongsu'), '성수')
  assert.equal(nameOf('nowon'), '노원구')
  assert.equal(nameOf('nowhere'), 'nowhere')
})

test('zone names: failing checks, list rows and the item view carry the name, an item without a landmark has none', () => {
  assert.equal(adaptSummary(summary).failing[0].zoneName, '종로·광화문')
  assert.equal(adaptList({ items: landmarks, next: null }).rows[0].zoneName, '종로·광화문')
  assert.equal(adaptItem(item).zoneName, '종로·광화문')
  assert.equal(adaptItem({ ...item, landmark: null }).zoneName, '')
})

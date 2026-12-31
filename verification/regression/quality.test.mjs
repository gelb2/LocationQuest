import assert from 'node:assert/strict'
import test from 'node:test'
import { compareImages, compareFrames } from './quality.mjs'

function image(light, width = 32, height = 32) {
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    const value = light(i % width, Math.floor(i / width))
    data.set([value, value, value, 255], i * 4)
  }
  return { width, height, data }
}

const checker = (x, y) => (x + y) % 2 ? 192 : 64
const base = image(checker)

test('작은 색 차이는 허용하고 경곗값부터 센다. 마지막 행과 열도 포함한다', () => {
  const a = image(checker, 19, 11)
  const b = { ...a, data: Buffer.from(a.data) }
  b.data[0] += 7
  assert.equal(compareImages(a, b).decision, 'pass')
  b.data[b.data.length - 3] += 8
  const result = compareImages(a, b)
  assert.equal(result.decision, 'review')
  assert.equal(result.changedPixels, 1)
  assert.deepEqual(result.bounds, { x: 18, y: 10, width: 1, height: 1 })
  assert.equal(result.regions[0].changedRatio, 1 / 9)
  assert.equal(compareImages(a, b, { pixelThreshold: 9 }).decision, 'pass')
})

test('투명 픽셀의 숨은 색과 화면에서 사라진 불투명 픽셀을 구분한다', () => {
  const a = { width: 2, height: 1, data: [0, 0, 0, 0, 255, 255, 255, 255] }
  const b = { ...a, data: [255, 50, 0, 0, 255, 255, 255, 255] }
  assert.equal(compareImages(a, b).changedPixels, 0)
  b.data[7] = 0
  const result = compareImages(a, b)
  assert.equal(result.decision, 'fail')
  assert.ok(result.reasons.includes('unexpected-transparent'))
  assert.equal(result.changedPixels, 1)
})

test('검정·흰색·평균 밝기의 단색 화면과 원래부터 빈 화면을 구분한다', () => {
  for (const grey of [0, 128, 255]) {
    const flat = image(() => grey)
    const result = compareImages(base, flat)
    assert.equal(result.decision, 'fail')
    assert.ok(result.reasons.includes(grey ? 'unexpected-blank' : 'unexpected-black'))
    assert.equal(compareImages(flat, flat).decision, 'review')
  }
  const dark = compareImages(base, image((x, y) => x + y ? 0 : 255))
  assert.equal(dark.decision, 'review')
  assert.ok(dark.reasons.includes('mostly-dark'))
})

test('밝기 변화와 같은 밝기에서의 세부 손실을 나눈다', () => {
  const dim = compareImages(base, image((x, y) => checker(x, y) / 2))
  assert.ok(dim.reasons.includes('exposure-shift'))
  assert.equal(dim.lostDetail, false)
  const soft = compareImages(base, image((x, y) => 64 + checker(x, y) / 2))
  assert.equal(soft.decision, 'review')
  assert.ok(soft.reasons.includes('detail-loss'))
  assert.ok(Math.abs(soft.detailLoss - .5) < 1e-9)
})

test('한 구역만 흐려져도 해당 위치를 남긴다', () => {
  const result = compareImages(base, image((x, y) => x < 8 && y < 8 ? 128 : checker(x, y)))
  assert.equal(result.lostDetail, false)
  assert.ok(result.reasons.includes('local-detail-loss'))
  assert.equal(result.changedRatio, 1 / 16)
  assert.equal(result.regions.length, 1)
  assert.deepEqual(result.bounds, { x: 0, y: 0, width: 8, height: 8 })
})

test('크기나 바이트가 맞지 않으면 차이를 0으로 채우지 않는다', () => {
  const mismatch = compareImages(base, image(checker, 16, 64))
  assert.equal(mismatch.decision, 'review')
  assert.deepEqual(mismatch.reasons, ['size-mismatch'])
  assert.equal(mismatch.changedPixels, null)
  for (const data of [null, [], [0, -1, 0, 0], Array(4), new Float32Array(4)]) {
    assert.deepEqual(compareImages(base, { width: 1, height: 1, data }).reasons, ['invalid-after-image'])
  }
  assert.throws(() => compareImages(base, base, { pixelThreshold: 0 }), RangeError)
})

const series = (ms, n = 120) => Array(n).fill(ms)
const desktop = { targetFps: 60 }
const mobile = { targetFps: 40 }

test('시간 눈금의 흔들림과 목표 경곗값을 허용한다', () => {
  const gaps = Float64Array.from(series(0), (_, i) => i % 2 ? 16.6 : 16.8)
  const result = compareFrames(series(16.7), gaps, desktop)
  assert.equal(result.decision, 'pass')
  assert.equal(result.after.budgets[60].over, 60)
  assert.equal(result.after.budgets[60].longestRun, 1)
  assert.equal(result.after.budgets[40].over, 0)
  assert.equal(gaps[0], 16.8)
  const rounded = compareFrames(series(16.7), Float32Array.from(series(16.7)), desktop)
  assert.equal(rounded.decision, 'pass')
  assert.equal(rounded.after.budgets[60].over, 0)
  assert.equal(compareFrames(series(25), series(25), mobile).decision, 'pass')
})

test('목표를 지정하지 않은 50fps와 두 기기의 절대 기준을 구분한다', () => {
  const gaps = series(20)
  assert.equal(compareFrames(gaps, gaps, mobile).decision, 'pass')
  assert.equal(compareFrames(gaps, gaps, desktop).decision, 'fail')
  assert.deepEqual(compareFrames(gaps, gaps).reasons, ['target-required'])
  assert.equal(compareFrames(gaps, series(26)).decision, 'fail')
  assert.throws(() => compareFrames(gaps, gaps, { targetFps: 30 }), RangeError)
})

test('단발 지연을 버리지 않고 기록하며 긴 지연 한 건으로 실패시키지 않는다', () => {
  const gaps = series(16)
  gaps[73] = 150
  const result = compareFrames(series(16), gaps, desktop)
  assert.equal(result.decision, 'review')
  assert.ok(result.reasons.includes('temporary-budget-overrun'))
  assert.equal(result.after.stalls, 1)
  assert.equal(result.after.p95, 16)
  assert.equal(result.after.p99, 16)
  assert.equal(result.after.max, 150)
  assert.equal(result.after.budgets[60].sustained.withoutPeakMs, 16)
  assert.ok(Math.abs(result.after.fps - 120000 / (119 * 16 + 150)) < 1e-9)
})

test('정상 평균과 더 긴 단발 지연에 가려진 지속 미달 구간을 찾는다', () => {
  const gaps = [1200, ...series(8, 256), ...series(32, 40), ...series(8, 256)]
  const result = compareFrames(series(8), gaps, mobile)
  assert.ok(result.after.fps > 60)
  assert.equal(result.decision, 'fail')
  assert.equal(result.after.budgets[40].worst.start, 0)
  assert.equal(result.after.budgets[40].sustained.start, 257)
  assert.equal(result.after.budgets[40].longestRun, 40)
})

test('목표 안쪽의 지연 증가는 검토로 남긴다', () => {
  const result = compareFrames(series(8), [...series(8, 100), ...series(15, 20)], desktop)
  assert.equal(result.decision, 'review')
  assert.equal(result.delta.p95, 7)
  assert.equal(result.delta.p50, 0)
  assert.ok(result.reasons.includes('slower-p95'))
})

test('짧거나 빠진 표본, 잘못된 간격을 통과로 처리하지 않는다', () => {
  for (const gaps of [[], series(32, 59), [NaN], [0], [-1], [Infinity], [[10]], null]) {
    assert.equal(compareFrames(series(16), gaps, desktop).decision, 'review')
    assert.equal(compareFrames(gaps, series(32), desktop).decision, 'review')
  }
  const result = compareFrames(series(25, 40), series(26, 40), mobile)
  assert.equal(result.decision, 'fail')
  assert.equal(result.after.budgets[60].worst, null)
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result)
})

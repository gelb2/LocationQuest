// 정본: [프레임 절대 방어선](../../design/RENDERING-STRATEGY-CANON.md#프레임-절대-방어선)
// 같은 구도와 같은 동작의 한 구간씩 비교한다. 호출자가 기기와 촬영 조건을 맞춘다.

function result(metrics, reasons, failed = false) {
  return { decision: failed ? 'fail' : reasons.length ? 'review' : 'pass', reasons, ...metrics }
}

function validImage(image) {
  const { width, height, data } = image ?? {}
  if (!Number.isSafeInteger(width) || width < 1 || !Number.isSafeInteger(height) || height < 1) return false
  const size = width * height * 4
  if (!Number.isSafeInteger(size) || data?.length !== size) return false
  if (data instanceof Uint8Array || data instanceof Uint8ClampedArray) return true
  if (!Array.isArray(data)) return false
  for (const byte of data) if (!Number.isInteger(byte) || byte < 0 || byte > 255) return false
  return true
}

function meter(width) {
  return { row: new Float64Array(width), sum: 0, edges: 0, dark: 0, peak: 0, alpha: 0, blank: true }
}

// 투명한 곳의 숨은 색을 빼고, 가로와 세로의 이웃 픽셀 사이 밝기 차이를 잰다.
function sample(m, data, i, x, y) {
  const a = data[i + 3]
  m.r = data[i] * a / 255
  m.g = data[i + 1] * a / 255
  m.b = data[i + 2] * a / 255
  m.alpha = Math.max(m.alpha, a)
  const peak = Math.max(m.r, m.g, m.b)
  m.peak = Math.max(m.peak, peak)
  if (peak < 8) m.dark++
  if (m.blank) {
    const sameColor = data[i] === data[0] && data[i + 1] === data[1] && data[i + 2] === data[2]
    m.blank = a === data[3] && (a === 0 || sameColor)
  }
  const luma = .2126 * m.r + .7152 * m.g + .0722 * m.b
  m.edge = (x ? Math.abs(luma - m.left) : 0) + (y ? Math.abs(luma - m.row[x]) : 0)
  m.left = m.row[x] = luma
  m.sum += luma
  m.edges += m.edge
}

function imageStats(m, width, height) {
  const pixels = width * height
  return {
    width, height, meanLuma: m.sum / pixels, detail: m.edges / Math.max(1, 2 * pixels - width - height),
    darkRatio: m.dark / pixels, black: m.peak === 0 && m.alpha > 0, transparent: !m.alpha, blank: m.blank,
  }
}

function detailChange(before, after, exposureTolerance, lossThreshold) {
  const exposureDelta = after.meanLuma - before.meanLuma
  const sameExposure = Math.abs(exposureDelta) <= exposureTolerance + 1e-9
  const detailLoss = before.detail ? 1 - after.detail / before.detail : null
  const lostDetail = sameExposure && detailLoss !== null && detailLoss + 1e-9 >= lossThreshold
  return { exposureDelta, sameExposure, detailLoss, lostDetail }
}

/**
 * RGBA8. 채널 차이는 pixelThreshold 이상, 평균 밝기 차이는 exposureTolerance 이하일 때
 * 같은 노출로 보고 이웃 픽셀의 대비 감소율을 lossThreshold와 견준다.
 * 수치 차이는 검토 대상이다. 새로 화면 전체가 사라진 경우만 실패한다.
 */
export function compareImages(before, after, options = {}) {
  const { pixelThreshold = 8, exposureTolerance = 8, lossThreshold = .2 } = options
  if (!Number.isInteger(pixelThreshold) || pixelThreshold < 1 || pixelThreshold > 255 ||
      !Number.isFinite(exposureTolerance) || exposureTolerance < 0 || exposureTolerance > 255 ||
      !(Number.isFinite(lossThreshold) && lossThreshold > 0 && lossThreshold <= 1)) {
    throw new RangeError('Invalid image thresholds')
  }
  const thresholds = { pixelThreshold, exposureTolerance, lossThreshold }
  const reasons = []
  const size = image => validImage(image) ? { width: image.width, height: image.height } : null
  const summary = { thresholds, before: size(before), after: size(after), changedPixels: null,
    changedRatio: null, bounds: null, regions: [] }
  if (!summary.before) reasons.push('invalid-before-image')
  if (!summary.after) reasons.push('invalid-after-image')
  if (reasons.length) return result(summary, reasons)
  const { width, height } = before
  if (after.width !== width || after.height !== height) return result(summary, ['size-mismatch'])

  const a = meter(width), b = meter(width)
  const side = Math.max(8, Math.ceil(Math.max(width, height) / 8))
  const columns = Math.ceil(width / side)
  const cells = Array.from({ length: columns * Math.ceil(height / side) }, (_, index) => {
    const x = (index % columns) * side, y = Math.floor(index / columns) * side
    return { x, y, width: Math.min(side, width - x), height: Math.min(side, height - y),
      changedPixels: 0, lightA: 0, lightB: 0, edgesA: 0, edgesB: 0 }
  })
  let changedPixels = 0, maxDelta = 0, left = width, top = height, right = -1, bottom = -1
  for (let y = 0, i = 0; y < height; y++) {
    const row = Math.floor(y / side) * columns
    for (let x = 0; x < width; x++, i += 4) {
      sample(a, before.data, i, x, y)
      sample(b, after.data, i, x, y)
      const cell = cells[row + Math.floor(x / side)]
      cell.lightA += a.left
      cell.lightB += b.left
      cell.edgesA += a.edge
      cell.edgesB += b.edge
      const delta = Math.max(Math.abs(a.r - b.r), Math.abs(a.g - b.g), Math.abs(a.b - b.b),
        Math.abs(before.data[i + 3] - after.data[i + 3]))
      maxDelta = Math.max(maxDelta, delta)
      if (delta < pixelThreshold) continue
      changedPixels++
      cell.changedPixels++
      left = Math.min(x, left)
      right = Math.max(x, right)
      top = Math.min(y, top)
      bottom = y
    }
  }

  summary.before = imageStats(a, width, height)
  summary.after = imageStats(b, width, height)
  summary.changedPixels = changedPixels
  summary.changedRatio = changedPixels / (width * height)
  summary.maxDelta = maxDelta
  const change = detailChange(summary.before, summary.after, exposureTolerance, lossThreshold)
  if (changedPixels) summary.bounds = { x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
  for (const { lightA, lightB, edgesA, edgesB, ...cell } of cells) {
    if (!cell.changedPixels) continue
    const n = cell.width * cell.height
    const local = detailChange({ meanLuma: lightA / n, detail: edgesA },
      { meanLuma: lightB / n, detail: edgesB }, exposureTolerance, lossThreshold)
    summary.regions.push({ ...cell, changedRatio: cell.changedPixels / n, ...local })
  }
  summary.regions.sort((a, b) => b.changedPixels - a.changedPixels)
  const lost = ['transparent', 'black', 'blank'].find(key => summary.after[key] && !summary.before[key])
  if (lost) reasons.push('unexpected-' + lost)
  if (summary.before.blank) reasons.push('blank-baseline')
  if (changedPixels) {
    if (summary.after.darkRatio >= .95 && summary.before.darkRatio < .95) reasons.push('mostly-dark')
    if (!change.sameExposure) reasons.push('exposure-shift')
    if (change.lostDetail) reasons.push('detail-loss')
    else if (summary.regions.some(cell => cell.lostDetail)) reasons.push('local-detail-loss')
    reasons.push('changed-pixels')
  }
  return result({ ...summary, ...change }, reasons, Boolean(lost && changedPixels))
}

// 16.7ms를 Float32로 저장하면 16.7000007629…가 된다.
const epsilonMs = 1e-6

// 초당 목표 장수만큼 연속해서 본다. 단발 지연과 지속 미달의 시작점이 다를 수 있다.
function budget(values, frames, limitMs) {
  let sum = 0, over = 0, streak = 0, longestRun = 0, worst = null, sustained = null
  for (let i = 0; i < values.length; i++) {
    const ms = values[i]
    if (ms > limitMs + epsilonMs) {
      over++
      longestRun = Math.max(longestRun, ++streak)
    } else streak = 0
    sum += ms
    if (i >= frames) sum -= values[i - frames]
    const start = i + 1 - frames
    if (start < 0) continue
    let peak = 0
    for (let j = start; j <= i; j++) peak = Math.max(peak, values[j])
    const meanMs = sum / frames
    const withoutPeakMs = (sum - peak) / (frames - 1)
    if (!worst || meanMs > worst.meanMs) worst = { start, meanMs, fps: 1000 / meanMs }
    if (!sustained || withoutPeakMs > sustained.withoutPeakMs) sustained = { start, withoutPeakMs }
  }
  return { limitMs, over, longestRun, worst, sustained }
}

function frameStats(values) {
  if (!Array.isArray(values) && !(ArrayBuffer.isView(values) && Number.isInteger(values.length))) return null
  if (!values.length) return { count: 0 }
  let durationMs = 0, stalls = 0
  for (const value of values) {
    if (!Number.isFinite(value) || value <= 0) return null
    durationMs += value
    if (value > 50) stalls++
  }
  if (!Number.isFinite(durationMs) || !Number.isFinite(1000 * values.length / durationMs)) return null
  const sorted = Array.from(values).sort((a, b) => a - b)
  const p = q => sorted[Math.ceil(q * sorted.length) - 1]
  return {
    count: sorted.length, durationMs, fps: 1000 * sorted.length / durationMs, stalls,
    p25: p(.25), p50: p(.5), p75: p(.75), p95: p(.95), p99: p(.99), max: sorted.at(-1),
    budgets: { 40: budget(values, 40, 25), 60: budget(values, 60, 16.7) },
  }
}

/**
 * 한 구간의 프레임 간격(ms). targetFps는 40 또는 60이다. 생략하면 두 기준 사이를 검토로 둔다.
 * 백분위는 올림 순위이며, stalls는 50ms 초과 횟수다. 기기별 CPU·GPU 환산은 별도다.
 */
export function compareFrames(before, after, options = {}) {
  const { targetFps = null } = options
  if (![null, 40, 60].includes(targetFps)) throw new RangeError('Expected targetFps 40 or 60')
  const a = frameStats(before), b = frameStats(after)
  const summary = { targetFps, before: a, after: b, delta: null }
  const reasons = []
  if (!a) reasons.push('invalid-before-intervals')
  if (!b) reasons.push('invalid-after-intervals')
  if (reasons.length) return result(summary, reasons)
  if (!a.count || !b.count) return result(summary, ['insufficient-samples'])
  summary.delta = { fps: b.fps - a.fps, p50: b.p50 - a.p50, p95: b.p95 - a.p95, p99: b.p99 - a.p99 }
  if (Math.min(a.count, b.count) < (targetFps ?? 60)) return result(summary, ['insufficient-samples'])

  const budget = b.budgets[targetFps ?? 40]
  const missed = budget.sustained.withoutPeakMs > budget.limitMs + epsilonMs
  if (missed) reasons.push('sustained-budget-overrun')
  else if (budget.worst.meanMs > budget.limitMs + epsilonMs) reasons.push('temporary-budget-overrun')
  if (!targetFps && !missed && b.budgets[60].worst.meanMs > b.budgets[60].limitMs + epsilonMs) reasons.push('target-required')
  if (b.stalls) reasons.push('stalls-over-50ms')
  // 가운데 절반이 겹치거나 기존 꼬리 폭 안의 변동인 경우에는 지연 증가로 보지 않는다.
  if (b.p25 > a.p75 + .1 + epsilonMs) reasons.push('slower-frames')
  if (summary.delta.p95 > Math.max(.1, a.p95 - a.p50) + epsilonMs) reasons.push('slower-p95')
  return result(summary, reasons, missed)
}

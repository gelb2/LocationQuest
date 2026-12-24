'use client'
import { useState, type KeyboardEvent, type PointerEvent } from 'react'

type Series = { key: string; label: string; tone: 'first' | 'second'; values: number[] }
const width = 460, height = 180, box = { left: 46, right: 10, top: 12, bottom: 26 }
const count = (value: number) => value.toLocaleString('ko-KR')
const short = (day: string) => `${Number(day.slice(5, 7))}.${Number(day.slice(8))}`

/** The next clean number at or above the highest value, so that four equal steps are whole numbers. */
function ceiling(value: number) {
  if (value <= 4) return 4
  const unit = 10 ** Math.floor(Math.log10(value / 4))
  return [1, 2, 2.5, 5, 10].map(step => step * unit * 4).find(top => top >= value && Number.isInteger(top / 4)) ?? value
}

/** Lines over days with one readout for every line at that day. The table under the charts carries the same numbers. */
export function DayChart({ title, days, series }: { title: string; days: string[]; series: Series[] }) {
  const [at, setAt] = useState<number | null>(null)
  const last = days.length - 1, top = ceiling(Math.max(...series.flatMap(line => line.values)))
  const x = (index: number) => box.left + index / Math.max(1, last) * (width - box.left - box.right)
  const y = (value: number) => height - box.bottom - value / top * (height - box.top - box.bottom)
  const every = Math.ceil(days.length / 7)
  function point(event: PointerEvent<SVGSVGElement>) {
    const area = event.currentTarget.getBoundingClientRect()
    const place = (event.clientX - area.left) / area.width * width
    setAt(Math.min(last, Math.max(0, Math.round((place - box.left) / (width - box.left - box.right) * last))))
  }
  function press(event: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (event.key === 'Escape') setAt(null)
    if (!step) return
    event.preventDefault()
    setAt(Math.min(last, Math.max(0, (at ?? last) + step)))
  }
  const read = at === null ? '' : `${days[at]} · ` + series.map(line => `${line.label} ${count(line.values[at])}`).join(' · ')
  return <figure className="visit-chart">
    <figcaption><h3>{title}</h3>
      {series.length > 1 && <ul>{series.map(line => <li key={line.key} data-tone={line.tone}>{line.label}</li>)}</ul>}</figcaption>
    <div className="visit-plot" tabIndex={0} role="group" aria-label={`${title}. 왼쪽·오른쪽 화살표로 날짜를 옮깁니다.`} onKeyDown={press} onBlur={() => setAt(null)}>
      <svg viewBox={`0 0 ${width} ${height}`} aria-hidden="true" onPointerMove={point} onPointerDown={point} onPointerLeave={() => setAt(null)}>
        {[0, 1, 2, 3, 4].map(step => <g key={step}>
          <line className={step ? 'visit-grid' : 'visit-base'} x1={box.left} x2={width - box.right} y1={y(top * step / 4)} y2={y(top * step / 4)} />
          <text x={box.left - 8} y={y(top * step / 4) + 4} textAnchor="end">{count(top * step / 4)}</text>
        </g>)}
        {days.map((day, index) => (last - index) % every === 0 && <text key={day} x={x(index)} y={height - 8} textAnchor={index === last ? 'end' : 'middle'}>{short(day)}</text>)}
        {at !== null && <line className="visit-cross" x1={x(at)} x2={x(at)} y1={box.top} y2={height - box.bottom} />}
        {series.map(line => <g key={line.key} data-tone={line.tone}>
          <polyline points={line.values.map((value, index) => `${x(index)},${y(value)}`).join(' ')} />
          <circle cx={x(at ?? last)} cy={y(line.values[at ?? last])} r="4.5" />
        </g>)}
      </svg>
      {at !== null && <div className="visit-tip" style={x(at) > width / 2 ? { right: `${100 - x(at) / width * 100 + 2}%` } : { left: `${x(at) / width * 100 + 2}%` }}>
        <span>{days[at]}</span>
        {series.map(line => <p key={line.key} data-tone={line.tone}><strong>{count(line.values[at])}</strong> {line.label}</p>)}
      </div>}
      <p className="visit-read" role="status">{read}</p>
    </div>
  </figure>
}

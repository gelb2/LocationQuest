'use client'

import { useRef, type ReactNode } from 'react'
import type { Spot } from './distance'

// Degrees in one picture of public/maps/streets, as db/places/build_streets.py cuts them.
const tile = { latitude: 0.01, longitude: 0.0125 }
const widest = 300, tallest = 300

/** Where a point lies on the map, in pixels from the middle. */
export function streetOffset(point: Spot, middle: Spot, size: number) {
  return { left: (point.longitude - middle.longitude) / tile.longitude * size, top: (middle.latitude - point.latitude) / tile.latitude * size }
}

/** The city's streets around a point, about two metres to a pixel. With `onMove` the map can be dragged and reports the point under its middle. */
export function StreetMap({ at, onMove, label, size = 560, still, children }: {
  at: Spot; onMove?: (spot: Spot) => void; label: string; size?: number; still?: boolean; children?: ReactNode
}) {
  const held = useRef<{ x: number; y: number; at: Spot } | null>(null)
  const x = at.longitude / tile.longitude, y = -at.latitude / tile.latitude
  const tiles = []
  for (let column = Math.floor(x - widest / size); column <= x + widest / size; column++) {
    for (let row = Math.floor(y - tallest / size); row <= y + tallest / size; row++) tiles.push({ column, row })
  }
  const move = (from: Spot, right: number, down: number) => onMove?.({
    latitude: from.latitude + down / size * tile.latitude, longitude: from.longitude - right / size * tile.longitude })
  return <div className={still ? 'streets still' : 'streets'} role={onMove ? 'group' : 'img'} aria-label={label} tabIndex={onMove && 0}
    onPointerDown={event => {
      if (!onMove) return
      event.currentTarget.setPointerCapture(event.pointerId)
      held.current = { x: event.clientX, y: event.clientY, at }
    }}
    onPointerMove={event => held.current && move(held.current.at, event.clientX - held.current.x, event.clientY - held.current.y)}
    onPointerUp={() => { held.current = null }} onPointerCancel={() => { held.current = null }}
    onKeyDown={event => {
      const step = { ArrowLeft: [4, 0], ArrowRight: [-4, 0], ArrowUp: [0, 4], ArrowDown: [0, -4] }[event.key]
      if (!step) return
      event.preventDefault()
      move(at, step[0], step[1])
    }}>
    <div>{tiles.map(({ column, row }) => <img key={column + '_' + row} src={`/maps/streets/${column}_${-row}.svg`} alt="" draggable={false}
      style={{ left: (column - x) * size, top: (row - y) * size, width: size }} />)}{children}</div>
  </div>
}

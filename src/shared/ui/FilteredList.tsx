'use client'

import { useState, type ReactNode } from 'react'

export function FilteredList({ label, rows }: { label: string; rows: { key: string; text: string; row: ReactNode }[] }) {
  const [wanted, setWanted] = useState('')
  const shown = rows.filter(row => row.text.includes(wanted.trim()))
  return <>
    <label className="filter">{label}<input type="search" value={wanted} onChange={event => setWanted(event.target.value)} /></label>
    <ul className="rows filtered" tabIndex={0} aria-label={label + ' 결과'}>{shown.map(row => <li key={row.key}>{row.row}</li>)}</ul>
    {!shown.length && <p role="status">찾는 이름이 없습니다.</p>}
  </>
}

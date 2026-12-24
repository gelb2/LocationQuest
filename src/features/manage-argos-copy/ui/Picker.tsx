'use client'

// 정본: [고르기](../../../../design/UI-CANON.md#고르기). 게임의 game-map/src/pick-list.js 와 같은 키와 접근성 이름을 쓴다.
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'

export type Choice = { value: string; label: string; group?: string }

/** 브라우저의 선택 줄 대신 쓰는 펼침 목록. */
export function Picker({ label, value, choices, onChange, disabled }: {
  label: string; value: string; choices: Choice[]; onChange: (value: string) => void; disabled?: boolean
}) {
  const id = useId(), root = useRef<HTMLDivElement>(null), list = useRef<HTMLDivElement>(null)
  const chosen = choices.findIndex(choice => choice.value === value)
  const [marked, setMarked] = useState(-1)
  const open = marked >= 0

  useEffect(() => {
    if (!open) return
    const close = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setMarked(-1) }
    addEventListener('pointerdown', close, true)
    return () => removeEventListener('pointerdown', close, true)
  }, [open])
  // 펼친 목록 안에서만 민다. 화면은 그대로 둔다.
  useEffect(() => {
    const box = list.current, row = box?.querySelector<HTMLElement>('[data-marked]')
    if (!box || !row) return
    if (row.offsetTop < box.scrollTop) box.scrollTop = row.offsetTop
    else if (row.offsetTop + row.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTop = row.offsetTop + row.offsetHeight - box.clientHeight
  }, [marked])

  function pick(index: number) {
    setMarked(-1)
    if (index !== chosen && choices[index]) onChange(choices[index].value)
  }
  function press(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const last = choices.length - 1, enter = event.key === 'Enter' || event.key === ' '
    const moves: Record<string, number> = { ArrowDown: marked + 1, ArrowUp: marked - 1, Home: 0, End: last, PageDown: marked + 6, PageUp: marked - 6 }
    if (!open) {
      if (!enter && event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
      setMarked(Math.max(0, chosen))
    } else if (event.key === 'Escape') setMarked(-1)
    else if (enter) pick(marked)
    else if (event.key in moves) setMarked(Math.min(last, Math.max(0, moves[event.key])))
    else return
    event.preventDefault()
  }

  return <div className="argos-picker" ref={root}>
    <span id={id + '-label'}>{label}</span>
    <button type="button" role="combobox" id={id + '-now'} aria-haspopup="listbox" aria-expanded={open} aria-controls={id} aria-labelledby={`${id}-label ${id}-now`}
      aria-activedescendant={open ? `${id}-${marked}` : undefined} disabled={disabled} onKeyDown={press} onBlur={() => setMarked(-1)}
      onClick={() => setMarked(open ? -1 : Math.max(0, chosen))}>{choices[chosen]?.label ?? '고르기'}</button>
    <div id={id} role="listbox" aria-labelledby={id + '-label'} hidden={!open} ref={list} onPointerDown={event => event.preventDefault()}>
      {open && choices.map((choice, i) => <div key={choice.value} role="presentation">
        {choice.group && choice.group !== choices[i - 1]?.group && <span className="argos-picker-group">{choice.group}</span>}
        <div id={`${id}-${i}`} role="option" aria-selected={i === chosen} data-marked={i === marked ? '' : undefined}
          onPointerMove={() => { if (i !== marked) setMarked(i) }} onClick={() => pick(i)}>{choice.label}</div>
      </div>)}
    </div>
  </div>
}

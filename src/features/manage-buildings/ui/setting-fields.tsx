'use client'

import { useId, useState, type ReactNode } from 'react'
import { type Settings } from '../contract'

type Path = string[]

/** The value at the path (undefined when absent). */
export function getIn(source: unknown, path: Path): unknown {
  return path.reduce<unknown>((value, key) => value && typeof value === 'object' ? (value as Record<string, unknown>)[key] : undefined, source)
}

/** A copy with the value set at the path; undefined removes the item (and an empty group) so it follows the automatic rule again. */
export function setIn(source: Settings, path: Path, value: unknown): Settings {
  const copy = structuredClone(source) as Record<string, unknown>
  let node = copy
  const parents: Record<string, unknown>[] = [copy]
  for (const key of path.slice(0, -1)) {
    if (!node[key] || typeof node[key] !== 'object') { if (value === undefined) return copy as Settings; node[key] = {} }
    node = node[key] as Record<string, unknown>
    parents.push(node)
  }
  const last = path[path.length - 1]
  if (value === undefined) delete node[last]; else node[last] = value
  for (let i = path.length - 1; i > 0; i--) if (!Object.keys(parents[i]).length) delete parents[i - 1][path[i - 1]]
  return copy as Settings
}

export interface Binding { draft: Settings; effective: Settings; set: (path: Path, value: unknown) => void }

function Auto({ own, onReset }: { own: boolean; onReset: () => void }) {
  return own ? <button type="button" className="bld-auto" onClick={onReset}>자동으로</button> : <span className="bld-auto-tag">자동</span>
}

export function Field({ label, own, onReset, children, hint }: { label: string; own: boolean; onReset: () => void; children: ReactNode; hint?: string }) {
  return <div className="bld-field" data-own={own}>
    <span className="bld-field-label">{label}</span>
    <div className="bld-field-input">{children}</div>
    <Auto own={own} onReset={onReset} />
    {hint && <small>{hint}</small>}
  </div>
}

export function NumberField({ label, bind, path, min, max, step = 1, unit = '', digits }: { label: string; bind: Binding; path: Path; min: number; max: number; step?: number; unit?: string; digits?: number }) {
  const id = useId()
  const own = getIn(bind.draft, path) !== undefined
  const value = Number(getIn(bind.effective, path) ?? min)
  const [text, setText] = useState<string>()
  const shown = text ?? String(digits !== undefined ? Number(value.toFixed(digits)) : value)
  const parsed = Number(shown)
  const bad = text !== undefined && (shown.trim() === '' || !Number.isFinite(parsed) || parsed < min || parsed > max)
  return <Field label={label} own={own} onReset={() => { setText(undefined); bind.set(path, undefined) }} hint={bad ? `${min}에서 ${max} 사이로 적으세요.` : undefined}>
    <input id={id} aria-label={label + ' 슬라이더'} type="range" min={min} max={max} step={step} value={value}
      onChange={event => { setText(undefined); bind.set(path, Number(event.target.value)) }} />
    <input aria-label={label} aria-invalid={bad} className="bld-number" type="number" inputMode="decimal" min={min} max={max} step={step} value={shown}
      onChange={event => { setText(event.target.value); const next = Number(event.target.value); if (event.target.value.trim() !== '' && next >= min && next <= max) bind.set(path, next) }}
      onBlur={() => setText(undefined)} />
    {unit && <span className="bld-unit">{unit}</span>}
  </Field>
}

export function SelectField<T extends string>({ label, bind, path, options, labels }: { label: string; bind: Binding; path: Path; options: readonly T[]; labels: Record<T, string> }) {
  const own = getIn(bind.draft, path) !== undefined
  const value = String(getIn(bind.effective, path) ?? options[0])
  return <Field label={label} own={own} onReset={() => bind.set(path, undefined)}>
    <select aria-label={label} value={value} onChange={event => bind.set(path, event.target.value)}>{options.map(option => <option key={option} value={option}>{labels[option] ?? option}</option>)}</select>
  </Field>
}

const hex = /^#[0-9a-f]{6}$/u
export function ColourField({ label, bind, path }: { label: string; bind: Binding; path: Path }) {
  const own = getIn(bind.draft, path) !== undefined
  const value = String(getIn(bind.effective, path) ?? '#808080')
  const [text, setText] = useState<string>()
  const shown = text ?? value
  const bad = text !== undefined && !hex.test(text)
  return <Field label={label} own={own} onReset={() => { setText(undefined); bind.set(path, undefined) }} hint={bad ? '#과 소문자 여섯 자리로 적으세요. 예: #4a6b7c' : undefined}>
    <input aria-label={label + ' 고르기'} type="color" value={hex.test(value) ? value : '#808080'} onChange={event => { setText(undefined); bind.set(path, event.target.value) }} />
    <input aria-label={label} aria-invalid={bad} className="bld-hex" value={shown} maxLength={7} spellCheck={false}
      onChange={event => { const next = event.target.value.toLowerCase(); setText(next); if (hex.test(next)) bind.set(path, next) }} onBlur={() => setText(undefined)} />
  </Field>
}

export function ToggleField({ label, bind, path }: { label: string; bind: Binding; path: Path }) {
  const own = getIn(bind.draft, path) !== undefined
  return <Field label={label} own={own} onReset={() => bind.set(path, undefined)}>
    <label className="bld-check"><input type="checkbox" checked={Boolean(getIn(bind.effective, path))} onChange={event => bind.set(path, event.target.checked)} /> 켬</label>
  </Field>
}

/** Sill, hood and the others: "auto" or a number from 0 to 1. */
export function TrimField({ label, bind, path }: { label: string; bind: Binding; path: Path }) {
  const own = getIn(bind.draft, path) !== undefined
  const raw = getIn(bind.effective, path)
  const isAuto = raw === undefined || raw === 'auto'
  const value = isAuto ? 0 : Number(raw)
  return <Field label={label} own={own} onReset={() => bind.set(path, undefined)}>
    <label className="bld-check"><input type="checkbox" checked={isAuto} onChange={event => bind.set(path, event.target.checked ? 'auto' : 0.5)} /> 자동</label>
    <input aria-label={label + ' 양'} type="range" min={0} max={1} step={0.05} value={value} disabled={isAuto} onChange={event => bind.set(path, Number(event.target.value))} />
    <output>{isAuto ? '' : Math.round(value * 100) + '%'}</output>
  </Field>
}

export function Group({ title, children, open }: { title: string; children: ReactNode; open?: boolean }) {
  return <details className="bld-group" open={open}><summary>{title}</summary><div className="bld-group-body">{children}</div></details>
}

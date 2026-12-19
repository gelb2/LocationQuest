'use client'

import { useRef, type KeyboardEvent } from 'react'
import { entranceLabel, entranceTypes, faceLabel, faces, finishLabel, finishes, mergeSettings, presetByName, presetLabel, presets, roofMaterialLabel, roofMaterials,
  roofPropLabel, roofProps, roofShapeLabel, roofShapes, trimKeys, trimLabel, windowLabel, windows,
  type Finish, type Level, type Settings, type Sign, type WindowKind } from '../contract'
import { ColourField, Field, Group, NumberField, SelectField, setIn, ToggleField, TrimField, type Binding } from './setting-fields'

/** What the map will draw: the automatic settings, the chosen wall kind's values, then the operator's own items. */
export function effectiveSettings(auto: Settings, draft: Settings): Settings {
  const named = draft.facade?.preset ? presetByName.get(draft.facade.preset) : undefined
  const base = named ? mergeSettings(auto, { facade: { finish: named.finish, window: named.window, color: named.wall, trim: named.trim, frame: named.frame } }) : auto
  return mergeSettings(base, draft)
}

export function makeBinding(auto: Settings, draft: Settings, onChange: (next: Settings) => void): Binding {
  return { draft, effective: effectiveSettings(auto, draft), set: (path, value) => onChange(setIn(draft, path, value)) }
}

function Swatch({ index }: { index: number }) {
  const preset = presets[index]
  const cols = preset.window === 'ribbon' || preset.window === 'curtain' ? 1 : preset.window === 'slit' ? 6 : 3
  const wide = cols === 1
  return <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true">
    <rect width="48" height="48" fill={preset.wall} />
    <rect y="40" width="48" height="8" fill={preset.trim} />
    {Array.from({ length: wide ? 4 : cols * 3 }, (_, i) => wide
      ? <rect key={i} x="3" y={4 + i * 9} width="42" height="5" fill={preset.frame} />
      : <rect key={i} x={4 + (i % cols) * (40 / cols)} y={5 + Math.floor(i / cols) * 11} width={Math.max(3, 40 / cols - 5)} height="7" fill={preset.frame} />)}
  </svg>
}

/** The 50 wall kinds as a radio group: arrow keys move the choice, Home and End go to the ends. */
function PresetGrid({ bind }: { bind: Binding }) {
  const current = String(bind.effective.facade?.preset ?? '')
  const own = bind.draft.facade?.preset !== undefined
  const selected = Math.max(0, presets.findIndex(preset => preset.name === current))
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const choose = (index: number) => {
    const next = { ...bind.draft.facade, preset: presets[index].name } as Record<string, unknown>
    for (const key of ['finish', 'window', 'color', 'trim', 'frame']) delete next[key]
    bind.set(['facade'], next)
    refs.current[index]?.focus()
  }
  function keys(event: KeyboardEvent, index: number) {
    const columns = 5
    const moves: Record<string, number> = { ArrowRight: index + 1, ArrowDown: index + columns, ArrowLeft: index - 1, ArrowUp: index - columns, Home: 0, End: presets.length - 1 }
    if (!(event.key in moves)) return
    event.preventDefault()
    choose(Math.min(presets.length - 1, Math.max(0, moves[event.key])))
  }
  return <div className="bld-preset">
    <div className="bld-field-label" id="bld-preset-label">외벽 50종 · {presetLabel[current] ?? current} <small className="bld-id">{current}</small></div>
    <div role="radiogroup" aria-labelledby="bld-preset-label" className="bld-presets">
      {presets.map((preset, index) => <button key={preset.id} type="button" role="radio" aria-checked={index === selected} aria-label={`${preset.id} ${presetLabel[preset.name] ?? preset.name}`} title={`${preset.id} ${presetLabel[preset.name] ?? preset.name} (${preset.name})`}
        tabIndex={index === selected ? 0 : -1} ref={element => { refs.current[index] = element }} onClick={() => choose(index)} onKeyDown={event => keys(event, index)}><Swatch index={index} /></button>)}
    </div>
    {own && <button type="button" className="bld-auto" onClick={() => bind.set(['facade', 'preset'], undefined)}>외벽을 자동으로</button>}
  </div>
}

function LevelRows({ bind }: { bind: Binding }) {
  const levels = (bind.effective.facade?.levels ?? []) as Level[]
  const own = bind.draft.facade?.levels !== undefined
  const floors = Number(bind.effective.facts?.floors ?? 1)
  const write = (next: Level[]) => bind.set(['facade', 'levels'], next)
  const edit = (index: number, change: Partial<Level>) => write(levels.map((level, i) => i === index ? { ...level, ...change } : level))
  return <Field label="층 구분" own={own} onReset={() => bind.set(['facade', 'levels'], undefined)} hint="층 범위가 겹치면 저장할 수 없습니다.">
    <div className="bld-rows">{levels.map((level, index) => <fieldset key={index} className="bld-row-set"><legend>{index + 1}번 구분</legend>
      <label>시작 층<input type="number" min={1} max={floors} value={level.from} onChange={event => edit(index, { from: Number(event.target.value) })} /></label>
      <label>끝 층<input type="number" min={1} max={floors} value={level.to} onChange={event => edit(index, { to: Number(event.target.value) })} /></label>
      <label>외벽<select value={level.preset ?? ''} onChange={event => edit(index, { preset: event.target.value || undefined })}><option value="">본 외벽</option>{presets.map(preset => <option key={preset.id} value={preset.name}>{preset.id} {presetLabel[preset.name] ?? preset.name}</option>)}</select></label>
      <label>창<select value={level.window ?? ''} onChange={event => edit(index, { window: (event.target.value || undefined) as WindowKind | undefined })}><option value="">본 창</option>{windows.map(window => <option key={window} value={window}>{windowLabel[window]}</option>)}</select></label>
      <button type="button" onClick={() => write(levels.filter((_, i) => i !== index))}>지우기</button></fieldset>)}
      {levels.length < 4 && <button type="button" onClick={() => write([...levels, { from: 1, to: Math.min(2, floors) }])}>층 구분 더하기</button>}</div>
  </Field>
}

function BaseRows({ bind }: { bind: Binding }) {
  const base = bind.effective.facade?.base
  const own = bind.draft.facade?.base !== undefined
  const write = (next: object) => bind.set(['facade', 'base'], next)
  return <Field label="기단" own={own} onReset={() => bind.set(['facade', 'base'], undefined)}>
    <div className="bld-rows"><label className="bld-check"><input type="checkbox" checked={!!base} onChange={event => event.target.checked ? write({ finish: 'stone-rough', heightM: 0.6, color: '#8f897d' }) : bind.set(['facade', 'base'], undefined)} /> 기단 값 정하기</label>
      {base && <fieldset className="bld-row-set"><legend>기단 값</legend>
        <label>마감<select value={base.finish} onChange={event => write({ ...base, finish: event.target.value as Finish })}>{finishes.map(finish => <option key={finish} value={finish}>{finishLabel[finish]}</option>)}</select></label>
        <label>높이 m<input type="number" min={0.2} max={3} step={0.05} value={base.heightM} onChange={event => { const value = Number(event.target.value); if (value >= 0.2 && value <= 3) write({ ...base, heightM: value }) }} /></label>
        <label>색<input type="color" value={base.color} onChange={event => write({ ...base, color: event.target.value })} /></label></fieldset>}</div>
  </Field>
}

function SignRows({ bind }: { bind: Binding }) {
  const signs = (bind.effective.signs ?? []) as Sign[]
  const own = bind.draft.signs !== undefined
  const write = (next: Sign[]) => bind.set(['signs'], next)
  const edit = (index: number, change: Partial<Sign>) => write(signs.map((sign, i) => i === index ? { ...sign, ...change } : sign))
  return <Field label="간판" own={own} onReset={() => bind.set(['signs'], undefined)}>
    <div className="bld-rows">{signs.map((sign, index) => <fieldset key={index} className="bld-row-set"><legend>{index + 1}번 간판</legend>
      <label>글자<input value={sign.text} maxLength={24} onChange={event => edit(index, { text: event.target.value })} aria-invalid={sign.text.length < 1} /></label>
      <label>면<select value={sign.face} onChange={event => edit(index, { face: event.target.value as Sign['face'] })}>{faces.map(face => <option key={face} value={face}>{faceLabel[face]}</option>)}</select></label>
      <label>가로 자리<input type="number" min={0} max={1} step={0.05} value={sign.along} onChange={event => edit(index, { along: Number(event.target.value) })} /></label>
      <label>높이 m<input type="number" min={0} max={Number(bind.effective.facts?.heightM ?? 560)} step={0.5} value={sign.y} onChange={event => edit(index, { y: Number(event.target.value) })} /></label>
      <label>폭 m<input type="number" min={0.2} max={40} step={0.2} value={sign.size[0]} onChange={event => edit(index, { size: [Number(event.target.value), sign.size[1]] })} /></label>
      <label>세로 m<input type="number" min={0.2} max={40} step={0.2} value={sign.size[1]} onChange={event => edit(index, { size: [sign.size[0], Number(event.target.value)] })} /></label>
      <label>글자색<input type="color" value={sign.ink} onChange={event => edit(index, { ink: event.target.value })} /></label>
      <label className="bld-check"><input type="checkbox" checked={sign.vertical} onChange={event => edit(index, { vertical: event.target.checked })} /> 세로쓰기</label>
      <button type="button" onClick={() => write(signs.filter((_, i) => i !== index))}>지우기</button></fieldset>)}
      {signs.length < 6 && <button type="button" onClick={() => write([...signs, { text: '간판', face: 'front', along: 0.5, y: 4, size: [4, 1], ink: '#f4f4f0', board: null, vertical: false }])}>간판 더하기</button>}</div>
  </Field>
}

function PropBoxes({ bind }: { bind: Binding }) {
  const chosen = (bind.effective.roof?.props ?? []) as string[]
  const own = bind.draft.roof?.props !== undefined
  return <Field label="옥상 물건" own={own} onReset={() => bind.set(['roof', 'props'], undefined)} hint="여섯 개까지 고를 수 있습니다.">
    <div className="bld-checks">{roofProps.map(prop => <label key={prop} className="bld-check"><input type="checkbox" checked={chosen.includes(prop)}
      disabled={!chosen.includes(prop) && chosen.length >= 6}
      onChange={event => bind.set(['roof', 'props'], event.target.checked ? [...chosen, prop] : chosen.filter(each => each !== prop))} /> {roofPropLabel[prop]}</label>)}</div>
  </Field>
}

function MoreEntrances({ bind }: { bind: Binding }) {
  const list = (bind.effective.entrance?.more ?? []) as { type: string; wall: number; at: number; steps: number }[]
  const own = bind.draft.entrance?.more !== undefined
  const write = (next: typeof list) => bind.set(['entrance', 'more'], next)
  const edit = (index: number, change: object) => write(list.map((each, i) => i === index ? { ...each, ...change } : each))
  return <Field label="문 더하기" own={own} onReset={() => bind.set(['entrance', 'more'], undefined)}>
    <div className="bld-rows">{list.map((each, index) => <fieldset key={index} className="bld-row-set"><legend>{index + 2}번째 문</legend>
      <label>종류<select value={each.type} onChange={event => edit(index, { type: event.target.value })}>{entranceTypes.map(type => <option key={type} value={type}>{entranceLabel[type]}</option>)}</select></label>
      <label>벽 번호<input type="number" min={0} max={398} value={each.wall} onChange={event => edit(index, { wall: Number(event.target.value) })} /></label>
      <label>자리<input type="number" min={0} max={1} step={0.05} value={each.at} onChange={event => edit(index, { at: Number(event.target.value) })} /></label>
      <label>계단<input type="number" min={0} max={12} value={each.steps} onChange={event => edit(index, { steps: Number(event.target.value) })} /></label>
      <button type="button" onClick={() => write(list.filter((_, i) => i !== index))}>지우기</button></fieldset>)}
      {list.length < 3 && <button type="button" onClick={() => write([...list, { type: 'glass', wall: 0, at: 0.5, steps: 0 }])}>문 더하기</button>}</div>
  </Field>
}

/** Every adjustable item of 13.2's 조절 칸. Changing one calls bind.set, which the editor sends to the map at once. */
export function SettingControls({ bind }: { bind: Binding }) {
  const trims = trimKeys.map(key => <TrimField key={key} label={trimLabel[key]} bind={bind} path={['trims', key]} />)
  return <div className="bld-controls">
    <Group title="외벽" open>
      <PresetGrid bind={bind} />
      <SelectField label="마감" bind={bind} path={['facade', 'finish']} options={finishes} labels={finishLabel} />
      <ColourField label="벽 색" bind={bind} path={['facade', 'color']} />
      <ColourField label="테 색" bind={bind} path={['facade', 'trim']} />
      <NumberField label="밝기 차" bind={bind} path={['facade', 'tone']} min={0} max={15} unit="단계" />
      <NumberField label="정면 방위" bind={bind} path={['facade', 'front']} min={0} max={359} unit="°" />
      <SelectField label="뒷면 창" bind={bind} path={['facade', 'rear']} options={['same', 'blank']} labels={{ same: '정면과 같게', blank: '창 없이' }} />
    </Group>
    <Group title="창문">
      <SelectField label="창 종류" bind={bind} path={['facade', 'window']} options={windows} labels={windowLabel} />
      <ColourField label="창틀 색" bind={bind} path={['facade', 'frame']} />
      <NumberField label="창 간격 배율" bind={bind} path={['facade', 'bay']} min={0.5} max={2} step={0.05} digits={2} />
    </Group>
    <Group title="문">
      <SelectField label="문 종류" bind={bind} path={['entrance', 'type']} options={entranceTypes} labels={entranceLabel} />
      <NumberField label="벽 번호" bind={bind} path={['entrance', 'wall']} min={0} max={398} />
      <NumberField label="벽 위 자리" bind={bind} path={['entrance', 'at']} min={0} max={1} step={0.05} digits={2} />
      <NumberField label="계단 수" bind={bind} path={['entrance', 'steps']} min={0} max={12} unit="단" />
      <ToggleField label="캐노피" bind={bind} path={['entrance', 'canopy']} />
      <MoreEntrances bind={bind} />
      <SelectField label="공통 현관" bind={bind} path={['civic']} options={['auto', 'none']} labels={{ auto: '시설 종류대로', none: '붙이지 않음' }} />
    </Group>
    <Group title="지붕">
      <SelectField label="모양" bind={bind} path={['roof', 'shape']} options={roofShapes} labels={roofShapeLabel} />
      <SelectField label="재료" bind={bind} path={['roof', 'material']} options={roofMaterials} labels={roofMaterialLabel} />
      <ColourField label="지붕 색" bind={bind} path={['roof', 'color']} />
      <NumberField label="용마루 방향" bind={bind} path={['roof', 'axis']} min={0} max={179} unit="°" />
      <NumberField label="파라펫 높이" bind={bind} path={['roof', 'parapetM']} min={0} max={3} step={0.1} digits={1} unit="m" />
      <PropBoxes bind={bind} />
    </Group>
    <Group title="장식">
      {trims}
      <ToggleField label="코니스" bind={bind} path={['trims', 'cornice']} />
      <ToggleField label="발코니" bind={bind} path={['trims', 'balcony']} />
      <NumberField label="기둥 수" bind={bind} path={['trims', 'columns']} min={0} max={24} />
    </Group>
    <Group title="간판"><SignRows bind={bind} /></Group>
    <Group title="1층과 기단"><BaseRows bind={bind} /><LevelRows bind={bind} /></Group>
    <Group title="마모와 때">
      <NumberField label="마모" bind={bind} path={['facade', 'wear']} min={0} max={1} step={1 / 15} digits={2} />
      <NumberField label="때" bind={bind} path={['facade', 'dirt']} min={0} max={1} step={1 / 15} digits={2} />
    </Group>
    <Group title="높이와 층수">
      <NumberField label="층수" bind={bind} path={['facts', 'floors']} min={1} max={130} unit="층" />
      <NumberField label="벽 끝 높이" bind={bind} path={['facts', 'heightM']} min={2.2} max={560} step={0.1} digits={2} unit="m" />
      <NumberField label="지붕 솟음" bind={bind} path={['facts', 'roofRiseM']} min={0} max={30} step={0.5} digits={1} unit="m" />
    </Group>
  </div>
}

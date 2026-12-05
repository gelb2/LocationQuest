'use client'

import { useEffect, useRef, useState } from 'react'
import type { Spot } from '@/entities/quest/distance'
import { ButtonLink } from '@/shared/ui/ButtonLink'
import { InstallButton } from '@/shared/ui/InstallButton'
import { checkMap, deviceLine } from '../map-frames'
import { checkBrowser, checkCamera, checkInstalled, checkLocation, checkPhoto, checkStorage, checkVibration, type Finding } from './checks'
import { answers, gameSteps, summary, type Tried } from './game-steps'

const looks = { 정상: 'state approved', 문제: 'state failed', 참고: 'state' }
/** The results wait in the browser while the person tries the game, so they are still here on coming back. */
const store = 'lq-check'
type Saved = { findings: Finding[]; head: string[]; tried: Partial<Record<string, Tried>> }

/** One tap runs every automatic check, then the person tries the game and marks each step. `version` is when this build was made. */
export function PhoneCheck({ spots, version }: { spots: (Spot & { name: string })[]; version: string }) {
  const video = useRef<HTMLVideoElement>(null), map = useRef<HTMLIFrameElement>(null)
  const [step, setStep] = useState('')
  const [saved, setSaved] = useState<Saved>({ findings: [], head: [], tried: {} })
  const [picture, setPicture] = useState('')
  const [message, setMessage] = useState('')
  const { findings, head, tried } = saved
  const done = head.length > 0

  useEffect(() => {
    try {
      const kept = JSON.parse(localStorage.getItem(store) ?? 'null') as Saved | null
      if (kept?.head) setSaved(kept)
    } catch { /* Nothing was kept, or a private window refuses. */ }
  }, [])

  function keep(change: (last: Saved) => Saved) {
    setSaved(last => {
      const next = change(last)
      try {
        localStorage.setItem(store, JSON.stringify(next))
      } catch { /* The results stay on this page. */ }
      return next
    })
  }

  async function run() {
    const found = [checkBrowser(), checkVibration()]
    const show = () => setSaved(last => ({ ...last, findings: [...found], head: [] }))
    const add = (finding: Finding) => {
      found.push(finding)
      show()
    }
    setMessage('')
    show()
    setStep('카메라')
    const { finding, photo } = await checkCamera(video.current!)
    add(finding)
    URL.revokeObjectURL(picture)
    setPicture(photo ? URL.createObjectURL(photo) : '')
    setStep('사진 저장')
    add(await checkPhoto(photo))
    setStep('위치')
    add(await checkLocation(spots))
    setStep('3D 지도')
    for (const finding of await checkMap(map.current!, spots)) add(finding)
    map.current!.src = 'about:blank'
    add(await checkStorage())
    add(checkInstalled())
    setStep('')
    const line = [new Date().toLocaleString('ko-KR') + ' · 앱 ' + version, await deviceLine(), navigator.userAgent]
    keep(last => ({ ...last, findings: found, head: line }))
  }

  const report = () => [summary(navigator.userAgent, findings, tried), ...head.slice(0, 2),
    ...findings.map(({ name, result, found: seen, next }) => [result, name, seen].join(' · ') + (next ? ' → ' + next : '')), head[2]].join('\n')

  async function copy() {
    try {
      await navigator.clipboard.writeText(report())
      setMessage('결과를 복사했습니다.')
    } catch {
      setMessage('복사하지 못했습니다. 아래 글을 눌러 직접 복사하세요.')
    }
  }

  const problems = findings.filter(item => item.result === '문제').length + gameSteps.filter(item => tried[item.name] === '안 됨').length
  return <>
    <h2>자동 점검</h2>
    <p>카메라, 사진 전송, 위치, 3D 지도를 차례로 확인합니다. 권한을 물으면 허용하세요. 3D 지도가 화면을 덮는 동안 기다리면 끝납니다. 찍은 사진은 검사한 뒤 바로 지우고 미션과 점수에 남지 않습니다.</p>
    {done ? <button type="button" className="secondary wide" onClick={run}>다시 점검</button>
      : <button type="button" className="wide" disabled={step !== ''} onClick={run}>{step ? step + ' 확인 중' : '점검 시작'}</button>}
    <div className="capture">
      <video ref={video} hidden={step !== '카메라'} muted playsInline />
      {/* The whole screen, as the map is when a mission opens it. A touch would end the flight being timed. */}
      <iframe ref={map} title="3D 지도" style={{ display: step === '3D 지도' ? 'block' : 'none', position: 'fixed', inset: 0, width: '100%', height: '100%', border: 0, zIndex: 50, pointerEvents: 'none' }} />
    </div>
    {findings.map(({ name, result, found, next }) => <div key={name}>
      <p className={looks[result]}>{result === '문제' && '문제 · '}{name} · {found}</p>
      {next && <p>{next}</p>}
    </div>)}
    {done && picture && <div className="capture"><img src={picture} alt="점검에서 찍은 사진" /></div>}
    {done && <InstallButton />}

    <h2>게임에서 해 보기</h2>
    <p>위에서부터 해 보고 결과를 고르세요. 여기서 받은 미션과 낸 사진은 내 기록에 남습니다. 끝나면 ‘내 기록’의 ‘휴대폰 점검’으로 돌아옵니다.</p>
    <ButtonLink secondary href="/">게임 열기</ButtonLink>
    <ol className="tries">{gameSteps.map(item => <li key={item.name}>
      <fieldset>
        <legend>{item.name}</legend>
        <p>{item.how}</p>
        <div>{answers(item).map(answer => <label key={answer}>
          <input type="radio" name={item.name} checked={tried[item.name] === answer} onChange={() => keep(last => ({ ...last, tried: { ...last.tried, [item.name]: answer } }))} />{answer}
        </label>)}</div>
      </fieldset>
    </li>)}</ol>

    <h2>{done ? problems ? `결과 · 문제 ${problems}개` : '결과 · 문제 없음' : '결과'}</h2>
    {done ? <>
      <p className="order">{summary(navigator.userAgent, findings, tried)}</p>
      <button type="button" className="wide" onClick={copy}>결과 복사</button>
      {message && <p role="status">{message}</p>}
      {message.startsWith('복사하지') && <textarea readOnly rows={12} value={report()} style={{ width: '100%' }} onFocus={event => event.target.select()} />}
      <p>복사한 글을 운영자에게 보내세요. 첫 줄이 요약입니다.</p>
    </> : <p>자동 점검을 마치면 보낼 결과가 여기에 나옵니다.</p>}
  </>
}

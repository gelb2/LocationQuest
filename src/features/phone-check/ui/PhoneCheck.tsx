'use client'

import { useRef, useState } from 'react'
import type { Spot } from '@/entities/quest/distance'
import { InstallButton } from '@/shared/ui/InstallButton'
import { checkMap, deviceLine } from '../map-frames'
import { checkBrowser, checkCamera, checkInstalled, checkLocation, checkPhoto, checkStorage, checkVibration, type Finding } from './checks'

const looks = { 정상: 'state approved', 문제: 'state failed', 참고: 'state' }

/** One tap runs every check. `version` is when this build was made. */
export function PhoneCheck({ spots, version }: { spots: (Spot & { name: string })[]; version: string }) {
  const video = useRef<HTMLVideoElement>(null), map = useRef<HTMLIFrameElement>(null)
  const [step, setStep] = useState('')
  const [findings, setFindings] = useState<Finding[]>([])
  const [picture, setPicture] = useState('')
  const [report, setReport] = useState('')
  const [message, setMessage] = useState('')

  async function run() {
    const found = [checkBrowser(), checkVibration()]
    const add = (finding: Finding) => {
      found.push(finding)
      setFindings([...found])
    }
    setReport('')
    setMessage('')
    setFindings([...found])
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
    setReport(['LocationQuest 휴대폰 점검', new Date().toLocaleString('ko-KR') + ' · 앱 ' + version, await deviceLine(),
      ...found.map(({ name, result, found: seen, next }) => [result, name, seen].join(' · ') + (next ? ' → ' + next : '')), navigator.userAgent].join('\n'))
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(report)
      setMessage('결과를 복사했습니다.')
    } catch {
      setMessage('복사하지 못했습니다. 아래 글을 눌러 직접 복사하세요.')
    }
  }

  const problems = findings.filter(item => item.result === '문제').length
  return <>
    {report ? <>
      <h2>{problems ? `문제 ${problems}개` : '문제 없음'}</h2>
      <div className="pair">
        <button type="button" onClick={copy}>결과 복사</button>
        <button type="button" className="secondary" onClick={run}>다시 점검</button>
      </div>
      {message && <p role="status">{message}</p>}
      {message.startsWith('복사하지') && <textarea readOnly rows={12} value={report} style={{ width: '100%' }} onFocus={event => event.target.select()} />}
    </> : <button type="button" className="wide" disabled={step !== ''} onClick={run}>{step ? step + ' 확인 중' : '점검 시작'}</button>}
    <div className="capture">
      <video ref={video} hidden={step !== '카메라'} muted playsInline />
      {/* The whole screen, as the map is when a mission opens it. A touch would end the flight being timed. */}
      <iframe ref={map} title="3D 지도" style={{ display: step === '3D 지도' ? 'block' : 'none', position: 'fixed', inset: 0, width: '100%', height: '100%', border: 0, zIndex: 50, pointerEvents: 'none' }} />
    </div>
    {findings.map(({ name, result, found, next }) => <div key={name}>
      <p className={looks[result]}>{result === '문제' && '문제 · '}{name} · {found}</p>
      {next && <p>{next}</p>}
    </div>)}
    {report && <InstallButton />}
    {report && picture && <div className="capture"><img src={picture} alt="점검에서 찍은 사진" /></div>}
  </>
}

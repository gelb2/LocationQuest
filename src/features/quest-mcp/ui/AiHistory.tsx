'use client'
// 정본: [AI 사용 기록](../../../../USER-LLM-CANON.md#ai-사용-기록)
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { requestProblem } from '@/shared/ui/request-problem'
import { within } from '@/shared/ui/within'
import { Say, useSay, When } from '@/shared/ui/Say'

type Props = { turns: number; calls: number; last: string | null; recent: { at: string; question: string }[]; time?: boolean }

/** The participant's AI chat questions and AI tool calls kept by the server, and deleting them all. */
export function AiHistory({ turns, calls, last, recent, time }: Props) {
  const router = useRouter()
  const say = useSay()
  const [step, setStep] = useState<'idle' | 'asking' | 'busy'>('idle')
  const [message, setMessage] = useState('')
  const count = turns + calls

  async function forget() {
    setStep('busy')
    setMessage('')
    try {
      const response = await fetch('/api/me/ai-history', { method: 'DELETE', signal: within(15) })
      setMessage(response.ok ? 'AI 사용 기록을 지웠습니다.' : 'AI 사용 기록을 지우지 못했습니다. 다시 누르세요.')
      if (response.ok) router.refresh()
    } catch (error) {
      setMessage(requestProblem(error))
    } finally {
      setStep('idle')
    }
  }

  return <section className="ai-history" aria-labelledby="ai-history">
    <h2 id="ai-history"><Say text="AI 사용 기록" /></h2>
    {count ? <>
      <p><Say text="AI 채팅 질문 {TURNS}개, AI 도구 호출 {CALLS}번" values={{ TURNS: turns, CALLS: calls }} />{last && <> · <Say text="마지막 {DATE}" values={{ DATE: <When iso={last} time={time} /> }} /></>}. <Say text="90일 뒤 자동으로 지웁니다." /></p>
      {recent.length > 0 && <ul>{recent.map((item, index) => <li key={index}><When iso={item.at} time={time} /> · {item.question}</li>)}</ul>}
      {step === 'asking'
        ? <p className="links"><span><Say text="AI 사용 기록 {N}건을 지웁니다. 지운 기록은 되살릴 수 없습니다." values={{ N: count }} /></span>
          <button type="button" onClick={forget}><Say text="지우기" /></button>
          <button type="button" className="secondary" onClick={() => setStep('idle')}><Say text="취소" /></button></p>
        : <button type="button" className="secondary wide" disabled={step === 'busy'} onClick={() => setStep('asking')}>
          <Say text={step === 'busy' ? '지우는 중' : 'AI 사용 기록 지우기'} /></button>}
    </> : <p><Say text="남은 AI 사용 기록이 없습니다. AI 채팅의 질문과 답, AI 앱과 채팅이 부른 도구는 90일 동안 보관합니다." /></p>}
    {message && <p role="status">{say(message)}</p>}
  </section>
}

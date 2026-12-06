'use client'
// 정본: [AI 사용 기록](../../../../USER-LLM-CANON.md#ai-사용-기록)
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { requestProblem } from '@/shared/ui/request-problem'
import { within } from '@/shared/ui/within'

type Props = { turns: number; calls: number; last: string | null; recent: { at: string; question: string }[] }

/** The participant's AI chat questions and AI tool calls kept by the server, and deleting them all. */
export function AiHistory({ turns, calls, last, recent }: Props) {
  const router = useRouter()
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
    <h2 id="ai-history">AI 사용 기록</h2>
    {count ? <>
      <p>AI 채팅 질문 {turns.toLocaleString('ko-KR')}개, AI 도구 호출 {calls.toLocaleString('ko-KR')}번{last && ` · 마지막 ${last}`}. 90일 뒤 자동으로 지웁니다.</p>
      {recent.length > 0 && <ul>{recent.map((item, index) => <li key={index}>{item.at} · {item.question}</li>)}</ul>}
      {step === 'asking'
        ? <p className="links"><span>AI 사용 기록 {count.toLocaleString('ko-KR')}건을 지웁니다. 지운 기록은 되살릴 수 없습니다.</span>
          <button type="button" onClick={forget}>지우기</button>
          <button type="button" className="secondary" onClick={() => setStep('idle')}>취소</button></p>
        : <button type="button" className="secondary wide" disabled={step === 'busy'} onClick={() => setStep('asking')}>
          {step === 'busy' ? '지우는 중' : 'AI 사용 기록 지우기'}</button>}
    </> : <p>남은 AI 사용 기록이 없습니다. AI 채팅의 질문과 답, AI 앱과 채팅이 부른 도구는 90일 동안 보관합니다.</p>}
    {message && <p role="status">{message}</p>}
  </section>
}

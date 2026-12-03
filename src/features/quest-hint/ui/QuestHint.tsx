'use client'

import { useRef, useState, type FormEvent } from 'react'
import { guidePrompt } from '../model/guide-prompt'

const providerError: Record<string, string> = {
  GUIDE_KEY_REQUIRED: 'OpenRouter API 키를 입력해 주세요.',
  GUIDE_KEY_INVALID: '추론에 사용할 수 있는 OpenRouter API 키를 확인해 주세요.',
  GUIDE_KEY_LIMIT: 'OpenRouter에서 이 키의 지출 한도를 설정해 주세요.',
  GUIDE_CREDIT: 'OpenRouter의 키 한도와 계정 잔액을 확인해 주세요.',
  GUIDE_BUSY: 'OpenRouter 요청이 많습니다. 잠시 뒤 다시 시도할 수 있습니다.',
  GUIDE_QUEST_CLOSED: '진행 중인 미션의 안내만 요청할 수 있습니다.',
  GUIDE_INPUT_LENGTH: '이 미션은 지시를 복사해 내 AI에서 물어볼 수 있습니다.',
}
const unavailable = 'AI 안내를 불러오지 못했습니다. 화면의 미션 지시를 확인해 주세요.'

export function QuestHint({ issueId, action, directGuide }: { issueId: string, action: string, directGuide: boolean }) {
  const prompt = guidePrompt(action)
  const promptField = useRef<HTMLTextAreaElement>(null)
  const keyField = useRef<HTMLInputElement>(null)
  const inFlight = useRef(false)
  const [copyStatus, setCopyStatus] = useState('')
  const [status, setStatus] = useState('')
  const [pending, setPending] = useState(false)
  const [explanation, setExplanation] = useState('')

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(prompt)
      setCopyStatus('복사했습니다. 쓰고 있는 AI에 붙여넣으세요.')
    } catch {
      promptField.current?.focus()
      promptField.current?.select()
      setCopyStatus('선택한 내용을 복사해 주세요.')
    }
  }

  async function requestGuide(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (inFlight.current) return
    const field = keyField.current
    if (!field) return
    const key = field.value.trim()
    field.value = ''
    inFlight.current = true
    setPending(true)
    setStatus('AI 안내를 기다리는 중입니다.')
    setExplanation('')
    try {
      const response = await fetch('/api/quests/' + issueId + '/hint', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + key },
      })
      const result = await response.json()
      if (!response.ok) {
        setStatus(providerError[result.code] || unavailable)
      } else {
        setExplanation(result.explanation)
        setStatus('AI 안내를 받았습니다.')
      }
    } catch {
      setStatus(unavailable)
    } finally {
      inFlight.current = false
      setPending(false)
    }
  }

  return <details className="quest-hint">
    <summary>내 AI에 물어보기</summary>
    <label htmlFor="guide-prompt">내 AI에 보낼 문구</label>
    <textarea id="guide-prompt" ref={promptField} readOnly value={prompt} rows={5} />
    <button type="button" onClick={copyPrompt}>문구 복사</button>
    <div role="status">{copyStatus}</div>
    {directGuide && <form method="post" action={'/api/quests/' + issueId + '/hint'} onSubmit={requestGuide}>
      <p id="guide-cost">직접 요청하면 내 OpenRouter 계정의 크레딧을 사용합니다.</p>
      <label htmlFor="guide-key">OpenRouter API 키</label>
      <input id="guide-key" ref={keyField} type="password" autoComplete="off" spellCheck={false} maxLength={169}
        required aria-describedby="guide-cost" />
      <button type="submit" disabled={pending}>AI 안내 받기</button>
      <div role="status">{status}</div>
      {explanation && <p>{explanation}</p>}
    </form>}
  </details>
}

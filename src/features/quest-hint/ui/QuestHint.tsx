'use client'

import { useEffect, useRef, useState } from 'react'
import { guidePrompt } from '../model/guide-prompt'

const providerError: Record<string, string> = {
  GUIDE_NOT_CONNECTED: 'OpenRouter 연결에서 돌아왔습니다. 필요하면 다시 요청하세요.',
  GUIDE_KEY_INVALID: 'OpenRouter가 이 연결을 승인하지 않았습니다.',
  GUIDE_KEY_LIMIT: 'OpenRouter의 한도와 만료 기본값을 유지한 뒤 다시 승인해 주세요.',
  GUIDE_CREDIT: 'OpenRouter의 키 한도와 계정 잔액을 확인해 주세요.',
  GUIDE_BUSY: 'OpenRouter 요청이 많습니다. 잠시 뒤 다시 시도할 수 있습니다.',
  GUIDE_QUEST_CLOSED: '진행 중인 미션의 안내만 요청할 수 있습니다.',
  GUIDE_INPUT_LENGTH: '이 미션은 지시를 복사해 내 AI에서 물어볼 수 있습니다.',
}
const unavailable = 'AI 안내를 불러오지 못했습니다. 화면의 미션 지시를 확인해 주세요.'

export function QuestHint({ issueId, action, directGuide, returning }: {
  issueId: string; action: string; directGuide: boolean; returning: boolean;
}) {
  const prompt = guidePrompt(action)
  const promptField = useRef<HTMLTextAreaElement>(null)
  const resultRequested = useRef(false)
  const [copyStatus, setCopyStatus] = useState('')
  const [status, setStatus] = useState('')
  const [explanation, setExplanation] = useState('')
  const endpoint = '/api/quests/' + issueId + '/hint'

  useEffect(() => {
    if (!returning || !directGuide || resultRequested.current) return
    resultRequested.current = true
    fetch(endpoint + '?result=1', { cache: 'no-store' }).then(async response => {
      const result = await response.json()
      if (!response.ok) setStatus(providerError[result.code] || unavailable)
      else setExplanation(result.explanation)
    }).catch(() => setStatus(unavailable))
  }, [returning, directGuide, endpoint])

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

  return <details className="quest-hint" open={returning || undefined}>
    <summary>내 AI에 물어보기</summary>
    <label htmlFor="guide-prompt">내 AI에 보낼 문구</label>
    <textarea id="guide-prompt" ref={promptField} readOnly value={prompt} rows={5} />
    <button type="button" onClick={copyPrompt}>문구 복사</button>
    <div role="status">{copyStatus}</div>
    {directGuide && <form method="post" action={endpoint}>
      <p id="guide-cost">OpenRouter에서 승인하면 내 계정의 크레딧을 사용합니다.</p>
      <button type="submit" aria-describedby="guide-cost">OpenRouter로 안내 받기</button>
    </form>}
    <div role="status">{status || explanation}</div>
  </details>
}

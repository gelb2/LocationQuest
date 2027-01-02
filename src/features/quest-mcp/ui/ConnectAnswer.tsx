'use client'
import { useState } from 'react'
import { requestProblem, serverError } from '@/shared/ui/request-problem'
import { within } from '@/shared/ui/within'
import { scopeNames, signupFirst } from './scopes'
import { Say, useSay } from '@/shared/ui/Say'

/** Permissions the participant may leave out. Reading is what every connection does. */
const optional = ['quest:join', 'course:personal', 'quest:play']

/**
 * What the app asked for, with joining and personal courses switched on, then connect or refuse. Either way the AI app gets its answer
 * at the address it registered. [연결 화면과 내 기록](../../../../USER-LLM-CANON.md#연결-화면과-내-기록)
 */
export function ConnectAnswer({ query, scopes }: { query: string; scopes: string[] }) {
  const say = useSay()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [kept, setKept] = useState(scopes.filter(scope => optional.includes(scope)))

  async function answer(allow: boolean) {
    setBusy(true)
    setMessage('')
    try {
      const response = await fetch('/api/oauth/consent', { method: 'POST', signal: within(15), headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, allow, scopes: kept }) })
      const result = await response.json().catch(() => ({})) as { redirect?: string; code?: string }
      if (!response.ok || !result.redirect) throw Object.assign(new Error(), { status: response.status, code: result.code })
      setMessage('AI 앱으로 돌아갑니다.')
      window.location.assign(result.redirect)
    } catch (error) {
      const { status, code } = error as { status?: number; code?: string }
      // The operator resource needs the operator site's sign-in and an editorial role.
      setMessage(status === 401 ? '로그인이 끝났습니다. 다시 로그인한 뒤 연결하세요.'
        : code === 'OPERATOR_AUTH_REQUIRED' ? '운영 로그인을 다시 한 뒤 연결하세요.'
        : code === 'SIGNUP_REQUIRED' ? signupFirst
        : code === 'QUEST_OPERATOR_REQUIRED' ? '이 계정은 운영 연결을 할 수 없습니다. 편집자나 게시자 역할을 받은 뒤 다시 연결하세요.'
        : status ? (status >= 500 ? serverError : '연결 요청을 확인하지 못했습니다. AI 앱에서 다시 연결하세요.') : requestProblem(error))
      setBusy(false)
    }
  }

  return <div className="connect-answer">
    <fieldset className="connect-scopes">
      <legend><Say text="허락하는 일" /></legend>
      <ul>{scopes.map(scope => <li key={scope}><label>{optional.includes(scope)
        ? <input type="checkbox" checked={kept.includes(scope)} disabled={busy}
          onChange={event => setKept(event.target.checked ? [...kept, scope] : kept.filter(one => one !== scope))} />
        : <input type="checkbox" checked disabled readOnly />}<Say text={scopeNames[scope] ?? scope} /></label></li>)}</ul>
    </fieldset>
    <button type="button" className="wide" disabled={busy} onClick={() => answer(true)}><Say text="연결하기" /></button>
    <button type="button" className="secondary wide" disabled={busy} onClick={() => answer(false)}><Say text="거절" /></button>
    {message && <p role="status">{say(message)}</p>}
  </div>
}

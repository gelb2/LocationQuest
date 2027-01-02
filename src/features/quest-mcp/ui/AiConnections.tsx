'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from '@/shared/ui/Link'
import { requestProblem } from '@/shared/ui/request-problem'
import { within } from '@/shared/ui/within'
import { scopeList } from './scopes'
import { Say, useSay, When } from '@/shared/ui/Say'

type Connection = { id: string; client: string; scope: string; since: string }

/** The AI apps connected to this record, what each may do, and ending one. Its tokens stop on their next call. */
export function AiConnections({ connections }: { connections: Connection[] }) {
  const router = useRouter()
  const say = useSay()
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState<{ text: string; client?: string }>()

  async function end(item: Connection) {
    setBusy(item.id)
    setMessage(undefined)
    try {
      const response = await fetch('/api/me/ai-connections?id=' + item.id, { method: 'DELETE', signal: within(15) })
      setMessage(response.ok ? { text: '{CLIENT} 연결을 끊었습니다.', client: item.client } : { text: '연결을 끊지 못했습니다. 다시 누르세요.' })
      if (response.ok) router.refresh()
    } catch (error) {
      setMessage({ text: requestProblem(error) })
    } finally {
      setBusy('')
    }
  }

  return <section className="ai-connections" aria-labelledby="ai-connections">
    <h2 id="ai-connections"><Say text="AI 연결" /></h2>
    {connections.length ? <ul className="connections">{connections.map(item => <li key={item.id}>
      <div><strong>{item.client}</strong>{scopeList(item.scope).map(name => <span key={name}><Say text={name} /></span>)}<span><Say text="{DATE} 연결" values={{ DATE: <When iso={item.since} /> }} /></span></div>
      <button type="button" className="secondary" disabled={!!busy} onClick={() => end(item)}><Say text={busy === item.id ? '끊는 중' : '끊기'} /></button>
    </li>)}</ul> : <p><Say text="연결한 AI 앱이 없습니다." /></p>}
    {message && <p role="status">{say(message.text, { CLIENT: message.client ?? '' })}</p>}
    <p className="links"><Link href="/account/ai"><Say text="Claude·ChatGPT에 연결하는 방법" /></Link></p>
  </section>
}

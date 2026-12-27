'use client'
// 정본: [연결 안내](../../../../USER-LLM-CANON.md#연결-안내) · 안내: [참가자 AI 연결 안내](../../../../AI-CONNECT-GUIDE.md)
import { useEffect, useState, useSyncExternalStore } from 'react'
import { usePathname } from 'next/navigation'
import { ButtonLink } from '@/shared/ui/ButtonLink'

/**
 * Claude's connectors page opens in the Claude app where it is installed. Anthropic documents no link that fills in the connector
 * address (support.claude.com, custom connectors, read 2026-12-07), so the button copies the address on the way there. ChatGPT adds
 * a custom MCP server on chatgpt.com in a browser only (help.openai.com 12584461, read 2026-12-07).
 */
const claudeConnectors = 'https://claude.ai/customize/connectors'
const examples = ['곤지암 쪽 1시간 코스 찾아줘', '경안천 한 바퀴 참가해 줘', '내 진행 중인 미션 알려줘']

const phone = () => /iPhone|iPad|Android/u.test(navigator.userAgent)

/** The same guide on the first screen, the AI chat and the AI connection page: both apps' buttons, steps and what to ask. */
export function AiApps({ address }: { address: string }) {
  const path = usePathname()
  const [told, setTold] = useState<{ app: 'claude' | 'chatgpt'; text: string }>()
  const [nickname, setNickname] = useState<string | null>()
  const onPhone = useSyncExternalStore(() => () => undefined, phone, () => false)
  useEffect(() => {
    let live = true
    fetch('/api/me/name', { cache: 'no-store' }).then(answer => answer.ok ? answer.json() : {})
      .then(({ nickname }: { nickname?: string | null }) => live && setNickname(nickname ?? null), () => undefined)
    return () => { live = false }
  }, [])
  const copy = (app: 'claude' | 'chatgpt') => navigator.clipboard.writeText(address).then(
    () => setTold({ app, text: '주소를 복사했습니다.' + (app === 'claude' ? ' Claude에서 붙여 넣으세요.' : '') }),
    () => setTold({ app, text: '주소를 복사하지 못했습니다. 연결 주소를 길게 눌러 복사하세요: ' + address }))
  const say = (app: 'claude' | 'chatgpt') => told?.app === app && <p role="status">{told.text}</p>
  return <section className="ai-apps" aria-labelledby="ai-apps">
    <h2 id="ai-apps">Claude 앱·ChatGPT 앱에서 쓰기</h2>
    <p>LocationQuest를 연결하면 대화로 코스를 찾고 참가합니다. 연결할 때 게임 닉네임으로 로그인합니다.</p>
    {nickname === null && <ButtonLink href={'/signup?next=' + encodeURIComponent(path ?? '/')} secondary>먼저 회원가입</ButtonLink>}
    <div className="ai-app-pair">
      <div>
        <h3>Claude</h3>
        <a className="button wide" href={claudeConnectors} target="_blank" rel="noopener noreferrer" onClick={() => void copy('claude')}>Claude에 연결</a>
        {say('claude')}
        <ol>
          <li><b>Claude에 연결</b>을 누르면 주소가 복사되고 claude.ai의 <b>Customize</b> → <b>Connectors</b>가 열립니다.</li>
          <li><b>Add custom connector</b>를 누르고 주소를 붙여 넣은 뒤 <b>Add</b>를 누릅니다.</li>
          <li>LocationQuest 화면에서 게임 닉네임으로 로그인합니다.</li>
          <li><b>연결하기</b>를 누릅니다.</li>
        </ol>
      </div>
      <div>
        <h3>ChatGPT</h3>
        {onPhone ? <button type="button" className="secondary wide" onClick={() => void copy('chatgpt')}>주소 복사</button>
          : <a className="button secondary wide" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer" onClick={() => void copy('chatgpt')}>ChatGPT에 연결</a>}
        {say('chatgpt')}
        <ol>
          <li>컴퓨터의 chatgpt.com에서 <b>Plugins</b>를 엽니다. 휴대폰 앱에서는 연결을 추가할 수 없습니다.</li>
          <li><b>+</b> → <b>Add custom MCP server</b>를 누르고 이름에 LocationQuest, <b>Connection</b>에 주소를 넣은 뒤 인증은 OAuth를 고릅니다.</li>
          <li><b>I understand and want to continue</b>를 고르고 <b>Create as a plugin</b>을 누릅니다.</li>
          <li>LocationQuest 화면에서 게임 닉네임으로 로그인하고 <b>연결하기</b>를 누릅니다.</li>
        </ol>
        <p className="fine">요금제마다 쓰기 기능이 다릅니다. Pro 요금제는 읽기만 되어 코스 참가를 쓸 수 없습니다.</p>
      </div>
    </div>
    <h3>연결한 뒤 이렇게 물어봅니다</h3>
    <ul className="ai-examples">{examples.map(text => <li key={text}>{text}</li>)}</ul>
  </section>
}

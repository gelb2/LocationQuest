'use client'
// 정본: [연결 안내](../../../../USER-LLM-CANON.md#연결-안내)
import { useState, useSyncExternalStore } from 'react'

/**
 * Claude's connectors page opens in the Claude app where it is installed. Anthropic documents no link that fills in the connector
 * address (support.claude.com, custom connectors, read 2026-12-07), so the button copies the address on the way there.
 */
const claudeConnectors = 'https://claude.ai/customize/connectors'

const phone = () => /iPhone|iPad|Android/u.test(navigator.userAgent)

export function ConnectButtons({ address }: { address: string }) {
  const [told, setTold] = useState<{ app: 'claude' | 'chatgpt'; text: string }>()
  const onPhone = useSyncExternalStore(() => () => undefined, phone, () => false)
  const copy = (app: 'claude' | 'chatgpt') => navigator.clipboard.writeText(address).then(
    () => setTold({ app, text: '주소를 복사했습니다.' + (app === 'claude' ? ' Claude에서 붙여 넣으세요.' : '') }),
    () => setTold({ app, text: '주소를 복사하지 못했습니다. 아래 연결 주소를 길게 눌러 복사하세요.' }))
  const say = (app: 'claude' | 'chatgpt') => told?.app === app && <p role="status">{told.text}</p>
  return <>
    <h2>Claude</h2>
    <a className="button wide" href={claudeConnectors} target="_blank" rel="noopener noreferrer" onClick={() => void copy('claude')}>Claude에 연결</a>
    {say('claude')}
    <ol className="steps">
      <li><b>+ Add</b> → <b>Add custom connector</b></li>
      <li>주소 칸에 붙여 넣고 <b>Continue</b></li>
      <li><b>Add</b></li>
      <li>LocationQuest 화면에서 게임 닉네임으로 로그인</li>
      <li><b>연결하기</b></li>
    </ol>
    <h2>ChatGPT</h2>
    {onPhone ? <>
      <p>휴대폰 ChatGPT에서는 사용자 지정 연결을 추가할 수 없습니다. 컴퓨터의 chatgpt.com에서 한 번 추가하면 휴대폰 ChatGPT에서도 씁니다.</p>
      <button type="button" className="secondary wide" onClick={() => void copy('chatgpt')}>주소 복사</button>
    </> : <a className="button secondary wide" href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer" onClick={() => void copy('chatgpt')}>ChatGPT에 연결</a>}
    {say('chatgpt')}
  </>
}

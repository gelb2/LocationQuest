'use client'
// 정본: [연결 안내](../../../../USER-LLM-CANON.md#연결-안내) · [서비스 화면](../../../../design/UI-CANON.md#서비스-화면)
import { useState } from 'react'
import { LineIcon } from '@/shared/ui/LineIcon'
import { Say, useSay } from '@/shared/ui/Say'

const claudeConnectors = 'https://claude.ai/customize/connectors'
const asks = ['경안천 근처로 한 시간짜리 개인 코스 만들어 줘', '내 개인 코스 보여 줘', '곤지암역 가까운 장소 찾아 줘']

/**
 * How to connect while the game is paused: the address, the two apps' steps and what to ask. Connecting makes the account, so there
 * is no sign-in step. [서비스 화면](../../../../design/UI-CANON.md#서비스-화면)
 */
export function AiGuide({ address }: { address: string }) {
  const say = useSay()
  const [told, setTold] = useState('')
  const copy = () => navigator.clipboard.writeText(address).then(() => setTold('주소를 복사했습니다.'),
    () => setTold('주소를 복사하지 못했습니다. 주소를 길게 눌러 복사하세요.'))
  return <section className="s-ai" aria-labelledby="s-ai">
    <h2 id="s-ai"><Say text="Claude·ChatGPT에서 개인 코스 만들기" /></h2>
    <p><Say text="AI 앱에 LocationQuest를 연결하면 대화로 장소를 찾고 나만 보는 코스를 만듭니다. 처음 연결할 때 기록이 새로 생기고, 회원가입은 없습니다." /></p>
    <div className="s-address">
      <code>{address}</code>
      <button type="button" className="s-button quiet" onClick={() => void copy()}><LineIcon name="copy" /><Say text="주소 복사" /></button>
    </div>
    <p role="status" className="s-told">{told && say(told)}</p>
    <div className="s-steps">
      <div>
        <h3>Claude</h3>
        <ol>
          <li><Say text="claude.ai의 {A} → {B}에서 {C}를 누릅니다." values={{ A: <b>Customize</b>, B: <b>Connectors</b>, C: <b>Add custom connector</b> }} /></li>
          <li><Say text="주소를 붙여 넣고 {A}를 누릅니다." values={{ A: <b>Add</b> }} /></li>
          <li><Say text="LocationQuest 화면이 열리면 {A}를 누릅니다." values={{ A: <b><Say text="연결하기" /></b> }} /></li>
        </ol>
        <a className="s-button" href={claudeConnectors} target="_blank" rel="noopener noreferrer" onClick={() => void copy()}><Say text="Claude 커넥터 열기" /><LineIcon name="arrow" /></a>
      </div>
      <div>
        <h3>ChatGPT</h3>
        <ol>
          <li><Say text="컴퓨터의 chatgpt.com에서 {A} → {B} → {C}를 누릅니다. 휴대폰 앱에서는 추가할 수 없습니다." values={{ A: <b>Plugins</b>, B: <b>+</b>, C: <b>Add custom MCP server</b> }} /></li>
          <li><Say text="이름에 LocationQuest, {A}에 주소를 넣고 인증은 OAuth를 고릅니다." values={{ A: <b>Connection</b> }} /></li>
          <li><Say text="LocationQuest 화면이 열리면 {A}를 누릅니다." values={{ A: <b><Say text="연결하기" /></b> }} /></li>
        </ol>
        <p className="s-fine"><Say text="Pro 요금제는 읽기만 되어 개인 코스를 만들 수 없습니다." /></p>
      </div>
    </div>
    <h3><Say text="연결한 뒤 이렇게 물어봅니다" /></h3>
    <ul className="s-asks">{asks.map(text => <li key={text}><Say text={text} /></li>)}</ul>
  </section>
}

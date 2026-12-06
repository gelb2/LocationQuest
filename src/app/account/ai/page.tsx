import Link from '@/shared/ui/Link'
import { connection } from 'next/server'
import { accountProfile } from '@/entities/account/web.server'
import { ConnectButtons, CopyAddress, scopeNames } from '@/features/quest-mcp'
import { mcpConfig } from '@/features/quest-mcp/web.server'
import { readActor } from '@/shared/server/auth'
import { ButtonLink } from '@/shared/ui/ButtonLink'

export const metadata = { title: 'AI 앱에 연결하기', robots: { index: false } }

/**
 * How a participant adds LocationQuest to Claude or ChatGPT. While MCP is off it says so and shows no address.
 * [연결 안내](../../../../USER-LLM-CANON.md#연결-안내) · [참가자 AI 연결 안내](../../../../AI-CONNECT-GUIDE.md)
 */
export default async function AiGuide() {
  // Per request, so MCP turned on after the build shows here at once.
  await connection()
  const config = mcpConfig()
  if (!config) return <section className="sheet ai-guide">
    <h1>AI 앱에 연결하기</h1>
    <p role="status">AI 연결은 준비 중입니다.</p>
    <p className="back"><Link href="/account">내 기록</Link></p>
  </section>
  const actor = await readActor()
  const signedUp = !!actor && !!(await accountProfile(actor.accountId))?.nickname
  return <section className="sheet ai-guide">
    <h1>AI 앱에 연결하기</h1>
    <p>Claude나 ChatGPT에 LocationQuest를 연결하면 대화로 코스를 찾고 참가하며, 공개 장소로 나만 보는 코스를 만듭니다. 미션 수락과 사진 제출은 게임에서 합니다.</p>
    {!signedUp && <>
      <p>연결 화면에서 게임 닉네임으로 로그인하므로 먼저 회원가입하세요.</p>
      <ButtonLink href="/signup?next=%2Faccount%2Fai">먼저 회원가입</ButtonLink>
    </>}
    <ConnectButtons address={config.resource} />
    <details><summary>컴퓨터의 chatgpt.com에서 추가하는 순서</summary>
      <ol>
        <li>chatgpt.com의 <b>Plugins</b>를 엽니다.</li>
        <li><b>+</b> → <b>Add custom MCP server</b>를 누릅니다.</li>
        <li>이름에 LocationQuest, <b>Connection</b>에 연결 주소를 넣고 인증은 OAuth를 고릅니다.</li>
        <li><b>I understand and want to continue</b>를 고르고 <b>Create as a plugin</b>을 누른 뒤 설치합니다.</li>
        <li>LocationQuest 연결 화면이 열리면 게임 닉네임으로 로그인하고 <b>연결하기</b>를 누릅니다.</li>
        <li>대화창에 @를 쓰고 LocationQuest를 고릅니다.</li>
      </ol>
    </details>
    <h2>연결 주소</h2>
    <CopyAddress address={config.resource} />
    <p>끝에 /를 붙이지 않고 그대로 넣습니다.</p>
    <h2>알아 둘 것</h2>
    <ul>
      <li>대화는 내 Claude·ChatGPT 요금제로 처리됩니다. LocationQuest 서버는 AI를 부르지 않고 코스·미션 자료만 돌려줍니다.</li>
      <li>Claude 무료 요금제는 사용자 지정 커넥터를 1개까지 추가합니다. Team·Enterprise 요금제는 조직 소유자가 먼저 추가해야 합니다. 추가한 커넥터는 Claude 휴대폰 앱에서도 씁니다. 대화창 왼쪽 아래 <b>+</b> → <b>Connectors</b>에서 LocationQuest를 켭니다.</li>
      <li>ChatGPT Business·Enterprise·Edu 워크스페이스는 관리자가 허용해야 추가할 수 있습니다. Pro 요금제는 읽기만 되어 코스 참가와 개인 코스 만들기는 쓸 수 없습니다.</li>
    </ul>
    <h2>AI가 하는 일</h2>
    <ul>
      <li>{scopeNames['quest:read']}, 원하는 시간 안에 코스가 끝나는지 계산</li>
      <li>{scopeNames['quest:join']} · 연결할 때 허락한 경우. 미션은 받지 않습니다.</li>
      <li>{scopeNames['course:personal']} · 연결할 때 허락한 경우. 하루 3개까지</li>
    </ul>
    <h2>게임에서만 하는 일</h2>
    <p>미션 수락, 사진 찍기와 제출, 장소 건너뛰기는 게임에서 합니다. LocationQuest는 AI에 내 위치와 사진을 보내지 않습니다.</p>
    <h2>연결 끊기</h2>
    <p><Link href="/account#ai-connections">내 기록</Link>의 AI 연결에서 <b>끊기</b>를 누르면 그 앱은 다음 요청부터 내 기록을 읽지 못합니다. 30일 동안 쓰지 않은 연결도 끝납니다. AI 앱에 남은 커넥터는 그 앱에서 지웁니다. Claude는 <b>Customize</b> → <b>Connectors</b>에서 커넥터의 메뉴 → <b>Remove</b>입니다.</p>
  </section>
}

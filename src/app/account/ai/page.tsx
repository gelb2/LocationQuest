import Link from '@/shared/ui/Link'
import { connection } from 'next/server'
import { AiApps, AiGuide as ServiceGuide, CopyAddress, scopeNames } from '@/features/quest-mcp'
import { mcpConfig } from '@/features/quest-mcp/web.server'
import { fullGame } from '@/shared/service'
import { Say, SayTitle } from '@/shared/ui/Say'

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
    <SayTitle text="AI 앱에 연결하기" />
    <h1><Say text="AI 앱에 연결하기" /></h1>
    <p role="status"><Say text="AI 연결은 준비 중입니다." /></p>
    <p className="back"><Link href="/account"><Say text="내 기록" /></Link></p>
  </section>
  // While the game is paused an AI app makes personal courses only (src/shared/service.ts).
  if (!fullGame()) return <div className="s-page">
    <SayTitle text="AI 앱에 연결하기" />
    <h1><Say text="AI 앱에 연결하기" /></h1>
    <ServiceGuide address={config.resource} />
    <h2><Say text="알아 둘 것" /></h2>
    <ul>
      <li><Say text="대화는 내 Claude·ChatGPT 요금제로 처리됩니다. LocationQuest 서버는 AI를 부르지 않고 장소·코스 자료만 돌려줍니다." /></li>
      <li><Say text="Claude 무료 요금제는 사용자 지정 커넥터를 1개까지 추가합니다. Team·Enterprise 요금제는 조직 소유자가 먼저 추가해야 합니다." /></li>
      <li><Say text="ChatGPT Business·Enterprise·Edu 워크스페이스는 관리자가 허용해야 추가할 수 있습니다." /></li>
    </ul>
    <h2><Say text="연결 끊기" /></h2>
    <p><Say text="{COURSES}의 AI 연결에서 {END}를 누르면 그 앱은 다음 요청부터 내 기록을 읽지 못합니다. 30일 동안 쓰지 않은 연결도 끝납니다." values={{ COURSES: <Link href="/account"><Say text="내 코스" /></Link>, END: <b><Say text="끊기" /></b> }} /></p>
  </div>
  return <section className="sheet ai-guide">
    <h1>AI 앱에 연결하기</h1>
    <p>Claude나 ChatGPT에 LocationQuest를 연결하면 대화로 코스를 찾고 참가하며, 공개 장소로 나만 보는 코스를 만들고, 허락하면 미션 수락과 사진 제출도 합니다.</p>
    <AiApps address={config.resource} />
    <h2>연결 주소</h2>
    <CopyAddress address={config.resource} />
    <p>끝에 /를 붙이지 않고 그대로 넣습니다.</p>
    <h2>알아 둘 것</h2>
    <ul>
      <li>AI 앱으로 연결하면 대화는 내 Claude·ChatGPT 요금제로 처리됩니다. 이때 LocationQuest 서버는 AI를 부르지 않고 코스·미션 자료만 돌려줍니다.</li>
      <li>Claude 무료 요금제는 사용자 지정 커넥터를 1개까지 추가합니다. Team·Enterprise 요금제는 조직 소유자가 먼저 추가해야 합니다. 추가한 커넥터는 Claude 휴대폰 앱에서도 씁니다. 대화창 왼쪽 아래 <b>+</b> → <b>Connectors</b>에서 LocationQuest를 켭니다.</li>
      <li>ChatGPT Business·Enterprise·Edu 워크스페이스는 관리자가 허용해야 추가할 수 있습니다. Pro 요금제는 읽기만 되어 코스 참가와 개인 코스 만들기는 쓸 수 없습니다.</li>
    </ul>
    <h2>AI가 하는 일</h2>
    <ul>
      <li>{scopeNames['quest:read']}, 원하는 시간 안에 코스가 끝나는지 계산</li>
      <li>{scopeNames['quest:join']} · 연결할 때 허락한 경우. 참가만 하고 미션은 받지 않습니다.</li>
      <li>{scopeNames['course:personal']} · 연결할 때 허락한 경우. 하루 3개까지</li>
      <li>{scopeNames['quest:play']} · 연결할 때 허락한 경우. AI 앱으로 받은 미션은 위치 미확인 수락으로 표시되고, AI 앱으로 낸 사진은 운영자가 확인합니다.</li>
    </ul>
    <h2>게임에서만 하는 일</h2>
    <p>장소 건너뛰기는 게임에서 합니다. 위치 확인과 촬영 지점 15m 안 사진의 자동 승인은 게임 카메라로 찍을 때만 합니다. LocationQuest는 AI에 내 위치와 사진을 보내지 않습니다.</p>
    <h2>연결 끊기</h2>
    <p><Link href="/account#ai-connections">내 기록</Link>의 AI 연결에서 <b>끊기</b>를 누르면 그 앱은 다음 요청부터 내 기록을 읽지 못합니다. 30일 동안 쓰지 않은 연결도 끝납니다. AI 앱에 남은 커넥터는 그 앱에서 지웁니다. Claude는 <b>Customize</b> → <b>Connectors</b>에서 커넥터의 메뉴 → <b>Remove</b>입니다.</p>
  </section>
}

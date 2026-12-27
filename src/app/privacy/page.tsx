import Link from '@/shared/ui/Link'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import youtube from '../../../game-mode/src/ui/youtube-account.json'
import { engineOn } from '@/features/quest-mcp/server/chat-engine-list'
import { mcpConfig } from '@/features/quest-mcp/web.server'
import { legalDraft, serviceProvider } from '@/shared/server/provider'
import { webSignInConfig } from '@/shared/server/web-session/config'

// 정본: [개인정보와 위치정보](../../../PRIVACY-CANON.md) · 안내: [처리방침 초안](../../../PRIVACY-TERMS-DRAFT.md)
export async function generateMetadata(): Promise<Metadata> {
  await connection()
  return { title: '개인정보 처리방침', description: 'LocationQuest가 저장하는 정보와 보관 기간, 지우는 방법입니다.', ...!serviceProvider() && { robots: { index: false } } }
}

export default async function Privacy() {
  await connection()
  const provider = serviceProvider() ?? legalDraft()
  if (!provider) notFound()
  const ai = !!mcpConfig(), engine = engineOn()
  return <article className="sheet">
    <h1>개인정보 처리방침</h1>
    {!serviceProvider() && <p className="draft" role="note">법률 검토 전 초안입니다. 사업자 정보를 넣고 LOCATIONQUEST_LEGAL_PAGES=on으로 켜기 전에는 운영 주소에서 열리지 않습니다.</p>}
    <p>{provider.name}의 LocationQuest에 {provider.date}부터 적용합니다. 이름, 전화번호, 이메일은 받지 않습니다.</p>
    <h2>저장하는 정보와 보관 기간</h2>
    <ul>
      <li><strong>미션 참가</strong> · 서버가 만든 계정 번호, 참가한 날, 받은 미션, 사진을 낸 시각, 판정과 점수. 계정을 지울 때까지 보관합니다.</li>
      <li><strong>친구와 겨루기</strong> · 겨루기 주소로 함께 참가한 사람의 계정 번호. 계정을 지울 때까지 보관합니다.</li>
      <li><strong>다른 기기에서 이어 하기</strong> · 직접 정한 닉네임, 원래 값을 알 수 없게 바꾼 비밀번호와 복구코드. 계정을 지울 때까지 보관합니다.</li>
      {webSignInConfig() && <li><strong>SNS 연동</strong> · SNS가 알려 준 계정 번호. 계정을 지울 때까지 보관합니다.</li>}
      <li><strong>사진 확인</strong> · 낸 사진. 사진이나 계정을 지울 때까지 보관합니다. 같은 파일인지 확인하는 값은 지운 뒤에도 남습니다. 휴대폰 점검에서 찍은 사진은 검사한 뒤 바로 지웁니다.</li>
      <li><strong>촬영 지점 확인</strong> · 촬영 지점까지 거리와 위치 오차 30일, 확인한 시각 6개월. 위치 확인에 동의한 사람의 정보만 저장합니다.</li>
      {ai && <li><strong>AI 앱 연결</strong> · 연결한 앱의 이름과 돌아갈 주소, 허락한 일, 연결하고 끊은 시각. 연결에 쓰는 열쇠는 원래 값을 알 수 없게 바꿔 저장하고 1시간(갱신용은 30일) 뒤 쓸 수 없습니다. AI 앱 안에서 나눈 대화는 받지 않습니다.</li>}
      {ai && <li><strong>AI 앱의 도구 호출</strong> · 연결한 앱이 부른 도구 이름, 넘긴 조건, 결과, 앱 이름과 시각. 연결 오류를 찾고 도구를 고치는 데 씁니다. 90일 뒤 지웁니다.</li>}
      <li><strong>AI 채팅</strong> · AI 채팅에 입력한 질문과 AI의 답, AI가 부른 도구와 넘긴 조건, 띄운 카드, 누른 단추와 카드의 결과, 시각. 답이 맞는지와 오류를 확인하고 채팅을 고치는 데 씁니다. 90일 뒤 지웁니다. 로그인하지 않고 쓴 채팅은 누구의 것인지 저장하지 않습니다.</li>
      {ai && <li><strong>AI로 만든 내 코스</strong> · 고른 장소와 순서, 만든 앱의 이름. 계정을 지우면 코스를 지웁니다.</li>}
      <li><strong>장소 제보</strong> · 장소 이름, 입구 위치와 설명. 계정을 지워도 장소 정보로 남습니다.</li>
      <li><strong>로그인</strong> · 로그인을 유지하는 쿠키 한 개. 마지막으로 미션을 받은 날부터 90일 동안 씁니다. 브라우저에서 쿠키를 막으면 참가할 수 없습니다.</li>
      <li><strong>과도한 요청 차단</strong> · 원래 값을 알 수 없게 바꾼 접속 주소. 쓰는 기간(최대 1시간)이 끝나면 다음 보관 정리 때 지웁니다.</li>
      <li><strong>방문 통계</strong> · 브라우저가 만든 무작위 번호를 원래 값을 알 수 없게 바꾼 값, 날짜, 지도를 연 횟수와 들어간 모드, 기기 종류, 유입 갈래, 국가. 계정과 연결하지 않고 90일 뒤 지웁니다.</li>
      <li><strong>오류 확인</strong> · 오류 종류, 화면 이름, 브라우저 종류, 앱 판본과 시각. 누구의 것인지 저장하지 않고 30일 뒤 지웁니다.{ai && ' 거절하거나 실패한 AI 도구 호출은 도구 이름, 사유, 앱과 시각만 1년 보관합니다.'}</li>
      <li><strong>접속 기록</strong> · 접속 시각, 연 화면, 접속 주소와 브라우저 종류. Vercel이 요금제에 따라 1시간에서 30일까지 보관합니다.</li>
      <li><strong>운영자</strong> · 운영 화면을 연 계정, 화면, 접속 주소와 시각, 운영 로그인 실패. 1년 뒤 지웁니다.</li>
    </ul>
    <p>AI 사용 기록에는 위치 좌표를 저장하지 않습니다. 위치 확인은 동의를 받습니다. 요청 차단, 접속 기록, AI 사용 기록은 서비스를 안전하게 운영하고 고치는 데 쓰고(「개인정보 보호법」 제15조 제1항 제6호), 나머지는 미션을 제공하는 데 씁니다(같은 항 제4호).</p>
    {youtube.clientId && <>
      <h2>유튜브 계정 연결</h2>
      <p>음악 플레이어에서 Google 계정을 연결하면 YouTube API 서비스로 내 재생목록과 좋아요 표시한 영상을 읽습니다(읽기 전용). 접근 토큰은 열어 둔 화면에만 두고 서버로 보내지 않습니다. 고른 목록의 이름과 영상 번호는 이 기기에 30일 동안 저장하고, 플레이어의 연결 끊기를 누르면 바로 지웁니다(주소로 직접 더한 목록의 주소는 남습니다). 화면을 새로 연 뒤에는 연결 끊기가 저장한 것만 지우므로 권한은 <a href="https://myaccount.google.com/permissions">Google 계정의 권한 관리</a>에서 거둡니다. Google의 처리는 <a href="https://policies.google.com/privacy">Google 개인정보처리방침</a>을 따릅니다.</p>
    </>}
    <h2>지우는 방법</h2>
    <p><Link href="/account/data">저장된 내 정보</Link>에서 동의를 거두거나 계정을 지우고, <Link href="/account">내 기록</Link>에서 사진을 지웁니다.{ai && ' AI 앱 연결은 내 기록의 AI 연결에서 끊습니다.'} AI 채팅과 도구 호출 기록은 내 기록의 AI 사용 기록에서 지웁니다. 지운 정보는 되살릴 수 없고 복구용 이력과 백업에서는 30일 안에 사라집니다.</p>
    <h2>공개하거나 맡기는 정보</h2>
    <p>순위에는 닉네임이나 가린 이름, 찾은 장소 수를 표시합니다. 겨루기 주소로 함께 참가한 사람에게는 걸린 시간도 표시합니다.{ai && ' AI 앱을 연결하면 그 앱이 물을 때 허락한 범위에서 누구나 참가하는 코스, 참가한 코스의 찾은 수·건너뛴 수·남은 수, 지금 미션의 장소와 제한 시간을 그 앱에 보냅니다. 그 뒤의 처리는 앱을 운영하는 회사의 처리방침을 따릅니다.'} 그 밖에는 다른 회사에 정보를 제공하지 않습니다.</p>
    <p>정보를 보관하는 서버는 싱가포르에 있습니다.{engine && ' AI 채팅의 질문과 앞선 대화는 답을 만들려고 미국의 Anthropic에 보냅니다.'} 계약을 이행하려고 맡긴 일이며(「개인정보 보호법」 제28조의8 제1항 제3호), 이용할 때마다 암호화한 통신으로 보내고 위에 적은 기간까지 보관합니다. 원하지 않으면 계정을 지우세요. 그 뒤에는 미션에 참가할 수 없습니다.</p>
    <ul>
      <li><strong>Vercel Inc.</strong> · 웹 서버와 사진 보관. 접속 기록은 미국 등 Vercel이 운영하는 나라에서도 처리합니다. privacy@vercel.com</li>
      <li><strong>Databricks, Inc.</strong> · 데이터베이스(Neon) 보관. privacy@databricks.com</li>
      {engine && <li><strong>Anthropic, PBC</strong> · AI 채팅의 답 만들기. 질문과 앞선 대화를 미국으로 보냅니다. Anthropic은 받은 내용을 30일 안에 지웁니다(정책 위반 확인이나 법이 요구하는 경우는 제외). privacy@anthropic.com</li>}
    </ul>
    <h2>사진 판정</h2>
    <p>촬영 지점 15m 안에서 찍은 사진은 서버가 승인하고 나머지는 운영자가 확인합니다. 판정에 이의가 있으면 아래 연락처로 다시 확인을 요청하세요.</p>
    <h2>보호 조치</h2>
    <p>사진은 본인과 심사자만 엽니다. 운영자는 참가자와 따로 있는 운영자 계정으로 로그인하고 맡은 일에 필요한 정보만 봅니다.</p>
    <h2>만 14세 미만</h2>
    <p>만 14세 미만의 위치는 받지 않습니다. 법정대리인은 아래 연락처로 아동의 정보를 확인하거나 지워 달라고 요청할 수 있습니다.</p>
    <h2>문의</h2>
    <p>개인정보 보호책임자와 위치정보관리책임자 · {provider.officer}<br />{provider.phone} · {provider.email}<br />{provider.address}</p>
    <p>개인정보 분쟁조정위원회 1833-6972 · 개인정보침해 신고센터 118</p>
    <p className="back"><Link href="/location-terms">위치기반서비스 이용약관</Link></p>
  </article>
}

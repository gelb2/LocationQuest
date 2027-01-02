import Link from '@/shared/ui/Link'
import { accountProfile } from '@/entities/account/web.server'
import { courseSpot } from '@/entities/quest/course'
import { cityMap, courseRegions } from '@/entities/quest/course-notes'
import { album } from '@/entities/quest/journey.server'
import { FoundPhoto } from '@/entities/quest/place-still'
import { courseFinished, questStateLabel } from '@/entities/quest/contract'
import { cityPlace, Fog } from '@/entities/quest/fog'
import { RecordCard } from '@/entities/quest/record'
import { PersonalMark, personalNote } from '@/entities/quest/personal-mark'
import { claimedPoints, participantCourses, participantQuests, participantRecord, personalCourses } from '@/entities/quest/web.server'
import { AiConnections, AiHistory } from '@/features/quest-mcp'
import { aiConnections, aiHistory, mcpConfig } from '@/features/quest-mcp/web.server'
import { RemovePhotos } from '@/features/remove-photos'
import { readActor, readOperatorRoles } from '@/shared/server/auth'
import { ButtonLink } from '@/shared/ui/ButtonLink'
import { InstallButton } from '@/shared/ui/InstallButton'
import { SignOutForm } from '@/shared/ui/SignOutForm'
import { webSignInConfig } from '@/shared/server/web-session/config'
import { returnPath } from '@/shared/server/web-session/return-path'
import { fullGame } from '@/shared/service'
import { LineIcon } from '@/shared/ui/LineIcon'
import { Say, SayNav, SayTitle, When } from '@/shared/ui/Say'

const snsNames: Record<string, string> = { google: 'Google', kakao: '카카오' }
const day = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeZone: 'Asia/Seoul' })

export const metadata = { title: '내 기록', robots: { index: false } }

export default async function Account({ searchParams }: { searchParams: Promise<{ sns?: string; next?: string }> }) {
  const actor = await readActor()
  if (!fullGame()) return serviceAccount(actor?.accountId)
  const [profile, points, record, quests, found, courses, roles, ai, personal, used] = actor ? await Promise.all([accountProfile(actor.accountId),
    claimedPoints(actor.accountId), participantRecord(actor.accountId), participantQuests(actor.accountId), album(actor.accountId),
    participantCourses(actor.accountId), readOperatorRoles(actor.accountId), mcpConfig() ? aiConnections(actor.accountId) : undefined,
    personalCourses(actor.accountId), aiHistory(actor.accountId)])
    : [null, 0, undefined, [], [], [], [], undefined, [], undefined]
  // Personal courses give no stamp. [개인 코스](../../../USER-LLM-CANON.md#개인-코스)
  const stamped = new Set(courses.filter(course => !course.personal && courseFinished(course.places, course.done, course.skipped)).map(course => courseSpot(course.title).region))
  const config = webSignInConfig()
  const { sns, next } = await searchParams, destination = returnPath(next)
  const provider = config && (snsNames[config.snsType] ?? 'SNS')
  const signOut = <SignOutForm action="/api/session/end" label="로그아웃" className="secondary wide" />
  return <section className="sheet account">
    <h1>{profile?.nickname ?? '내 기록'}</h1>
    {profile && <>
      {record && <RecordCard record={record} points={points} />}
      {found.length > 0 && <><h2 id="stamps">동네 도장 {[...stamped].filter(Boolean).length} / {Object.keys(courseRegions).length}</h2>
        <div className="city stamps">
          <img src="/maps/city.webp" width={cityMap.width} height={cityMap.height} alt="" />
          <Fog lit={found.flatMap(item => cityPlace(item.place))} columns={95} rows={100} reach={5} />
          {Object.entries(courseRegions).sort(([, a], [, b]) => a.top - b.top).map(([name, at]) => <Link key={name} href={'/?region=' + name + '#courses'} className={stamped.has(name) ? 'on' : undefined}
            style={{ left: at.left + '%', top: at.top + '%' }}>{name}{stamped.has(name) && <span className="sr"> 도장 받음</span>}</Link>)}
        </div></>}
      {found.length > 0 && <><h2>장소 도감</h2>
        <ul className="collection album">{found.map(item => <li key={item.issueId}><a href={'/quests/' + item.issueId}>
          <FoundPhoto place={item.place} spot={item.spot} photoId={item.photoId} small /><span>{item.place}</span>
        </a></li>)}</ul></>}
      {personal.length > 0 && <><h2 id="my-courses">내 코스</h2>
        <PersonalMark />
        <p>{personalNote}</p>
        <ul className="rows my-courses">{personal.map(item => {
          const walked = courses.find(course => course.id === item.runId)
          return <li key={item.runId}><Link href={'/runs/' + item.runId}>{item.name}<small>{item.client}에서 {day.format(new Date(item.createdAt))} 만듦</small></Link>
            <span>{item.paused ? '새 미션 멈춤' : `${walked?.done ?? 0} / ${item.places}곳`}</span></li>
        })}</ul></>}
      {quests.some(quest => quest.state !== 'approved') && <><h2>성공하지 않은 미션</h2>
        <ul className="rows">{quests.filter(quest => quest.state !== 'approved').map(quest => <li key={quest.id}>
          <a href={'/quests/' + quest.id}>{quest.place}</a><span>{questStateLabel[quest.state]}</span>
        </li>)}</ul></>}
      {!quests.length && <ButtonLink href="/">첫 코스 고르기</ButtonLink>}
      <InstallButton />
      <p className="links"><Link href="/places/report">장소 제보</Link><a href="/check">휴대폰 점검</a>
        {roles.length > 0 && <Link href="/admin">운영 관리</Link>}</p>
    </>}
    {profile && !profile.nickname && <>
      <h2>다른 기기에서 이어 하기</h2>
      <p>회원가입하면 지금까지 찾은 장소와 점수를 다른 기기에서도 엽니다. 가입하지 않고 로그아웃하면 이 기록을 다시 열 수 없습니다.</p>
      <ButtonLink href="/signup?next=%2Faccount">회원가입</ButtonLink>
    </>}
    {profile && config && <>
      <h2>SNS 연동</h2>
      {profile.snsIds.length > 0 && <ul>{profile.snsIds.map(id => {
        const type = id.slice(0, id.indexOf(':'))
        return <li key={id}>{snsNames[type] ?? type}</li>
      })}</ul>}
      {sns === 'linked' && <p role="status">SNS를 연동했습니다.</p>}
      {sns === 'taken' && <p role="status">이미 다른 계정에 연동된 SNS입니다.</p>}
      <form method="post" action="/api/session/start?mode=link"><button className="secondary wide" type="submit">{provider} 연동</button></form>
    </>}
    {profile && ai && <AiConnections connections={ai.map(item => ({ id: item.id, client: item.client, scope: item.scope, since: new Date(item.createdAt).toISOString() }))} />}
    {profile && used && <AiHistory turns={used.turns} calls={used.calls} last={used.last && new Date(used.last).toISOString()}
      recent={used.recent.map(item => ({ at: new Date(item.at).toISOString(), question: item.question }))} />}
    {!profile && <>
      <p>로그인하지 않았습니다. 가입하지 않고도 코스에 참가할 수 있고, 찾은 장소와 점수가 여기에 모입니다.</p>
      <ButtonLink href="/">코스 고르기</ButtonLink>
      <p className="links"><Link href="/login?next=%2Faccount">로그인</Link><Link href="/signup?next=%2Faccount">회원가입</Link></p>
      {config && <form method="post" action={'/api/session/start' + (destination ? '?next=' + encodeURIComponent(destination) : '')}><button className="secondary wide" type="submit">{provider}로 로그인</button></form>}
    </>}
    {profile && !profile.nickname && <p className="links"><Link href="/login">다른 닉네임으로 로그인</Link></p>}
    {quests.length > 0 && <RemovePhotos />}
    {profile && <p className="back"><Link href="/account/data">저장된 내 정보</Link></p>}
    {profile && (quests.length > 0 && !profile.nickname && !profile.snsIds.length ? <details><summary>로그아웃</summary>
      <p>가입하지 않아 로그아웃하면 지금 기록을 다시 열 수 없습니다.</p>{signOut}
    </details> : signOut)}
  </section>
}

/** The participant's page while the game is paused: their own courses, the AI apps connected, their data and signing out. */
async function serviceAccount(accountId: string | undefined) {
  const [personal, ai, roles] = accountId ? await Promise.all([personalCourses(accountId), mcpConfig() ? aiConnections(accountId) : undefined,
    readOperatorRoles(accountId)]) : [[], undefined, []]
  return <div className="s-page s-account">
    <SayTitle text="내 코스" />
    <h1><Say text="내 코스" /></h1>
    {!accountId && <p className="s-lede"><Say text="Claude나 ChatGPT에서 LocationQuest에 연결하면 이 브라우저에 기록이 생기고, 그 앱으로 만든 개인 코스가 여기 나옵니다." /> <Link href="/account/ai"><Say text="연결하는 방법" /></Link></p>}
    {accountId && (personal.length ? <ul className="s-rows">{personal.map(item => <li key={item.runId}>
      <Link href={'/runs/' + item.runId}><span>{item.name}<small><Say text="{CLIENT}에서 {DATE} 만듦" values={{ CLIENT: item.client, DATE: <When iso={new Date(item.createdAt).toISOString()} /> }} /></small></span>
        <span className="s-area"><Say text="장소 {N}곳" values={{ N: item.places }} /></span><LineIcon name="arrow" /></Link>
    </li>)}</ul> : <p className="s-lede"><Say text="아직 만든 코스가 없습니다. 연결한 AI 앱에 개인 코스를 만들어 달라고 하세요." /></p>)}
    {ai && <AiConnections connections={ai.map(item => ({ id: item.id, client: item.client, scope: item.scope, since: new Date(item.createdAt).toISOString() }))} />}
    {accountId && <SayNav label="내 정보">
      <Link href="/places/report"><Say text="장소 제보" /></Link>
      <Link href="/account/data"><Say text="저장된 내 정보" /></Link>
      {roles.length > 0 && <Link href="/admin"><Say text="운영 관리" /></Link>}
    </SayNav>}
    {accountId && <div className="s-out"><SignOutForm action="/api/session/end" label="이 브라우저에서 로그아웃" className="s-button quiet" /></div>}
  </div>
}

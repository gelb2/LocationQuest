import Link from '@/shared/ui/Link'
import { notFound } from 'next/navigation'
import { memberName, memberSignUp, memberStateLabel, memberViewRoles, submissionStatusLabel, SuspensionForm } from '@/features/manage-members'
import { readMember } from '@/features/manage-members/web.server'
import { HttpError, requireUuid } from '@/shared/http/response'
import { readOperator, readOperatorRoles } from '@/shared/server/auth'

export const metadata = { title: '회원 관리' }

const kst = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' })

/**
 * One member: how they joined and play, the courses, the latest photos (open in photo review for a reviewer) and the suspensions.
 * A super administrator suspends or lifts with a reason. No password hash or recovery code is read. [회원 관리](../../../../../../OPERATOR-SECURITY-CANON.md#회원-관리)
 */
export default async function Member({ params }: { params: Promise<{ id: string }> }) {
  const actor = await readOperator()
  if (!actor?.operatorVerified) notFound()
  const roles = await readOperatorRoles(actor.accountId)
  if (!roles.some(role => memberViewRoles.includes(role))) notFound()
  const found = await (async () => { try { return await readMember(requireUuid((await params).id)) } catch (error) { if (error instanceof HttpError) return undefined; throw error } })()
  if (!found) notFound()
  const { member, courses, photos, suspensions } = found
  const review = roles.includes('quest_reviewer')
  return <section className="sheet operator-sheet">
    <nav aria-label="운영 경로"><Link href="/admin/members">회원 관리</Link></nav>
    <h1>{memberName(member)}</h1>
    <ul className="operator-list">
      <li>{`${memberSignUp(member)} · 가입 ${kst.format(new Date(member.joinedAt))} · 마지막 활동 ${kst.format(new Date(member.lastActive))}`}</li>
      <li>{`상태 ${memberStateLabel[member.state]} · 참가 코스 ${member.courses}개 · 점수(승인 미션) ${member.score}`}</li>
      <li>계정 ID <code className="recovery-code">{member.accountId}</code></li>
      {roles.includes('super_admin') && <li><Link href={'/admin/ai-usage?member=' + member.accountId}>AI 사용 기록</Link></li>}
    </ul>
    <h2>참가 기록</h2>
    {courses.length ? <div className="scroll" tabIndex={0} role="region" aria-label="참가 기록"><table className="outcomes">
      <thead><tr><th scope="col">코스</th><th scope="col">받은 미션</th><th scope="col">승인</th><th scope="col">진행 중</th><th scope="col">마지막 미션</th></tr></thead>
      <tbody>{courses.map(course => <tr key={course.runId}><th scope="row">{course.title}</th><td>{course.missions}</td><td>{course.approved}</td>
        <td>{course.open}</td><td>{course.lastStarted ? kst.format(new Date(course.lastStarted)) : '없음'}</td></tr>)}</tbody>
    </table></div> : <p>받은 미션이 없습니다.</p>}
    <h2>제출 사진</h2>
    {photos.length ? <ul className="operator-list">{photos.map(photo => <li key={photo.submissionId}>
      {review ? <Link href={'/admin/submissions/' + photo.submissionId}>{photo.place}</Link> : <strong>{photo.place}</strong>}
      <div>{`${kst.format(new Date(photo.acceptedAt))} 접수 · ${submissionStatusLabel[photo.status] ?? photo.status}`}</div>
    </li>)}</ul> : <p>제출한 사진이 없습니다.</p>}
    {photos.length > 0 && !review && <p>사진은 사진 심사자 역할이 있으면 사진 심사 화면에서 엽니다.</p>}
    <h2>이용 정지</h2>
    {member.state === 'closed' ? <p>회원이 직접 탈퇴한 계정입니다.</p>
      : roles.includes('super_admin') ? <SuspensionForm key={member.accountId} accountId={member.accountId} suspended={member.state === 'suspended'} />
      : <p>{member.state === 'suspended' ? '이용이 정지된 회원입니다. ' : ''}이용 정지와 해제는 최고관리자가 합니다.</p>}
    {suspensions.length > 0 && <ol className="operator-history">{suspensions.map((event, index) => <li key={index}>
      <span>{event.suspended ? '이용 정지' : '정지 해제'}</span>
      <p>{event.reason}</p>
      <time dateTime={event.occurredAt}>{kst.format(new Date(event.occurredAt))}</time>
      <div>{`담당 ${event.actorName ?? '운영자'}`}</div>
    </li>)}</ol>}
  </section>
}

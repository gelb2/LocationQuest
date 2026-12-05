import Link from '@/shared/ui/Link'
import { notFound } from 'next/navigation'
import { courseName } from '@/entities/quest/course'
import { AvailabilityForm, CreateDraftForm, OutdatedCourses } from '@/features/manage-quests'
import { outdatedCourses } from '@/features/manage-quests/server/editions'
import { listQuestWork } from '@/features/manage-quests/web.server'
import { readActor, readOperatorRoles } from '@/shared/server/auth'

export default async function AdminQuests() {
  const actor = await readActor()
  if (!actor?.operatorVerified) notFound()
  const roles = await readOperatorRoles(actor.accountId)
  const canEdit = roles.includes('quest_editor')
  const canPublish = roles.includes('quest_publisher')
  if (!canEdit && !canPublish) notFound()
  const [work, outdated] = await Promise.all([listQuestWork(), outdatedCourses()])

  return <section className="sheet operator-sheet">
    <h1>코스 관리</h1>
    <OutdatedCourses courses={outdated} canPublish={canPublish} />
    <div className="quest-workspace">
      <section>
        <h2>편집 중인 코스</h2>
        {work.drafts.length ? <ul className="operator-list">{work.drafts.map(draft => <li key={draft.id}>
          <Link href={'/admin/quests/' + draft.id}>{draft.title}</Link>
          <div>{draft.areaCode} · 초안 {draft.revision}</div>
        </li>)}</ul> : <p>편집 중인 코스가 없습니다.</p>}
        {canEdit && <><h2>새 코스</h2>
          {canPublish && !work.programs.length && <p><Link href="/admin/programs">프로그램 등록</Link></p>}
          <CreateDraftForm programs={work.programs} areas={work.areas} />
          <p><Link href="/admin/quests/compose">규칙으로 코스 짜기</Link></p>
        </>}
      </section>
      <section className="quest-preview">
        <h2>게시한 코스</h2>
        {work.courses.length ? <ul className="operator-list">{work.courses.map(course => <li key={course.id}>
          <strong>{courseName(course)} · 판본 {course.version}</strong>
          <div>{course.paused ? '새 발급 중지' : '새 발급 가능'}</div>
          <Link href={'/runs/' + course.id}>참가자 화면</Link>
          {canPublish && <AvailabilityForm id={course.id} paused={course.paused} version={course.distributionVersion} />}
        </li>)}</ul> : <p>게시한 코스가 없습니다.</p>}
      </section>
    </div>
  </section>
}

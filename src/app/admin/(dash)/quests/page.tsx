import Link from '@/shared/ui/Link'
import { notFound } from 'next/navigation'
import { courseName } from '@/entities/quest/course'
import { assistLine, AvailabilityForm, CreateDraftForm, OutdatedCourses } from '@/features/manage-quests'
import { outdatedCourses } from '@/features/manage-quests/server/editions'
import { listQuestWork } from '@/features/manage-quests/web.server'
import { readOperator, readOperatorRoles } from '@/shared/server/auth'
import { fullGame } from '@/shared/service'

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu

export default async function AdminQuests({ searchParams }: { searchParams: Promise<{ after?: string | string[] }> }) {
  const actor = await readOperator()
  if (!actor?.operatorVerified) notFound()
  const roles = await readOperatorRoles(actor.accountId)
  const canEdit = roles.includes('quest_editor')
  const canPublish = roles.includes('quest_publisher')
  if (!canEdit && !canPublish) notFound()
  const publicCoursesOpen = fullGame()
  const after = String((await searchParams).after ?? '')
  const [work, outdated] = await Promise.all([listQuestWork(uuid.test(after) ? after : undefined), outdatedCourses()])

  return <section className="sheet operator-sheet">
    <h1>코스 관리</h1>
    <OutdatedCourses courses={outdated} canPublish={canPublish} />
    <div className="quest-workspace">
      <section>
        <h2>{work.draftTotal ? `편집 중인 코스 ${work.draftTotal}개` : '편집 중인 코스'}</h2>
        {work.draftTotal > work.drafts.length && <p>{`최근 고친 ${work.drafts.length}개를 보여 줍니다.`}</p>}
        {work.drafts.length ? <ul className="operator-list">{work.drafts.map(draft => <li key={draft.id}>
          <Link href={'/admin/quests/' + draft.id}>{draft.title}</Link>
          <div>{draft.areaCode} · 초안 {draft.revision}</div>
          {draft.origin === 'assist-mcp' && <div className="state">{assistLine(draft.originClient, draft.assist)}</div>}
        </li>)}</ul> : <p>편집 중인 코스가 없습니다.</p>}
        {canEdit && <><h2>새 코스</h2>
          {canPublish && !work.programs.length && <p><Link href="/admin/programs">프로그램 등록</Link></p>}
          <CreateDraftForm programs={work.programs} areas={work.areas} />
          <p><Link href="/admin/quests/compose">규칙으로 코스 짜기</Link></p>
        </>}
      </section>
      <section className="quest-preview">
        <h2>{work.courseTotal ? `게시한 코스 ${work.courseTotal}개` : '게시한 코스'}</h2>
        {!publicCoursesOpen && work.courses.length > 0 && <p>참가자에게 공개 코스가 닫혀 있습니다.</p>}
        {work.courses.length ? <ul className="operator-list">{work.courses.map(course => <li key={course.id}>
          <strong>{courseName(course)} · 판본 {course.version}</strong>
          <div>{course.paused ? '새 발급 중지' : '새 발급 가능'}</div>
          {publicCoursesOpen && <Link href={'/runs/' + course.id}>참가자 화면</Link>}
          {canPublish && <AvailabilityForm id={course.id} paused={course.paused} version={course.distributionVersion} />}
        </li>)}</ul> : <p>게시한 코스가 없습니다.</p>}
        {work.courses.length > 0 && work.courses.length < work.courseTotal && <p>{`${work.courseBefore + 1}–${work.courseBefore + work.courses.length}번째`}</p>}
        {(work.nextCourse || after) && <p className="back">
          {after && <a href="/admin/quests">처음부터</a>}{after && work.nextCourse && ' · '}
          {work.nextCourse && <a href={'/admin/quests?after=' + work.nextCourse}>다음 코스</a>}
        </p>}
      </section>
    </div>
  </section>
}

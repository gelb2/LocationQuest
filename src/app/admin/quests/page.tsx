import Link from 'next/link'
import { notFound } from 'next/navigation'
import { AvailabilityForm, CreateDraftForm } from '@/features/manage-quests'
import { listQuestWork } from '@/features/manage-quests/web.server'
import { readActor, readOperatorRoles } from '@/shared/server/auth'

export default async function AdminQuests() {
  const actor = await readActor()
  if (!actor?.operatorVerified) notFound()
  const roles = await readOperatorRoles(actor.accountId)
  const canEdit = roles.includes('quest_editor')
  const canPublish = roles.includes('quest_publisher')
  if (!canEdit && !canPublish) notFound()
  const work = await listQuestWork()

  return <section className="sheet operator-sheet">
    <nav aria-label="운영 경로"><Link href="/admin">운영 관리</Link></nav>
    <h1>퀘스트 관리</h1>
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
        </>}
      </section>
      <section className="quest-preview">
        <h2>게시한 코스</h2>
        {work.courses.length ? <ul className="operator-list">{work.courses.map(course => <li key={course.id}>
          <strong>{course.title ?? '기존 코스'} · 판본 {course.version}</strong>
          <div>{course.paused ? '새 발급 중지' : '새 발급 가능'}</div>
          <Link href={'/runs/' + course.id}>참가자 화면</Link>
          {canPublish && <AvailabilityForm id={course.id} paused={course.paused} version={course.distributionVersion} />}
        </li>)}</ul> : <p>게시한 코스가 없습니다.</p>}
      </section>
    </div>
  </section>
}

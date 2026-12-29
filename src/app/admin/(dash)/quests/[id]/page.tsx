import Link from '@/shared/ui/Link'
import { notFound } from 'next/navigation'
import { AssistSaved, DraftEditor } from '@/features/manage-quests'
import { assistSaves, draftChecklist, draftRevisions, placeOptions, readDraft } from '@/features/manage-quests/web.server'
import { HttpError, requireUuid } from '@/shared/http/response'
import { inputOwner } from '@/features/operator-accounts/web.server'
import { readOperator, readOperatorRoles } from '@/shared/server/auth'
import { fullGame } from '@/shared/service'

const when = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' })
const states = { draft: '초안 저장', published: '게시', archived: '폐기' } as const
const origins = { manual: '직접 작성', rule: '원천 자료 규칙으로 만듦', 'assist-mcp': 'AI 보조(운영 MCP)' } as const

export default async function QuestDraftPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await readOperator()
  if (!actor?.operatorVerified) notFound()
  const roles = await readOperatorRoles(actor.accountId)
  const canEdit = roles.includes('quest_editor')
  const canPublish = roles.includes('quest_publisher')
  if (!canEdit && !canPublish) notFound()
  const { id } = await params
  const draft = await lookup(id)
  if (draft.state === 'archived') notFound()
  const assisted = draft.origin === 'assist-mcp'
  const [places, blockers, revisions, saves] = await Promise.all([
    draft.state === 'draft' && canEdit ? placeOptions(draft.areaCode) : [],
    draft.state === 'draft' ? draftChecklist(actor.accountId, draft.id) : [],
    draftRevisions(draft.id),
    assisted ? assistSaves([draft.id]) : undefined,
  ])
  const owner = await inputOwner(actor.accountId)
  return <section className="sheet operator-sheet">
    <nav aria-label="운영 경로"><Link href="/admin/quests">코스 관리</Link></nav>
    <h1>{draft.title}</h1>
    <p>{[draft.areaCode, draft.origin && '출처 ' + origins[draft.origin]].filter(Boolean).join(' · ')}</p>
    {assisted && <AssistSaved client={draft.originClient} save={saves?.get(draft.id) ?? null} draft={draft.state === 'draft'} />}
    {draft.state === 'draft' && (blockers.length ? <div role="status" className="state failed">
      <h2>{`보완할 것 ${blockers.length}개`}</h2>
      <ul>{blockers.map((blocker, index) => <li key={index}>{(blocker.mission ? `미션 ${blocker.mission}: ` : '') + blocker.reason}</li>)}</ul>
      <p>저장한 판본 {draft.revision} 기준입니다. 고쳐서 저장하면 다시 확인합니다.</p>
    </div> : <p role="status">{`게시 준비 완료 · 저장한 판본 ${draft.revision}`}</p>)}
    {draft.state === 'published' ? <p>{fullGame() && draft.publishedRunId
      ? <Link href={'/runs/' + draft.publishedRunId}>게시 코스 열기</Link>
      : '참가자에게 공개 코스가 닫혀 있습니다.'}</p> :
      <DraftEditor draft={draft} places={places} canEdit={canEdit} canPublish={canPublish} owner={owner} />}
    {revisions.length > 0 && <>
      <h2>저장 이력</h2>
      <ol className="operator-history">{revisions.map(row => <li key={row.revision}>
        <span>{`판본 ${row.revision} · ${states[row.state]} · 미션 ${row.missions}개`}</span>
        <p>{row.title}</p>
        <time dateTime={row.updatedAt}>{when.format(new Date(row.updatedAt))}</time>
        <div>{`담당 ${row.actorName ?? row.actorId}` + (assisted && row.revision === 1 ? ` · AI 앱(${draft.originClient ?? '이름 없음'})이 저장` : '')}</div>
      </li>)}</ol>
    </>}
  </section>
}

async function lookup(id: string) {
  try {
    return await readDraft(requireUuid(id))
  } catch (error) {
    if (error instanceof HttpError && (error.status === 400 || error.status === 404)) notFound()
    throw error
  }
}

import Link from '@/shared/ui/Link'
import { notFound } from 'next/navigation'
import { DraftEditor } from '@/features/manage-quests'
import { placeOptions, readDraft } from '@/features/manage-quests/web.server'
import { HttpError, requireUuid } from '@/shared/http/response'
import { readActor, readOperatorRoles } from '@/shared/server/auth'

export default async function QuestDraftPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await readActor()
  if (!actor?.operatorVerified) notFound()
  const roles = await readOperatorRoles(actor.accountId)
  const canEdit = roles.includes('quest_editor')
  const canPublish = roles.includes('quest_publisher')
  if (!canEdit && !canPublish) notFound()
  const { id } = await params
  const draft = await lookup(id)
  if (draft.state === 'archived') notFound()
  const places = draft.state === 'draft' && canEdit ? await placeOptions(draft.areaCode) : []
  return <section className="sheet operator-sheet">
    <nav aria-label="운영 경로"><Link href="/admin/quests">퀘스트 관리</Link></nav>
    <h1>{draft.title}</h1>
    <p>{draft.areaCode}</p>
    {draft.state === 'published' ? <p><Link href={'/runs/' + draft.publishedRunId}>게시 코스 열기</Link></p> :
      <DraftEditor draft={draft} places={places} canEdit={canEdit} canPublish={canPublish} />}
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

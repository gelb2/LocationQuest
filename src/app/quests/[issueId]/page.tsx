import { notFound, redirect } from 'next/navigation'
import { ClaimReward } from '@/features/claim-reward'
import { rewardForQuest } from '@/features/claim-reward/web.server'
import { ownedQuest } from '@/entities/quest/web.server'
import { CaptureAndSubmit, QuestTimer } from '@/features/submit-evidence'
import { requireUuid } from '@/shared/http/response'
import { readActor } from '@/shared/server/auth'

const statusLabels = {
  issued: '진행 중', in_review: '심사 중', approved: '성공', failed: '실패',
  needs_resubmission: '재촬영 요청', expired: '제출 시간이 지났습니다.', cancelled: '중지',
}

export default async function QuestPage({ params }: { params: Promise<{ issueId: string }> }) {
  const actor = await readActor()
  if (!actor) redirect('/')
  const id = await params.then(item => item.issueId).then(requireUuid).catch(() => notFound())
  const quest = await ownedQuest(actor.accountId, id)
  if (!quest) notFound()
  const canSubmit = quest.state === 'issued' || quest.state === 'needs_resubmission'
  const reward = quest.state === 'approved' ? await rewardForQuest(actor.accountId, id) : undefined
  return <article className="sheet">
    <h1>{quest.place}</h1>
    {canSubmit
      ? <QuestTimer serverNow={quest.serverNow} deadlineAt={quest.deadlineAt} />
      : <p role="status">{statusLabels[quest.state]}</p>}
    <h2>미션</h2>
    <p>{quest.action}</p>
    <h2>촬영 지점</h2>
    <p>{quest.entrance}</p>
    {canSubmit && <CaptureAndSubmit issueId={id} />}
    {quest.latestReceiptAt && !canSubmit && <p role="status">사진 접수 완료</p>}
    {reward && <ClaimReward awardId={reward.id} initialPoints={reward.claimed ? reward.points : undefined} />}
  </article>
}

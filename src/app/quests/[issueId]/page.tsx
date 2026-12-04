import { notFound, redirect } from 'next/navigation'
import { ClaimReward } from '@/features/claim-reward'
import { rewardForQuest } from '@/features/claim-reward/web.server'
import { QuestHint } from '@/features/quest-hint'
import { configuredGuideModel } from '@/features/quest-hint/web.server'
import { ownedQuest } from '@/entities/quest/web.server'
import { CaptureAndSubmit, QuestTimer } from '@/features/submit-evidence'
import { requireUuid } from '@/shared/http/response'
import { readActor } from '@/shared/server/auth'
import { formatQuestTime } from '@/shared/ui/quest-time'

const statusLabels = {
  issued: '진행 중', in_review: '사진 심사 중', approved: '미션 성공', failed: '미션 실패',
  needs_resubmission: '재촬영 요청', expired: '시간 초과', cancelled: '미션 중지',
}

export default async function QuestPage({ params, searchParams }: {
  params: Promise<{ issueId: string }>; searchParams: Promise<{ ai?: string }>
}) {
  const actor = await readActor()
  if (!actor) redirect('/')
  const id = await params.then(item => item.issueId).then(requireUuid).catch(() => notFound())
  const quest = await ownedQuest(actor.accountId, id)
  if (!quest) notFound()
  const canSubmit = quest.state === 'issued' || quest.state === 'needs_resubmission'
  const canContinue = !canSubmit && quest.state !== 'in_review'
  const reward = quest.state === 'approved' ? await rewardForQuest(actor.accountId, id) : undefined
  return <article className="sheet">
    <h1>{quest.place}</h1>
    <p role="status">{quest.state === 'expired' && quest.latestReceiptAt ? '재촬영 시간 초과' : statusLabels[quest.state]}</p>
    {canSubmit && <QuestTimer issueId={id} serverNow={quest.serverNow} deadlineAt={quest.deadlineAt} />}
    <h2>미션</h2>
    <p>{quest.action}</p>
    <h2>촬영 지점</h2>
    <p>{quest.entrance}</p>
    {canSubmit && <QuestHint issueId={id} action={quest.action} directGuide={Boolean(configuredGuideModel())} returning={(await searchParams).ai === '1'} />}
    {quest.latestReceiptAt && <p>기한 내 사진 접수 · <time dateTime={quest.latestReceiptAt}>{formatQuestTime(quest.latestReceiptAt)}</time></p>}
    {quest.reviewReason && <p>판정 사유 · {quest.reviewReason}</p>}
    {canSubmit && <CaptureAndSubmit key={quest.stateVersion} issueId={id} />}
    {quest.state === 'in_review' && <p><a href={'/quests/' + id}>심사 결과 다시 확인</a></p>}
    {reward && <ClaimReward awardId={reward.id} initialReceipt={reward.claimedAt
      ? { points: reward.points, claimedAt: reward.claimedAt.toISOString() } : undefined} />}
    {canContinue && <p><a href={'/runs/' + quest.runId}>다음 미션 확인</a></p>}
  </article>
}

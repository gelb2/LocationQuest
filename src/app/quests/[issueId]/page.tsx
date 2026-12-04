import { notFound, redirect } from 'next/navigation'
import { ClaimReward } from '@/features/claim-reward'
import { rewardForQuest } from '@/features/claim-reward/web.server'
import { questStateLabel } from '@/entities/quest/contract'
import { PlaceStill } from '@/entities/quest/place-still'
import { ownedQuest } from '@/entities/quest/web.server'
import { CaptureAndSubmit, QuestTimer, ReviewRefresh } from '@/features/submit-evidence'
import { requireUuid } from '@/shared/http/response'
import { readActor } from '@/shared/server/auth'
import { signInPage } from '@/shared/server/web-session/return-path'
import { formatQuestTime } from '@/shared/ui/quest-time'

export default async function QuestPage({ params }: { params: Promise<{ issueId: string }> }) {
  const actor = await readActor()
  const id = await params.then(item => item.issueId).then(requireUuid).catch(() => notFound())
  if (!actor) redirect(signInPage('/quests/' + id))
  const quest = await ownedQuest(actor.accountId, id)
  if (!quest) notFound()
  const canSubmit = quest.state === 'issued' || quest.state === 'needs_resubmission'
  const reward = quest.state === 'approved' ? await rewardForQuest(actor.accountId, id) : undefined
  return <article className="sheet">
    <h1>{quest.place}</h1>
    <p role="status" className={'state ' + quest.state}>{quest.state === 'expired' && quest.latestReceiptAt ? '재촬영 시간 초과' : questStateLabel[quest.state]}</p>
    {canSubmit && <QuestTimer issueId={id} serverNow={quest.serverNow} deadlineAt={quest.deadlineAt} />}
    <PlaceStill place={quest.place} />
    {quest.state !== 'approved' && <>
      <p className="order">{quest.action}</p>
      <p>촬영 지점 · {quest.entrance}</p>
    </>}
    {canSubmit && <p className="pair">
      <a className="button secondary" href={'/game-map/index.html?' + new URLSearchParams({ view: '3d', spot: quest.spot.latitude + ',' + quest.spot.longitude, name: quest.place })}>게임 지도에서 보기</a>
      <a className="button secondary" href={`https://map.kakao.com/link/to/${encodeURIComponent(quest.place.replace(/,/gu, ' '))},${quest.spot.latitude},${quest.spot.longitude}`}
        target="_blank" rel="noreferrer">길 찾기</a>
    </p>}
    {quest.latestReceiptAt && <p>기한 내 사진 접수 · <time dateTime={quest.latestReceiptAt}>{formatQuestTime(quest.latestReceiptAt)}</time></p>}
    {quest.reviewReason && <p>{quest.state === 'cancelled' ? '중지 사유' : '판정 사유'} · {quest.reviewReason}</p>}
    {canSubmit && <CaptureAndSubmit key={quest.stateVersion} issueId={id} spot={quest.spot} action={quest.action} />}
    {quest.state === 'in_review' && <ReviewRefresh />}
    {quest.state === 'in_review' && <p><a href={'/quests/' + id}>심사 결과 다시 확인</a></p>}
    {reward && <ClaimReward awardId={reward.id} initialReceipt={reward.claimedAt
      ? { points: reward.points, claimedAt: reward.claimedAt.toISOString() } : undefined} />}
    <p><a className={canSubmit ? undefined : reward && !reward.claimedAt ? 'button secondary wide' : 'button wide'} href={'/runs/' + quest.runId}>{canSubmit ? '미션 목록' : '다음 미션 확인'}</a></p>
  </article>
}

import { connection } from 'next/server'
import { fullGame } from '@/shared/service'
import { notFound, redirect } from 'next/navigation'
import { locationAnswer } from '@/entities/account/web.server'
import { ClaimReward } from '@/features/claim-reward'
import { rewardForQuest } from '@/features/claim-reward/web.server'
import { courseFinished, questStateLabel, skipReasons } from '@/entities/quest/contract'
import { gameMapAt } from '@/entities/quest/game-map'
import { DistanceNote } from '@/entities/quest/distance-note'
import { Grade, newGrade } from '@/entities/quest/grade'
import { checkingPhoto, courseJourney, foundCount, missionPlace } from '@/entities/quest/journey.server'
import { MissionMap } from '@/entities/quest/mission-map'
import { CourseBoard, Steps } from '@/entities/quest/board'
import { FoundPhoto, PlaceStill } from '@/entities/quest/place-still'
import { placeStories } from '@/entities/quest/place-stories'
import { WayThere } from '@/entities/quest/way-there'
import { raceGap } from '@/entities/quest/race'
import { courseRace, ownedQuest, skipReason } from '@/entities/quest/web.server'
import { CaptureAndSubmit, QuestTimer, ReviewRefresh } from '@/features/submit-evidence'
import { RemovePhotos } from '@/features/remove-photos'
import { SkipPlace } from '@/features/skip-place'
import { questOfferForRun } from '@/features/start-quest/web.server'
import { requireUuid } from '@/shared/http/response'
import { readActor } from '@/shared/server/auth'
import { signInPage } from '@/shared/server/web-session/return-path'
import { ButtonLink } from '@/shared/ui/ButtonLink'
import { CueOnce } from '@/shared/ui/CueOnce'
import { durationLabel, formatQuestTime, untimed } from '@/shared/ui/quest-time'

/** Told under the state when the operator gave no reason. */
const told: Record<string, string> = {
  expired: '사진을 내기 전에 제한 시간이 끝났습니다.',
  failed: '사진이 미션 조건과 맞지 않았습니다.',
  cancelled: '운영자가 이 미션을 멈췄습니다.',
  needs_resubmission: '미션에 나온 것이 다 보이게 다시 찍으세요.',
}

export const metadata = { title: '미션', robots: { index: false } }

export default async function QuestPage({ params }: { params: Promise<{ issueId: string }> }) {
  // Paused with the game (src/shared/service.ts). Read per request, so the build does not keep the answer it had.
  await connection()
  if (!fullGame()) notFound()
  const actor = await readActor()
  const id = await params.then(item => item.issueId).then(requireUuid).catch(() => notFound())
  if (!actor) redirect(signInPage('/quests/' + id))
  const quest = await ownedQuest(actor.accountId, id)
  if (!quest) notFound()
  const canSubmit = quest.state === 'issued' || quest.state === 'needs_resubmission'
  const skipped = quest.state === 'skipped'
  const [reward, journey, found, race = []] = quest.state === 'approved' ? await Promise.all([rewardForQuest(actor.accountId, id),
    courseJourney(actor.accountId, quest.runId), foundCount(actor.accountId), courseRace(actor.accountId, quest.runId, null)])
    : skipped ? [undefined, await courseJourney(actor.accountId, quest.runId)] : []
  const fresh = !!reward && !reward.claimedAt
  const checking = quest.state === 'in_review' && await checkingPhoto(id)
  const offer = quest.canRetry ? await questOfferForRun(actor.accountId, quest.runId) : undefined
  const again = offer?.outcome === 'offer' && [offer.offer, offer.missed].some(item => item?.retry && item.place === quest.place)
  const [placeId, reason] = await Promise.all([canSubmit || skipped ? missionPlace(id) : undefined, skipped ? skipReason(id) : undefined])
  const step = journey?.steps.find(item => item.issueId === id)
  const complete = journey && courseFinished(journey.places, journey.found.length, journey.skipped)
  const state = <p role="status" className={'state ' + quest.state}>
    {quest.state === 'expired' && quest.latestReceiptAt ? '재촬영 시간 초과' : questStateLabel[quest.state]}</p>
  const open = untimed(quest.deadlineAt, quest.serverNow)
  const map = gameMapAt(quest.spot, { name: quest.place }), story = quest.state === 'approved' && placeStories[quest.place]
  const photo = <FoundPhoto place={quest.place} spot={quest.spot} photoId={step?.photoId ?? null} />
  return <article className={'sheet quest ' + quest.state + (fresh ? ' fresh' : '')}>
    {quest.state === 'approved' ? fresh && journey
      ? <CourseBoard course={{ id: quest.runId, title: journey.title }} steps={journey.steps} just={quest.place}>{photo}{state}</CourseBoard>
      : <div className="won">{photo}{state}</div>
      : canSubmit ? <MissionMap spot={quest.spot} place={quest.place} entrance={quest.entrance} /> : <PlaceStill place={quest.place} spot={quest.spot} />}
    <h1>{quest.place}</h1>
    {story && <p className="story">{story.text} <a href={story.source.url} target="_blank" rel="noreferrer">{story.source.label}</a></p>}
    {quest.state !== 'approved' && quest.state !== 'issued' && state}
    {canSubmit && <QuestTimer issueId={id} serverNow={quest.serverNow} deadlineAt={quest.deadlineAt} />}
    {journey && quest.state === 'approved' && <Steps name={journey.title ?? '코스'} done={journey.found.length} places={journey.places}>
      {complete ? '코스를 완주했습니다.' : `${journey.places}곳 중 ${journey.found.length}곳을 찾았습니다.`}{step?.seconds ? ` ${durationLabel(step.seconds)} 만에 찍었습니다.` : ''}
    </Steps>}
    {quest.state !== 'approved' && <p className="order">{quest.action}</p>}
    {told[quest.state] && !quest.reviewReason && <p>{told[quest.state]}</p>}
    {skipped && <p>{reason ? '건너뛴 이유 · ' + skipReasons[reason] + '. ' : ''}운영자가 장소를 확인합니다.</p>}
    {quest.state === 'in_review' && <p>{checking ? '사진을 확인하고 있습니다. 기다리지 않고 다음 미션을 할 수 있습니다.'
      : '운영자가 사진을 확인하고 있습니다. 그동안 다음 미션을 하세요. 결과는 내 기록에서 볼 수 있습니다.'}</p>}
    {quest.reviewReason && quest.state !== 'approved' && !skipped && <p>{quest.state === 'cancelled' ? '중지 사유' : '판정 사유'} · {quest.reviewReason}</p>}
    {canSubmit && <>
      <DistanceNote spot={quest.spot} />
      <p className="pair">
        {map && <a className="button secondary" href={map}>3D 지도</a>}
        <WayThere secondary place={quest.place} spot={quest.spot} />
      </p>
      <CaptureAndSubmit key={quest.stateVersion} issueId={id} spot={quest.spot} action={quest.action} answer={await locationAnswer(actor.accountId)} untimed={open}
        skip={<SkipPlace issueId={id} />} />
    </>}
    {fresh && raceGap(race) && <p className="order">{raceGap(race)}</p>}
    {reward && <ClaimReward awardId={reward.id} points={reward.points} claimed={!fresh} rose={fresh && newGrade(found ?? 0)} complete={!!complete} />}
    {(quest.state === 'failed' || quest.state === 'expired') && <CueOnce id={id + ':' + quest.state} cue={quest.state === 'failed' ? 'fail' : 'timeout'} />}
    {!!found && <Grade done={found} fresh={fresh} />}
    {canSubmit ? <><p className="back"><a href={'/runs/' + quest.runId}>코스 보기</a></p><SkipPlace issueId={id} /></>
      : <>{again && !skipped && <ButtonLink href={'/runs/' + quest.runId + '?retry=1'}>한 번 더 하기</ButtonLink>}
        <ButtonLink secondary={again && !skipped} href={'/runs/' + quest.runId}>{complete ? '완주 기록 보기' : '다음 미션 보기'}</ButtonLink>
        {again && skipped && <ButtonLink secondary href={'/runs/' + quest.runId + '?retry=1'}>한 번 더 하기</ButtonLink>}
        {skipped && placeId && <p className="back"><a href={'/places/report?place=' + placeId}>사진과 함께 제보</a></p>}</>}
    {quest.state === 'in_review' && <><ReviewRefresh /><p className="back"><a href={'/quests/' + id}>심사 결과 다시 확인</a></p></>}
    {quest.latestReceiptAt && <p className="fine">{open ? '사진 접수' : '기한 내 사진 접수'} · <time dateTime={quest.latestReceiptAt}>{formatQuestTime(quest.latestReceiptAt)}</time></p>}
    {reward?.claimedAt && step?.photoId && <RemovePhotos photoId={step.photoId} />}
  </article>
}

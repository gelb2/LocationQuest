import Link from '@/shared/ui/Link'
import { redirect } from 'next/navigation'
import { CloseAccount, LocationSetting } from '@/features/own-data'
import { ownData, ownPhotoPageSize, ownPhotos } from '@/features/own-data/web.server'
import { AiHistory } from '@/features/quest-mcp'
import { aiHistory } from '@/features/quest-mcp/web.server'
import { RemovePhotos } from '@/features/remove-photos'
import { readActor } from '@/shared/server/auth'
import { serviceProvider } from '@/shared/server/provider'
import { formatQuestTime } from '@/shared/ui/quest-time'
import { fullGame } from '@/shared/service'
import { LineIcon } from '@/shared/ui/LineIcon'

export const metadata = { title: '저장된 내 정보', robots: { index: false } }

export default async function OwnData({ searchParams }: { searchParams: Promise<{ photoPage?: string | string[] }> }) {
  const actor = await readActor()
  if (!actor) redirect('/account')
  const data = await ownData(actor.accountId)
  const rows = [
    ['참가한 날', formatQuestTime(data.createdAt.toISOString())],
    ['닉네임', data.nickname ?? '없음'],
    ['연동한 SNS', data.sns + '개'],
    ['받은 미션', data.missions + '개'],
    ['보관 중인 사진', data.photos + '장'],
    ['장소 제보', data.reports + '건'],
  ]
  if (!fullGame()) {
    const { photoPage } = await searchParams
    const requestedPage = typeof photoPage === 'string' ? Number(photoPage) : 0
    const lastPage = Math.max(0, Math.ceil(data.photos / ownPhotoPageSize) - 1)
    const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, lastPage) : 0
    const [history, photos] = await Promise.all([aiHistory(actor.accountId), data.photos > 0 ? ownPhotos(actor.accountId, page) : []])
    const photoPageLink = (to: number) => '/account/data' + (to ? '?photoPage=' + to : '') + '#saved-photos'
    return <div className="s-page s-data">
      <p className="s-back"><Link href="/account"><LineIcon name="back" />내 코스</Link></p>
      <h1>저장된 내 정보</h1>
      <dl className="s-pairs">{rows.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
      {data.photos > 0 && <>
        <h2 id="saved-photos">보관 중인 사진</h2>
        <RemovePhotos />
        <ul className="s-stops">{photos.map(photo => {
          const acceptedAt = photo.acceptedAt.toISOString()
          return <li key={photo.id}><div>
            <strong>{photo.place}</strong>
            <small>사진 접수 <time dateTime={acceptedAt}>{formatQuestTime(acceptedAt)}</time></small>
            {photo.canPreview && <a className="s-button quiet" href={'/api/evidence/' + photo.id + '/preview'}>사진 보기</a>}
            <RemovePhotos photoId={photo.id} />
          </div></li>
        })}</ul>
        {lastPage > 0 && <nav className="s-links" aria-label="사진 목록">
          {page > 0 && <Link href={photoPageLink(page - 1)}>이전 사진</Link>}
          {page < lastPage && <Link href={photoPageLink(page + 1)}>다음 사진</Link>}
        </nav>}
      </>}
      <h2>위치를 확인한 기록 {data.checks.length}건</h2>
      {data.checks.length > 0 && <ul className="s-rows s-plain">{data.checks.map(check => <li key={check.at}><span>{check.place}</span>
        <span className="s-area">{formatQuestTime(check.at)}{check.meters === null ? '' : ` · ${check.meters}m`}</span></li>)}</ul>}
      {serviceProvider() && <>
        {data.agreed && data.answeredAt && <p>{formatQuestTime(data.answeredAt.toISOString())}에 동의했습니다.</p>}
        <LocationSetting agreed={!!data.agreed} />
      </>}
      <AiHistory turns={history.turns} calls={history.calls} last={history.last && formatQuestTime(history.last.toISOString())}
        recent={history.recent.map(item => ({ at: formatQuestTime(new Date(item.at).toISOString()), question: item.question }))} />
      <h2>계정 지우기</h2>
      <CloseAccount nickname={!!data.nickname} />
    </div>
  }
  return <section className="sheet account">
    <h1>저장된 내 정보</h1>
    <ul className="rows">{rows.map(([name, value]) => <li key={name}>{name}<span>{value}</span></li>)}</ul>
    <p className="back"><Link href="/account">내 기록에서 미션과 사진 보기</Link></p>
    <h2>위치를 확인한 기록 {data.checks.length}건</h2>
    {data.checks.length > 0 && <details><summary>시각과 장소 보기</summary>
      <ul className="rows">{data.checks.map(check => <li key={check.at}>{check.place}
        <span>{formatQuestTime(check.at)}{check.meters === null ? '' : ` · ${check.meters}m`}</span></li>)}</ul>
    </details>}
    {serviceProvider() && <>
      {data.agreed && data.answeredAt && <p>{formatQuestTime(data.answeredAt.toISOString())}에 동의했습니다.</p>}
      <LocationSetting agreed={!!data.agreed} />
    </>}
    <h2>계정 지우기</h2>
    <CloseAccount nickname={!!data.nickname} />
  </section>
}

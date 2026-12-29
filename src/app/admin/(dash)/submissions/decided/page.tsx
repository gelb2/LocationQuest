import Link from '@/shared/ui/Link'
import { notFound } from 'next/navigation'
import { decidedPhotos, reviewLoad, type ReviewCause } from '@/entities/quest/server/photo-board'
import { decisions } from '@/features/review-evidence'
import { hasRole, readOperator } from '@/shared/server/auth'
import { durationLabel, formatQuestTime } from '@/shared/ui/quest-time'

const causes: Record<ReviewCause, string> = { outside: '촬영 지점 밖, 위치 오차', unlocated: '촬영 위치 없음', blank: '한 가지 색뿐인 사진',
  reused: '전에 낸 파일', too_fast: '이동 시간이 너무 짧음', exact_point: '촬영 지점과 똑같은 좌표', automatic: '자동 승인을 바꿈' }

export const metadata = { title: '지난 판정' }

export default async function DecidedPhotosPage({ searchParams }: { searchParams: Promise<{ place?: string | string[]; from?: string }> }) {
  const actor = await readOperator()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'quest_reviewer')) notFound()
  const asked = await searchParams
  const place = String(asked.place ?? '').trim().slice(0, 120)
  const ai = asked.from === 'ai'
  const detailQuery = new URLSearchParams({ history: '1' })
  if (place) detailQuery.set('place', place)
  if (ai) detailQuery.set('from', 'ai')
  const [photos, load] = await Promise.all([decidedPhotos(place), reviewLoad()])
  return <section className="sheet operator-sheet">
    <h1>지난 판정</h1>
    {load.length > 0 && <details><summary>최근 30일 심사 시간과 승인 비율</summary>
      <div className="scroll" tabIndex={0} role="region" aria-label="심사 사유별 결과"><table className="outcomes">
        <thead><tr><th scope="col">심사한 이유</th><th scope="col">사진</th><th scope="col">승인</th><th scope="col">대기</th><th scope="col">심사</th></tr></thead>
        <tbody>{load.map(row => <tr key={row.cause}><th scope="row">{causes[row.cause]}</th><td>{row.photos}</td><td>{Math.round(100 * row.approved / row.photos)}%</td>
          <td>{durationLabel(row.wait)}</td><td>{row.seconds === null ? '없음' : durationLabel(row.seconds)}</td></tr>)}</tbody>
      </table></div></details>}
    <form>
      {ai && <input type="hidden" name="from" value="ai" />}
      <label className="filter">장소 이름<input type="search" name="place" defaultValue={place} maxLength={120} /></label>
    </form>
    {photos.length ? <ul className="photo-board">{photos.map(photo => <li key={photo.id}>
      {photo.fileId ? <img src={'/api/evidence/' + photo.fileId + '/preview?size=small'} alt={photo.place + ' 접수 사진'} loading="lazy" />
        : <span className="pending-photo">사진 없음</span>}
      <p><strong>{photo.place}</strong><br />{[decisions[photo.decision] + (photo.automatic ? ' · 자동' : ''), formatQuestTime(photo.reviewedAt.toISOString()), photo.reason].join(' · ')}</p>
      <Link href={'/admin/submissions/' + photo.id + '?' + detailQuery}>자세히 보기</Link>
    </li>)}</ul> : <p>{place ? '이 장소의 판정이 없습니다.' : '저장한 판정이 없습니다.'}</p>}
    <p className="back"><Link href={'/admin/submissions' + (ai ? '?from=ai' : '')}>사진 심사 목록</Link></p>
  </section>
}

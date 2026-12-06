import Link from '@/shared/ui/Link'
import { notFound } from 'next/navigation'
import { Fragment } from 'react'
import { FeatureCard, featureWaiting } from '@/features/manage-places'
import { checkBoard } from '@/features/manage-places/field-checks.server'
import { HttpError, requireUuid } from '@/shared/http/response'
import { hasRole, readOperator } from '@/shared/server/auth'

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu

/** The places of one course in course order with what to check at each photo point. */
export default async function CourseChecks({ params, searchParams }: {
  params: Promise<{ course: string }>; searchParams: Promise<{ after?: string | string[] }>
}) {
  const actor = await readOperator()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'place_admin')) notFound()
  const { course } = await params, after = String((await searchParams).after ?? '')
  let board
  try {
    board = await checkBoard(actor.accountId, course === 'none' ? course : requireUuid(course), uuid.test(after) ? after : undefined)
  } catch (error) {
    if (error instanceof HttpError) notFound()
    throw error
  }
  const waiting = board.places.reduce((sum, place) => sum + place.features.filter(feature => featureWaiting(feature.status)).length, 0)
  // Course order stays in the numbers; places with no recorded feature have nothing to check and go last on one line.
  const numbered = board.places.map((place, index) => ({ place, name: board.title ? `${index + 1}. ${place.name}` : place.name }))
  const empty = numbered.filter(({ place }) => !place.features.length)
  return <section className="sheet operator-sheet narrow">
    <nav aria-label="운영 경로"><Link href="/admin/places/checks">현장 확인 할 일</Link></nav>
    <h1>{board.title ?? '코스에 없는 장소'}</h1>
    <p>{`장소 ${board.title ? board.places.length : board.total}곳 · 이 화면에서 현장 확인을 기다리는 특징 ${waiting}개`}</p>
    {numbered.filter(({ place }) => place.features.length).map(({ place, name }) => <section key={place.id}>
      <h2>{name}</h2>
      <p>{[place.spots[0] && '촬영 지점 ' + place.spots[0].label, place.address].filter(Boolean).join(' · ')} · <a href={'/admin/places/' + place.id}>장소 화면</a></p>
      <ul className="operator-list">{place.features.map(feature => <FeatureCard key={feature.id} place={place} feature={feature} />)}</ul>
    </section>)}
    {empty.length > 0 && <p><strong>{`특징을 기록하지 않은 장소 ${empty.length}곳`}</strong><br />
      {empty.map(({ place, name }, index) => <Fragment key={place.id}>{index > 0 && ' · '}<a href={'/admin/places/' + place.id}>{name}</a></Fragment>)}</p>}
    {!board.places.length && <p>현장 확인을 기다리는 장소가 없습니다.</p>}
    {(board.next || after) && <p className="back">
      {after && <Link href={'/admin/places/checks/' + course}>처음부터</Link>}{after && board.next && ' · '}
      {board.next && <Link href={`/admin/places/checks/${course}?after=${board.next}`}>다음 장소</Link>}
    </p>}
  </section>
}

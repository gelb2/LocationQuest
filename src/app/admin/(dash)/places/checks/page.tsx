import Link from '@/shared/ui/Link'
import { notFound } from 'next/navigation'
import { checkCourses, sourceDifferences, waitingFeatures } from '@/features/manage-places/field-checks.server'
import { hasRole, readOperator } from '@/shared/server/auth'

/** Courses whose places have features to check on site. [현장 확인](../../../../../../SOURCE-PIPELINE-CANON.md#현장-확인) */
export default async function FieldChecks() {
  const actor = await readOperator()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'place_admin')) notFound()
  const [courses, waiting, differences] = await Promise.all([checkCourses(), waitingFeatures(), sourceDifferences()])
  return <section className="sheet operator-sheet narrow">
    <nav aria-label="운영 경로"><a href="/admin/places">장소 관리</a></nav>
    <h1>현장 확인 할 일</h1>
    <p>{`현장 확인을 기다리는 특징 ${waiting}개. 촬영 지점 15m 안에서 사진을 찍어 확인합니다. 다름이나 현장에 없음으로 저장한 특징은 미션 후보에서 빠집니다.`}</p>
    {courses.length ? <ul className="operator-list operator-menu">{courses.map(course => <li key={course.id}>
      <div><Link href={'/admin/places/checks/' + course.id}>{course.id === 'none' ? '코스에 없는 장소' : course.title}</Link>
        <div>{`현장 확인 ${course.checked} · 원천 차이 ${course.differ}`}</div></div>
      {course.waiting > 0 ? <strong>{course.waiting + '개'}</strong> : <span>0개</span>}
    </li>)}</ul> : <p>기록한 특징이 없습니다.</p>}
    <h2>원천 차이</h2>
    {differences.total > 0 ? <p><Link href="/admin/places/checks/differences">{`현장과 다르거나 현장에 없는 특징 ${differences.total}개`}</Link></p>
      : <p>현장과 다르거나 현장에 없는 특징이 없습니다.</p>}
  </section>
}

// 정본: [지도 코스 조절](../../../../../OPERATOR-SECURITY-CANON.md#지도-코스-조절)
import { notFound } from 'next/navigation'
import { ArgosCourseEditor } from '@/features/manage-argos-course'
import { argosCoursePage } from '@/features/manage-argos-course/web.server'
import { hasRole, readOperator } from '@/shared/server/auth'
import { courseEditorOwner } from '@/shared/server/map-course'

export const metadata = { title: '게임모드 코스' }

export default async function ArgosCoursePage() {
  const actor = await readOperator()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'super_admin')) notFound()
  const page = await argosCoursePage()
  return <section className="sheet operator-sheet course-sheet">
    <h1>게임모드 코스</h1>
    <p>ARGOS 투입의 출발지, 코스, 새 장소, 웨이브입니다. 저장하면 그 뒤에 여는 게임부터 1분 안에 바뀝니다.</p>
    <ArgosCourseEditor key={page.revision} page={page} owner={courseEditorOwner('argos', actor.accountId)} />
  </section>
}

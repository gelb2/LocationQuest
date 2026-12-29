// 정본: [지도 코스 조절](../../../../../OPERATOR-SECURITY-CANON.md#지도-코스-조절)
import { notFound } from 'next/navigation'
import { SeoulToursEditor } from '@/features/manage-seoul-tours'
import { toursPage } from '@/features/manage-seoul-tours/web.server'
import { hasRole, readOperator } from '@/shared/server/auth'
import { courseEditorOwner } from '@/shared/server/map-course'

export const metadata = { title: '서울 관광코스' }

export default async function ToursAdminPage() {
  const actor = await readOperator()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'super_admin')) notFound()
  const page = await toursPage()
  return <section className="sheet operator-sheet course-sheet">
    <h1>서울 관광코스</h1>
    <p>일반모드의 서울 지도에서 고르는 관광코스 목록입니다. 저장하면 그 뒤에 여는 지도부터 1분 안에 바뀝니다.</p>
    <SeoulToursEditor key={page.revision} page={page} owner={courseEditorOwner('tours', actor.accountId)} />
  </section>
}

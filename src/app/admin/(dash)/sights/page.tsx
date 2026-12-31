// 정본: [행사와 명소 고치기](../../../../../OPERATOR-SECURITY-CANON.md#행사와-명소-고치기)
import { notFound } from 'next/navigation'
import { SeoulSightsEditor } from '@/features/manage-seoul-sights'
import { sightsPage } from '@/features/manage-seoul-sights/web.server'
import { hasRole, readOperator } from '@/shared/server/auth'
import { courseEditorOwner } from '@/shared/server/map-course'

export const metadata = { title: '행사와 명소' }

export default async function SightsAdminPage() {
  const actor = await readOperator()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'super_admin')) notFound()
  const page = await sightsPage()
  return <section className="sheet operator-sheet course-sheet">
    <h1>행사와 명소</h1>
    <p>자유모드의 서울 지도에 나오는 행사와 명소입니다. 날마다 새벽에 모은 자료 위에 고친 것이 덧씌워집니다. 저장하면 그 뒤에 여는 지도부터 1분 안에 바뀝니다.</p>
    <SeoulSightsEditor page={page} owner={courseEditorOwner('sights', actor.accountId)} />
  </section>
}

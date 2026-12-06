import Link from '@/shared/ui/Link'
import { notFound } from 'next/navigation'
import { listPrograms } from '@/entities/program/web.server'
import { templateLabel } from '@/features/manage-quests'
import { ComposeForm } from '@/features/manage-sources'
import { actionTemplates, composerAreas } from '@/features/manage-sources/web.server'
import { hasRole, readOperator } from '@/shared/server/auth'

const needsLabel: Record<string, string> = {
  entrance: '검수한 입구', facility: '시설', stream: '하천', stop_number: '정류장 표지 번호', view: '내려다보이는 것', sunset: '노을 대상',
}

export default async function ComposeCourse() {
  const actor = await readOperator()
  if (!actor?.operatorVerified || !await hasRole(actor.accountId, 'quest_editor')) notFound()
  const [areas, programs, templates] = await Promise.all([composerAreas(), listPrograms(), actionTemplates()])
  return <section className="sheet operator-sheet">
    <nav aria-label="운영 경로"><Link href="/admin/quests">코스 관리</Link></nav>
    <h1>규칙으로 코스 짜기</h1>
    <div className="quest-workspace">
      <section>
        <p>지역의 공개 장소 가운데 가까운 곳부터 이어 시간 예산 안에서 코스를 짭니다. 미리 보기는 아무것도 저장하지 않습니다.</p>
        {areas.length ? <ComposeForm areas={areas} programs={programs} /> : <p>새 발급이 열린 공개 장소가 없습니다.</p>}
      </section>
      <section className="quest-preview">
        <h2>행동 양식</h2>
        <p>지금 초안은 표지 양식으로 만듭니다. 다른 양식은 장소 특징을 현장에서 확인한 뒤 씁니다.</p>
        <ul className="operator-list">{templates.map(template => <li key={template.id + template.version}>
          <strong>{`${templateLabel[template.id] ?? '행동 양식'} · 판본 ${template.version}${template.active ? '' : ' · 쓰지 않음'}`}</strong>
          <div>{template.copy}</div>
          <div>{`필요한 특징 ${needsLabel[template.needs] ?? template.needs}${template.fieldCheck ? '(현장 확인)' : ''} · 난이도 ${template.difficulty}`}</div>
        </li>)}</ul>
      </section>
    </div>
  </section>
}

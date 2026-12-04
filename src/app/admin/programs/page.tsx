import Link from 'next/link'
import { notFound } from 'next/navigation'
import { programLabel } from '@/entities/program/contract'
import { listPrograms } from '@/entities/program/web.server'
import { CreateProgramForm, RegisterParticipantForm } from '@/features/manage-programs'
import { readActor, readOperatorRoles } from '@/shared/server/auth'

export default async function OperatorPrograms() {
  const actor = await readActor()
  if (!actor?.operatorVerified) notFound()
  const roles = await readOperatorRoles(actor.accountId)
  const canCreate = roles.includes('quest_publisher')
  const canRegister = roles.includes('super_admin')
  if (!canCreate && !canRegister) notFound()
  const programs = await listPrograms()
  return <section className="sheet operator-sheet">
    <nav aria-label="운영 경로"><Link href="/admin">운영 관리</Link></nav>
    <h1>프로그램과 참가자</h1>
    <div className="quest-workspace">
      <section>
        <h2>등록한 프로그램</h2>
        {programs.length ? <ul className="operator-list">{programs.map(program => <li key={program.id}>
          <strong>{programLabel(program)}</strong>
          <div>{`참가자 ${program.participantCount}명`}</div>
        </li>)}</ul> : <p>등록한 프로그램이 없습니다.</p>}
      </section>
      <section className="quest-preview">
        {canCreate && <><h2>새 프로그램</h2><CreateProgramForm /></>}
        {canRegister && <><h2>참가자 등록</h2><RegisterParticipantForm programs={programs} /></>}
      </section>
    </div>
  </section>
}

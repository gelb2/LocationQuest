import { notFound } from 'next/navigation'
import { programLabel } from '@/entities/program/contract'
import { listPrograms } from '@/entities/program/web.server'
import { CreateInviteForm, CreateProgramForm, inviteState, RegisterParticipantForm, RevokeInviteForm } from '@/features/manage-programs'
import { listInvites } from '@/features/manage-programs/web.server'
import { readOperator, readOperatorRoles } from '@/shared/server/auth'

const kst = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'medium', timeStyle: 'short' })

export default async function OperatorPrograms() {
  const actor = await readOperator()
  if (!actor?.operatorVerified) notFound()
  const roles = await readOperatorRoles(actor.accountId)
  const canCreate = roles.includes('quest_publisher')
  const canRegister = roles.includes('super_admin')
  if (!canCreate && !canRegister) notFound()
  const [programs, invites] = await Promise.all([listPrograms(), canRegister ? listInvites() : []])
  const names = new Map(programs.map(program => [program.id, programLabel(program)]))
  return <section className="sheet operator-sheet">
    <h1>프로그램과 참가자</h1>
    <div className="quest-workspace">
      <section>
        <h2>등록한 프로그램</h2>
        {programs.length ? <ul className="operator-list">{programs.map(program => <li key={program.id}>
          <strong>{programLabel(program)}</strong>
          <div>{`참가자 ${program.participantCount}명`}</div>
        </li>)}</ul> : <p>등록한 프로그램이 없습니다.</p>}
        {canRegister && <>
          <h2>초대 코드</h2>
          {invites.length ? <ul className="operator-list">{invites.map(invite => <li key={invite.id}>
            <strong>{names.get(invite.programId) ?? '프로그램'}</strong>{` · ${inviteState(invite)} · ${invite.usedCount}/${invite.maxUses}명`}
            <div>{`만료 ${kst.format(new Date(invite.expiresAt))} · 만든 사람 ${invite.createdBy} · 만든 때 ${kst.format(new Date(invite.createdAt))}`}</div>
            {invite.revokeReason && <div>{`취소 사유 ${invite.revokeReason}`}</div>}
            {!invite.revokedAt && new Date(invite.expiresAt).getTime() > Date.now() && invite.usedCount < invite.maxUses &&
              <RevokeInviteForm program={invite.programId} invite={invite.id} />}
          </li>)}</ul> : <p>만든 초대 코드가 없습니다.</p>}
        </>}
      </section>
      <section className="quest-preview">
        {canCreate && <><h2>새 프로그램</h2><CreateProgramForm /></>}
        {canRegister && <><h2>참가자 등록</h2><RegisterParticipantForm programs={programs} /></>}
        {canRegister && <><h2>새 초대 코드</h2><CreateInviteForm programs={programs} /></>}
      </section>
    </div>
  </section>
}

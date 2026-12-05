export interface ProgramInvite {
  id: string
  programId: string
  maxUses: number
  usedCount: number
  expiresAt: string
  createdAt: string
  createdBy: string
  revokedAt: string | null
  revokeReason: string | null
}

export function inviteState(invite: Pick<ProgramInvite, 'revokedAt' | 'expiresAt' | 'usedCount' | 'maxUses'>, now = Date.now()) {
  if (invite.revokedAt) return '취소함'
  if (new Date(invite.expiresAt).getTime() <= now) return '만료'
  return invite.usedCount >= invite.maxUses ? '다 씀' : '사용 가능'
}

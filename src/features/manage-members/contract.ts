import type { OperatorRole } from '@/shared/operator-roles'

/** Who opens the members screens: the super administrator, the publisher who registers participants, the photo reviewer. Only the super administrator suspends. */
export const memberViewRoles: OperatorRole[] = ['super_admin', 'quest_publisher', 'quest_reviewer']

export const memberSorts = { joined: '가입일 최근순', 'joined-old': '가입일 오래된순', active: '마지막 활동 최근순', 'active-old': '마지막 활동 오래된순' } as const
export type MemberSort = keyof typeof memberSorts

export type MemberState = 'active' | 'suspended' | 'closed'
export const memberStateLabel: Record<MemberState, string> = { active: '정상', suspended: '이용 정지', closed: '탈퇴' }

/** One member (a participant account, never an operator account). A member without a nickname is anonymous. */
export interface MemberRow {
  accountId: string
  nickname: string | null
  joinedAt: string
  lastActive: string
  courses: number
  /** Approved missions, the number the ranking counts. */
  score: number
  state: MemberState
}

export const memberName = (row: Pick<MemberRow, 'nickname'>) => row.nickname ?? '익명'
export const memberSignUp = (row: Pick<MemberRow, 'nickname'>) => row.nickname ? '닉네임 가입' : '익명'

export const submissionStatusLabel: Record<string, string> = { pending: '심사 중', approved: '승인', failed: '실패', needs_resubmission: '재촬영 요청' }

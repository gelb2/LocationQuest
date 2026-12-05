import type { OperatorRole } from '@/shared/operator-roles'

export interface OperatorAccount {
  accountId: string
  version: number
  roles: OperatorRole[]
  audit: {
    version: number
    actorId: string | null
    actorName: string | null
    role: OperatorRole
    granted: boolean
    reason: string
    occurredAt: string
  }[]
  /** Null for an account signed in only through OpenID Connect, which has no authenticator. */
  nickname: string | null
  enrolled: boolean
  codeExpiresAt: string | null
  enrollments: {
    id: number
    actorId: string | null
    actorName: string | null
    removed: boolean
    reason: string
    occurredAt: string
  }[]
}

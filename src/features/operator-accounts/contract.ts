import type { OperatorRole } from '@/shared/operator-roles'

/** One operator account in the list of the accounts screen. */
export interface OperatorAccountRow {
  accountId: string
  username: string
  roles: OperatorRole[]
  /** Roles no longer given, such as reward_admin, that migration 055 moved from a participant account. They can only be revoked. */
  otherRoles: string[]
  hasPassword: boolean
  enrolled: boolean
}

export interface OperatorAccount extends OperatorAccountRow {
  version: number
  createdAt: string
  createdBy: string | null
  /** The participant account whose roles moved here when operator accounts were separated. */
  movedFrom: string | null
  audit: {
    version: number
    actorId: string | null
    actorName: string | null
    role: OperatorRole
    granted: boolean
    reason: string
    occurredAt: string
  }[]
  /** Accounts made, passwords set by the owner's command, roles moved, and authenticators removed, newest first. */
  events: {
    key: string
    kind: 'created' | 'password' | 'moved' | 'authenticator'
    actorId: string | null
    actorName: string | null
    reason: string
    occurredAt: string
  }[]
}

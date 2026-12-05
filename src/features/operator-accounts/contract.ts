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
}

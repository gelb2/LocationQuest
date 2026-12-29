export const courseOwnerHeader = 'X-LQ-Course-Owner'
export const courseCheckHeader = 'X-LQ-Course-Check'

export type CourseLock =
  | { kind: 'login' | 'role' | 'discarded' | 'check' }
  | { kind: 'conflict'; revision: number }

export function courseRefusal(status: number, code?: string): CourseLock | undefined {
  if ((status === 401 && code === 'AUTH_REQUIRED') || (status === 403 && code === 'OPERATOR_AUTH_REQUIRED')) return { kind: 'login' }
  if (status === 403 && code === 'SUPER_ADMIN_REQUIRED') return { kind: 'role' }
  if (status === 403 && code === 'COURSE_EDITOR_OWNER_CHANGED') return { kind: 'discarded' }
  if (status === 409 && code === 'COURSE_CHANGED') return { kind: 'check' }
}

export function isCourseRevision(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 2_147_483_647
}

import { returnPath } from '@/shared/server/web-session/return-path'

/** Where sign-up and login go after: a course, a mission or the place report, my record, or the first screen. */
export function afterSignIn(next: unknown) {
  return returnPath(next) ?? (next === '/account' ? '/account' : '/')
}

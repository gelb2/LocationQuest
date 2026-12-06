import { forgetInput, keepInput, keptKey, readKept } from '@/shared/ui/kept-input'
import { signInAgainIfNeeded } from '@/shared/ui/operator-sign-in'
import { answerOf } from '@/shared/ui/request-problem'

export const decisions = { approved: '승인', needs_resubmission: '재촬영 요청', failed: '실패 처리' }
export type Decision = keyof typeof decisions

export const usualReason: Record<Decision, string> = {
  approved: '미션에 나온 것이 보입니다.',
  needs_resubmission: '미션에 나온 것이 다 보이게 다시 찍으세요.',
  failed: '다른 장소의 사진입니다.',
}

/** Told while the sign-in opens: the operator's 12-hour sign-in ended, or was closed, so pressing again cannot save. */
export const signingIn = '로그인이 끝났습니다. 로그인 화면으로 이동합니다.'

/** The sign-in page is already opening; it comes back to this screen after the password (OPERATOR-SECURITY-CANON.md#최고관리자-계정). */
export class SigningInAgain extends Error {}

type Typed = { decision: Decision; reason: string }

/**
 * What the operator typed before the sign-in opened, kept in this tab under the operator's account, the photo, its version and the form.
 * A new sign-in has a new session, so the account (not the session, as for place and course drafts) brings it back to the same person;
 * another account signing in here does not see it, and the sign-out button clears it. [UI](../../../../design/UI-CANON.md#화면-배치)
 */
const typedKey = (owner: string, photo: { id: string; version: number }, form: string) => keptKey(owner, 'review:' + photo.id, String(photo.version), form)

export function keepTyped(owner: string, photo: { id: string; version: number }, form: string, typed: Typed) {
  keepInput(typedKey(owner, photo, form), typed)
}

/** The typed decision and reason, once: reading it forgets it, and a failed save keeps it again. */
export function takeTyped(owner: string, photo: { id: string; version: number }, form: string) {
  const key = typedKey(owner, photo, form), kept = readKept<Typed>(key)
  forgetInput(key)
  return kept?.value
}

/** Resolves to false when someone else decided first. */
export async function saveDecision(photo: { id: string; version: number }, decision: Decision, reason = usualReason[decision]) {
  const result = await fetch('/api/admin/submissions/' + photo.id + '/review', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ stateVersion: photo.version, decision, reason }),
  })
  if (result.status === 409) return false
  if (!result.ok) {
    if (signInAgainIfNeeded(result.status, (await answerOf(result)).code)) throw new SigningInAgain()
    throw new Error('Review was not saved')
  }
  return true
}

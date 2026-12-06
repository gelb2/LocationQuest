import { signInAgainIfNeeded } from '@/shared/ui/operator-sign-in'
import { answerOf } from '@/shared/ui/request-problem'

export const decisions = { approved: '승인', needs_resubmission: '재촬영 요청', failed: '실패 처리' }
export type Decision = keyof typeof decisions

export const usualReason: Record<Decision, string> = {
  approved: '미션에 나온 것이 보입니다.',
  needs_resubmission: '미션에 나온 것이 다 보이게 다시 찍으세요.',
  failed: '다른 장소의 사진입니다.',
}

/** Told while the sign-in opens: pressing again cannot save until the authenticator code is entered again. */
export const signingIn = '인증 앱 확인이 끝났습니다. 로그인 화면으로 이동합니다.'

/** The sign-in page is already opening; it comes back to this screen after the code (OPERATOR-SECURITY-CANON.md#최고관리자-계정). */
export class SigningInAgain extends Error {}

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

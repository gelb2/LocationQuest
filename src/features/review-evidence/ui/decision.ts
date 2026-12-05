export const decisions = { approved: '승인', needs_resubmission: '재촬영 요청', failed: '실패 처리' }
export type Decision = keyof typeof decisions

export const usualReason: Record<Decision, string> = {
  approved: '미션에 나온 것이 보입니다.',
  needs_resubmission: '미션에 나온 것이 다 보이게 다시 찍으세요.',
  failed: '다른 장소의 사진입니다.',
}

/** Resolves to false when someone else decided first. */
export async function saveDecision(photo: { id: string; version: number }, decision: Decision, reason = usualReason[decision]) {
  const result = await fetch('/api/admin/submissions/' + photo.id + '/review', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() },
    body: JSON.stringify({ stateVersion: photo.version, decision, reason }),
  })
  if (result.status === 409) return false
  if (!result.ok) throw new Error('Review was not saved')
  return true
}

import { tooMany } from '@/shared/ui/too-many'

const errors: Record<string, string> = {
  TOO_MANY_REQUESTS: tooMany,
  INVALID_PLACE_INPUT: '이름, 좌표, 가격과 날짜를 확인하세요.',
  INVALID_PLACE_TARGET: '이 장소의 입구와 상품인지 확인하세요.',
  INVALID_PLACE_REASON: '변경 사유를 적으세요.',
  STALE_PLACE_VERSION: '이 장소가 먼저 수정됐습니다. 새로고침한 뒤 비교하세요.',
  STATE_CHANGED: '다른 담당자가 먼저 처리했습니다. 새로고침하세요.',
  PLACE_ADMIN_REQUIRED: '장소 관리자 권한이 없습니다.',
  OPERATOR_AUTH_REQUIRED: '운영 로그인을 다시 하세요.',
  AUTH_REQUIRED: '로그인을 다시 하세요.',
  NOT_FOUND: '등록된 장소를 찾지 못했습니다.',
  REPORTS_PAUSED: '지금은 장소 제보를 받지 않습니다.',
}

let last = { content: '', key: '' }

export async function placeRequest(path: string, method: string, value: object) {
  const body = JSON.stringify(value)
  const content = path + body
  if (last.content !== content) last = { content, key: crypto.randomUUID() }
  const response = await fetch(path, {
    method, body, headers: { 'Content-Type': 'application/json', 'Idempotency-Key': last.key },
  })
  const result = await response.json()
  if (!response.ok) throw new Error(errors[result.code] ?? '저장 결과를 확인하지 못했습니다. 다시 시도하세요.')
  last = { content: '', key: '' }
  return result
}

export function placeMessage(error: unknown) {
  return error instanceof Error && Object.values(errors).includes(error.message)
    ? error.message : '저장 결과를 확인하지 못했습니다. 다시 시도하세요.'
}

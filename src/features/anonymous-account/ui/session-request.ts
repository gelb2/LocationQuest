import { requestProblem, serverError } from '@/shared/ui/request-problem'
import { tooMany } from '@/shared/ui/too-many'
import { within } from '@/shared/ui/within'

const errors: Record<string, string> = {
  TOO_MANY_REQUESTS: tooMany,
  INVALID_NICKNAME: '닉네임은 글자와 숫자로 2~20자를 쓰세요.',
  INVALID_PASSWORD: '비밀번호는 8자 이상으로 정하세요.',
  NICKNAME_TAKEN: '이미 쓰는 닉네임입니다. 내 닉네임이면 아래 ‘다른 계정으로 로그인’에서 여세요.',
  ALREADY_REGISTERED: '이 계정에는 닉네임이 있습니다. 새로고침하세요.',
  LOGIN_FAILED: '닉네임과 비밀번호를 확인하세요. 여러 번 틀리면 5분 뒤 다시 시도하세요.',
  RECOVERY_FAILED: '닉네임과 복구코드를 확인하세요.',
  AUTH_REQUIRED: '다시 로그인하세요.',
  NOT_FOUND: '지금은 참가할 수 없는 코스입니다.',
}

export async function sessionRequest(path: string, value: object = {}): Promise<{ recoveryCode?: string }> {
  let response
  try {
    response = await fetch(path, { method: 'POST', signal: within(15), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) })
  } catch (error) {
    throw new Error(requestProblem(error))
  }
  // A failing host answers with a page, not JSON.
  const result = await response.json().catch(() => ({})) as { code?: string; recoveryCode?: string }
  if (!response.ok) throw new Error(errors[result.code ?? ''] ?? (response.status >= 500 ? serverError : '요청을 처리하지 못했습니다. 다시 시도하세요.'))
  return result
}

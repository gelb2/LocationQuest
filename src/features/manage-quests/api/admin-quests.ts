const errors: Record<string, string> = {
  DRAFT_CHANGED: '초안이 바뀌었습니다. 새로고침한 뒤 다시 확인하세요.',
  PREVIEW_CHANGED: '미리보기와 현재 자료가 달라졌습니다. 미리보기를 다시 여세요.',
  COURSE_STATE_CHANGED: '발급 상태가 바뀌었습니다. 새로고침한 뒤 다시 확인하세요.',
  DRAFT_CREATE_CONFLICT: '프로그램과 초안 정보를 확인하세요.',
  INVALID_DRAFT_INPUT: '입력한 장소, 행동과 시간을 확인하세요.',
  INVALID_CANDIDATE_REQUEST: '장소를 1~10곳 고르고 씨앗은 영문·숫자·-·_로 40자까지 적으세요.',
  OPERATOR_AUTH_REQUIRED: '운영 로그인을 다시 하세요.',
  QUEST_OPERATOR_REQUIRED: '이 작업을 할 운영 권한이 없습니다.',
}

export async function questAdminRequest<T>(path: string, method = 'GET', body?: object): Promise<T> {
  const response = await fetch('/api/admin/' + path, {
    method, cache: 'no-store',
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  })
  const result = await response.json()
  if (!response.ok) {
    const detail = result.code === 'COURSE_INPUT_REJECTED' && typeof result.message === 'string' ? result.message : undefined
    throw new Error(detail ?? errors[result.code] ?? '요청 결과를 확인하지 못했습니다.')
  }
  return result
}

export function questAdminMessage(error: unknown) {
  return error instanceof Error ? error.message : '요청 결과를 확인하지 못했습니다.'
}

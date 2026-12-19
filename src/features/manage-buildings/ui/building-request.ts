import { tooMany } from '@/shared/ui/too-many'
import { fixtureAnswer } from './fixtures'

const errors: Record<string, string> = {
  TOO_MANY_REQUESTS: tooMany,
  BUILDING_CHANGED: '다른 곳에서 먼저 저장했습니다. 새 내용을 불러온 뒤 다시 저장하세요.',
  RELEASE_CHANGED: '다른 곳에서 먼저 올렸습니다. 새로 고친 뒤 다시 올리세요.',
  INVALID_BUILDING_SETTINGS: '범위를 벗어난 값이 있습니다. 붉게 표시한 칸을 고치세요.',
  INVALID_BUILDING_KEY: '이 건물을 찾지 못했습니다.',
  PLACE_ADMIN_REQUIRED: '장소 관리자 권한이 없습니다.',
  OPERATOR_AUTH_REQUIRED: '운영 로그인을 다시 하세요.',
  AUTH_REQUIRED: '로그인을 다시 하세요.',
  NOT_FOUND: '이 건물을 찾지 못했습니다.',
  PAYLOAD_TOO_LARGE: '설정이 너무 큽니다. 간판과 층 구분을 줄이세요.',
}
const fallback = '결과를 확인하지 못했습니다. 다시 시도하세요.'

export class BuildingError extends Error {
  constructor(message: string, readonly code: string) { super(message) }
}

/** The answer of /api/admin/buildings. While the server has no such route (a development build), the test answers of fixtures.ts stand in. */
export async function buildingRequest<T>(path: string, method = 'GET', value?: object): Promise<T> {
  const body = value && JSON.stringify(value)
  let response: Response
  try {
    response = await fetch(path, { method, body, headers: body ? { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() } : undefined })
  } catch {
    throw new BuildingError(fallback, 'NETWORK')
  }
  const type = response.headers.get('content-type') ?? ''
  if (!type.includes('json')) {
    if (process.env.NODE_ENV !== 'production') {
      try {
        const test = fixtureAnswer(path, method, value)
        if (test) return test as T
      } catch (error) {
        const code = String((error as { code?: string }).code ?? '')
        throw new BuildingError(errors[code] ?? fallback, code)
      }
    }
    throw new BuildingError(fallback, 'NO_ANSWER')
  }
  const result = await response.json()
  if (!response.ok) throw new BuildingError(errors[result.code] ?? fallback, String(result.code ?? response.status))
  return result as T
}

export const buildingMessage = (error: unknown) => error instanceof Error ? error.message : fallback

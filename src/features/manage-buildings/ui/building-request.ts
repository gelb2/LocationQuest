import { tooMany } from '@/shared/ui/too-many'

const errors: Record<string, string> = {
  TOO_MANY_REQUESTS: tooMany,
  BUILDING_CHANGED: '다른 곳에서 먼저 저장했습니다. 새 내용을 불러온 뒤 다시 저장하세요.',
  RELEASE_CHANGED: '다른 곳에서 먼저 올렸습니다. 새로 고친 뒤 다시 올리세요.',
  INVALID_SETTINGS: '범위를 벗어난 값이 있습니다. 붉게 표시한 칸을 고치세요.',
  IDENTITY_REQUIRED: '이 건물은 아직 기록에 없어 저장할 수 없습니다. 지도에서 다시 골라 주세요.',
  TILE_UNKNOWN: '이 건물이 든 조각을 알 수 없어 올릴 수 없습니다.',
  AUTO_MISSING: '이 조각의 자동 설정 파일이 저장소에 없어 올리지 못했습니다.',
  MERGED_INVALID: '같은 조각에 자동 설정과 합치면 범위를 벗어나는 건물이 있어 올리지 못했습니다. 층수와 높이, 간판 높이를 확인하세요.',
  TILE_TOO_LARGE: '합친 설정이 올릴 수 있는 크기를 넘었습니다.',
  UNUSED_REASON_REQUIRED: '아직 쓸지 정하지 않은 사진이 있습니다. 사진마다 쓰기 또는 안 쓰는 자료로 두기를 누른 뒤 저장하세요.',
  MODEL_MISSING: '이 모형 파일이 없습니다.',
  REASON_REQUIRED: '이유를 적으세요.',
  PLACE_ADMIN_REQUIRED: '장소 관리자 권한이 없습니다.',
  OPERATOR_AUTH_REQUIRED: '운영 로그인을 다시 하세요.',
  AUTH_REQUIRED: '로그인을 다시 하세요.',
  NOT_FOUND: '건물을 찾지 못했습니다.',
  INVALID_KEY: '편집기가 받지 않는 형식의 건물 번호입니다.',
  STORE_UNAVAILABLE: '파일 저장소에 연결하지 못했습니다.',
  TEMPORARY_ERROR: '서버가 잠시 응답하지 못했습니다.',
}
export const loadFailed = '불러오지 못했습니다.'
const offline = '서버에 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 누르세요.'

export class BuildingError extends Error {
  constructor(message: string, readonly code: string) { super(message) }
}

/** The answer of /api/admin/buildings. A missing route, a network error or an error answer throws with a sentence for the screen: a save that failed
 * never says that something could not be loaded, and a reason without its own sentence shows its code. */
export async function buildingRequest<T>(path: string, method = 'GET', value?: object): Promise<T> {
  const body = value && JSON.stringify(value)
  const failed = (reason: string) => method === 'GET' ? loadFailed : `요청을 처리하지 못했습니다. 이유: ${reason}`
  let response: Response
  try {
    response = await fetch(path, { method, body, headers: body ? { 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() } : undefined })
  } catch {
    throw new BuildingError(method === 'GET' ? loadFailed : offline, 'NETWORK')
  }
  if (!(response.headers.get('content-type') ?? '').includes('json')) throw new BuildingError(failed(`서버 응답 ${response.status}`), 'NO_ANSWER')
  const result = await response.json()
  if (!response.ok) throw new BuildingError(errors[result.code] ?? failed(String(result.code ?? response.status)), String(result.code ?? response.status))
  return result as T
}

export const buildingMessage = (error: unknown) => error instanceof Error ? error.message : loadFailed

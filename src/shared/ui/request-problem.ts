/** No answer came back: the phone is offline, or the connection dropped on the way. */
export const unreachable = '인터넷 연결을 확인하고 다시 누르세요.'
/** The request gave up after its time limit. Every request a participant repeats here is safe to send again. */
export const slowServer = '서버 응답이 늦습니다. 다시 누르세요.'
/** A 5xx: the server, or the host in front of it, failed to answer this time. */
export const serverError = '서버에 문제가 생겼습니다. 잠시 뒤 다시 누르세요.'

/** The JSON a failed response carries. A failing host may send a page instead, which reads as no code. */
export async function answerOf(response: Response): Promise<{ code?: string }> {
  return response.json().catch(() => ({}))
}

/** What to tell for a request that threw, or for an answer the screen cannot use. */
export function requestProblem(error: unknown) {
  if (error instanceof DOMException && (error.name === 'TimeoutError' || error.name === 'AbortError')) return slowServer
  if (!navigator.onLine || error instanceof TypeError) return unreachable
  return serverError
}

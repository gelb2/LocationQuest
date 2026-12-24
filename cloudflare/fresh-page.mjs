// 정본: [메모리와 끊김](../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// Safari는 같은 사이트의 다음 화면을 앞 화면과 같은 프로세스에서 연다. 앞 지도의 1.6GB가 남은 채 새 지도를 올리면 아이폰이 탭을 닫는다.
// Cross-Origin-Opener-Policy가 앞 화면과 다르면 브라우저는 새 프로세스에서 연다. 쿠키에 적힌 앞 화면의 값과 다른 쪽을 보낸다.
const policies = ['same-origin', 'same-origin-allow-popups']
export const pageCookie = 'lq_page'

export function freshPage(request, answer) {
  const last = new RegExp(`(?:^|;\\s*)${pageCookie}=([01])`).exec(request.headers.get('cookie') ?? '')?.[1], next = last === '0' ? 1 : 0
  const response = new Response(answer.body, answer)
  response.headers.set('Cross-Origin-Opener-Policy', policies[next])
  // 쿠키마다 답이 다르므로 화면 자체는 두고 쓰지 않는다.
  response.headers.set('Cache-Control', 'private, no-store')
  response.headers.append('Set-Cookie', `${pageCookie}=${next}; Path=/; Secure; SameSite=Lax`)
  return response
}

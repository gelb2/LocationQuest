export default function NotFound() {
  return <section className="sheet operator-sheet narrow">
    <h1>운영 화면을 열 수 없습니다</h1>
    <p>로그인하지 않았거나, 인증 앱 코드를 넣은 지 30분이 지났거나, 이 화면의 역할이 없습니다.</p>
    {/* A new document, so the frame draws again after the sign-in. */}
    <p><a className="button" href="/admin/login">운영 로그인</a></p>
  </section>
}

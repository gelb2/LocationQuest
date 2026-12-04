import { ButtonLink } from '@/shared/ui/ButtonLink'

export default function NotFound() {
  return <section className="sheet">
    <h1>운영 화면을 열 수 없습니다</h1>
    <p>인증 앱 확인이 끝났거나 이 화면의 권한이 없습니다.</p>
    <ButtonLink href="/admin">운영 로그인</ButtonLink>
  </section>
}

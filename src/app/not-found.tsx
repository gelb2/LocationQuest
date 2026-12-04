import { ButtonLink } from '@/shared/ui/ButtonLink'

export default function NotFound() {
  return <section className="sheet">
    <h1>화면을 찾을 수 없습니다</h1>
    <p>주소가 바뀌었거나 볼 수 있는 권한이 없습니다. 운영 화면은 인증 앱 확인 뒤에 열립니다.</p>
    <ButtonLink href="/">처음 화면</ButtonLink>
  </section>
}

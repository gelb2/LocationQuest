import { ButtonLink } from '@/shared/ui/ButtonLink'

export default function NotFound() {
  return <section className="sheet">
    <h1>화면을 찾을 수 없습니다</h1>
    <p>주소가 바뀌었거나 이 계정으로 볼 수 없는 화면입니다.</p>
    <ButtonLink href="/">첫 화면으로</ButtonLink>
  </section>
}

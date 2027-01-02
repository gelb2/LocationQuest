import { ButtonLink } from '@/shared/ui/ButtonLink'
import { Say, SayTitle } from '@/shared/ui/Say'

export default function NotFound() {
  return <section className="sheet">
    <SayTitle text="화면을 찾을 수 없습니다" />
    <h1><Say text="화면을 찾을 수 없습니다" /></h1>
    <p><Say text="주소가 바뀌었거나 이 계정으로 볼 수 없는 화면입니다." /></p>
    <ButtonLink href="/"><Say text="첫 화면으로" /></ButtonLink>
  </section>
}

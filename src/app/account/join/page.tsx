import { fullGame } from '@/shared/service'
import { notFound } from 'next/navigation'
import { connection } from 'next/server'
import { JoinForm } from '@/features/manage-programs'

export const metadata = { title: '프로그램 참가', robots: { index: false } }

export default async function JoinProgram() {
  // Rendered for each request, so the page carries the script nonce. [브라우저 BFF와 응답](../../../../OPERATOR-SECURITY-CANON.md#브라우저-bff와-응답)
  // The pause (src/shared/service.ts) is read then too, so the build does not keep the answer it had.
  await connection()
  if (!fullGame()) notFound()
  return <section className="sheet narrow">
    <h1>프로그램 참가</h1>
    <p>운영자에게 받은 참가 코드를 넣으세요.</p>
    <JoinForm />
  </section>
}

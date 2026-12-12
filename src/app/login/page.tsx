import { connection } from 'next/server'
import { fullGame } from '@/shared/service'
import { redirect, notFound } from 'next/navigation'
import { accountProfile } from '@/entities/account/web.server'
import { AccountForm, afterSignIn } from '@/features/anonymous-account'
import { readActor } from '@/shared/server/auth'
import Link from '@/shared/ui/Link'

// 정본: [익명 계정](../../../WEB-ARCHITECTURE-CANON.md#익명-계정) · [PRD LQ-06](../../../PRD.md#첫-시험-범위)
export const metadata = { title: '로그인', robots: { index: false } }

export default async function LogIn({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  // Paused with the game (src/shared/service.ts). Read per request, so the build does not keep the answer it had.
  await connection()
  if (!fullGame()) notFound()
  const next = afterSignIn((await searchParams).next)
  const actor = await readActor()
  const profile = actor && await accountProfile(actor.accountId)
  if (profile?.nickname) redirect(next)
  const signUp = '/signup' + (next === '/' ? '' : '?next=' + encodeURIComponent(next))
  return <section className="sheet entry">
    <h1>로그인</h1>
    {actor && <p>가입하지 않고 한 기록은 다른 닉네임으로 로그인하면 이 기기에서 다시 열 수 없습니다. 이어 가려면 <Link href={signUp}>회원가입</Link>하세요.</p>}
    <AccountForm mode="login" next={next} />
    <details><summary>비밀번호를 잊었습니다</summary>
      <p>가입할 때 받은 복구코드로 새 비밀번호를 정합니다.</p>
      <AccountForm mode="recover" next={next} />
    </details>
    <p className="back">처음이면 <Link href={signUp}>회원가입</Link></p>
  </section>
}

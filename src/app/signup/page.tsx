import { connection } from 'next/server'
import { fullGame } from '@/shared/service'
import { redirect, notFound } from 'next/navigation'
import { accountProfile } from '@/entities/account/web.server'
import { afterSignIn, SignUpForm } from '@/features/anonymous-account'
import { readActor } from '@/shared/server/auth'
import Link from '@/shared/ui/Link'

// 정본: [익명 계정](../../../WEB-ARCHITECTURE-CANON.md#익명-계정) · [PRD LQ-06](../../../PRD.md#첫-시험-범위)
export const metadata = { title: '회원가입', robots: { index: false } }

export default async function SignUp({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  // Paused with the game (src/shared/service.ts). Read per request, so the build does not keep the answer it had.
  await connection()
  if (!fullGame()) notFound()
  const next = afterSignIn((await searchParams).next)
  const actor = await readActor()
  const profile = actor && await accountProfile(actor.accountId)
  if (profile?.nickname) redirect(next)
  return <section className="sheet entry">
    <h1>회원가입</h1>
    <p>{actor ? '지금까지 찾은 장소와 점수가 이 닉네임으로 이어집니다. ' : ''}닉네임은 순위에 보입니다.</p>
    <SignUpForm next={next} />
    <p className="back">이미 가입했으면 <Link href={'/login' + (next === '/' ? '' : '?next=' + encodeURIComponent(next))}>로그인</Link></p>
  </section>
}

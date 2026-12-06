'use client'
// 정본: [익명 계정](../../../WEB-ARCHITECTURE-CANON.md#익명-계정) · [UI](../../../design/UI-CANON.md#화면-배치)
import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import Link from './Link'
import { SignOutForm } from './SignOutForm'

const changed = 'lq-account'

/** Tells the header that the sign-in changed without a page load: after signing up or logging in. */
export const announceAccount = () => window.dispatchEvent(new Event(changed))

/**
 * The header's sign-in links: 로그인 · 회원가입 until a nickname is signed up, then the nickname and 로그아웃. The page may be one made
 * ahead for every visitor, so the header asks for the name after it loads.
 */
export function AccountLinks() {
  const path = usePathname()
  const [name, setName] = useState<string | null>()
  useEffect(() => {
    let live = true
    const read = () => fetch('/api/me/name', { cache: 'no-store' }).then(answer => answer.ok ? answer.json() : {})
      .then(({ nickname }: { nickname?: string | null }) => live && setName(nickname ?? null), () => live && setName(null))
    void read()
    window.addEventListener(changed, read)
    return () => {
      live = false
      window.removeEventListener(changed, read)
    }
  }, [])
  const chat = <Link className="chat-link" href="/chat">AI 채팅</Link>
  if (name === undefined) return <div className="account-links">{chat}</div>
  if (name) return <div className="account-links">{chat}<Link href="/account">{name}</Link><SignOutForm action="/api/session/end" label="로그아웃" className="sign-out" /></div>
  const back = path && !/^\/(?:login|signup)$/u.test(path) ? '?next=' + encodeURIComponent(path) : ''
  return <div className="account-links">{chat}<Link href={'/login' + back}>로그인</Link><span aria-hidden="true">·</span><Link href={'/signup' + back}>회원가입</Link></div>
}

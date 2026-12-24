import Link from 'next/link'
import type { CopyKind } from '../contract'

const tabs: [CopyKind, string, string][] = [['ticker', '/admin/argos-copy', '티커'], ['talk', '/admin/argos-copy/talk', '말풍선과 로그']]

export function CopyTabs({ now }: { now: CopyKind }) {
  return <nav className="argos-tabs" aria-label="문구 종류">{tabs.map(([kind, href, label]) =>
    <Link key={kind} href={href} aria-current={kind === now ? 'page' : undefined}>{label}</Link>)}</nav>
}

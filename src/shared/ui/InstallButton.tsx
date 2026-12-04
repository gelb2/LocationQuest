'use client'

import { useSyncExternalStore } from 'react'

type Invitation = Event & { prompt: () => Promise<unknown> }
let invitation: Invitation | null = null
const listeners = new Set<() => void>()

function keep(next: Invitation | null) {
  invitation = next
  listeners.forEach(changed => changed())
}

// The browser sends this once for each page load, often before the button is on the screen.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault()
    keep(event as Invitation)
  })
  window.addEventListener('appinstalled', () => keep(null))
}

function way() {
  if (window.matchMedia('(display-mode: standalone)').matches) return 'none'
  if (invitation) return 'button'
  return /iPhone|iPad/u.test(navigator.userAgent) ? 'share' : 'none'
}

export function InstallButton() {
  const current = useSyncExternalStore(changed => {
    listeners.add(changed)
    return () => listeners.delete(changed)
  }, way, () => 'none')
  if (current === 'share') return <p className="fine">브라우저의 공유 버튼에서 ‘홈 화면에 추가’를 누르면 앱처럼 열립니다.</p>
  return current === 'button' && <button type="button" className="secondary wide" onClick={() => void invitation?.prompt()}>홈 화면에 추가</button>
}

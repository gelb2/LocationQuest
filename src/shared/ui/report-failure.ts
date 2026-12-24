import { failureScreens, type FailureKind } from '../failures'

const store = 'lq-failures'
const seen = new Set<string>()
let waiting: string[] = []

function keep(next: string[]) {
  waiting = next
  try {
    localStorage.setItem(store, JSON.stringify(next))
  } catch { /* A private window may refuse. The list still waits in this page. */ }
}

/** Counts each kind once for each screen. Failures wait 20 seconds to be sent together, or until the next visit when there is no connection. */
export function reportFailure(kind: FailureKind) {
  const screen = window.location.pathname.split('/')[1], failure = [kind, screen, process.env.LQ_BUILD].join(' ')
  if (!Object.hasOwn(failureScreens, screen) || seen.has(failure)) return
  seen.add(failure)
  if (!waiting.length) setTimeout(sendFailures, 20_000)
  keep([...waiting, failure].slice(-20))
}

export async function sendFailures() {
  const failures = waiting
  if (!failures.length || !navigator.onLine) return
  keep([])
  const answer = await fetch('/api/failures', { method: 'POST', body: JSON.stringify({ failures }), keepalive: true }).catch(() => undefined)
  if (!answer || answer.status >= 500) keep([...failures, ...waiting].slice(-20))
}

/** An error of this site, not of an extension or of the app around the page. */
function broken(error: unknown) {
  if (navigator.onLine && error instanceof Error && error.stack?.includes('/_next/')) reportFailure('script_failed')
}

export function watchFailures() {
  const failed = (event: ErrorEvent) => broken(event.error), rejected = (event: PromiseRejectionEvent) => broken(event.reason)
  const leaving = () => void (document.hidden && sendFailures())
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(store) ?? '[]')
    waiting = Array.isArray(kept) ? kept.filter(line => typeof line === 'string').slice(-20) : []
  } catch { /* Nothing was kept. */ }
  void sendFailures()
  window.addEventListener('error', failed)
  window.addEventListener('unhandledrejection', rejected)
  document.addEventListener('visibilitychange', leaving)
  return () => {
    window.removeEventListener('error', failed)
    window.removeEventListener('unhandledrejection', rejected)
    document.removeEventListener('visibilitychange', leaving)
  }
}

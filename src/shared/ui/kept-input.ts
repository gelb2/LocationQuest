// 정본: [편집 입력 보존](../../../OPERATOR-SECURITY-CANON.md#퀘스트-관리와-판본)
/**
 * Input that failed to save, kept in this tab's sessionStorage under the sign-in, the thing being edited and its version.
 * Another tab, another sign-in or a newer version never sees it.
 */
const prefix = 'lq-kept:'

export function keptKey(owner: string, ...parts: string[]) {
  return prefix + [owner, ...parts].join(':')
}

export function keepInput(key: string, value: unknown) {
  try { sessionStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), value })) } catch { /* storage full or off */ }
}

export function readKept<T>(key: string): { savedAt: number; value: T } | undefined {
  try {
    const text = sessionStorage.getItem(key)
    return text ? JSON.parse(text) : undefined
  } catch {
    return undefined
  }
}

export function forgetInput(key: string) {
  try { sessionStorage.removeItem(key) } catch { /* storage off */ }
}

/** Drops what an earlier sign-in kept, and older versions of the same thing, so only `key` can be offered back. */
export function forgetOthers(owner: string, thing: string, key: string) {
  try {
    for (const name of Object.keys(sessionStorage)) {
      if (!name.startsWith(prefix) || name === key) continue
      if (!name.startsWith(prefix + owner + ':') || name.startsWith(prefix + owner + ':' + thing + ':')) sessionStorage.removeItem(name)
    }
  } catch { /* storage off */ }
}

/** Signing out drops everything this tab kept, so whoever signs in next in the tab is offered nothing. */
export function forgetAllInput() {
  try {
    for (const name of Object.keys(sessionStorage)) if (name.startsWith(prefix)) sessionStorage.removeItem(name)
  } catch { /* storage off */ }
}

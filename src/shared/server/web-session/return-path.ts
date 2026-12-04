const allowed = /^\/(?:(?:runs|quests)\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}|places\/report)$/u

export function returnPath(value: unknown) {
  return typeof value === 'string' && allowed.test(value) ? value : undefined
}

export function signInPage(path: string) {
  return '/?next=' + encodeURIComponent(path)
}

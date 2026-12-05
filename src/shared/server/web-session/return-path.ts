const allowed = /^\/(?:(?:runs|quests)\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}|places\/report)$/u
// The AI connection screen comes back with the authorization request it was opened with: same origin, query characters only.
const connect = /^\/account\/connect\?[A-Za-z0-9\-._~%!$&'()*+,;=:@/?]{1,1800}$/u

export function returnPath(value: unknown) {
  return typeof value === 'string' && (allowed.test(value) || connect.test(value)) ? value : undefined
}

export function signInPage(path: string) {
  return '/?next=' + encodeURIComponent(path)
}

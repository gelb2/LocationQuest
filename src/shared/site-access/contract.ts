// 정본: [사이트 접근 암호](../../../OPERATOR-SECURITY-CANON.md#사이트-접근-암호)
const origin = 'https://locationquest.invalid'

export function accessReturnPath(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.length > 4096 || /[\\#\u0000-\u0020\u007f]/u.test(value)) return '/'
  const url = URL.parse(value, origin)
  if (!url || url.origin !== origin) return '/'
  try {
    const path = decodeURIComponent(url.pathname)
    if (path.startsWith('//') || /[\\\u0000-\u001f\u007f]/u.test(path) || /^\/access\/*$/u.test(path)) return '/'
  } catch {
    return '/'
  }
  return url.pathname + url.search
}

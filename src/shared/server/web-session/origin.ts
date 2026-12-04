export function webOrigin() {
  const value = process.env.LOCATIONQUEST_WEB_ORIGIN
  if (!value) return undefined
  const url = URL.parse(value)
  return url?.protocol === 'https:' && url.origin === value.replace(/\/$/u, '') ? url.origin : undefined
}

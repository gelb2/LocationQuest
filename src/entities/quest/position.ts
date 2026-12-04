export type Reading = GeolocationPosition | 'denied' | 'lost'

const listeners = new Set<(reading: Reading) => void>()
let watch: number | null = null
let latest: GeolocationPosition | null = null

/** One browser watch feeds every part of the screen. Returns a function that stops listening. */
export function followPosition(listener: (reading: Reading) => void) {
  if (!('geolocation' in navigator)) {
    listener('lost')
    return () => undefined
  }
  listeners.add(listener)
  if (latest && Date.now() - latest.timestamp < 30_000) listener(latest)
  watch ??= navigator.geolocation.watchPosition(position => {
    latest = position
    listeners.forEach(report => report(position))
  }, error => listeners.forEach(report => report(error.code === error.PERMISSION_DENIED ? 'denied' : 'lost')),
    { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 })
  return () => {
    listeners.delete(listener)
    if (listeners.size || watch === null) return
    navigator.geolocation.clearWatch(watch)
    watch = null
  }
}

/** A standing phone may report nothing new, so the last reading of the open watch still counts for a minute. */
export function positionNow(): Promise<GeolocationCoordinates | null> {
  const recent = (age: number) => latest && Date.now() - latest.timestamp <= age ? latest.coords : null
  const now = recent(10_000)
  if (now || !('geolocation' in navigator)) return Promise.resolve(now)
  return new Promise(resolve => navigator.geolocation.getCurrentPosition(
    ({ coords }) => resolve(coords), () => resolve(recent(60_000)), { enableHighAccuracy: true, maximumAge: 0, timeout: 4_000 }))
}

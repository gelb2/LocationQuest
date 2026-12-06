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

/** Close enough to compare with a walking time. Some in-app browsers never answer, which is reported as `silent`. */
export function roughPosition(): Promise<GeolocationCoordinates | null | 'silent'> {
  if (latest && Date.now() - latest.timestamp < 60_000) return Promise.resolve(latest.coords)
  if (!('geolocation' in navigator)) return Promise.resolve(null)
  return new Promise(resolve => {
    setTimeout(resolve, 15_000, 'silent')
    navigator.geolocation.getCurrentPosition(({ coords }) => resolve(coords), () => resolve(null), { maximumAge: 60_000, timeout: 5_000 })
  })
}

/** A moving phone keeps reporting, so a reading from the last half minute is where it stands. After that a new one gets four seconds,
    and a browser that never answers does not hold the photo back. An older reading is never sent: automatic approval only takes a
    position measured within 30 seconds of the photo (QUEST-SYSTEM-CANON.md#촬영-반경과-메타데이터). */
export function positionNow(): Promise<GeolocationCoordinates | null> {
  const recent = () => latest && Date.now() - latest.timestamp <= 30_000 ? latest.coords : null
  const now = recent()
  if (now || !('geolocation' in navigator)) return Promise.resolve(now)
  return new Promise(resolve => {
    setTimeout(() => resolve(recent()), 6_000)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve(coords), () => resolve(recent()), { enableHighAccuracy: true, maximumAge: 0, timeout: 4_000 })
  })
}

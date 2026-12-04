export type Spot = { latitude: number; longitude: number }

export const approvalRadius = 15
export const metersPerMinute = 63
const detour = 1.35

export function metersBetween(a: Spot, b: Spot) {
  const radians = Math.PI / 180
  const across = Math.sin((b.longitude - a.longitude) * radians / 2), along = Math.sin((b.latitude - a.latitude) * radians / 2)
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(
    along * along + Math.cos(a.latitude * radians) * Math.cos(b.latitude * radians) * across * across)))
}

/** Minutes on foot for a straight-line distance, with the same detour the mission time limits use. */
export function walkMinutes(meters: number) {
  return Math.max(1, Math.ceil(meters * detour / metersPerMinute))
}

export function distanceLabel(meters: number) {
  return meters < 1000 ? Math.round(meters) + 'm' : (meters / 1000).toFixed(1) + 'km'
}

/** The 3D map covers the Gyeongan riverside only. */
export function onGameMap({ latitude, longitude }: Spot) {
  return latitude > 37.4079 && latitude < 37.4152 && longitude > 127.2541 && longitude < 127.2667
}

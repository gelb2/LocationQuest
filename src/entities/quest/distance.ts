export type Spot = { latitude: number; longitude: number }

export const approvalRadius = 15

export function metersBetween(a: Spot, b: Spot) {
  const radians = Math.PI / 180
  const across = Math.sin((b.longitude - a.longitude) * radians / 2), along = Math.sin((b.latitude - a.latitude) * radians / 2)
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(
    along * along + Math.cos(a.latitude * radians) * Math.cos(b.latitude * radians) * across * across)))
}

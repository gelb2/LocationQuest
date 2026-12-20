// 정본: [도시별 지도 자료](../../../INFRASTRUCTURE-MIGRATION-CANON.md#도시별-지도-자료)
// The cities the game map opens and the box each covers, as game-map/geodata/cities.json gives them; verification/check-city-map.mjs compares the two.
import cities from './cities.json' with { type: 'json' }

export type City = keyof typeof cities
export const defaultCity: City = 'gwangju'
export const cityIds = Object.keys(cities) as [City, ...City[]]

type Point = { latitude: number; longitude: number }
const inside = ([west, south, east, north]: number[], { latitude, longitude }: Point) =>
  longitude >= west && longitude <= east && latitude >= south && latitude <= north

// The boxes overlap over 송파·강동 and 남한산성. There Seoul ends at 127.1614° E and Gwangju begins at 127.1756° (행정동 2026-10-01).
const seoulEnds = 127.168

/** The city a point lies in. Where the two boxes overlap, the line between the cities decides. A point in no box is Gwangju's. */
export function cityAt(point: Point): City {
  if (inside(cities.seoul.bbox, point) && point.longitude < seoulEnds) return 'seoul'
  if (inside(cities[defaultCity].bbox, point)) return defaultCity
  return cityIds.find(city => inside(cities[city].bbox, point)) ?? defaultCity
}

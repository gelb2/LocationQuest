// 정본: [도시별 지도 자료](../../../INFRASTRUCTURE-MIGRATION-CANON.md#도시별-지도-자료)
// The cities the game map opens and the box each covers, as game-map/geodata/cities.json gives them; verification/check-city-map.mjs compares the two.
import cities from './cities.json' with { type: 'json' }

export type City = keyof typeof cities
export const defaultCity: City = 'gwangju'
export const cityIds = Object.keys(cities) as [City, ...City[]]

type Point = { latitude: number; longitude: number }
const inside = ([west, south, east, north]: number[], { latitude, longitude }: Point) =>
  longitude >= west && longitude <= east && latitude >= south && latitude <= north

/**
 * The city a point lies in. Gwangju's box comes first: where the boxes overlap (Seoul's south-east edge holds 남한산성), the point
 * stays in Gwangju as every place did before Seoul. A point in no box is Gwangju's too.
 */
export function cityAt(point: Point): City {
  if (inside(cities[defaultCity].bbox, point)) return defaultCity
  return cityIds.find(city => inside(cities[city].bbox, point)) ?? defaultCity
}

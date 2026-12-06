import { gwangjuDongs } from './dong-outlines'

const inside = (ring: [number, number][], latitude: number, longitude: number) => {
  let odd = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j]
    if ((yi > latitude) !== (yj > latitude) && longitude < (xj - xi) * (latitude - yi) / (yj - yi) + xi) odd = !odd
  }
  return odd
}

/** The administrative dong (읍·면·동) of 경기도 광주시 that holds the point, or undefined outside the city. Holes count by even-odd. */
export function dongAt(latitude: number, longitude: number) {
  return gwangjuDongs.find(dong => dong.rings.filter(ring => inside(ring, latitude, longitude)).length % 2 === 1)?.name
}

export const mapQuery = ['city', 'battle', 'view', 'region', 'at', 'spot', 'run', 'course', 'stop', 'event', 'light', 'clock', 'date', 'scene', 'operation']
export const mapPage = '/game-map/index.html'
export const hasMapEntry = searchParams => mapQuery.some(key => searchParams.has(key))

export function mapEntry(searchParams, fullGame) {
  if (fullGame && !mapQuery.some(key => key !== 'region' && searchParams.has(key))) return null
  return hasMapEntry(searchParams) ? mapPage : '/game-map/home.html'
}

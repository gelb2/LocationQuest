const mapQuery = ['city', 'battle', 'view', 'region', 'at', 'spot', 'run', 'light', 'clock', 'date', 'scene']

export function mapEntry(searchParams, fullGame) {
  if (fullGame && !mapQuery.some(key => key !== 'region' && searchParams.has(key))) return null
  return mapQuery.some(key => searchParams.has(key)) ? '/game-map/index.html' : '/game-map/home.html'
}

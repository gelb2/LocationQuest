export const mapQuery = ['city', 'battle', 'view', 'region', 'at', 'spot', 'run', 'course', 'stop', 'event', 'light', 'clock', 'date', 'scene', 'operation']
export const mapPage = '/game-map/index.html'
export const homePage = '/game-map/home.html'
export const explorePage = '/game-map/explore.html'
export const battlePage = '/game-map/battle.html'
export const hasMapEntry = searchParams => mapQuery.some(key => searchParams.has(key))

export function mapEntry(searchParams, fullGame) {
  if (fullGame && !mapQuery.some(key => key !== 'region' && searchParams.has(key))) return null
  return hasMapEntry(searchParams) ? mapPage : homePage
}

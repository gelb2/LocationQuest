export const mapQuery = ['city', 'battle', 'view', 'region', 'at', 'spot', 'run', 'course', 'stop', 'event', 'light', 'clock', 'date', 'scene', 'operation']
export const mapPage = '/game-map/index.html'
export const homePage = '/game-map/home.html'
export const explorePage = '/game-map/explore.html'
export const battlePage = '/game-map/battle.html'
export const hasMapEntry = searchParams => mapQuery.some(key => searchParams.has(key))

export function standaloneEntry(mode) {
  if (mode === 'explore') return explorePage + '?city=seoul&view=3d'
  if (mode === 'battle') return battlePage + '?city=seoul&view=3d&battle=1'
}

export const standaloneTools = ['operation', 'tiles', 'argos', 'editor', 'still', 'scene', 'debug', 'measure', 'cheat', 'seed', 'tool']

export const webStandaloneHosts = {
  'atlas.sass.studio': 'explore',
  'breach.sass.studio': 'battle',
}

export function webStandaloneMode(hostname) {
  return hostname ? webStandaloneHosts[String(hostname).toLowerCase().replace(/\.$/u, '')] : undefined
}

export function webStandaloneTitle(mode) {
  if (mode === 'explore') return 'Seoul Atlas'
  if (mode === 'battle') return 'Seoul Breach'
}

export function standaloneQuery(query) {
  const cities = query.getAll('city'), views = query.getAll('view')
  return cities.length === 1 && ['seoul', 'gwangju'].includes(cities[0]) && views.length === 1 &&
    !standaloneTools.some(key => query.has(key))
}

export function mapEntry(searchParams, fullGame) {
  if (fullGame && !mapQuery.some(key => key !== 'region' && searchParams.has(key))) return null
  return hasMapEntry(searchParams) ? mapPage : homePage
}

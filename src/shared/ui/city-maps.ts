// 정본: [화면 배치](../../../design/UI-CANON.md#화면-배치) · [서비스 화면](../../../design/UI-CANON.md#서비스-화면)
import seoulRegions from '../../../game-map/geodata/cities/seoul/regions.json' with { type: 'json' }

/** The game map of each city, at the addresses the map's own city keys open (game-map/src/city-switch.js). */
export const cityMaps = {
  gwangju: '/game-map/index.html?city=gwangju&view=3d',
  seoul: '/game-map/index.html?city=seoul&view=3d',
} as const

/** The draft of the game mode, a page of its own (public/game-mode). */
export const gameMode = '/game-mode'

/** The same tank on the terrain, roads, water, bridges and buildings of Gwangju: driven by hand, or fighting by itself. */
export const gwangjuBattle = { drive: '/game-mode?field=gwangju', auto: '/game-mode?field=gwangju&sim=1&seed=2' } as const

/** What each city's map holds, for the first screen. Seoul's regions are read from the map's own list when the site is built, so a
 * region the map gains shows here with the next build; every one of them is named. */
export const cityAreas = {
  gwangju: '경기도 광주시 전역',
  seoul: seoulRegions.map(region => region.title).join(' · '),
} as const

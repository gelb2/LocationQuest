// 정본: [화면 배치](../../../design/UI-CANON.md#화면-배치) · [서비스 화면](../../../design/UI-CANON.md#서비스-화면)

/** The game map of each city, at the addresses the map's own city keys open (game-map/src/city-switch.js). */
export const cityMaps = {
  gwangju: '/game-map/index.html?city=gwangju&view=3d',
  seoul: '/game-map/index.html?city=seoul&view=3d',
} as const

/** The draft of the game mode, a page of its own (public/game-mode). */
export const gameMode = '/game-mode'

/** The same tank on the game map of each city. It fights by itself and gives way to the hand that drives it. */
export const cityBattles = { gwangju: `${cityMaps.gwangju}&battle=1`, seoul: `${cityMaps.seoul}&battle=1` } as const

/** What each city's map holds, for the first screen. Every tile of both cities is made. */
export const cityAreas = {
  gwangju: '광주시 전역, 동 16곳',
  seoul: '서울시 25개 구 전역',
} as const

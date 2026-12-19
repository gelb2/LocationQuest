// 정본: [화면 배치](../../../design/UI-CANON.md#화면-배치)
/** The game map of each city, at the addresses the map's own city keys open (game-map/src/city-switch.js). */
export const cityMaps = {
  gwangju: '/game-map/index.html?city=gwangju&view=3d',
  seoul: '/game-map/index.html?city=seoul&view=3d',
} as const

/** The draft of the game mode, a page of its own (public/game-mode). */
export const gameMode = '/game-mode/index.html'

/** What each city's map holds, for the first screen. Seoul's names follow game-map/geodata/cities/seoul/regions.json
 * (verification/check_service_screens.py compares them). */
export const cityAreas = {
  gwangju: '경기도 광주시 전역',
  seoul: ['남산', '종로·광화문', '강남역·신논현', '동대문·흥인지문', '홍대', '삼성·코엑스'],
} as const

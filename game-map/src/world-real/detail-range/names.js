// 정본: [거리별로 그리는 것](../../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 거리에 따라 그리는 작은 부품의 이름과 층.
export const detailReach = 320;
/** 자유모드의 눈이 이 높이(m)보다 높이 물러나면 발밑의 작은 부품도 모두 그리는 거리 밖이다. 짓지도 그리지도 않는다. camera.js 가 `userData.mapHigh` 로 알린다. */
export const detailHeight = 400;
export const detailLayer = 1;
// Surfaces that face only the sky: roofs, paint on the road, bridge decks. A camera below the water, which draws the river's mirror, sees only their backs.
export const skywardLayer = 2;
// Trims and fixtures that cannot be made out from far away. Walls, roofs, roads and woods always stay in their merged form.
export const detailNames = new Set(['Building trims', 'Shop trims', 'Shop glass', 'Shop signs', 'Blade signs',
  'Guard fences', 'Street walls', 'Rails', 'Sleepers', 'Rail fittings', 'Rail parapets', 'Bank stones', 'Road kerbs', 'Street posts', 'Street lamps', 'Signal light', 'Shelter glass', 'Bus stops', 'Bus stop names', 'Wall letters', 'Car paint', 'Coach', 'Utility poles', 'Street signs', 'Street boxes']);

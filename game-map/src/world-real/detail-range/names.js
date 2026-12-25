// 정본: [거리별로 그리는 것](../../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 거리에 따라 그리는 작은 부품의 이름과 층.
export const detailReach = 320;
export const detailLayer = 1;
// Surfaces that face only the sky: roofs, paint on the road, bridge decks. A camera below the water, which draws the river's mirror, sees only their backs.
export const skywardLayer = 2;
// Trims and fixtures that cannot be made out from far away. Walls, roofs, roads and woods always stay in their merged form.
export const detailNames = new Set(['Building trims', 'Shop trims', 'Shop glass', 'Shop signs', 'Blade signs',
  'Guard fences', 'Street walls', 'Rails', 'Sleepers', 'Rail fittings', 'Rail parapets', 'Bank stones', 'Road kerbs', 'Street posts', 'Street lamps', 'Signal light', 'Shelter glass', 'Bus stops', 'Bus stop names', 'Wall letters', 'Car paint', 'Coach', 'Utility poles', 'Street signs', 'Street boxes']);

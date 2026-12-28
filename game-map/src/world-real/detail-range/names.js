// 정본: [거리별로 그리는 것](../../../../design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것)
// 거리에 따라 그리는 작은 부품의 이름과 층.
import { drawRules } from '../../shared/draw-rules.js';

/** 작은 부품을 그리는 끝(m). 카메라에서 잰다. */
export const detailReach = drawRules().trim.end.m;
/** 자유모드의 눈이 이 높이(m)보다 높이 물러나면 발밑의 작은 부품도 모두 그리는 거리 밖이다. 짓지도 그리지도 않는다. camera.js 가 `userData.mapHigh` 로 알린다. */
export const detailHeight = 400;
/** 자유모드의 눈이 300m보다 높아지면 0 에서 커져 700m에서 1 이 된다. 먼 땅과 먼 강물이 지은 조각과 한 화면에 크게 놓이는 만큼이다. */
export const highAbove = (height = 0) => { const part = Math.min(1, Math.max(0, (height - 300) / 400)); return part * part * (3 - 2 * part); };
export const detailLayer = 1;
// Surfaces that face only the sky: roofs, paint on the road, bridge decks. A camera below the water, which draws the river's mirror, sees only their backs.
export const skywardLayer = 2;
// Trims and fixtures that cannot be made out from far away. Walls, roofs, roads and woods always stay in their merged form.
export const detailNames = new Set(['Park piece', 'Namsan flower beds', 'Site works', 'Site debris', 'Impostor bridge rails', 'Impostor parkPiece names',
  'Building trims', 'Shop trims', 'Shop glass', 'Shop signs',
  'Guard fences', 'Street walls', 'Rails', 'Sleepers', 'Rail fittings', 'Bridge rails', 'Rail parapets', 'Bank stones', 'Stepping stones', 'Shore reeds', 'Shore stones', 'Road kerbs', 'Viaduct rails', 'Street lamps', 'Signal light', 'Shelter glass', 'Bus stops', 'Bus stop names', 'Wall letters', 'Car paint', 'Pilotis cars', 'Coach', 'Utility poles', 'Street signs', 'Street boxes', 'Hanok gate', 'Hanok gate boards', 'Impostor gate']);

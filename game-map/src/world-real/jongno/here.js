// 정본: [종로·광화문 랜드마크](../../../../design/JONGNO-LANDMARKS-CANON.md)
import outlines from './outlines.json' with { type: 'json' };
import { epsg5186 } from '../../mapped/tile-index.js';

const spots = Object.values(outlines).map(item => epsg5186(...(item.point ?? item.ring[0])));

/** Whether a tile holds a model of 종로·광화문's own, so that the tile loads the Seoul landmark module. */
export function jongnoInTile({ anchor: [ox, oz], focus, bounds }) {
  const [west, north, east, south] = focus ?? bounds;
  return spots.some(([e, n]) => { const x = e - 210240 - ox, z = 551040 - n - oz; return x > west && x < east && z > north && z < south; });
}

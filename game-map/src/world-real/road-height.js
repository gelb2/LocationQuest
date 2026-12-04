import { roadLift } from '../mapped/bridge-approach.js';
import { containsPoint } from '../mapped/polygon-coverage.js';

/** Height of the surface people and cars use: the road, or the bridge deck above the river. */
export function roadHeight(data, roadAt) {
  return (x, z) => {
    const deck = data.mobility.bridges.find(bridge => containsPoint(bridge, [x, z]));
    return deck ? Math.max(deck.deckY, roadAt(x, z) + roadLift) : roadAt(x, z) + roadLift;
  };
}

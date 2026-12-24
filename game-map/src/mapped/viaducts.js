// 정본: [고가도로와 다리](../../../design/TERRAIN-DATA-CANON.md#고가도로와-다리)
import { areaIndex } from './area-index.js';

export const deckDepth = { viaduct: 1.8, bridge: .82 };

/** A strip's cross-sections in metres: both edges, the level of the deck and what each edge meets
 * (0 open air, 1 another deck it parts from or joins, 2 the shared middle line with its barrier, 3 the same line, whose barrier the other deck brings). */
export const sections = strip => strip.p.map(([lx, lz, rx, rz, y, edge]) => ({ l: [lx / 100, lz / 100], r: [rx / 100, rz / 100], y: y / 100, left: edge >> 2, right: edge & 3 }));

/** The level of the underside of the lowest deck over a point, or undefined in the open. */
export function undersides(made) {
  const decks = (made?.strips ?? []).flatMap(strip => {
    const rows = sections(strip), depth = deckDepth[strip.kind];
    return rows.slice(1).map((b, index) => {
      const a = rows[index];
      return { ring: [a.l, b.l, b.r, a.r, a.l], holes: [], under: Math.min(a.y, b.y) - depth };
    });
  });
  if (!decks.length) return () => undefined;
  const at = areaIndex(decks);
  return (x, z) => at(x, z)?.under;
}

const onGround = made => { const gone = new Set(made.hide.map(id => 'osm/way/' + id)); return item => !gone.has(item.sourceId); };

/** The roads a tile keeps on the ground: a way its viaducts carry is gone, and `trim` leaves only the rest of a way that one carries in part. */
export const groundRoads = (roads, made) => !made ? roads : roads.filter(onGround(made)).flatMap(road => made.trim?.[road.id]?.map(rest => ({ ...road, ...rest })) ?? [road]);

/** Puts a tile's viaducts in its data: the roads they carry are no longer streets of the ground, nor the flat slabs that stood for some of them,
 * and no lamp, pole or street tree grows through a deck. The page and the worker both use it. */
export function withViaducts(data, made) {
  if (!made) return data;
  const under = undersides(made), stays = onGround(made), fits = high => ({ point, baseY, heightM }) => { const deck = under(...point); return deck === undefined || deck > baseY + (heightM ?? high) + .4; };
  data.viaducts = made;
  data.mobility.roads = groundRoads(data.mobility.roads, made);
  data.mobility.bridges = data.mobility.bridges.filter(stays);
  if (data.edge?.bridges) data.edge.bridges = data.edge.bridges.filter(stays);
  data.street.lamps = data.street.lamps.filter(fits(8));
  data.street.signals = data.street.signals.filter(fits(8));
  data.vegetation.trees = data.vegetation.trees.filter(fits(9));
  data.street.footbridges = [...data.street.footbridges ?? [], ...made.footbridges];
  return data;
}

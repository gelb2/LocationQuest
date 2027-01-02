# Alleys running through houses: source data and fix plan

[기록](../../CANONICAL.md#문서-등급) · 2026-12-26 · [PRD](../../PRD.md) · [Terrain canon](../../design/TERRAIN-DATA-CANON.md#포장이-빠진-도로) · English translation · [한국어 원문](../../records/RESEARCH-TARGET-ALLEY-WIDTH-20261226.md)

The fix uses the road surface (A0010000) and road centrelines (A0020000) of the National Geographic Information Institute 1:5,000 continuous digital map. Both are already on this Mac, and the road surface is already painted on the map ground. The map paints a second band over it, the OpenStreetMap line widened to a fixed width (6 m residential, 4 m service), and that band covers houses. Where the line is off the real street, the street is not marked as recorded paving, so the band is painted.

## Data on hand

| Source | Coverage | Road shape | Buildings still in the road (of 8,590 today) |
| --- | --- | --- | --- |
| Current paint | 762 Seoul tiles | road surface + fixed band | 6,793 |
| **1:5,000 road surface A0010000** (2024, KOGL type 1) | all Seoul | surveyed carriageway | **1,081** |
| 1:5,000 centreline A0020000 (width `RVWD`) | all Seoul | line + width | 1,005 |
| Cadastral road parcels (2026-12, attribution) | all Seoul | legal road parcels | 1,392 |
| Road name address segments (width `ROAD_BT`, 2026-12) | all Seoul | line + width | 1,422 |
| 1:1,000 digital map | 22 of 25 districts (no Seongbuk, Eunpyeong, Seocho) | edges and centrelines | not measured |

The 8,590 buildings have more than half their footprint inside the band of a residential, living, service or unclassified road. 8,097 of the 8,171 found on 12-25 are among them. The remaining count is how many of them are also more than half inside the road of that source.

With the band removed, the surveyed paint alone still covers 682 buildings (671, plus 11 covered only by the two together).

The road surface covers all of Seoul, is already in the tiles, and agrees with the aerial sample: none of the 31 buildings judged real in the 12-25 sample of 50 is more than half inside it.

## The 5,818 buildings crossed by a centreline

| Class | Buildings | Meaning |
| --- | --- | --- |
| Line offset | 4,301 | a surveyed centreline within 12 m passes beside the building |
| Passage inside a parcel | 742 | no surveyed surface or centreline; 535 are `service` ways |
| Building stands on surveyed road | 640 | more than half inside the road surface and absent from the 1:5,000 buildings; all 3 sampled were road or empty ground |
| Survey also overlaps building and road | 135 | a building over a road, kept as is |

None is caused by newer building data: of the 640, none was approved in 2024 or later and 3 in 2020 or later.

## Trial on five tiles

Line points off the road surface were moved to a same-direction surveyed centreline within 12 m (2 m spacing), and only stretches with no surveyed road were painted as a band with buildings cut out. No map file changed.

| Tile | In road (surface basis) | Buildings under paint | Buildings crossed by a line | Line length | Moved | No surveyed road |
| --- | --- | --- | --- | --- | --- | --- |
| Euljiro `-11_0` | 12 → 0 | 12 → 0 | 30 → 10 | 12.5 km | 0.9 km | 5.2 km |
| Hongdae `-18_0` | 15 → 1 | 15 → 0 | 69 → 22 | 23.4 km | 3.0 km | 2.2 km |
| Sillim `-18_8` | 38 → 1 | 28 → 1 | 130 → 18 | 23.3 km | 4.9 km | 0.5 km |
| Seongsu `-6_1` | 9 → 0 | 4 → 0 | 11 → 3 | 13.8 km | 0.6 km | 0.1 km |
| Bukchon `-13_-3` | 7 → 0 | 7 → 0 | 52 → 38 | 11.3 km | 1.1 km | 3.7 km |
| Total | 81 → 2 | 66 → 1 | 292 → 91 | 84.3 km | 10.4 km | 11.7 km |

"Crossed by a line" also counts buildings that the band only clips.

- **Painting the road surface alone breaks streets.** Stretches of 8 m or more with no surface: Euljiro 80 (5.6 km), Hongdae 86, Sillim 102, Seongsu 11, Bukchon 70. These keep a band.
- **Moving points one by one splits lines.** Neighbouring points ended more than 8 m apart in 85 places, lines newly crossed 8 buildings, and 4 of 224 junctions split by over 1 m. The tool moves whole stretches and brings all three to 0.

## Recount with the tool

[lane_lines.py](../../game-map/tools/geography/lane_lines.py) ran on the five tiles and their neighbours (45 tiles). No tile file changed. The "before" line counts differ slightly from the trial because the two programs collect lines differently.

| Tile | In road | Buildings under paint | Buildings crossed by a line | Line length | Moved stretches | 8 m breaks with surface paint only | 8 m gaps left with bands |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Euljiro `-11_0` | 12 → 0 | 12 → 0 | 30 → 11 | 12.3 km | 3.6 km | 53 | 0 |
| Hongdae `-18_0` | 15 → 1 | 15 → 0 | 70 → 19 | 23.1 km | 8.3 km | 43 | 7 |
| Sillim `-18_8` | 38 → 1 | 28 → 1 | 134 → 14 | 23.3 km | 9.5 km | 14 | 3 |
| Seongsu `-6_1` | 9 → 0 | 4 → 0 | 11 → 3 | 13.8 km | 1.4 km | 5 | 1 |
| Bukchon `-13_-3` | 7 → 0 | 7 → 0 | 52 → 11 | 11.1 km | 3.7 km | 61 | 0 |
| Total | 81 → 2 | 66 → 1 | 297 → 58 | 83.6 km | 26.5 km | 176 | 11 |

- All 11 gaps left in the five tiles are where a line runs through a building. There are 0 gaps of 8 m outside buildings.
- Across the 45 tiles: 0 newly crossed buildings, 0 gaps over 8 m between moved points, 0 of 7,979 junctions split by over 1 m, 0 of 666 edge points mismatched. There are 2 gaps of 8 m outside buildings.
- A second run changes 0 tiles. The compressed `mobility` layers of the 45 tiles grow from 3.6 MB to 4.2 MB.

## Order of work

1. **New tool `game-map/tools/geography/lane_lines.py`** reads residential, living, service and unclassified roads from each tile's `mobility` layer.
   - A line on the road surface stays and gets `recorded` (no band).
   - A stretch off the surface moves to a same-direction surveyed centreline within 12 m. A junction moves once and is shared. If the moved line crosses a building or jumps more than 8 m, the original stays.
   - A stretch with no surveyed road is painted as a band with building footprints cut out.
   - `ring` is rebuilt from the moved line; `widthM` stays, because the tank networks select roads by it (civil 5 m, light 6 m and up).
2. **Trim paint.** Recorded lane lines and words keep their survey coordinates; parts outside the new carriageway are dropped.
3. **Rebuild** `road_paving.py` → `battle-navigation.mjs` → `battle-starts.mjs` → `battle-argos-legs.mjs` → `deck-roads.mjs`.
4. **The 640 buildings.** Check 30 against aerial photos; if 27 or more are road or empty ground, add them to the building removal list in a separate commit.

## Effects

| Item | Effect |
| --- | --- |
| Tank and enemy routes | runtime networks use the moved lines; the stored operation routes (`roads.bin.gz`) change around Sinchon, where 6 m roads are included |
| Lane lines and road words | of 279,424 records on these streets, parts outside the new carriageway go |
| Street lamps | city coordinate points, unchanged |
| Parked cars | kerbside cars need `middles`, which Seoul tiles lack; lot bays avoid road `ring`, so they change where `ring` changes |
| Trees, street props, ground height | they avoid `ring`, so places where the band goes change |

The `mobility` layer of 710 tiles is rebaked; 533 tiles have the defect today. Terrain, building and vegetation layers stay (step 4 touches `structures` within the 533).

## Pass criteria

- Buildings more than half under paint drop from 6,793 to under 1,100 across Seoul.
- Buildings crossed by a line in the five tiles drop from 292 to 91 or fewer.
- 0 newly crossed buildings, 0 gaps over 8 m, 0 split junctions.
- In the 142-route auto drive: 0 new falls over 1.5 m, 0 stalls of 60 s, 0 unreachable pairs.
- Before and after photos of the five tiles show no broken street.

## Rollback

Tile files are in the repository with hashed names. Keep the rebake, road networks and bridge lists in one commit, `git revert` it and upload the map files again.

Code and results: [measure.py](../../records/roads-20261226/measure.py) · [split.py](../../records/roads-20261226/split.py) · [trial.py](../../records/roads-20261226/trial.py) · [full results](../../records/roads-20261226/result.json) · [trial results](../../records/roads-20261226/trial.json)

## Stage 4 results (2027-01-02)

Running the same conditions again on the tiles of `b3dd6d205` gave the same 5,818, 640, and 135 buildings. [The candidate script](../../records/roads-20261226/ghosts.py) found that 38 of the 640 were already gone and 602 were standing.

We checked the 602 one by one in aerial photos. The first pass found 302 on road or empty ground, and a second look at the kept ones with shadows brightened found 81 more. Review showed that some kept shapes still held carriageway and crosswalks, so we rechecked the 195 kept for catch-all reasons, with the original and brightened photos side by side at a large size, and found 102 more. We also removed 11 shapes that stood on road and were kept only by the `keep: 1` given to hanok. Another large-size look at the 106 kept after the next review found 7 that hold only carriageway, road paint, or path (#55, #118, #245, #246, #247, #432, #451). The last review found one more, #205, more than half of which lies on the road. In total we added 504 to the [list of removed shapes](../../game-map/tools/factory/run/on-road.json) and removed them from the tiles. The other 98 stay because of a roof, a structure, trees, deep shade, a name, or a model of their own, with the reason recorded for each. We removed two named shapes that hold only road or asphalt, #138 (트레비) and #470 (푸르지오정문). [Decision for each shape](../../records/roads-20261226/ghosts.json)

We did not remove all 640 at once on the sample rule in step 4 above (27 of 30). A random 30 held 25 on road or empty ground, and the candidates included roofs of houses and market streets.

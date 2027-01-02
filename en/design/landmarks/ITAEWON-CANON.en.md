# Itaewon Zone Buildings and Streets

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../design/landmarks/ITAEWON-CANON.md)

[Canonical Spec](../../CANONICAL.en.md#document-tiers) · [PRD LQ-05](../../PRD.en.md#first-trial-scope) · [Terrain data and renderer handover](../TERRAIN-DATA-CANON.en.md)

2026-12-23. The dimensions and colors of the Hamilton Hotel, west alley and World Food Street models are taken from photos and map data.

## Evidence

| Mark | Source | Date and license | What was read |
| --- | --- | --- | --- |
| P1 | [Hamilton Hotel front](https://commons.wikimedia.org/wiki/File:Hamilton_Hotel_in_Itaewon,_Seoul,_March_18,_2016.jpg) | 2016-03-18, CC BY-SA 2.0 | Reddish-brown brick, small windows, white lettering on the guest room block, gables and lettering of the front building, billboard, vertical signs, red ground floor |
| P2 | [West alley](https://commons.wikimedia.org/wiki/File:Itaewon_Crowd_Crush_Alleyway_2_November_2022.jpg) | 2022-11-02, CC BY-SA 4.0 | Block paving, uphill slope, dark red wall and brown and apricot panels on the hotel's west face |
| P3 | [World Food Street](https://commons.wikimedia.org/wiki/File:Itaewon_2.jpg) | 2022-12-01, CC BY-SA 4.0 | Gray-brown block paving, no lane markings, dark wooden boards of the Fat Albert's building, pinkish-brown stone of the tapas bar building |
| Aerial | VWorld aerial photo level 18 | Checked 2026-12-23 | Light deck and blue swimming pool on the front building's roof, green roof and equipment on the guest room block |
| Register | VWorld GIS integrated building information 11170-30078, OpenStreetMap way 192607204 | Checked 2026-12-23 | 9 floors 34.65m, floor area 1,837㎡, approved for use 1970-07-30, outline |
| Street | OpenStreetMap way 239289183 | Checked 2026-12-23 | Width 3.2m, block paving, no sidewalk, uphill |

Photo files are not kept in the repository.

## Hamilton Hotel

A [dedicated model](../../../game-map/src/world-real/factory/models/hamilton-hotel.js) stands at building `gis_buildings/11170000300780`. The roster landmark is `itaewon-hamilton-hotel`. The origin is the lower west corner of the front on the Itaewon-ro side (x 218.96, z 294.95 of tile -12_2), and the building is rotated 0.0827rad. The map's building floor value is 54.73m and the south road is 52.38m, so the model's front starts 2.35m below the floor value.

| Part | Dimensions | Color and finish | Basis |
| --- | --- | --- | --- |
| Guest room block | 68×20m, 9 floors, 34.65m above floor value | Reddish-brown brick `#a86444`, 1.2×1.35m windows, 2.7m spacing | P1, register |
| Guest room block front lettering | Height 1.75m | White `Hamilton Hotel` | P1 |
| Front building | 35×19m, 5 floors 19.5m from the road, seven 5m bays | Brick, a pointed gable per bay, one character of `해밀톤쇼핑센터` (Hamilton Shopping Center) per bay on the 4th floor | P1, aerial |
| Front building floors 1–2 | Floor 1 4.6m | Red shopfront `#a8282f`, `Hamilton Shopping Center`, red windows in the three west bays of floor 2 | P1 |
| Front building signs | Billboard 8×6.4m, three vertical signs | Business name lettering only: `Hamilton Shopping Center`, `신한은행` (Shinhan Bank), `KFC`, `해밀톤쇼핑센터` (Hamilton Shopping Center) | P1 |
| West alley face | Front building length 19m | Dark red wall below `#86474c`, brown `#6a5047` and apricot `#b1968a` metal panels | P2 |
| Rooftop | Swimming pool 21×9m, changing room 4×11m | Light deck, blue water. The guest room block has green waterproofing and equipment | Aerial |

Floor height, window spacing, color values and sign sizes are presentation values set from the photos and the proportion of 9 floors to 34.65m. The model has 11,702 triangles near (31,354 vertices, 1,771KB) and 1,234 triangles far (3,534 vertices, 184KB). The dedicated model limit is 60,000 triangles and one fifth of that. In battle it breaks under the same rules as ordinary buildings.

## West Alley and World Food Street

| Street | Width | Paving | Slope |
| --- | --- | --- | --- |
| Alley west of the hotel `osm/way/239289183:0` | 3.2m | Blocks, no lane markings | Uphill northward from Itaewon-ro |
| World Food Street, Itaewon-ro 27ga-gil `osm/way/239289181:0` | 6m per map data | Blocks, no lane markings | Map elevation data |

The [street override data](../../../game-map/src/mapped/lane-paving.json) changes only the picture of these two streets. The street type, centerline and width in the data are unchanged, so battle pathfinding is the same. The rules are in [Block alleys in Terrain Data](../TERRAIN-DATA-CANON.en.md#block-paved-alleys).

## Buildings on Both Sides of the Food Street

| Building | Before | Now | Basis |
| --- | --- | --- | --- |
| Fat Albert's, `gis_buildings/11170000193010` | Red brick | Dark wooden boards `#4a3d36` | P3 |
| Tapas bar, `gis_buildings/11170000210240` | Orange brick | Pinkish-brown stone `#8f726b` | P3 |

Shop signs draw the business names in the map's shop data. Fat Albert's, which is not in the shop data, gets the sign name `Fat Albert's` from the building settings hung in the empty slot on the front. Other buildings keep their current facades. The values are in the [list of corrected values](../../../game-map/tools/factory/run/corrections.json).

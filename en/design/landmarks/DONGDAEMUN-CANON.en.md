# Dongdaemun canonical spec by component

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../design/landmarks/DONGDAEMUN-CANON.md)

[Canonical spec](../../CANONICAL.en.md#document-tiers) · [PRD LQ-05](../../PRD.en.md#first-trial-scope) · [Asset production](../ASSET-BUILD-CANON.en.md#real-building-exterior-to-do-list) · [Source and rendering values](../TERRAIN-DATA-CANON.en.md#source-values-and-rendering-values) · [Three.js production and review](../../THREEJS-ART-PRODUCTION-CANON.en.md) · [Namsan summit components](NAMSAN-SUMMIT-CANON.en.md)

2026-12-13. This spec lists the dimensions, colors, and materials of named buildings in the Dongdaemun and Heunginjimun region (id `dongdaemun`). The model code uses only the values in these tables. Update the tables first when changing a value. [DDP](../../../game-map/src/world-real/ddp.js) · [Markets and fashion buildings](../../../game-map/src/world-real/dongdaemun-landmarks.js) · [Heunginjimun](../../../game-map/src/world-real/hanok.js)

## Sources

| ID | Photo | Date taken | License | Observations |
| --- | --- | --- | --- | --- |
| D01 | [Dongdaemun Design Plaza, Seoul 08](https://commons.wikimedia.org/wiki/File:20240601_144028_Dongdaemun_Design_Plaza,_Seoul_08.jpg), Dwxn | 2024-06-01 | CC BY-SA 4.0 | Seams between silver-gray aluminum panels, raised eaves and dark glass where the building meets the ground |
| D02 | [DDP at night](https://commons.wikimedia.org/wiki/File:Dongdaemun_Design_Plaza_at_night,_Seoul,_Korea.jpg), Eugene Lim | 2014-04-17 | CC BY 2.0 | Pinpoint lights that come on between panels at night, differences in lightness from panel to panel |
| D03 | [DDP grass](https://commons.wikimedia.org/wiki/File:Dongdaemun_Design_Plaza_grass.jpg), Tristan Surtel | 2019-08-01 | CC BY-SA 4.0 | Roof lawn and the white panel border around it |
| H01 | [Heunginjimun (Dongdaemun)](https://commons.wikimedia.org/wiki/File:Heunginjimun_(Dongdaemun).jpg), Katsutoshi Seki | 2004-09-24 | CC BY-SA 3.0 | 2-story gatehouse, masonry above the arch and below the lower eaves, masonry lighting at night |
| H02 | [Dongdaemun 2017 September](https://commons.wikimedia.org/wiki/File:Dongdaemun_2017_September.jpg), Teemeah | 2017-09-16 | CC BY-SA 4.0 | Semicircular barbican seen from Naksan, junction with the Seoul City Wall |
| P01 | [Pyoung Hwa Fashion Plaza](https://commons.wikimedia.org/wiki/File:Pyoung_Hwa_Fashion_Plaza,_Seoul_2020-02-01.jpg) | 2020-02-01 | CC BY-SA 4.0 | Long 4-story building along Cheonggyecheon Stream, 1st-floor shop sign band, three rows of ribbon windows, blue rooftop sign box |
| J01 | [Korea-Seoul-Dongdaemun Market-01](https://commons.wikimedia.org/wiki/File:Korea-Seoul-Dongdaemun_Market-01.jpg), Martin Röll | 2007-11-29 | CC BY-SA 2.0 | White building mass, vertical fins, and a rooftop sign frame at Dongdaemun Shopping Complex |
| G01 | [Gwangjang Market, Seoul 01](https://commons.wikimedia.org/wiki/File:Gwangjang_Market,_Seoul_01.jpg), Bgag | 2022-09-26 | CC0 | Red and cream brick courses at the corner entrance, black sign band |
| T01·T02 | [Buildings of the Doota Mall](https://commons.wikimedia.org/wiki/File:Buildings_of_the_Doota_Mall_near_Dongdaemun_Market.jpg), [The Doota Mall in Seoul](https://commons.wikimedia.org/wiki/File:The_Doota_Mall_in_Seoul.jpg), Dquai | 2012-07-23 | CC BY-SA 4.0 | Sloped glass facade on the lower floors of Doosan Tower, gray stone grid on the tower shaft, billboards on the front |
| T03 | [Seoul-Dongdaemun.Market-01-Doota](https://commons.wikimedia.org/wiki/File:Seoul-Dongdaemun.Market-01-Doota.jpg), Mullenkedheim | 2006-10-24 | CC BY-SA 2.0 | Vertical strip of blue glass on the front of Doosan Tower |
| C01 | [Igansumun Gate](https://commons.wikimedia.org/wiki/File:Igansumun_Gate.JPG), Omogun | 2015-08-30 | CC BY 3.0 | Two arches of Igansumun Gate in Dongdaemun History and Culture Park |

DDP uses the height of 29m from the Seoul building register cover sheet for 143 Euljiro 7-ga. Exclude the 20m height in OpenStreetMap relation 10647068. Building heights, floor counts, and occupancy approval years come from the GIS Integrated Building Information dataset (AL_D010). Store the photos in `graphics-sources/dongdaemun-photos` in the team state folder outside the repository.

## Dongdaemun Design Plaza (DDP)

The footprint comes from OSM relation 10647068 and the height is 29m. The cross section has an 11-tier profile that steps inward from the footprint at ground level, bulges outward, and tapers again at the roof (existing values). This revision adds panels, seams, and details at the base.

| Component | Dimensions | Color | Material | Source |
| --- | --- | --- | --- | --- |
| Cladding panels | 1.6m wide along the perimeter, lightness variation of ±4.5% per tier | `#aab1b8` silver-gray | Roughness .3, metalness .65 | D01·D02 (panel width is a rendering value) |
| Vertical seams | 7cm between panels, darker at the center | `#6c737a` | Roughness .6 | D01 |
| Horizontal seams | 6mm between tiers 3~8, darken only those tiers by 22% | Panel color × .78 | Same as panels | D01 (existing value) |
| Roof panels | Top two tiers | `#7f868d` | Roughness .42, metalness .5 | D03 |
| Roof lawn | Ellipse on the southern hill | `#658448` | Roughness .95 | D03 (existing value) |
| Glazing at the base | First two tiers below the raised eaves (lifted 6.4m on the entrance side) | `#2f3c45` | Roughness .12, metalness .5 | D01 |
| Ground-level band | First tier | `#7b7d7a` concrete | Roughness .82 | Existing value |
| Night lighting | Vertical seam vertices where (panel number×7 + tier×5) is divisible by 23, tiers 3~(top−3) | Panel color with emissive intensity 1.6 | On only at sunset and at night | D02 scattered points (placement is a rendering value) |

## Heunginjimun

The location and front and rear faces of the masonry base come from OSM way 320783808. The barbican comes from way 765957003 (existing values). The gatehouse has 2 stories, with 5 bays across the front and 2 along the side. The arch is 4.2 wide and 4.8 high, and the plaque reads 興仁之門 (existing values). Comparison with H01 led to the addition of wings that slope down from both ends of the masonry base to the city wall.

| Component | Dimensions (m) | Color | Material | Source |
| --- | --- | --- | --- | --- |
| Wings | Extend 9 from the end of the masonry base, slope from the base height to 2.2 at the end, thickness 8.4 | Same ashlar facing as the masonry base, base color `#6a6358` | Roughness .92 | H01 (length and end height are rendering values) |
| Masonry base | OSM outline for front and rear faces (about 28 × 14.6), height 7.4, one central arch (width 4.2, height 4.8) | Ashlar | Roughness .92 | H01 (height estimated from photo proportions, about 0.27 of the masonry base width) |
| Lower gatehouse story | 5 bays across the front and 2 along the side, column height 3.6 | Columns `#7b2f22` | | H01 |
| Upper gatehouse story | Column height 2.7, inset 0.9 on all sides relative to the lower story | Board walls `#683127` | | H01 |
| Bracket assemblies | At 0.9m intervals above the columns on each story, four tiers | `#2c6a58` `#a8402c` `#2f7a66` | Roughness .7 | H01 |
| Eaves | Lower roof projects 1.6 beyond the default, upper roof projects 1.1 beyond the default | Roof tiles `#3d4144` | | H01 (eave tips reach nearly to the outer edges of the masonry base) |
| Wing caps | Follow the slope | `#b1a998` | Roughness .92 | H01 |

## Pyoung Hwa Fashion Plaza

GIS footprints 11140000061990·11140000139290 and OSM ways 759409643·628936822. The GIS height (5.2m) covers 1 story, so the model uses 13.6m to match the 4 stories in P01 (rendering value). The front faces Cheonggyecheon Stream to the north.

| Component | Height (m) | Color | Material | Source |
| --- | --- | --- | --- | --- |
| Walls | 0 → 13.6 | `#cfcfc8` | Roughness .86 | P01 |
| 1st-floor shops | 0 → 3.3, 4.2m bays, one in three has a shutter | Glass `#2c3438`, shutters `#9aa0a2` | Glass roughness .14 | P01 |
| Sign band | 3.3 → 4.4 | Mostly navy `#22386a`, interspersed with `#2f5d8c` `#b23b33` `#1f4f3a`, white letter strokes `#f4f4ef` | Emissive intensity .5, lettering .9 | P01 (render lettering as strokes only) |
| Ribbon windows | Centers at 5.7·9.1·12.1, heights 1.7·1.7·1.3 | `#3c4a52`, mullions `#c8cac6` at 1.5m intervals | Glass roughness .14 | P01 |
| Eave band | 13.0 → 13.6 | `#dcdcd5` | Stone | P01 |
| Rooftop sign | 18m from the west end of the front facade, 2.4m supports above the roof, 28 × 6.5 | White letter strokes on a navy `#22386a` panel | Emissive intensity .5, lettering .9 | P01 |

## Dongdaemun Shopping Complex

GIS footprints 11110000090280 (27.7m, 7 stories, main building), 11110000053990 (Building D, 10.2m), 11110000061690 (10.2m). Model secondary buildings over 8m as the gold-glazed buildings of Dongdaemun Shopping Town. The front faces Cheonggyecheon Stream to the south.

| Component | Dimensions | Color | Material | Source |
| --- | --- | --- | --- | --- |
| White panel walls | GIS height, joints at 2.4m intervals | Walls `#e6e5e0`, joints `#c9c7c0` | Paint | J01 |
| Glass bands | 34% of each story's height (3.9m per story), extend to the ends of the wall | `#2f3d47` | Glass | J01 |
| 1st-floor shops and signs | 3.3 + 1.1, white letter strokes on navy panels | `#22386a` `#2f5d8c` `#8a5547` | Sign emissive intensity .5 | J01 |
| Vertical billboards | At 12%·50%·88% across the main facade, width 5, height is 80% of the wall above 4.4m | Box `#353a40` (face uses the ground-level ad layer) | Metal | J01 |
| Rooftop sign frames | At 30%·70% across the main facade, 30 × 5.5 | Frame `#1f3b5e`, white letter strokes | | J01 |
| Gold-glazed buildings | Entire building where applicable, mullions at 1.5m intervals, bands at each story | Glass `#b0934f`, frames `#8a7a52` | Roughness .18, metalness .75 | J01 |

## Gwangjang Market

GIS footprint 11110000209130.

| Part | Dimensions | Color | Reference |
| --- | --- | --- | --- |
| Walls | GIS height | `#e2d2b4` cream | G01 |
| Brick courses | .6m bands every 1.2m starting at 4.6m | `#a8473a` | G01 |
| East Gate | At the gate location (longitude 126.998049, latitude 37.5701803), the front is 22 wide and 15 high, with a depth of 12. Round the two front corners to a radius of 4 and use the same bands starting at 7.8m | Walls `#e8d8b8`, bands `#b0402f` | G01 (dimensions chosen for the model) |
| Passage | Opening 10 wide and 7.2 high (two stories) within a 12 × 11.6 frame, three bands of shop lighting, displays on both sides, and five people at the entrance | Interior `#4a3a2a`, lights `#f3dca2` with emissive intensity 1.4, frame `#6e2a22` | G01 |
| Mural panel | An 11.2 × 3.9 sign above the passage with a black-and-white line drawing of two stacked tile roofs with upturned eaves and the text 'Gwangjang Market' | Background `#eeede8`, lines `#3a3a38` | G01 (simplified drawing) |
| Name band | 3.4m below the top and 3.0 high. It follows the front and both rounded corners at an offset of 0.9m and leans forward as it rises | Black `#17191a`, with 'Gwangjang Market' and 'KWANG JANG MARKET' in white | G01 |

## Fashion Buildings (Doosan Tower, Migliore, Hyundai City Tower, and Maxstyle)

Each building is positioned at the center of its GIS footprint. It appears once its entry is added to the Seoul landmark list (`geodata/cities/seoul/landmarks.json`). The Namsan lead maintains the list generator and has received the draft entries.

| Building | GIS | Height, stories, year | Podium (m) | Floors | Crown (m) | Walls | Glass | Features | Reference |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Doosan Tower | 11140000374420 | 156.2m, 34 stories, 1999 | 22 | 30 | 9 | Folded glass cladding on the tower projects 3.2m and folds back in each 7m (two-story) band. The fold alternates between 30% and 70% across successive bands. Thick silver-white metal frame `#dfe3e5` (vertical members .68 thick, floor bands .44), walls `#d2d5d6` | Dark glass within the frame `#2a3640` (interior lights at night with emissive intensity .55), podium `#33424c`, sloped frontage `#2a3640` (same dark glass as the upper floors) | Tall billboard frame on the east frontage at a height of 42m (20% of the frontage width, 30m high, with the ground-level ad layer filling the billboard face), sloped podium glazing, 14m roof antenna | T01·T02·T03 |
| Migliore | 11140000040530 | 90.6m, 20 stories, 1998 | 14 | 17 | 6 | Stone grid `#c9c4ba`, 3.6m bays | `#334652` | Billboard at 24m | No photo (values chosen for the model) |
| Hyundai City Tower | 11140000065100 | 99.6m, 23 stories, 1996 | 14 | 20 | 6 | Glass cladding, mullions `#c7cbcc` | `#3e5463` | Billboard at 34m | Background of D01 (values chosen for the model) |
| Maxstyle | 11140000212170 | 87.0m, 18 stories, 2010 | 12 | 16 | 5 | Stone grid `#b8b6b0` | `#34444e` | Billboard at 22m | No photo (values chosen for the model) |

Each billboard (a tall panel on Doosan Tower) is a printed face with a light background (`#c9b9a6`) and three dark human silhouettes (`#8e3a34` `#3d4a63` `#6c5a48`) set inside a dark frame (`#2e3133`). T01 and T02 show the large printed ads. The artwork is an approximation. The glass has an emissive intensity of .12 at night. All towers have a chiseled stone base around the bottom of the podium (height 1.1, depth .35, `#8c8980`, 1.8m blocks) and a canopy 2.4m deep at 5.6m. Scale the footprint to 86% for the lower 55% of the crown height and to 62% for the rest.

## Modeling Method

- Build the footprints from actual GIS and OSM polygons. Do not substitute cylinders or boxes for the footprints.
- Use `chiseled` for the stone bases and `bakeVerticalAO` to darken the foot of the antennas ([mesh utilities](../../../game-map/src/world-real/mesh-utils.js)). Attach panels, windows, and signs as beveled panels. Offset the glass 3cm from the wall to prevent z-fighting.
- Render each building with a single material that includes vertex colors, roughness, metalness, and emission (1 draw call per piece).
- Review the model against real photos with the same field of view, using 6 camera angles × three lighting conditions (midday, sunset, and night) with post-processing disabled. Any WebGL error fails the check.

## Remaining Work

| Item | Status |
| --- | --- |
| Four fashion buildings | Models are complete and will render once the list entries are added |
| Photos of Migliore and Maxstyle | None found on Wikimedia Commons |
| Five 99.6m pieces next to Hyundai City Tower and three 90.6m pieces next to Migliore | The GIS assigns each tower's registered height and story count to small footprints on other parcels. These pieces are grouped with the tower models as annexes and modeled as low-rise structures at 14m for Hyundai City Tower and 10.5m for Migliore (heights chosen for the model). Footprints in pieces separate from the towers remain |
| Sign lettering | Trademark and business-name lettering is omitted |
| Heunginjimun night lighting | H01 shows warm light on the stone base and gate pavilion. This lighting is pending |
| Ogansumun and Igansumun | An arch photo (C01) is available. The gates remain unmodeled because no source was found that gives their exact locations within the Cheonggyecheon Stream embankment |

## Plaza, Embankment, and Frontage

Follow PRD LQ-05 and the terrain canonical spec in distinguishing mapped locations from visual details. The coordinates below are in meters east and south within the Seoul tile. Building and road values come from map data. Street furniture spacing, dimensions, and colors, along with pedestrians and tree species, are modeled to match the user-provided reference image `astra-namsan/yt-maxres1.jpg` and D01·P01·J01. Place individual features within this area and keep paths clear.

| Part | Dimensions and placement (m) | Color | Material | Reference |
| --- | --- | --- | --- | --- |
| Paving toward Eoullim Plaza and the History and Culture Park | In -10_-1, use the west and east intersections of the footprint and the eave centerline z = 27 − 0.22x (relative to the building center). Extend 2~18 outward, width 36, slabs 2 × 2, thickness 0.14, top surface at 0.09. Inner and outer bands 0.28 wide, compass radius 2.2, eight directions | Slabs #d4cec1·#c6c2bb, bands #988572, compass #b38950·#725841 | Chiseled stone roughness 0.86, inlay metalness 0.55 and roughness 0.42 | OSM relation 10647068, footways 1385817987·768497982, reference image |
| Entrance stairs | Width 14, 10 steps, riser height 0.16, tread depth 0.4, upper landing extends 9 beneath the eaves, 4 rows of railings at height 1 | #d4cec1, railings #3a4044 | Same stone and metal | Eaves in D01, reference image |
| Planters and benches | 5 planters at offset 16, spaced 8 apart, 3.2 × 2.6 × 0.6 with grass at 0.12. Place 4 benches, each 2.4 long, between them | #a9a498·#658448, wood #9a6a3c·#a87644 | Chiseled stone, grass roughness 0.95, same wood as park benches | Reference image, pocket-parks.js |
| Lamps and bollards | Lamp height 4. Bollards are 0.8 high and 0.2 in diameter, spaced 2 apart | #3a4044·#f6efd9 | Same metal, lamp emissive intensity 5 | Reference image and park lamps |
| Trees | Cherry tree height 5.6 and half-width 2.1, willow height 7.2 and half-width 3, willow branches up to 3.2 long, 6 leaves with split tips per cluster | Trunks #75664f, Seoul colors for months 3~5 #f2b7ca, 6~8 #84ac55, 9~11 #ce7745, winter #aa8575, willows #648d42·#86a958 | Roughness 0.95, existing tree branch and leaf instances | Reference image, tree-model.js |
| Embankment on the Pyeonghwa Market side | From the east end of Beodeuldari in -11_-2 (436.61,255.26) to the west end of Ogansugyo in -10_-2 (−292.67,241.39). Place a 3-tier railing 1.1 high, 0.45 toward the water from the north edge of Cheonggyecheon-ro, with posts about 2.5 apart and willows about 16 apart. Center the stone embankment 0.44 toward the water from the railing, width 1.7 and height 3.2. Benches on the lower path are 1.7 long and spaced 22 apart, with bases 2.2 × 0.8 × 0.32 | Metal, wood, and willow colors as above, stone #a9a498 | Same metal and park benches, chiseled stone | Footprints for bridges 281·234 and Beodeuldari 233·282, OSM ways 1455526427·156922849, relation 10718843 |
| Market sidewalk | 0.65 from the north wall of Pyeonghwa Market (east–west coordinates −475~−398) and 1.05 from the south wall of Dongdaemun Shopping Complex (−472~−357), spaced 3.6 apart. Canvas stalls have a 3.3 × 0.84 footprint and a 1.5 depth, with eaves at 2.15, ridge at 2.75, and display stands 0.8 high. Carts 1.4 × 0.8, wheel radius 0.24 | Canvas #b23b33·#2f5d8c·#1f4f3a·#f4e2bd, goods #c29766, wood and metal colors as above | Canvas roughness 0.9, wood 0.65, same metal | P01·J01, GIS 11140000139290·11110000090280, OSM ways 1455526427·218771978 |
| Pedestrians | Height 1.7, baseline of 25 people per plaza and 20 per market. Round the counts to whole people after applying 70% in the morning, 100% at midday, 60% at sunset, and 30% at night | 5 clothing colors from scenery.js | Clothing and skin from people.js, opaque | Reference image and share in civic.js |

## Signs, Shops, and Paving, Second Pass

| Part | Dimensions and placement (m) | Color | Reference |
| --- | --- | --- | --- |
| Shop sign lettering | Render one business name per bay over 0.9 × 0.86 of the sign face using the map signage system (seoulPrints). Use the Commercial District Business Information dataset (Small Enterprise and Market Service 15083033, 2026-09-30, unrestricted use). Select rows whose building name matches the market and whose floor is 1 or blank, sorted by business establishment ID (Pyeonghwa 23, Dongdaemun Shopping Complex 74, Gwangjang 49). When the names run out, use business categories from that market (e.g., 'Thread and textiles', 'Hanbok', 'Gimbap, dumplings, and snacks'). [Business name extraction](../../../game-map/tools/geography/dongdaemun_shops.py) writes `dongdaemun-shops.js` | Background uses the bay's sign color, lettering `#f6f4ee` | 15083033, P01·J01·G01 |
| Rooftop name sign lettering | 'Pyeonghwa Market' on a 28 × 6.5 panel at Pyeonghwa Market, and 'Dongdaemun Shopping Complex' on two 30 × 5.5 panels at Dongdaemun Shopping Complex | Sign panel color for the background, white lettering | P01·J01 |
| Open shops | Lit interior surface, displays with three shelf levels × four piles, and a 0.3 housing for the rolled-up shutter above | Light `#d9c49a` with emissive intensity .55, seven display colors | P01·J01 |
| Closed shops | Seven lines on the shutter | `#9aa0a2`, lines `#7d8486` | P01 |
| Paving around DDP | Extend up to 12m outward from the footprint, with slabs measuring 2m along the perimeter × 3m across. Leave the area within 19m of the footprint free of ground cover | Granite `#a19f99`·`#959390`·`#aaa7a0` | D01·D02 |
| Plaza paving | 2 × 1 slabs, with joint direction changing every 4m bay | Same three granite tones | D01 |
| Plaza trees | Nine canopy clusters, darker on the underside | Spring `#f2b7ca`, summer `#84ac55`, fall `#ce7745`, winter `#8f7f68` | Reference image |

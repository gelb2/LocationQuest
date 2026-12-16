# Canonical Spec for Samseong and COEX Landmark Components

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../design/landmarks/SAMSEONG-LANDMARKS-CANON.md)

[Canonical spec](../../CANONICAL.en.md#document-tiers) · [PRD LQ-05](../../PRD.en.md#first-trial-scope) · [Terrain data](../TERRAIN-DATA-CANON.en.md#cities) · [Graphics rendering](../GRAPHICS-RENDERING-CANON.en.md#how-photo-spots-look) · [Three.js production and review](../../THREEJS-ART-PRODUCTION-CANON.en.md)

This spec lists component dimensions, colors, and materials for buildings and facilities modeled after their real-world exteriors in the Samseong and COEX region (`samseong`). Heights and floor counts come from the summary section of Seoul's building register and the Integrated GIS Building Information dataset (`gis_buildings/<구 코드 5자리><번호 9자리>`). Footprints come from GIS or OpenStreetMap. The remaining proportions, colors, and subdivisions are modeling values derived from the photos below. Model code is in [Towers](../../../game-map/src/world-real/samseong-towers.js), [COEX and Artium](../../../game-map/src/world-real/samseong-coex.js), [Parnas and street fixtures](../../../game-map/src/world-real/samseong-landmarks.js), and [Bongeunsa](../../../game-map/src/world-real/bongeunsa.js). The spec rows are in the [Seoul public buildings table](../../../game-map/src/world-real/gangnam-landmarks.js).

## Reference Photos

Use Wikimedia Commons photos only for comparisons from the same camera angle. Keep numbered copies in `graphics-sources/samseong/` in the team state folder, outside the repository.

| Number | Wikimedia Commons file | What it shows |
| --- | --- | --- |
| 06 | Samseong Station, Seoul.jpg | Grand InterContinental, Parnas Tower, and Trade Tower viewed from Teheran-ro |
| 07 | Coexhotel02.jpg | North facade of The Westin Seoul Parnas (formerly InterContinental COEX) |
| 08 | 0908 intercon 0350 1-8.jpg | COEX's north eaves and the Westin viewed from in front of Bongeunsa |
| 09, 18, 19 | COEX as seen from Bongeunsa temple.jpg and others | COEX roof and towers viewed from Bongeunsa |
| 10 | Bongeunsa Jinyeomun Main Gate.jpg | Front of Jinyeomun Gate |
| 11, 12 | Bongeunsa Maitreya.jpg, The Mireuk Daebul at Bongeunsa.jpg | Great Maitreya Buddha and the wall of niches |
| 15, 16 | Seoul-COEX.jpg, COEX Center.jpg | COEX east entrance canopy and cone sculpture, and the media wall at night |
| 21~26 | Yeongdong-daero from Hyatt.jpg, Teheran-ro Yeongdong-daero crossing 1·4·6·7·8.jpg | Yeongdong-daero and Teheran-ro intersection, Millennium Plaza, and Glass Tower |
| 28 | Park Hyatt Seoul view.jpg | Parnas Tower, Trade Tower, and Artium viewed from Park Hyatt |

## Trade Tower

GIS 11680000280230 (Trade Tower) records 227m, 54 aboveground floors, steel-reinforced concrete construction, and 1989. OpenStreetMap w74056379 lists 228m and 55 floors. Use the building register values. The long side of the footprint is about 56m and runs at a bearing of 70°. Both ends (the Yeongdong-daero end and the west end) have a 5m offset that forms a recess.

| Component | Dimensions | Color | Material | Basis |
| --- | --- | --- | --- | --- |
| Glass body | Full height between the end piers, with the top 7m forming the crown band | `#9db2bf` | Roughness .10, metalness .62, nighttime emission .22 | Photos 28, 06 |
| Floor bands and mullions | 0.28m band at each floor (227/54m), with vertical mullions spaced 1.6m apart | `#c4ced3`, `#d3d8d9` | Aluminum, roughness .34, metalness .55 | Tight grid in photo 28. Modeling values |
| Pair of end piers | Start at a depth of 13.5m and step back by 4.5m at 27%·62%·86% of the height. Width is 72% of the end face's half-width | `#dadddb` | Aluminum | Photo 28 shows white piers with three setbacks. Modeling values |
| Recess between piers | Center of the end face, with horizontal bars at each floor | `#25323b` | Dark glass, roughness .08, metalness .7 | Photo 28 |
| Sloped setback cap | Slope spans the setback width and rises by 0.9 times that width | `#dadddb` | Aluminum | Photo 28 |
| Sign band | Dark lettering band on the crown at the east and west ends | `#2a2f33` | Roughness .5 | Photo 28 "TRADE TOWER" |
| Antenna | 14m, 7 red and white banded segments | `#c2332a`, `#e8e6e0` | Roughness .4 | Photo 28 |
| Lobby | 6m glazing and a canopy on the south side of the first floor | `#2e3b42`, `#c9cdcc` | | Modeling values |

## Parnas Tower and Grand InterContinental Seoul Parnas

GIS 11680000280140 (Parnas) records 111.63m, 33 floors, and 1989 for a footprint that includes the shared podium of both buildings. Use OpenStreetMap w837196098 (Parnas Tower, 183m and 38 floors) and the hotel footprint to separate the two structures above the podium. Use the building register height of 183.48m for Parnas Tower.

| Component | Dimensions | Color | Material | Basis |
| --- | --- | --- | --- | --- |
| Podium | 22m | `#9c9483` | Stone, roughness .82 | Modeling values |
| Parnas Tower glazing | From the podium up to 183.48m, with floor bands every 4.9m and mullions every 1.5m | `#86a6bb`, `#a3b8c4` | Glass | Photo 28 |
| Wedge-shaped recess | From the roof down to 52% of the height, width 9m at the top → 2.5m at the bottom, near the south corner of the long face | `#253641` | Dark glass | Photo 28. Modeling values |
| Sign | On two faces 4m below the roof, lit at night | `#e9ecec` | Emission .9 | Photo 28 "PARNAS" |
| Hotel wall | From the podium up to 111.63m, with 3.9m guestroom windows × 3.1m floor height | `#cbbd9f`, windows `#3b4a52` | Stone, window emission .7 | Photo 06 |
| Hotel crown | Light band across the top 6.5m | `#d8cdb5` | | Photo 06 |

## ASEM Tower

GIS 11680000280150 records 171.28m, 41 floors, steel frame construction, and 2002. The northeast side of the footprint curves.

| Component | Dimensions | Color | Material | Basis |
| --- | --- | --- | --- | --- |
| Glass body | From above the 7m lobby to below the crown, with floor bands every 4.18m and mullions every 1.6m | `#46667c`, `#6d8797` | Glass | Photos 05, 06 |
| Crown | Top 9m, with glazing following the footprint scaled to 90% | `#5c7d92` | Glass | Modeling values |
| Lobby | 7m, footprint scaled to 98.5% | `#2c3a42` | Dark glass | Modeling values |

## COEX and Artium

COEX spans GIS 11680000280170 at 39.02m (5 floors) and GIS 11680000280210 at 28.5m (4 floors). Artium is GIS 11680000280220 at 39.9m (6 floors).

| Component | Dimensions | Color | Material | Basis |
| --- | --- | --- | --- | --- |
| COEX lower-floor glazing | 11m, with mullions spaced 3m apart | `#41606c`, `#b8bcbb` | Glass | Photo 08 |
| COEX upper wall | Horizontal aluminum bands spaced 1.6m apart | `#bdbdb4` | Aluminum | Photo 09 |
| COEX eaves | Dark eaves that project 9m and drop 2.4m | `#3a3f42` | Metal | Photo 08 |
| COEX roof | Curved standing-seam roof that rises 5m along the larger building's long axis | `#b7bbb9` | Metal | Photos 01, 09. Modeling values |
| East entrance | On the Yeongdong-daero side, a glass hall 22m wide and 24m high, with a 6m canopy and a sign | `#c7cac8`, lettering `#f2f2ee` | | Photo 15 |
| North main entrance canopy | Full length of the Bongeunsa-ro facade + 6m at each end. Projects 28m, rises from 21m to 29m, and is 1.1m thick. Five columns at the 78% mark (diameter 0.64m) | Top `#2b2f33`, underside `#6a7075` | Metal, roughness .4 and metalness .5 | Photo 08. Modeling values |
| Asem-ro glass entrance | At the 85% mark on the west facade, 32m wide and 22m high, projecting 4m, with horizontal bars spaced 4.5m apart | Glass `#2f4650`, frame `#c3c7c6` | Glass | Photos 08·09. Modeling values |
| Cone sculpture | 14.5m high, 2.2m in diameter, with three green rings | `#c4c8ca`, `#2f6e4c` | Stainless steel, roughness .2, metalness .85 | Photo 15. Modeling values |
| Artium glazing | Full height, with horizontal bars spaced 5.5m apart | `#33434b` | Glass | Photo 28 |
| Artium media wall | East and south faces, up to 30m wide and 62% of the facade height, with an 8×5 grid of colored cells | Six colors | Emission 1.6 | Photo 28 |

## Named Towers

| Building | Data | Model | Basis |
| --- | --- | --- | --- |
| The Westin Seoul Parnas | GIS 11680000280160 105.72m, 29 floors | Beige stone walls `#d6ccb6`, 4.1m × 3.25m guestroom windows, crown across the top 7m, north facade bowed outward by 7m, sign band 3.6m below the crown, 26m wide and 2.2m high (lit at night), exterior walls `#c3b79f` and windows `#2b363d`, half the guestroom windows lit at night | Photos 07, 08 |
| City Airport Tower | GIS 11680000280200 114.53m, OSM w74056381 | Gray walls `#b9b9b2`, 3.2m × 4.2m windows | Photo 03 |
| Glass Tower | GIS 11680000253040 138m, 32 floors, OSM w85032873 | Blue-green glass `#4f7387`, white band across the top 4m | Photos 23, 26 |
| Park Hyatt Seoul | GIS 11680000079990 100.9m, 24 floors, OSM w85032870 | Dark glass `#2f383d`, mullions spaced 2.4m apart | Photos 21, 22 |
| Hyundai I'Park Tower | GIS 11680000247990 48.6m, 15 floors, OSM w85032872 | White panels `#e3e3de` with four dark diagonal bands | Modeling values (no photo, needs verification) |
| Hyundai Department Store Trade Center | GIS 11680000279420 35.8m, 11 floors | Beige stone `#cbbfa8`, wide windows spaced 7m apart | Photo 01 |

## Bongeunsa Jinyeomun Gate

| Component | Dimensions | Color (hex) | Material roughness and metalness | Basis |
|---|---|---|---|---|
| Roof outline | 17.01 × 15.83 | `#3d4144` | 0.92·0 | Outline from OSM w382059900, modeled color from photo 10 |
| Hip-and-gable roof and corner rafters | Eave midpoint at y 5.36, overhang of about 2.50 from the column centers, rise of 4.50, four corners raised by 0.62, ridge ornament tip at y 11.26 | `#4c5154`, `#626465`, `#2e3132` | 0.92·0, 0.90·0, 0.62·0 | Modeling values from photo 10, hanokRoof |
| Eave trim and rafters | Bottom of trim at y 4.98, rafter diameter 0.11 | `#393e43`, `#245445`, `#2c6a58` | Trim 0.89·0, rafters 0.70·0 | Modeling values from photo 10 |
| Cut-stone platform | Each side is 4.64 wide at the base and 4.44 wide at the top, top surfaces of the center section at y 0.18·0.32, slope 5.8% | `#bfbcb5`, `#e6e4df` | 0.89·0 | Seoul tile slope and modeling values from photo 10 |
| Column bases and stone columns | Base 0.95 × 0.95, corners chamfered by 0.085, top of stone at y 1.65 | `#e6e4df` | 0.89·0 | Modeling values from photo 10 |
| Columns with entasis and dancheong paintwork | 8 columns, shaft diameter 0.58~0.706, y 1.63~5.50 | Stone column `#cfccc4`, capital `#378674`, band `#d6b071` | 0.89·0 | Modeling values from photo 10 |
| Tie beams, bracket-support beams, and bracket sets | Beam heights 0.32·0.28, 4·5·4 positions each on the front and back, 4·4·4 positions on each side, 3 tiers at close range | `#245445`, `#378674`, `#275f50`, `#d6ad69` | 0.89·0 | Modeling values from photo 10 |
| Wall panels and door frames for the Four Heavenly Kings chambers | Each side is 3.46 wide, front and back blue-green panels are 3.40 high, wooden walls along the passage are 5.00 high | `#469e98`, `#953e32`, `#753b2c`, `#49342b` | 0.89·0 | Modeling values from photo 10 |
| Central passage and stairs | Inner column centers spaced 5.08 apart, floor width 4.16, stair width 4.08, 7 steps, riser height 0.145, tread depth 0.48 | `#d8d4ca`, `#e6e4df` | 0.89·0 | Modeling values from photo 10 |
| Bongeunsa (奉恩寺) plaque | Lettered panel 2.85 × 0.78, center at y 4.84, z 6.813 | `#181c1a`, `#f6eddc`, `#573d29` | Backing 0.89·0 | Modeling values from photo 10. Keep the existing jinyeomunPlaque and lettering |

For Jinyeomun Gate, multiply vertex colors by 0.57~1.00 from ground level to y 3.5. Use the existing hanok material for the roof.

## Great Maitreya Buddha at Bongeunsa

| Part | Dimensions | Color (hex) | Material roughness and metalness | Basis |
|---|---|---|---|---|
| Overall | 23 from the plaza to the tip of the finial, azimuth 130° | `#e6e4df` | 0.89·0 | Height from Seoul city data, orientation from OSM n3453489899, modeled color from photo 11 |
| Octagonal steps | Circumradius 4.76, 4 steps, y 0~0.99 | `#e6e4df` | 0.89·0 | Modeled from photo 11 |
| Lower pavilion and columns | Layout radius 3.52, 8 columns, y 0.98~4.97, upper slab ends at y 6.53 | `#e6e4df` | 0.89·0 | Modeled from photo 11 |
| Central relief | Backing panel 1.98 × 3.36, depth 0.17 | `#aeaead`, `#e6e4df` | 0.89·0 | Modeled from photo 11 |
| Double lotus pedestal | y 6.51~9.30, maximum diameter 6.44, 16 petals each on the upper and lower tiers | `#d0cfcc`, `#e6e4df` | 0.89·0 | Modeled from photo 11 |
| Standing figure and robe | Soles at y 9.05, shoulders at y 18.3, 11 folds on the front | `#e6e4df` | 0.89·0 | Modeled from photo 11 |
| Gesture of fearlessness and left hand | Right hand tip at y 17.82, left hand center at y 15.70, jewel diameter about 0.62 | `#e6e4df` | 0.89·0 | Modeled from photo 11 |
| Face and curled hair | Chin at y 18.56, face width 1.70, top of head at y 21.43 | `#e6e4df`, `#888887`, `#cecdc9`, `#dedcd7` | 0.89·0 | Modeled from photo 11 |
| Square canopy and finial | 4.69 × 4.69, underside at y 21.27, finial at y 21.80~23 | `#cdcbc6`, `#e6e4df`, `#57776f` | 0.89·0 | Modeled from photo 11, with the finial tip set to the documented overall height |
| Semicircular niche wall | Radius 14, 20 bays, 5 statues per tier, tier spacing 0.68, up to 9 tiers | `#929597`, `#e6e4df` | 0.89·0 | Modeled from photos 11·12, with the base aligned to the map terrain elevation |
| 2 stone lanterns | x ±8.7 on either side, z 5.4 forward, top at y 4.94 | `#e6e4df`, `#717375` | 0.89·0 | Modeled from photo 12 |

To match the plaza slope, the octagonal stone foundation was lowered to y -1.07 and the stone lantern bases to y -1.29. For the pedestal and surrounding structures, multiply the vertex colors by 0.57~1.00 over y 0~5. For the robe, use a multiplier of 0.73~1.00 over y 9.05~14.05.

Dimensions are in m, and y = 0 is the ground level at the center of the model. Jinyeomun Gate has 62,980 triangles in the near model and 9,324 in the far model. The Great Maitreya Buddha, niche wall, and stone lanterns have 66,396 and 7,252 triangles, respectively (computed with `Parts.build()` in the Seoul tile).

## Street Features

| Feature | Data | Model | Basis |
| --- | --- | --- | --- |
| Hyundai GBC construction site | OSM w503541776 construction area, excluding 4 former KEPCO buildings in the GIS data | 3m construction fencing, 3.47m excavation slope, 2 cranes | Seoul city announcement in 2026-01 describes 3 towers with 49 above-ground floors and a target completion date at the end of 2031. Reports describe earthwork from 2025-11 ([Newsis](https://mobile.newsis.com/view/NISX20260105_0003465842), [IB Tomato](https://www.ibtomato.com/View.aspx?no=17477&type=1)) |
| Gangnam Style horse dance sculpture | OSM n5889967085 | Two bronze arms cross at the wrists, 8.3m wide and deep, 5.3m tall | No photo found on Wikimedia Commons. Item to verify · graphics · next batch |
| Samseong Station Millennium Plaza | OSM w74056399, stairs w838309249 | Paving, 12 steps, and railings | Photos 23, 25 |
| Yeongdong-daero | OSM w218790194·w218877834 | Road surface and lanes in the tile | OSM |

## Plazas and Temple Grounds

Add paving, people, and trees to meet the minimum standard for Seoul 3D (the frame from the Namsan diorama Short). Sizes and counts are modeling choices, and locations come from OpenStreetMap ([Plazas](../../../game-map/src/world-real/samseong-plazas.js)).

| Place | Location | Modeled features |
| --- | --- | --- |
| COEX East Plaza | Within a 22m radius of the horse dance sculpture at OSM n5889967085 | Light gray granite paving `#c9c3b6` with three dark bands and a 16-point star pattern, 8 potted trees (6.5m tall), 8 benches, 2 planters, 16 people and people standing in pairs |
| Samseong Station Millennium Plaza | OSM w74056399 | 3 potted trees and about 14 people |
| Courtyard in front of Bongeunsa's Daeungjeon Hall | Between Beopwangnu and Daeungjeon at 37.51534, 127.05745, 20m × 16m | Granite slabs (four colors), a stone lantern (photo 13), strings of lotus lanterns (pink, blue, and yellow, glowing at night), 4 benches, and about 12 worshippers |
| Pair of haetae in front of Jinyeomun Gate | 14m in front of Jinyeomun Gate, spaced 12m apart | Seated haetae on 1.6m pedestals (foreground of photo 08). Placement and size are modeling choices |

## Bongeunsa Woodland

Plant trees on a 10.5m grid in the OpenStreetMap woodland (w338324434 `natural=wood`) and forest (w458214043 `landuse=forest`) within the Bongeunsa grounds, regardless of the land cover shown in satellite imagery. Keep trees at least 8m from temple hall walls and 12m from mapped places ([Woodland planting](../../../game-map/src/mapped/woodland.js)). The 5-story buildings beyond the woods northwest of the Great Maitreya Buddha belong to Kyunggi High School. The GIS IDs are 11680000141360 (86m·332° from the statue, at the OSM location of Hwadong Hall), 11680000107740 (115m·354°, student building, education and research facility, 1974), 11680000176550 (104m·302°, library), 11680000063780 (123m·279°, 80th Anniversary Cultural Center), and 11680000063640 (100m·329°). All are 16.6m tall and have 5 stories. Model them with white-painted concrete walls `#dcdad3` and vertical rows of windows (photos 30~32, including Front of Kyunggi High School.jpeg on Wikimedia Commons).

## Verification

Save the comparison sheets with matched fields of view, captures of each building from six angles × midday, sunset, and night, and the WebGL error check results in the [verification record](../../evidence/verification.en.md).

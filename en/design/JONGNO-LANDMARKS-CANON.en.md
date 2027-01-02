# Jongno and Gwanghwamun Landmarks

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../design/JONGNO-LANDMARKS-CANON.md)

[Canonical spec](../CANONICAL.en.md#document-tiers) · [LocationQuest PRD LQ-05](../PRD.en.md#first-trial-scope) · [Terrain Data](TERRAIN-DATA-CANON.en.md#cities) · [Graphics Rendering](GRAPHICS-RENDERING-CANON.en.md#how-photo-spots-look)

Model 24 named buildings in the Jongno and Gwanghwamun region (`jongno`), including three cultural facilities around Marronnier Park in Daehangno, and the sculptures in Gwanghwamun Square and Cheonggye Plaza to match their real-world appearance. Locations and footprints use outlines and recorded points from the OpenStreetMap 2026-12-11 extract ([footprint collection](../../game-map/src/world-real/jongno/outlines.json)). Heights come from Seoul's building register, its integrated GIS building data, or OpenStreetMap `height`. The models replace older building records within their footprints (GIS single-story fragments and OSM footprints). Proportions, colors, and window spacing estimated from photos are modeled values as defined in [Source Values and Modeled Values](TERRAIN-DATA-CANON.en.md#source-values-and-rendering-values).

## Modeling Method

- Build each model beyond its base primitives. For buildings, raise walls along the footprint (`envelope`), then add the recessed lower lobby, floor bands, vertical mullion grid, crown, and rooftop equipment in that order. For sculptures, use bodies swept along curves (`lofted`), surfaces of revolution (`turned`), and stone with worn edges (`chiseled`). Bake darker shading near the base (`bakeVerticalAO`). The shared map utilities were ported from ShuraHall mesh-utils. [Utilities](../../game-map/src/world-real/mesh-utils.js) · [Facade Utilities](../../game-map/src/world-real/jongno/facade-kit.js)
- Render each single-piece named building as one geometry with vertex colors and surface finish values, using one draw call. Use the same approach to render each sculpture as one piece. Reuse the map's parts material (`partsMaterial`) and sun shadows without adding textures, lights, or shaders.
- Count triangles for each building after placing its model on the actual footprint. Review 18 close-up views (front close-up, distant front view, left and right corners, elevated oblique view, and lower floors × midday, sunset, and night) and a comparison sheet with real-world photos. Any page or WebGL error fails the review.

## Gwanghwamun Square and Cheonggye Plaza

| Landmark | Location (OSM) | Components | Dimensions (m) | Colors and Materials | Source Values / Modeled Values |
| --- | --- | --- | --- | --- | --- |
| Gwanghwamun Woldae Platform | n11265948889, north of the line between the two Haechi statues | Platform base, royal walkway, railings, 3 sets of south steps, and a pair of guardian beast statues | 48.7 × 29.7, height 0.9, royal walkway width 7 | Matte granite `#bdb7aa` and `#d3cdbf` | Length and width from sources (2023 restoration). Modeled height, railing spacing of 2.4, and 4 steps |
| Two Haechi Statues | n9916485320, n9916485321 | Seated body, front legs, head, horn, 27 mane tufts, tail, and stone pedestal | Pedestal 1.6 × 0.9 × 2.3, statue about 2.5 | Matte stone `#b9b2a4` | Locations from sources. Modeled proportions |
| Statue of King Sejong | n3841809527 | 3-tier base, nameplate, royal throne, dragon robe, jade belt, rank badge, book in left hand, open right hand, and royal cap | Base 4.2, seated statue 6.2 | Bronze `#5b4a33` with metalness .78 and roughness .42, gold leaf `#a6874a` | Heights from sources. Modeled pose and proportions |
| Armillary Sphere, Rain Gauge, and Hemispherical Sundial | 13 south of the Statue of King Sejong | 3 stone pedestals, 3 concentric rings, cylinder, and hemisphere | Pedestals 0.8 | Bronze | Modeled location |
| Statue of Admiral Yi Sun-sin | n2653074012 | 2-tier base, tall pedestal, nameplate, 5 rows of armor scales, cape, helmet, and scabbard | Pedestal 10.5, standing statue 6.5 | Bronze with verdigris `#4f5a49` | Heights from sources. Modeled pose |
| Turtle Ship | 9.5 south of the Statue of Admiral Yi Sun-sin | Pedestal, hull, spikes on the ironclad roof, dragon head, and 16 oars | Length about 5 | Wood `#5b3d28` and iron `#3d3f3c` | Modeled values |
| 12·23 Fountain | r5672804 footprint | Wet granite paving and nozzles, and a jet from each nozzle outside winter | Matches the footprint; jets 0.4–2.8m | `#555a5b` with roughness .25, water `#dcefff` | Jet height is an expressive value. The water is off in winter |
| Spring (Cheonggye Plaza) | Existing entry n3806620356 | Ribbon coiled into a cone with 9 turns, blue outside, red inside, white edges, and a shallow pool | Height 20, base diameter about 6.6 | `#25479a` and `#c8362c` | Height from sources. Modeled number of turns |

The [hanok model](../../game-map/src/world-real/hanok.js) renders Gwanghwamun (a 2-story gatehouse with three archways), Sungnyemun, and Bosingak. The Woldae platform and Haechi statues stand separately in front of Gwanghwamun. The [palace wall model](../../game-map/src/world-real/jongno/plaza.js) covers the Gyeongbokgung Palace walls on either side of the gate (OSM city_wall w370282518·w236942292).

### Gwanghwamun Components

Sources include the Encyclopedia of Korean Culture entry on [Gwanghwamun](https://encykorea.aks.ac.kr/Article/E0002439) (two-story hip-roofed gatehouse with 3 bays across the front and 2 along the sides, central arch 18 cheok wide and 17 cheok 5 chon high, side arches 14 cheok 5 chon wide and 16 cheok high, first-story columns 7 cheok high, front column spacing of 25·27·25 cheok, side column spacing of 10·10 cheok, 1 cheok = 0.309 m), the OSM w170199440 footprint, the stone base height of 7 m reported for the 2010 restoration ([Seoul Shinmun](https://seoul.co.kr/news/life/2010/08/14/20100814012012)), and a head-on photo taken from the Sejong-daero crosswalk (Huntsmanleader CC0, [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Gwanghwamun_December_2023.jpg), December 2023). The camera was calibrated using the stone base width of 31.0 m (OSM) and the 40.2 m between the two Haechi statues (OSM, 48.7 m in front of the gate). The camera is about 80 m from the front of the gate, at an eye height of 1.6 m, with a vertical field of view of about 62°. At the front face of the stone base, 1 m corresponds to 6.1 pixels in the original photo. All heights are measured from the base of the gate.

| Component | Dimensions (m) | Colors and Materials | Basis |
| --- | --- | --- | --- |
| Stone Base | Width 31.0, depth 13.9, height to the bottom of the parapet 8.6 | Light dressed granite `#d2cdc1` to `#b5b0a7`, with shallow joints | Width and depth from OSM. Height from the photo, since the reported value of 7 does not specify whether it includes the parapet |
| Parapet | Height 1.4, alternating white square panels and gray brick panels at 1.85 intervals, tile coping above, and stone spouts below at 3.7 intervals | Plaster `#e7e3da`, brick `#7f7d78`, white panels `#f1eee6` | Photo |
| Archways | Center 5.56 × 6.4, sides 4.48 × 6.0, center-to-center spacing 9.4 | Arch stones `#dcd6c9` | Widths from sources. Heights and spacing from the photo |
| First-Story Columns | Height 2.16, 3 bays across 23.8 × 2 bays across 6.2 (uniform spacing of 7.93 around all sides) | Vermilion `#7b2f22`, dancheong green `#2c6a58` | Source values. Equal bay spacing is a modeling choice (center bay difference of 0.6) |
| Lower Eaves | Underside height 11.9, width between corner tips 37.1, half-depth 9.2, corner rise 1.5, height where the lower roof meets the upper story 15.4 | Roof tiles `#2c2f32`, underside `#231a16`, rafters `#1d3a32`, white ridges | Photo. The front photo does not show the depth, so the modeled depth uses the same overhang as the corners |
| Upper Story | Floor height 15.3, columns 2.2, railing 0.9 (red balusters and green panels), 3 bays of plank doors, signboard 4.3 × 1.15 (height 16.85) | Vermilion, green door lattice, black panels `#3c2620` | Photo. The exposed story above the lower eaves spans 15.4–18.0 |
| Upper Eaves | Underside height 18.0, width between corner tips 35.1, half-depth 8.4, corner rise 1.6, main ridge length 18.5, top of main ridge 21.8 | Roof tiles `#2c2f32`, underside `#231a16`, white plastered ridges | Photo. The upper roof is 2.0 narrower and 6.4 higher than the lower roof |
| Connecting Walls | Extend outward from the ends of the stone base, 4.4 × 7.05 (height 8.8) and 4.95 × 4.15 (height 8.4) | White plaster `#ebe7dd`, tile coping | Footprint from OSM (stepped ends of w170199440), heights from the photo |
| Palace Walls | Plaster wall height 6.4, tiled eaves height 6.6, ridge height 8.0, thickness 1.8. Ridge ends rise at every 9.6 section of coping. The west wall continues from the OSM endpoint (30 from the west end of the gate footprint) in the same direction to 76 (a road crosses at 78) | White plaster `#ebe7dd`, low stone base 0.45 `#cfc9bb`, roof tiles `#2a2d30` and `#383b3f` | Footprint from OSM. The photo supports the westward extension of 46 (the wall continues to the left edge of the photo) and the height (the wall coping beside the gate aligns with the bottom of the stone base parapet) |

The comparison camera is in the `jongno-gwanghwamun` entry under [Close-Up Views](../../game-map/geodata/closeups/jongno.json) (89 m from the vertex, target height 8.3, field of view 62, medium distance 130 m).

## Named Buildings

| Building | Footprint (OSM) | Height · Stories | Modeled Features | Colors and Materials | Triangles |
| --- | --- | --- | --- | --- | --- |
| Kyobo Life Building | w141957172 | 97.2 · 22 (building register) | Dark brown walls with square windows on a 2.4 grid (one row per story), glass podium 15 high with brown vertical louvers at 0.9 intervals, 2-tier corner recesses, and the 20 × 8 Gwanghwamun Poetry Board facing Sejong-daero | Gray-brown walls `#4d4540`, windows `#262c30`, light podium glass `#7d96a0`, louvers `#7a6a5c` | 16,502 |
| The K Twin Towers | w223158453, w554305325 | 63.35 · 16 | Two towers with horizontal glass bands projecting outward by 0.52–0.79 over each 3.91 story height, white slab edges, chamfered corners, a stone podium 7.8 high, and an atrium 10 wide | Glass `#427999`, slabs `#e9e8e2` | 22,210 |
| Sejong Center for the Performing Arts | w223158436, w223158439, w543729862 | 45 · 6 (including the stage tower) | Grand Theater colonnade with 20 columns at height 25, 4 tiers of eaves, vertical lattice windows, stone stairs, stage tower, and low wings for the Chamber Hall and art museum | Stone `#d8d6cb` | 28,626 |
| KT Gwanghwamun Buildings | w141957176 (West), w525629947 (East) | 69.3 · 15 / 110 · 25 | Two beige stone slab buildings with dark horizontal ribbon windows 1.5 high on each story, thin mullions at 1.5 intervals, glass lobbies and canopies, and stone parapets | Stone `#cdbfa6`, ribbon windows `#2c3438` | 40,084 |
| Dong-A Ilbo Building | w223166193 | 102.98 · 21 (building register) | Granite facade with a 4.2 grid of square windows, southwest corner glass strip 18, 38 × 58 LED display, and crown | `#cdcec9`, `#477789`, `#192f48` | 17,824 |
| Seoul City Hall · Seoul Metropolitan Library | w198561926, r10757525 | 58.5 · 13 / 30 · 4 | [Component table below](#seoul-city-hall-and-seoul-metropolitan-library) | Glass `#2e5053`, granite `#bfb6a5` | 38,210 |
| Seoul Finance Center | w332565592 | 124.43 · 30 (building register) | Dark polished granite, corner chamfers up to 3.2, window frames 0.66 deep on a 3.85 grid, west lobby and canopy, and crown | `#514c49`, `#243742` | 19,375 |
| Gwanghwamun D Tower | w506252766 | 105 · 24 | Window framing at 1.65 intervals, metal grid and 1.38 floor bands through story 18, upper glass floors and 3 north-side setbacks with rooftop gardens and railings, 3 stories of retail and a 2.35 canopy | `#bf905a` and `#285476`, `#527349` | 18,671 |
| U.S. Embassy in Seoul | w196079106 | 27.43 · 8 (building register) | Horizontal floor bands 1.36 high, recessed window frames about 2.3 apart, pilotis 4 high, and a perimeter wall 2.5 high set 3 beyond the footprint | `#d2d0c9`, `#373e40` | 17,962 |
| Government Complex Seoul | w196076051, w196076050 | 91.6 · 19 / 74 | Main building with white vertical ribs at 4.2 intervals (width 1.0, depth 1.2), dark glass, dark floor bands, and a rooftop mechanical room 4.8 high. Annex with a grid of yellow-brown glass | Ribs `#d8d8d2`, glass `#1f262b`, annex `#9b7b4c` | 31,286 |
| ARKO Arts Theater | GIS 11110000103110 | 28.5 · 3 | Low brick volume in front and a taller, set-back stage block behind it, projecting brick bands every 2.4, dark vertical recesses at 4.2 intervals, and a glass entrance under a deep brick lintel | Brick `#8d4b37` | — |
| ARKO Art Center | GIS 11110000028520 | 12 · 3 | Blank brick walls, brick bands every 3.2, one row of square upper-story windows, and a deeply recessed corner entrance | Brick `#8d4b37` | — |
| Daehangno Arts Theater | GIS 11110000099600 | 31.93 · 5 | Horizontal slats at 0.92 intervals above a lobby 6 high, steel columns and X-bracing, and a projecting sign | Glass `#657880`, metal `#bfc1b9` | 24,976 |
| Jongno Tower | w1206228046 | 133.5 · 24 | Main shaft with a 37-point footprint and window frames at 1.85 intervals, a 3-story upper box that projects 10% beyond the footprint, and an open level 14 high below it with 3 cores and trusses | `#60717b`, `#8c989f` | 19,986 |

The 10 buildings selected for height or for having an OSM name (Gwanghwamun Building, Gwanghwamun Post Office, Signa Tower, the two Twin Tree Towers, Tower 8, Cheonggye 11 Building, Seoul City Hall Cheonggye Annex, Koreana Hotel, Korea Press Center, and Shilla Stay Gwanghwamun) use heights from OSM or the building register, with lower-level glass lobbies, stone or glass facade grids, and parapets. Colors and grid spacing are listed in the [table](../../game-map/src/world-real/jongno/buildings.js).

The older records replaced within the footprints of D Tower (37 GIS single-story fragments), KT Gwanghwamun Building East (8), Tower 8 (10), and The K Twin Towers (13) describe buildings on those parcels before the high-rises were built.


### Stairs and Mythical Guardian Sculptures in Front of the Woldae

In [Jang Sin-ja’s post-restoration photo published by the Seoul Metropolitan Government](https://mediahub.seoul.go.kr/archives/2014810), the stones on either side of the royal walkway step down along the stairs and end in carved animal heads and paws. The mythical guardian sculptures are distinct from the Haechi statues on either side of the plaza. The 0.54m width of the stones beside the stairs, the 0.64m head width, and the approximate 1.2m depth of one row of paving stones on the royal walkway are modeling values based on the proportions in the photo. Carve the faces in gray stone with rounded brows and nose bridges, defined mouth lines, and curled ears. Use the photo only for review.

## Seoul City Hall and Seoul Metropolitan Library

The new city hall (2012, designed by Yoo Kerl and iArc, 5 basement levels and 13 stories above ground according to city records, total floor area 90,788㎡) has a blue-green glass shell that leans toward Seoul Plaza and projects over the former city hall like an eave. The former city hall (1926, now Seoul Metropolitan Library) is a symmetrical 4-story granite building with a clock and a square copper roof on its central tower. Use the OSM footprint for placement. The height of 58.5 comes from map data, and the other dimensions are modeling values measured in pixels from the photos below. Remove two GIS records within the former city hall footprint (11140000160580, height 19.8, and 11140000052780) using `also` in the [table](../../game-map/src/world-real/jongno/buildings.js) because their center points fall outside the H-shaped footprint.

| Photo | Location and date | License | Observations |
| --- | --- | --- | --- |
| [Seoul City Hall Building and City Hall Plaza](https://commons.wikimedia.org/wiki/File:Seoul_City_Hall_Building_and_City_Hall_Plaza.jpg), Joongwon Lee | Street southwest of the plaza, facing northeast at 39° | CC BY-SA 4.0 | Reference photo. The camera position and field of view were calculated from five landmarks (the library tower, both ends of the library, the Press Center, and the east end of the new city hall) |
| [Seoul City Hall from Plaza](https://commons.wikimedia.org/wiki/File:Seoul_City_Hall_from_Plaza.jpg), Tristan Surtel | Front view from the plaza, 2019-08-01 | CC BY-SA 4.0 | Triangular glass grid, convex diamond panels on the lower facade, six window bays on the tower, and a square copper roof |
| [Seoul City Hall 20190608 001·003·005](https://commons.wikimedia.org/wiki/File:Seoul_City_Hall_20190608_001.jpg), Mobius6 | South side of the plaza, 2019-06-08 | CC BY-SA 4.0 | Side profiles that flare outward toward the top at both ends, and the ratio of the new and former city halls’ eave heights |
| [Seoul City Hall in 2026](https://commons.wikimedia.org/wiki/File:Seoul_City_Hall_in_2026.jpg), Sadopaul | Plaza, 2026-06-03 at sunset | CC BY-SA 4.0 | Glass and granite colors in sunset light |

| Component | Dimensions (m) | Construction | Color and material | Source values / modeling values |
| --- | --- | --- | --- | --- |
| New city hall footprint | 106 × 49 (OSM) | Use one rounded rectangle at each level. Each level has the same number of points, so they connect into a single shell | — | Footprint from source data |
| Front curve (cross-section) | 1 inward from the base outline, 11 forward at height 40. Projection = 11 × (height/40)^2.2 | Form the surface by stacking levels at 2m intervals along the cross-section curve | `#2e5053` glass, roughness .12, metalness .55 | Eave height 40 measured from the reference photo (the former city hall’s eave at 18.6 and tower at 30.3 were measured from the same photo). Projection is a modeling value |
| Flare at both ends | At height 40, the west and east ends each extend 9 outward, using the same exponent of 2.2 | Push both ends of each level outward | Same | Modeling values |
| Rounded front corners | Radius 2.5 at the base → 12 at the eave | 4 points per corner arc on each level | Same | Modeling values (the rounded nose of the canopy at the left edge of the photo) |
| Eave curl | Radius 3 | Three levels above the eave curl inward, with three silver bands 0.44 wide | `#93a6a4` metal, roughness .3 | Modeling values |
| Roof | Rises along a sine curve from 43 at the eave to 50 at the back | 12 levels, with a triangle fan closing the final level | Glass brightness scaled by 1.55, solid color | Modeling values |
| Rear facade | Vertical up to height 50 | Same shell | Glass brightness scaled by 0.9 | Modeling values |
| Glass grid | Every 2.6 horizontally and every 2 levels, with alternating diagonals that form a triangular grid | Vertex color 0.9~1.1 per cell, with diagonal and horizontal strips offset by 7cm along the surface normal (widths 6 and 10cm) | `#56696a` | Spacing estimated from the number of cells in the photo |
| Lower diamond panels | Front and both ends below height 22 | Four flat-shaded faces per cell form a square pyramid, with its center pushed out 0.28~0.58 along the surface normal | Vertex color 0.92~1.06 | Modeling values |
| Rooftop equipment | Middle 24% of the length, 4~15 from the rear, height 48~58.5 | Boxes above the roof outline and vertical louvers spaced 1.2 apart | `#8d9597` | 58.5 from source data, size estimated for the model |
| Plaza entrance | Canopy width 9, height 4.4 | Canopy and glass doors | `#24343a`, `#1b2a2f` | Modeling values |
| Former city hall main body | OSM footprint, eave 17.5~18.1, parapet 19.85 | Perimeter walls with base trim at 0~1.1, a stone band at 5.4~6.1, a two-tier eave, and a parapet | `#bfb6a5` granite, `#d3cbba` band | Height estimated for the model (18.6 in the photo) |
| 1st floor | 0~5.4 | Horizontal grooves spaced 0.62 apart | `#8f8c83` grooves | Modeling values |
| Windows | Bay width 3.4, 1st floor 1.3 × 2.3, floors 2~4 1.4 × 2.45 (centers at 8.1, 11.5, and 14.9) | Stone frames, glass, and crossbars modeled as panels offset 5, 9, and 12cm from the wall, respectively | `#3a464b` glass | Modeling values |
| Pilasters | Width 0.62, depth 0.32, 6.1~16.9 | Boxes between bays | Granite | Modeling values |
| Central bay | Width 17.2, projects 1.2 forward, 0~19.6 | Three doors (2.1 × 3.6), four narrow windows × 3 floors | Doors `#3b2f27` | Modeling values |
| Clock | Diameter 3.16, center at 21.4 | Lower front of the tower, with a white face, 12 tick marks, and two hands | `#f4f1e6` | Modeling values |
| Tower | 10 × 8.4, 19.6~25.2, eave 25.1~25.7 | Six window bays (0.78 × 1.4, centers at 23.9) | Granite | Modeling values |
| Tower roof and spire | Base side length 10.4, 25.7~28.75, spire 30 | Four-sided surface of revolution (flat shading per face) | `#7f978d` copper sheet | 30 from source data |

The Seoul Metropolitan Library mission uses the second footprint in the same model as the new city hall. From the plaza, look toward the clock tower in line with the center of the projecting entrance. Check the building and entrance in the [before-and-after comparison](../../evidence/seoul-library-1215.webp). Keep wild grasses off the modeled paving at Gwanghwamun Square, Cheonggye Plaza, the fountain, and the Woldae. Keep the shrubs in the planting beds.


## Additional Facade Reference Photos

The photos below were used to estimate exterior wall colors, window frame spacing, and display proportions. The cadastral footprints and building heights were retained. The [shot list](../../game-map/geodata/closeups/jongno.json) records the sources and starting camera positions. If another building blocks the view, the capture tool moves the camera and shows on screen whether it moved.

- [The K Twin Towers · Gansam Architects & Partners](https://www.gansam.com/works/work.php?code=works&idx=2272&ptype=view) `tw-4.jpg`
- [The Dong-A Ilbo · Dong-A Media Group](https://web.donga.com/damg/introduce.php?p0=4) `do-6.jpg`
- [Seoul Finance Center · Seoul Finance Center](https://sfckorea.co.kr/about.do) `sf-8.jpg`
- [Gwanghwamun D Tower · DL E&C](https://www.dlenc.co.kr/acpt/constructionView.do?cd_acpt=01&cd_mnu=KU155&cl_biz=01&currentPage=1&projectcode=070645) `dt-6.jpg`
- [U.S. Embassy in Seoul · The Seoul Institute](https://data.si.re.kr/node/48985) `em-1.jpg`
- [Daehakro Arts Theater · Arts Council Korea](https://www.arko.or.kr/theater/content/623) `da-0.jpg`

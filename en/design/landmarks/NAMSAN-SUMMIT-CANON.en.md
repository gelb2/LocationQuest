# Canonical Spec for Namsan Summit Components

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../design/landmarks/NAMSAN-SUMMIT-CANON.md)

[Canonical spec](../../CANONICAL.en.md#document-tiers) · [PRD LQ-05](../../PRD.en.md#first-trial-scope) · [Asset production](../ASSET-BUILD-CANON.en.md#real-building-exterior-to-do-list) · [Source and rendering values](../TERRAIN-DATA-CANON.en.md#source-values-and-rendering-values) · [Three.js production and review](../../THREEJS-ART-PRODUCTION-CANON.en.md)

2026-12-13. This spec defines the dimensions, colors, and materials for N Seoul Tower, the tower base building (Seoul Tower Plaza), the Octagonal Pavilion, the Namsan Beacon Station, the upper cable car station building, the padlock railings, the Seoul City Wall trail, and the summit paving. The modeling code uses only the values in this table. Update the table first when changing a value. [Tower](../../../game-map/src/world-real/street-buildings/namsan-tower.js) · [Base building](../../../game-map/src/world-real/street-buildings/namsan-tower-plaza.js) · [Summit facilities](../../../game-map/src/world-real/namsan-summit.js)

## References

| ID | Photo | Date taken | License | What the photo shows |
| --- | --- | --- | --- | --- |
| R04 | [N Seoul Tower from far](https://commons.wikimedia.org/wiki/File:N_Seoul_Tower_from_far.jpg), Devianagloria | 2023-09-11 | CC BY-SA 4.0 | Full side view of the tower. Component length ratios were measured in pixels from this photo |
| R03 | [N Seoul Tower (13952097192)](https://commons.wikimedia.org/wiki/File:N_Seoul_Tower_(13952097192).jpg), Government of the Republic of Korea | 2014-04-16 | CC BY 2.0 | Octagonal Pavilion's dancheong paintwork, columns, and foundation platform, plus the tower's sunset lighting |
| R05 | [Namsan Tower, Seoul - Namsan2299](https://commons.wikimedia.org/wiki/File:Namsan_Tower,_Seoul_-_Namsan2299.jpg), lumoplank | Before 2024 | CC0 | Double eaves, bracket sets, and dancheong paintwork on the front of the Octagonal Pavilion, plus the tower's night lighting |
| R12 | [Korea Namsan NTower 01](https://commons.wikimedia.org/wiki/File:Korea_Namsan_NTower_01_(13238640775).jpg), Government of the Republic of Korea | 2014-03-17 | CC BY-SA 2.0 | Two lattice rings around the lower tower shaft (removed in 2025) and clusters of padlocks |
| R13·R21 | [NTower 03](https://commons.wikimedia.org/wiki/File:Korea_Namsan_NTower_03_(13238966904).jpg), [20140722 05](https://commons.wikimedia.org/wiki/File:Korea_N_Seoul_Tower_20140722_05_(14743588703).jpg) | 2014 | CC BY-SA 2.0 | Padlock railings on a wooden deck |
| R14 | [Locks atop Namsan](https://commons.wikimedia.org/wiki/File:Locks_atop_Namsan_-_Seoul,_Korea.jpg), Daderot | 2008-06 | Public domain | Railing construction: metal grid above wood plank paneling, with a top rail |
| R11·R20 | [20140722 01](https://commons.wikimedia.org/wiki/File:Korea_N_Seoul_Tower_20140722_01_(14537075979).jpg), [20140722 03](https://commons.wikimedia.org/wiki/File:Korea_N_Seoul_Tower_20140722_03_(14537076309).jpg) | 2014 | CC BY-SA 2.0 | Cone-shaped padlock trees, wooden deck, and white chairs |
| R16 | [Seoul-Namsan-Bongsudae-01](https://commons.wikimedia.org/wiki/File:Seoul-Namsan-Bongsudae-01.jpg), Andrew Currie | 2007-01-05 | CC BY 2.0 | Five signal beacons, a rough-stone retaining wall, and a white stone railing |
| R02 | [Korea Namsan NTower 08](https://commons.wikimedia.org/wiki/File:Korea_Namsan_NTower_08_(13238639995).jpg) | 2014-03-17 | CC BY-SA 2.0 | Mortar joints in the beacon brickwork and square openings near the top |
| R18 | [Wongwt N 首爾塔 (16940990568)](https://commons.wikimedia.org/wiki/File:Wongwt_N_%E9%A6%96%E7%88%BE%E5%A1%94_(16940990568).jpg), Wei-Te Wong | 2015-04-03 | CC BY-SA 2.0 | Ticket office in the base building: dark gray panels, a light green band, raised white lettering, and wooden stairs |
| R23 | [Seoul Tower Plaza bike parking](https://commons.wikimedia.org/wiki/File:Seoul_Tower_Plaza_bike_parking.png), Starfishprimo | 2026-04-24 | CC BY 4.0 | Base building floor 1: silver cylindrical metal wall, black columns, and gray floor |
| R10 | [Cable car up the Seoul Tower](https://commons.wikimedia.org/wiki/File:Cable_car_up_the_Seoul_Tower_(33580430468).jpg), Scott Edmunds | 2017-11-03 | CC BY 2.0 | Distant view of the cable car cabin and steel support tower |
| c02 | [Korea-Seoul-Namsan Cable Car-02.jpg](https://commons.wikimedia.org/wiki/File:Korea-Seoul-Namsan_Cable_Car-02.jpg), UNC - CFC - USFK from Seoul, Republic of Korea | 1998-10-01 | CC BY 2.0 | Cable route and cabin approach direction as seen from the upper station |
| c04 | [NAM SAN CABLE CAR - panoramio.jpg](https://commons.wikimedia.org/wiki/File:NAM_SAN_CABLE_CAR_-_panoramio.jpg), yamarhythm | 2003-10-20 | CC BY 3.0 | Lower station's beige stone slabs, green eaves, glass doors, and vertical sign |
| c05 | [Nam san cable car - panoramio.jpg](https://commons.wikimedia.org/wiki/File:Nam_san_cable_car_-_panoramio.jpg), yamarhythm | 2003-10-20 | CC BY 3.0 | X-bracing and crossbeam on the support tower |
| c06 | [Namsan cable car in Seoul Korea.png](https://commons.wikimedia.org/wiki/File:Namsan_cable_car_in_Seoul_Korea.png), Tim Adams | 2014-03-03 | CC BY 3.0 | Curved arm and wheel assembly on the cabin roof |
| c07 | [Seoul - Namsan Cable Car.jpg](https://commons.wikimedia.org/wiki/File:Seoul_-_Namsan_Cable_Car.jpg), Jean & Nathalie | 2014-05-03 | CC BY 2.0 | Large cabin windows and dark gray frames |
| Upper station building | [Station building on the downhill path behind the Octagonal Pavilion](https://seoulshopper.com/blogs/attraction/namsan-mountain-park-feat-n-seoul-tower-at-night) | c131444 | Entrance at night | Use the photo to check the glass doors, dark vertical cladding, wooden step, and waiting line. The lower station (c04) served as the reference for walls outside the frame |

Source measurements and details: tower height 236.7m, elevation 479.7m ([Segye Ilbo 2026-11-27](https://www.segye.com/newsView/20261127509082)), observation deck height 135.6m ([CTBUH Skyscraper Center](https://www.skyscrapercenter.com/building/id/9617)), and observation and dining floors T4·T5 (indoor observation), T6 (outdoors, closed since 2005), and T7 (revolving restaurant) ([Wikipedia](https://en.wikipedia.org/wiki/N_Seoul_Tower)). On the tower's 50th anniversary (2025), the old structures around the middle of the shaft were removed, leaving a straight profile (same Segye Ilbo article). The cable car route is 605m long with an elevation difference of 138m. Two 48-passenger cabins run in opposite directions and pass each other ([Wikipedia](https://ko.wikipedia.org/wiki/남산_케이블카)). Location references are OpenStreetMap relation 16474080 (base building), way 378371654 (beacon station), way 1555991263 (Octagonal Pavilion), way 61855801 (cable car), and Integrated GIS Building Information record 11140000194840 (upper cable car station building, 13.4m).

## N Seoul Tower

The initial tower close-up renders four map tiles that intersect the area within 300m of the tower coordinates. The southern tile boundary is 112m from the tower, and the western boundary is 238m away. Include the summit plaza and the Octagonal Pavilion in the initial scene, and build street fixtures based on where the camera descends. Skip this advance work if the starting point is 10m or more from the tower.

In R04, the distance from the antenna tip (pixel 1005) to the equipment deck above the observation deck (1350) is 345 pixels. Using the steel mast length of 101m (236.7m − 135.7m) gives a scale of 0.293m per pixel. At that scale, the observation deck diameter of 105 pixels is 30.8m, and the shaft diameter of 40 pixels is 11.7m. Measure heights from the ground at the tower's base.

Using the proportions of windows and cladding panels visible in R04, set the T4·T5 window height to 2.6m and the height of each of the two T7 window rows to 2.15m. Wrap a pale green band below T4. Place a central column inside the steel mast lattice and mount inspection platforms and antennas on the outside. Window heights, inspection platform positions, and antenna counts are rendering values based on the photo.

| Component | Height (m) | Diameter (m) | Color | Material | Basis |
| --- | --- | --- | --- | --- | --- |
| Tower shaft | 0 → 94.6 | 12.6 → 11.6 straight taper | `#dcd9d2` white concrete | Roughness .72, sunset emissive intensity 0, vertex shading .43~.62, vertical grime streaks at the base | R04, straight profile in 2025 |
| Shaft base | 0 → 6 | 13.6 | `#cfccc4` | Granite band, roughness .85 | Rendering value |
| Skirt below the observation deck | 94.6 → 99.0 | 11.6 → 30.8, gentle curve and concentric bands | `#3e4246` underside | Roughness .6 | Dark underside in R04 |
| Lower rim | 99.0 → 100.2 | 30.8 | `#f0efea` | Roughness .5 | R04 |
| T4·T5 glazed floors | 100.2 → 113.7 | 30.8, 5.8m of cladding and windows combined per floor | `#5f6f78` glass, `#ecebe6` mullions | Glass roughness .12 and metalness .5, mullions spaced 1.6m apart | Vertical mullions and exterior inspection platform in R04 |
| Band between T4 and T5 | 106.6 → 107.3 | 31.0 | `#f0efea` | Roughness .5 | R04 |
| T6 outdoor band | 113.7 → 115.1 | 28.0, 1.1m railing | `#d9dbdb` railing | Metalness .7 | Stepped ledge in R04 |
| T7 revolving restaurant | 115.1 → 126.9 | 26.4 | Glass `#6a7980`, bands `#f0efea` | Two rows of windows | R04 |
| Crown cylinder | 126.9 → 131.3 | 19.0 | `#f0efea` | Roughness .5 | R04 |
| Equipment deck | 131.3 → 135.7 | 16.8, perimeter railing | `#d4d6d6` | 8 equipment boxes | R04 |
| Steel mast 1 | 135.7 → 150.4 | Cross section 9.5 → 6.6 | `#c8262e` red | Square lattice, horizontal antenna rods around the perimeter | R04 |
| Steel mast 2 | 150.4 → 165.0 | 6.6 | `#f2f2ef` white | Vertical panel antennas on all four sides | R04 |
| Steel mast 3 | 165.0 → 187.8 | 6.6 → 5.9, red lower half | White above, red below | Wide rings at 165.0 and 187.8 | R04 |
| Steel mast 4 | 187.8 → 204.5 | 5.9 → 3.6 | White above, red below | Ring at 204.5 | R04 |
| Steel mast 5 | 204.5 → 223.5 | 3.6 → 2.4 | Red, with white antennas near the top | Horizontal joint bands | R04 |
| Lightning rod | 223.5 → 236.7 | 0.5 → 0.15 | `#d9d9d6` | Red aviation light at the tip | R04 |

At night, light the shaft from below and turn on the interior lights behind the observation deck windows. The shaft lighting color changes daily (pink in R03, green in R05), so use white light as the rendering value.

## Base Building (Seoul Tower Plaza)

Subdivide the perimeter of the building and the forecourt in front of the ticket office at intervals of 1m or less, and extend the retaining wall down to the terrain so the plaza floor does not float above the slope. Set the bottom of the wall 0.3m below ground at each point. These dimensions and the gray stone are visual modeling choices.

Use the OSM footprint (72×76m, 3,385㎡). Wikipedia lists the levels as L/B1~5F. The building is set into the hillside, with 3 floors visible from the road (a visual modeling choice). Floor height is 4.2m.

| Component | Dimensions | Color | Material | Basis |
| --- | --- | --- | --- | --- |
| Plinth | Full footprint, height 1.2 | `#8f8b84` granite | Roughness .9 | Visual modeling choice |
| Floor 1 | 100% of footprint, 4.2 | Columns `#26282a`, glass `#4d5c63` | Black columns spaced 6m apart, full-height glazing | R23 |
| Floor 2 | 90% of footprint, 4.2 | Dark gray panels `#3a3d40`, light green strip `#8bd13a` | Panel joints at 1.2m intervals | R18 |
| Floor 3 | 76% of footprint, 4.2 | `#3a3d40` | Ribbon windows | R18 |
| Roof terrace | 4m wide around Floor 3 | Deck `#8a6848` | 0.14m wood boards | R11·R13 |
| Cylinder around tower shaft | Radius 9m, height 12.6 | `#b9bcbe` silver | Metalness .8, roughness .3, vertical seams | R23 |
| Windows on Floors 1~3 | Width 1.5, mullions 0.085 | Glass `#4d5c63`, mullions `#26282a` | Roughness .12, metalness .15. Multiply glass-color emissive intensities of 0·.04·.08·.12 by .45 at sunset and 1 at night. Leave at least half unlit | Visual modeling choice |
| Ticket office and canopy | Width 14, depth 2, canopy depth 2.9, height 0.92, top surface at 4.6 | Panels `#3a3d40`, frame `#26282a` | Metal panels, shading .42~1 from bottom to top | R18, dimensions are visual modeling choices |
| Canopy sign | TICKET height 0.64, side strip thickness 0.08, end post width 0.48 | Letters `#f4f4f2`, strips `#8bd13a` | White 3D letters (stroke width 0.1), horizontal strips on both sides and diagonal strips on the posts | R18, dimensions are visual modeling choices |
| Ticket windows and door | 4 ticket windows spaced 2.1 apart, glass height 0.86, overhead menu board height 0.58, right-hand door width 1.4 | Floor 1 glass and black frames, bright panels `#f4f4f2` | Glass reflection colors `#b9bcbe`·`#5f6f78`, metal panel reflection color `#6a7980`, metal sills, 2 white information boards on the left (width 1.06, height 2.1) | R18, window count and layout are user-specified, dimensions are visual modeling choices |
| Deck in front of ticket office | 18×6, height 0.72, boards 0.14, 3 steps (riser height 0.2, tread depth 0.46) | `#8a6848`, gaps `#7a5a3c` | Wood shading .46, brightness varies by ±6% per board | R18, width, depth, board width, and step count are user-specified. The remaining values are visual modeling choices |
| Queue barrier | 6 posts, height 1, base diameter 0.36 | Silver `#d9dbdb`, rope `#26282a` | Metalness .7, roughness .3 | R18, count is user-specified, dimensions are visual modeling choices |
| Plaza in front of ticket office | Width 24, depth 12, square pavers with sides of 0.6 | `#a7a39b` ±6%, joints `#8a867f` | Same pavers as the summit, roughness .9, face shading .29, joint shading .21 | Visual modeling choice |
| Name lettering | Raise the light green N, which is 1.6 high, by 0.8. The white SEOULTOWER letters are 1.12 high | `#8bd13a`, `#f4f4f2` | 3D letters | R18, dimensions are visual modeling choices |

## Summit Facilities

Place three groups of two people walking side by side in the paved plaza around the octagonal pavilion. Have the groups circle the pavilion at a distance of 8.7~9.5m and have two groups walk back and forth in the east plaza. Place three benches and low flower beds along the edge of the east plaza paving. The number of people, walking routes, and furniture count and placement are visual modeling choices based on the diorama’s density. Keep the pathfinding and camera coordinates unchanged. Keep forest trees out of the area within 12.5m of the pavilion and off the east plaza paving. For occlusion checks, use a radius of 6.5m for the pavilion base and 7.1m to the eave tips.

| Facility | Dimensions | Color | Material | Basis |
| --- | --- | --- | --- | --- |
| Summit facility budget | At most 110,000 triangles total for the octagonal pavilion, surrounding facilities, beacon station, and cable car | — | Share opaque partsMaterial | User-specified |
| Octagonal pavilion base | Corner-to-corner diameter 13.0, height 0.9, long stone blocks 0.9×0.3, corners cut to fit | Granite `#bdb6a8` ±6%, joints `#7d776b` | Beveled edges, shading .14~.32, joint shading .14 | R03·R05, stone size is user-specified |
| Steps | 4 steps each at front and back, width 4.5, riser height 0.225, tread depth 0.4, side stones 0.3 wide on both sides | Same as the pavilion base | 5 long stone blocks per step, with the same stone below the first step where the slope exposes it | Visual modeling choice |
| Octagonal pavilion columns | 8 outer columns (circle diameter 10.4), 4 inner columns (circle diameter 4.2, a visual modeling choice), height 3.6, diameter 0.36 | Vermilion paint `#a83a2c` | Roughness .6 | R03 |
| Octagonal pavilion brackets | Within 1.3 above the columns, 1 bracket set per outer column and 2 between columns, 3 tiers each of transverse and projecting bracket arms | Green `#2f8a72`, blue `#2b5f8e`, red `#b0372a`, yellow `#d9b24a`, white `#f4f4f2` | Green base with four colored bands and painted end motifs, repeating patterns under beams and beside columns at intervals of about 0.2, roughness .6 | R03·R05, counts are user-specified |
| Rafters and outer rafters | Eave overhang 1.9, 18 pairs per side, spacing about 0.3, rafter diameter 0.2, square outer rafters with sides of 0.16 | Same decorative paint as the brackets | White circles inside green borders, square outer rafters above, coffered ceiling with a green and red grid spaced at 0.6 | R03·R05, detailed dimensions and ceiling are visual modeling choices |
| Octagonal pavilion roof | Eave tip height 5.2, ridge height 8.6, corner rise 0.6 | Tiles `#4a4e51`, channels `#3a3d40` | Tile channels spaced at 0.3 | R03 |
| Roof finial | Height 1.0 | `#3a3d40` | | R03 |
| Beacon station platform | 17.0×6.9 (OSM), height 1.4 | `#76716a` rubble stone | Rubble masonry | R16 |
| Five beacon towers | Diameter 2.1, straight body 2.0, bullet-shaped cap 1.6, total height 3.6 | Brick `#5f5c57`, joints `#a6a198` | Bricks 0.45×0.18 | R02·R16 |
| Beacon openings | 0.45×0.9, high on the front face (1.8~2.7 above the base, a visual modeling choice) | `#1c1c1c` | | R02 |
| Wall behind the beacon station | Height 1.4 above the platform, rubble stone width 0.5~0.8 | `#76716a` rubble stone | Three courses of irregularly cut stone | R16 |
| Railing in front of the beacon station | Height 1.5, panel width 2.2, thickness 0.18, square stone posts with sides of 0.3 | `#d6d2c6` white stone | Vertical balusters below, pierced circles and arches above, vine reliefs and decorative post caps | R16 |
| Railing details | 7 panels, 4 circle-and-arch pairs per panel, name stone 3.3×1.25×0.64 | Name stone `#bdb6a8`, lettering `#1c1c1c` | Front left | Visual modeling choice |
| Upper cable car station | GIS footprint 18.7×22.7, height 13.4, stone panels about 1.2×0.6 | Walls `#c4b59c`, joints `#7d776b`, roof band `#237354`, sign `#2b5f8e` | Beige stone panel walls, glass entrance 5.8 wide beside the vertical sign, wooden platform 3.2 deep, silver railing and red queue ropes, black vertical cladding and a thin canopy above the exit, teal glass doors with visible interior lighting and silver handles | GIS footprint and height. Entrance component dimensions and counts are estimated from nighttime photos |
| Station access stairs | 7 steps turning toward the hillside, width 1.4, riser height 0.18, tread depth 0.32, railing height 1 | Granite `#bdb6a8`, steel `#8c9094` | Cut stone and metal handrails | Visual modeling choices that bridge the elevation difference between the slope and the entrance |
| Downhill side | Center-to-center spacing of 4.7 between the two lines, pulley diameter 3, center height 9.34, 6 downhill from the line origin | Steel `#8c9094`·`#c9ccce`, grooves `#2f3436` | Cabin openings and pulleys, cross-braced lattice supports | c02·c05, layout and dimensions are visual modeling choices |
| Cable car cabin | 4.2×2.4×2.6, 3 bays on each of the four sides, glass height 2 | Frame, hanger arm, and wheel frame `#4a5054`, trim `#c9ccce`, glass `#4d5c63` | Metalness .6, roughness .3, glass metalness .4 and roughness .18, reflection colors `#6a7980`·`#b9bcbe` | c06·c07, dimensions and window divisions are user-specified |
| Love lock railing | Height 1.25, wood paneling 0.55 + metal grid 0.7 | Boards `#7a5a3c`, grid `#8c9094`, locks in 8 colors | 0.07 per lock slot | R14·R21 |
| Love lock tree | Cone diameter 1.4, height 3.0 | Locks in 8 colors | | R11 |
| City wall path | Height 2.6, thickness 1.8, parapet 0.9 | `#a19a8c` granite ±6%, joints `#7d776b` | Facing stones 0.6×0.4, stone shading .34, joint shading .30 | Seoul City Wall |
| Summit paving | Pavers 0.6×0.6 | `#a7a39b` ± 6% | Joints `#8a867f` | Visual modeling choice |

Vertex shading uses multipliers applied to linear color to bring out surface texture on sunlit faces at midday. These multipliers are visual modeling values. The two values apply to the bottom and top. Vary the multiplier by ±6% for each facing stone in the city wall.

Lock colors: `#d8b23a`, `#c43a3a`, `#3b6fb6`, `#e07ab0`, `#4fa36a`, `#8a8f96`, `#f0f0ec`, `#2d2d2d`.

## Modeling Method

Build the models with the [mesh tools](../../../game-map/src/world-real/mesh-utils.js) ported from ShuraHall. Refine the cylinder and box primitives. Revolve cross-section profiles to create rotational shapes (`lofted`, `LatheGeometry`), bevel the edges of stones and pavers (`chiseled`), bake vertical shading into the vertices (`bakeVerticalAO`), and merge static parts by material (`batchStaticParts`).

## Named Buildings in the Namsan Region

The tables list the references and modeled components for the [Namsan Library model](../../../game-map/src/world-real/namsan-buildings.js).

| Photo | Photographer and date | License | Features verified |
| --- | --- | --- | --- |
| l00 [Namsan Library](https://commons.wikimedia.org/wiki/File:남산도서관.jpg) | KSH1015, 2023-11-17 | CC BY-SA 3.0 | Wide eaves as seen from the road, vertical windows on the side wing |
| l01 [Overview of Namsan Library](https://commons.wikimedia.org/wiki/File:남산도서관_전경.jpg) | Pectus Solentis, 2009-01-04 | CC BY-SA 2.0 KR | Lettering on the front and side, three projecting floor slabs, beams, railings, glazed stairwell, and brick walls |
| l02 [Namsan Library main entrance](https://commons.wikimedia.org/wiki/File:남산도서관_정문.jpg) | Pectus Solentis, 2009-01-14 | CC BY-SA 2.0 KR | Glass doors with silver frames and a vertical nameplate on the right-hand stone column |

The footprint center (37.553010, 126.981453) comes from Integrated GIS Building Data feature 11170000088000 in Seoul tile -13_0. The facade is estimated to face southwest at 209.5°, based on the approach road and the placement of the corners in l00·l01. Dimensions below are in m. The model follows the shapes and colors visible in the photos. Dimensions without survey data, color codes, and material settings are modeling values.

| Component | Dimensions and layout | Colors and materials | Basis |
| --- | --- | --- | --- |
| Main building | 5 stories above ground, height 24, approximately 43.2×43.2 for the square portion of the roughly 2,659㎡ footprint | Reinforced concrete | GIS footprint, story count, height, and structure |
| Story heights | Lower level 3.2, level above it 5.4, upper three levels 4.6 each, roof slab 1.6 | Lower-level stone #938e86, roughness .9, ground-level shading .42~1 | l01 shows part of the lower level and a tall brick level. Individual story heights are modeling values |
| Floor slabs and columns | Slabs .86 thick and projecting 3.4 beyond the windows, square corner and upper-level columns .55 per side, 5 bays per side at roughly 7.4 intervals, lower beams .23×.28, railing height .96, horizontal rails .08, vertical bars .055 | Concrete #dedbd3, roughness .78, underside shading .42, wall shading under the eaves .42~.65, railings and window frames #a2a7a6 with roughness .32 and metalness .65 | The slabs in l01 are about 1/5 of a story high. The slender columns and beam spacing are modeled |
| Roof | Slab 1.6 thick, projecting 1.4 farther than the floor slabs on all sides | Same color as the concrete, top surface #878984 | Deep eaves in l00·l01 |
| Windows and stairwell | Ribbon windows 2.8 high, 4 windows per column bay, frames .085, lower-level side windows at the same spacing, right-hand stairwell 4.2 wide and 4.6 deep with horizontal framing at each half-story | Glass #35494b·#50666a, stairwell #708893, roughness .16, metalness .38, nighttime emissive values 0·.08·.18 | l01. Reflections and interior lighting are modeled |
| Brickwork and side wing | Brick courses .13 high with .025 joints next to and above the 1st-floor entrance, brickwork above the entrance 14 wide, side wing 13.2 high, window spacing roughly 1.8 | Brick #804637, mortar joints #593832, roughness .9, concrete and glass on the side wing | l00·l01. The rear layout and side-wing height are modeled |
| Entrance | Glass doors 6.4 wide, 4.2 high, and set back 1.8, canopy 12×.68×6.4, supports .34 in diameter, square stone columns .92 per side, nameplate .46×1.86 | Glass #265155, silver frames and canopy, stone #bdb6a8, wood #d69e55, lettering #362b25 | l01·l02. The modeled entrance fits within one story |
| Entrance steps | Width 12, tread depth .4, riser height .18, up to 14 steps, upper landing 12×5 | Stone #bdb6a8, plinth #938e86, roughness .9 | The terrain in front of the entrance is about 1~2.5 below the threshold. The modeled steps follow the slope to the entrance |
| Roof lettering | Five Korean characters spelling Namsan Library, height 1.22, spacing 3.6, stroke width .16 | Green #075449, roughness .4, metalness .35 | Front and left side in l01 |

The comparison view for l01 uses a bearing of 237.5° and a distance of 70.5 from the footprint center, an eye height of 1.6 above the ground, and a vertical field of view of 36.3°. These settings were estimated from the positions of the left edge of the roof, the three floor slabs, and the stairwell in the photo. The entrance is to the right of center, so its camera shifts to a bearing of 201°. A street tree stands at 126m along that bearing, so the medium-distance comparison view uses 92m.

### Six Performance Venues in Namsan

Keep the camera locations and arrival screens specified in [PRD LQ-05](../../PRD.en.md) and change only the building exteriors and framing. Use photos only to check the models. The search found only one photo of Chungmu Arts Center on Wikimedia Commons. The Korean traditional music venue was found using the hanok village category and its location. Photos near the Drama Center coordinates did not show the exterior. The table names the publishers for sources outside Wikimedia Commons.

| Photo | Building and feature | Source | License |
| --- | --- | --- | --- |
| [h1](https://commons.wikimedia.org/wiki/File:Jeongdong_Theater_in_2020.jpg) | Overview of Jeongdong Theater | Wikimedia Commons · The Seoul Institute | CC BY 4.0 |
| [h0](https://commons.wikimedia.org/wiki/File:KOCIS_the_National_Theater_of_Korea_(6387756747).jpg) | Haeoreum Theater facade | Wikimedia Commons · Korea.net / Korean Culture and Information Service | CC BY-SA 2.0 |
| [h6](https://commons.wikimedia.org/wiki/File:KOCIS_the_National_Theater_of_Korea_(6387766973).jpg) | Haeoreum Theater corner | Wikimedia Commons · Korea.net / Korean Culture and Information Service | CC BY-SA 2.0 |
| [h7](https://commons.wikimedia.org/wiki/File:KSH_Jeongdong_(56).JPG) | Jeongdong Theater stone gate | Wikimedia Commons · KSH1015 | CC BY-SA 3.0 |
| [c0](https://commons.wikimedia.org/wiki/File:Korea-Seoul-Chungmu_Art_Hall-01.jpg) | Chungmu Art Hall at night | Wikimedia Commons · neochicle | CC BY 2.0 |
| [m0](https://commons.wikimedia.org/wiki/File:Myeongdong,_Seoul_-_Myeongdong3165.jpg) | Myeongdong Theater at night | Wikimedia Commons · lumoplank | CC0 |
| [m1](https://commons.wikimedia.org/wiki/File:National_Theater_Company_of_Korea,_MyeongDong_Theater.jpg) | Myeongdong Theater corner | Wikimedia Commons · Exj | CC BY-SA 4.0 |
| [d2](https://cdn.sisain.co.kr/news/photo/201808/32552_62932_4803.jpg) | Drama Center right wall | SisaIN | No public-use license shown |
| [d6](https://magazine.sfac.or.kr/_upfiles/editor/497C4512-2DFA-491F-8891-FFD811A4177C.jpg) | Drama Center windows | Seoul Foundation for Arts and Culture | No public-use license shown |
| [v97](https://commons.wikimedia.org/wiki/File:Namsangol_Hanok_Village_20240409_071.jpg) | Overview of the Korean traditional music venue | Wikimedia Commons · Mobius6 | CC BY 4.0 |
| [v98](https://commons.wikimedia.org/wiki/File:Namsangol_Hanok_Village_20240409_072.jpg) | Korean traditional music venue signboard | Wikimedia Commons · Mobius6 | CC BY 4.0 |
| [v100](https://commons.wikimedia.org/wiki/File:Namsangol_Hanok_Village_20240409_074.jpg) | Korean traditional music venue inner courtyard | Wikimedia Commons · Mobius6 | CC BY 4.0 |
| [v101](https://commons.wikimedia.org/wiki/File:Namsangol_Hanok_Village_20240409_075.jpg) | Korean traditional music venue facade and ramp | Wikimedia Commons · Mobius6 | CC BY 4.0 |
| [z1](https://commons.wikimedia.org/wiki/File:2013-05-16_12.31.16_최광모.jpg) | Korean traditional music venue main gate | Wikimedia Commons · Choi Gwang-mo | CC0 |
| [g2](https://malay.visitseoul.net/comm/getImage?fileNo=1&fileTy=MEDIA&parentSn=23022&srvcId=MEDIA&thumbTy=L) | Korean traditional music venue approach | Seoul Tourism Organization | No public-use license shown |
| [g4](https://www.korea.net/upload/content/editImage/20231110141607753_ZCPOZNUE.jpg) | Korean traditional music venue at night | Korea.net | No public-use license shown |
| [g6](https://wimg.heraldcorp.com/content/default/2021/05/06/20210506000820_0.jpg) | Korean traditional music venue main gate | Herald | No public-use license shown |
| [c2](https://cdn.times.uos.ac.kr/news/photo/202304/10613_11145_5216.jpg) | Chungmu Arts Center corner | University of Seoul English-language newspaper | No public-use license shown |
| [c3](https://www.caci.or.kr/Down/Display/202312/%EC%B6%A9%EB%AC%B4%EC%95%84%ED%8A%B8%EC%84%BC%ED%84%B0_%EC%99%B8%EA%B2%BD.jpg) | Chungmu Arts Center facade | Chungmu Arts Center | No public-use license shown |

The footprints, story counts, and registered heights come from the Seoul building tiles. Dimensions below are in m. Plinths, individual story heights, bearings, and photo fields of view were estimated to fit the footprints. The [close-up view list](../../../game-map/geodata/closeups/namsan.json) records the comparison camera positions and fields of view.

| Building and photos | Tile and footprint ID | Stories and plinth | Columns and roof | Entrances and lettering |
| --- | --- | --- | --- | --- |
| Haeoreum Theater h0·h6 | -11_0 GIS 11140000181590. The model uses the southeastern section, 72 wide, of the footprint grouped under the annex. Feature 11140000054650 at the venue coordinates is a separate building with a height of 5.2. | The tile records 2 stories, with 5 tiers of glazing on the facade, a plinth of 4.8, and 24 steps | 14 columns across the facade at intervals of 5.2, eaves 6 deep, and a curved roof edge | Wide central stairs, Haeoreum Theater lettering at the center of the eaves |
| Myeongdong Theater m0·m1 | -13_-1 GIS 11140000144780 | 5 stories, height 28.4, plinth 0.3 | Rounded corner with a radius of 7, vertical trim and round windows, and a glass cylinder above | Theater name above the canopy on the southeast corner |
| Seoul Namsan Gugakdang v97·v98·v100·v101 | -12_0 [OSM relation 6070716](https://www.openstreetmap.org/relation/6070716), 3 footprints. The GIS data has no footprint at this location. GIS 11140000203720, 37 to the east, is a separate building 6 wide. | 1 story above ground, plinth 0.6, stairs to the basement | 3-bay main gate, tiled roof raised at the center | Korean signboard above the north gate, ramp 3 wide on the right, lower-level entrance on the courtyard side |
| Chungmu Arts Center c0·c2·c3 | -10_-1 GIS 11140000189640 | 6 stories, height 43.15, plinth 0.6 | Glazed lobby, vertical stairwell, and projecting flat roof | Glass doors on the south side, vertical theater name on the left wall |
| National Jeongdong Theater h1·h7 | -14_-1 GIS 11140000110770 and the roadside wall from [OSM 768725783](https://www.openstreetmap.org/way/768725783) | 2 stories, height 13.63, plinth 0.3 | Red brick and flat roof, 2 round columns at the stone gate | Jeongdong Theater lettering above the southwest stone gate |
| Drama Center d2·d6 | -12_0 GIS 11140000156470 existing footprint | Tile shows 4 stories and a height of 16, plinth 0.3 | Vertical mullions in the curved glass wall and concrete walls of varying heights | Namsan Arts Center Drama Center lettering on the curved north canopy |

#### Venue facade proportions and arrival framing

The proportions of the features visible in the photos were fitted to the outlines in the Seoul tile. Bearings are measured clockwise from north at 0°. Column counts include the colonnade columns and gate posts visible from the front. Curtain wall mullions are counted separately from columns.

| Building | Front bearing | Photo-derived proportions and model dimensions (m) | Arrival framing |
| --- | --- | --- | --- |
| Haeoreum Theater | 136° | In h0, the roof is about 2.5 times as wide as it is high. Roof width 76, top of eaves 30.55, column height 22.3, stair width 47, riser height 0.2 | Frame the glass wall behind the columns, the lettering on the eaves, and the stairs together. |
| Myeongdong Theater | Corner where the wall facing 169° meets the east wall | In m0·m1, the canopy is about 1/6 of the tower height. Top of canopy 4.2, round tower 25.2, center of round window 19.55, one row of windows above the arch | Shoot toward the corner from the southeast alley. A registration point on the east exterior wall keeps Myeongdong Nanta Theater in the shot list within 80m. |
| Seoul Namsan Gugakdang | 355° | In v97, the gate is about 1/3 as wide as the facade. Facade 27, three open bays spanning 9, 4 columns, underside of eaves about 4.6, signboard 3.6×0.68 | Shoot from the front courtyard where the gate and ramp are visible. For the photo comparison, the eye height was set to 4.2 to see over the retaining wall in the map. |
| Chungmu Arts Center | 171° | In c3, the main glass wall is about 6 times as wide as the stairwell. Glass wall 23, stairwell 4, roof slab width 24, vertical sign 2.4×13 | Frame the glass doors and the vertical sign on the left together from the plaza. |
| National Jeongdong Theater | 218° | In h7, the stone lintel is about 1.8 times as long as the columns are high. Stone lintel 7.2×0.96, column height 3.94, center-to-center spacing 4.46, brick course spacing 0.128 | The interior stairs and glass doors are visible between the stone columns. |
| Drama Center | 11° | In d6, the canopy is about 1/3 as high as the right wall. Top of canopy 5.05, curved surface radius 15.5, 12 mullions, top of curved surface 14.45, right wall 16 | Shoot at an angle from the open space between the school building and the theater. |

#### Model size and verification method

The Seoul tile was loaded and `draw` was run for each model. The length of `Parts.index` was divided by 3. The sign face that uses the shared lettering atlas adds 2 triangles per building, counted separately. Stairs and columns were also counted for each building.

| Building | Close-up sheet | Triangle count (excluding sign faces) | Location image |
| --- | --- | ---: | --- |
| Haeoreum Theater | namsan-haeoreum.jpg | 23,196 | seoul-OA-21052-002971.webp |
| Myeongdong Theater | namsan-myeongdong.jpg | 29,180 | seoul-OA-16021-3010000-CDFE1230002009000001.webp |
| Seoul Namsan Gugakdang | namsan-gugak.jpg | 75,084 | seoul-OA-16021-3010000-CDFE1230002007000001.webp |
| Chungmu Arts Center | namsan-chungmu.jpg | 11,760 | seoul-OA-21052-002446.webp |
| National Jeongdong Theater | namsan-jeongdong.jpg | 3,614 | seoul-OA-15446-2575.webp |
| Drama Center | namsan-drama.jpg | 18,768 | seoul-OA-16021-3010000-CDFE1230001962000002.webp |

| Three.js skill | Rules applied |
| --- | --- |
| geometry | Walls follow the outlines and have beveled corners. Columns and towers use lathed profiles, and arches use profiles swept along curves. |
| materials | Stone, glass, and metal use different roughness and metalness values. |
| textures | Lettering was packed into the existing sRGB sign atlas. The comparison photos were left out of the map. |
| lighting | Contact shadows were added at the base. Window and under-eave lights turn on according to the time of day. |
| shaders | Existing vertex attributes carry surface and emissive values for each part. |
| postprocessing | Midday views with and without postprocessing were compared using the same framing. |
| animation | Buildings stay fixed, and the existing arrival camera points at the main entrance. |
| performance | Public building vertices and materials were merged per Seoul tile. |

## Namsan Sports Field

The boundaries of the sports field and adjacent courts, about 970m southwest of N Seoul Tower, follow the surface data for Seoul tile `-13_1`. Sports and surface types come from the ways with matching IDs in the archived `seoul-261211.osm.pbf`. 364000308 is a grass soccer field, 364000309 is a sand soccer field, 364000310 is a tennis court, and 364000312 and 985859844 are basketball courts.

The [sports field surface](../../../game-map/src/world-real/namsan-fields.js) follows the terrain triangles directly. No grass clumps are placed within the five boundaries. The court colors, line markings, and division of the long basketball court into two are estimates based on the boundaries and sports.

## Namsan Park

The Namsan Outdoor Botanical Garden uses the boundaries of ten gardens and parks from the archived `seoul-261211.osm.pbf`. Within Namsan Park 244397333, the forest floor is shaded according to slope and light direction, and walking paths retain their brightness when zoomed out. The ground color data uses a blue channel value of 249 for botanical garden plots and 255 for Namsan Park forest. Existing ground data has a maximum of 240.

The Paldo Pine Grove 1581662514 and Ginkgo Garden 1581686177 retain the existing tree coordinates and use species based on the plot names. Azalea Hill 1581686181 shows flowers in spring, and the Rose of Sharon Garden 1581686179 shows flowers in summer. A shrub cluster has a maximum horizontal radius of 1.30m. Clusters are placed clear of paths, parking lots, buildings, water surfaces, and plot boundaries. The source data contains no survey of individual trees or flowers. Counts, sizes, and flowering coverage are estimates for rendering.

Within the Namsan Park forest (OpenStreetMap way 244397333), tree centers are kept 6m from fortress wall segments. The bounding rectangle around a diagonal wall segment is used only to find candidates for the distance check. The 8m rule for keeping forest paths clear still applies. Oak and black locust canopy widths are increased by up to 20%, with the result capped at the 7m tree spacing. Trees that were already wider keep their original width. Canopy widths are values used for the diorama.

Baekbeom Park uses version 5 of OpenStreetMap relation 10804175 in Seoul tile `-13_0`. Land use within the inner boundaries is checked against ways in the archived `seoul-261211.osm.pbf`. Forest areas are 779347582·585·587·588·591 and 781316502, gardens are 779347584·586·589·590, the low shrub area is 784510177, and the plaza is 779347583. For the stone-paved walkway 781316503, the original vertices were converted to EPSG 5186 and recorded as eastward and southward offsets in meters from the tile center.

The map and terrain rendering workers both read the [park data](../../../game-map/src/mapped/namsan-parks.js). The [ground renderer](../../../game-map/src/world-real/terrain-mask.js) uses the fourth value in the paving data to identify open areas in Baekbeom Park, Namsangol Park, and Yejangjarak Park. Water, forest, sports fields, and interior holes are excluded. Grass color, walkway stone color, joint spacing, and tree positions are estimates for rendering.

## Namsangol Hanok Village

The arrival point for location record OA-21050/000276 is at 37.559284 degrees north and 126.994477 degrees east. The Min Family House from Gwanhun-dong, on the east side, was chosen to represent the village as a whole. The long side of the `osm/way/369965861:0` boundary facing the courtyard in tile `-12_-1` sets the roof orientation. A single rectangular roof would cover the inner courtyard. The [Min Family House](../../../game-map/src/world-real/namsangol.js) is built in three sections on the north, east, and west sides, leaving the earthen courtyard open. The shared landmark entrance is omitted when this model is present.

The [Seoul Metropolitan Government photos of the Min Family House](https://mediahub.seoul.go.kr/archives/1220104) are used to check the roof tiles, rafters and traditional lanterns under the eaves, white west wall, interior columns and wooden floor, and stone retaining walls. The [house description in the Encyclopedia of Korean Culture](https://encykorea.aks.ac.kr/Article/E0024156) was also consulted. Eave heights, column spacing, door and window lattice patterns, courtyard slope, and figure placement are estimates for rendering. Each building's measured restoration scope is treated separately.

In the [shot list](../../../game-map/geodata/closeups/namsan.json), the coordinates for `namsan-min-house` mark the camera's aim point on the courtyard-facing facade. The [reference photo](https://mediahub.seoul.go.kr/wp-content/uploads/2019/04/6256e334ebd7335dd858ed259ce3199e.jpg) is stored as `min.jpg` in the local photo folder. The game uses an image captured from the model.

## Namsan Residential Area

Count buildings whose center points fall within 1,000m of the center of N Seoul Tower along both the east–west and north–south axes. Exclude copies of neighboring buildings visible at the boundary. If the source building data classifies the roof as `pitched`, prefer the existing hip or gable geometry. For concave footprints that support neither shape, set the ridge parallel to the longest edge. Triangulate the footprint, then split each face where it meets the ridge to connect the roof and gables. Skip buildings with courtyard holes.

Roof classifications combine roof tile records from the building register, OpenStreetMap roof tags, and estimates based on the year of completion and structural type. Actual roof slopes and ridge positions are estimated. Summer deciduous trees in Namsan Park use the same brightness adjustment in near and far views, based on the terrain's southeast-facing slope and elevation.

### Courtyards and floor counts of wooden buildings on Namsan

In the Namsan diorama, buildings with a hanok roof classification use a dedicated model first. For the 530 buildings other than the Min Family House in Gwanhun-dong, the model places a base, columns, lintels, doors, and windows along each wall of the source footprint. The 525 buildings with floor-count data use the recorded count. The remaining five are assumed to have one floor. The classification is based on timber framing and roofing materials, so only some of these buildings may be traditional houses.

Roof height is based on the shortest distance between walls. The model avoids creating rectangles that span courtyards. The eaves extend 0.55m beyond the walls. Roof pitch, floor height, eave length, and door, window, and column spacing are modeling values. Yoon Taek-yeong’s ancestral shrine follows the 16 vertices of the archived OpenStreetMap way 369965863.

### Namsan Cable Car lower boarding station

The model uses the 21-point footprint, 5 above-ground floors, 21.2m height, and 80.87m base elevation from GIS Integrated Building Information record 11140000070710. OpenStreetMap way 61855801 leads toward the upper station at a bearing of 148.51°. The 2003 photo in c04 shows beige stone panels, white bands, green eaves, a vertical Korean sign, an entrance canopy, glass windows, and two upper openings. The photo does not show the back or interior. The road at the 1st floor is about 1.6m above the base. The front canopy is at 5.1m, and the boarding level is at 12.6m. The two lines meet the station at 17.6m above the base, 2.35m to either side of a point 1.263m to the right and 3.746m forward of the building center. The intermediate support towers retain their existing positions and heights. Platform, pulley, and column positions, floor-by-floor heights, and material dimensions are modeling values.

### Memorial hall and city wall exhibition hall on western Namsan

The Ahn Jung-geun Memorial Hall follows the twelve glass volumes arranged four across and three deep, the translucent cladding, the transparent corners, and the approach shown in [D.LIM’s design description and photos 01·02·03·10](https://www.archdaily.com/335043/ahn-jung-geun-memorial-hall-d-percent-c2-percent-b7lim-architects). The 40.3×30.2m footprint of OSM way 464461416 matches the layout in the photos, and its center is 3.6m from the photo coordinates. The GIS building of the same name farther north is retained. The 10m spacing, 9.24m bay width, 10.4m above-ground height, bands between floors, vertical glass joints, and southwest-facing front at 204.94° are modeling values.

The Hanyangdoseong Site Exhibition Hall follows the open shelter, city wall, low viewing path, and railings shown in the [Seoul Metropolitan Government layout diagram](https://seoulcitywall.seoul.go.kr/content/129.do) and [Seoul Metropolitan Government site photos](https://mediahub.seoul.go.kr/archives/2002842). The model uses the building=roof and historic=archaeological_site tags from OSM way 1050453984. It retains the original angled roof outline. The 8m height at the top, 8m column spacing, size and placement of the displayed stones, side orientation of 206.8°, and sign location are estimates.

On parcel 1114012100101000177 in VWorld AL_D010_11_20261209, only building 16273 has 19 floors. The floor counts for 6150·6853·7197·18764 are blank. The detailed Namsan map omits the parcel-level count of 19 floors copied to these four buildings. It uses the existing area thresholds to render them at 3.8·5.2·5.2·3.8m, respectively. Their actual floor counts remain unverified. The source tiles are retained.

### Multiple buildings on the same parcel on Namsan

2026-12-15. If a parcel in VWorld AL_D010_11_20261209 contains multiple footprints and the single main building entry in the Seoul Building Register summary (OA-22424) cannot be matched by building name, do not copy the register height to the other buildings. Check 1km in every direction from both the photo coordinates and the actual model center. For footprints with an existing floor-count record, use the original floor count and render the height as floor count×3.2+0.6m. If there is also no floor-count record, use the modeling values from official_buildings.height of 3.8m for areas under 120㎡ and 5.2m for areas at or above that threshold. On the same parcel, 11170000090470 is the only footprint (492.50㎡) within 1% of the recorded building area of 487.73㎡. The 2 floors and 10m height remain estimates.

Footprint 11170000087930 west of N Seoul Tower overlaps the lattice tower in OSM 238866254. The OSM outline fully covers the GIS footprint, and the GIS footprint accounts for 85.4% of the OSM area. The 60m height and lattice structure come from OSM. Archived Namsan photos 08·09 show the tapering outline, red and white bands, and mast at the top. The base width, spacing between levels, member thickness, and color transitions are modeling values. The existing N Seoul Tower model retains its position and height.

### Chojun Textile and Quilt Museum and Sosulguem Gallery on Namsan

The models are cross-checked against VWorld AL_D010_11_20261209, the building register, and road outlines. The quilt museum is a place from the national museum and art gallery standard dataset. Sosulguem Gallery is not in the place list. Only its model stands, at the coordinates in the [Namsan landmark list](../../../game-map/geodata/cities/seoul/landmarks/namsan.json). The Hanyangdoseong exhibition hall works the same way.

- The Chojun Textile and Quilt Museum uses the angled footprint, 11.9m height, and 3 floors of the Namsan-dong Jeil Building (11140000010260). [Seoul’s official tourism photos](https://korean.visitseoul.net/museum/초전섬유퀼트박물관/KOP006463) 3588·75487·75488 show pink stone cladding and bands, two rows of large windows, small square windows, a rounded entrance canopy, a garage, and stairs. The 86° orientation toward Toegye-ro 18-gil, entrance height and detailed dimensions, and the unseen rear are estimates.
- Sosulguem Gallery occupies the 1st floor of the Blue Building (11170000089890). The model has white lettering and shapes on the glass, along with the concrete columns, wall lights, triangular pattern, display stand, and flooring shown in the [gallery directions video](https://sosulguem.com/location). At 13 seconds, the video provides a reference for the 8 horizontal bars of the grid, one display stand, and a vase. Both VWorld and the building register list 2 floors and a height of 7.3m. The facade facing Sinheung-ro 20-gil at 56.7°, lettering and shapes on the glass, door and light fixture dimensions, display stand position, 2nd-floor cladding and windows, and rear are estimates.

### Guide maps and playground equipment for two parks on Namsan

Namsan Park in Seoul’s Major Parks dataset OA-394 and Sowol-gil Children’s Park in the National Urban Park Standard Dataset 11170-00010 retain their registered coordinates. The map geometries are OSM 244397333 and 878546385. OSM lists the latter as Sowon-gil Children’s Park. Use the name from Yongsan-gu’s records and check that the coordinates are inside the park.

The guide maps put north at the top and show green spaces, roads, walking paths, buildings, and water from the map tiles. The Namsan Park map extends into the tile to the north. Red dots mark the registered coordinates. The guide boards and stone markers are game assets. The play structure, swings, and drinking fountain listed in Yongsan-gu’s records are placed according to the slope and existing buildings in the park. The locations, shapes, and colors of the playground equipment are estimates.

### Korea House Folk Theater

The place record comes from Seoul’s performance hall license dataset OA-16021. The theater photos on the [Korea Heritage Agency’s venue rental page](https://www.kh.or.kr/cms/content/view/556) show the stage from the audience seats. For the exterior, cross-check the front and central courtyard photos from the same sources with [Korea House venues](https://www.kh.or.kr/cms/content/view/1612) and Figure 3-6 on page 39 and Figure 3-8 on page 41 of Daejeon Sejong Research Institute Policy Study 2021-16, [Traditional Food in Sejong City and Ways to Use It as Cultural Content](https://www.dji.re.kr/download.es?bid=0001&f_path=board&filename=16306421513511.pdf&filenameOrg=16.pdf#page=57). From the front courtyard, the Folk Theater is on the left and Haeringwan is in the center. Chwiseongwan is a separate building with horizontal slats around it.

In VWorld AL_D010_11_20261209, 11140000096310 contains the hanok buildings around the central courtyard and Chwiseongwan in a single footprint. The building register for 80-2 Pil-dong 2-ga lists a structure with 1 above-ground floor and a height of 6.5m and another with 4 above-ground floors and a height of 17.4m. Keep the source footprint and render the buildings separately using the bends in the outline and the site plan. The orientation of 292° toward the front courtyard, boundaries between buildings, eave heights, door and window spacing, bases, stairs, and information plaques are modeling values. The photo target is the front courtyard side of the hanok that houses the theater.

The site plan shows the parking entrance and front courtyard as separate areas. The front courtyard photos show stone paving and stairs. In Namsan only, omit the automatically generated parking lines and arbitrarily placed vehicles for OSM 766905411, which combines the front courtyard and approach. Retain the adjacent parking lot 766905410. Keep the source boundaries and roads as they are.

### Bus stop signage on Namsan

Use the five-digit stop IDs and stop names from Seoul’s Bus Stop Location dataset (November 2, 2026) on the signs. Keep the photo locations and mission IDs established by comparing the national bus stop dataset with OSM. Even where the two datasets place a stop at different locations, install only one sign per stop ID for 02146, 02147, and 03203 on Namsan.

### VWorld height corrections for Namsan

A tile uses the Namsan outline and height corrections, dedicated models, and park flower beds when its center is within 3,000 m of the summit tower. The neighborhood the map opened on does not matter. The first screen opens on Yongsan and moving to another neighborhood does not reopen the map, so Namsan must show the same buildings whether the player moved there or opened it directly.

For the 64 geometries in AL_D010_11_20261209 whose heights differ from the tile estimates based on floor count, use the parcel number (A2), above-ground floor count (A26), and height (A16) directly. Adjust the eave height so the highest point of the building, including the roof, is at A16. This is a modeling choice for the game. Roof pitch and individual floor heights are estimates. For buildings being corrected, keep the roof flat if the tile records it as flat. For example, building 9617 has an A26 of 3 and an A16 of 3.3m, so its floors appear very close together on screen. Keep the VWorld values. Comparison with the actual building is still pending.

### Tall floors in central Namsan

For the 57 buildings with both verified heights and above-ground floor counts, place windows according to the above-ground floor count even when the average floor height is 5.2m or more. Huam Church is 27.16m tall with 5 floors, and the Pildong Management Research Institute is 21.22m tall with 4 floors. Keep the overall height and floor positions as they are. These data do not show how floor heights vary within each building or give measured window dimensions.

### Huam Church

Seoul's building register header record 1004119992 lists 5 above-ground floors, 1 basement floor, a height of 27.16m, and a building footprint of 982.74㎡ at 238-1 Huam-dong. Rendering VWorld geometries 9942, 9949, and 14214 on the same parcel as three separate buildings makes the main sanctuary disappear. Feature B0010000000R7HFCI in the National Geographic Information Institute's continuous digital map layer B0010000 shows a continuous outline joining the main building and the north wing. The feature lists 4 floors, so use the building register's floor count. B0010000000R7HFEK is the low entrance section on the east side.

Use the [perspective rendering from Huam Church's young adult ministry](https://yeram.org/huamchurch) to distinguish the curved surfaces at two heights, the glass facade, the cylindrical lobby, the entrance doors, and the wings on both sides. Assume the facade faces Huam-ro 13-gil. Match the combined height of the roof and cross to the height in the building register. Estimate the proportions and materials of each part from the rendering. Do not use the interior photos from the 1960s published by Junglim Architecture to determine the current exterior.

### Hoehyeon Sports Center

In Seoul's building register for 115 Hoehyeon-dong 1-ga, Building A (10031100204935) has a footprint of 1,122.31㎡, 5 above-ground floors, and a height of 31.8m. Building B (10031100204936) has a footprint of 487.02㎡, 1 above-ground floor, and a height of 7.7m. For VWorld feature 21274, A25 identifies Building B, A26 lists 1 floor, and A16 gives a height of 7.7m. The geometry's area of 1,129.45㎡ and the 5 floors listed in digital map feature B0010000000R7CTYD are closer to Building A's values, but the VWorld attributes take precedence. Use 39 perimeter vertices, excluding the closing point. VWorld feature 21273 has no building designation, floor count, or height. Keep the register values of 1 floor and 7.7m for the entry corresponding to the area of 465.69㎡. Digital map feature B0010000000R7CS5J lists 2 floors. A one-to-one match between the two geometries and the two actual buildings has yet to be established.

The [exterior photo on Seoul's Community Sports Portal](https://sports.seoul.go.kr/file/view/FID00000786/0.do) shows the Jung-gu Hoehyeon Sports Center sign, vertical metal panels at the top, horizontal windows below them, a gray front wall with an opening at the upper left, and a glass wall on the right. Orient the facade toward Toegye-ro 12-gil using the road network, and estimate the rear and rooftop details.

### Continuous digital map floor counts for central Namsan

Where a parcel in Namsan contains multiple geometries and building register heights and floor counts cannot be assigned to individual buildings, compare the floor count (NMLY) in the National Geographic Information Institute's continuous digital map layer B0010000. Transform both geometries to EPSG:5186. If there is a single candidate pair, use the map floor count when the intersection area is at least 90% of the union area. Exclude sites under construction and sites with conflicting records for individual buildings. For the 26 buildings matched one-to-one, estimate height by multiplying the digital map floor count by 3.2m and adding 0.6m. Set the height source to ngii_floors. Do not give Samwon Villa Building A a hanok roof inferred from the parcel's record for a wooden detached house built in 1956.

At the 7 sites where multiple VWorld geometries overlap a single digital map feature, combine the geometries and recalculate using the same criterion. For Soong Eui Elementary School, the combined geometries 11140000012050 and 11140000093480 overlap B0010000000R76T9I by 91.52%. The digital map annotation matches the school name, and the building register for parcel 1114014200100080003 lists 5 floors for both Building A and Building B. Apply 5 floors and an estimated height of 16.6m to both parts. Leave the correspondence between the parts and the buildings unresolved. Keep the existing values at the other 6 sites because their overlap is below 74%.

Check the additional evidence below for three sites in Namsan that both the digital map and the building register list as having 3 floors. Use an estimated height of 10.2m for each in the game.

- For Jungang Heights Villa Building A, at least 90% of each geometry's area overlaps the other geometry in the VWorld and digital map comparison. Building B does not overlap Building A's footprint. Both buildings were approved for use on December 30, 1987. Do not copy Building B's height of 11.7m to Building A.
- The two Bear House geometries do not overlap, and their combined area differs from the register value by less than 0.02㎡. Both geometries have an approval-for-use date of January 25, 2011. The intersection of the combined geometry and the digital map outline is at least 84% of their union.
- For Seoul City Hotel, the lodging geometry and the adjacent geometry together overlap the digital map outline by at least 98%.

For Haeoreum Theater Plaza, use the archived front-view photo h0 to identify the stair centerline, the dark circle, and the outer ring. In the theater's coordinate system, pave the area from 80m immediately below the stairs to 116m and center it at (-1, 98). The circular paving radius of 17.2m and the 24 radial joints are estimates from the photo. Narrow the paving where the left approach curves. To fit the terrain, slope it down 2.7% away from the stairs and 1.2% to the right, and extend the exposed sides below ground level.

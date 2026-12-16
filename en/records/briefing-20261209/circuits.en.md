# Chapter 2-3. From Source Data to the Screen: 3 Flow Diagrams

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../records/briefing-20261209/circuits.md)

[Record](../../CANONICAL.en.md#document-tiers) · 2026-12-09 · [LocationQuest PRD](../../PRD.en.md) · [One-page technical brief](summary.en.md)

2026-12-09 · Reference commit: develop `9f5c65e8` (2026-12-09 13:39 KST). The figures come from the code, canonical spec, verification records, and git log at that commit, as well as a direct count today of the building layer files (`structures`) for 556 terrain tiles. Columns run from left (source) to right (result), and rows run from top to bottom. Nodes of type `문제` (Problem) represent defects that occurred. Their outgoing edges show how each defect was fixed. See the troubleshooting chapter (troubleshooting.md) for the full account of each problem. The diagrams share the photo locations (A·C), tile buildings (A·B), and 3D map (A·C) nodes.

## A. How a Building Is Made

Buildings started out as uniform boxes made by extruding public footprints to estimated heights (542 of 551 buildings used estimated heights). On 12-04, we linked Ministry of Land, Infrastructure and Transport footprints to the building register and used the data to determine heights, façades, and roofs. On 12-05~06, we added window grids, ground-floor storefronts, and façade details using rules. A side-by-side comparison with OPEN CRAB helped us reduce repetition. We used street-level photos to replace 3 buildings along Gwangju-daero and the photo locations with custom models. The tiles now contain 67,307 buildings, with 65,406 footprints from the ministry and 1,901 from OSM. The height sources are register height for 37,153 buildings, register floor count for 13,040, footprint-area estimates for 15,213, OSM height for 504, OSM floor count for 23, and OSM estimates for 1,374. There are 64,202 flat roofs, 3,015 pitched roofs, and 90 hanok roofs. Façades started with 10 types at 12-05 00:04. At 06:19, we added 2 color-band variants for apartment complexes, bringing the total in the code to 12. The record shows 8 OPEN CRAB comparisons (1 on 12-03, 3 on 12-05, and 4 on 12-06). The reference comparison node covers the period from the first comparison on 12-03 through 12-06.

| id | Name | Type | Column | Row | Measurements |
| --- | --- | --- | --- | --- | --- |
| gis | GIS footprints | Source | 0 | 0 | 65,406 buildings |
| reg | Building register | Source | 0 | 1 | Register height for 37,153 buildings |
| shop | Business names | Source | 0 | 2 | 16,662 rows |
| osm | OSM buildings | Source | 0 | 3 | 1,901 buildings |
| old | Boxes in the first map | Problem | 0 | 4 | 542/551 buildings used estimates |
| obs | Survey of 3 representative buildings | Source | 0 | 5 | Road View 2025-11 |
| shot | Photo locations | Source | 0 | 6 | 232 locations |
| join | Merge footprints | Processing | 1 | 0 | GIS first, OSM fills gaps |
| height | Determine heights | Processing | 1 | 1.5 | Register values for 50,193 buildings |
| style | Façade rules | Processing | 1 | 2.5 | 10 types→12 variants |
| sign | Assign business names | Processing | 1 | 3.5 | Ground-floor and projecting signs |
| roof | Roof types | Processing | 2 | 0.5 | 64,202 flat, 3,105 other |
| facade | Façade window grid | Processing | 2 | 1.5 | Window rows based on floor count |
| shopf | Ground-floor storefronts | Processing | 2 | 3.5 | Display windows and shutters |
| props | Façade details | Processing | 2 | 2.5 | 38,788 window frames |
| crab | Reference comparison | Review | 3 | 3.5 | 8 comparisons (12-03~06) |
| tile | Tile buildings | Result | 4 | 1.5 | 67,307 buildings |
| hero | Custom models | Result | 4 | 5 | 3 representative buildings |
| civic | Entrance templates | Result | 4 | 6.5 | 10 types |
| prob | Name matching | Problem | 4 | 7.5 | Chowol Station error |
| map | 3D map | Result | 5 | 5 | 556 tiles |

| from | to | Label | Supporting data |
| --- | --- | --- | --- |
| gis | join | Official footprints | 12-04 1,050/1,065 buildings |
| osm | join | Fill gaps | 1,901 recent buildings with no register entry |
| reg | height | Register height and floor count | 37,153 + 13,040 buildings |
| osm | height | OSM height and floor count | 504 and 23 buildings, 1,374 estimated |
| old | height | Link to register on 12-04 | Register values for 425 buildings |
| reg | style | Use, structure, and year | 50,341 buildings with a recorded use |
| shop | sign | Match by lot number | Exclude business names based on personal names |
| join | roof | Extrude footprints | Check that footprint area equals roof area |
| style | roof | Determine whether to use roof tiles | 3,015 pitched roofs and 90 hanok roofs |
| height | facade | Floor count→window rows | One 12m panel, 5 bays, 3 floors |
| style | facade | Façade variants | 10 types plus 2 color-band variants |
| sign | shopf | Business signs | No repeated business names |
| style | props | Rules based on use and year | 6 types of detail |
| facade | props | Painted window positions | 6,951 outdoor AC units and 4,701 awnings |
| facade | crab | Side-by-side screenshots | 3 on 12-05 and 4 on 12-06 |
| crab | tile | Reduce repetition | Floor bands, stains, and rain streaks |
| roof | tile | Single roof mesh | 252→228 draw calls |
| shopf | tile | Ground-floor mesh | Shutters in 2 of 5 bays |
| props | tile | Instancing | 1 draw call per type |
| obs | hero | Rebuild from observations | 0 photos copied |
| crab | hero | Shortcomings flagged on 12-03 | First comparison in Safari |
| shot | civic | Templates by type | 20 entrances on 12-05 |
| civic | prob | Match by name | Gonjiam Station model at Chowol Station |
| prob | map | Apply only to Gonjiam Station | Fixed on 12-07 |
| tile | map | Stream tiles | 820m around the player |
| hero | map | Replace 1 map feature | Terminal wall about 165m |
| civic | map | Photo locations | 232 locations |

[Building methodology](buildings-method.en.md) · [Verification record](../../evidence/verification.en.md) · [Façade selection](../../../game-map/src/mapped/spatial.js) · [Façade details](../../../game-map/src/world-real/facade-props.js)

## B. Terrain, Water, and Bridge Flow Diagram

The terrain initially used satellite surface elevations, which include buildings and trees. This put the terminal site 21.6m above the water surface. Switching to Gwangju's contour data brought it down to 7.2m. Splitting the terrain into tiles exposed four defects at tile boundaries (texture seams, white lines between far-field terrain meshes, steps in the surfaces of large bodies of water, and sand-colored lakes outside the city boundary). The outgoing edges to the right show how we fixed each one. The far-field terrain takes elevation and land-cover images along with bounding boxes for the 67,307 tile buildings from diagram A.

| id | Name | Type | Column | Row | Measurements |
| --- | --- | --- | --- | --- | --- |
| dsm | Satellite elevation | Source | 0 | 0 | GLO-30 30m |
| contour | Contours | Source | 0 | 1 | 5m intervals |
| bridge | Bridge data | Source | 0 | 2 | 559 + OSM 68 |
| road | Road surfaces | Source | 0 | 3 | 12.23㎢ |
| osm | OSM rivers and roads | Source | 0 | 4 | 556 tiles |
| cover | Land cover | Source | 0 | 5 | WorldCover 10m |
| bld | Tile buildings (A) | Source | 0 | 6 | 67,307 buildings |
| grid | Heightmap | Processing | 1 | 0 | 12m grid, 48m border |
| plan | Splat maps | Processing | 1 | 4 | 3 maps, 512²~2048² |
| ground | Tile ground surface | Processing | 2 | 0.5 | 80 cells per tile |
| water | Large bodies of water | Processing | 2 | 2 | Water elevations for 95 tiles |
| deck | Bridge approaches | Processing | 2 | 3.5 | 24m deck slope |
| far | Build LOD terrain | Processing | 2 | 5 | 75m 512² |
| seam | Texture seams | Problem | 3 | 0 | 21m and 134m repeat intervals |
| line | White line at gap | Problem | 3 | 1 | 1.5m gap |
| step | Water-surface steps | Problem | 3 | 2 | Stripes and vertical steps |
| lake | Sand-colored lakes | Problem | 3 | 3 | No water outside the boundary |
| tileg | Terrain tiles | Result | 4 | 0.5 | 556 tiles |
| tilew | Tile water surfaces | Result | 4 | 2.5 | 51/53 seams at 0.00m |
| bridgeres | Tile bridges | Result | 4 | 4.5 | 627 bridges |
| farres | LOD terrain imagery | Result | 4 | 5.5 | 38.4km per side |
| forest | Tile trees | Result | 4 | 6.5 | Forest trees spaced 10.5m apart |

| from | to | Label | Supporting data |
| --- | --- | --- | --- |
| contour | grid | Interpolate contours | Terminal 21.6→7.2m |
| dsm | water | Median elevation over water | At least 8 samples |
| dsm | far | Elevation outside the tiles | 65.2% of grid points |
| grid | ground | Ground elevation | Matching elevations along shared edges |
| grid | deck | Match road elevation | Within 24m of the deck |
| grid | far | Tile elevation | 34.8% of grid points |
| road | plan | Paint roadways and sidewalks | AD004·AE002 |
| osm | plan | Road and water outlines | Clip at tile edges |
| osm | water | River outlines | Use with watercourse records |
| cover | plan | Land-cover mask | Distinguish grass from pavement |
| cover | far | Land-cover image | 2048² WebP |
| cover | forest | Plant trees in designated cells | Only within their own tile |
| bld | far | Building bounding boxes | 9 bytes×67,307 |
| bridge | deck | Footprints and railings | Railing heights at 13 locations |
| plan | ground | Apply textures in the shader | 0.45m and 1.3m cells |
| ground | seam | Texture pattern in tile coordinates | 960m is not a multiple of the repeat intervals |
| far | line | Offset 1.5m downward | Above Namhansanseong and Paldang |
| water | step | Stream-style water levels | Elevation varies by tile |
| water | lake | Watercourse records cut off | End at the city boundary |
| seam | tileg | Use grid coordinates in meters | Tested 100 seams |
| line | tileg | 30m wall and 8m skirt | White lines disappeared |
| step | tilew | Use shoreline elevations | 51/53 locations at 0.00m |
| lake | tilew | Water cells from satellite data | 20 tiles |
| deck | bridgeres | Connect bridge decks | Removed steps at Songjeonggyo and Pabalgyo bridges |
| far | farres | Bake far-field terrain | 9.7s and 1,480MB |

[Terrain tiles](../../design/TERRAIN-DATA-CANON.en.md#terrain-tiles) · [Far-field terrain](../../design/TERRAIN-DATA-CANON.en.md#distant-terrain) · [Fixes for large bodies of water](../../evidence/verification.en.md#gates-and-rock-large-bodies-of-water-and-distant-terrain-edges-in-the-continuous-map--2026-12-06) · [Contour-based terrain](../../evidence/verification.en.md#real-terrain-from-contour-lines--2026-12-05)

## C. Capture Point Scene Pipeline

The mission screen's 3D scenes and location images both come from the capture point list (232 locations). When 13 new courses were added on 12-07, the list was not regenerated, so 100 locations were missing (only 132 were listed). The share images were also omitted that day. The 100 new location images were captured with the team tool instead of the repository tool, so their lighting, pins, and quality settings differed. After the list was regenerated, park objects without models caused the map to freeze, and Gonjiam Station's model was assigned to Chowol Station. The table shows the edges that fixed the three omissions and two errors. Objects without models appeared in 6 new parks. After the fixes, visual checks at 9 locations (stops, main entrances, parks, bridges, and stations, with Neungpyeong Water Playground as the only park) found 0 page errors. The timing for the 3D scene node comes from the ledger entry "Mission 3D map display time" (12-07, production URL, headless Chromium, no CPU throttling, mission 3D maps at 8 locations). The 5.73MiB at the mission screen node is the amount downloaded on a first visit through one complete course (Gyeongancheon Stream Loop, 8 locations), including the initial screen, course screen, course 3D map, mission images at 8 locations, and mission 3D maps at 8 locations. The 247 location images consist of 232 images assigned to capture points by their original numbers, 14 stop-name images from the survey around Gyeongancheon Stream, and 1 default image. At the baseline commit, the course map images comprised 335 WebP images and 1 folder, totaling 5,351,458 bytes.

| id | Name | Type | Column | Row | Measurement |
| --- | --- | --- | --- | --- | --- |
| course | Course locations | Source | 0 | 0 | 30 courses |
| newc | New courses | Source | 0 | 1.5 | 12-07, 13 courses, 100 locations |
| regist | Building register | Source | 0 | 3 | Floor count, structure, year |
| pics | Public photos | Source | 0 | 4 | Used only as structural references |
| miss | Missing list entries | Issue | 1 | 0 | Only 132 locations listed |
| shots | Capture point table | Processing | 1 | 1.5 | 232 locations |
| frames | Main entrance templates | Processing | 1 | 3 | 10 types |
| team | Team tool images | Issue | 1 | 4.5 | Midday, pins, quality 74 |
| sharemiss | Missing share images | Issue | 1 | 5.5 | Missing for 13 courses |
| boards | Map images | Processing | 1 | 6.5 | Water, paths, road surfaces |
| hero | Hero assets | Processing | 2 | 1 | Within 62m and 170~190m |
| nomodel | Objects without models | Issue | 2 | 2.5 | Map froze at 6 parks |
| chowol | Chowol Station model | Issue | 2 | 4.5 | Assigned Gonjiam Station's model |
| descent | Camera descent | Processing | 3 | 1 | 3.4 seconds |
| still | Image capture | Processing | 3 | 2.5 | Morning, no pins, 64 |
| scene | 3D scene | Output | 4 | 1 | Displays in 1.31~1.84 seconds |
| pic | Location images | Output | 4 | 2.5 | 247 images (232+14+1) |
| share | Share images | Output | 4 | 6 | 30 images, 3.9MB |
| cmap | Course maps | Output | 4 | 7 | 336 files, 5.35MB |
| mission | Mission screen | Output | 5 | 3.5 | 5.73MiB for one pass through a course |

| from | to | Label | Evidence |
| --- | --- | --- | --- |
| course | shots | Location and stop numbers | Generated with shots.mjs |
| newc | miss | List was not regenerated | Added on 12-07 |
| miss | shots | Regenerated | 132→232 locations |
| regist | frames | Floor count and structure | Metal panels for steel frames |
| pics | frames | Structure only | 0 photos copied |
| newc | team | Captured with the team tool | 100 images |
| newc | sharemiss | Share images were not generated | 13 courses |
| course | boards | Course routes | Extracted water, fortress walls, and paths |
| shots | hero | Objects to capture | Stops 5~12m |
| frames | hero | Templates by type | Main entrances 8~22m |
| shots | nomodel | Water play structures and ground-level fountains | Map froze at Neungpyeong Water Playground |
| frames | chowol | Assigned by name | 1 station model type |
| hero | descent | Position in front of the main subject | One per frame |
| nomodel | descent | Omitted the objects | 0 errors at 9 verified locations (1 park) |
| chowol | descent | Gonjiam Station only | Fixed on 12-07 |
| descent | still | Same camera | About 9 seconds per image |
| team | still | Used the repository tool | Recaptured 100 images, 0 blank images |
| descent | scene | Mission 3D map | 3D view displayed in 1.31~1.84 seconds at 8 locations |
| still | pic | 960×520 WebP | Quality 64 |
| sharemiss | share | Regenerated | 12-07 08:20 |
| boards | cmap | Bake images | Large and small images for each course |
| scene | mission | 3D view | Downloaded new tiles for only 3 locations |
| pic | mission | Location image | Downloaded only when viewing that location |
| share | mission | Share link | 1 image per course |
| cmap | mission | Location map | Image on the mission screen |

[What the capture points look like](../../design/GRAPHICS-RENDERING-CANON.en.md#how-photo-spots-look) · [Images for 100 new locations](../../evidence/verification.en.md#recaptured-images-for-100-new-locations-using-the-repository-workflow--2026-12-07) · [Added 100 capture points](../../evidence/verification.en.md#added-100-photo-spots-from-13-new-courses-to-the-3d-map-list--2026-12-07) · [Screen capture tool](../../../game-map/tools/capture.mjs) · [Steps skipped on 12-07](../SEOUL-DIAG-GAME-20261207.en.md) · [Gwangju measurements](../GWANGJU-DATA-TRAFFIC-20261207.en.md)

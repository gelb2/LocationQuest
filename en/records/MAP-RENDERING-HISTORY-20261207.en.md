# Map Rendering Progress Record

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/MAP-RENDERING-HISTORY-20261207.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-07 · [LocationQuest PRD](../PRD.en.md) · [Rendering Strategy](../design/RENDERING-STRATEGY-CANON.en.md) · [Terrain Data](../design/TERRAIN-DATA-CANON.en.md) · [Three.js Production and Review](../THREEJS-ART-PRODUCTION-CANON.en.md)

During the 2026-12-07 cleanup, we moved the dated measurements, experiments, and progress notes from the three canonical specs without editing them. The canonical specs retain only the rules established from those results.

## From the Rendering Strategy

We measured in Chrome on a Mac mini M4 Pro at 390×844px, a scale factor of 3, and one-quarter CPU speed. The tests used the Mac's GPU. The results do not represent measurements on a physical phone.

### 2026-12-05 Continuous Map

We measured the region-only map (`tiles=0`) and the tiled map on the same Mac. Download totals cover the first 14 seconds after opening the map. [Record](../evidence/verification.en.md#seamless-map-phase-1-terrain-tiles-around-the-courses--2026-12-05)

| View | Load time | Download size | p95 after 9.5 seconds | Median render time per frame | JavaScript memory | Peak WebKit tab memory |
| --- | --- | --- | --- | --- | --- | --- |
| Gyeongancheon Stream from above | 4.5 → 4.4 seconds | 2.40 → 2.54MB | 16.8 → 16.8ms | 15.5 → 19.1ms | 78 → 355MB | 882 → 838MB |
| Gyeongan Market at ground level | 4.9 → 3.7 seconds | 2.40 → 3.73MB | 16.8 → 16.8ms | 16.7 → 16.8ms | 111 → 175MB | (tiled) 869MB |
| Jungdaecheon Bridge in Taejeon-dong | 3.7 → 2.7 seconds | 2.20 → 2.81MB | 16.8 → 16.8ms | 14.8 → 12.6ms | 201 → 220MB | |
| Paldang from above | 6.2 → 2.1 seconds | 1.63 → 1.67MB | 16.8 → 16.7ms | 16.9 → 15.1ms | 105 → 94MB | 873 → 557MB |

- Paldang stayed within the 750MB target. The Gyeongancheon Stream tiles are the densest in Gwangju (the largest is 1.43MB), and exceeded the target in phase 1. In phase 2, we generated nearby detail only within a rectangle around the camera, loaded one tile initially, and shut down idle worker threads. Tab process memory peaked at 566~600MB above Gyeongancheon Stream, 703~766MB at ground level in Gyeongan Market, 495MB in Paldang, and 593~664MB at Jungdaecheon Bridge in Taejeon-dong. Gyeongan Market exceeded 750MB by 10~16MB in two of three runs. [Record](../evidence/verification.en.md#seamless-map-phase-2-memory-and-full-gwangju-coverage--2026-12-06)
- In the overhead view of Gyeongancheon Stream, the tiled map took the draw call count from 258 → 323. Each tile draws separate meshes for each material.
- The ground texture uses meter coordinates on the Gwangju grid. Using tile coordinates creates visible seams because 960m is not a multiple of either the soil pattern's repeat distance (21m) or the large blotches' repeat distance (134m). We fixed distant tree sprites that ignored mesh positions and placed every tile's trees at the scene origin.

### 2026-12-05 Memory and Stutter

We alternated between runs before (phase 1, 7671c3a) and after the [Memory and Stutter](../design/RENDERING-STRATEGY-CANON.en.md#memory-and-stutter) changes under the same conditions. Other tasks ran on this Mac at the same time, and the load average ranged from 55~400. That load affected the timings.

| View | Overhead p95 during the first 3.4 seconds | p95 after 9.5 seconds | JavaScript memory (before / after cleanup) |
| --- | --- | --- | --- |
| Gyeongancheon Stream from above | 333.4 → 16.8ms | 16.7 → 16.8ms | 631 / 311 → 277 / 104MB |
| Gyeongancheon Stream market | 33.4 → 16.8ms | 16.8 → 16.7ms | 651 / 313 → 205 / 52MB |
| Taejeon-dong from above | 933.3 → 16.8ms | 16.7 → 16.8ms | 410 / 214 → 156 / 99MB |
| Jungdaecheon Bridge in Taejeon-dong | 16.7 → 16.8ms | 16.7 → 33.2ms | 423 / 216 → 247 / 39MB |
| Namhansanseong from above | 16.7 → 16.8ms | 16.8 → 16.8ms | 209 / 131 → 170 / 78MB |

- We opened Gyeongancheon Stream in WebKit (Playwright) using the iPhone 15 configuration and sampled memory every 0.25 seconds for 15 seconds. The Paldang region built that day peaked at 1,005MB, above the target. The surface of Lake Paldang (about 900,000 vertices) is the largest mesh. Peak memory went from 1,370·874MB → 802·704MB in the tab process and from 612·566MB → 432·455MB in the GPU process. One run exceeded the 750MB target. The remaining peak occurs during initial region generation.
- The arrays that remain after cleanup hold detail that has yet to be drawn, including signs and facilities hidden in overhead views and grid cells the camera has yet to approach. When a cell first renders, its arrays move to the GPU and are removed from the page.
- In Chrome's mobile configuration at the Gyeongancheon Stream market, shader lookups fell from about 9,000 to 840 per second, and draw calls for the river reflection fell from 119 to 84.
- At Jungdaecheon Bridge in Taejeon-dong, the p95 of 33.2ms after 9.5 seconds occurred because more than 5% of frames ran late while the surrounding area was being generated. Other views and frame checks on the same version measured 16.7~16.8ms.
- Load times varied with system load. Gyeongancheon Stream went from 4.8 → 4.1 seconds, Taejeon-dong from 5.3 → 3.9 seconds, and Namhansanseong from 4.0 → 4.7 seconds. Download sizes stayed the same as in phase 1 (2.26MB for Gyeongancheon Stream, 1.58MB over the wire with compression).

In the frame check (`verification/check-map-frames.mjs`, Gwangju Bus Terminal), the ground-level p95 frame interval in Chrome went from 250 → 16.8ms. Per-frame render times including the GPU wait went from 19.1 → 13.3ms during descent, 21.8 → 15.7ms at ground level, and 16.9 → 11.7ms overhead in Chrome. In WebKit they went from 12.8 → 8.3ms at ground level and 8.0 → 7.8ms overhead. We measured the previous baseline on a version that lowered the pixel ratio to 1.25 on narrow screens. Phones now also render at a pixel ratio of 2 (2.56 times as many pixels), so we verified that a frame rendered within 16.7ms and saved a new baseline. We saved the slower of two measurements for each case. Chrome recorded 15.7ms during descent, 15.0ms at ground level, and 15.0ms overhead. WebKit recorded 10.0·7.3·12.8ms. [Baseline](../../verification/map-frames-baseline.json)

### 2026-12-05 800m Surrounding Area and 60 Frames

We alternated between runs of the same views in the current and previous versions. The previous version rendered only the region in full detail, used imagery outside it, drew at 30ms intervals, and reduced quality on narrow screens. Load times varied by about 0.5 seconds per measurement.

| View | Load time before → after | Download size before → after | p95 frame interval after 9.5 seconds | Median render time per frame before → after | Draw calls before → after |
| --- | --- | --- | --- | --- | --- |
| Gyeongancheon Stream from above | 3.3~3.5 seconds → 4.3 seconds | 2.89 → 2.26MB | 16.8 → 16.7ms | 8.5ms → 23ms | 127 → 303 |
| Gyeongancheon Stream market | 3.1~3.5 seconds → 4.2~4.7 seconds | 2.89 → 2.26MB | 16.7 → 16.8ms | 4.7~8.8ms → 20~24ms | 177 → 379 |
| Jungdaecheon Bridge in Taejeon-dong | 2.9~3.5 seconds → 3.6~4.4 seconds | 2.74 → 2.06MB | 16.7 → 16.8ms | 5.3~7.0ms → 9.7~17ms | 108 → 170 |
| Namhansanseong North Gate | 2.2~3.3 seconds → 2.8~3.0 seconds | 1.96 → 1.52MB | 16.8 → 16.7ms | 4.9~6.9ms → 9.9~12ms | 81 → 87 |

- The frame interval measures the time between actual screen draws. The previous version drew the map every other frame, so the map itself had a p95 of around 35ms. The newer version draws the map every frame and maintained a p95 of 16.7ms on this Mac.
- During the 3.4 seconds when the camera descends to the shot location, the surrounding area stays out of generation and p95 was 16.8ms. The overhead view stutters during the first few seconds as the surrounding area loads, with a p95 of 117~350ms. Generating a batch of buildings or trees for the surrounding area takes longer than one frame.
- We measure render time per frame by reading back the screen after drawing, which includes the time for work the GPU processes in parallel. Render time rose by a factor of 2~3 due to the higher pixel count (pixel ratio 1.25 → 2, 2.56 times as many pixels), multisampling, and 300 or more draw calls at Gyeongancheon Stream. We use physical phones to measure whether these timings hit the limits of their GPUs.
- Load times for Gyeongancheon Stream and Taejeon-dong exceed the 3.5-second limit. We first fetched the surrounding area separately and generated it later (8.4 → 5.3 seconds), then compressed the layers, prepared shaders in parallel, and deferred cars, people, birds, and grass until after the map opened (→ 4.3 seconds). The remaining gap comes from the cost of rendering the first frame at desktop quality on phones too (1280×3072 ground plan, full-resolution sign textures, tree geometry, and a 2,048 shadow map).
- JavaScript memory rose from 254 → 710MB at Gyeongancheon Stream, 170 → 424MB in Taejeon-dong, and 100 → 167MB at Namhansanseong.

### 2026-12-05 Earlier Experiments

| Approach | Market triangles (in units of ten thousand) | Draw calls | Render time per frame |
| --- | ---: | ---: | --- |
| Merge and draw the entire map | 59.7 | 76 | 2.7~3.6ms |
| Split all meshes into 150m chunks | 40.8 | 223 | 3.4~4.1ms |
| Show detail only at close range. **Adopted** | 36.1 | 112 | 2.7~3.3ms |

Splitting the entire map reduced the triangle count but increased draw calls and slowed rendering. On this Mac, the adopted approach rendered within the margin of error of drawing the merged map.

### Experiments that had no effect (2026-12-06)

- **Delaying tiles behind the camera did not reduce peak memory.** On 2026-12-06, at ground level, the camera fetched a tile only if it was in view (using a box that extended 60m beyond the tile on every side) or within 100m of the camera. It fetched tiles behind the camera when the player turned around. This reduced the tile count at ground level in Gyeongan Market from 7 to 5. We alternated runs with develop and measured peak WebKit tab memory six times per version. The median went from 710 → 722MB (all runs stayed below 750MB). Memory peaked 6~8 seconds after descending, when the map loaded and built four visible tiles at once. We dropped the change. [Measurements](../evidence/verification.en.md#gyeongancheon-stream-water-exterior-walls-screen-tone-and-tiles-behind-the-camera--2026-12-06)
- **Loading tiles one at a time did not reduce peak memory.** On 2026-12-06, we loaded one tile, built everything that would be visible from a distance, and uploaded it to the GPU before loading the next tile (starting with the tile closest to the viewpoint). Using WebKit with the iPhone 15 configuration, we alternated runs at ground level in Gyeongan Market with develop, seven times per version. Median peak tab memory went from 755 → 759MB, and the number of runs above 750MB stayed at 4 → 4. After descending, the other six tiles finished building within 1.8 seconds. Each built tile accounted for about 28MB of additional memory. Overlapping loads did not account for that increase. We dropped the change. Memory exceeds 750MB 8~9 seconds after descending, when the map renders the detailed plan view. At that point, the version with the detailed plan view disabled had a median of 710MB across four runs, and the version with it enabled had a median of 750MB. The deployed version left the worker thread arrangement as it was and added wall-mounted fixtures, shutters, and projecting signs. Across seven alternating runs per version against develop, the median went from 726 → 753MB, and the number of runs above the threshold went from 1 → 4. [Measurements](../evidence/verification.en.md#street-level-detail-gyeongan-market-memory-and-sun-glints--2026-12-06)

## Material moved from Terrain Data

On 2026-12-05, the newly created Python environment used numpy 2.5.5.
On 2026-12-05, we rebuilt 10 regions (excluding Gyeongancheon Stream) in a new directory. We used fresh downloads of the geospatial data, buildings extracted again from the AL_D010 ZIP, shops extracted from a fresh download of the business listings, and that day's OSM API data and WorldCover data. For all 10 regions, the collection manifests, 9 extracts, and 8 scene files matched the repository byte for byte. For Gyeongancheon Stream, the repository extracts reproduced the 8 scene files exactly. The Gyeongancheon Stream entry in the [build record](../../game-map/geodata/builds.json) lists the tools used to create the extracts and describes the differences. [Verification record](../evidence/verification.en.md#11-regions-rebuilt-from-source--2026-12-05)
On the afternoon of 2026-12-05, we collected data for all 11 regions again with an 800m buffer around each region. For buildings, we used a new extract of 245,412 buildings that covered the larger area. We used that day's OSM API data and the same archived geospatial data and business listings as above. We also collected Gyeongancheon Stream data with the [region collection script](../../game-map/tools/geography/collect_region.py) and carried over the Gwangju-daero road boundary lines, the origin, and the places to display from the previous collection manifest. We removed the previous version's distant scenery extracts (`*-surroundings`, `*-far-buildings`) and the intermediate Gyeongancheon Stream extracts from the repository because no collection manifest referenced them. They remain in Git history. [Verification record](../evidence/verification.en.md#use-the-same-method-for-the-800m-around-each-region--2026-12-05)
On the evening of 2026-12-05, we used the same command to build new regions for the 5 routes through Ssangnyeong-dong, Tanbeol-dong, Toechon-myeon, Paldang in Namjong-myeon, and Docheok-myeon. Each region covers the bounding box of the route's photo locations. We used the file of 245,412 buildings from above (`ed20476def12`), that day's OSM API data and remote WorldCover files, and the same archived geospatial data and business listings as above. We selected bridges, parks, and government buildings from each region's OSM data when their names matched places on the route. We excluded three features whose centers fell outside the region's bounding box (Gwangju Veterans Memorial Park, Gwangdong Wetland Park, and the park boundary on Gwiyeoseom Island). The business listings contained no business names within the bounds of Toechon, Paldang, or Docheok. The source hashes and commands are in the [build record](../../game-map/geodata/builds.json). [Verification record](../evidence/verification.en.md#regions-for-17-courses-and-7-featured-locations--2026-12-05)
On 2026-12-07, we flattened wide water surfaces from the river records to their respective shoreline elevations. Across 556 tiles, there were 53 seams with wide water on both sides. The elevation difference was 0.00m at 51 seams and 0.39m and 0.30m at the other two. Previously (2026-12-06), wide water surfaces followed the downhill terrain like streams. Their elevations varied by tile, creating stripes and vertical steps.
Through 2026-12-06, we assigned each cell the administrative district of the nearest shop in the business listings. Switching to administrative boundaries changed the names of 1,818 of 35,584 cells (5.1%). The largest changes occurred in the mountains and along the lakeshore, with 196 cells changing from Toechon-myeon → Namjong-myeon, 148 from Namhansanseong-myeon → Toechon-myeon, and 138 from Gonjiam-eup → Toechon-myeon.
Reading compressed shapefiles in pyshp 3.1 retains `Reader` instances and their underlying bytes because pyshp caches `Reader` methods with `functools.cache`. The 2026-12-05 build created a new Reader for each tile and retained about 250MB per tile. Each worker reached 15~24GB, and 5 workers pushed the Mac mini (24GB of memory) to 75GB of swap and caused it to restart. After the fix, building 14 route tiles with 2 workers peaked at 1,171MB per worker, with 0MB of additional swap. Building all 556 tiles for Gwangju (2026-12-06, 2 workers) took 22 minutes 13 seconds. Worker memory peaked at 1,196MB and the parent process peaked at 321MB. Swap fell from 4,604MB to 3,636MB over the run.
Building distant terrain (build_far_ground.py) took 9.7 seconds on the Mac mini on 2026-12-06, with a peak RSS of 1,480MB.

## Material moved from the Three.js production and review canonical spec

### Side-by-side differences and the order we addressed them

On 2026-12-05, we captured and compared OPEN CRAB and the Gyeongancheon Stream map in Chrome at 1262×752. OPEN CRAB shows a nearly monochrome sea and ship. Gyeongancheon Stream shows a city in daylight. We use OPEN CRAB as a reference for rendering techniques only and use our own code and artwork.

| Item | What we saw in OPEN CRAB | How the Gyeongancheon Stream map differed | Status |
| --- | --- | --- | --- |
| Light and shadow | Lit paths and dark surfaces are sharply separated. The ship's lights illuminate the surrounding area. | A single shadow map covered the entire map, blurring shadow edges by more than 1m. Streetlights did not illuminate the road even in the evening. | Applied on 2026-12-05 |
| Color and tone | The scene is grayscale except for a single red accent. | Roads, roofs, and soil retained the yellow tint of their photo textures, giving the whole scene a brown cast. | Applied on 2026-12-05 |
| Sky and fog | Cliffs frame the view and fade with distance. | The map ended at a sharp edge and had no mountains. | Applied on 2026-12-05 |
| Water | Broad wave surfaces and sunlight glint fill half the frame. | The water had reflections, with weak wave shapes and little shoreline detail. | Added flow, shoreline color, and currents at weirs |
| Materials | Rust, paint, and seams vary from part to part. | All open ground appeared to have the same paving. | Applied on 2026-12-05 |
| Silhouette | Thin details such as railings, ropes, and flagpoles are common. | Windows and walls were flat, and rooftop equipment appeared as boxes. | Applied on 2026-12-05 |
| Vegetation | None | Identical trees filled the area beyond the map, and their leaves blurred together up close. | Applied on 2026-12-05 |
| Motion | The ship, gulls, flags, and spray all move. | Only the waves moved. | Added cars and birds |

We compared the two again that day after rebuilding roads, trees, ground floors, river water, and street fixtures. The largest remaining differences were particles such as spray, focal models with many parts like the ship, and post-processing that reproduces lens and film effects.

We compared them again that day and addressed lighting, atmosphere, surfaces, and composition together. OPEN CRAB uses strong light from one side and fog that separates the foreground from the background. Our map was evenly lit, with haze affecting only distant buildings. We lowered the sun, darkened the shadows, and added fog that shows shafts of light between shadows, wet road reflections, water stains on walls, and bloom. The camera chooses a low position that gives the clearest view of the photo location. Post-processing left load time and frame intervals unchanged in the phone configuration. [Lighting at four times of day](../design/LIGHTING-EFFECTS-CANON.en.md#lighting-at-four-times-of-day) · [Measurements](../evidence/verification.en.md#reworked-lighting-atmosphere-surfaces-and-framing--2026-12-05)

The remaining differences are focal models with many parts and particles such as spray.

On 2026-12-06, we captured the public build of OPEN CRAB alongside three ground-level views (Gyeongan Market, Songjeong Bridge, and Gwangju Bus Terminal) and three aerial views (Gyeongancheon Stream, Taejeon-dong, and Paldang) in the same Chrome (Metal) window. We identified the two largest differences. At ground level, the difference was the ground material. The floodplain below Songjeong Bridge looked like a smooth green surface with visible triangle corners. We added uncut grass to designated river areas and to grassland identified in satellite land-cover data. From above, the difference was in light and shadow. OPEN CRAB has a clear separation between lit surfaces and shadows. Our map had almost no shadows because the sun was high and the skylight was twice as strong. We lowered the sun and reduced the skylight. We also corrected the terminal exterior and hospital roofs, which appeared brown because the tint was multiplied directly with a yellow concrete photo texture. [Comparison and measurements](../evidence/verification.en.md#gyeongan-market-street-level-memory-neighborhood-boundaries-and-visual-quality-comparison--2026-12-06)

That day, the coordinator reviewed the comparison sheet and identified three more issues. The city looked flat from above, edge fog clipped the city into a circle and covered one third of the frame, and the floodplain grass floated above a smooth slope. Fog across the entire frame made the shadows look washed out. We extended aerial views beyond the tiles with [distant terrain](../design/TERRAIN-DATA-CANON.en.md#distant-terrain) (elevation, land-cover imagery, and building boxes) and changed the fog to distance-based atmospheric perspective. The share of the frame covered by shadows above Taejeon-dong rose from 8.2% to 18.9%. Up close, we blended leaf-scale and pebble-scale detail into grassland and bare ground and darkened the bases of grass clumps. The eight comparison images show OPEN CRAB | before | after at native resolution. [Comparison and measurements](../evidence/verification.en.md#shadows-from-above-distant-terrain-grass-on-the-riverbank-and-gyeongan-market-memory--2026-12-06)

We made a third comparison that day. Water showed the largest difference from OPEN CRAB. Gyeongancheon Stream looked like a sheet of glass that reflected the clouds clearly, with waves disappearing from the middle distance onward. We split the waves into four scales and converted subpixel waves into surface roughness so reflections blur with distance. At ground level, facades repeated identical window patterns at the same brightness. We added shadows along floor bands, stains, rain streaks, and brightness variations between repeats. Blacks were lifted compared with OPEN CRAB (5th-percentile screen values of 25~104 versus 0~20 in OPEN CRAB), and saturation was twice as high. We lowered the dark end of the tone curve and kept the scene's original saturation. The dark diagonal patch in the lower right of the aerial view over Taejeon-dong came from a stream in the distant terrain imagery that appeared enlarged over a fully built tile. [Comparison and measurements](../evidence/verification.en.md#gyeongancheon-stream-water-exterior-walls-screen-tone-and-tiles-behind-the-camera--2026-12-06)

We made a fourth comparison that day. The coordinator found that waves now broke up reflections on Gyeongancheon Stream, improving the water. At this distance, Gyeongan Market facades still looked like a few large photo textures with flat windows and few small details such as signs, outdoor AC units, recessed windows, balconies, and cables. The terminal still had flat black windows and a photo texture that looked like marble. We added modeled frames and sills to every painted window. We instanced outdoor AC units, awnings, security grilles, planter railings, and downspouts based on the use, year, and floor count in the building register. On the ground floor, we added signs using names from the business listings and put closed shutters in bays without a listed name. We replaced the terminal's rear wall with panel seams and sky-reflecting glass set in projecting frames. For the sunset waterfront view, we moved the sun closer to the line of sight so its reflection across the water appeared in the frame. [Comparison and measurements](../evidence/verification.en.md#street-level-detail-gyeongan-market-memory-and-sun-glints--2026-12-06)

### Verification Scope

On 2026-12-02, I compared GameDevResearch's analysis of the original and production plan with the current harbor-scene source code and inspected the prototype GLB structure directly. For the reference game, I used existing desktop observations.

I exported a synthetic mesh as a GLB in Blender 5.2.0 LTS and inspected its structure. I verified the base color, metallic/roughness, and normal texture slots, a skin with 2 joints and inverse bind matrices, normalized weights for 6 vertices, and 2 clips covering part rotation and skin deformation. The test excluded AO slot inspection, browser playback, and shadow and water surface implementation. I cleaned up the temporary files.

LocationQuest renders real-world terrain and landmark buildings locally. On 2026-12-03, I used Safari on a Mac mini to compare the original OPEN CRAB with views of GA Tower, Songjeong Bridge, and Cheongseok Park. The connections between roads and sidewalks, the material separation along the bridge edges, the tonal contrast of the water and wet embankments, and the sense of depth between nearby buildings and the distant scenery fall below the minimum standard. Runtime cost and service usage still need to be verified on the target phones. [Comparison evidence](../evidence/verification.en.md#comparing-representative-views-with-the-open-crab-original)

# Chapter 2. 3D Maps: Renderer Choice, Terrain Tiles, Browser Behavior, Meshes, and Textures

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../records/briefing-20261209/graphics.md)

[Record](../../CANONICAL.en.md#document-tiers) · 2026-12-09 · [LocationQuest PRD](../../PRD.en.md) · [One-Page Technical Summary](summary.en.md)

2026-12-09 · Reference commit: develop `9f5c65e8` (2026-12-09 13:39 KST). This chapter draws on the code, canonical spec, records, verification records, and git log for that commit, plus a direct count of the tile layer files today. Links use paths relative to the repository root. Terminology follows the [Chapter 0 Glossary](prerequisites.en.md).

**The browser renders the map in real time with Three.js (WebGL), drawing every frame live instead of displaying images prerendered in Blender.** A Python build pipeline processes public data into layer files for 556 terrain tiles, each 960m wide. The mobile browser fetches only the tiles around the camera and builds their meshes. Over three days, the approach went from hand-editing a single scene (12-03~12-04) to 11 regions → 800m buffers → 167 tiles → 556 tiles. The region-based approach hit 1,005MB of tab memory under the iPhone profile, took 4.1~4.7 seconds to open, and stopped at region boundaries. Those problems led to tiling. The 960m size came from a heightmap with 12m × 80 cells. There is no record of building or measuring other sizes.

The table below defines the metrics and test conditions. All graphics measurements used the Mac’s GPU (M4 Pro). Frame timing and memory use on physical iPhones and Galaxy phones have yet to be measured. Only the Namhansanseong drag issue was reproduced on a Galaxy SM-S731N.

| Metric | What it measures | Environment |
| --- | --- | --- |
| Time to open | Time from opening the URL until place markers first appear | Chrome on Mac, 390×844, scale factor 3, CPU at one-quarter speed (mobile test conditions) [Screen capture tool](../../../game-map/tools/capture.mjs) |
| Time to display the 3D view | Time from opening the production URL with a clean profile until the 3D view appears | Headless Chromium, 390×844, scale factor 3, no CPU throttling (12-07) [Gwangju measurements](../GWANGJU-DATA-TRAFFIC-20261207.en.md) |
| Tab memory | Peak memory of the tab process running the map | Playwright WebKit with the iPhone 15 profile (WebKit with the iPhone profile) |
| Frame time p95 | The threshold for the slowest 5% of intervals between actual screen updates | Mobile test conditions |

## 2.1 Renderer Decision Record

This answers the question “Did you feed the map into Claude Code and render it in Blender?”

| Item | Details |
| --- | --- |
| Context | The customer asked for a service where participants receive missions at locations and submit photos. The requirement did not mention a map. The team chose a mobile web prototype as the first deliverable. At 21:17 on 12-02, the user asked the team to review “Three.js / isometric / Heavy Mech … layered 2D pixel art … for drawing shops, forests, parks, rivers, and so on from the terrain data we’ve collected.” At 23:27, the user said, “If we use Three.js, it has to match the quality of the original harbor scene.” At 00:08 on 12-03, the user said, “The benchmark for 2D is the Heavy Mech series / the benchmark for 3D is OPEN CRAB,” and asked the team to build both |
| Decision | The browser renders every frame of the 3D map with Three.js. The Python build preprocesses outlines, elevations, projected coordinates, and tile boundaries. The browser creates the meshes, textures, and lighting. Blender was used for just one source asset in the test scene, the footbridge (`footbridge.blend` → GLB). The 247 place images on the mission screens are prerendered captures of this Three.js map using the same camera |
| Results | First visit to a 3D region, 3.42~4.55MiB. Time to display the 3D view at 28 locations, 0.85~1.87 seconds (Sangnim-ri, 4.39 seconds). Under mobile test conditions, p95 after 9.5 seconds was 16.7~16.8ms. Median peak tab memory for the ground-level view of Gyeongan Market was 705MB. Rendering the map makes 0 server API or database requests. The browser fetches the data from the same static deployment as the app (217MB upload, 12-06) |
| Verification | Frame timing regression checks at deployment, memory measurements in WebKit with the iPhone profile, and side-by-side comparisons with the original OPEN CRAB using matching framing (8 recorded comparisons: 1 on 12-03, 3 on 12-05, and 4 on 12-06). A rehearsal on physical devices has yet to take place |

**Alternatives considered**

| Alternative | Recorded assessment | Measurements |
| --- | --- | --- |
| Images or video prerendered in Blender | “3D production → 2D output” in the 12-02 implementation options table uses a fixed camera and lighting to render frames. The team did not run the full automated export pipeline for the new game. The map supports dragging, rotating, zooming, and tilting (PRD LQ-05). Prerendering would require a separate render for each view | No record. This approach is used only for place images (about 9 seconds per image) |
| Unity WebGL | The 12-02 table records an earlier Blender source → bake → publish workflow in Unity. Open tasks included “a recovery checkout, verifying the completeness of LFS and bake inputs, and reproducing the current build” | No record. Web build size and mobile Safari performance were not measured |
| Native app | The team chose a mobile web prototype as the first deliverable. An app release was out of scope. Participants add the website to their home screens | No record |
| Map SDK or vector map (MapLibre, Naver or Kakao) + extruded buildings | The 12-02 table says this “is closer to a map feature than a real-time scene with characters” and lists constraints on terrain tile supply, layer licensing, and bridge geometry. Kakao and Naver are used only to cross-check locations and link to directions | No record |
| Cesium 3D Tiles | No comparison on record. It appears in the 12-07 techniques review only as a link explaining tile streaming | No record |
| 2D only | When the development team added “switch to 2D if 3D falls short of the benchmark,” the user objected at 00:07 on 12-03: “Hey, did I tell you to use 2D if you couldn’t do 3D?” Each version is evaluated against its own benchmark | The 2D map still covers 29 regions |

[Implementation Options Table](../IMPLEMENTATION-OPTIONS-20261202.en.md) · [Map Production Review](../../research/MAP-RENDERING-REVIEW.en.md) · [Three.js Adoption Criteria](../../THREEJS-ART-PRODUCTION-CANON.en.md) · [Chapter 0-2, Section 3](requirements-to-product.en.md)

## 2.2 How the Map Moved to Tiles (Chronological Order)

Codex (gpt-6.2-sol) handled implementation from 12-02 20:35~12-04 12:42. After the handoff at 12-04 12:42, a Claude Code (Opus 5.5) coordinator session and the assigned agents handled implementation. The user’s remark “if you keep carving away at 1 mesh like Codex did” refers to the earlier approach. [Chapter 0, Section 3](prerequisites.en.md) explains what the instruction meant in graphics terms.

| Date and time | Approach | Results and issues | Evidence |
| --- | --- | --- | --- |
| 12-03 03:32 | One scene covering about 1.1×0.8km around Gyeongancheon Stream and Cheongseok Park. 551 buildings from OSM and Overture footprints, with terrain generated from a satellite surface model on a 24m grid | The map ended at the edges of that rectangle. Building and tree heights were baked into the ground surface, placing the terminal site 21.6m above the water | Commit d1174f71 |
| 12-03~12-04 11:16 | Edited the Songjeong Bridge approaches, deck, railings, and roadway edges one at a time in the same scene | 19 commits touched Songjeong Bridge during this period. The map coverage stayed the same | git log |
| 12-05 00:26 | Compared three rendering approaches within a single region | See the experiment table below | [Progress Record](../MAP-RENDERING-HISTORY-20261207.en.md#2026-12-05-earlier-experiments) |
| 12-05 01:38 | Extended the map 6.4km in every direction using 3,254 box-shaped buildings from Overture and terrain imagery | Under mobile test conditions, triangle count rose from 370,000 → 440,000 and download size from 2.4 → 2.8MB. The user sent a screenshot showing the surroundings they disliked | [Verification Record](../../evidence/verification.en.md#mountains-and-city-beyond-the-map--2026-12-05) |
| 12-05 05:55 | 11 regions covering 96 photo locations across 12 routes, with separate files for each region (region-file approach) | 2.0~2.9MB per region, with a time to open of 1.9~3.1 seconds. The map stopped at region boundaries, and opening a neighboring region required reopening the page | [Verification Record](../../evidence/verification.en.md#11-regions-covered-by-the-courses--2026-12-05) |
| 12-05 17:25 | Used the same data and code for an 800m buffer around each region as for the region itself. The same commit changed the PRD to “one continuous map of Gwangju with no boundaries, fetching only the pieces around the camera” | Time to open reached 4.1~4.7 seconds for Gyeongancheon Stream and 3.6~4.4 seconds for Taejeon-dong. Both exceeded the 3.5-second limit, so deployment was put on hold. JavaScript memory for Gyeongancheon Stream rose from 254 → 710MB | Commit 7671c3ad |
| 12-05 19:07 | Reduced memory use and stutter, including discarding copies after uploading them to the GPU and generating splat maps in a Web Worker | Peak tab memory fell from 1,370·874 → 802·704MB when opening Gyeongancheon Stream. The record does not identify which camera view corresponds to each value. In the overhead view, p95 during the first 3.4 seconds fell from 333 → 16.8ms | [Verification Record](../../evidence/verification.en.md#map-memory-and-stutter-while-loading-the-surrounding-area--2026-12-05) |
| 12-05 22:27 | 167 terrain tiles of 960m each, covering tiles that touched the 17 route regions and their 800m buffers | The map stayed continuous when dragged 2.6km southwest. The region-file version stopped on the second drag | Commit db416349 |
| 12-06 03:24 | Reduced tile memory use and recovered from a build memory incident (Section 2.3) | Time to open fell from 4.4 → 1.6 seconds for Gyeongancheon Stream and from 3.7 → 2.9 seconds for Gyeongan Market | Commit ed480afd |
| 12-06 04:57 | All 556 tiles that intersect Gwangju’s municipal area | After a 5.2km drag southwest, the route-tile version left the top and right of the screen blank. The full version displayed 13 connected tiles. Time to open stayed the same | Commit a5559019 |

**Tab memory in the Paldang region** (WebKit with the iPhone profile)

| Version | Peak tab memory | What changed |
| --- | --- | --- |
| 12-05 17:25 region-file version | 1,005MB | One mesh for the surface of Paldang Lake had about 900,000 vertices. Memory peaked 2 seconds before the first frame |
| Same region-file version after the 19:07 memory fixes (measured at 22:27) | 873MB | Changes included discarding copies after GPU upload |
| 12-05 22:27 tiled version | 557MB | Built water meshes only for tiles around the camera target |

**12-05 rendering experiments** (mobile test conditions, market view at Gyeongancheon Stream). Rendering got slower when the draw call count increased, even with fewer triangles.

| Approach | Triangles | Draw calls | GPU frame time |
| --- | ---: | ---: | --- |
| Merge meshes by material across the whole map | 597,000 | 76 | 2.7~3.6ms |
| Split all meshes into 150m grid cells | 408,000 | 223 | 3.4~4.1ms |
| Show fine details only at close range (adopted) | 361,000 | 112 | 2.7~3.3ms |

**Structures considered**

| Option | What was tried | Results | Decision |
| --- | --- | --- | --- |
| Single scene (one region, with boxes and imagery around it) | 12-03~12-05 | The map stopped at the region boundary, the surroundings did not match the real area, and a single large water surface drove tab memory to 1,005MB | Dropped |
| Region-file approach | 12-05, 11 → 16 regions | Moving between regions required reopening the page. Adding the 800m buffer brought the time to open to 4.1~4.7 seconds | Dropped for 3D. The 2D map and place markers still use data for 29 regions |
| Grid tiles | 167 on 12-05 → 556 on 12-06 | The map is continuous across tile boundaries. Memory use depends on the number of nearby tiles | Adopted |
| A standard format such as 3D Tiles | No comparison on record | Tiles keep the same layer contract as regions (JSON layer files + filenames based on content hashes) | No record |

The canonical spec records the reason for choosing grid tiles: “Split Gwangju into a grid with a single origin in place of regions. Fetch only the tiles around the camera, prefetch tiles in the direction of travel, and unload tiles as they get farther away.” The same paragraph cites Unreal World Partition and UITableView cell reuse as precedents. [Rendering Strategy](../../design/RENDERING-STRATEGY-CANON.en.md#what-to-test-next)

## 2.3 Why 960m and 556 tiles?

| Item | Details |
| --- | --- |
| What we chose | 960m squares in a single coordinate system, EPSG:5186 (Korean projected coordinates, meters). The origin (northwest corner) is at easting 210,240m and northing 551,040m (219 and 574 times 960, respectively). The tiles that touch the Gwangju city boundary (OSM relation 2409170, 430.12㎢) and the course tiles total 556 tiles, spanning columns 1~30 and rows 2~33 |
| Alternatives | An earlier server estimate used 404 tiles of 1㎢ each (116MB raw). The 12-07 Seoul diagnostics evaluated 480m tiles. The area fetched within 820m drops from a maximum of 8.3㎢ to 3.6~5.8㎢, but each tile has a mesh per material, so draw calls increase by a factor of about 2.5 |
| Why | The canonical spec says, “Tiles are 960m squares (80 cells on the 12m elevation grid).” On 12-05, while building terrain from contour lines, we reduced the heightmap spacing from 24m to 12m. The tile side length is a multiple of that spacing. Wherever the camera target is inside a tile, the 3×3 neighborhood extends at least 960m in every direction, so the 820m fetch radius intersects at most 9 tiles. There is no record of why this origin was chosen. The plan said, “Choose the tile size by measuring draw calls and download size.” There is no record of those measurements |
| Measurements | Largest layer file 586,970B (limit 3,000,000B), largest tile 1.43MB (Gyeongan-dong 12_16, 1,298 buildings), average about 206KB. Total size 114.5MB raw, 29.1MB with gzip, and 22.4MB with brotli, across 3,892 files. Building 556 tiles took 22 minutes 13 seconds (2 workers), with peak worker memory of 1,196MB. Traversing all 556 tiles transfers 30.4MiB |

By area alone, the count is 430.12 ÷ 0.9216 = 466.7 tiles, with about 88 more tiles intersecting the boundary. Coordinates within a tile are 32-bit floats relative to the tile center. With 16-bit integers, each step would be 1.46cm, so edges 2m away could be misaligned by up to 3 pixels. [Grid definition](../../../game-map/geodata/tiles.json) · [Terrain tiles](../../design/TERRAIN-DATA-CANON.en.md#terrain-tiles) · [Seoul diagnostics](../SEOUL-DIAG-MAP-20261207.en.md)

**7 layer files per tile**

| Layer | Contents | Total across 556 tiles (raw) |
| --- | --- | ---: |
| `elevation` | Heightmap (12m, extending 48m beyond the tile) | 33.82MiB |
| `structures` | Building footprints, holes, heights, base elevations, floor counts, uses, structural types, years, and roofs | 27.85MiB |
| `street` | Road surfaces, crosswalks, speed bumps, parking lots, streetlights, transit stops, traffic signals and signs, and fences | 24.84MiB |
| `mobility` | Road centerlines, bike paths, and bridges | 10.97MiB |
| `edge` | Buildings, street trees, and bridges within 32m of neighboring tile edges (used only for splat maps and heights) | 5.96MiB |
| `vegetation` | Street trees | 3.38MiB |
| `surface` | Water, green space, and river zones | 2.38MiB |

### Build memory incidents

The full Gwangju tile build (`--all`) failed twice on a Mac mini with 24GB of memory. ① On 12-05 at 22:35, the build started with 7 workers. Memory rose to 17,304~18,369MB per worker, and a kernel panic restarted the Mac mini at 22:59:51. ② On 12-06 at 02:25, we reran the same generator with 5 workers. Memory reached 14~17GB at 02:30 and 21~24GB at 02:35, with swap at 75.1GB (75,057MB). The build stopped at 02:34:37. The Python shapefile library pyshp 3.1.11 cached Reader methods, retaining the new Reader created for each tile and its decompressed bytes (+220MB per tile). We switched to one Reader per file per process and 2 workers, recycled workers every 8 tiles, stopped the build if a worker exceeded 3,000MB, and paused when swap grew by 1GB in the last 1 minute or available memory fell below 20%. After the fix, peak worker memory for the 556-tile build was 1,196MB. We had put the source data folder inside a report folder that the team archiving tool clears. It deleted 237 of the 556 OSM tile extracts before 02:57 on 12-06. There is no record of the deletion time. The build restarted at 02:49 on 12-06 and stopped 456 seconds later because `8_20.osm.gz` was missing. We downloaded the 237 extracts again between 02:58~03:10 and moved the source data out of the report folder. [Tile build memory](../../evidence/verification.en.md#tile-build-memory--2026-12-06) · Troubleshooting chapter (troubleshooting.md)

## 2.4 One tile from start to finish: 13_17 (Gwangju Bus Terminal and Gyeongan Market)

Tile 13_17 contains both Gwangju Bus Terminal and Gyeongan Market. It provides the default view for frame regression tests and memory measurements.

| Step | Files and processing | Values for this tile | Evidence |
| --- | --- | --- | --- |
| 1. Source data | OSM tile extract `13_17.osm.gz` (downloaded 12-06 at 03:03), an extract of 245,412 Gwangju buildings (18.6MB with gzip), retail data in `shops.json` (22.0MB), 38 original Gwangju geospatial files (85.1MB), Copernicus elevation data (49.4MB), and WorldCover | OSM extract 95,890B | [Source data](../../design/TERRAIN-DATA-CANON.en.md#source-data) |
| 2. Build | `build_tiles.py` includes a 160m buffer, clips terrain, water, and roads at the tile edge, and assigns each building to the tile containing its representative point | Finished 769 seconds into the 556-tile build (split across 2 workers). The regression formula for a single tile (1.19 seconds + 10.82 seconds × output MB) estimates about 12.5 seconds | Build log · [Seoul diagnostics, section 4](../SEOUL-DIAG-MAP-20261207.en.md) |
| 3. Layer files | 7 files, 1,047,013B raw | `street` 400,840B, `structures` 320,208B, `mobility` 144,165B, `edge` 69,729B, `elevation` 56,424B, `vegetation` 38,952B, `surface` 16,695B | Tile manifest |
| 4. Contents | 650 buildings (638 from the Ministry of Land, Infrastructure and Transport, 12 from OSM). Height sources: 335 registry heights, 252 registry floor counts, 59 area-based estimates, and 4 OSM heights. 622 flat roofs and 28 sloped roofs. 5,171 vertices | 410 road surfaces, 121 crosswalks, 451 streetlights, 20 transit stops, 836 traffic signals and signs, 148 fences, 216 roads, 11 bridges, 237 street trees, and 19 water features | Counted today |
| 5. Fetch | On opening the map, fetch the tile manifest (376KB), then fetch just the tile under the camera target. Download and decompress the gzip copy of each layer file, then verify its size and SHA-256 | 222,001B total for all 7 files at gzip level 9 | [Loading tiles](../../../game-map/src/mapped/load-tiles.js) |
| 6. Web worker | Transfer the downloaded bytes as a transferable object. The worker returns 3 terrain splat maps (512²·512²·1024²), forest locations, the terrain mesh, walls, roofs, foundations, and lane arrays | Building stages totaled 15ms, with a maximum of 2ms for any one stage (desktop Chrome, 42ms before moving the work to the worker) | [Web worker](../../../game-map/src/world-real/plan-worker.js) |
| 7. What the page builds | Render first each frame and use the remaining time to build terrain → roads → buildings → bridges → water → trees. For the first tile, build for 12ms and pause for 8ms. Replace the terminal with its own mesh | Roofs share a single mesh with vertex colors. Walls use a material that identifies exterior walls | [Building tiles](../../../game-map/src/world-real/tile-world.js) · [Terminal](../../../game-map/src/world-real/street-buildings/terminal-mesh.js) |
| 8. Nearby details | Once the camera has been still for 0.4 seconds, build signs, curbs, streetlights, and ground-floor shops only in 240m grid cells within 330m of the camera position. Wall-mounted parts use instancing | This tile contains 38,788 window frames, 6,951 outdoor AC units, 4,701 awnings, 1,625 security grilles, 1,569 planter railings, and 1,304 downspouts | [Wall-mounted parts](../../../game-map/src/world-real/facade-props.js) |
| 9. GPU upload | Upload up to 3MB per frame. Release the page’s copy of the vertex arrays after upload | After 20 seconds at street level in Gyeongan Market, GPU texture and buffer requests totaled 344.8MB, including 7 tile splat maps at 37.3MB and 2 texture atlases at 47.7MB | [What goes to the GPU](../../design/RENDERING-STRATEGY-CANON.en.md#gpu-allocations) |
| 10. On screen | Street-level view with neighboring tiles built | 332 draw calls at street level at Gwangju Bus Terminal, 637,578 polygons at street level in Gyeongan Market (after 20 seconds in Chrome), load time of 2.6 seconds (12-06), p95 frame time of 16.8ms, and median peak tab memory of 705MB (24 runs) | Section 2.6 |

There is no record of the mesh count for this tile. Draw calls were measured only for the full scene with neighboring tiles. Before-and-after images are in the capture folder outside the repository: `.local-data/captures/graphics/s8/compare-g3-terminal.jpg`(OPEN CRAB | Before | After, 12-06 terminal rear wall and windows), `.local-data/captures/graphics/s8/compare-g1-market.jpg`(Gyeongan Market exterior wall parts before and after), `.local-data/captures/graphics/s11/crop-g3-terminal.png`.

## 2.5 Browser behavior: settings and their rationale

The **camera target** is the point on the ground at the center of the screen. The **camera position** is where the camera is located. Fetch and unload distances are measured from the camera target. Nearby detail distances are measured from the camera position. A **tile slot** is a preallocated place to hold a tile for object pooling.

| Setting | Reference point | Behavior | Alternatives | Measurement basis | UIKit equivalent |
| --- | --- | --- | --- | --- | --- |
| Fetch within 820m | Camera target | Fetch and build tiles within 820m (at most 3×3) | No record | At a minimum draw distance of 800m, p95 frame time under phone conditions was 16.7ms (12-05). The constant 820 adds 20m to 800. There is no record of comparisons for the 20m margin | Visible cells plus a buffer |
| Prefetch 1.6 seconds ahead | Camera target | Smooth the measured movement speed and also fetch tiles within 820m of the position predicted 1.6 seconds ahead | No record | No record (same value since the first tile commit on 12-05) | `prefetchRowsAt` |
| Unload beyond 1,500m | Camera target | Cancel downloads and release GPU resources for tiles more than 1,500m away that are also absent from the fetch list. Between 820~1,500m, tiles are neither fetched nor unloaded, so crossing back and forth over the fetch boundary does not trigger another download | No record | No record. Traversing all 556 tiles canceled 1,051 requests for tiles that left range | Cancel work in `didEndDisplaying` |
| 3 concurrent downloads | — | Limit concurrent tile downloads to 3. Fetch 1 tile when the map first opens | Fetch 3 tiles on open (phase 1 version) | There is no record of why 3 was chosen. The version that built 3 tiles together on open reached 1,099MB of tab memory at 1.4 seconds over Gyeongancheon Stream. After changes including fetching only one tile on open and reducing nearby details, tab memory was 566~600MB and load time dropped from 4.4 → 1.6 seconds | Limit concurrent downloads |
| 16 slots | — | Create 16 slots when the map opens. When no slot is free, reclaim the slot holding the farthest tile outside the fetch range | No record | There is no record of why 16 was chosen. Through 12-06, slots retained textures from tiles that had left range. GPU process memory grew from 796 → 917MB over two passes through five regions. After slots began releasing textures when tiles left range, memory held at 558~623MB | Reuse queue |
| Far-field terrain LOD | Camera target | Fill in tiles under construction and the area beyond 1,600m when viewed from above, using elevations on a 75m grid, a 2048² ground texture, and 67,307 building boxes (9 bytes each) | Clip to a circle with fog (through 12-06) | Downloads total 1.85MiB. Generation took 9.7 seconds and used 1,480MB. A 30m wall and an 8m water curtain hide the white lines at the edge | Placeholder |
| Web worker | — | Build splat maps, forests, terrain, walls, roofs, and lanes. Shut down after 1.5 seconds of idle time | Build in stages on the page (previous version) | Building stages dropped from 42 → 15ms. A thread staying alive and retaining tile data contributed to the phase 1 memory peak | Decode on a background queue |
| GPU upload 3MB/frame | — | Upload up to 3MB per frame. An item larger than that gets a frame to itself | No record | No record | Decode large images in chunks |
| 4 high-res splat map slots | Camera position | Use double-resolution road and water textures only for tiles within 200m (at most 4). Wait for 1.5 seconds of inactivity, then pause for 0.5 seconds after each upload | Upload in 2MB batches of rows | Median peak tab memory at street level in Gyeongan Market fell from 806 → 734MB. The row-batch version raised it from 759 → 776MB | Use high resolution only for the remaining cells |
| Reduce resolution first | — | Start at the smaller of the device pixel ratio and 2. If the median frame time over 36 frames exceeds 18.4ms (1.1 times 16.7), scale resolution to 80% at each step → revert if performance does not improve by more than 7% → update the river’s planar reflection once every 3 frames → disable wet-road reflections → reduce the fog calculation size → disable MSAA (multisample anti-aliasing) → reduce the shadow map from 2,048 → 1,024 | Fixed pixel ratio of 1.25 on phones (previous version) | Unity’s dynamic resolution was cited as the basis. There is no record of why 18.4ms, 36 frames, 80%, or 7% were chosen. One scene took 15.0~15.7ms at a pixel ratio of 2 | Lower thumbnail resolution first |

The browser page receives no signal like `didReceiveMemoryWarning`. The map code only receives a signal when it loses the WebGL context (`webglcontextlost`). It then displays “The 3D map stopped” and a button to reopen it. Safari on iPhone reloads the page without warning if the tab exceeds its limit, so the map is designed to stay below a preset memory cap of 750MB. [Seamless map](../../design/RENDERING-STRATEGY-CANON.en.md#seamless-map) · [Reducing rendering quality](../../design/RENDERING-STRATEGY-CANON.en.md#reducing-graphics-quality) · [Tile streaming code](../../../game-map/src/world-real/tile-world.js) · [Resolution adjustment code](../../../game-map/src/world-real/frame-budget.js)

### Tile Streaming Diagram

| id | Name | Type | Column | Row | Measurements |
| --- | --- | --- | --- | --- | --- |
| cam | Camera movement | Source | 0 | 0 | Velocity each frame |
| aim | Camera target | Source | 0 | 2 | Ground at screen center |
| list | Tile list | Source | 0 | 4 | 556 tiles, 376KB |
| ahead | 1.6 seconds ahead | Process | 1 | 0 | Calculate the point ahead |
| near | Within 820m | Check | 1 | 2 | At most 3×3 |
| far | Beyond 1,500m | Check | 1 | 4.5 | Also absent from the fetch list |
| queue | Fetch queue | Process | 2 | 1 | 3 concurrent fetches |
| slot | Find a slot | Check | 2 | 2.5 | 16 slots |
| evict | Evict a distant tile | Process | 2 | 3.5 | Farthest tile out of range |
| close | Unload tile | Process | 2 | 4.5 | Release GPU resources |
| fetch | Fetch layers | Process | 3 | 1 | 7 layers, verify hashes |
| worker | Web worker | Process | 3 | 2.5 | Splat maps, walls, and roofs |
| farg | LOD terrain fill | Process | 3 | 4 | Fill gaps |
| build | Build tile | Process | 4 | 1.5 | Use only spare frame time |
| upload | Upload to GPU | Process | 4 | 3.5 | 3MB per frame |
| screen | Render frame | Output | 5 | 2 | p95 16.7ms |

| from | to | Label | Supporting figures |
| --- | --- | --- | --- |
| cam | ahead | Velocity × 1.6 seconds | Smoothed velocity |
| aim | near | 820m radius | Draw distance of 800m + 20m |
| ahead | near | Around the point ahead | Same 820m radius |
| list | near | Tile positions | 960m grid |
| aim | far | More than 1,500m away | Keep tiles at 820~1,500m |
| near | queue | Missing tiles | Only 1 at first |
| queue | slot | Free slot? | 16 slots |
| slot | evict | If none are free | Outside fetch range |
| evict | close | Evicted tile | Release textures and buffers |
| far | close | Out of range | 1,051 fetches canceled |
| slot | fetch | Assign slot | One tile |
| fetch | worker | Pass bytes | transferable |
| near | farg | While building | 75m grid |
| close | farg | Gaps | Also beyond 1,600m |
| fetch | build | Read layers | One stage per layer |
| worker | build | Return arrays | Building stage 42→15ms |
| build | upload | Completed parts | Upload separately if over 3MB |
| upload | screen | Render | 332 draw calls (terminal) |
| farg | screen | Draw distant LOD terrain | 1.85MiB |

In UITableView terms, a tile is a cell, the 16 slots are the reuse queue, 1.6 seconds ahead is prefetching, beyond 1,500m means reclaiming offscreen cells, distant LOD terrain is the placeholder shown before a cell renders, and the web worker decodes data on a background queue.

### Experiments Omitted Because They Did Not Help (12-06)

| Experiment | Result |
| --- | --- |
| Defer fetching tiles behind the camera until it turns toward them (7 → 5 tiles at street level in Gyeongan Market) | Median peak tab memory 710 → 722MB (six runs each). Memory peaked just after descending, when four visible tiles were built together |
| Finish building each tile before fetching the next | Median peak tab memory 755 → 759MB, with 4 → 4 runs exceeding 750MB (seven runs each). Each built tile accounted for an increase of about 28MB |
| Upload high-resolution splat maps in 2MB batches of rows | Median peak tab memory 759 → 776MB, GPU process memory 574 → 593MB |
| GPU compression for high-resolution splat maps | Prebaking all 556 tiles produces 195~228MB (ETC1S) or 600~680MB (UASTC), both above the deployment size limit. Block compression also mixes channels that store different values |
| Simplify distant forest and wall normal maps | The effect was within the margin of measurement error on the Mac mini |

## 2.6 Street-Level View and Photo Locations

As specified in the PRD, the 3D map renders the same way everywhere at a given distance. The map builds nearby details (signs, curbs, streetlights, and ground-floor display windows) for each 240m grid cell within 330m of the camera, regardless of region. You can tilt with two fingers to descend to street level anywhere in Gwangju.

We built custom hero assets at 232 photo locations across 30 courses. Missions ask players to photograph these objects (bus stop signs, public building entrances, bridge name stones, park pavilions, and fortress gates). Players need to recognize each object on the map so they can find it on site. Before 12-05, the camera position was 33~60m from the photo location, so a 4.2m-wide bus stop took up 5~9% of the screen width. The camera now sits at eye level, 5~12m from bus stops, 8~22m from entrances, 7~15m from parks, 10~23m from bridges, and 20~32m from fortress gates. The map builds hero assets only when the camera gets close (within 62m or 170~190m), one per frame during the 3.4-second descent. The 247 location images (9.02MiB) consist of 232 images assigned to photo locations by their original IDs, 14 images of stop names from the Gyeongancheon Stream loop survey, and 1 default image.

The 29 regions cover the areas the courses pass through and supply data for the 2D map, location markers, and directions. On 12-05, we collected 11 regions from the source data, bringing the total to 16 that day (17 courses, with the Gyeongancheon Stream loop and the Gyeongan-dong walk sharing a region). On 12-07, we cut 13 regions from terrain tiles, bringing the total to 29 regions (30 courses). [What the photo locations look like](../../design/GRAPHICS-RENDERING-CANON.en.md#how-photo-spots-look) · [Hero asset record](../../evidence/verification.en.md#main-subjects-at-96-photo-spots--2026-12-05)

### Graphics Issues and Fixes

Issue numbers and full descriptions are in the troubleshooting chapter (troubleshooting.md). This section lists only the figures needed to evaluate the graphics.

| Issue | Cause | Fix and measurements | Remaining work or issues |
| --- | --- | --- | --- |
| Dirt and grass patterns break at tile seams | The renderer sampled in tile coordinates, but 960m is not a multiple of the dirt pattern period (21m) or the large patch period (134m) | Sampled the patterns in meters on the Gwangju grid. Tested more than 100 seams for matching heights | — |
| Distant trees cluster at the scene origin | Tree impostors did not read mesh positions | Updated them to read tile positions | — |
| White gap between distant LOD terrain and tiles | The distant LOD terrain was lowered by 1.5m and sat below the tile edges | Added 30m walls to tile terrain and 8m skirts to water | — |
| Stripes and vertical steps in broad bodies of water, with sand color beyond the boundary | Applying stream-style water levels to broad bodies of water gave tiles different elevations. No watercourse data existed beyond the boundary | Flattened water to the local shoreline elevation and filled gaps with satellite-derived water cells (20 tiles). Of 53 seams with broad water on both sides, 51 had a height difference of 0.00m | Two seams at 0.39 and 0.30m |
| Planar reflections for a river outside the view | The renderer drew reflections every frame even when the river was behind the camera | Split the river into 120m grid cells and rendered reflections only for visible cells. At street level at the terminal, draw calls fell from 441 → 332 and polygon count fell from 1.09 million → 770,000 | — |
| Blurry shadows and a flat-looking city from above | One shadow map covered the entire map. From above, the sun was high and fog covered the entire screen | Limited the shadow map to visible ground, at 13~19cm per texel. Lowered the sun and moved the fog into the distance. Above Taejeon-dong, shadows covered 8.2 → 18.9% of the screen | — |
| Tab memory exceeded 750MB at street level in Gyeongan Market | Among other causes, 22.2MB of curbs and median railings from neighboring tiles stayed in the page | Built details per 240m grid cell. Median tab memory 760.5 → 705MB (24 runs each, with 18 → 0 runs over the limit). GPU process memory 846 → 794.5MB | About once every twenty runs in the 12-07 retest (827 and 839MB) |
| Stutter while building surroundings | Building one batch of surroundings took longer than a frame | Split the work by building and ran it only in the spare frame time (16.7ms minus the browser's 9~12ms). p95 333 → 16.8ms | — |
| Location markers intercept drags | The browser treated drags on the 48px marker buttons as page pan gestures | Ignored touch drags on markers and selected them only on a quick tap. Untracked drags fell from 12 → 0 in Namhansanseong, 9 → 0 in Gyeongan, and 18 → 0 in Gonjiam | Still unverified on a physical iPhone |
| Race conditions involving the height function and model module | The function and module became available one stage after the tile data arrived | Queried only tiles with the function attached and loaded the module before queueing work | — |
| Park objects without models | Six new park locations call for photos of objects without models, such as splash play structures and ground fountains | Left the objects out. Found 0 page errors in the 9 locations checked visually (including 1 park) | Check all 100 new locations |
| Gonjiam Station model at Chowol Station | Models were assigned by place name | Assigned the station model only to Gonjiam Station | Define a rule for assigning models by original feature ID |
| Duplicate fetches for gzip copies | For 618 nearly empty layer files (out of 3,892), the copies (about 92B) were larger than the originals (about 76B) | Left unresolved (operations suspended on 12-07) | After operations resume |
| Sangnim-ri 3D view took 4.39 seconds to display | Cause unknown. The first frame took 3.7 seconds after fetching origin tile 19_28 | Left unresolved | Measure each tile build stage |

## 2.7 Meshes and Textures

### Mesh Grouping

| Item | Grouping method | Measured result |
| --- | --- | --- |
| Building walls and roofs, terrain, water surfaces | One merged mesh per material per tile | Gyeongancheon Stream from above: 258 → 323 draw calls (region version → tile version) |
| Flat roofs | Store colors in the vertices so all colors share one mesh. Tile roofs also share one mesh | 252 → 228 draw calls, same appearance (mean pixel difference 0.84) |
| Roads | The ground material reads a splat map (a ground mask texture) to paint asphalt and paving blocks. Only curbs, lane markings, and crosswalks use meshes | Market on mobile settings: 462,000 → 329,000 polygons, 138 → 110 draw calls |
| Planar river reflections | Exclude roofs, painted road surfaces, bridge decks, and small details from the reflection | Market: 339 → 234 draw calls. Terminal close-up: 762 → 506 |
| Wall attachments (window frames, security bars, planter rails, awnings, outdoor AC units, downspouts) | One instanced mesh per type across the entire map. Each placement takes 28 bytes. When the camera moves 5m or rotates 8°, populate only instances within range and in front of the camera | Draw calls increase only by the number of types (6) |
| Trees | Instance four tree shapes. Beyond 82m, render a single image captured from three heights (an impostor) in one draw call | In the batch that replaced 4,973 trees with new models, the desktop wide view went from 1,562,000 → 575,000 polygons |
| Small details | Split into 120m grid cells and give each cell a bounding box (a box enclosing its objects) → frustum culling works per cell | — |

Current draw counts are 332 at ground level at Gwangju Bus Terminal and 323 from above Gyeongancheon Stream. Both exceed the PlayCanvas benchmark of 100~200 draw calls reviewed for low-end phones. Merging meshes across tiles remains to be tested.

### Hiding and Showing Objects by Distance

The user started from how “other 3D games reduce detail for performance.” The 12-05 15:40 instruction (“Make everything on the map as detailed as the central region… keep the current policy for things like cars, mailboxes, and people”) meant large objects would retain their detail at all distances ([Chapter 0, Section 3](prerequisites.en.md)). Screen pixels determine the cutoff distance for small details. With the iPhone 15 map settings (393×448, scale factor 2, vertical field of view 57°), 1m spans 825/d pixels at a distance of d m. At 320m, a curb that rises 12cm above the road spans 0.31 pixels, and a 9.4cm center railing post spans 0.24 pixels, so these details are omitted beyond 320m.

| Object | Distance from camera | Other options | Rationale |
| --- | --- | --- | --- |
| Rooftop railings, ground-floor doors and display windows, signs, curbs, streetlights, traffic lights, fences, cars | 320m (for tiles, 240m grid cells within 330m) | Before the afternoon of 12-05, phones only: 190m → 150m | The pixel calculation above. Phones and desktops were set to the same distance that day |
| Tree model → image | 82m | Before the afternoon of 12-05, phones: 46m | There is no record explaining 82. It was set to match the desktop value |
| Simplified parked car models | Beyond 110m | No record | No record |
| Utility poles | Detailed models at 6~120m, simplified models at 120~400m, wires at 170m | No record | No record |
| Wall attachments | Security bars 45, window frames 70, planters 90, awnings 120, outdoor AC units and downspouts 150m | No record | No record |
| Grass blades | 58m, replanted as the camera moves | — | — |
| Bus stop shelters, signs, and people | First created within 62m | — | — |
| Gate stones, roof tiles, rafters, and main gate | 170~190m | — | — |

In the 150m grid cell test (the table in Section 2.2), splitting meshes increased draw calls and reduced performance. Walls, roofs, roads, and forests stay merged, and only small details are split into cells.

### Applying Facade (Exterior Wall) Textures

| Step | Item | Method |
| --- | --- | --- |
| 1 | 12 PBR textures (color, normal, and roughness maps for concrete, dirt, grass, and rusty metal) | Downscale Poly Haven CC0 1k images to 768² or 512² and record the SHA-256 hashes of the originals and outputs. Compress with Basis Universal ETC1S, with ETC2 KTX for phones, BC1 KTX for desktops, and WebP as a fallback. GPU texture memory: 289.7 → 273.1MB. Mean screen pixel difference: 0.26~1.10 |
| 2 | Building facades | Choose the facade based on the building register’s use, structure, floor count, and year of occupancy approval. Generate a procedural texture by drawing the pattern on a canvas in code. Started with 10 types at 12-05 00:04 and added 2 color-band variants for apartment complexes at 06:19, bringing the total to 12 |
| 3 | Window depth | The wall material makes the glass appear recessed by 16cm based on the viewing direction. The polygon count stays the same |
| 4 | Reduce repetition | After comparing with OPEN CRAB, add shadows along floor bands, stains, rain streaks, and brightness variation between repeats |
| 5 | Physical wall attachments | Place instanced window frames and sills at each painted window |
| 6 | Text | Ground-floor signs use business names from the business listings. Bus stop names and public building signs share one texture atlas per tile. Packing the tallest images first reduced the height from 2788 → 2258 rows |
| 7 | Roads, water, and land cover | A web worker draws three splat maps (water, embankments, land cover, and contact / paving, parcels, and alleys / road surfaces), which the ground shader reads |

### Prebaked Images

| Image | Generation method | Size |
| --- | --- | --- |
| Tree impostors | Capture four tree shapes from three heights and bake them into one image. Release the MSAA buffer after copying (saves 15.2MB) | 768×576 |
| Distant terrain LOD image | Paint the tile’s water, grass, road surfaces, and roofs over ESA WorldCover 2021. Render at 4096², then downscale to 2048² | WebP, about 1MB |
| Location images | The capture tool moves the camera down to each capture point and takes the shot at the same resolution with the same camera. Default morning light, no pins, WebP quality 64. About 9 seconds per image | 247 images, 9.02MiB |

[Material sources](../../game-map/README.en.md) · [Facade patterns](../../../game-map/src/world-real/facade-material.js) · [Facade selection](../../../game-map/src/mapped/spatial.js)

## 2.8 Lighting Direction and Implementation

The user asked, “Drawing starts with figuring out where the light comes from and how it hits objects. I set the lighting direction based on the idea that games assume the sun is at the upper left. Is that a sound approach?” **Yes. Set the light direction first and shade every object accordingly. In 2D, the sun stays at the upper left. In 3D, the sun has a fixed world-space direction, so it appears at the upper left only with the default camera.**

| Time | User instruction (Codex session) | Implementation |
| --- | --- | --- |
| 12-03 03:43 | “When you finish, mark 2D as the first completed version. Assume sunlight comes from the upper left like in other 2D and 3D games. Look up how they shade objects and handle reflections when the light comes from the upper left, and apply it. Keep working on 3D.” | 12-03 03:48 commit “Apply upper-left sunlight to both maps and record the first completed 2D version.” Verified in a 2D close-up of Cheongseok Park that the upper-left sides of trees and roofs were lit and shadows extended to the lower right |
| 12-03 03:44 | “Assume sunlight comes from the upper left in 3D too. Look up how object shading and light reflections are handled when light comes from the upper left, and apply it.” | Same commit. Verified the shadows of the street trees across the road and the shading on the railings and water in a 3D close-up of Songjeong Bridge. Added checks for daytime and evening sun and shadow projection |

[Verification record](../../evidence/verification.en.md#upper-left-sunlight-and-the-first-completed-2d-version) · [Lighting research](../../research/RENDERING-LIGHT-AND-FX-20261203.en.md)

**Current rules** (lighting canonical spec)

| Situation | Light direction |
| --- | --- |
| 2D map | The sun stays at the upper left of the screen. The map is north-up, so sunlight comes from the northwest. Shadows extend from the base of objects toward the lower right |
| Default 3D camera | Set the sun direction so it appears at the upper left of the screen. The sun stays fixed in world space when the camera rotates |
| Time of day | On open, select morning, midday, sunset, or night based on the current solar elevation in Gwangju (latitude 37.41°, longitude 127.26°). A button advances to the next period. Each period uses elevation (morning 18°, midday 40°, sunset 12°, night moonlight 34°) and direction values chosen for the composition rather than astronomical accuracy |
| Close-ups at capture points | Starting above and to the left of the camera, rotate the light in small steps until sunlight hits the hero asset. For tight shots of subjects such as bus stops and main gates, rotate the sun farther to the side to light the front. If the subject is still in shadow, raise exposure by up to 50% |
| Location images | Morning light by default. Locations whose centers are in shadow in the morning use midday light as listed in `stills.day` |

The 12-07 update to the canonical spec corrected an inconsistency. The “Upper-left sunlight” section said, “The sun appears at the upper left of the screen on the 2D map and in the default and close-up 3D cameras,” but since 12-05, close-ups had rotated the sun to light the main subject. The 12-07 06:52 commit changed this to “The sun appears at the upper left of the screen with the default 3D camera. For close-ups, rotate it from the upper left until sunlight hits the main subject.” [Lighting canonical spec](../../design/LIGHTING-EFFECTS-CANON.en.md#sunlight-from-the-upper-left) · [Lighting at four times of day](../../design/LIGHTING-EFFECTS-CANON.en.md#lighting-at-four-times-of-day)

**Why “upper left” works differently in 2D and 3D.** The 2D map paints shading directly onto the pixel art. Each color has 16 shades from deep shadow to sunlit edges. The lit faces of buildings and trees and their ground shadows are baked into the artwork using the same sun direction. The view does not rotate, so the upper left stays the upper left. In 3D, the sun direction is defined in world coordinates, and the GPU calculates brightness each frame from the angle between the mesh normal and the sun direction. Rotating the camera changes the apparent sun direction on screen while ground shadows keep their world-space direction. The 3D map therefore aligns the sun with the upper left of the default camera view.

**Reflected light.** The user asked, “Besides direct light and ambient light, is there such a thing as reflected light? Is it implemented?” In graphics, reflected light refers to two effects. The first is implemented, and the second uses a low-cost approximation.

| Meaning | Description | LocationQuest implementation | What is missing |
| --- | --- | --- | --- |
| ① Specular highlights and reflections | Light sources and surroundings reflected by smooth surfaces. Includes highlights and reflected images on glass, water, and wet roads | A custom environment map depicting the sky, the sky around the sun, and rooftops across the street is filtered with PMREM and used throughout the scene (`scene.environment`, intensity `sky.reflect`). PBR material roughness, metalness, and `envMapIntensity` control reflection strength (material library, cars, interior side of ground-floor glass). The water shader calculates sky and sunlight reflections, and all river tiles share one planar reflection. Glass on a representative Gwangju-daero building reflects a cubemap captured from the buildings across the street | SSR (screen-space reflections). Post-processing includes wet-road reflections limited to what is visible on screen |
| ② Bounce light and indirect lighting (GI) | Light that bounces off the ground or walls and brightens shadowed areas | The ground color (`sky.ground`) of the hemisphere light (`HemisphereLight`) lights downward-facing surfaces with ground-colored light. A contact AO layer shades building edges and the ground under street trees, and post-processing uses screen depth to darken corners. `aoMap` is used only in the PBR texture loader and two test scenes (pedestrian bridge and waterfront demo) | Real-time GI, a dedicated SSAO pass, and baked lightmaps |

The canonical spec gives the mobile target of 60 frames per second and memory costs as the reasons for leaving these effects out. The ground-level scene is already close to its targets at 332 draw calls and a median tab memory usage of 705MB. Lightmaps would have to be baked and shipped for each of the 556 tiles, raising the same distribution size limits as splat map compression. There is no record of measuring the costs of real-time GI, SSR, or SSAO on this map. [Lights](../../../game-map/src/world-real/lighting.js) · [Environment lighting](../../../game-map/src/world-real/environment-light.js) · [Material library](../../../game-map/src/world-real/materials.js) · [Water](../../../game-map/src/world-real/water-shader.js) · [Planar river reflections](../../../game-map/src/world-real/water.js) · [Glass reflections](../../../game-map/src/world-real/street-buildings/street-reflection.js) · [Fog and color](../../../game-map/src/world-real/film.js)

**Perception research.** Experiments show that when people view images with shading alone, they tend to assume light comes from above, especially from the upper left (Jennifer Sun, Pietro Perona, “Where is the sun?”, Nature Neuroscience 1(3):183–184, 1998). [DOI 10.1038/630](https://doi.org/10.1038/630)

| Code | Purpose |
| --- | --- |
| [Time-of-day calculation](../../../game-map/src/mapped/day-time.js) | Calculates solar elevation in Gwangju from the date and time and selects the period (night below −3°, morning below 18° before noon, sunset below 8° after noon) |
| [Lighting configuration](../../../game-map/src/lighting-profile.json) | Sun position and color, skylight, and exposure for each period |
| [Lights](../../../game-map/src/world-real/lighting.js) | Directional light (sun), hemisphere light, and sun shadow map (2048², or 1024 if performance is slow) |
| [Environment lighting](../../../game-map/src/world-real/environment-light.js) | Reflection environment map (PMREM) containing the sky, the sky around the sun, and rooftops across the street |
| [View selection](../../../game-map/src/world-real/director.js) | Rotates the sun and raises exposure for close-ups at capture points |
| [2D colors](../../../game-map/src/pixel-real/inks.js) · [2D ground](../../../game-map/src/pixel-real/ground.js) | 16 shades per 2D color, shadows calculated from height |

**Lighting flow diagram**

| id | Name | Type | Column | Row | Measurement |
| --- | --- | --- | --- | --- | --- |
| time | Current time in Gwangju | Input | 0 | 0 | Calculate sun elevation |
| profile | Lighting settings | Input | 0 | 1.5 | Values for 4 times of day |
| cam | Default camera | Input | 0 | 3 | Relative to the top left |
| spot | Capture location | Input | 0 | 4.5 | 232 locations |
| tod | Select time of day | Processing | 1 | 0 | Morning, midday, sunset, night |
| director | Select sun position | Processing | 1 | 2 | Exposure up to 50% |
| sundir | Sun direction | Processing | 1 | 3.5 | Fixed in world space |
| dir | Directional light | Processing | 2 | 1 | Sun elevation 12~40° |
| amb | Ambient light | Processing | 2 | 2.5 | Skylight and hemisphere light |
| shadow | Shadow map | Processing | 2 | 4 | 2048² · PCF |
| ndotl | Surface normal and angle | Test | 3 | 1.5 | Dot product of normal and light direction |
| occl | Shadow test | Test | 3 | 4 | Depth comparison |
| lit | Lit face | Output | 4 | 0.5 | Faces the sun |
| dark | Unlit face | Output | 4 | 2 | Receives only skylight |
| cast | Ground shadow | Output | 4 | 3.5 | Keeps its direction in world space |
| still | Location still | Output | 4 | 5 | Morning light by default |
| env | Environment map | Processing | 2 | 5.5 | Custom map · PMREM |
| spec | Specular highlights | Output | 4 | 6.5 | Glass, water, and wet roads |
| water | Water shader | Processing | 3 | 7 | Reflects sky and sunlight |

| from | to | Label | Supporting values |
| --- | --- | --- | --- |
| time | tod | Sun elevation | Thresholds at −3°·8°·18° |
| profile | dir | Color and intensity | 4 times of day |
| tod | dir | Sun elevation | Morning 18° · midday 40° |
| tod | amb | Skylight | 0.95~1.8 |
| spot | director | Light the hero asset | Sunlight on the front |
| director | sundir | Light direction for close-ups | Rotate from the upper left |
| cam | sundir | Top left of the screen | Default camera only |
| sundir | dir | Light direction | World coordinates |
| sundir | shadow | Depth from the sun's perspective | 2048² |
| dir | ndotl | Light direction | Calculated each frame |
| ndotl | lit | Small angle | Faces the sun |
| ndotl | dark | Large angle | Faces away from the sun |
| shadow | occl | Depth comparison | PCF |
| occl | cast | Ground in shadow | Bottom right in the default camera view |
| spot | still | Morning light by default | Midday if shaded |
| tod | env | Sky for the time of day | Includes roofs on the opposite side |
| env | water | Sky reflection | 1 planar reflection texture for the river |
| water | spec | Water highlights | Four wave sizes |
| env | spec | PBR reflections | Roughness and metallic |
| amb | dark | Hemisphere light ground color | Brightens shadows and undersides |

## 2.9 Industry techniques and LocationQuest

| Technique | Industry practice and sources | What LocationQuest uses | What LocationQuest skips |
| --- | --- | --- | --- |
| Tile streaming | Divide the world into grid cells and load only those around the player · [Unreal World Partition](https://dev.epicgames.com/documentation/en-us/unreal-engine/world-partition-in-unreal-engine), [Cesium 3D Tiles](https://github.com/CesiumGS/3d-tiles) | 556 tiles at 960m, fetch within 820m, look ahead 1.6 seconds, unload beyond 1,500m | 3D Tiles format and selection by geometric error |
| LOD | Use simpler models based on distance or screen-space error · [Three.js LOD](https://threejs.org/docs/pages/LOD.html), [Godot visibility ranges](https://docs.godotengine.org/en/stable/tutorials/3d/visibility_ranges.html) | Trees at 82m, cars at 110m, utility poles at 120~400m, city gates at 170~190m | Buildings, roads, and water (retain their actual outlines at all distances per the 12-05 instruction) |
| HLOD | Combine multiple distant objects into one proxy mesh · [Unreal HLOD](https://dev.epicgames.com/documentation/en-us/unreal-engine/hierarchical-level-of-detail-in-unreal-engine) | Distant LOD terrain (far-field proxy) covers the area beyond the tiles with a 75m grid and 67,307 building boxes in one draw call | Simplifying distant buildings within generated tiles |
| Impostors | Render distant objects as flat cards with prerendered images · [GPU Gems 3 SpeedTree](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-4-next-generation-speedtree-rendering) | Tree impostors (three heights) | Objects other than trees |
| Frustum culling | Frustum culling · [Three.js BatchedMesh](https://threejs.org/docs/pages/BatchedMesh.html) | Three.js defaults, detail grouped into 120m grid cells, planar river reflections grouped into 120m grid cells, detail only for tiles in view | Per-instance culling |
| Occlusion culling | Skip occluded objects · [Unity occlusion culling](https://docs.unity.com/en-us/engine/current/manual/cameras/occlusion-culling/occlusion-culling) | — | Unused |
| Instancing and batching | Draw repeated geometry in one draw call and merge geometry with the same material into one mesh · [Three.js InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html), [MDN WebGL best practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices), [PlayCanvas optimization](https://developer.playcanvas.com/user-manual/optimization/guidelines/) | 6 types of wall components, trees, meshes merged by material, roof vertex colors | Merging across tile boundaries |
| Texture atlases | Pack small images into one texture | Texture atlas, sign atlas | — |
| Virtual texturing | Keep only the needed parts of large textures in memory · [Unreal Virtual Texturing](https://dev.epicgames.com/documentation/en-us/unreal-engine/virtual-texturing-in-unreal-engine) | — | Unused. Splat maps are 512²~2048² per slot |
| GPU texture compression | Save memory and bandwidth with ETC2, ASTC, and BC | 12 PBR textures in ETC2 and BC1 | Splat maps (deployment size limit, channel mixing) |
| Object pooling | Reuse objects that are frequently created and discarded · [Game Programming Patterns](https://gameprogrammingpatterns.com/object-pool.html), [UITableView cell reuse](https://developer.apple.com/documentation/uikit/configuring-the-cells-for-your-table) | 16 tile slots (pool slots), 4 high-resolution splat map slots, ground buffers, 1 planar reflection texture for the river, shared materials | Mesh buffers for buildings, roads, and water |
| Dynamic resolution | Lower the render resolution when rendering slows down · [Unity dynamic resolution](https://docs.unity3d.com/Manual/DynamicResolution-landing.html) | Scale to 80% of the current resolution each time frame time exceeds 18.4ms | — |
| Discarding copies and releasing resources | Clear memory copies after uploading to the GPU · [Three.js BufferAttribute](https://threejs.org/docs/pages/BufferAttribute.html) | Discard vertex arrays and image copies immediately after upload, dispose of resources when unloading tiles | — |
| Tab memory limit | Safari on iPhone has no published fixed limit · [WebKit bug 227625](https://bugs.webkit.org/show_bug.cgi?id=227625) | Target 750MB, half the 1.5GB mentioned for embedded use | — |
| Bridge approaches | Match the road to the bridge deck elevation · [Unreal Landscape Splines](https://dev.epicgames.com/documentation/en-us/unreal-engine/landscape-splines-in-unreal-engine) | The road rises to deck height within 24m of the deck | — |
| Build-time streaming | Read large inputs line by line (NDJSON) | — | Read the 100MB building JSON all at once (up to 1,152MB) |

Changes adopted after capturing same-size screenshots side by side with the original OPEN CRAB (item 8) include shadow map coverage, brown tones, mountains at the map edge, grass on the riverbanks, lighting and fog viewed from above, four wave sizes and roughness, repeating facade patterns, and small details such as window frames and outdoor AC units. [Progress record](../MAP-RENDERING-HISTORY-20261207.en.md#side-by-side-differences-and-the-order-we-addressed-them) · [Technique review record](../MAP-PERFORMANCE-TECHNIQUES-REVIEW-20261207.en.md)

## 2.10 Graphics baselines

The full table is in the baselines chapter (baselines.md). This section explains how the graphics values relate to each other.

- **16.7ms and 25ms.** The target is 60 frames per second, or 16.7ms per frame (PRD LQ-05). The frame regression check on a Mac under mobile test conditions uses this value. The mobile check screen displays `정상` (Normal) when the p95 frame time is 25ms or less. On a 60Hz display, frames that arrive on time are 16.7ms apart, and missing one refresh makes the interval 33.3ms. The 25ms threshold indicates whether the slowest 5% missed any refreshes. [Mobile check guide](../../FIELD-CHECK-GUIDE.en.md)
- **Regression baseline values.** These are the slower results from two runs on a Mac (M4 Pro) GPU (Chrome GPU frame times of 15.7·15.0·15.0ms and WebKit times of 10.0·7.3·12.8ms for descent, ground level, and overhead). The values detect regressions between versions. They were measured on the Mac GPU. [Baseline file](../../../verification/map-frames-baseline.json)
- **750MB.** Safari on iPhone has no published fixed limit, so the target is half the 1.5GB mentioned in a reply on the WebKit bug. The ground-level view at Gyeongan Market still exceeds this target about once in twenty runs.
- **3.5 seconds and 3MB.** The 3.5-second load time became a pass criterion during the 12-05 work on region boundaries. It matches the previous version's maximum load times from that day (3.3~3.5 seconds). The reasons for the 3,000,000B layer file limit and the 3MB per-frame upload limit are undocumented.

## What We Couldn't Verify

| Item | Owner | When |
| --- | --- | --- |
| Browser tab memory usage and frame rate on a physical iPhone ([How to measure on a physical device](../../design/RENDERING-STRATEGY-CANON.en.md#how-to-measure-on-a-physical-device)) | graphics | During the rehearsal on the demo iPhone |
| Frame rate and memory usage on a physical Galaxy phone (adb) | graphics | During the same rehearsal |
| Measurements comparing 820m, 1.6 seconds, 1,500m, 3 at a time, and 16 slots with other values | graphics | On the same phone if empty tiles stay visible for a long time while dragging the map |
| Comparison of tile sizes other than 960m | graphics | During the Seoul sample phase, with the 480m version |
| Number of meshes that make up one tile | graphics | During the next update to the measurement tools |
| Duplicate download of the gzip copy, 4.39 seconds in Sangnim-ri | graphics | After operations resume |

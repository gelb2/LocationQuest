# Map Performance Techniques Review: Tile Streaming, Object Pooling, LOD, Frustum Culling, and Build Script Streaming

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/MAP-PERFORMANCE-TECHNIQUES-REVIEW-20261207.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-07 · [LocationQuest PRD](../PRD.en.md) · [Rendering Strategy](../design/RENDERING-STRATEGY-CANON.en.md) · [Terrain Data](../design/TERRAIN-DATA-CANON.en.md)

Of the five techniques, tile streaming is already in use. Object pooling, LOD, and frustum culling are partially implemented, and the build scripts do not stream their inputs. Two changes offer the most value right now. The first is to change the three places where build scripts read the entire 100MB building JSON file at once so they read it line by line. The second is to pool mesh buffers by reusing them in slots instead of allocating and discarding them for each tile. On 2026-12-07, we reviewed the develop (`c0328249`) code and measured build input sizes and memory usage on this Mac (M4 Pro, 24GB).

## Summary Table

| Technique | Current LocationQuest Implementation | What to Add | Priority |
| --- | --- | --- | --- |
| Tile streaming | Already in use. The 3D map divides Gwangju into 556 tiles (960m), fetches only those within 820m of the camera, and unloads them beyond 1,500m. In 2D, a worker thread draws 192px image tiles. | None. The fetch range and order were chosen based on measurements. | Low |
| Object pooling | Partial. The renderer reuses 16 tile slots (plan-view textures and ground buffers), 4 high-resolution plan-view slots, 1 river reflection surface, shared materials, and facade prop instances. It creates and discards building, road, water, and tree meshes for each tile. | Preallocate GPU buffers for meshes other than the ground and reuse them in slots (item 1 under "Next Things to Test" in the Rendering Strategy). | Medium |
| LOD (simplification by distance) | Partial. Trees use a single image beyond 82m, small props appear only within 320m, cars use simpler models beyond 110m, and utility poles use simpler models at 120~400m. Areas outside built tiles use distant terrain (a 75m grid and building boxes). Buildings, roads, and water themselves use the same geometry at all distances. | Simplify buildings and ground in distant tiles that appear small on screen. The PRD says "Choose the level of detail based on on-screen size," so keep the change within that rule. The impact has yet to be measured. | Low to medium |
| Frustum culling (skipping off-screen objects) | Partial. Three.js uses a bounding sphere to cull each off-screen mesh. Tile meshes are merged by material, so the large meshes make culling coarse. Custom logic covers the detail build order, the river reflection surface, and small prop slots. Individual instances are not culled. | Cull individual instances (with BatchedMesh or a similar approach). On 2026-12-05, splitting meshes into 150m cells increased draw calls and slowed rendering, so measure before deciding. | Low |
| Build script streaming (NDJSON) | None. The scripts use `json.loads` to read each input in full: 245,412 buildings (18.6MB compressed, 100.2MB uncompressed) and 22.0MB of commercial property data. Loading both inputs produced a peak RSS of 1,152MB. | Convert the building file to one feature per line (NDJSON) and update all three readers to process it line by line. | Medium |

## Concepts

- **Tile streaming.** Divide a large world into a grid of tiles. Fetch and draw only the tiles around the camera, prefetch tiles in the direction of travel, and unload distant tiles from memory. Transfer volume and memory use scale with the number of nearby tiles rather than the size of the world. [Cesium 3D Tiles Specification](https://github.com/CesiumGS/3d-tiles) · [Unreal World Partition](https://dev.epicgames.com/documentation/en-us/unreal-engine/world-partition-in-unreal-engine)
- **Object pooling.** Allocate frequently created and discarded objects (meshes, buffers, and textures) in advance, then return them to the pool for reuse. This cuts allocation time, garbage collection time, and the cost of uploading data to the GPU again. The pool size sets the memory limit. Instancing serves the same purpose when drawing multiple copies of the same geometry. [Game Programming Patterns: Object Pool](https://gameprogrammingpatterns.com/object-pool.html) · [Three.js Cleanup (dispose)](https://threejs.org/manual/#en/cleanup) · [Three.js InstancedMesh](https://threejs.org/docs/#api/en/objects/InstancedMesh)
- **LOD (Level of Detail).** Draw distant objects that appear small on screen using simpler geometry or images. Choose the level based on distance or screen-space error measured in pixels. [Three.js LOD](https://threejs.org/docs/#api/en/objects/LOD) · [Geometric Error in 3D Tiles](https://github.com/CesiumGS/3d-tiles/tree/main/specification#geometric-error)
- **Frustum culling.** Skip objects outside the camera's visible volume, a truncated pyramid called the frustum. Three.js checks whether each mesh's bounding sphere intersects the frustum and skips the mesh if it does not (`frustumCulled`, enabled by default). Occlusion culling also skips objects hidden behind other objects. [Three.js Object3D.frustumCulled](https://threejs.org/docs/#api/en/core/Object3D.frustumCulled) · [Three.js BatchedMesh](https://threejs.org/docs/#api/en/objects/BatchedMesh) · [LearnOpenGL Frustum Culling](https://learnopengl.com/Guest-Articles/2021/Scene/Frustum-Culling)
- **NDJSON and streaming.** Reading a large JSON file in one pass creates objects in memory that can take up several times the file's size. NDJSON (JSON Lines) stores one JSON object per line. The reader processes and discards each line in turn, so memory use depends on line size rather than file size. GeoJSON Text Sequences applies the same idea to geographic data. [NDJSON Specification](https://github.com/ndjson/ndjson-spec) · [JSON Lines](https://jsonlines.org/) · [RFC 8142 GeoJSON Text Sequences](https://www.rfc-editor.org/rfc/rfc8142) · [Node.js readline](https://nodejs.org/api/readline.html) · [Python ijson](https://pypi.org/project/ijson/)

## Current LocationQuest Implementation (Code References)

### Tile Streaming: Already in Use

- The 3D map divides Gwangju into 556 tiles of 960m each. It fetches tiles within 820m of the current viewpoint and within 820m of the predicted viewpoint 1.6 seconds ahead, fetches up to three tiles at once, and unloads tiles more than 1,500m away. [tile-world.js:67](../../game-map/src/world-real/tile-world.js) `needed = 820, heading = 1.6, kept = 1500, fetching = 3` · Fetch [tile-world.js:756](../../game-map/src/world-real/tile-world.js) `stream()` · Open and unload `open()` (line 238) and `close()` (line 264)
- The loader fetches tile layers one at a time and verifies their hashes (largest layer 587KB, cap 3MB). [load-tiles.js:25](../../game-map/src/mapped/load-tiles.js) · [tile-index.js:25](../../game-map/src/mapped/tile-index.js)
- Distant terrain fills in while tiles are still being built and covers areas beyond 1,600m (elevations on a 75m grid, a single image, and building boxes). [far-ground.js](../../game-map/src/world-real/far-ground.js)
- A worker thread handles heavy computations for plan views, ground, and walls using the raw tile bytes. The worker shuts down after 1.5 seconds of inactivity. [plan-worker.js](../../game-map/src/world-real/plan-worker.js)
- A worker thread draws the 2D map's 192px image tiles starting from the center and retains only a limited number. [pixel-real/tiles.js:1](../../game-map/src/pixel-real/tiles.js)
- Measurements in production Chromium 390 showed that the map opened in 0.83~1.85 seconds and transferred 3.5~4.5MB on first open (2026-12-06 full review).

### Object Pooling: Partial

- Reused resources
  - 16 tile slots. Each slot gets three plan-view textures when the map opens and reuses them as tiles change. [tile-world.js:65](../../game-map/src/world-real/tile-world.js) `tileSlots = 16`
  - Ground mesh buffers. Each slot has one buffer. If the next tile needs more space, the renderer reallocates the buffer with a 1.25× growth factor. [tile-world.js:188](../../game-map/src/world-real/tile-world.js) `groundIn()`
  - 4 high-resolution plan-view slots for nearby tiles. [tile-world.js:70](../../game-map/src/world-real/tile-world.js)
  - All tiles share one river reflection surface. [water.js](../../game-map/src/world-real/water.js) `sharedMirror()`
  - All tiles share materials, which stay allocated when a tile unloads. [tile-world.js:123](../../game-map/src/world-real/tile-world.js)
  - Each type of facade prop, such as outdoor air-conditioning units or window frames, uses one instanced mesh for all tiles. The mesh grows when it runs out of capacity. [facade-props.js:219](../../game-map/src/world-real/facade-props.js) · Tree models and images for distant trees [vegetation.js:110](../../game-map/src/world-real/vegetation.js)
- Resources built per tile: the renderer creates new geometry for building walls and roofs, road markings, water, bridges, tree placements, and facilities, then disposes of it all when the tile unloads. [tile-world.js:264](../../game-map/src/world-real/tile-world.js) `close()`
- Measurements: on 2026-12-06, releasing unused GPU resources lowered the median peak GPU process phys_footprint at ground level in Gyeongan Market from 846 → 794.5MB. Over two passes through five regions, GPU process memory went from 796 → 917MB in the previous version and ranged from 558~623MB in the updated version. WebKit on this Mac deferred full garbage collection, so the tab's memory use grew by about 90MB each time it moved to another region. [Rendering Strategy: Memory and Stutter](../design/RENDERING-STRATEGY-CANON.en.md#memory-and-stutter) · [Next Things to Test](../design/RENDERING-STRATEGY-CANON.en.md#what-to-test-next)

### LOD: Partial

- Trees: Within 82m, use models with trunks, branches, and leaves. Beyond that, use one instanced image per tree from a set captured at three heights. [vegetation.js:115](../../game-map/src/world-real/vegetation.js) `reach = 82`
- Small details: Building trim, ground-floor shops, signs, streetlights, and markers are grouped into 120m cells. Only cells within 320m of the camera are visible. [detail-range.js:4](../../game-map/src/world-real/detail-range.js) `cell = 120` · [detail-range.js:64](../../game-map/src/world-real/detail-range.js)
- Close-up detail is built only for 240m squares within 330m of the camera. [tile-world.js:591](../../game-map/src/world-real/tile-world.js)
- Beyond 110m, cars use models without wheels, lights, or mirrors. [car-model.js:54](../../game-map/src/world-real/car-model.js) Utility poles use simplified models at 120~400m. [street-fixtures.js:161](../../game-map/src/world-real/street-fixtures.js)
- The top-down map uses a version with twice the detail for tiles within 200m of the camera. [tile-world.js:70](../../game-map/src/world-real/tile-world.js)
- Beyond the built tiles, distant terrain uses a 75m grid and bounding boxes for buildings. The draw distance is 800~1,600m, and fog hides the cutoff. [far-ground.js](../../game-map/src/world-real/far-ground.js) · [draw-reach.js:6](../../game-map/src/world-real/draw-reach.js)
- On slow devices, the renderer lowers resolution first based on measured performance. [frame-budget.js](../../game-map/src/world-real/frame-budget.js)
- In 2D, windows, signs, and roofs are redrawn at the appropriate size for each of the eight zoom levels. When one pixel covers 2.4m or more, houses are drawn slightly larger, and houses with no room are omitted. [Graphics Rendering: 2D Map and Pins](../design/GRAPHICS-RENDERING-CANON.en.md#2d-map-and-pins)
- What stays the same: Within built tiles, the shapes of buildings, roads, water, and terrain stay the same at all distances. PRD LQ-05 states, "Visible buildings, terrain, roads, water, and trees are drawn using their real outlines and heights based on floor counts… regardless of where they are. The level of detail depends on their on-screen size. Only small details such as cars, people, signs, and streetlights are drawn based on their distance from the camera."
- Measurements (2026-12-05): Rendering the entire map as merged geometry took 59.7 × 10,000 triangles, 76 draw calls, and 2.7~3.6ms. Showing small details only at close range brought the figures to 36.1 × 10,000 triangles, 112 draw calls, and 2.7~3.3ms. [Map Rendering Progress Record](MAP-RENDERING-HISTORY-20261207.en.md#2026-12-05-earlier-experiments)

### Frustum Culling: Partial

- Three.js uses each mesh's bounding sphere to cull meshes outside the view. Buildings and roads in each tile are merged by material into large meshes. If even part of a tile is visible, the renderer draws the entire mesh.
- Culling is deliberately disabled for distant terrain and building boxes, distant tree images, grass, pedestrians, birds, wall details, and route guidance lines. The shaders move vertices or the instances span the entire tile, so the bounding spheres do not match the geometry. [far-ground.js:116](../../game-map/src/world-real/far-ground.js) · [vegetation.js:131](../../game-map/src/world-real/vegetation.js) · [ground-cover.js:57](../../game-map/src/world-real/ground-cover.js) · [walkers.js:50](../../game-map/src/world-real/walkers.js) · [birds.js:40](../../game-map/src/world-real/birds.js) · [facade-props.js:227](../../game-map/src/world-real/facade-props.js) · [route-line.js:12](../../game-map/src/world-real/route-line.js)
- Custom implementations
  - After the camera stops moving, the renderer builds only tiles and square detail patches within the view bounds, expanded by 30m on all sides. [tile-world.js:607](../../game-map/src/world-real/tile-world.js) `inView()`
  - The river reflection is rendered only when a 120m river cell that samples it is in view. At ground level at Gwangju Bus Terminal, draw calls fell from 441 → 332 and triangle counts fell from 109 × 10,000 → 77 × 10,000. [tile-world.js:921](../../game-map/src/world-real/tile-world.js) · [water-cells.js](../../game-map/src/world-real/water-cells.js)
  - Small details are grouped into 120m cells, each with its own bounding box, so default culling works at the cell level. [detail-range.js](../../game-map/src/world-real/detail-range.js)
- Culling methods not used: Per-instance culling and occlusion culling, which skips objects hidden behind buildings.
- Measurements (2026-12-05): Splitting all meshes into 150m cells reduced the triangle count to 40.8 × 10,000. Draw calls rose to 223, and rendering slowed to 3.4~4.1ms. [Map Rendering Progress Record](MAP-RENDERING-HISTORY-20261207.en.md#2026-12-05-earlier-experiments)

### Build Script Streaming: None

| Reader | File | Size | Method |
| --- | --- | --- | --- |
| Input splitting for tile builds [build_tiles.py:98](../../game-map/tools/geography/build_tiles.py) | Buildings (`gwangju-buildings-wide.json.gz`, 245,412 buildings) | 18.6MB compressed, 100.2MB uncompressed | Reads all at once with `json.loads(gzip…read())` |
| Same step [build_tiles.py:99](../../game-map/tools/geography/build_tiles.py) | Shops (`shops.json`, 16,662 rows) | 22.0MB | Reads all at once with `json.loads(read_text())` |
| Region collection [collect_region.py:62](../../game-map/tools/geography/collect_region.py) · [line 90](../../game-map/tools/geography/collect_region.py) | Same buildings and shops | Same as above | Reads everything at once for each region and filters by bounds |
| Candidate places [db/places/records.py:108](../../db/places/records.py) | Buildings (`world2/buildings.json.gz`) | 15.0MB compressed | Reads all at once with `json.load(gzip…)` |
| Route map images [db/places/build_boards.mjs:18](../../db/places/build_boards.mjs) · Walking routes [build_walks.py:360](../../db/places/build_walks.py) | Overpass extracts of water, city walls, roads, and footpaths | 1.6~1.9MB | Reads all at once |
| Other tools, `scripts/`, `verification/` | Tile and region layers, route files | Tile layers up to 587KB, route files under 10KB | Reads all at once (the files are small enough) |

- Measurements (2026-12-07, this Mac): Reading the buildings and shops together with the current method took 3.15 seconds and reached a peak RSS of 1,152MB. For tile builds, one child process reads both files, splits them into per-tile files, and exits. Each worker reads only the file for its tile. [build_tiles.py:95](../../game-map/tools/geography/build_tiles.py) `split_inputs()`
- The previous build memory incident had a separate cause from JSON parsing. During the 2026-12-05 tile build, one worker reached 15~24GB, and the Mac mini restarted after swap usage reached 75GB. pyshp 3.1 kept compressed shapefile Readers and their underlying bytes in a cache, and the build created a new Reader for every tile. After the build switched to one Reader per process, the 556-tile build peaked at 1,196MB for a worker and 321MB for the parent process. [Map Rendering Progress Record](MAP-RENDERING-HISTORY-20261207.en.md#material-moved-from-terrain-data)
- Current safeguards: The build has a total limit of 8GB and uses 2 workers by default. A worker stops if its phys_footprint exceeds 3,000MB. The build stops assigning new tiles if swap usage grows by more than 1GB in 1 minute or available memory drops below 20%. [Terrain Data: Terrain Tile Memory](../design/TERRAIN-DATA-CANON.en.md#terrain-tiles)

## Planned Improvements and Priorities

1. **Convert the build scripts' building files to NDJSON (medium).**
   - Change `collect_gis_buildings.py` to write one building feature per line. Update the three readers (input splitting in `build_tiles.py`, `collect_region.py`, and `db/places/records.py`) to read one line at a time and immediately discard buildings outside the bounds. The 22MB shop file can use the same format.
   - Expected effect: Peak memory for input splitting and region collection drops from 1,152MB (current measurement) to what is needed for the buildings they retain. Region collection keeps the few thousand buildings within its bounds. Input splitting holds only what it needs to write buildings out by tile before discarding them. After the change, rerun the same command and record the measurements.
   - Work involved: Record the source hashes again because the file format changes. Rebuild one region and a few tiles, then compare the outputs byte for byte.
   - Current risk: A single child process outside the worker pool reads both files at once and stays within the 3,000MB limit. When other sessions share the Mac and swap is nearly full, even 1GB matters (11.4GB of 12GB of swap was in use during the 2026-12-07 measurement).
2. **Pool tile mesh buffers (medium).**
   - As with the ground mesh, preallocate large GPU buffers per cell for building walls, road markings, and water. Refill them when tiles change and reuse the allocations.
   - Expected effect: Less WebKit tab memory growth when switching regions or dragging across long distances (about 90MB per region on this Mac before a full garbage collection), and less stutter from GPU uploads.
   - First, measure tab memory on a physical iPhone after switching regions several times (items 3 and 4 under "Next Tests" in the rendering strategy). Skip the change if memory stays flat.
3. **Simplify distant tiles based on on-screen size (low~medium).**
   - In the overhead view, draw buildings as boxes and the ground as a coarse grid for distant tiles that span only a few pixels.
   - The effect and cost have yet to be measured. The default overhead view currently meets the frame target (p95 frame interval of 16.7~16.8ms). If a view on a phone exceeds the target, measure that view before starting.
4. **Cull individual instances (low).**
   - Split instanced meshes that span an entire tile (trees and wall details) into cells or convert them to BatchedMesh so off-screen instances can be culled.
   - In the 2026-12-05 experiment, splitting meshes increased draw calls and slowed rendering. Make this change only if measurements identify a view where triangle count is the bottleneck.
5. **Tile streaming (no work needed).** Tile streaming is already in use, and measurements determined the fetch range and order. If empty tiles stay visible for too long while dragging on a physical phone, measure again on that device using the fetch range (820m) and prefetch lead time (1.6 seconds).

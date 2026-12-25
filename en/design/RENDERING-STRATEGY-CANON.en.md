# 3D Map Rendering Strategy Canonical Spec

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../design/RENDERING-STRATEGY-CANON.md)

[Canonical spec](../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../PRD.en.md) · [Graphics Rendering Canonical Spec](GRAPHICS-RENDERING-CANON.en.md)

2026-12-05

**Render visible features the same way wherever they are. Choose the level of detail based on how large each feature appears on screen, and stop rendering where fog fully obscures the view. Use the same criteria on phones and desktops and maintain 60 frames per second. Batch objects that share a material on every device; touch devices also skip triangles narrower than 2 pixels on screen.** [Batches and levels](#batches-and-levels)

Render buildings using their actual footprints, heights based on floor counts, exterior wall textures, and roofs. Render the ground using terrain derived from contour lines and satellite land cover, streets using Gwangju's road surfaces, sidewalks, and crosswalks, and water using water surfaces, shorelines, and embankments. Use the same code and materials inside the region and around it. Do not substitute simplified rectangular buildings or paint the ground into a background image. Reduce detail with camera distance only for small features that occupy a few pixels on screen.

## Frame Rate Target

The target is 60 frames per second, or 16.7ms per frame. Render the map every frame because the river, cars, and people move. On devices with Reduce Motion enabled, render only when the view changes. [Render loop](../../game-map/src/world-real/map/frames.js)

## What to Render at Each Distance

Phones and desktops use the same distances. Screen width affects only the layout of buttons and text and the initial framing. Set the distances for small details based on how many pixels they occupy on screen. In the map's iPhone 15 WebKit configuration (393×448, pixel ratio 2, vertical field of view 57°), 1m spans 825/d pixels at a distance of d m. At 320m, a curb's height above the roadway (12cm) spans 0.31 pixels, and a post in a median barrier (9.4cm wide) spans 0.24 pixels. Tiles outside that range defer creation of these details until the camera comes closer.

| Range | What to Render | Method |
| --- | --- | --- |
| Namsan and Jongno at an orthographic camera zoom of 2 or less | Stairwell and elevator enclosures on flat roofs, and water tanks on low-rise homes | Render one batch of box models per tile. Hide them in closer views or when switching to a perspective camera. Equipment positions and dimensions are visual approximations. |
| Within 315m of the camera | Stair houses, elevator towers, water tanks, AC condensers and roof ventilators on flat roofs and low-rise homes | Draw one instanced batch per kind. Reserve seats at map load for the largest number found within 315m on that map, and make none afterwards. Props of a building leave with it when it is faded for blocking the camera or collapses. In battle the 315m is measured from the tank, and whether a prop is in the picture is decided by the camera's view: the camera is behind the tank, so roofs beside and behind the tank are in the picture too. |
| Within 320m of the camera | Rooftop railings, ground-floor doors and display windows, signs, curbs, streetlights, traffic lights, transit stops, fences, walls and retaining walls, shoreline rocks, and cars | Divide them into 120m regions and skip regions outside the view. Each divided mesh keeps the name, shadows, drawing order and layer of the mesh it came from, and one of them keeps the function that returns a borrowed sign. Batch repeated objects of the same shape and draw only the instances within range. |
| Beyond 110~120m from the camera | Parked cars and utility poles | Switch to simpler models without wheels, mirrors, or insulators. Power lines disappear at 170m. |
| Within 62m of the camera | Transit stop shelters, signs, planters, and people waiting | Create them on first approach. Build one per frame as the viewpoint descends. Beyond that range, keep only the roofs and posts. |
| Within 170~190m of the camera | Stonework, roof tiles, and rafters on fortress gates and gate towers, main entrances to public buildings, memorial towers, and stone park markers | Create them the same way. Switch fortress gates to simpler models beyond that range. |
| Within 58m of the camera | Grass blades on park lawns and in grassy areas identified by river zones or satellite land cover (shrubland, grassland, and herbaceous wetlands) | Reposition the grass as the camera moves. Place one clump per grid cell with 0.72m spacing within 24m of the camera and 1.25m spacing beyond that. Place fewer and smaller clumps farther from the camera. Each clump has 14 blades, and the base is 0.27 times as bright as the tips. Mix a dry-grass color into one in six clumps. Grass in river zones and land cover areas is unmown, so it is wider, taller, and darker than park grass. Do not plant grass on roads, bridges, parking lots, buildings, or water. |
| Everywhere within the draw distance | Building walls and roofs, terrain, water surfaces, and road surfaces | Use one merged mesh per material. The ground material samples the plan to paint the roads. Use a plan sampled at 0.45m intervals within the region and its 150m buffer, and at 1.3m intervals beyond it. Blend across 12m at the boundary. Use a threshold when sampling the plan edges to prevent bleeding. |
| Within 82m of the camera | Tree trunks, branches, and leaves | Render models of six tree species with one instanced mesh per species (two draw calls each, one for trunks and one for leaves). Allocate space for a tile's tree models when the camera first comes within 82m of a tree in that tile. Use the same positions as the distant tree images. |
| Within 45·70·90·120·150m of the camera | Facade details (security bars at 45m, window frames and sills and ribbon-window jambs at 70m, planter rails at 90m, window awnings and ribbon-window sills and heads at 120m, and outdoor AC units and downspouts at 150m) | Place one at each painted window position. Shorten details to the visible width where a window is clipped by the end of a wall, and extend ribbon-window sills and heads to the full wall length on each floor. Store placements separately for each 240m square, using 28 bytes per placement (position, wall orientation angle, width and height scales, and color index). Use one instanced mesh per type across the entire map. Whenever the camera moves 5m or turns 8°, populate the meshes only with instances within range and in front of the camera (extend the view by 26° on each side and include everything within 12m). Reserve seats at map load for the densest place on that map and make none during battle (counted over Seoul's 762 tiles on 2026-12-24: 12,653 window frames and so on, about 2.7MB in all). Only outdoor AC units and awnings cast shadows. Skip these details in overhead views. [Facade details](../../game-map/src/world-real/facade-props.js) · [Source values and visual approximations](TERRAIN-DATA-CANON.en.md#source-values-and-rendering-values) |
| Beyond the draw distance and in tiles not yet built | In overhead views, render fully built tiles out to 1,600m. Beyond that distance and where tiles are not yet built, render [distant terrain](TERRAIN-DATA-CANON.en.md#distant-terrain) within 3.6km of the focal point and building boxes within 2.6km. In ground-level views, distant terrain fills only the unbuilt tiles within the draw distance, and only [distant ridgelines](#fog-and-draw-distance) render beyond it, out to 20km | Move a single 75m grid from point to point on the elevation grid as the focal point moves. Select the building boxes again when the focal point moves 240m or the set of fully built tiles changes, and render them in one draw call. Pass one bit per tile to the shader for the 5×5 tiles centered on the focal point's tile to identify which tiles are fully built. [Fog and draw distance](#fog-and-draw-distance) |
| Trees beyond that range | Trees | On initial load, place one upright image per tree using an atlas of six tree species captured from eight directions and three heights (1024×2304, 128 pixels per cell). Render all trees in a tile with one draw call. [Tree count and rendering cost](#tree-counts-and-rendering-cost) |
| Full-map view | Hide details and show them again when zoom exceeds 2.2×. The region map keeps cars and streetlights visible. The tile map waits until zoom exceeds 2× before creating cars and streetlights. | [Connected map](#seamless-map) |

Store flat-roof colors in vertices so all flat roofs render in one mesh. Render tiled roofs in one mesh as well. On 2026-12-05, draw calls in the overhead view of Gyeongancheon Stream dropped from 252 to 228, with the same visual result (average pixel difference of 0.84 from moving cars and ripples). [Buildings](../../game-map/src/world-real/buildings.js)

To give windows depth, the wall material renders the glass recessed by 16cm based on the viewing angle. This adds no triangles to the building mesh. [Window material](../../game-map/src/world-real/facade-material.js)

Omit details from the river's mirror reflections. On 2026-12-05, draw calls for the same views dropped from 339 to 234 at the market and from 762 to 506 in the zoomed-in terminal view.

When changing a range or adding a detail, add it to the list in the [detail range code](../../game-map/src/world-real/detail-range.js).

## Fog and Draw Distance

Fog serves two purposes. It hides the distance at which rendering stops (the draw distance) and makes distant features look hazier. Hide the draw distance based on the horizontal distance d from the camera's focal point (the center of the screen). In ground-level views, apply the air based on the distance from the camera. The clear area moves with the camera. Phones and desktops use the same settings.

- **Overhead view.** Once distant terrain has loaded, render fully built tiles out to 1,600m and apply aerial perspective that gets denser toward the far side of the screen. Fully built tiles stay visible even if an unfinished tile reduces R. Until 2026-12-06, one unbuilt tile (835m) in the overhead view of Taejeon-dong reduced R. The distant terrain image, with 18.75m cells, covered the lower-right part of a fully built tile on screen, and a stream in that image appeared as a broad, dark diagonal band. The fog density is `max(1 − exp(−((a + 200)/F)^1.5), smoothstep(0.75E, E, d))`. Here, a is the distance beyond the focal point along the viewing direction (0 on the near side), and E is the distant terrain limit of 3,600m. The bottom and sides of the screen stay clear, and the top fades like a horizon. Until 2026-12-06, fog based on d completely obscured the ground at the draw distance, cutting the city into a circle. Use that formula until distant terrain loads.

- **In ground-level views, buildings farther back look paler.** The density is `max(1 − exp(−(max(0, e − c)/0.39F)^1.1), smoothstep(0.55R, R, d))`. Here e is the distance from the camera to the spot, and c is the distance from the camera to its focal point plus 60m. The tank and the 60m around it keep their own colors. The top of a tall building fades as much as its foot. The value 0.39 was chosen from 0.62 (weak), 0.39 (medium) and 0.25 (strong), captured in Euljiro 3-ga at 7:00, 13:00, 19:00 and 23:00 (headless WebKit at phone size, 2026-12-25). When zoomed out, the weak setting leaves the high-rises at the back as dark as the buildings in front at midday, and the strong one buries the outlines and lit windows of the farthest buildings in the morning and at night. The medium setting shows layers that fade toward the back and keeps the windows and outlines of distant buildings. In the default battle view the three settings cannot be told apart by eye (average pixel difference of 0.04 or less out of 255), because the camera looks down and shows almost no distant buildings. [Air and color](../../game-map/src/world-real/film.js)
- Before distant terrain has loaded, the density in overhead views is `max(1 − exp(−(d/F)^1.35), smoothstep(0.55R, R, d))`. R is the draw distance, and F is the atmospheric distance for each lighting condition (1,300m in the morning, 1,700m at midday, 1,300m at sunset, and 1,100m at night).
- **R is the distance from the camera's focal point that fully built terrain tiles cover in every direction, with a minimum of 800m and a maximum of 1,600m.** Once distant terrain has loaded, it fills in for tiles within 820m of the focal point that are still loading or being built, so those tiles do not reduce R. Maps that load only the region (`tiles=0`) use the extent of the region data. At the edge of a region, R is 800m. In overhead views from the center of a region, it is 1,200m for Gyeongancheon Stream, 1,390m for Taejeon-dong, and 1,560m for Namhansanseong. Fog starts to thicken at 0.55R and fully obscures the ground at R. The maximum density is 100%. At 800m, the phone configuration on this Mac met the p95 target of 16.7ms. [Measurements](#measurements-on-this-map)
- Move surfaces beyond R behind the far plane in the vertex stage so they are not drawn. Clip surfaces that cross the draw distance at that boundary. Water surfaces contain many large triangles, so discard fragments beyond R in the fragment stage. In ground-level views, fill the ground beyond that distance with the fog color and the area above the horizon with sky. In overhead views, distant terrain fills the area.
- **Distant ridgelines.** In ground-level views, render ridgelines beyond the draw distance out to 20km using only the distant terrain's 75m elevation grid. Ridges that rise above the horizon should be visible, like Bugaksan behind Gwanghwamun in photos. Use one ring around the focal point (40 rows × 192 cells, 15,360 triangles, 1 draw call), with no building boxes or shadows. Move the ring in 75m steps as the focal point moves. Pull vertices farther than 6km toward the camera along the same sightline so they render within the camera's far plane (9,500m), with 20km mapping to about 8.7km. Within 1.5km of the data boundary, taper elevations down to flat ground so the ring's edge disappears in fog below the horizon. Apply lighter fog using `1 − exp(−(d/4F)^1.2)` as pixels rise above the horizon (viewing slope −0.005~0.035), and fade them out completely over the last 15%. Keep the existing fog for ground at the horizon and at the draw distance. The limit is 1 draw call and 15,360 triangles. Include frame timings in the 2026-12-15 00:50 batch measurement. [Distant terrain](../../game-map/src/world-real/far-ground.js) · [Atmosphere and color](../../game-map/src/world-real/film.js) [Draw distance](../../game-map/src/world-real/draw-reach.js) · [Atmosphere and color](../../game-map/src/world-real/film.js) · [Distant terrain](../../game-map/src/world-real/far-ground.js)
- Load and build tiles within 820m of the camera's focal point. If an unbuilt tile lies within 800m, the area beyond it appears empty and takes on the fog color. [Connected map](#seamless-map) · [Draw distance calculation](../../game-map/src/world-real/draw-reach.js)

## Cached overhead view

When the overhead orthographic camera is stationary, the renderer draws static terrain, buildings, and trees once and caches color and depth separately. Each frame restores the cached image and its depth, then draws only moving elements (water, shoreline glints, cars, people, and other content generated by those stages) with depth testing. The stages mark moving elements when they create them (`markMoving` in [Cached overhead view](../../game-map/src/world-real/static-cache.js)). Maps with no marked elements (maps opened in region-only mode) render the entire scene every frame. Resolution and pixel ratio stay the same.

- **When to redraw.** If the camera position, orientation, or projection changes by more than 1 part in 100,000 relative to its scale, or if the visible mesh count, geometry, material revision, lighting, or viewport size changes, the renderer draws the entire scene for 1.5 seconds before caching it again. It also draws the entire scene on frames that update the shadow map. It refreshes the cached image once every 4 seconds so late-uploaded textures appear.
- **Corner shading.** When caching the image, the renderer takes 12 depth samples to darken junctions between terrain, walls, and roofs within a 2.4m radius (3–40 pixels on screen). The brightness multiplier bottoms out at 0.70, compared with 0.705 in the Namsan 3D diorama. While the cached image is in use, the atmosphere pass skips its per-frame, half-resolution corner shading.
- **Cost.** One cached image (screen-sized half-precision color and 32-bit depth) uses additional GPU memory. At 1262×752 with a pixel ratio of 2 (3.79 million pixels), it uses about 46MB at 12 bytes per pixel. With the camera stationary, draw calls consist of 2 fullscreen draws and the moving elements. Rendering works as before while creating the cache or moving the camera.

## Namsan panorama board view

`view=board` frames Namsan from the [Seoul map in the PRD](../PRD.en.md) on one screen. City switching and course rules stay the same. An orthographic camera looks down on an area spanning 2km east to west and 2km north to south, centered on the shaft of N Seoul Tower. To match the building and ridge layout in the reference image, the camera looks from the southwest at an azimuth of 210° clockwise from north and an elevation of 36.7°. Add `azimuth=120` for a view from the southeast. On narrow screens, the view adjusts its width to fit all four corners.

- Load only tiles that overlap the board. Clip terrain, buildings, and trees at the four edges. Omit distant terrain, mountain ridges, sky, and fog.
- Match the top edge of each of the four sides to the terrain height. Draw three layers of brown soil with curved boundaries and fine texture, and darken the bottom edge. On the light gray stage, draw a shadow that fades with distance from the board.
- Combine the four sides into one mesh, adding one draw call. Draw the stage and shadow together in the final color pass. At midday, set skylight intensity to 1.35 and sunlight intensity to 5.4. Mix dark and light greens in the summer forest and darken it toward the underside of the canopy. Compare the corners, cross-sections, shadow, and ridge direction side by side with the reference image `v10.jpg`.

## Seamless map

**The 3D map renders Gwangju as one continuous map across region boundaries. It loads only terrain tiles around the camera's focus point, prefetches tiles in the direction of travel, and unloads tiles as they get farther away.** Tile data follows the [terrain data canonical spec](TERRAIN-DATA-CANON.en.md#terrain-tiles). The coordinate system of the region opened first (from `region` or `spot` in the URL) defines the scene origin. Each tile center is placed at its offset from that origin. Geometry within each tile uses 32-bit coordinates relative to its center, so traveling several km preserves precision. [Seamless map](../../game-map/src/world-real/tile-world.js) · [Tile index and coordinates](../../game-map/src/mapped/tile-index.js) · [Tile loading](../../game-map/src/mapped/load-tiles.js)

- **Loading range.** Load tiles within 820m of the focus point (at most 3×3) and within 820m of where the focus point is expected to be in 1.6 seconds at the camera's current velocity. [Distant terrain](TERRAIN-DATA-CANON.en.md#distant-terrain) fills in while tiles load or build. Load up to three tiles at a time. Unload tiles more than 1,500m from the focus point once they are also outside the loading range. Touch devices use the 820m range only when exploring from above, and unload tiles beyond 940m. At ground level they load tiles within 440m. In battle they load tiles within 440m and unload tiles beyond 560m. Without fog, the overhead view showed identical distant box buildings beyond 440m. [Distances](../../game-map/src/world-real/tile-stream.js)
- **High-resolution ground textures.** With a close-up camera or at more than 2× zoom, tiles within 200m of the viewpoint (at most four) use ground textures at twice the resolution (water, embankments, land cover, and contact at 1024×1024, paving, parcels, and alleys at 1024×1024, and road surfaces at 2048×2048). These four slots are also created when the map opens. Tile bytes are fetched again from the browser cache.
- **Slots.** When the map opens, it creates slots for 16 tiles. Each slot has three ground textures (water, embankments, land cover, and contact at 512×512, paving, parcels, and alleys at 512×512, and road surfaces at 1024×1024) and the ground and wet embankment materials that sample them. A new tile takes an empty slot. If all slots are occupied, it reuses the slot of the farthest tile outside the loading range. When a tile leaves a slot, the page releases the slot's three textures and ground buffers from GPU and page memory. A new tile already draws and uploads its own textures, so this adds no work. Texture and ground memory usage scales with the number of resident tiles. A high-resolution slot also releases its three textures when the tile gives them up. Until 2026-12-06, slots retained their textures and the ground mesh stayed attached to the departed tile's group, keeping the entire tile in page memory ([verification record](../evidence/verification.en.md#gpu-memory-breakdown-and-memory-after-moving-between-regions--2026-12-06)).
- **Build order.** Load layers one at a time (one stage per layer) and build terrain, roads, buildings, bridges, water, and trees that are visible from a distance. Within each category, build the tiles closest to the focus point first. Render first each frame, then build using the [same spare-time budget as when building the surroundings](#memory-and-stutter). Pause building while the camera descends. When the map opens, load and build only the tile at the focus point, render the first frame, then load the remaining tiles. Build the first tile in 12ms slices with 8ms pauses so the garbage collector can reclaim discarded memory.
- **Parts interrupted by a departing tile or an error.** Each tile keeps a list of the groups it is building until they join the scene. When the tile leaves, stop all of its unfinished work, return borrowed sign materials, textures, and arrays exactly once, and release the geometry and materials of the unjoined groups along with the tile. If a stage throws an error, leave out only that group and finish the tile with the rest. If the tile's data cannot be read, skip its remaining stages and let the distant terrain fill the area. If it is the tile where a battle starts, report the error instead of opening the battle. [Tile groups](../../game-map/src/world-real/tile-parts.js)
- **Close-up details.** For building trim, ground-floor shops, streetlights, traffic lights, crosswalk markings, walls, parked cars, curbs, and median barriers, which are visible only within 320m, split each tile into 16 squares of 240m and build only the squares within 330m of the viewpoint (the close-up camera position, or the focus point in overhead views zoomed beyond 2×). Assign each curb stone (3m) and barrier segment to the square containing its midpoint. Squares at the tile edge also handle features that extend beyond the tile. Build bus stops, the protagonist's front gate, parks, bridge nameplates, utility poles and wires, moving cars and people, and grass for the whole tile when it comes within 330m of the viewpoint. For people, each tile builds only the walking lines, and [one batch for the whole map](GRAPHICS-RENDERING-CANON.en.md#walking-people) draws them. Moving cars are visible and move only on tiles within 700m of the focus point. Draw high-resolution ground textures after all close-up details are built. Once one set finishes uploading, wait 0.5 seconds before drawing the next. Skip building close-up details and drawing high-resolution textures in overhead view. Unload distant squares when unloading their tile. After the first frame, wait until the camera has been stationary for 0.4 seconds, then build details only for tiles and squares in view (a box expanded by 30m on every side) and draw new high-resolution textures only for tiles in view. Tiles that leave the view retain their high-resolution textures. At ground level, build tiles behind the camera when it turns toward them. Draw high-resolution textures after 1.5 seconds with no build work, so they can reuse memory the garbage collector reclaimed from earlier stages.
- **GPU upload budget.** Upload up to 3MB of completed geometry and ground texture data to the GPU per frame. An individual upload larger than 3MB gets a frame to itself. Switch the ground to the high-resolution textures after all three have uploaded.
- **Worker thread.** The worker uses the downloaded tile bytes to generate ground textures, terrain and building shading, tree brightness, forest placement, the ground mesh, building walls, roofs and foundations, and road lanes. The page generates curbs and median barriers for each 240m square alongside the [close-up details](#seamless-map). After 1.5 seconds of inactivity, terminate the worker to release the memory used by the data it loaded. Create it again when the next tile arrives. Transfer the bytes to the worker so the page retains no copy. The worker transfers the generated arrays back, and the page attaches their buffers directly. The page copies the ground arrays into the slot's buffers and releases the list of arrays returned by the worker as soon as it creates the wall mesh. Until 2026-12-06, that list stayed with the tile's other functions for as long as the tile was loaded. In Chrome at ground level in Gyeongan Market, array storage was 75MB after garbage collection (50MB after releasing the list, with the same result in all three runs). Each slot holds one ground mesh and releases it when the tile leaves. Allocate a new buffer at 1.25× the size required by the next tile. The page builds building trim, ground-floor shops, water, trees, facilities, bus stops, parking, cars, and people. [Ground texture and geometry worker](../../game-map/src/world-real/plan-worker.js) · [Geometry generated by the worker](../../game-map/src/world-real/tile-shapes.js) · [Tile ground heights](../../game-map/src/world-real/tile-grounds.js)
- **Edges where tiles meet distant terrain.** Distant terrain uses a 75m elevation grid and sits 1.5m lower. Where it was below the edge of a built tile, the sky showed through as a white line (2026-12-06, views above Namhansanseong and Paldang). Each tile's ground mesh extends a 30m wall downward along its edges. The wall uses the normals and colors of the ground above it. Water extends an 8m curtain along edges clipped by the tile boundary. Once the neighboring tile is built, its ground and water cover the wall and curtain.
- **Tile model modules.** Load the models for the fortress village (`hanok.js`), Gonjiam Station, and Gonjiam Rock (`gonjiam.js`) only for tiles that need them. Load the modules before queuing the tile's stages because a later stage for the same tile can run while an earlier stage waits. Until 2026-12-06, the next stage could run with an empty module while the earlier stage waited, leaving four fortress gates, Hannamnu, and Gonjiam Rock missing from the seamless map. Gonjiam Rock is on a tile without the station, so the tile containing the rock's photo spot also loads the module. Load the hanok, Gonjiam, and Seoul landmark (`seoul-landmarks.js`) modules separately. Once the map opens, preload the modules that city uses: hanok and Gonjiam for Gwangju, hanok and landmarks for Seoul. If a module fails to load, try once more, then draw the buildings it covers as ordinary buildings. Try again when the next tile opens. [Model modules](../../game-map/src/world-real/tile-modules.js)
- **Seams.** Sample ground detail (dirt, gravel, grass, and paving patterns, plus vertex colors) in meters on the Gwangju grid so it lines up across tiles. Plant forest trees at 10.5m intervals on the Gwangju grid, using only the points inside each tile. Approaches to bridges on neighboring tiles rise to the same height.
- **River reflections.** Place one reflection plane at the river height below the focus point and render it once before drawing the scene. Rivers on all tiles sample that image. River elevations drop downstream across tiles, so the farther a river is from the focus point, the more the reflection plane and water surface can diverge. Divide rivers that sample the reflection (excluding streams) into 120m cells and render the reflection only when at least one cell is in the camera's view. Until 2026-12-06, the reflection rendered every frame whenever a river was nearby. At ground level at Gwangju Bus Terminal, with the river behind the camera, the unseen reflection accounted for a quarter of the draw calls (441 → 332) and 30% of the triangles (1.09 million → 770,000). [River water cells](../../game-map/src/world-real/water-cells.js)
- **Name at the focus point.** Every 0.5 seconds, update the region selector at the top with the neighborhood name at the camera's focus point. Show the region name within a region's bounds, the administrative neighborhood name within one of the city's administrative neighborhoods, and `광주시 밖` (Outside Gwangju) or `서울시 밖` (Outside Seoul) outside the city. The name goes in a hidden first option whose value is the selected region's ID. Dragging the map leaves the selected region, the URL's `region`, the place list, directions, and ambient audio unchanged (ambient audio reads the selector value). Opening the selector shows the region options, and selecting the current region again moves the camera back above it. The label reads the [tile neighborhoods](TERRAIN-DATA-CANON.en.md#terrain-tiles) file.
- **Selecting a region.** The region selector provides shortcuts that move the camera above a region. Seoul has two lists. The `주요 관광지` (major attractions, 8 places) and `구 단위` (by district, 25 districts in Korean alphabetical order) buttons under the title switch between them, and pressing one opens its list. The [district name list](../../game-map/geodata/cities/seoul/zone-names.json) determines which regions are districts. The map moves only when a region is selected. Selecting the current region again returns to it, and **Return to Overview** goes to the last selected region. Load only that region's place markers (manifest, elevation, and place layer). `?region=` and `?spot=&name=` open the map at the specified location. A `spot` outside the regions opens in the nearest region's coordinate system and descends to that point. Places, the player's location, and search destinations can appear anywhere the tiled map has coverage. The EPSG:5186 projection converts longitude and latitude to scene coordinates ([tile grid](../../game-map/src/mapped/tile-index.js)). Directions use the road network of the region opened first. No route is drawn to a featured place outside that region's box.
- **Opening a single region.** If `tiles=0` is set or the tile index fails to load, open a single region as before. The 2D map always renders one region.

## Regions

Region data is used for the 2D map, place markers, and the 3D map that opens a single region. The map is split into regions and downloads data only for the open region. Region data covers the bounds containing the course’s photo locations (`bbox` in `regions.json`) and an 800m buffer around them (`reachM`), using the same format for both. The buffer includes all ground and waterfront features, such as road surfaces, sidewalks, crosswalks, parking lots, revetments, and weirs. Streetlights, signs, traffic lights, and business names are visible only within 320m of the camera and are included only up to 330m beyond the bounds. All regions use the same shaders, so a browser that has opened one region can reuse them when it opens another. [Data collection](../../game-map/tools/geography/collect_region.py)

- **Load order.** Features within the bounds and a 60m buffer go in the region files (`public/data/<구역>`). The rest go in the buffer files (`public/rings/<구역>`). The terrain grid and place markers are in the region files. The map opens by rendering the region first, then downloads the buffer files. It uses the time left in each frame to build and add terrain, buildings, bridges, water, trees, and close-range fixtures, in that order. [Memory and stutter](#memory-and-stutter) The 2D map renders after both sets of files have arrived. [Scene loading](../../game-map/src/mapped/load-scene.js) · [Scene assembly](../../game-map/src/world-real/scene.js)
- **Compression.** The build puts a gzip-compressed copy next to each layer file. The map downloads and decompresses the copy, then checks the original file’s size and SHA-256. The download size is the same whether or not the server applies compression. [Build configuration](../../game-map/vite.config.js)
- **Size limit.** The compressed region and buffer files together stay within 1.9MB. Scripts and surface textures account for about 1MB of the 2.9MB total that a phone downloads. [Size check](../../game-map/src/regions.test.js)

The 3D map streams terrain tiles across Gwangju in a single coordinate system, with no region boundaries ([Continuous map](#seamless-map)). Region data is used for the 2D map, place markers, and 3D mode with `tiles=0`.

## Batches and levels

Batches and spans are the same on phones, tablets and desktops. Only touch devices (`matchMedia('(pointer: coarse)')`) skip narrow triangles; desktops send every triangle in a span. [Batches](../../game-map/src/world-real/part-spans.js) · [Test](../../game-map/src/part-spans.test.js)

- **Buildings that share a material become one mesh per tile.** The twelve window types share one material, with their pictures in one array texture.
- **Each mesh is divided into spans.** A span is one 64m cell, or one building of more than 4,000 triangles. Only spans in view are sent, in one `WEBGL_multi_draw` call.
- **A hit building clears only its own vertices.** Other buildings in the same mesh stay.

Batching was turned on for desktops on 2026-12-24. The same battle was measured for 20 seconds at a time in headless WebKit at 1920×1080 (pixel ratio 1), alternating twice between batched and unbatched builds. Draw time is the main-thread time spent drawing one frame.

| Per frame | Before, run 1 | Before, run 2 | After, run 1 | After, run 2 |
| --- | ---: | ---: | ---: | ---: |
| Average draw time | 6.12ms | 6.76ms | 4.21ms | 3.98ms |
| Average script time | 9.09ms | 10.02ms | 7.38ms | 6.89ms |
| Median draw calls | 1,034 | 1,047 | 501 | 510 |
| 95th percentile interval around enemy appearances | 22ms | 31ms | 20ms | 20ms |
| Frames over 33ms | 0 | 3 | 4 | 0 |

Five views from the same spot were compared with the unbatched build in headless Chrome at 1920×1080. Leaves and the radar panel differ even between runs of the same build. In the distant view without leaves, 0.055% of the pixels outside the radar panel differed, all of them speckle in the windows of distant buildings. Three buildings each were brought down on Eulji-ro and Gangnam-daero in WebKit at 1920×1080: only those buildings fell, and their neighbours looked the same as in the unbatched build.

In WebKit at the same size, the tank drove the operation route on Eulji-ro at 3x speed for 30 seconds at a time while new tiles arrived. In a first pair of runs, 12 frames exceeded 33ms before batching and 26 after. Four more runs, in the order before, after, after, before, did not repeat that.

| Driving | Before, run 1 | After, run 1 | After, run 2 | Before, run 2 |
| --- | ---: | ---: | ---: | ---: |
| Average script time | 8.92ms | 8.32ms | 6.97ms | 8.31ms |
| 95th percentile interval | 24ms | 24ms | 22ms | 23ms |
| 99th percentile interval | 28ms | 28ms | 26ms | 26ms |
| Frames over 33ms | 1 | 1 | 0 | 0 |
| Longest frame | 35ms | 55ms | 31ms | 32ms |

## Skip ground color work that never reaches the screen

On an iPhone Air, painting every material in the main pass one flat color takes a frame from 32.6 ms to 18.7 ms. Triangles and draw calls stay the same, so the difference is the color work done for each pixel. Painting only the ground flat saves 7.5 ms on Gangbyeonbuk-ro and 3.5 ms in Euljiro. The ground shader read textures about thirty times per pixel. These values come from brief alternation; over 80 continuous seconds the frame rate did not improve ([Phone speed changes already tried](#phone-speed-changes-already-tried)).

- **Read the road cover first.** Pixels fully covered by roadway skip the soil, grass, paving, and sidewalk colors. Pixels without grass skip its color, roughness, and normal. Pixels too far away to show blades skip the blades.
- **Read both plan maps only in the band where they blend.** Everywhere else, read one.
- **Use `textureGrad` inside branches.** Compute the distance between pixels once, outside the branch. The mip level of `texture2D` inside a branch is undefined.

[Ground shader](../../game-map/src/world-real/terrain-shader.js) · [Road surface colors](../../game-map/src/world-real/street-surface.js)

Both shaders were compiled ahead of time on the production build on an iPhone Air and alternated for fifteen rounds during battle. The median frame went from 43.1 ms to 41.2 ms. The difference within a round was 2.3 ms, and twelve rounds were faster. Before-and-after captures of Euljiro, Yeouido Park, Namsan, and the Hangang Park in WebKit at phone size differ in 0.006 to 0.019% of pixels.

Reading fewer textures on walls does not help. Skipping the finish hidden behind glass and the grime and grain that get multiplied by zero changes 74 of 2.2 million pixels, but over twelve alternating rounds of the Euljiro battle on an iPhone Air the difference within a round was 0.0 ms. The change was not kept.

## Dust overdraw

Battle dust, flames and smoke are drawn straight into the main picture. There is no cap on the area they cover and no one-third-size dust buffer. On 2026-12-24, ten buildings were brought down in succession under shellfire on Gangnam-daero, and dust shaded at most 3.48 times the screen area. Drawing it took 0.12 ms or less for up to 2.00 screens at phone size (1440×665) in WebKit on an M4 Pro, and 0.42 ms or less for up to 1.26 screens at desktop size (1920×1080, 4x MSAA) in Chrome. On desktop, reopening the main picture to blend in a small buffer costs 0.6–0.7 ms for the MSAA resolve alone. [Measurement](../../evidence/verification.md#2026-12-24-전투-먼지가-칠하는-비용)

## Hidden pool

The battle scene holds about 11,500 objects, and more than 10,000 of them are units, wreckage and rounds hidden in pools. World matrices are updated without descending into hidden objects. If a parent moved while an object was hidden, everything below it is updated when it appears again. [Code](../../game-map/src/battle/shown.js) · [Test](../../game-map/src/battle-shown.test.js)

Code that reads the `matrixWorld` of a hidden object calls `updateWorldMatrix(true, false)` first. The same applies to the hidden detail levels inside a visible unit.

- **Merged meshes.** A mesh merged from unit parts stores its vertices in the anchor's coordinates and never moves by itself. It does not compute its own matrix (`matrixAutoUpdate = false`) and takes the anchor's.
- **Parents of wall pieces.** A broken wall piece reads the world matrix of the floor that carries it. The matrices of the floor, building, battle group and scene are computed once per walk of the scene (`locate`). When every piece climbed to the top by itself, this made up about 2,450 of the 3,425 matrix computations in one Euljiro battle frame (2026-12-25, 60–64 s). Outside a walk the current position is always computed. [Test](../../game-map/src/battle-world-matrix.test.js)

While a frame is drawn, the battle group's children become a flat list of the visible meshes, lights and points. The list is built once just before drawing, and the `visible` flags and parents of battle objects do not change during drawing.

## Phone speed changes already tried

**Check this table for the same idea before building a new optimization.** Several changes cut draw calls or triangles without shortening the frame. Judge a change by frame time on the target device, alternating before and after. The [troubleshooting log](../../TROUBLESHOOTING.md) lists measurement mistakes.

- **The Galaxy S25 FE is limited by the CPU.** Its frame rate does not follow the picture scale at 1x, 1.5x, or 2x. Look for work done every frame that can be removed.
- **The iPhone Air is limited by geometry and pixels in the main pass together.** When hot, keeping every draw call but removing the triangles takes it from 29–35 to 60 frames per second. Drawing only the main pass gives 33 and 40; leaving out only the main pass gives 60. Removing triangles also removes the pixels they would have painted, so this result does not separate geometry from pixels. On a Mac, leaving everything out also saves 6.61 of 7.43 ms of GPU time. Leaving out the 70,000 to 80,000 triangles of the roofs, the shop trims or the building parts one at a time saves nothing on a Mac ([values from a Mac](#gpu-time-with-one-kind-removed-on-a-mac)).
  - **Leaving out more kinds step by step.** Without small objects the iPhone reaches 32 and 29 frames per second, without walls as well 34 and 34, without ground, roofs and roads 41 and 44, without the tank, enemies and effects 49 and 55, and with nothing left in the main pass 60 (2026-12-24, v1.0.58, on the way from Euljiro to Sinchon, two rounds). The baseline swung between 20 and 40, so differences within 5 frames are not judged.
  - **Triangles alone.** One material drew into a single point of the screen, which removes the pixels. Two million triangles took 25.2 ms and four million 38.0 ms, about 6.4 ms per million. The second round, run in reverse order, gave 16.6–17.1 ms throughout, locked to the display interval, so this is the value of one round. Five thousand separate draw calls stayed at 16.6–16.7 ms.
  - **Calculated share.** The main pass of a battle has about 770,000 triangles: 548,000 that could be counted and 226,000 whose arrays had been released from memory. At the rate above they take about 5 ms. The rate comes from a plain material and leaves out the vertex work of the real ones. A frame took 28–33 ms, so the colour work of the ground and the buildings comes first.

### Galaxy S25 FE

| Change | Work removed | Frame time | Decision |
| --- | --- | --- | --- |
| Skip hidden battle objects ([`a2a32e5e0`](https://github.com/gelb2/LocationQuest/commit/a2a32e5e0)) | About 2,300 objects visited per frame | 24.41 → 23.43 ms, difference 0.99±0.53 ms | Kept |
| Draw only felled trees in view ([`5d5dc1b54`](https://github.com/gelb2/LocationQuest/commit/5d5dc1b54)) | Felled-tree triangles 450,000 → 94,000 | Felled-tree share 4.6 → 2.5 ms | Kept |
| Draw moving unit shadows in one call ([`293f76a10`](https://github.com/gelb2/LocationQuest/commit/293f76a10)) | Shadow draw calls 97.8 → 16 | 22.9 → 24.0 ms | Reverted ([`e3afb24ab`](https://github.com/gelb2/LocationQuest/commit/e3afb24ab)) |
| Batch unit parts | Main-pass draw calls 369 → 327, counted on a Mac | Difference 0.10±0.69 ms (79 pairs) | Reverted ([`b55e360ee`](https://github.com/gelb2/LocationQuest/commit/b55e360ee)) |
| Upload shared values in one buffer ([`36858b35a`](https://github.com/gelb2/LocationQuest/commit/36858b35a)) | Uniform uploads 1,802 → 731 | 22.3 → 22.0 ms | Kept, but not a speed gain |
| Share materials between map tiles ([`dbc32d15f`](https://github.com/gelb2/LocationQuest/commit/dbc32d15f)) | Material switches 202 → 163 | CPU 28.4 → 27.9 ms | Kept, but not a speed gain |
| Skip matrices of the hidden pool ([`cb3d58af2`](https://github.com/gelb2/LocationQuest/commit/cb3d58af2)) | More than 10,000 objects | 41 frames per second before and after | Kept, but not a speed gain |
| Compare faded buildings by number instead of a texture ([`aa244e534`](https://github.com/gelb2/LocationQuest/commit/aa244e534)) | One texture read per vertex | Paused battle 25.8 → 17.0 ms; moving battle 45.8 and 40.6 → 44.4 and 41.2 frames per second | Kept, but not a speed gain |
| Merge small map-tile draw calls | About 15 worth merging | A 0.5 ms share | Not built |
| Cut back faces and distant-roof triangles (`perf/phone-triangles-1224`) | One distant tiled roof 190 → 38 in Euljiro; Hongdae walls 46,100 → 32,200 | 30.4 → 27.5 frames per second | Not merged; not measured on an iPhone |
| Draw unit shadows with simpler models (`perf/unit-shadows-1224`) | Shadow triangles per ground unit 6,000–8,000 → 2,400–3,500 | Not measured | Not merged |

Values measured by hiding all battle text and buttons, or by hiding the gun camera panel, are not used. The hiding rule in the surviving measuring tool also hid the game canvas, and it shrank the gun camera panel to zero, which removed its 3D picture. When measuring again, keep the layout and skip only the painting (`visibility: hidden`), and check that the game canvas is still composited while the text is hidden.

On 2026-12-24, from 23:46 to 23:50, each element was hidden on its own on the Galaxy for ten rounds, twice (v1.0.59). Each round shuffled the order and measured 0.8 seconds apiece. The unchanged frame took 29.8 ms and 27.0 ms. Values are the difference from the unchanged frame with its standard error; negative is faster.

| Hidden | First run (ms) | Second run (ms) |
| --- | --- | --- |
| Log | -1.1±0.6 | -1.4±1.1 |
| Ticker | +1.1±0.8 | +1.1±1.0 |
| Minimap | +0.2±1.5 | +0.5±1.1 |
| Bottom status text | +0.6±1.2 | +0.2±0.8 |
| Pause and archive buttons | +1.2±1.2 | -0.1±1.0 |
| Breach buttons | +3.0±1.3 | +0.4±0.7 |
| Touch controls | +0.1±1.2 | -0.8±0.6 |
| Clock and music | +0.2±0.6 | +0.3±0.9 |
| Mode buttons | +3.6±1.0 | +2.1±3.0 |

The log is the only single element whose saving exceeded its standard error in both runs. No saving was confirmed for the others.

### GPU time with one kind removed, on a Mac

2026-12-25, develop `63a303fd1`, headless Chrome on a Mac. One moment 60 seconds into the Euljiro battle was drawn again and again at 1434×564, alternating the full frame with a frame that leaves one kind out, 111 rounds. The full frame takes 5.60 ms of CPU and 7.43 ms of GPU. Brackets hold the 95% interval.

| Left out | GPU time saved | CPU time saved |
| --- | --- | --- |
| Everything | 6.61 ms (6.29–7.06) | 3.10 ms |
| Building batches split per tile (walls, parts, roofs, shops) | 2.48 ms (2.20–2.96) | 0.30 ms |
| Unnamed map objects, ground included | 1.74 ms (1.30–2.24) | 0.30 ms |
| Battle batches (rounds, debris, flames) | 1.02 ms (0.72–1.32) | 0.30 ms |
| Unit bodies | 0.88 ms (0.58–1.20) | 0.30 ms |
| Street objects | 0.38 ms (-0.02–0.55) | 0.40 ms |
| Unit shadows | 0.19 ms (-0.41–0.43) | 0.20 ms |
| All shadows | 0.07 ms (-0.48–0.65) | 0.50 ms |
| Control, nothing left out | 0.11 ms (-0.28–0.37) | -0.20 ms |

Two of the kinds were split further in the same scene over 169 rounds. The full frame takes 7.50 ms of GPU, and the control with nothing left out gave 0.33 ms (-0.03–0.58).

| Left out | GPU time saved | Draw calls | Triangles |
| --- | --- | --- | --- |
| All building batches | 2.02 ms (1.90–2.15) | 42 | 285,000 |
| Ground | 1.86 ms (1.65–1.93) | 4 | 26,000 |
| Walls | 0.27 ms (0.13–0.41) | 5 | 16,000 |
| Unnamed objects other than ground and sky | 0.26 ms (0.08–0.39) | 62 | 36,000 |
| Sky | 0.17 ms (0.05–0.27) | 1 | 1,000 |
| Building parts | 0.15 ms (-0.06–0.37) | 4 | 80,000 |
| Factory walls | -0.01 ms (-0.25–0.14) | 4 | 28,000 |
| Roof skyline and tiles | -0.12 ms (-0.23–0.03) | 11 | 74,000 |
| Shop trims | -0.34 ms (-0.51–-0.26) | 6 | 71,000 |

- Almost all the time of the unnamed map objects is the ground.
- Leaving out one kind of building part paints what stood behind it instead. The single values do not add up to the value of the whole batch.
- Drawing unit shadows from simpler models (`perf/unit-shadows-1224`) is not adopted. Removing those shadows entirely does not save 1 ms.
- Drawing objects in shader order is not adopted either. GPU time rose by 1.84 ms (1.19–2.57).
- **Drawing the ground after the other opaque surfaces is not adopted either.** At batch 7 commit `e674a8a48`, alternating both orders on a frame frozen 12 seconds into battle saves 0.59 ms (0.53–0.65) of 5.66 ms of GPU time in Euljiro and 0.48 ms (0.41–0.54) of 6.87 ms in Yeouido. An earlier run at `63a303fd1`, 60 seconds into battle, saved 1.35 ms. The cause of the difference was not isolated.
  - At equal depth, the surface drawn last is the one that shows. Changing the order therefore changes the color of pixels where a kerb and the ground overlap.
  - None of the three methods kept the picture identical. Out of 0.8–0.97 million pixels, up to 49 differ when the ground loses at equal depth (`f1e34e0eb`: ground `renderOrder` 0.5 with `LessDepth`), up to 55 when only the ground moves back with its depth test unchanged, and up to 13 when the kerbs also move behind the ground (0.6 with `LessDepth`). The branch was deleted.

#### Ground color blending

2026-12-25, batch 7 commit `e674a8a48`, headless Chrome on a Mac. Two moments of the Euljiro battle were drawn again and again at 1434×564. The 3D scene takes 8.14 ms of GPU time at 60 seconds and 6.82 ms at 64 seconds. The frames alternated for 170 rounds at 60 seconds and 166 rounds at 64 seconds. Values are the GPU time saved in ms; brackets hold the 95% interval.

| Left out | 60 seconds | 64 seconds |
| --- | --- | --- |
| The ground | 1.67 (1.05–1.94) | 1.43 (1.16–1.73) |
| All color blending | 1.25 (1.00–1.62) | 1.11 (0.94–1.36) |
| Painting grass | 0.36 (0.15–0.89) | 0.48 (0.27–0.72) |
| The three stain pictures | 0.37 (0.03–0.70) | 0.31 (-0.02–0.60) |
| The ground photo | 0.18 (-0.19–0.59) | 0.10 (-0.10–0.36) |
| Road surface grain | 0.14 (-0.16–0.57) | 0.10 (-0.07–0.35) |
| The blurred street plan | 0.09 (-0.15–0.56) | 0.08 (-0.19–0.26) |
| The blurred street plan, only off the streets | 0.02 (-0.22–0.34) | -0.02 (-0.26–0.26) |
| The terrain relief picture | -0.04 (-0.30–0.28) | -0.04 (-0.31–0.06) |
| Control, nothing left out | -0.19 (-0.46–0.15) | -0.17 (-0.45–0.11) |

- **Color blending is not reduced further.** A change that keeps the picture identical must save at least 0.3 ms at the lower end of the 95% interval. Reading the blurred street plan only where it is used saved 0.02 ms and -0.02 ms. The cost is spread over many pictures, and leaving out the grass or the stains changes the picture.
- In another battle scene at `63a303fd1`, color blending took 1.88 ms and 1.84 ms. The build and the scene differ, so those values are not compared directly with the ones above.

### iPhone Air

| Change | Frame time | Picture | Decision |
| --- | --- | --- | --- |
| Turn off MSAA on phones and tablets | 25 → 22 ms | The screen shader smooths edges | Kept |
| Also drop normal maps | 22 → 16.8 ms (with MSAA off) | Surface relief disappears | Rejected for quality |
| Remove `discard` from every material | 32.6 → 29.2 ms | Buildings in front of the tank no longer clear | Used only for buildings outside the fading area ([`1fd5591c1`](https://github.com/gelb2/LocationQuest/commit/1fd5591c1)) |
| Draw `discard` materials last ([`fd01737de`](https://github.com/gelb2/LocationQuest/commit/fd01737de)) | 30.1, 31.9, 33.2 → 30.5, 30.9, 41.1 ms | Same | Reverted ([`320fd900a`](https://github.com/gelb2/LocationQuest/commit/320fd900a)) |
| Skip ground color that never reaches the screen ([`d528cf620`](https://github.com/gelb2/LocationQuest/commit/d528cf620)) | 43.1 → 41.2 ms, 2.3 ms within a round | 0.006–0.019% of pixels differ | Kept |
| Skip wall finish behind glass and grime | Difference 0.0 ms | 74 of 2.2 million pixels differ | Not added |
| Turn off the five point lights | 1.0 ms | Muzzle flashes no longer light their surroundings | Only lights that are off or out of range are skipped |
| Shade distant pixels, walls, and ground with shorter formulas (`perf/far-paint-1224`) | Not measured | Fine patterns past 60 m become an average color | Not merged |

Painting the whole main pass one flat color gave different answers depending on how long it was measured. Alternating briefly took 32.6 ms to 18.7 ms. After a 40-second rest and 80 seconds of continuous drawing, the last 50 seconds ran at about 23 frames per second, against 25–29 in two unchanged runs. Painting only pixels past 60 m gave 22–24. The baseline drifts, so differences within 5 frames per second are not judged. There is no evidence yet that cutting color work alone speeds up a hot iPhone.

### Not tried yet

Changes that alter the picture are marked. Read counts come from the code.

1. **A twin ground material without its two `discard` commands.** The ground covers much of the screen and drops pixels outside its plan map and over water. Ground with no water inside its tile looks the same without them. [Ground shader](../../game-map/src/world-real/terrain-shader.js)
2. **Combine the glow in a small picture first.** The final screen shader reads textures 31 times per pixel, and 16 of those are glow. Combining the four levels in a quarter-width, quarter-height picture leaves 4. Glow edges change slightly. [Screen shader](../../game-map/src/world-real/film.js)
3. **Lower shader precision.** Every material computes at `highp`. Using `mediump` for color and roughness changes the last digits of the color.
4. **Measure the main-pass triangle cut on an iPhone.** `perf/phone-triangles-1224` exists but was measured only on the Galaxy. Distant roof shapes change.
5. **Read the shadow map fewer times.** It is read 4 times now. One read leaves visible steps on shadow edges.

## Shadows

Sunlight shadows use a single depth map from one directional light. [Lighting](../../game-map/src/world-real/lighting.js) · [Shadow filtering](../../game-map/src/world-real/shadow-filter.js)

| Item | Value |
| --- | --- |
| Shadow map | 2,048² (16-bit depth, 8MB). It has no color texture ([depth-only target](../../game-map/src/world-real/depth-target.js)). 1,024² at step 6 of [Reducing graphics quality](#reducing-graphics-quality) |
| Filtering | 3×3 quadratic B-spline-weighted PCF. The weights of three texels are split into two pairs so 4 hardware comparison filter taps produce the weighted sum of nine texels. This uses 1 fewer tap than the three.js default (5 Vogel disk taps + per-pixel rotation noise) and produces no noise pattern |
| Slope correction | Screen-space derivatives (dFdx·dFdy) give the shadow depth slope of the receiving surface, which is used to offset the comparison depth at each tap. The offset is clamped to ±0.0015 of the depth range (about 1.5m for a typical shadow range). The existing `bias` and `normalBias` stay the same |
| When the map is redrawn | When the ground visible to the camera shifts by more than 12% of the shadow coverage, when the coverage size changes, or when another light or shot moves the sun more than 0.125°. A change in light color alone does not trigger a redraw |
| While time runs | Every time the sun moves 0.125° (30 seconds of clock time) a new shadow map is drawn aside. Its 2×2 squares are drawn one every two frames and swapped in whole after 8 frames. The shadow camera's coverage and `bias` change at the same moment, so the tank shadows added meanwhile line up with the map in use. After a late frame, or one whose work passed 9ms, it rests up to seven times. If meanwhile the camera moves more than 12% of the shadow coverage or a new object appears, the partial map is dropped and drawn at once. A map entered by descending from flight draws these in four squares too: outside the coverage it starts the new area over in squares, and a new object is taken in after the map being drawn is finished. During flight it is one square every frame. One 2,048² depth map (12MB) and one 1,024² map (3MB) are created the first time squares are used |

For each pixel that receives shadows, hardware comparison samples drop from 5 → 4, and the shader adds 2 derivative operations and about 20 multiplications. Each shadow redraw renders the shadow casters within the shadow coverage one additional time. When the map follows the current time, the sun has it draw four squares a minute. Previously, the map redrew shadows whenever a time button or a viewpoint change reapplied the lighting. Now, a lighting update triggers a redraw only when the sun has moved more than 0.125°. Draw calls, triangle counts, and memory use stay the same. Frame measurements will be taken together after 2026-12-15 00:50.

## Tree counts and rendering cost

Forest trees are planted on a 7m grid ([Forest tree species](TERRAIN-DATA-CANON.en.md#forest-tree-species)). In a 2km square centered on N Seoul Tower, the forest tree count rose from 14,546 to 31,653 (2026-12-13, counted on the same tile data with the old and new placement code, excluding street trees and including the 8m clearance around forest paths). The species counts are 14,293 oaks, 6,571 black locusts, 4,104 pines, 3,740 maples, and 2,945 cherry trees.

- **Distant trees.** Each tile uses one instanced mesh, so the draw call count stays the same (1 main pass and 1 shadow pass per tile). Each tree uses 2 triangles and 80 bytes of instance data (64 for the matrix, 12 for color, and 4 for species). In the square above, instance data rose from 1.16 → 2.53MB, and the triangle count with all trees visible rose from 29,000 → 63,000 (with the same number again in the shadow pass).
- **Distant tree textures.** The texture grew from 768×576 (about 2.4MB with mipmaps) to 1024×2304 (about 12.6MB with mipmaps). The temporary multisample target used during baking covers only one species strip (1024×384).
- **Nearby trees.** Each species uses two instanced meshes, one for trunks and one for foliage. Draw calls rose from 8 → 12 (with the same number again in the shadow pass). Each tree model uses about 300~390 triangles. In the final 3m before the 82m cutoff, screen-space dithering blends the model and its billboard (the 14m transition band was shortened because it showed a dot pattern in test renders). When the tank moves and the nearby trees are chosen again, only the part of the buffer that will be drawn is uploaded. The distant trees' buffer is uploaded only when their hand-over share changes. [Test](../../game-map/src/tree-upload.test.js)
- **Seasonal particles.** One batch of up to 648 points, with 1 draw call (only at close camera range in spring, fall, and winter).
- **Changing seasons.** Only uniforms change. When entering or leaving winter, the map rebakes the distant tree texture once and redraws the shadow map once.

## Fences and retaining walls

One Seoul tile holds about 21km of fences and 8.4km of retaining walls (average of the 25 Cheongnyangni tiles; a built-up Gwangju tile has 4.1km in total). The previous method expanded two boxes into vertices for every 4m piece and averaged 200,000 triangles per Cheongnyangni tile. The map now stretches instances of a single wall model, 1m long and 1m high. Fences, retaining walls, and the walls between lanes share one material. The instance sets the color, and the color determines the roughness. The vertex shader adjusts the 9cm coping thickness and the 5m scale of the concrete pattern to the length and height. The top of the wall body under the coping is omitted. Medians and barriers recorded in the middle of a roadway are 0.82m concrete walls in the same mesh. Fences in Seoul slope with the ground height at both ends of each piece, so their top edges connect on hillsides. Pieces on one straight line where the ground is even to within 3cm become a single instance of up to 30m, which removes the touching side faces. Fences in Gwangju stand level, piece by piece.

| Average of tiles with at least 300 buildings (maximum) | Draw calls | Triangles | Vertex and instance memory |
| --- | --- | --- | --- |
| 25 Cheongnyangni tiles, before | 222(265) | 201,602(303,520) | 16.93MB(25.50MB) |
| 25 Cheongnyangni tiles, after | 1(1) | 87,702(155,070) | 0.37MB(0.66MB) |
| 65 Gwangju tiles, before | 60(148) | 26,702(109,300) | 2.24MB(9.18MB) |
| 65 Gwangju tiles, after | 1(1) | 24,032(98,370) | 0.10MB(0.42MB) |

Draw calls are for the main picture, and the shadow pass adds the same number. Build a tile's fences all at once when the camera comes within 330m of the tile, and draw only those within 320m of the camera. The table counts whole tiles with the functions of the [draw cost tool](../../game-map/tools/factory/draw/measure.mjs) on 2026-12-19. The draw calls before the change count the two materials of each 240m square divided into 120m cells. [Fences](../../game-map/src/world-real/street-walls.js) · [Test](../../game-map/src/street-draw.test.js)

### Cost of rail tracks and stairs

In the same 25 tiles, rail tracks average 33,699 triangles and 0.30MB per tile. The largest, the Mangu Station tile, has 208,435 triangles and 2.12MB. These values come from placing eight parallel sleepers as one model, widening the ballast grid to 3m, and storing normals and colors in 4 bytes per vertex. Before the reduction, the Mangu Station tile had 237,709 triangles and 5.15MB. Stairs, slopes, and tunnels average 11,293 triangles and 0.85MB, with a maximum of 43,087 triangles and 3.80MB. [Rail tracks](../../game-map/src/world-real/street-rails.js) · [Compact vertex format](../../game-map/src/world-real/small-attributes.js)

## Reducing graphics quality

Map battles have no quality reduction steps. Exploration reduces effects only, in the order listed under [Slow devices](#slow-devices).

In Namsan and Jongno, if a model module fails to load or a model generation step fails, the map does not substitute generic buildings. If the failure occurs while opening the map, it displays an error and a button to reopen it. If a new tile fails after the map has opened, the user can close and reopen the affected view.

### Resolution

Each device has one fixed resolution, and the map does not change it during play. Exploration and battle use the same value. The map keeps its speed by drawing less. On 2026-12-23 the user removed automatic adjustment and had iPhone and Galaxy match the iPad's image quality.

iPhone, Galaxy, and iPad fit within 1,440 pixels on the long side and 1,040 pixels on the short side. Desktop fits within 1,920 pixels on the long side and 1,080 pixels on the short side. The map never renders more densely than the device pixel ratio. Buttons and text use the full resolution of the device screen. [Resolution calculation](../../game-map/src/world-real/draw-ratio.js)

| Screen | Screen points | Rendering resolution |
| --- | --- | --- |
| iPad Air 13, full screen | 1366×1024 | 1387×1040 |
| iPhone Air, Home Screen app | 912×420 | 1440×663 |
| Galaxy S25 FE, Chrome | 755×297 | 1440×566 |
| MacBook | 1512×860 | 1898×1080 |
| Desktop | 1920×1080 | 1920×1080 |

### Parts thinner than a pixel

Phones and tablets sample each pixel once. A part thinner than a pixel is drawn only where it crosses the middle of one, so it breaks into white dots. A parapet cap (0.22 m wide) and a lane line (0.13 to 0.2 m wide) are thinner than a pixel from a few hundred meters away. These devices follow the rules below.

- A part thinner than a pixel on the screen is widened to one pixel, and blended with the color behind it by the same factor. A line half a pixel wide becomes a half-transparent line one pixel wide.
- The rule covers lane lines, stop lines, crosswalks, speed humps, parking lines, viaduct lanes, and the parts on roofs and walls: parapets, air conditioner units, window frames, ribbon window sills, pipes and the rest.
- The coping on a parapet (0.3 m wide, 6 cm thick) and the eave edge of a pitched roof (0.48 m wide, 18 cm thick) keep the direction to widen in the fourth byte of their vertex color, so the vertex data does not grow.
- Where a part covers more than a pixel, its shape and color stay as they are.
- Draw calls and screen memory do not grow. These parts are drawn last among the opaque ones, so the order of transparent parts is not sorted again.
- Shadows keep the original width. Desktops sample each pixel four times and do not use this rule.

[Implementation](../../game-map/src/world-real/thin-parts.js) · [Test](../../game-map/src/thin-parts.test.js)

### Slow devices

If the median interval between screen updates over 36 frames exceeds 18.4ms (1.1 times 16.7ms) during exploration, the map reduces effects one step at a time in the order below. After each step, it measures another 36 frames and moves to the next step if the frame rate is still too low. [Effect adjustment code](../../game-map/src/world-real/frame-budget.js)

1. Render the river's mirror reflections once every three frames.
2. Turn off reflections on wet roads.
3. Compute fog and shade at one-third resolution in each dimension and with half as many steps. The initial setting is half resolution.
4. Turn off multisampling and smooth edges in the final pass.
5. Reduce the shadow map from 2,048 to 1,024.

Late frames while a battle is being prepared are not counted. Entering a battle takes every reduction back, and returning to exploration applies them again.

### Picture sizes per device class

There are three classes: desktop, tablet, and phone. [One file](../../game-map/src/world-real/picture-size.js) sets the class and the size of every picture. Compression comes after the size: a picture that is compressed but has the same pixels has not been split by class. Desktop pictures keep their original sizes.

| Picture (pixels per side) | Phone | Tablet | Desktop |
| --- | ---: | ---: | ---: |
| Tank armor (color, normal, roughness, metal) | 256 | 384 | 512 |
| Tank tracks | 128 | 192 | 256 |
| Facade and window color | 256 | 384 | 512 |
| Window roughness and light | 128 | 192 | 256 |
| 24 building finishes | 256 | 384 | 512 |
| Fortress stone | 512 | 768 | 1024 |
| Wreckage of destroyed enemies | 256 | 384 | 512 |
| Enemy unit color / surface | 448 / 128 | 608 / 192 | 1120 / 320 |
| Tires of enemy armored vehicles | 128 | 192 | 256 |
| Red lens / halo of the tank | 128 / 64 | 192 / 96 | 256 / 128 |
| Lettering on the escort drop crate | 256 | 384 | 512 |
| Ground and concrete photo / grass photo | 384 / 256 | 576 / 384 | 768 / 512 |
| Distant ground | 1024 | 1536 | 2048 |
| One road letter (256 cells) | 64 | 96 | 128 |
| One shop sign | 88×16 | 132×24 | 176×32 |
| One projecting sign | 20×102 | 30×153 | 40×204 |
| Leaves of one branch | 128 | 192 | 256 |
| One distant tree (144 cells) | 80 | 104 | 128 |
| One dust or smoke frame (8 frames), wall cracks | 128 | 192 | 256 |
| One ground billboard | 384×192 | 576×288 | 768×384 |

- Tank and wreckage pictures are drawn at the original size and then [reduced](../../game-map/src/pictures/fitted.js), so rivets and seams stay in place on every class.
- For ground, concrete, and grass photos and the distant ground, the [build](../../game-map/tools/pack-pictures.mjs) makes one file per class, and a device downloads only its own. Photos are packed as [ETC](../../game-map/src/pictures/etc.js); desktops keep the original file. The distant ground is 0.42MB on phones, 0.80MB on tablets, and 1.09MB on desktops.
- A worker cannot tell the device class. The page sends the size in a message.
- Noise pictures of 128² or smaller (flames, fine ground grain) are the same on every class. Reducing them erases the fine grain, and each one takes 0.09MB.

## Memory and stutter

**Targets for iPhone-profile WebKit and Chrome mobile conditions are peak memory of 750MB or less for the tab process (WebContent) with the map open, and JavaScript memory of 300MB or less, respectively. The p95 frame interval stays at or below 16.7ms even while the buffer is being built.** iPhone Safari terminates the tab process and reloads the page when the process uses too much memory. There is no published fixed limit. A reply in a WebKit bug report said embedded devices cannot use more than 1.5GB. The target is half that amount. [WebKit bug 227625](https://bugs.webkit.org/show_bug.cgi?id=227625)

- **Open the map canvas opaque.** three.js 0.187 opens the WebGL context with `alpha: true` even when the renderer is created with `alpha: false`. With a transparent canvas the browser fills the screen with the page background every frame and then blends the canvas over all of it. On a page that imitates the layout, Chrome composites 2.003 screens with a transparent canvas and 1.003 screens with an opaque one (2026-12-25). An opaque canvas turns black when it is cleared, so after the screen size changes the canvas is resized just before the next picture is drawn. [Opening the context](../../game-map/src/webgl-resources.js) · [Resizing](../../game-map/src/world-real/map/picture.js) · [Test](../../game-map/src/map-picture-size.test.js)
- **Every device prepares the battle while the home screen loads.** Unit models, sound effects, shaders, the map tiles at the starting point, the [high-resolution ground textures](#seamless-map) around it and the first 2.5 tiles of road are built before the menu opens. Pressing `ARGOS 투입` (Deploy ARGOS) and `출발하기` (Depart) after that shows no loading cover and downloads no new file. The home flight keeps fetching the next tiles in the background, but it does not close the tiles at the starting point or on the road ahead. Choosing another starting point prepares the tiles there. An explore map opened directly from an address has no prepared battle, so the first deployment builds it behind the loading cover. The [launch check](../../verification/check-launch-ready.mjs) covers phone and desktop screens.
- **Draw a sample bridge and the wet-road reflection once while loading.** The rails, supports and contact shading of a bridge over water are first used when a tile with a bridge appears. If the starting point has none, five shaders were built during the battle (Euljiro 3-ga, headless WebKit, 2026-12-25). A map opened directly by its address did not use the wet-road reflection shader until the road got wet, so changing the time from 14:00 to 7:00 built it then. Two sample construction sites and two sample tunnels prepare the site debris, the stone and glass of tunnel portals and the bare earth over a tunnel in the same way. Without them, three shaders were built within 20 seconds of the battle opening (headless Chrome, 2026-12-25, five battles opened without a set place). The group also holds a river, a brook, the foam and stones of a bank, the glints of windows and railings, one railway track and a loose piece of railing. Without them, six shaders were built after moving from Euljiro 3-ga to Seongsu-dong, and three more after moving on to the river at Banpo (headless WebKit at phone size, 2026-12-25, one run). The samples stay hidden until the map closes. [Street rehearsal](../../game-map/src/world-real/street-rehearsal.js) · [Film](../../game-map/src/world-real/film.js)
- **Do not build shaders for props whose model does not exist yet.** Bus stops get their model only when they come within range. Until then the mesh has no positions or normals, and building its shader produces one that is never used. Loading draws the first triangle of the real model instead. The step that builds the whole scene and the step that builds new tiles during a battle both skip these props. [Program readiness](../../game-map/src/world-real/program-ready.js)
- **Choose the shadow shader again for every object while loading.** three.js uses one shadow material for all objects. It keeps the previous object's shader even when the side that casts the shadow or the texture differs, and chooses again only when single meshes and instanced meshes alternate. The drawing order could therefore need a combination that loading had not produced, and one was built during a battle: the front-face shadow of building walls (headless Chrome, Euljiro 3-ga at 14:00, 2026-12-25). [Program readiness](../../game-map/src/world-real/program-ready.js)
- **Keep every shader built while loading until the map closes.** three.js deletes a shader together with the last material that uses it. Closing a tile deletes the materials only that tile used, so the shader had to be built again during a battle when the tile came back. In Euljiro 3-ga the two shaders of N Seoul Tower were deleted within 20 seconds of the battle opening (headless WebKit at phone size, 2026-12-25, four runs out of four). One material without a texture now counts as a user of every shader built while loading. The materials, textures and arrays of closed tiles are not kept. Each kind of shader is counted once, so repeated battles do not add more. This alone does not keep the shaders whose source we write ourselves, such as the water, the foam and the glints. three.js numbers each source and drops the number together with the last material that uses it. The same source in the next tile then gets a new number and is built again. Each such shader used by tiles therefore has one sample in the hidden group drawn while loading, which keeps the source until the map closes. [Program readiness](../../game-map/src/world-real/program-ready.js)
- **Discard copies after GPU upload.** The page drops its copies of vertex arrays for static meshes and of plan-view, sign, and tree textures as soon as they are uploaded to the GPU. It computes the bounds used for view culling first. It keeps the instance matrices for moving cars, people, and trees. [Discarding copies](../../game-map/src/webgl-resources.js) · [three.js onUpload](https://threejs.org/docs/pages/BufferAttribute.html)
- **Build geometry directly in 32-bit arrays.** The map fills vertex, normal, and bounds data for buildings and details in one pass to avoid large copies when creating meshes. It does not keep a vertex lookup table. The completed arrays are trimmed to the length used. When splitting small details into 120m cells, it counts the triangles in each cell first and writes directly into an index array of that size. Building trim and ground-floor storefront outlines that do not sample textures omit texture coordinates (vertex data at ground level in Gyeongan Market fell from 155 → 143MB). [Geometry batches](../../game-map/src/world-real/geometry.js)
- **Upload photo-based materials in GPU-compressed formats.** The [material generation tool](../../game-map/tools/build_surfaces.py) compresses 12 photo-based ground, wall, grass, and metal textures (768² or 512², including mipmaps) with Basis Universal ETC1S (quality 255) and transcodes them to ETC2 and BC1 KTX files. The map downloads ETC2 if `WEBGL_compressed_texture_etc` is available, or BC1 if `WEBGL_compressed_texture_s3tc` and `_s3tc_srgb` are available. If neither format is supported, it uses WebP as before. Resolution and mipmaps stay the same. The browser does not transcode Basis because the map page’s security policy (`script-src 'self'`, `worker-src 'self'`) blocks KTX2Loader’s WebAssembly and blob workers. On 2026-12-06, with the iPhone 15 profile in WebKit at ground level in Gyeongan Market, uploaded GPU textures went from 289.7 → 273.1MB. The median peak GPU-process RSS went from 574 → 562MB across 14 runs per version, alternating with develop. The gameplay image was visually indistinguishable from the original (mean pixel difference of 0.26~1.10 for the same views, for both ETC2 and BC1). Median peak tab memory went from 757.5 → 754.5MB, and the number of runs over 750MB went from 9 → 8. Both changes were within measurement variability. The initial download for photo-based materials went from 147KB → 727KB (ETC2, gzip). [Photo-based materials](../../game-map/src/surfaces.js) · [Measurements](../evidence/verification.en.md#gpu-compression-for-photo-textures-and-the-high-detail-plan-view-and-memory-for-wall-mounted-details--2026-12-06)
- **Keep high-resolution plan-view textures uncompressed.** The map draws these textures from data, so prebaking them would require files for every tile. The three high-resolution plan-view textures for the Gyeongan Market tile (13_17) totaled 411KB with ETC1S (PSNR 26~31dB, maximum single-channel error of 197~255) and 1.22MB with UASTC. The Opo tile totaled 350KB and 1.08MB, respectively. Across 556 tiles, these would add 195~228MB and 600~680MB, exceeding the 300MB deployment cap (the current size is 217MB). ETC1S also mixes channels that encode distinct values in the same cell, such as water, embankments, land cover, and contact. For the same reason, browser-side compression formats that share endpoints across channels in a 4×4 block are unsuitable. Splitting the channels into groups of one or two would raise the number of textures sampled by the terrain shader from 6 to 12, running into the mobile limit of 16. The map allocates GPU textures once per cell and reuses them, and the page releases its copies after upload. A version that uploaded rows in 2MB batches was dropped because median peak tab memory rose from 759 → 776MB and GPU-process memory rose from 574 → 593MB.
- **WebKit on this Mac stores textures and buffers in the GPU process.** Most tab (WebContent) RSS comes from WebKit Malloc (526MB resident at 12 seconds, including 270MB dirty) and the JavaScript heap (151MB). As a result, reducing texture memory does not reduce tab RSS by the same amount. Uploading one high-resolution plan-view texture added 29.3MB of texture memory, 42MB to the GPU process, and 22MB to the tab (one measurement). At ground level in Gyeongan Market, when peak RSS was 730~750MB, the median peak tab phys_footprint used by the iPhone’s memory limit (the lifetime peak reported by `footprint`) was 440~450MB (2026-12-06, 21 runs each). [Measurements](../evidence/verification.en.md#gpu-compression-for-photo-textures-and-the-high-detail-plan-view-and-memory-for-wall-mounted-details--2026-12-06)
- **Size the sign texture to the number of business name rows.** The height now fits the rows in use. The old texture had a fixed size of 4,096×2,048. Text size stays the same. [Ground-floor storefronts](../../game-map/src/world-real/ground-floor.js)
- **Draw plan-view textures in a worker.** The worker uses the raw region data bytes to draw the plan-view textures sampled by the terrain (water, embankments, land cover, and contact; paving, parcels, and alleys; road surfaces). It returns the textures along with the forest positions. The page builds the scene in the meantime. Safari 16.4 and later support 2D OffscreenCanvas in workers. Browsers without this support draw the textures on the page. [Plan-view worker](../../game-map/src/world-real/plan-worker.js) · [Plan-view textures](../../game-map/src/world-real/plan-textures.js) · [web.dev OffscreenCanvas](https://web.dev/articles/offscreen-canvas) · [caniuse](https://caniuse.com/mdn-api_offscreencanvasrenderingcontext2d)
- **Build the surroundings with the time left in each frame.** Split geometry generation into units of work, one building, one water surface, or one terrain row at a time. Render first in each frame, then keep building for up to 16.7ms minus the time reserved for the browser. Start with a 9ms browser reserve. Add 1.5ms when a frame runs late (up to 12ms) and subtract 0.5ms after 60 consecutive on-time frames (down to 9ms). In the version where the browser reserve could drop to 3ms, the garbage collector could not keep up with the memory discarded during generation. For details visible only up close, finish one batch and pause for the rest of the frame. [Measurements](../evidence/verification.en.md#gyeongan-market-street-level-memory-neighborhood-boundaries-and-visual-quality-comparison--2026-12-06) Pause generation while the camera descends. Build terrain, buildings, bridges, water, and trees visible from a distance first, then features visible only within 320m. Split the work of dividing small details into 120m cells into stages as well. [Render loop](../../game-map/src/world-real/map/frames.js) · [Surroundings generation](../../game-map/src/world-real/scene.js) · [Step execution](../../game-map/src/world-real/steps.js)
- **Build railways a few dozen items at a time.** Tile assembly checks the time left in the frame after each step, so one long step freezes the screen for its whole length. Track levels and stations, ballast, sleepers, and rails stop every 40 to 500 items. The level of a track that crosses the wide river is computed only for new vertices. On 2026-12-25, across the 141 Seoul tiles with railways, steps longer than 8ms fell from 420 to 8, the longest step from 199ms to 11ms, and total railway assembly from 13.3 to 7.4 seconds, with identical geometry arrays (Node, shortest CPU time of three runs). [Railways](../../game-map/src/world-real/street-rails.js) · [Test](../../game-map/src/rail-decks.test.js)
- **At ground level, build what is visible first.** After the first render, generate nearby details and high-resolution plan views only for tiles in view. Render them after the camera has been still for 0.4 seconds and no other generation has run for 1.5 seconds ([Continuous map](#seamless-map)). On 2026-12-06, at ground level in Gyeongan Market, median peak WebKit memory fell from 806MB (11 runs) to 734MB (12 runs), and the number of runs above 750MB fell from 8 to 4. The remaining peak occurs when the six neighboring tiles are loaded and built just after descent. [Measurements](../evidence/verification.en.md#shadows-from-above-distant-terrain-grass-on-the-riverbank-and-gyeongan-market-memory--2026-12-06)
- **Skip curbs and median barriers in distant cells, and skip tree model placements in distant tiles.** On 2026-12-06, at ground level in Gyeongan Market, a breakdown by type of the arrays returned for each tile showed that curbs and road median barriers, which the worker generated for the entire tile, accounted for 22.2MB across the six neighboring tiles (36% of their combined 61.4MB). That was more than walls and roofs combined. The cells were more than 320m from the camera and were never drawn, so their data stayed in page memory without being uploaded to the GPU. The code now generates curbs and barriers per cell alongside [details visible only up close](#seamless-map), determines tree model placements as the camera approaches, and releases page-side copies of cell ground buffers after upload. Arrays for the six neighboring tiles dropped to 37.7MB, and arrays remaining in page memory at 20 seconds went from 40.7 → 21.0MB. In WebKit configured for iPhone 15, with 24 alternating runs per version against develop, median peak tab RSS went from 760.5 → 705MB (runs above 750MB went from 18 → 0), and peak tab phys_footprint went from 456.5 → 415MB. GPU process memory was effectively unchanged, with RSS at 561 / 560MB and footprint at 844 / 846.5MB. Screenshots from the same viewpoint were visually indistinguishable at native resolution (mean pixel difference of 0.00~0.17, from moving cars and ripples). [Measurements](../evidence/verification.en.md#neighboring-tile-memory-and-how-to-measure-it-on-a-physical-device--2026-12-06)
- **Measure GPU allocations by type and release unused memory.** On 2026-12-06, at ground level in Gyeongan Market, the textures, render targets, and buffers the page requested from WebGL totaled 391.6MB. Reducing the multisample buffer for the distant-tree image rendered only once, the unread shadow-map color attachment, unused rows in the print atlas, and 32-bit normals brought the total to 344.8MB ([GPU allocations](#gpu-allocations)). In WebKit configured for iPhone 15, with 24 alternating runs per version against develop, median peak GPU process phys_footprint went from 846 → 794.5MB, the value at 20 seconds went from 787 → 735.5MB, and peak RSS went from 562 → 530MB. Peak tab phys_footprint went from 392.5 → 359MB, and peak tab RSS went from 654 → 658.5MB (the ranges overlapped, and runs above 750MB went from 0 → 0). After two circuits through five regions, the GPU process on develop grew from 796 → 917MB (IOSurface went from 40 → 228MB). The working version went from 738MB to a range of 558~623MB and did not grow on the second circuit. When forced to run a full collection, develop reclaimed none of the tiles left behind, and the working version reclaimed all of them. Screenshots from the same viewpoint were indistinguishable to the naked eye (mean pixel difference of 0.00~0.22). [Measurements](../evidence/verification.en.md#gpu-memory-breakdown-and-memory-after-moving-between-regions--2026-12-06)
- **Render the river reflection in a separate pass before rendering the scene.** Rendering the reflection during the scene pass makes three.js keep separate lighting state, so it looks up the shader again every time it draws a material. The reflection pass skips surfaces that face only the sky (roofs, road markings, and bridge decks). The camera below the water sees only the backs of those surfaces. Shadows and window reflections still render those surfaces. [River water](../../game-map/src/world-real/water.js)
- **Render double-sided transparent glass in one pass.** Draw the front and back faces of bus stop glass and waterfront glints in one pass. With two passes, three.js repeats the shader lookup twice on every draw.
- **Keep a part hidden until its shaders are ready.** One module of the shared map shows and hides the parts of a tile. Other code only adds and removes a reason to hide a part (shader, buffer upload, distant cars), and the part appears when no reason is left. Turning cars on by distance alone compiled three shaders in the frame that drew them and took 165ms (Mac mini, Chrome, first run with an empty shader cache, 2026-12-24). The shader queue also belongs to the shared map and compiles for 2ms in every frame of exploration, battle, and flight. The map keeps drawing while a part is still hidden. After the whole scene has been prepared behind the loading cover, every waiting part appears. The battle never hides parts of the map. When the queue ran only in battle frames, a tile hidden during exploration never came back and only the distant box buildings stood in its place. [Showing and hiding](../../game-map/src/world-real/tile-shown.js) · [Shader queue](../../game-map/src/world-real/tile-weave.js) · [Test](../../game-map/src/tile-weave.test.js)
- **Share tree assets between the region and its surroundings.** The surroundings reuse the six tree species models, leaf and twig textures, and distant-tree images. [Vegetation](../../game-map/src/world-real/vegetation.js)

### GPU allocations

The table shows the size by category of live textures, render targets, and buffers that the page requested from WebGL, 20 seconds after opening Gyeongan Market at ground level (`spot=37.409817,127.258279`) in WebKit configured for iPhone 15 (2026-12-06, MB). Textures were grouped by size, format, and mipmaps. Buffers were grouped by the scene object that uses them and by shader attribute name. [Measurements](../evidence/verification.en.md#gpu-memory-breakdown-and-memory-after-moving-between-regions--2026-12-06)

| Type | Format | Size |
| --- | --- | --- |
| 2 print atlases (bus stop names and public building signs, per tile) | 2048×2258·2322, sRGB, mipmaps | 47.7 |
| 7 tile plan views | 1024², RGBA8, mipmaps | 37.3 |
| Scene render (4 samples of half-precision color and depth) | 786×896 | 32.2 |
| 59 drawn material textures (exterior walls, information boards, leaves, and streetlight glow) | 512² or smaller, sRGB, mipmaps | 30.3 |
| 18 sign and text textures | 4096×64~320 and other sizes, sRGB, mipmaps | 29.7 |
| Distant terrain imagery and elevation | 2048² sRGB with mipmaps, 512² R32F | 22.3 |
| 1 high-resolution plan view | 2048², RGBA8, mipmaps | 21.3 |
| Vertex positions | 3 32-bit floats | 20.2 |
| Sun shadow map (depth and unused color) | 2048², 24-bit depth + R8 | 20.0 |
| 14 tile plan-view masks | 512², RGBA8 | 14.0 |
| Vertex colors | 3 32-bit floats | 12.9 |
| Resolved scene color and depth | 786×896 | 8.1 |
| 2 high-resolution plan-view masks | 1024², RGBA8 | 8.0 |
| Normals | 4 signed 8-bit integers | 7.4 |
| Vertex indices, other attributes, UVs, instances, and bounds | | 16.8 |
| River reflection, reflection cube map, distant-tree images, fog, wet roads, and bloom | | 14.0 |
| 8 photographic material textures | ETC2·BC1, mipmaps | 2.4 |
| Total | | 344.8 |

- **Release multisample buffers for images that are rendered once and then only read.** Render the distant-tree image to a multisample target, copy the resolved image to a texture with mipmaps, and release the target (15.2MB at 768×576). [Vegetation](../../game-map/src/world-real/vegetation.js)
- **Use the smallest format for unread attachments.** The sun shadow map, the map drawn in parts, and the battle copy are read only for depth, so they have no color attachment. A three.js render target always creates a color texture, so the code creates a framebuffer with only a depth attachment and passes it through `setRenderTargetFramebuffer`. Devices that reject such a framebuffer use R8 for color (4MB at 2,048²). [Depth-only target](../../game-map/src/world-real/depth-target.js) The canvas is drawn once at the end with depth testing disabled, so it has no depth buffer. [Lighting](../../game-map/src/world-real/lighting.js) · [Render loop](../../game-map/src/world-real/map.js)
- **Fill print atlas rows starting with the tallest images.** Packing images in input order left empty space next to tall images. The Gyeongan Market tile's atlas went from 2788 → 2258 rows, and the neighboring tile's atlas went from 2668 → 2322 rows. Moving the images slightly changed the pixels of small lines of noticeboard text in the mipmaps used at a distance. [Print atlas](../../game-map/src/world-real/print-sheet.js)
- **Store normals as 4 signed 8-bit integers.** Pack normals in geometry batches as one byte each for x, y, and z, plus one padding byte, and read them as normalized values. This takes one third of the space of 3 32-bit floats. The error is within 0.5°, and the shader normalizes the values again. If the size of a per-vertex attribute is not a multiple of 4 bytes, the browser creates an extra buffer for Metal. On a blank page, a 12MB buffer with 3 16-bit values (6 bytes) increased GPU process memory by 28MB. A 32MB buffer with 4 16-bit values increased it by 40MB, and a 64MB buffer with 32-bit floats increased it by 72MB. [Geometry batches](../../game-map/src/world-real/geometry.js)
- **Keep positions and UVs as 32-bit floats.** With 16-bit integer positions relative to a tile (960m), the step size is 1.46cm, so edges can shift by up to 3 pixels at a distance of 2m. Half-precision positions have a step size of 0.25m at the tile edge (480m). UVs in geometry batches use units of one tenth of a meter, so they reach ±48 within a tile. Half precision has a step size of 0.031 between 32~48 (0.31m in the ground texture). 
- **Use weak references in the material tracking set.** The code that injects the draw distance limit into shaders tracked the materials it had seen in a regular set. This kept materials from tiles left behind in memory, along with the tile meshes and arrays their shader functions held onto. [Draw distance limit](../../game-map/src/world-real/draw-reach.js)
- **On this Mac, the WebKit GPU process uses more memory than the page requests.** At the same point in time, the GPU process accounts for uploaded textures and buffers under IOAccelerator and for render targets under graphics-owned memory. While the WebGL context is drawing, it uses about 95MB of additional graphics-owned memory regardless of what it draws. It released that memory 3 seconds after drawing stopped (101MB on a blank page with only the context created, 97MB when drawing only a cleared frame). Reducing the requested memory by 47MB reduced both peak GPU process memory and its value at 20 seconds by about the same amount (approximately 50MB).

### How to measure on a physical device

During a rehearsal on the demo iPhone, measure the map tab’s memory in the following order. WebKit measurements on a Mac (tab RSS, phys_footprint, GPU process) do not show the threshold at which the iPhone terminates the tab. Use only this record to establish the on-device values.

1. On the iPhone, go to `설정` (Settings) → `앱` (Apps) → `Safari` → `고급` (Advanced) and turn on `웹 속성` (Web Inspector) (on iOS 17 and earlier, go to `설정` (Settings) → `Safari` → `고급` (Advanced)). Turn off Low Power Mode and close all other tabs in Safari.
2. In Safari on the Mac, go to `Safari` → `설정` (Settings) → `고급` (Advanced) and turn on `웹 개발자용 기능 보기` (Show features for web developers). Connect the iPhone to the Mac with a cable and trust the computer on the iPhone.
3. In a new Safari tab on the iPhone, open `https://locationquest.rainmaker8492.workers.dev/game-map/index.html?view=3d&spot=37.409817,127.258279&name=경안시장`. In Safari on the Mac, open the `개발자용` (Develop) menu, select the iPhone by name, and select the page to open Web Inspector.
4. In Web Inspector’s `Timelines`, enable `Memory` in the timeline list and click the record button (●). Then press ⌘R in the Web Inspector window to reload the page. The map camera descends from above to Gyeongan Market and stops at ground level.
5. Wait 10 seconds after the camera reaches ground level, then stop recording.
6. Select the entire recording and note the following.
   - The peak on the `Memory` row (the highest value in Max Comparison) and the JavaScript, Images, Layers, and Page values at that point.
   - The values 10 seconds after the camera reached ground level.
   - Whether a memory pressure marker appeared and when.
   - Whether the page reloaded and whether the map displayed `3D 지도가 중단됐습니다.` (The 3D map stopped.)
   - The device name, iOS version, and time.
7. Close the tab and repeat from step 3 twice more.

Use the following pass and fail criteria.

| Result | Meaning |
| --- | --- |
| During recording, the page reloads from scratch or Safari displays a message that a problem repeatedly occurred. Web Inspector disconnects from the page and reconnects. | The tab process exceeded its memory limit and was terminated. Fail. Send the reload time and the peak immediately before it. |
| The map displays `3D 지도가 중단됐습니다.` (The 3D map stopped.) | The WebGL scene was lost (on the GPU process side). Fail. Send the time and peak. |
| A memory pressure marker appears and the page stays open. | Memory usage is close to the limit. Mark the run as a pass and send the time and value. |
| None of the above occurs in any of the three runs. | Pass. Record the peaks from all three runs alongside the Mac measurements in the [verification record](../evidence/verification.en.md). |

## Research findings

- **Merge meshes to reduce draw calls.** MDN recommends batching draws into a few large calls. PlayCanvas gives a target of 100~200 draw calls for low-end phones. [MDN WebGL best practices](https://developer.mozilla.org/en-US/docs/Web/API/WebGL_API/WebGL_best_practices) · [PlayCanvas optimization](https://developer.playcanvas.com/user-manual/optimization/guidelines/)
- **Replace groups of distant objects with a single large mesh.** The Godot docs explain that this hierarchical approach reduces draw calls at a distance and preserves frustum culling up close. Allow a margin at the transition to prevent flicker. [Godot visibility ranges](https://docs.godotengine.org/en/stable/tutorials/3d/visibility_ranges.html) · [Three.js LOD](https://threejs.org/docs/pages/LOD.html)
- **Use culling only when it pays off.** PlayCanvas recommends enabling culling only when the savings exceed the cost of computing it. In the experiments below, splitting the entire map into small pieces also slowed rendering down.
- **Lower the resolution when performance drops.** Unity provides a feature that reduces the rendering resolution when the frame rate drops. [Unity dynamic resolution](https://docs.unity3d.com/Manual/DynamicResolution-landing.html)

## Measurements on this map

The [map rendering history record](../records/MAP-RENDERING-HISTORY-20261207.en.md#from-the-rendering-strategy) contains the measurements and experiment history (2026-12-05 continuous map, memory and stuttering, 800m around the camera and 60 frames, and earlier experiments). The canonical spec contains only the rules derived from those results.

## What to test next

1. **Terrain tiles in a single coordinate system for Gwangju.** Fetch all 556 tiles for Gwangju ([continuous map](#seamless-map)). The remaining work is to batch per-material draw calls across tiles, move building details, water, trees, and amenities to a worker thread, and preallocate GPU buffer slots for geometry other than terrain. The plan below was written before work began. Divide Gwangju into a grid of tiles with a single origin in place of regions. Fetch only the tiles around the camera, prefetch tiles in the direction of travel, and unload tiles that move out of range. The current ring files are the first step. The remaining work is to set a single water surface elevation for all tiles (river elevations have been set separately for each region), align the elevation grid across tile boundaries, and batch the additional draw calls generated by merging meshes per tile. Choose the tile size by measuring draw calls and download size. Unreal Engine’s World Partition divides the world into grid cells and loads only the cells within loading range of the streaming source (the player). UITableView puts offscreen cells in a reuse queue and takes them from that queue to fill them with new content. Preallocating slots for tile meshes and textures and refilling them avoids new allocations during movement and lets the slot count set the memory ceiling. Tiles use the same layer contract as regions. Coordinates use a single origin in EPSG:5186. Each tile is a 960m square (80 cells on a 12m elevation grid), and its folder is game-map/tiles/<east index>_<south index>/. The `manifest.json` in each folder is replaced under the same name when the version changes, and layer filenames include a content hash as they do for regions (`<레이어>-<SHA-256 앞 12자리>.json`, with a `.gz` file alongside it). Keep the tile list in game-map/tiles/index.json. This rule also fits the current `game-map/data/<구역>/` and `game-map/rings/<구역>/` directories. [World Partition](https://dev.epicgames.com/documentation/en-us/unreal-engine/world-partition-in-unreal-engine) · [UITableView cell reuse](https://developer.apple.com/documentation/uikit/configuring-the-cells-for-your-table)
2. **Generate geometry on a worker thread.** Currently, the worker thread draws only the plan view, and the page builds geometry in stages. Have the worker generate tile triangles and normals and transfer the arrays so the page only has to attach the buffers. Stages that still take 20~47ms (at one-quarter CPU speed) prepare shoreline decoration positions, power lines, signs, parking spaces, and tree images.
3. Measure timing, heat, and memory for a single scene on physical Android and iPhone devices. Use the steps in [How to measure on a physical device](#how-to-measure-on-a-physical-device) to measure iPhone memory. On the Mac mini, the effect of simplifying distant forests and wall normal maps was within measurement error. [Results](../AUDIT-FOLLOWUP.en.md#rendering-experiments-we-did-not-adopt)
4. After moving between regions several times, measure tab memory on a physical iPhone using [How to measure on a physical device](#how-to-measure-on-a-physical-device). On 2026-12-06, the test WebKit on this Mac reclaimed all unloaded tiles during a full garbage collection (forcing collection kept the tab at 148~235MB over two circuits). Left to run on its own, WebKit deferred full collection and tab memory grew by about 90MB per region ([measurements](../evidence/verification.en.md#gpu-memory-breakdown-and-memory-after-moving-between-regions--2026-12-06)). Check whether memory pressure on the iPhone triggers a full collection sooner.
5. Convert textures to GPU-compressed formats to reduce memory use and bandwidth. On 2026-12-06, 12 photographic textures were converted to ETC2 and BC1. The plan view stayed in its existing format because prebaking would exceed the deployment size limit and block compression altered the channels by mixing them ([memory and stuttering](#memory-and-stutter)). Compression artifacts along text edges in storefront sign and information board images still need to be measured.

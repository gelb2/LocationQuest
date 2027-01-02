# Game Map

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../game-map/README.md)

[Guide](../CANONICAL.en.md#document-tiers) · [LocationQuest PRD LQ-05](../PRD.en.md#first-trial-scope) · [Terrain data and renderer handoff](../design/TERRAIN-DATA-CANON.en.md)

The map uses real-world data to render the 29 regions covered by 30 courses in Gwangju, Gyeonggi-do. The 3D map joins terrain tiles to cover the entire city. Select the name in the upper-left corner of the map to open another region. Select a location to move the camera there. Switching between 2D and 3D preserves the selected location and time of day.

```sh
npm ci
npm run build
npm run start -- --port 43944
```

[Web home](http://127.0.0.1:43944/) · [Gyeongancheon Stream 2D](http://127.0.0.1:43944/game-map/index.html?view=2d) · [Gyeongancheon Stream 3D](http://127.0.0.1:43944/game-map/index.html?view=3d)

## Regions

The [region list](../../game-map/geodata/regions.json) defines each region's name, bounds, and locations to display on the map. Add a region name or photo spot coordinates to the URL to open that region. If neither is present, the map opens the region for the current mission. If there is no current mission, it opens the Gyeongancheon Stream waterfront.

- `/game-map/index.html?view=3d&region=taejeon`
- `/game-map/index.html?view=3d&spot=37.390445,127.229677&name=장소이름`
- `/game-map/index.html?city=seoul&view=3d` opens the Namsan region in Seoul. Omit `city` or set it to `gwangju` to open Gwangju. City-specific values are in the [city configuration](../../game-map/geodata/cities.json). [Cities](../design/TERRAIN-DATA-CANON.en.md#cities)
- Append `&light=dawn|day|dusk|night` to open the map with lighting for that time of day. Use `&still=1` to disable the descent animation when capturing location images. `&clock=13:51` and `&date=12-13` open the map at that minute and on that day.
- Turn the clock below the 3D map to choose the time, and use its top crown to let time run. Battle works the same way. [Timelapse](../design/LIGHTING-EFFECTS-CANON.en.md#timelapse) The code that lets time run is modeled on [lqm-viewer by fifteenmania (Magpie Labs)](https://lqm.magpielabs.co.kr/) (MIT).

The [region-building skill](../agents/skills/build-locationquest-region/SKILL.en.md) describes the steps and acceptance criteria for creating or rebuilding a region. The [terrain data canonical spec](../design/TERRAIN-DATA-CANON.en.md#source-data) lists source data providers, versions, hashes, storage locations, and processing steps. The [build record](../../game-map/geodata/builds.json) lists the source files read, build commands, and output hashes for each region.

```sh
cd game-map
python3.13 -m venv .terrain-cache/venv
.terrain-cache/venv/bin/pip install -r tools/geography/requirements.txt
P=.terrain-cache/venv/bin/python
$P tools/geography/get_public_data.py <원자료 폴더> 15120692 15120688 15120865 …
$P tools/geography/collect_gis_buildings.py <AL_D010 폴더> <원자료 폴더>/buildings.json.gz --bbox 127.145 37.335 127.362 37.495
$P tools/geography/collect_shops.py <15083033 ZIP> <원자료 폴더>/shops.json
$P tools/geography/collect_region.py <원자료 폴더> <구역> --day <오늘 날짜>
$P tools/geography/build_scene.py --fetch --catalog geodata/<구역>.json --output <새 폴더>/<구역>
```

The [location list](../../game-map/src/mapped/shots.json) contains photo spot names, transit stop numbers, and objects to photograph in parks. After changing `db/places`, regenerate the list with `node game-map/tools/shots.mjs`. The map check fails if they differ. Add outlines for photo spots missing from the building data to the [manual building list](../../game-map/src/mapped/halls.json). [Photo spot appearance](../design/GRAPHICS-RENDERING-CANON.en.md#how-photo-spots-look)

Run `npm run -s build:map`, then use [capture.mjs](../../game-map/tools/capture.mjs) to capture map screenshots and location images and take measurements under mobile conditions. Headless Chrome reads `public/` directly from the repository.

## Map battle

[Starting a battle and using the controls](../game-mode/README.en.md#map-battle) · [Battle rules](../design/BATTLE-CANON.en.md) · [Returning to the start screen](../design/UI-CANON.en.md#screen-layout)

## Gyeongancheon Stream Data

Buildings along the Gyeongancheon Stream waterfront use footprints, uses, structural types, floor counts, and heights from the Ministry of Land, Infrastructure and Transport's integrated GIS building dataset. OpenStreetMap fills in newer buildings missing from the registry. Water surfaces, roads and paths, and green spaces come from OpenStreetMap. Bridges, bike paths, street trees, river zones, street fixtures, and contour lines come from Gwangju's spatial data. Gwangjudaero carriageways and sidewalks come from Gwangju's road boundary lines. Distant buildings and rivers come from Overture. The [source data](../design/TERRAIN-DATA-CANON.en.md#source-data) section lists providers and versions. The [same canonical spec](../design/TERRAIN-DATA-CANON.en.md#source-values-and-rendering-values) explains the distinction between source values and rendering values.

The [version manifest](../../game-map/public/data/gyeongan/manifest.json) lists 4,402 features. These include 1,065 buildings, 213 roads and pedestrian paths, 640 road surfaces, 168 crosswalks, 54 speed bumps, 30 parking lots, 561 streetlights, 31 transit stops, 1,050 traffic signals, 220 fences, 291 street trees, 14 bridges, 45 bike paths, 11 green spaces, 3 river zones, 2 bodies of water, and 4 location markers. The terrain uses Gwangju's contour lines sampled on a 12m grid. The scene's elevation reference is 32.9m, the median of Copernicus samples near the water surface. Location markers and on-site verification points use separate datasets.

## Generating the Handoff Package and Code

```sh
cd game-map
staging=$(mktemp -d)
.terrain-cache/venv/bin/python tools/geography/build_scene.py --fetch --catalog geodata/gyeongan.json --output "$staging/gyeongan"
diff -qr public/data/gyeongan "$staging/gyeongan"
cd ..
npm run check:map
npm test --workspace game-map
```

The build runs only when the source files match the SHA-256 hashes in the [collection catalog](../../game-map/geodata/gyeongan.json). If a public file revision changes its hash, review the version and contents, then update the catalog. OSM and Overture use [pinned inputs](../../game-map/geodata/source/). The build writes to a new directory to avoid overwriting an existing path. The renderer reads the handoff package's manifest and 7 layers once. Camera movement, waves, lighting, and map switching perform 0 database writes.

The [pinned input](../../game-map/geodata/source/gwangjudaero-20251120.json) for the Gwangjudaero boundary contains coordinates from four records in Gwangju's SHP file. Extract the official ZIP, then run `python tools/geography/gwangjudaero.py <폴더>/RDL_RBLN_LS.shp <새 출력>.json` to extract the record coordinates again. The command checks the SHP hash and the PRJ coordinate reference system. [Boundary records and rendering coverage](../design/TERRAIN-DATA-CANON.en.md#gwangju-daero-roadway-and-sidewalks)

| Module | Role |
| --- | --- |
| [Download](../../game-map/tools/geography/get_public_data.py) · [Filter buildings](../../game-map/tools/geography/collect_gis_buildings.py) · [Filter shops](../../game-map/tools/geography/collect_shops.py) · [Collect region data](../../game-map/tools/geography/collect_region.py) | Create the region's collection catalog and extracts from the source files |
| [Acquisition](../../game-map/tools/geography/acquire.py) · [Projection](../../game-map/tools/geography/projection.py) · [DSM](../../game-map/tools/geography/elevation.py) | Verify source hashes, coordinate reference systems, and elevation samples |
| [Vector processing](../../game-map/tools/geography/layers.py) · [Ministry building data](../../game-map/tools/geography/official_buildings.py) | Clip to bounds, check river and bridge intersections, remove duplicate buildings, and keep feature provenance separate from display values |
| [Scene generation](../../game-map/tools/geography/build_scene.py) · [Build record](../../game-map/tools/geography/record_build.py) · [Browser handoff](../../game-map/src/mapped/) | Publish and verify layers and version hashes, record builds for each region, and connect on-screen buttons and pins to scene state |
| [2D](../../game-map/src/pixel-real/) · [3D](../../game-map/src/world-real/) | Assemble the pixel ground, occlusion, shadows, and waves in 2D, and the terrain mesh, water mask, PBR, lighting, and reflections in 3D |
| [Candidate check](../../verification/check-map-data.mjs) · [Web check](../../verification/check-web.py) · [Record check](../../game-map/src/builds.test.js) | Check files in the Git candidate and in Next.js responses, verify the location of Songjeong Bridge, and compare build record hashes with output hashes |

Normalized layers include the source ID, provider, and version. The map shows the ODbL layers and CC BY attributions for OpenStreetMap and Overture data. It also shows the sources for public facilities and elevation data. [Overture attribution and terms of use](https://docs.overturemaps.org/attribution/)

## Experimental Scene

The fictional scene follows a route from an imagined entrance on the market side across the footbridge to the park path. It preserves a record of experiments with the bridge slope and assembly, water, lighting, and characters. [2D experiment](http://127.0.0.1:43944/game-map/index.html?scene=illustration&view=2d) · [3D experiment](http://127.0.0.1:43944/game-map/index.html?scene=illustration&view=3d)

## Production Files

| File | Role |
| --- | --- |
| [layout.js](../../game-map/src/layout.js) · [river-source.json](../../game-map/src/river-source.json) | OSM waterway, conversion to game coordinates, footbridge height, and shared route. The market and park locations and buildings use a layout designed for the game. |
| [pixel-map.js](../../game-map/src/pixel-map.js) · [pixel-land.js](../../game-map/src/pixel-land.js) | 2D pixel layers for ground, water, sidewalks, railings, roofs, trees, and characters. Renders separate daytime and evening backgrounds. |
| [world-3d.js](../../game-map/src/world-3d.js) · [terrain.js](../../game-map/src/terrain.js) | Terrain mesh, footbridge and shops, daytime and evening lighting, route, and 3D camera. Renders water with a fixed-size reflection target and waveforms that travel in different directions. |
| [footbridge.blend](../../game-map/atlas/footbridge.blend) · [footbridge.glb](../../game-map/public/assets/footbridge.glb) | Bridge arch, railings, deck, and flags. The GLB includes 2 flag rigs and the `River breeze` clip. |
| [build_bridge.py](../../game-map/tools/build_bridge.py) · [surfaces.js](../../game-map/src/surfaces.js) | Script to regenerate the Blender source, plus realistic color, normal, and roughness materials and sign bindings. |
| [layout.test.js](../../game-map/src/layout.test.js) | Checks the route endpoints, the connection between the waterway and bridge, face orientation on the dock terrain, and the GLB's materials, flag joints, and weights. |

The Gyeongancheon Stream centerline comes from converting way 160461741 from the [OpenStreetMap source](https://api.openstreetmap.org/api/0.6/map?bbox=127.2545,37.4068,127.2695,37.4153). The data's [license and contributor attribution](https://www.openstreetmap.org/copyright) apply. Terrain elevations outside the river, buildings, pedestrian paths, and shops were created for the game. The coordinates and on-site access are still unverified. Cheongseok Park served as a reference for the local setting. [Gwangju's Cheongseok Park information](https://www.gjcity.go.kr/gjvision/apps/webzine/view/2010)

The 3D materials use local, downscaled copies of Poly Haven's CC0 assets. The map tries the GPU-compressed versions (ETC2 and BC1 KTX) first. Browsers that support neither format load WebP. [Memory and stuttering](../design/RENDERING-STRATEGY-CANON.en.md#memory-and-stutter) The concrete uses assets by Charlotte Baglioni, Dario Barresi, and Rico Cilliers. The terrain and metal use assets by Amal Kumar. [Concrete Wall 007](https://polyhaven.com/a/concrete_wall_007) · [Rocky Terrain 02](https://polyhaven.com/a/rocky_terrain_02) · [Rusty Metal Sheet](https://polyhaven.com/a/rusty_metal_sheet)

## Rebuild the production assets

We used Blender 5.2.0 LTS, cwebp and dwebp, and Basis Universal v2.50 (`basisu`, built from the [official source](https://github.com/BinomialLLC/basis_universal)). The commands below create a new output directory. Compare the hashes and validation results before placing the exported bridge or materials in the current runtime paths.

```sh
cd game-map
staging=$(mktemp -d)
blender --background --factory-startup --python-exit-code 1 \
  --python tools/build_bridge.py -- --output-dir "$staging/bridge"
python3 tools/build_surfaces.py --output-dir "$staging/surfaces" --basisu <Basis Universal v2.50의 basisu>
cmp "$staging/bridge/public/assets/footbridge.glb" public/assets/footbridge.glb
cmp "$staging/surfaces/surface-sources.json" atlas/surface-sources.json
npm test
```

The bridge build produced `atlas/footbridge.blend` and `public/assets/footbridge.glb` in the same run. The script refuses to run if a Blender file is already open or if it would overwrite existing output. The web client samples the centerline elevation from the GLB deck once, then draws the route and characters. The 2D view adds the start and end points of the slope to the same route and draws objects based on where their feet project onto the screen.

The material build checks input SHA-256 hashes and byte counts against the [source and conversion receipts](../../game-map/atlas/surface-sources.json). It validates color maps as sRGB and normal and roughness maps as data maps. When the GLB and the procedurally generated mesh use the same concrete, each uses its own UV orientation. We confirmed that the 8 existing WebP files matched byte for byte, then added concrete ambient occlusion. The 3 grass maps for color, normals, and roughness from the real-terrain version bring the source record to 12 entries. Since 2026-12-05, we have used cwebp’s slowest compression setting (`-m 6`) at the same quality setting, reducing the total size of the 12 files from 245,908 bytes to 224,762 bytes. For the 7 files loaded at the Gyeongancheon Stream waterfront, the PSNR measured against the source files stayed within 0.11dB of the previous results. The Khronos validator reported 0 errors and warnings for the bridge GLB. It still reports 10 informational messages about UVs linked at runtime and stored outside the GLB. [Blender build](../../game-map/tools/build_bridge.py) · [Material build](../../game-map/tools/build_surfaces.py) · [Route, deck, and material tests](../../game-map/src/layout.test.js)

## Lighting and effects review

When switching between daytime and evening lighting, 2D ground shadows and surface brightness use the same version of the settings as 3D directional lighting, reflections, and window emission. The computed 3D reflections at the comparison URL use formulas to calculate sky and floodplain colors. [Lighting and environmental effects canonical spec](../design/LIGHTING-EFFECTS-CANON.en.md) · [Reflection performance sample](../research/RENDERING-LIGHT-AND-FX-20261203.en.md#differences-observed-in-the-gyeongancheon-stream-build) · [Computed 3D reflections in the prototype](http://127.0.0.1:43944/game-map/index.html?scene=illustration&view=3d&reflection=sky)

## Prototype testing

We opened 2D and 3D in a portrait-oriented Chrome window on macOS. We traveled from the market to the bridge and park and confirmed that the destination and lighting persisted when switching map modes. We checked the bridge mesh and water reflections from a close-up 3D viewpoint. The browser handles map controls, waves, and movement. The map makes no database or LLM connections and performs no timer writes.

We use the original Heavy Mech series as the minimum quality bar for shipping 2D and the original OPEN CRAB as the bar for shipping 3D. Direct comparison with the references showed differences in the 2D terrain and object art and in the 3D surface wear, natural features, and waves. We opened both modes in the updated compressed build and moved to the footbridge. In Chrome, we checked the 2D slope, the character on the 3D bridge deck, the waves, and the embankment rendering from close up. Processing cost on physical iOS and Android devices and routes at the actual site are part of separate verification. [Graphics rendering canonical spec](../design/GRAPHICS-RENDERING-CANON.en.md) · [Original OPEN CRAB](https://open-crab-canyon.vercel.app/) · [Heavy Mech series research](../records/PROJECT-REVIEW-20261202.en.md)


## Surface layers for real terrain

The 2D view draws pixel patterns in code for each ground type and anchors them to map coordinates. The 3D view stores water in R, embankment wetness in G, vegetation in B, and object contact shading in A of the surface mask and combines them in one ground material. Paths also use the contact shading channel. The 3D grass uses Charlotte Baglioni’s color, GL normal, and roughness maps. The water shows a gravel pattern on the streambed, then composites midwater color, ripples, planar reflections, and foam in that order. [Grass Ground · CC0](https://polyhaven.com/hi/a/grass_ground) · [Surface data](../../game-map/src/mapped/surface-detail.js) · [3D ground](../../game-map/src/world-real/terrain-shader.js) · [3D water surface](../../game-map/src/world-real/water-shader.js)

## Real-terrain version testing

We regenerated the layers and manifest from the original files in a separate directory and confirmed that all 7 files matched byte for byte. The [scene tests](../../game-map/src/mapped.test.js) cover incorrect hashes and file sizes, polygon holes and face orientation, bridge placement, embankment boundaries, close-up viewpoints, and transitions between locations. Lubyanka blocked the modified water file from the candidate set. We checked the response bytes for the map HTML and versioned layers served by the local Next.js server.

We opened the map from the web home page in Safari on a Mac mini. In both modes, we traveled to Cheongseok Park and Songjeong Bridge and checked daytime and evening lighting, camera reset, and the close-up perspective view. We recorded the Gyeongancheon Stream 2D version with upper-left lighting as the first completed version, as specified in the PRD. We compared 3D with OPEN CRAB in the same Safari browser. Surface detail on representative structures, water reflections, and depth in the distance fell below the minimum quality bar. We are holding off on shipping 3D. [2D verification record](../evidence/verification.en.md#upper-left-sunlight-and-the-first-completed-2d-version) · [3D comparison](../evidence/verification.en.md#comparing-representative-views-with-the-open-crab-original)

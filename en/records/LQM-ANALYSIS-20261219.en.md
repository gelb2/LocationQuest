# LQM viewer optimization analysis

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/LQM-ANALYSIS-20261219.md) · [LQM viewer record](LQM-VIEWER-20261218.en.md) · [Game mode plan](GAME-MODE-PLAN-20261219.en.md) · [Technical review of the Reddit comments](REDDIT-REVIEW-20261216.en.md) · [Seoul landmark rules](SEOUL-LANDMARK-RULES-20261219.en.md)

**LQM draws a wide Seoul because it keeps a pre-baked, simple version of the whole city on the GPU at all times. On this Mac our map is not slower per frame, and the first reason we cannot show as wide an area is a code limit, not missing data.**

2026-12-19 · LocationQuest `148ec99a` (three 0.187.0), the Seoul viewer by fifteenmania (LQM) [gelb2/lqm-viewer](https://github.com/gelb2/lqm-viewer) commit `4a44bf3f`, map pack `seoul.lqm` of 233,497,356 bytes

In line references, `LQ` is `game-map/src/` and `LQM` is a file at the LQM commit above. "Measured" means a value counted on this Mac by opening the public site in a browser and counting draw calls inside that browser. "Calculated" means a value counted by reading the pack and tile data, or multiplied up from a measurement. Phones were not measured.

## 1. Conclusions

1. **Three things let LQM draw a wide Seoul.**
   - A simple version of the whole city is baked in advance and always resident on the GPU: 183 tiles, 878,259 triangles, 9.39 MB to download.
   - 88% of the small buildings are not drawn as solids from afar. They are painted on the ground with roof color and the fraction covered. 27,637 buildings stay solid out of 223,450.
   - Only nearby tiles are fetched in detail, which keeps the scene at 750,000 to 1,250,000 triangles from any viewpoint.
2. **On this Mac our map is not slower per frame.** CPU time is about 1 ms for both. The difference is the visible range and the building and ground buffers: 41 to 95 MB for LQM, 221 to 232 MB for ours.
3. **LQM does not show all of Seoul either.** It covers 183 tiles, 168.7 km², and hides the edge in fog. That is 28% of Seoul's 606.7 km².
4. **The first reason we cannot show a wide area is a code limit.** The camera zoom-out limit, the far building boxes at 2,600 m ([`boxReach` in `far-ground.js`](../../game-map/src/world-real/far-ground.js#L10)), the detailed tiles at 820 m and 16 tiles, and the fog end at 800 to 1,600 m. Far building box data already exists for 333,625 buildings, part of 18 of the 25 districts, 17.3 km east-west by 15.5 km north-south. The rest of Seoul needs more data.
5. **Choices made together with the Reddit comments.** Buildings are generated automatically from real data (95% in the comment). Landmarks get dedicated models (the other 5%) in two sets, one for far distance and one for close range. Building-by-building comparison with the real thing is done for landmarks only. Density, real data, river reflections and landmarks are kept. Section 7 gives the basis.
6. **To adopt.** Fetch the far-stage models once on the loading screen and keep them resident; paint small buildings on the ground without letting them vanish; 16-bit building vertices with an index buffer; turn off matrix recomputation for objects that do not move. **Not to adopt.** Removing shadows, lowering phone resolution to 400,000 pixels, removing shared walls, baking wall shade, moving to WebGPU, replacing the river reflection. Section 8 gives one line of reasoning for each.
7. **User decision (2026-12-19).** The far view is fetched once on the loading screen and the map opens when it is ready. The size of the far view for all of Seoul is 34 to 39 MB, scaled by tile count (calculated, section 9).

## 2. Measured values

2026-12-19, Mac M4 Pro, headless Chrome. The public sites were opened and draw calls (the number of times the CPU tells the GPU to draw one mesh) and triangles were counted inside the browser. LQM ran on WebGPU at 1600×1000 (1.6 million pixels), our map on WebGL2 at 2240×1696 (3.8 million pixels). About 2.5 seconds (140 to 280 frames) were taken while the camera moved, and the values are medians. The distance beside each view is from the target point to the camera.

| Map | View | Draw calls | Tris | Buffers MB | Textures MB | CPU ms | Whole-scene GPU ms |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| LQM | Near the ground (about 130 m) | 375 | 1,234,803 | 94.9 | 214.2 | 1.1 | 7.8 |
| LQM | First view at Namsan Seoul Tower (about 500 m) | 367 | 1,247,298 | 79.3 | 230.9 | 0.9 | 10.0 |
| LQM | Middle (about 1.9 km) | 404 | 1,234,429 | 67.8 | 243.5 | 0.9 | 9.4 |
| LQM | City (about 5.5 km) | 334 | 757,272 | 45.5 | 205.8 | 0.5 | 6.9 |
| LQM | All of Seoul (about 18 km) | 562 | 1,082,779 | 40.8 | 191.1 | 0.6 | 8.7 |
| Ours | First view | 191 | 1,954,519 | 220.9 | 210.8 | 1.2 | 10.3 |
| Ours | Close | 178 | 1,777,982 | 220.9 | 210.8 | 1.0 | 11.3 |
| Ours | Farthest (camera limit) | 245 | 2,482,956 | 232.2 | 219.9 | 1.0 | 12.7 |

- Frame intervals were 16.2 to 16.7 ms for both viewers.
- Script time the browser spent while opening: 0.44 to 0.52 s for LQM and 1.42 to 1.52 s for ours (3 runs each).
- Data received in the first 20 seconds: 36.1 MB (99 requests) for LQM and 2.8 MB (94 requests) for ours. LQM receives the 9.39 MB far view of all 183 tiles and 5.68 MB of building textures before the detailed tiles.
- LQM uploads 192 bytes per frame while the camera moves. Ours has a median of 0 and, at the first view, up to 44.9 MB in the moment a tile was built. CPU time peaked at 39 ms then.
- The GPU times are not a precise comparison. When the load is low the GPU clock changes: measuring the same LQM views once more gave 6.0 ms instead of 7.8 ms near the ground and 7.6 ms instead of 10.0 ms at the first view. The pixel counts also differ by 2.4 times.
- The cross measurement that turned parts off one at a time cannot rank them. The control with nothing turned off wobbled by ±2.5 ms and several parts showed negative values. The post-processing GPU column is larger than the whole-frame GPU time, so it is not used. The GPU cost of parts such as buildings, trees and water cannot be derived from this measurement.
- CPU and GPU times on phones were not measured.

## 3. Core techniques

### 3.1 A simple version of the whole city is always on the GPU

At build time, for each of the 183 tiles the terrain, water and bridges, the simplest of the three building-box stages, the ground-material picture and the canopy and light picture are bundled and appended to the end of the pack ([`LQM:make_lqm.py:2680-2709`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/make_lqm.py#L2680-L2709)). The viewer fetches this once at start, uploads it to the GPU and never drops it ([`LQM:viewer.js:91-107`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/viewer.js#L91-L107)). The screen is not empty before new tiles arrive.

| Content | Value |
| --- | ---: |
| Terrain | 146,400 triangles |
| Water, bridges, bridge pavement | 199,277 |
| Buildings (box stage 3) | 532,582 |
| Total | 878,259 |
| Download size | 9.39 MB (25.78 MB unpacked) |

Roads are inside a 128×128 material picture; there are no tree models and no street furniture. Of the 183 tiles, 156 are LocationQuest tiles and 27 were added by LQM.

### 3.2 Small buildings are painted on the ground

For each building, area and height decide the last stage at which it stays solid. A building with area of 700 m² or more, height of 24 m or more, or area of 300 m² or more together with height of 15 m or more stays through the farthest stage (3). Below that, area of 200 m² or more gives stage 2, area of 50 m² or more or height of 12 m or more gives stage 1, and the rest is drawn only in the close stage ([`LQM:make_lqm.py:440-448`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/make_lqm.py#L440-L448), box building [`2729-2731`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/make_lqm.py#L2729-L2731)). The overview (stage 3) keeps 27,637 solid buildings, 12% of the 223,450 input. The other 88% do not vanish. For every 7.5 m grid cell a 128×128 picture bakes the fraction covered by roofs, brightness and whether the roof is green ([`LQM:make_lqm.py:2666-2677`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/make_lqm.py#L2666-L2677)). The ground shader fades this color in between 450 and 1,250 m. The roof color is premultiplied, so empty cells stay transparent and the ground does not look empty when stages change ([`LQM:backend.js:537-542`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/backend.js#L537-L542)). Far trees are painted the same way, from the canopy fraction of the grid cell.

| Stage | Buildings included | Buildings | Vertices | Triangles | After gzip |
| --- | --- | ---: | ---: | ---: | ---: |
| Close | All except buildings replaced by landmark models and sensitive facilities | 223,450 input | 12,374,648 | 6,443,505 | 102.6 MB |
| Box 1 | 50 m² or more, or 12 m or more | 196,293 | 2,708,952 | 2,219,142 | 21.4 MB |
| Box 2 | 200 m² or more, or the box 3 condition | 80,100 | 1,314,596 | 1,057,212 | 10.3 MB |
| Box 3 (overview) | 700 m² or more, 24 m or more, or 300 m² or more with 15 m or more | 27,637 | 685,016 | 532,582 | 5.2 MB |

Box building counts are connected roof pieces counted in the pack, and the area is that of the axis-aligned bounding box. The close stage has no building number, so the pack alone cannot give a building count.

### 3.3 Only nearby tiles are fetched in detail, and triangles are capped

The building stage comes from how many pixels one 960 m tile edge covers on screen. The thresholds are 720, 330 and 160 pixels, with a margin of 1.15 times when going up a stage and 0.85 times when going down ([`LQM:state.js:7`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/state.js#L7), [`75-83`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/state.js#L75-L83)). At a screen height of 900 px, close to box 1 switches at 1,287 m, box 1 to box 2 at 2,807 m and box 2 to overview at 5,400 m (the cap). Distance is three-dimensional from the eye to the tile center, height included ([`LQM:state.js:36`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/state.js#L36)), so looking down from the sky even the tile directly below drops to a low stage.

Fine ground, roads, trees and facilities are fetched inside 2,650 m ([`LQM:state.js:13`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/state.js#L13), [`205`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/state.js#L205)). Beyond that the overview ground is used and only buildings take a box stage. At 5,400 m or more (4,632 m at a screen height of 720 px), or when a tile is under 160 pixels, only the overview is used and no detail request is made ([`LQM:state.js:66-70`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/state.js#L66-L70)). At most 150 tiles are handled at once and 6 jobs run at once ([`LQM:state.js:12`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/state.js#L12)). Because of these rules the all-of-Seoul view has 1.08 million triangles and no close view exceeded 1.25 million (section 2).

## 4. Other techniques

| Technique | Method | LQM basis | Our map |
| --- | --- | --- | --- |
| Pack and Range fetching | Tiles are baked at build time into one pack of 9,380 gzip blocks of 64 KiB and only the needed blocks are fetched. Blocks are stored back to back and consecutive blocks merge into one request (author's figures: requests 322/489/784 became 92/134/243) | [`pack.js:132-212`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/pack.js#L132-L212), [`make_lqm.py:2524`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/make_lqm.py#L2524) | 7 JSON files per tile, meshes built in a worker |
| 16-byte vertices and index buffer | Positions cut to 16 bits (about 1.95 cm) and shared by index. 76 bytes per wall bay | [`make_lqm.py:122-154`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/make_lqm.py#L122-L154) | Walls use 36 bytes, no index buffer, 108 bytes per triangle (36.7 bytes for LQM close buildings). Walls and roofs of 154 tiles are about 431 MB ([`LQ:world-real/geometry.js:35-60`](../../game-map/src/world-real/geometry.js#L35-L60)) |
| Baked shade | For each wall, how much sky 13 directions out to 1 to 125 m leave open is baked into 16 bits of the vertex. There is no shadow map | [`make_lqm.py:612-719`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/make_lqm.py#L612-L719), [`shading.js:195-212`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/shading.js#L195-L212) | Sun-direction shadows are redrawn when needed ([`LQ:world-real/lighting.js:35-53`](../../game-map/src/world-real/lighting.js#L35-L53)) |
| Shared wall removal | 169,459 walls (11.1%) touching a neighbor are dropped at bake time | [`make_lqm.py:556-610`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/make_lqm.py#L556-L610) | None |
| Cell-sorted culling | Trees and facilities are sorted by kind and 240 m cell and culled cell by cell. For trees, the vertex shader switches each tree on and off by distance | [`backend.js:147-183`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/backend.js#L147-L183), [`600-621`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/backend.js#L600-L621) | The CPU refills buffers every 7 m of movement for trees and 14 m for street furniture ([`LQ:world-real/vegetation.js:366-401`](../../game-map/src/world-real/vegetation.js#L366-L401), [`detail-range.js:64`](../../game-map/src/world-real/detail-range.js#L64)) |
| Pure state machine | `reduce` takes an event and emits commands. A late answer with a different job number is dropped. 16 scenarios are checked without a GPU | [`state.js:265-428`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/state.js#L265-L428) | `tile-world.js` handles tile lifetime directly |
| Dither transition | A 6-bit value from the building number is the same in every stage, so a building fades out and in in the same order across stages | [`make_lqm.py:449`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/make_lqm.py#L449), [`backend.js:276-280`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/backend.js#L276-L280) | Transition per tile |
| Bridge ramps and riverbeds | Roads climb to the recorded deck height on a 6% slope, and ground under the water is cut 1.5 m. Ground within 15 cm of the water surface was 11.5% before and 1.0% after (author's figures) | [`make_lqm.py:1319-1323`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/make_lqm.py#L1319-L1323), [`1190-1192`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/make_lqm.py#L1190-L1192) | Level `deckY` deck, 24 m approach |
| Ground material picture | Grass, asphalt, pavement and crosswalks are painted as a run-length-packed material picture instead of polygons | [`make_lqm.py:1017-1066`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/make_lqm.py#L1017-L1066) | Polygons |
| Draw cost | One render pass plus 7 post-processing passes. It draws only when needed and, after movement stops, draws two more frames and ends (every 26 ms while a river is visible) | [`viewer.js:691-705`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/viewer.js#L691-L705) | Stillness is judged only for the top-down camera ([`LQ:world-real/static-cache.js:118-131`](../../game-map/src/world-real/static-cache.js#L118-L131)) |
| Pixel cap | At most 1.6 million pixels, dropping to 1.15 million, 800,000, 570,000 and 400,000 when moving is slow | [`pace.js:8-39`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/pace.js#L8-L39), [`backend.js:1019-1020`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/backend.js#L1019-L1020) | Not adopted (section 8) |
| River | Reads the previous frame as a screen-space reflection. Waves use a gradient texture | [`water.js:64-107`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/water.js#L64-L107) | When a 120 m river tile is in view the scene is drawn once more at 640×640. After the first saving step on slow devices, once every 3 frames ([`LQ:world-real/tile-world.js:1113-1122`](../../game-map/src/world-real/tile-world.js#L1113-L1122)) |
| Landmarks | The original game is run in headless Chrome to pull landmark meshes, built into 160 m chunks in 3 stages. 266 chunks, 43.6 MB, 6.4 MB at start (README figure). 261 buildings replaced | [`landmarks.js:12-74`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/landmarks.js#L12-L74) | Generated by code inside the game |
| Distant night | A 128×128 canopy and light picture per tile, one function for far window lights, 4,199 river lights precomputed | Commits `4be34e1`, `39ca075`, `3edd93a` | None |

The statement that LQM makes windows by shader on every wall but hanok is half true. The 26 wall finishes and 22 roof finishes are texture arrays, and hanok windows and sign lettering are textures. Our windows are also a mix. Window positions and frames come from a 5×3 canvas picture, while recess depth, rooms, blinds and lit windows are computed per pixel by the shader.

## 5. Order seen in the commits, and what was dropped

All 87 commits by fifteenmania (2026-12-17 15:23 to 12-19) were read one by one. No commit contains a frame-time measurement. The author's figures are bytes received, request counts, triangle counts and console error counts, measured in a software-rendered Chrome. The README sentence "still heavy for a mobile 60 fps budget" was changed in `23449df` to "frame performance per mobile device needs separate measurement".

| Order | Commit | What was done |
| --- | --- | --- |
| 1 | [`c0b55f2`](https://github.com/gelb2/lqm-viewer/commit/c0b55f2) | Pack + 4 building stages + Range fetching. The data format came first on day one and the viewer was fitted to it |
| 2 | `7b1a634`, `50a292b` | Dropped Three.js for WebGPU, then restored the WebGL2 path the same day |
| 3 | `683f3d6` to `e64e4ab` | Drew walls by shader, then switched to baking the original textures. The pack grew from 86.7 MB to 100.4 MB |
| 4 | `8fa3c7a`, `f776eb4` | Bridges, water surface, river reflection, and prefetching a margin ring outside the view |
| 5 | `e9ad82d` | Blocks stored back to back. Requests went from 322/489/784 to 92/134/243 and the pack from 284.7 MB to 105.4 MB. The only large saving with numbers |
| 6 | `ae40322`, `2e015e5` | A 66×70 km distant landscape from real elevation and waterways. The same view now fetched 118 detailed tiles instead of 45 |
| 7 | `23449df` | Resident city-wide overview, draw only on change, 1.6 million pixel cap, 2,650 m rule. 22 files, +1,940 lines, no description |
| 8 | `abc317b` | Ground moved from polygons to a material picture. Constants raised a day earlier were discarded |
| 9 | `4be34e1`, `e8de112` | Distant night cover, baked shade |
| 10 | `0cf1d7c`, `a64f17e`, `f720f6b` | Five-step adaptive pixel count, unified building stages, fetching only nearby roads (640 m, 420 m on phones) |
| 11 | `5439e10`, `4a44bf3` | Added 15 tiles from Ichon to Banpo, and Yeouido. The pack reached 183 tiles |

The author mixes several purposes in one commit. `108383a` is titled "remove WebGPU powerPreference warning" but is mostly night lighting. Two broken checks (`verify-scale`, `verify-ui`) were noted in a commit and never fixed. The pack is published under a hash name so Range offsets of an earlier session do not go wrong.

**Methods tried and dropped**

- The procedural material library (`603dc20`) was replaced a day later by baking the original textures (`6d5ae32`). Colors and patterns differed from the original and building color shifted when stages changed.
- The baked 360-degree horizon band (`f776eb4`) stopped being used in `ae40322`, because real terrain makes the horizon. The code that bakes and reads it stayed.
- The 120 m basemap with synthetic ridges (`ae40322`) was replaced by real elevation and waterways (`2e015e5`), and the 3.19 MB it added was cut back (`29376dc`).
- The Cloudflare Worker Range proxy that served the pack was deleted and the pack is served from R2 under a hash URL (`49197e7`).
- Polygon-draped ground and the offset constants raised just before (`07533fd`) were replaced by the material picture (`abc317b`).
- A two-tile vector road pilot (`7dc2717`) was generalized into a pack part (`f720f6b`).
- Aircraft and helicopters (`395801c`) were added and deleted the same day. The commit title gives the reason: they looked alarming rather than alive.
- Distant window lights were redone three times (`4be34e1`, `8fb2bf0`, `39ca075`). The grid ignored real windows and lit empty walls.

## 6. Where the limits of our map are

The Seoul data exists and code limits block it. They are listed in the order they are hit.

| Order | Limit | Value | Basis |
| --- | --- | --- | --- |
| 1 | Camera | The top-down view is tied to the size of the first region opened and zooms out only to 0.75 times. At Namsan the limit is 2,353 m across on a 16:10 screen (Jongno 2,533 m, Samseong 1,631 m). The ground camera goes out to 440 m from the target | [`LQ:world-real/camera.js:33-36`](../../game-map/src/world-real/camera.js#L33-L36) |
| 2 | Detailed tiles | Only tiles within 820 m of the target are built, up to 16 tiles. The draw end is 800 to 1,600 m | [`LQ:world-real/tile-world.js:76-78`](../../game-map/src/world-real/tile-world.js#L76-L78), [`82`](../../game-map/src/world-real/tile-world.js#L82), [`937-941`](../../game-map/src/world-real/tile-world.js#L937-L941) |
| 3 | Far ground | A 7.2 km square that follows the target (3.6 km to the edge). The data itself is the full 38.4 km square | [`LQ:world-real/far-ground.js:8`](../../game-map/src/world-real/far-ground.js#L8) |
| 4 | Far building boxes | All 333,625 buildings are fetched but only those within 2,600 m of the target are drawn. Namsan 41,257 buildings, Dongdaemun 56,029 | [`LQ:world-real/far-ground.js:10`](../../game-map/src/world-real/far-ground.js#L10), [`217-244`](../../game-map/src/world-real/far-ground.js#L217-L244) |
| 5 | Seen from the ground | Far ground and boxes appear only while nearby tiles are not built yet. Otherwise only a ring of ridges out to 20 km is drawn, with no buildings | [`LQ:world-real/tile-world.js:1077-1096`](../../game-map/src/world-real/tile-world.js#L1077-L1096) |

The far building box data (`boxes-*.bin`, 9 bytes each, 3.0 MB) covers part of 18 districts across 17.3 km east-west by 15.5 km north-south. Raising only `boxReach` gives 330,316 buildings and about 3.3 million triangles within 10 km of Namsan, because a building takes 10 triangles and has no stages. On top of that the CPU rewrites 12 floats (48 bytes) per building every 240 m of movement, about 16 MB uploaded. As LQM does, only large buildings go into fixed buffers and the rest is painted on the ground, and then the camera limit is lifted.

There are three places where our side wastes cost.

- Tiles that do not move still have their matrices recomposed on every `render`. A screen that opens a single region turned this off ([`LQ:world-real/scene.js:198`](../../game-map/src/world-real/scene.js#L198)). There is no per-tile switch ([`LQ:world-real/tile-world.js:861`](../../game-map/src/world-real/tile-world.js#L861)).
- However few trees are near, the whole buffer of that species is uploaded. There is no `addUpdateRange` to upload only the part used. The per-tile ceiling is a median of 0.22 MB and a maximum of 2.13 MB, and it does not occur while standing still.
- Shadows are redrawn each time a newly built piece is attached to the scene. Pieces keep attaching while moving, so this runs often.

Dropping Three.js was not the main reason LQM is fast. Even removing all of our 1.0 to 1.2 ms CPU time would save at most 1.2 ms of 16.7 ms.

## 7. Comparison with the Reddit comments

The [comments in the README](../../README.md) and the [technical review](REDDIT-REVIEW-20261216.en.md) were compared with what LQM actually chose.

| Comment | Content | Comparison | Our choice |
| --- | --- | --- | --- |
| _invalidusername | 95% of buildings are generated automatically from the information at hand (shape, floors, color), and only unusual buildings get a dedicated model from the outline and reference photos. Two versions: a simple one for LOD and a detailed one. 4 months for a 5 km × 5 km area, about 300 models | LQM bakes all 223,450 buildings from data and builds only landmarks separately in 3 stages. There is no building-by-building photo comparison | Buildings are generated automatically from real data; landmarks get dedicated models in a far set and a close set |
| JohannesBonn | Comparing buildings with photos one by one cannot be kept up as scale grows. Keep only what people recognize (street layout, height, roofs, river, landmarks) and generate the rest. Praised the river reflection | LQM keeps streets, heights, river and landmarks and picks facades by land-use rules. The river is a previous-frame reflection | Comparison with the real thing for landmarks only. The river reflection is kept |
| who_bit_the_soap | The river and building density look great | LQM's building input is the same 223,450 buildings from our source | Density is kept |
| lazd | Overpasses and bridges, expanding worldwide | LQM built ramps from bridge deck records (section 4) | Adopted in the technical review |

The technical review judged that the Namsan real-world comparison check, which compares all 5,103 cases, should be narrowed. This comparison points the same way. Buildings are generated automatically, and in the building editor on the operations admin screen the real photo is placed beside the building and the facade, windows, door and roof are picked to match. Only landmarks the editor cannot match get a dedicated model. The rule that stops landmarks from turning into generated buildings, and the editor, are in the [Seoul landmark rules](SEOUL-LANDMARK-RULES-20261219.en.md).

## 8. What to adopt and what not to adopt

| Decision | Item | Reason |
| --- | --- | --- |
| Adopt | Fetch the far-stage models once on the loading screen and keep them resident | User decision (2026-12-19). LQM keeps the 9.39 MB far view resident, so the screen is not empty before new tiles arrive. All of Seoul is 34 to 39 MB (calculated) |
| Adopt | Paint small buildings on the ground without letting them vanish | LQM takes 88% of buildings out of the solid set and paints roof color and covered fraction as a picture. Triangles in the all-of-Seoul view go down |
| Adopt | 16-bit building vertices and an index buffer | Our building buffers are 221 to 232 MB (LQM 41 to 95 MB). 108 bytes per triangle against 36.7 bytes for LQM close buildings |
| Adopt | Turn off matrix recomputation for objects that do not move | Tiles do not move yet are recomposed on every `render`. This can be done while keeping Three.js |
| Do not adopt | Removing shadows | Sun-direction shadows are the basis of time-of-day looks and of the game mode draft. Their cost is cut by grouping the redraws when pieces attach |
| Do not adopt | Lowering phone resolution to 400,000 pixels | LocationQuest policy is not to hold frame rate by lowering resolution. LQM steps down in 5 steps from 1.6 million to 400,000 |
| Do not adopt | Removing shared walls | Demolishing one building leaves holes in the neighbor's wall. It conflicts with building destruction in the game mode |
| Do not adopt | Baking wall shade | Shade cast by a neighbor is baked into vertices and stays after the neighbor collapses |
| Do not adopt | Moving to WebGPU | Shaders would be hand-written twice, in WGSL and GLSL. Our CPU time is already about 1 ms, so the effect is small in this scene |
| Do not adopt | Replacing the river reflection | The river reflection is what the Reddit comments said to keep. The cost of each part could not be separated by this measurement |

Two other places to fix right away are the range of tree buffer uploads and the number of shadow redraws, both in section 6.

## 9. Tiles needed to build the rest of Seoul

A tile is 960 m and the origin is EPSG:5186 east 210,240, north 551,040. The Seoul boundary is the 606.68 km² formed by the 427 administrative dongs, and the world range is x −31,032 to 5,981 m, z −15,782 to 14,413 m.

| Item | Tiles |
| --- | ---: |
| Tiles touching the Seoul boundary | 762 |
| Tiles at least 10% inside Seoul | 713 |
| Tiles at least 50% inside Seoul | 661 |
| Tiles entirely inside Seoul | 563 |
| Tiles we have | 156 |
| Tiles still needed | 606 |
| Tiles still needed (counting the 27 tiles LQM added) | 579 |

The 27 tiles LQM added were made by a generator specific to the Han River and Yeouido area, from OSM and satellite land cover, and carry no estimate marking. By direction the 579 needed tiles are north 143, west 129, south 90, east 89, empty spots inside the survey box 87, northeast 15, southwest 14, southeast 12. By district: Gangseo 69, Nowon 59, Seocho 54, Eunpyeong 51, Gwanak 49, Songpa 44, Gangdong 43, Gangbuk 41, Guro 40, Dobong 38, Yangcheon 37, Jungnang 34, Geumcheon and Gangnam 27, Gwangjin 25, Seongbuk 24, Dongdaemun 22, Yeongdeungpo 21, Mapo and Dongjak 20, Seongdong 16, Jongno 12, Seodaemun 10, and 0 for Jung-gu and Yongsan (one tile can touch several districts, so the sum exceeds 579).

| Item | Value (calculated) |
| --- | --- |
| Pack in the LQM style | 0.84 to 0.97 GB. 233.5 MB scaled by area (3.6 times) and by tile count (762/183). The outskirts have fewer buildings and come out smaller |
| Far view (overview) | 34 to 39 MB, from 9.39 MB for 183 tiles |
| Build | 3.6 to 4.1 minutes. 183 tiles were baked in 59.6 seconds on this Mac |
| Added tile JSON of ours | average 280 KB per tile (sum of gzip layers) × 579 = about 162 MB. The estimate in the Seoul plan record is 135 to 175 MB |

The data needed is V-World integrated GIS buildings (Seoul, 2026-12-09), building register title sheets and overviews (2026-12-12), 1:5,000 contour lines, Copernicus GLO-30 elevation, urban-planning facility roads and road markings, bridges, rivers, street trees, street lamps, bus stops, OSM (2026-12-11) and administrative dong boundaries. These are already downloaded, so the new work is turning them into tile JSON.

**Problems to solve before building more**

- The LQM baking tool is tied to Seoul-only constants and to the supplement tiles (Han River, Yeouido).
- The LQM pack format is fitted to 960 m tiles, coordinates of ±640 m, chunks of 65,535 vertices and a first request of 98,304 bytes. The overview grows with the tile count and the serial requests of the first screen get longer.
- Our far-ground window ends 1.27 km inside the western end of Seoul.
- The supplement tiles have no edge layer and no lanes, humps, pedestrian overpasses or bike paths.
- The cap on tiles handled at once is 150.
- The error of the linear longitude/latitude conversion grows to about 20 m on western and northern tiles (median 7.3 m at the centers of the other 579 tiles).

## 10. LQM defects and README mismatches

**Where the README and the code differ.**

| README | Code |
| --- | --- |
| Pack 105.41 MB, 4,279 blocks, 156 tiles | 233.5 MB, 9,380 blocks, 183 tiles |
| Wall textures 13 layers, 3.47 MB | 26 layers, 5.68 MB |
| Basemap terrain 297×312 | 159×166 at 480 m spacing |
| Water simplification 8 m | 24 m |
| Tree transition at 300 m | 200 ± 24 m |
| Tree triangles 130 and 26 | 202, 148, 136 and 92 |
| Default time 8:08 | 8:06 |
| Cancelling running jobs, LRU 190 | No cancel code; the 150 cap means 190 never takes effect |
| Landmark duplicates "10 cm 90%" | 0.25 m grid ±1 cell |
| Baked horizon panorama | Baked but never read ([`LQM:backend.js:789`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/backend.js#L789)) |

**Code defects.**

- The build stops if a ground chunk exceeds 65,535 vertices. The current maximum is 51,672 ([`LQM:make_lqm.py:1101-1102`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/make_lqm.py#L1101-L1102)).
- A tile load that fails once is never retried ([`LQM:state.js:206`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/state.js#L206), [`landmarks.js:61-70`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/landmarks.js#L61-L70)).
- The directory is short by 24,224 bytes, so 118,432 bytes are requested again after the first request ([`LQM:pack.js:37-38`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/pack.js#L37-L38)).
- The block cache is FIFO and is freed on the main thread ([`LQM:pack.js:162-185`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/pack.js#L162-L185)).
- Sloped roofs do not follow the outline, so roofs of L-shaped and T-shaped buildings stick out of the building ([`LQM:make_lqm.py:229-236`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/make_lqm.py#L229-L236)).
- The error message is garbled ([`LQM:viewer.js:725`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/viewer.js#L725)).
- The near-plane floor is 2 m, so the first 2 m in front of the camera is cut at ground level ([`LQM:state.js:84-88`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/state.js#L84-L88)).
- Of 11,696 buildings in the supplement tiles, 8,073 (69.0%) are low-rise houses filled in by rule, and their construction years carry fake values of 1990 to 2011.
- The error of the linear longitude/latitude conversion is 26 to 47 m in x at the Seoul boundary.
- Night window lights are synthetic values.

## 11. What was not confirmed

| Item | Status |
| --- | --- |
| Frame, CPU and GPU time on phones | Not measured |
| Precise comparison of GPU time between the two viewers | The GPU clock changes when the load is low, so no comparison is possible. Re-measuring the same view differed by 1.8 to 2.4 ms |
| Ranking of GPU cost by part (buildings, trees, water, post-processing) | The control of the one-at-a-time test wobbled by ±2.5 ms, so no ranking can be made |
| Time to fetch the far view on a loading screen | The size for all of Seoul is calculated and has never been fetched |
| Actual size of the 762-tile pack and far view | Proportional calculation. The outskirts have lower building density and may come out smaller |
| 2 of our 156 Seoul tiles missing from the building and tree counts | The layer file names differ, so only 154 were read |
| Number of decks whose ramps do not reach deck height, and approaches that climb over 12.75 m | Not calculated |
| Effect of land-use boundary discontinuities and fake years on the screen | Not looked at on screen |
| Whether the WGSL and GLSL shaders give identical results everywhere | Read only |
| Landmark extraction time | About 710 spots × at least 15 s = 3 hours or more (calculated). Not run |

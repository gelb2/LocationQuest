# Map Building Tools

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../game-map/tools/README.md)

[Guide](../../CANONICAL.en.md#document-tiers) · [LocationQuest PRD LQ-05](../../PRD.en.md#first-trial-scope) · Canonical spec: [3D Asset Generation, Layering, and Assembly](../../design/ASSET-BUILD-CANON.en.md#terrain-and-model-creation)

| Tool | Output | Relevant Canonical Spec |
| --- | --- | --- |
| [`geography/`](../../../game-map/tools/geography/) | Downloads of public-sector and openly available source data, region collection list, scene handoff package, terrain tiles, build records | [Processing Workflow](../../design/TERRAIN-DATA-CANON.en.md#data-processing) · [Terrain Tiles](../../design/TERRAIN-DATA-CANON.en.md#terrain-tiles) |
| [`geography/regions_from_tiles.mjs`](../../../game-map/tools/geography/regions_from_tiles.mjs) | Course regions cut from terrain tiles (region data, empty borders, region and tile lists, and neighborhood names) | [Decisions for Adding Regions](../../design/TERRAIN-DATA-CANON.en.md#rules-for-adding-regions) |
| [`capture.mjs`](../../../game-map/tools/capture.mjs) | Screenshot sheets of the built map, location images, and measurements under mobile conditions | [Processing Workflow](../../design/TERRAIN-DATA-CANON.en.md#data-processing) · [Map Data Build Skill](../../agents/skills/build-locationquest-region/SKILL.en.md) |
| [`shots.mjs`](../../../game-map/tools/shots.mjs) | A map [location list](../../../game-map/src/mapped/shots.json) built from photo spot names, numbers, and positions in `db/places` | [Photo Spot Appearance](../../design/GRAPHICS-RENDERING-CANON.en.md#how-photo-spots-look) |
| [`player-shapes/`](../../../game-map/tools/player-shapes/bake.mjs) | The list of triangles drawn for each distance level of the player tank and turrets | [How the player tank is drawn](../../design/RENDERING-STRATEGY-CANON.en.md#how-the-player-tank-is-drawn) |
| [`film/`](../../../game-map/tools/film/) | The game mode ARGOS intro video and screening page | [Scene list](../../../game-map/tools/film/README.md#장면표) |
| [`build_bridge.py`](../../../game-map/tools/build_bridge.py) | A footbridge and flags for the experimental scene, built in Blender | [Asset Handoff](../../design/ASSET-BUILD-CANON.en.md#handoff) · [Rigging](../../design/RIGGING-CANON.en.md) |
| [`build_surfaces.py`](../../../game-map/tools/build_surfaces.py) | WebP material files from Poly Haven originals | [Texture and Material Creation](../../design/ASSET-BUILD-CANON.en.md#texture-and-material-creation) |
| [`extract_river.py`](../../../game-map/tools/extract_river.py) | The Gyeongancheon Stream centerline from an OSM snapshot | [Game Map Build Files](../README.en.md#production-files) |

See [Game Map](../README.en.md) for the commands to run and the order in which to regenerate the outputs.

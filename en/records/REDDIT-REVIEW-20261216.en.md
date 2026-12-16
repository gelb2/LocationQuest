# Technical review of the Reddit comments

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/REDDIT-REVIEW-20261216.md)

This review compares the suggestions on the [r/threejs post](https://www.reddit.com/r/threejs/s/b5tFcuCAKw) with the code in this repository and in [FableFlight](https://github.com/FableFlightTeam/FableFlight). The code was only read, and the map was not changed. The address of the Bonn game was not available, so that part relies on the comment alone.

| Suggestion | From | Current state of LocationQuest | Verdict |
| --- | --- | --- | --- |
| Handle overpasses | lazd, the FableFlight comment | Drawn on the ground because there is no height data | Adopt |
| Building editor | _invalidusername | None. Each building needs a code change | Adopt |
| Generate ordinary buildings, hand-model only famous ones | _invalidusername, JohannesBonn | Production is similar, but the Namsan check compares all 5,103 buildings | Narrow the check |
| Commit to a style instead of realism | JohannesBonn | 3D leans realistic, 2D is pixel art | Decide after the three items above |
| Test on a real phone from the start | JohannesBonn | Checks of the Seoul map on a real phone were never finished | Adopt |
| Scale worldwide | lazd | Building heights come from Korean public data | Only basic terrain and footprints |
| Restart from FableFlight | The FableFlight comment | Built for the web with Three.js | Not adopted. Use only its calculation |

## Overpasses

FableFlight computes bridge heights without deck height data. [Functions `lay` and `bridge_end`](https://github.com/FableFlightTeam/FableFlight/blob/23dcfe3d658e1cb943e87df42d9a35ad1d65f6a4/src/roads.rs)

1. Follow the sections tagged as bridges through connected pieces and neighboring tiles to find where each end meets the ground.
2. Join the two ground heights with a straight line and raise the middle by 1.2% of the total length, up to 5 m.
3. Keep the middle at least 6 m above the ground, tapering toward both ends.

LocationQuest [drew overpasses on the ground because deck heights were missing](../design/TERRAIN-DATA-CANON.en.md). The [Seoul assessment](SEOUL-DIAG-MAP-20261207.en.md) of December 7 already described separating levels with the OpenStreetMap `bridge` and `layer` tags and choosing display heights. Decks were built for 39 pedestrian overpasses, but the method was not applied to road overpasses. The calculation above is MIT-licensed and can be ported. Interchanges with several levels also need `layer` to separate them.

## Facades and an editor

FableFlight has [seven facade types](https://github.com/FableFlightTeam/FableFlight/blob/23dcfe3d658e1cb943e87df42d9a35ad1d65f6a4/src/shaders/facade.wgsl). Its [building generator](https://github.com/FableFlightTeam/FableFlight/blob/23dcfe3d658e1cb943e87df42d9a35ad1d65f6a4/src/buildings.rs) picks the facade and roof from land use, height, region and the roof color in satellite imagery. LocationQuest also has [facade patterns](../../game-map/src/world-real/facade-material.js) such as brick, tile, stone, panel and glass, and a [facade kit](../../game-map/src/world-real/jongno/facade-kit.js) for buildings in Jongno.

What is missing is a way to pick one building, change its facade, color, door and roof, and save the result. For the Seoul Museum of History, the downloaded building data already held the name, a 94 m × 133 m footprint and a height of 14.85 m. The [shared models by facility type](../../game-map/src/world-real/civic.js) still attached a house meant for small museums. With a settings file per building, that model could be removed without changing code.

## Difference from Bonn

The Bonn game reads roof shapes from the state's 3D building model. The Seoul building data used here has only footprints and heights. Roof shapes have to be checked against photos or chosen for display.

## Order of work if development resumes

1. Limit checks against real buildings to famous buildings and mission places.
2. Add overpass heights and level separation.
3. Build a settings file per building and an editing screen.
4. Check on a real phone, then decide on a visual style.

FableFlight's [Google photorealistic 3D tiles](https://github.com/FableFlightTeam/FableFlight/blob/23dcfe3d658e1cb943e87df42d9a35ad1d65f6a4/src/tiles3d.rs) are not adopted, because each player needs a Google key and the tiles cannot be stored on disk.

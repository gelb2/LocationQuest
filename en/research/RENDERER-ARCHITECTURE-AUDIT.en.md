# Comprehensive Map Renderer Architecture Audit

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../research/RENDERER-ARCHITECTURE-AUDIT.md)

[Record](../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../PRD.en.md) · [Canonical Spec for Render Objects and Scenes](../design/GRAPHICS-RENDERING-CANON.en.md#render-object-and-scene-responsibilities)

The audit used `a0917d1` as its baseline. It traced 66 JavaScript files in `game-map/src` through entry points and relative imports. Of those, 63 were runtime files for the live map and the preserved demo, and 3 were test files. In Next.js, the audit checked the map links from the home and course pages and the build output path.

```mermaid
flowchart LR
  User["User"] --> Next["Next.js home and course pages"]
  Next --> Entry["/game-map/ static entry point"]
  Entry --> Explorer["Real-terrain explorer"]
  Entry --> Demo["Preserved demo (scene=illustration)"]
  Sources["Manifest and 6 feature layers"] --> Loader["Size, SHA-256, and schema validation"]
  Loader --> Explorer
  Explorer --> Canvas["Canvas 2D"]
  Explorer --> WebGL["Three.js 3D"]
```

| Priority | Observed Responsibilities and Impact | Action |
| --- | --- | --- |
| High | The live 3D map handles scene assembly, DOM operations, frames, and GPU cleanup in `world-real/map.js`. The initial cleanup routine traverses meshes attached to the scene. Cleanup for separate GPU targets, lights, and event listeners is registered late in initialization. If initialization fails before then, resources already created miss that cleanup path. Reflector also disposes of its material during its own cleanup. The scene traversal can dispose of the same material again. | Register cleanup as each resource is acquired. Separate scene assembly from frame execution. |
| High | The explorer sets the candidate renderer as the active mode before restoring its lighting and selected place. If an error occurs afterward, the catch block leaves the candidate allocated and the active mode set. A retry in the same mode can exit at the initial condition check. | Switch to the candidate renderer once setup succeeds. Add regression tests for errors and rapid switches. |
| High | The live 3D map’s `structures.js` uses the same entry point to create buildings, bridge decks, and railings. Independent changes to replacement building models, bridge details, and reflection anchors overlap in the same file. `object-reflections.js` puts glass and railing anchors in a single array and also passes bridge dimensions. | Define geometry and anchors in files for each building and bridge type. Have the render effects module read only those anchors. |
| High | The live 2D map’s `objects.js` manages buildings, bridge walls, the tree canopy atlas, and depth sorting. `map.js` manages caching, pins, input, and frames. | Split building, bridge, and tree drawing by feature type. Sort the drawing list by depth before calling the drawing routines. Separate camera, pin, and gesture handling from canvas compositing. |
| Medium | The 3D `land.js` creates the elevation mesh, roads, and road markings. The 2D `terrain.js` also composites ground, waterfront, and roads. The 3D water surface already separates its mesh, normals, and shader. Vegetation, embankments, and the camera also have separate modules. | Preserve the order of the relevant layers when compositing the ground. Split out the relevant rules and modules when changing how roads are drawn or how terrain is shaped. |
| Medium | The live 2D and 3D renderers skip drawing while the tab is hidden but continue requesting RAF callbacks. On return, visual effects advance to the browser’s absolute time. The demo has its own RAF loop. | Use a shared lifecycle to manage frame scheduling and tab visibility for both live map modes. Exclude time spent hidden from the effects clock on return. |
| Medium | The preserved demo can be opened with a query parameter. The 651-line `world-3d.js` handles models, characters, lights, input, rendering, and cleanup, and the 506-line `pixel-map.js` mixes the corresponding 2D responsibilities. If only some 3D assets load, the failure path leaves the successfully loaded GLBs allocated. | Preserve the demo’s purpose while separating assembly of the map, environment, characters, and screen. Compare how live map and demo transitions handle success and failure. |
| Medium | The 3D material loader passes one object to the ground, buildings, and bridges. The files distinguish originals, data, and rendering, but there is no way to substitute a custom model by feature ID. | Link the representative models from the building exterior to-do list through the asset manifest and feature IDs. [Building Exterior To-Do List](../design/ASSET-BUILD-CANON.en.md#real-building-exterior-to-do-list) |

The 2D and 3D renderers do not call each other. Both modes share terrain coordinates, outlines, and place IDs and read static files in the browser. The audit found no calls to the quest API or database in the map runtime code. Buildings and street trees that share a material remain in GPU batches, and the original files and feature IDs for individual models are recorded separately.

## Results

### Live 3D Map and Mode Switching

Building and bridge mesh assembly now run separately, and window and railing dimensions live in each feature’s geometry module. Scene assembly for features and lights, browser rendering and input, and resource lifecycle management are separate. Resources are released in reverse order of acquisition. The Reflector disposes of its own target and material, and the scene’s shared meshes and textures are disposed of once. The explorer activates the candidate renderer after restoring lighting and the selected place. It cancels scheduled frames for the live 3D map while the tab is hidden. [Buildings](../../game-map/src/world-real/buildings.js) · [Bridges](../../game-map/src/world-real/bridges.js) · [Scene](../../game-map/src/world-real/scene.js) · [Resource Ownership](../../game-map/src/webgl-resources.js)

All 28 map tests passed. They covered releasing the remaining resources in reverse order after a partial failure and excluding elapsed time when returning to a hidden tab. The Next.js build ran. In Safari on a Mac mini, the checks verified the close-up view of Songjeong Bridge, evening lighting, and preservation of the selected place and lighting after switching 3D→2D→3D. The checks did not trigger an actual context loss in Safari.

### Live 2D Map

Building walls and windows, bridge decks and railings, and the tree atlas moved to their respective files. The feature list and depth order are built once when the scene opens. The screen calls the camera, pin, pointer, and compositing layers and uses shared frame scheduling. [Buildings](../../game-map/src/pixel-real/building.js) · Bridges (`bridge.js`, removed in 36ea8d0) · [Trees](../../game-map/src/pixel-real/tree.js) · Compositing (`layers.js`, removed in 36ea8d0)

All 29 map tests passed. The new tests distinguished a short press that selects a place from a drag and verified that pointer callbacks are removed when the screen is disposed of. In Safari on a Mac mini, the checks verified selection of Songjeong Bridge, the close-up view, the switch to evening lighting, the return to the previous viewpoint, and the switch to 3D. The automation tool could not locate the Safari window coordinates, so map dragging was verified with a Node pointer test.

### Preserved Demo

Assembly of the original bridge and poses, buildings, facilities, trees, water, walking routes, and characters moved out of the 3D entry point into separate modules. The 2D demo now separates city background compositing, bridges, features, shadows, and water reflections. The checks verified scene activation and shared frame scheduling. If the preserved 3D demo fails to load, it now also cleans up any GLBs that have already loaded. [Demo Modules](../../game-map/src/illustration/)

In Safari on a Mac mini, the 2D demo opened, the waterfront footbridge was selected, and the view switched to 3D. The checks verified arrival at the footbridge, the character and bridge in the close-up view, and the evening reflections. The live 3D terrain map was also reopened in the same build.

### Terrain and Road Separation and Safari Context Recovery

The 3D elevation mesh is now separate from roads and road markings. The explorer offers the option to reopen the map even if renderer cleanup fails. In the Safari developer console on a Mac mini, `WEBGL_lose_context` triggered context loss on the local 3D canvas. The explorer displayed `3D 지도가 중단됐습니다` (The 3D map stopped) and the reopen button. Clicking the button restored the 3D canvas, the selection of Songjeong Bridge, and evening lighting. The console warning caused by forcing context loss again on an already lost context was also removed. [Terrain Mesh](../../game-map/src/world-real/terrain-mesh.js) · [Roads](../../game-map/src/world-real/roads.js)

## Remaining Checks and Structural Work

- Once the source assets and their permitted scope of use are confirmed, link each real building’s facade model and entrances by feature ID. The current building module groups walls and roofs from the source outlines by material. [Building facade production](../design/ASSET-BUILD-CANON.en.md#real-building-exterior-to-do-list)
- The current 3D mode triangulates water surfaces and rebuilds building and road geometry every time it reopens. When switching to a static assembly for each version of the source data, compare initial load time, reopen time, and data transfer volume. Measure the cost of close-up geometry for representative buildings and trees again in the web build and on mobile devices.
- We checked the structure of the 2D and 3D scenes and some failure paths. The comparison of real buildings, bridge approaches, and water surfaces against the OPEN CRAB benchmark still needs more geometry, material, and mobile checks. We ran the browser checks for this structural change in Safari on a Mac mini.

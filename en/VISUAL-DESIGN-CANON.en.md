# LocationQuest Visual Design Canonical Spec

[안내](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../VISUAL-DESIGN-CANON.md)

[Canonical spec](CANONICAL.en.md#document-tiers) · [PRD LQ-05](PRD.en.md#first-trial-scope)

The first map shows **the course of Gyeongancheon Stream, its bridges, and the market entrance**. The player view moves across a [pixel-art neighborhood map](design/UI-CANON.en.md#game-board) of the real city of Gwangju. Players choose a route, find the real entrance on the map, and submit a photo within the time limit. View mockups and deliverables on the [design review site](../design-review/index.html).

| Canonical spec | Scope |
| --- | --- |
| [UI](design/UI-CANON.en.md) | Route, quest, camera, results, and operations screens, responsive layouts, buttons, typography, UI states, and touch interactions |
| [Graphics rendering](design/GRAPHICS-RENDERING-CANON.en.md) | 2D layers and pins, the Three.js camera, [lights, reflections, shadows, and particles](design/LIGHTING-EFFECTS-CANON.en.md), runtime cost on mobile, and quality checks |
| [3D map rendering strategy](design/RENDERING-STRATEGY-CANON.en.md) | Level of detail by distance, view-frustum culling, resolution on slower devices, research findings, and experiment results |
| [3D asset creation, layering, and assembly](design/ASSET-BUILD-CANON.en.md) | Source assets and web exports for terrain, bridges, and buildings, UVs, PBR, textures, assembly, and anchors |
| [Rigging workflow](design/RIGGING-CANON.en.md) | Pivot, shader, and skin selection, bone weights, animation clips, baking, and browser playback checks |
| [Color palette and style](design/COLOR-TONE-CANON.en.md) | Teal water and gray-green surfaces, yellow routes and actions, status colors, contrast, and 3D color management |

[Graphics rendering](design/GRAPHICS-RENDERING-CANON.en.md) defines the minimum quality bar for 2D and 3D graphics (the Heavy Mech series and OPEN CRAB), what to compare, and the adoption criteria. Apply the [LocationQuest writing skill](agents/skills/write-locationquest-text/SKILL.en.md) to UI, quest, and report copy. [Web architecture](WEB-ARCHITECTURE-CANON.en.md) · [Three.js adoption criteria](THREEJS-ART-PRODUCTION-CANON.en.md)

By default, the 3D map lighting follows the current local time in Gwangju. We compared morning fog, midday, sunset, and night after rain side by side with OPEN CRAB at the same location. Photo spots and paths were clear in all four conditions. Use morning light for location stills. The low sun lights the scene from the side, making the outlines of buildings and trees clearest and keeping signs and paths visible. If morning light leaves the main character in shadow or a wall blocks them from view, use midday light and record the still under `stills.day` in the [production record](../game-map/geodata/builds.json). [Creating location stills](agents/skills/build-locationquest-region/SKILL.en.md#5-place-images) [Lighting for four times of day](design/LIGHTING-EFFECTS-CANON.en.md#lighting-at-four-times-of-day)

Use the same scene version from [Terrain data and renderer handoff](design/TERRAIN-DATA-CANON.en.md) for real-world terrain and features.

Review the canonical specs, UI diagrams, and production files on the local review site. The [Gyeongancheon Stream game map](game-map/README.en.md) renders a section of the stream in 2D and 3D using OSM waterway data. Verify the coordinates and access for the paths and locations placed in the game before using them for on-site guidance.

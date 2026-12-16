# Comparison of Development Approaches

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/IMPLEMENTATION-OPTIONS-20261202.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-02 · [LocationQuest PRD](../PRD.en.md)

This table compares existing development experience and implementation evidence. It does not establish feasibility or settle technology choices for a game that has yet to be proposed.

## Criteria to Evaluate Separately

| Criterion | Options to consider | What to check in existing materials |
|---|---|---|
| Game space and viewpoint | Movement on a plane, side-scrolling, top-down view, fixed 3D view, free 3D camera | Camera, input, depth, collision, and map production effort |
| Visual style | Pixel art, high-resolution 2D, sprites rendered from 3D, low-poly art, 3D with materials and lighting | Readability at actual display size, artwork and animation for each direction, and revision costs |
| Runtime technology | Existing C++ core approach, Unity, Three.js on the web, a new technology stack | Available code, tools, and asset pipelines, and what else needs to be implemented |
| Delivery platforms | Browser and PWA, iPhone/iPad, Android, desktop | Evidence for input, save functionality, offline use, updates, and performance on physical devices |

Pixel art is a visual style. Three.js is a runtime option. You can also render 3D models from a fixed viewpoint and use them in a 2D game. These options can be combined.

## Comparison Based on Existing Evidence

| Development approach | Existing foundation | Requirements it may suit — conditional assessment | What still needs checking |
|---|---|---|---|
| 2D sprites + C++ | Combat, progression, save functionality, parts assembly, and multiplatform hosts from HeavyMach 1·2·MachDefense | 2D combat, unit assembly, and single-player gameplay similar to the existing restored games | Isolating code tied to game-specific data, adding new rules, screens, and content, and running on target devices |
| Pixel-art 2D | Experience displaying small images from the original games, handling parts and frames, and sizing new units for small displays | Games that remain readable at low resolutions with few directions and frames | Produce concept art, palettes, and animations in the new style. Playback of restored assets does not establish the ability to create an entire pixel-art set from scratch |
| 3D production → 2D output | Blender production tools and research on how sprites are assembled and used | Games with a fixed viewpoint that need images for many directions and parts | Render frames with a defined camera and lighting setup, and check pivots, alpha, downscaling, and frame-to-frame jitter. The full automated rendering pipeline for a new game was not run during this review |
| Unity real-time 3D and fixed-view 3D games | Blender source files → baking → publishing to Unity → Campaign, plus past records of combat and mobile runs | Projects that can build on experience with 3D assets, game components, and native development | Check the recovery checkout, verify that LFS and bake inputs are complete, and reproduce the current build. The earlier graphics goals and 32 failures do not count as completed work |
| Three.js web 3D | In-house harbor-scene, loading GLB assets from Blender, navigation calculations, stop and reset controls. OPEN CRAB and Sakura research | Early browser prototypes of small spaces, interactions, and visuals | Complete game rules, collision, progression, save functionality, touch controls, mobile performance, and resource cleanup when re-entering. Rendering a Three.js scene does not establish a complete game engine |
| New C++ real-time 3D | Existing C++ game core, platform porting experience, and a separate graphics test proposal | Projects that must retain shared C++ game rules and direct native output | Implement a 3D asset loader, depth handling, camera, materials, lighting, animation, and other features separately. The research test using the same scene on native and web was not run |
| Other 2D or 3D engines or web libraries | This review of subrepositories found no product evidence | Consider these when the new requirements clearly favor another technology over the existing approaches | Check the official documentation available at the time and run a small test. This review alone does not validate these options |

Evidence: [Review of three games and Unity](PROJECT-REVIEW-20261202.en.md), [3D production pipeline research](../../references/GameDevResearch/research/external-webgames-20261108/report.md), [Graphics plan](../../references/GameDevResearch/docs/autonomous-graphics-plan.md).

## Development Effort by Approach

In 2D, costs come from the frames needed for each direction and state and the rules for assembling them. Pixel art requires checking that silhouettes remain readable on small screens and that movement works at the pixel level. Downscaling high-resolution artwork alone does not complete pixel-art production.

3D production also requires checking UVs, materials, lighting, moving parts, collision, camera behavior, and in-game scale. The Unity research recorded costs from geometry details that were invisible on small screens, Boolean and UV rework, missing production outputs, and gaps in how the game used those outputs.

Even when a web game can be delivered through a link, touch controls, browser audio, save functionality, memory use, offline behavior, and updates each need testing. Existing C++ web and PWA experience can inform those tests. Integrating that code as-is with Three.js does not establish support for those features.

The evidence does not establish that we have a complete engine ready to reuse as-is across genres. Once requirements arrive, decide what to extract from code tied to game rules, asset IDs, or screen layouts. Check the terms for using the code and the terms for using the original artwork and audio separately. This collection of materials grants no new permission for reuse.

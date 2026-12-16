# Chapter 0. Before You Read: Graphics Terms and Concepts Used in This Project

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../records/briefing-20261209/prerequisites.md)

[Record](../../CANONICAL.en.md#document-tiers) · 2026-12-09 · [LocationQuest PRD](../../PRD.en.md) · [One-Page Technical Brief](summary.en.md)

2026-12-09 · Reference commit: develop `9f5c65e8` (2026-12-09 13:39 KST). This document draws on the code, canonical spec, and verification records at that commit. The user instructions come from that day's work session records (Codex and Claude sessions outside the repository). All times are Korea time. Figures follow the numerical ledger (LEDGER.md). Links use paths relative to the repository root.

**For every frame, the GPU draws the 3D scene by applying images (textures) to shapes (meshes) and lighting them. On a large map, half the work is reducing how much the GPU has to draw.** The user instructed us to “join several meshes and apply textures instead of carving the shape from a single mesh” and to “draw less detail at a distance, as other 3D games do.” These instructions correspond to modular assembly and texture blending, and to LOD and draw distance, respectively. Both are implemented in the code. Rigging (using a skeleton to bend a body) appears only on the pedestrian bridge flag in the test scene. Topology (how faces connect) comes into play in triangulation, outline simplification, and normal handling.

## 1. Reading Order (5 Things to Know First)

1. **A single frame contains hundreds of thousands of polygons.** Buildings, terrain, water, and trees all go to the GPU as triangles. A single ground-level view of Gyeongan Market contained 637,578 polygons.
2. **Draw calls tend to become a bottleneck before polygon count does.** A draw call is a request from the CPU for the GPU to draw something. This is like the increase in compositing cost when UIKit has many layers.
3. **Phones have tight frame time and memory budgets.** This project budgets 16.7ms per frame (60 frames per second) and 750MB per Safari tab on iPhone.
4. **Draw distant objects in less detail and skip objects outside the view.** This is where LOD, culling, fog, and tile streaming come in. The idea is similar to how UITableView creates only the cells it needs to display.
5. **Draw identical objects together and reuse objects you have already created.** This is instancing, batching, and object pooling. The idea is similar to cell reuse (`dequeueReusableCell`).

## 2. Basic Graphics Glossary

### 2.1 Four Basics: Vertices, Triangles, Tris, and Polygons

| Term | Meaning | Simple Analogy | LocationQuest Example |
| --- | --- | --- | --- |
| vertex | A point in 3D space. It has coordinates (x·y·z) plus color, UV coordinates (where to sample the texture), and a normal (which direction it faces). Shown as Verts in Unity's Stats window | A note at a corner of a paper model that says which color and pattern to use and which way it faces | One building wall = 4 vertices. On 12-05, a single water surface mesh for Paldang Lake had about 900,000 vertices |
| triangle | A face formed by joining 3 vertices. Triangles are the only unit the GPU draws for surfaces. Quads and other polygons are split into triangles before drawing | Building a paper model entirely from triangular pieces | One building wall = 2 triangles. Roofs are built by splitting the outline polygon into triangles (triangulation) |
| tris | Short for the triangle count. Shown as Tris in Unity's Stats window and as `renderer.info.render.triangles` in Three.js | The number of triangular pieces in a paper model | Ground-level view at Gwangju Bus Terminal: 1.09 million → 770,000 tris after drawing the river's planar reflection only when visible |
| polygon | A shape with multiple sides. The GPU splits every face into triangles to draw it, so game developers often use polygon count and triangle count interchangeably. Models with fewer polygons are low-poly, and models with more are high-poly | “How many polygons are in this model?” means “How many triangular pieces does it use?” | On 12-05, the version that drew the entire map together used 597,000 polygons. The ground-level view at Gyeongan Market used 637,578 polygons |

**How the four terms fit together.** Vertex → triangle (3 vertices) → mesh (a group of triangles) → material and texture (how to shade the mesh) → an object on screen. The tris or polygon count measures how much geometry the object adds. A higher count gives the GPU more work each frame. The draw call count in Section 2.3 often becomes the bottleneck first (12-05 experiment: performance dropped when the polygon count fell from 597,000 → 408,000 but draw calls rose from 76 → 223).

**Shared vertices and index buffers.** A quad consists of 2 triangles. Giving each triangle its own vertices takes 6 vertices. Sharing the 2 vertices along the common edge brings the total to 4. The index buffer lists vertex indices, as in “triangle 1 uses vertices 0·1·2, and triangle 2 uses vertices 0·2·3.” The vertex buffer is the array that stores the vertices themselves. In LocationQuest's terrain, neighboring triangles share vertices on a heightmap grid and connect them through an index buffer. Buildings store separate vertices for each triangle and use no index buffer. The faces where walls meet roofs have different normals (directions), so those edges need separate vertices anyway. This approach also reduces large copies during mesh construction. [Terrain](../../../game-map/src/world-real/terrain-mesh.js) · [Geometry](../../../game-map/src/world-real/geometry.js)

**Diagram data for one quad with 4 vertices and 2 triangles**

| Vertex | x | y | Notes |
| --- | ---: | ---: | --- |
| v0 | 0 | 0 | Bottom left |
| v1 | 4 | 0 | Bottom right |
| v2 | 4 | 3 | Top right |
| v3 | 0 | 3 | Top left |

| Triangle | Vertices (in index buffer order) | Notes |
| --- | --- | --- |
| t0 | v0, v1, v2 | Lower-right half |
| t1 | v0, v2, v3 | Upper-left half |

The shared edge is v0–v2 (the diagonal). The index buffer is `[0, 1, 2, 0, 2, 3]`, and the vertex buffer holds 4 vertices. Storing vertices separately takes 6 vertices, with v0 and v2 each stored twice.

### 2.2 Meshes and Shading

| Term | One-Line Definition | Analogy (Everyday Life or iOS) | Where LocationQuest Uses It |
| --- | --- | --- | --- |
| face | A surface bounded by vertices. Usually a triangle in a game mesh | One side of a paper model | Each edge of a building's outline gets a wall made of 2 triangles |
| mesh | A group of triangles plus its material. One object drawn on screen | A `UIView` (shape + style) | Each tile has a mesh per material [Tile Construction](../../../game-map/src/world-real/tile-world.js) |
| geometry | The shape of a mesh (its list of vertices and triangles). In Three.js, `BufferGeometry` | `UIBezierPath` | Buildings, terrain, and water [Buildings](../../../game-map/src/world-real/buildings.js) · [Terrain](../../../game-map/src/world-real/terrain-mesh.js) |
| topology | How vertices and faces connect, including holes, shared edges, and creases | Where you join or cut the paper when making the same shape | Used implicitly. See Section 3 below |
| extrude | Extend a footprint upward by a given height to form walls and a roof | Stretching cookie-cutter dough upward | The basic shape of every building |
| texture | An image uploaded to the GPU and applied to faces to give them color and surface detail | A `UIImage` uploaded to the GPU | 12 PBR textures, splat maps, and signs [PBR Textures](../../../game-map/src/surfaces.js) |
| UV | Coordinates that tell each point on a face where to sample the image | How you orient wrapping paper on a box | Building UVs use tenths of a meter. Ground textures use the Gwangju city grid in meters |
| material | Settings for color, roughness, metalness, and how the surface responds to light | The background color, border, and shadow settings on a `CALayer` | Facade panels (12-05, 10 → 12), ground, water, and glass [Facades](../../../game-map/src/world-real/facade-material.js) |
| shader | A GPU program that computes the final color of vertices and pixels | Writing a Core Image filter that runs directly on the GPU | Ground, water, fog, window depth, and tree impostors [Ground](../../../game-map/src/world-real/terrain-shader.js) · [Water](../../../game-map/src/world-real/water-shader.js) |
| normal | The direction a face points. It determines how much light the face receives | How far you tilt a sheet of paper toward the sun | All meshes. Cars and rocks use split normals at creases to create hard edges (`toCreasedNormals`) |
| normal map | An image that changes the normal at each pixel to make a flat surface appear bumpy | An illusion of depth drawn on flat paper | PBR textures for concrete, dirt, grass, and metal, plus water ripples [Water Ripple Normals](../../../game-map/src/world-real/water-normal.js) |
| texture atlas | A single large image containing several smaller images | A sprite sheet or image asset catalog | Atlas for transit stop names and public building signs, 2788 → 2258 lines [Atlas](../../../game-map/src/world-real/print-sheet.js) |
| GPU texture compression | A format the GPU can read directly in compressed form (ETC2, BC1, and others) | Compact like HEIC, with direct GPU access | 12 PBR textures in ETC2 and BC1. GPU texture memory went from 289.7 → 273.1MB [Texture Generation](../../../game-map/tools/build_surfaces.py) |
| mipmap | A precomputed copy of a texture, with each successive level half the size. Distant surfaces sample smaller versions | The reverse of `UIImage`'s @1x·@2x·@3x scale sequence | PBR textures, splat maps, and signs all include mipmaps |
| heightmap / DEM | A grid that stores an elevation in each cell (digital elevation model) | An Excel sheet with an elevation above sea level in every cell | A 12m heightmap built from Gwangju city contour lines. Distant LOD terrain uses 75m resolution [Elevation Calculation](../../../game-map/tools/geography/elevation.py) |

### 2.3 Lighting and Rendering Cost

| Term | One-line definition | Analogy (everyday life or iOS) | Where LocationQuest uses it |
| --- | --- | --- | --- |
| Key light · directional light | The key light is the main light in a scene. A directional light casts parallel rays from one direction, like the sun | The sun | Four [lighting setups](../../../game-map/src/world-real/lighting.js) for morning, midday, sunset, and night |
| Ambient light | Even light from the sky and surroundings that keeps shadows from turning pitch-black | The brightness of an overcast day | Provided by hemisphere lighting and an environment map |
| Hemisphere light | Ambient lighting with sky color from above and ground color from below. Downward-facing surfaces pick up the ground color | Two large light panels, one overhead and one on the floor | [Lighting](../../../game-map/src/world-real/lighting.js) with sky and ground colors for each time of day |
| PBR (physically based rendering) | Calculates how light interacts with a surface using material properties such as color, roughness, and metalness. Three.js `MeshStandardMaterial` | Choose a material and its response to light follows | [Materials](../../../game-map/src/world-real/materials.js) for terrain, walls, glass, and cars |
| Specular · reflection | Light reflected off smooth surfaces, showing light sources as highlights and surroundings as reflected images | A sign reflected in a wet road | Glass, water, and wet roads |
| Environment map | An image of the surroundings used for reflections, prefiltered to different blur levels for different roughness values (PMREM) | A 360° panoramic photo | A custom environment map depicting the sky, the sky toward the sun, and the rooftops opposite the sun [Environment lighting](../../../game-map/src/world-real/environment-light.js) |
| Bounce light · GI (global illumination) | Bounce light is indirect light that hits the ground or walls and brightens shaded areas. GI is how that light is calculated | Shade next to a white wall looks brighter | The ground color of the hemisphere light approximates bounce light. No real-time GI |
| Ambient occlusion (AO) | Darkens places that receive less ambient light, such as corners and contact areas | The corners of a room look darker | A contact AO layer and a post-processing effect that uses screen-space depth to darken corners. No real-time SSAO pass or lightmaps |
| Shadow map | A depth image from the sun’s point of view, used to determine where shadows fall | A depth photo taken from the sun’s position | 2048², covering only the ground visible to the camera, with each texel spanning 13~19cm [Lighting](../../../game-map/src/world-real/lighting.js) |
| Fog · draw distance | Fog blends distant colors into the color of the air. Draw distance is the distance at which rendering stops | Distant mountains look hazy | Fog hides the 800~1,600m draw distance cutoff [Fog and color](../../../game-map/src/world-real/film.js) · [Draw distance](../../../game-map/src/world-real/draw-reach.js) |
| Planar reflection | Renders the scene again from a viewpoint below the water and uses that image as the reflection | Taking a separate picture of a room’s reflection and pasting it onto the mirror | All tiles share a single planar reflection for the river. Glass uses cubemap reflections [River water](../../../game-map/src/world-real/water.js) · [Glass reflections](../../../game-map/src/world-real/object-reflections.js) |
| Emissive · bloom | An emissive color appears bright without incoming light. Bloom is a post-processing effect that spreads the glow from bright areas | A lit icon in dark mode | Interior lights in windows, signs, and streetlight bloom at dusk and at night [Streetlight glow](../../../game-map/src/world-real/lamp-glow.js) |
| Draw call | One command from the CPU telling the GPU to draw a mesh | Compositing one layer | 332 calls at ground level at Gwangju Bus Terminal, 323 calls looking down on Gyeongancheon Stream |
| Batching · mesh merging | Combines meshes that share a material to reduce draw calls | Prerendering several views into one image | Walls, roofs, and terrain are merged into one mesh per material per tile. Roof draw calls went from 252 → 228 [Buildings](../../../game-map/src/world-real/buildings.js) |
| Instancing | Draws multiple copies of the same shape at different positions in one draw call. Three.js `InstancedMesh` | Using the same cell across thousands of rows | Trees, 6 types of wall fixtures, cars, and people [Wall fixtures](../../../game-map/src/world-real/facade-props.js) |
| LOD (level of detail) | Uses models with fewer polygons for distant objects | A thumbnail in a list and the original image in the detail view | Cars 110m, utility poles 120~400m, city gates 170~190m [Visibility ranges](../../../game-map/src/world-real/detail-range.js) |
| Billboard · impostor | Represents a distant object with a single flat image rendered in advance | A painted stage backdrop | Trees beyond 82m use impostors rendered from three heights [Vegetation](../../../game-map/src/world-real/vegetation.js) |
| Frustum culling | Skips rendering objects outside the camera’s view frustum, a pyramid with its tip cut off | Skipping cell creation for off-screen rows | Built-in three.js culling plus detail culling in 120m grid cells. Renders the river’s planar reflection only when visible (441 → 332 calls) |
| Occlusion culling | Skips rendering objects hidden behind other objects | Hiding the back view when views overlap | Unused |
| Tile streaming | Splits the world into tiles, loads nearby tiles, and unloads tiles as they get farther away | Fetching data only for visible cells, plus prefetching | 556 terrain tiles of 960m each, with an 820m loading range [Tile streaming](../../../game-map/src/world-real/tile-world.js) |
| Object pooling | Creates objects ahead of time and reuses them when they would otherwise be repeatedly created and discarded | A cell reuse queue | 16 tile slots, 4 high-resolution splat map slots, and 1 planar reflection for the river |
| DPR (device pixel ratio) | The number of pixels rendered per screen point | `UIScreen.scale` | Uses the smaller of the device’s value and 2. When rendering slows down, scales to 80% of the current value at each step (dynamic resolution) [Resolution scaling](../../../game-map/src/world-real/frame-budget.js) |
| Frame time | The interval between displayed frames. p95 marks the cutoff for the slowest 5% | Measuring hitches in Instruments | Target 16.7ms (60 frames per second) |
| Rigging · skinning | Gives a mesh a skeleton and assigns vertices to bones so the mesh bends as the bones move | Adding wire joints to a doll | Used only for the footbridge flag in the test scene (2 bones). Absent from the live map |
| Animation · vertex animation | Changes position, rotation, or shape over time. In vertex animation, a shader moves the vertices directly | `UIView.animate`, Core Animation keyframes | Cars move as whole objects. People, birds, trees, and waves use vertex animation. See Section 3 below |

### 2.4 Project-Specific Terms

See the [graphics terminology mapping](TERMS-MAP.en.md) for the full list (current wording → standard industry terms).

| Term | Meaning | Closest industry term |
| --- | --- | --- |
| OPEN CRAB | A public 3D web game (Three.js) analyzed by GameDevResearch. It sets the minimum quality bar for 3D graphics. We compared same-size screenshots side by side 8 times (12-03 1, 12-05 3, 12-06 4) | Reference |
| HeavyMach series | 2D pixel-art games in the same hub repository (HeavyMach 1·2, MachDefense). They set the minimum quality bar for the 2D map | Reference |
| Terrain tile | A unit of data covering one 960m square of Gwangju. 556 tiles | Tile, world partition cell |
| Layer file | Each tile is split by content type into 7 JSON files (`elevation`, `structures`, `street`, `mobility`, `edge`, `vegetation`, `surface`). The term "floor" is reserved for building stories | Tile content |
| Tile slot (pool slot) | A reusable slot allocated when the map opens to hold a tile. 16 tile slots and 4 high-resolution splat map slots | Object pool |
| Camera target · camera position | The camera target is the point on the ground at the center of the screen. The camera position is where the camera itself is. The 820m loading range is measured from the target, and the 330m range for nearby detail is measured from the camera position | Streaming source |
| Far-field LOD terrain | Distant scenery that uses a 75m heightmap, a ground image, and building bounding boxes to fill in areas where tiles have yet to be built and areas far away | Far-field proxy, HLOD |
| Splat map · high-resolution splat map | A terrain mask texture with painted roads, water, land cover, and contact AO. The high-resolution version has twice the resolution and is used only for tiles within 200m of the camera position | Splat map, terrain mask |
| Photo point · photo point camera position | The photo point is the coordinate used to validate photos (15m radius). The photo point camera position is where the 3D camera is placed (for example, at eye height 5~12m from a bus stop). Currently, 1 location = 1 mission = 1 photo point, with 232 locations | Camera pose |
| Hero asset | A model of the object the mission asks the player to photograph at a photo point, built in greater detail than its surroundings | Hero asset |
| Region | 2D map and place marker data for an area along a course. 12-05 11 regions → 16 regions → 12-07 29 regions. We call the 12-05 approach of opening the 3D map separately for each region the "region file approach" | — |

**Size units.** Always include the size when naming these units.

| Size | What it measures |
| --- | --- |
| 12m | One heightmap cell (80×80 per tile) |
| 75m | One far-field LOD terrain heightmap cell |
| 120m | A grid cell for culling small details and the river’s planar reflection, also used for neighborhood names |
| 240m | A grid cell for building nearby detail (16 per tile) |
| 960m | One side of a terrain tile |

## 3. Answers to User Questions

### Meshes and Textures: Original Instructions and Implementation

| Time | Original wording | In graphics terms | Implementation |
| --- | --- | --- | --- |
| 12-02 21:17 | "For 3D or isometric work in Three.js, it seems like there's a lot to figure out first, including how to layer textures, how to rig models, and how to build objects before texturing them." | Production sequence: geometry creation → texture layering → rigging | Organized into 3 canonical specs covering asset creation, layering, and assembly, rigging, and graphics rendering [Asset canonical spec](../../design/ASSET-BUILD-CANON.en.md) · [Rigging canonical spec](../../design/RIGGING-CANON.en.md) |
| 12-02 23:27 | "If we're going to use Three.js, it has to match the quality of the original harbor scene. That's why I told you to research 3D implementation techniques like texturing and rigging and document them in the canonical spec." | Compare against the original quality benchmark | Established OPEN CRAB as the minimum quality bar for 3D in the canonical spec [Adoption criteria](../../THREEJS-ART-PRODUCTION-CANON.en.md) |
| 12-02 23:58 | "Split the visual design canonical spec into UI / graphics rendering / 3D asset creation, layering, and assembly / rigging procedures / color tone and style." | Document each stage of production separately | The 12-03 00:49 commit added five canonical specs covering UI, graphics rendering, 3D asset creation, layering, and assembly, rigging procedures, and color and tone [UI](../../design/UI-CANON.en.md) · [Graphics rendering](../../design/GRAPHICS-RENDERING-CANON.en.md) · [Assets](../../design/ASSET-BUILD-CANON.en.md) · [Rigging](../../design/RIGGING-CANON.en.md) · [Color and tone](../../design/COLOR-TONE-CANON.en.md) |
| 12-03 00:05 | "The graphics quality bar is the original in the Three.js research repo. If it doesn't reach that level, we won't use it. Put that in the canonical spec." | Minimum bar for adoption | Recorded in the canonical spec as "Use Three.js in the product only after verifying that it matches the quality of the original." [Adoption criteria](../../THREEJS-ART-PRODUCTION-CANON.en.md) |
| 12-03 00:08 | "Hey, the baseline for 2D is the Heavy Mech series / the baseline for 3D is OPEN CRAB." | Original references for 2D and 3D quality | The graphics rendering canonical spec opens with "Use the original Heavy Mech series for 2D and the original OPEN CRAB for 3D as the minimum quality benchmarks." Ran side-by-side comparisons using the same composition as OPEN CRAB once on 12-03, three times on 12-05, and four times on 12-06 |
| 12-03 03:12 | "Hey, for ground or water, aside from building the mesh, can't you just fill it in with layers of textures in different colors?" | Texture layering (multilayer compositing) | The terrain shader blends broad color variation, mid-scale patches, and close-up detail at different scales. It composites water, wet banks, vegetation, and contact AO from the R, G, B, and A channels of one image. Water layers run riverbed → water color → ripples → reflections → foam [Ground](../../../game-map/src/world-real/terrain-shader.js) · [Water](../../../game-map/src/world-real/water-shader.js) |
| 12-03 03:32 | "Commit every time you make a change. It looks like we need more techniques for adding intermediate layers and extra textures between textures and between objects, and for adding particles to individual objects for things like light reflections and shading. Find techniques for 2D or 3D, add more of them to the skill, and keep developing." | Intermediate layers (contact AO and wet edges), reflection particles | See the "Features Implemented with Texture Layering" table below |
| 12-03 03:43~44 | "Assume sunlight comes from the upper left, like in other 2D and 3D games. Find out how they handle object shading and light reflections when light comes from the upper left, and apply those techniques." "Assume sunlight comes from the upper left in 3D too." | One directional light with a fixed shadow direction | Committed at 12-03 03:48. In both 2D and 3D, the sun is at the upper left of the screen and shadows extend from the base of objects toward the lower right. In 3D, the sun stays fixed in world space as the camera rotates, and the ground, walls, trees, and water all sample the same shadow map. The same commit recorded 2D as the first completed version [Upper-left sunlight](../../design/LIGHTING-EFFECTS-CANON.en.md#sunlight-from-the-upper-left) · [Verification record](../../evidence/verification.en.md#upper-left-sunlight-and-the-first-completed-2d-version) |
| 12-03 03:48 | "It looks like you grabbed some open-source models instead of modeling what the buildings actually look like… Come up with a strategy for depicting the buildings accurately, including using street view." | Individual models for each feature, reference material | [Building modeling method](buildings-method.en.md) |
| 12-05 15:25 | "Do the terrain and buildings on the outskirts have fewer textures because I asked you to try reducing detail on distant assets and structures, the way other 3D games do to prevent frame drops?" | LOD (distance-based simplification), distant substitutes | At the time, the perimeter used rectangular buildings and an image for the ground |
| 12-05 15:40 | "Skip drawing areas that are completely hidden by fog, or render them with less detail, and render everything on the map with the same detail as the central region… Keep the current policy for things like cars, mailboxes, and people." | Draw distance (far clip) + fog, LOD only for small details | The 17:25 commit that day updated the PRD to say "At the same distance, everything looks the same everywhere. Only small details vary with distance." Rebuilt the 800m perimeter using the same method as inside the region |
| 12-05 15:44 | "I want everything on the map rendered in detail while maintaining 60 frames per second." | Targets for both quality and frame rate | Same standard for phones and desktops, with a p95 target of 16.7ms [Rendering strategy](../../design/RENDERING-STRATEGY-CANON.en.md) |
| 12-05 15:48 | "Do you mean using techniques like other 3D games to hide areas beyond the map that can't be rendered, or areas too far from the player's viewpoint?" | Use fog to hide the draw distance cutoff | Fog thickens at 0.55R and fully obscures the ground at R. Surfaces beyond R are left undrawn |
| No record | "Claude, if you keep carving everything out of 1 mesh like Codex, you're dead today." | Do not keep editing the scene as one monolithic mesh | The work record contains no original entry. The quote is preserved as something the user said to the briefing recipient on 12-09 |

**What matches exactly.** Small objects follow the "join and carve multiple meshes" approach. Transit stops, main entrances, bridge name stones, and fortress gates are assembled from beveled boxes and round rods and grouped together ([Parts](../../../game-map/src/world-real/parts.js)). The 3 representative buildings also use separate meshes for glass, walls, louvers, and signs fitted onto the original outlines. Surface detail, stains, water marks, and contact AO are layered over the PBR textures.

**What was implemented differently.** The units used for modeling differ from the units used for rendering. Each model is assembled from several parts, then parts that share a material are merged for rendering. Each tile uses one mesh per material for walls, roofs, and terrain. Rendering many small meshes increased the draw call count and slowed rendering (12-05 experiment: merged version 76 calls at 2.7~3.6ms, version split into 150m grid cells 223 calls at 3.4~4.1ms). The initial approach was based on the idea that "AAA games use different policies at different distances." Since the 12-05 15:40 instruction, buildings, ground, roads, and water have kept their detail regardless of distance. Only small items such as cars, people, signs, streetlights, and trees change with distance. Large features are handled with fog and draw distance, with distant LOD terrain beyond that. This differs from the industry's HLOD approach (replacing distant buildings with one combined mesh).

### Features Implemented with Texture Layering

The 12-03 03:12 and 03:32 instructions ("layers of textures in different colors," "intermediate layers between textures and between objects") were implemented in the layers below.

| Layer | What gets layered | Evidence |
| --- | --- | --- |
| Terrain detail at three scales | Blends broad color variation, mid-sized dirt and grass patches, and close-up detail sampled at different scales. The pattern is anchored to Gwangju's meter-based grid | [Terrain shader](../../../game-map/src/world-real/terrain-shader.js) |
| One surface mask | R=water, G=bank wetness, B=vegetation, A=object contact AO. A single terrain material uses these four channels to composite dirt, grass, and wet soil. Roads also receive the same contact channel | [Surface data](../../../game-map/src/mapped/surface-detail.js) · [Production record](../../game-map/README.en.md) |
| Contact AO (layer between objects and the ground) | A narrow, dark layer around building footprints and at the base of street trees. The Songjeong Bridge deck has separate contact shading at the base of 16 railing posts | [Contact mask](../../../game-map/src/world-real/contact-mask.js) · [Receiving material](../../../game-map/src/world-real/contact-receiver.js) · [Bridge deck contact shading](../../../game-map/src/world-real/bridge-contacts.js) |
| Wetness blend layer (between water and ground) | Cutting the water and ground separately leaves a sky-colored gap. A wet layer spans both sides of the boundary to fill it. The inner side sits below the water surface, and the outer side sits above the ground | [Bank layer](../../../game-map/src/world-real/bank-join.js) |
| Five water layers | Riverbed (gravel) → water color and flow → ripples (four scales) → view-angle-dependent reflections → foam and whitewater below weirs | [Water material](../../../game-map/src/world-real/water-shader.js) · [Shoreline](../../../game-map/src/world-real/shore.js) |
| Wall weathering layer | Shadows along floor bands, water stains, rain streaks, and brightness variations between repeats over the facade pattern | [Facade](../../../game-map/src/world-real/facade-material.js) |
| Grass | Grass clumps with 14 blades within 58m of the camera. The base is 0.27 times as bright as the tips | [Ground cover](../../../game-map/src/world-real/ground-cover.js) |
| Reflection particles | One batch of glints with depth testing enabled, placed at the actual coordinates of glass, the tops of railings, and the water surface | [Glass reflections](../../../game-map/src/world-real/object-reflections.js) · [Lighting and effects](../../design/LIGHTING-EFFECTS-CANON.en.md) |

### Rigging in this project

At 12-02 21:17 and 23:27, the user asked for rigging to be researched and documented in a canonical spec. At 23:58, the user asked to split the "rigging procedure" into its own canonical spec. The rigging canonical spec created at 12-03 00:49 assigns a technique to each type of motion. Doors and signs rotate around pivots. Water surfaces, flags, and branch tips use shaders. Only people and animals whose bodies bend use skeletons and weights (skinning). It documents the five steps from Blender to the browser and what was verified (2 joints, 6 vertices, and 2 clips in a synthetic export from Blender 5.2.0). The actual map has no objects whose bodies need to bend, so it uses no skeletons. Only the flag on the test footbridge has one. [Rigging canonical spec](../../design/RIGGING-CANON.en.md)

| Object | How it moves | Evidence |
| --- | --- | --- |
| Actual map | No skeletons (SkinnedMesh or Bone) or animation mixers | Search of the entire map codebase |
| Footbridge in the test scene | The GLB made in Blender has 2 flag bones and a `River breeze` clip. A three.js AnimationMixer plays the clip | [Test scene](../../../game-map/src/illustration/world-bridge.js) · [Production record](../../game-map/README.en.md) |
| Walkers | The body consists of arm, leg, and torso parts. Each part stores "joint height and swing amplitude" as vertex values. The shader uses those values to swing the limbs. The instance position updates each frame to move the whole body | [Walkers](../../../game-map/src/world-real/walkers.js) |
| Birds | Wing vertices store flap values, which the shader uses to flap the wings. The instance position changes to move the body | [Birds](../../../game-map/src/world-real/birds.js) |
| Cars | Each car moves as a whole (instance matrix). Wheels and doors stay fixed | [Traffic](../../../game-map/src/world-real/traffic.js) |
| Trees and water | The shader uses a wind value to sway the trees and computes waves over time | [Vegetation](../../../game-map/src/world-real/vegetation.js) · [Water](../../../game-map/src/world-real/water-shader.js) |

The rigging canonical spec says to "use skinning only for characters and animals that need to deform." Walkers and birds use shaders for their swinging and flapping motions, so each type can be drawn with one instanced mesh. [Rigging canonical spec](../../design/RIGGING-CANON.en.md)

### Topology in practice without naming it

| Where it is used | What the project does | Evidence |
| --- | --- | --- |
| Roof, water, and ground surfaces | Splits building outline polygons, including holes, into triangles (`ShapeUtils.triangulateShape`). Walls use 2 polygons per outline edge | [Geometry](../../../game-map/src/world-real/geometry.js) · [Water surface](../../../game-map/src/world-real/water-mesh.js) |
| Outline simplification | Simplifies polygons while preserving holes and adjacency (`simplify(…, preserve_topology=True)`). Tolerances are 0.05m for buildings, 0.35m for general surfaces, and 0.3m for streams | [Polygon cleanup](../../../game-map/tools/geography/geometry.py) · [Building joins](../../../game-map/tools/geography/official_buildings.py) |
| Polygon repair | Fixes self-intersecting outlines (`make_valid`), standardizes winding order (`orient`), and discards polygons smaller than 1㎡ | Same sources |
| Vertex sharing and indices | Adjacent terrain polygons share grid vertices through an index buffer. Buildings use separate vertices per polygon with no index buffer to reduce large copies during mesh creation | [Terrain](../../../game-map/src/world-real/terrain-mesh.js) · [Memory and stutter](../../design/RENDERING-STRATEGY-CANON.en.md#memory-and-stutter) |
| Sharp edges | Splits vertices on cars and rocks where the angle across an edge exceeds a threshold, keeping those edges from looking rounded (`toCreasedNormals`) | [Cars](../../../game-map/src/world-real/car-model.js) · [Gonjiam](../../../game-map/src/world-real/gonjiam.js) |
| Tile seams | Adjacent tiles share elevations along their common boundary. Ground, water, and roads are clipped precisely at tile edges | [Terrain tiles](../../design/TERRAIN-DATA-CANON.en.md#terrain-tiles) |
| Elongated polygons | Splits ground polygons in half when they exceed a set length so they follow the terrain | [Geometry](../../../game-map/src/world-real/geometry.js) |

## 4. Overview of all graphics concepts used in this project

| Stage | Concepts | How the project uses them |
| --- | --- | --- |
| Sources | Vector outlines, heightmaps (DEM), land cover, PBR textures | Ministry of Land, Infrastructure and Transport building data and building register, Gwangju contour lines, road surfaces, and bridges, OSM, Copernicus, WorldCover, Poly Haven CC0 |
| Geometry generation | Extrusion, triangulation, heightmaps, modular assembly, outline simplification | Building walls and roofs, 12m terrain grid, bus stop, main entrance, and fortress gate parts |
| Materials and textures | UVs, PBR materials, shaders, texture layering, normal maps, procedural textures, atlases, texture compression, mipmaps | 10→12 exterior wall panels, 3 splat maps, texture atlas, ETC2 and BC1 |
| Lighting and effects | Directional lights, ambient lights, shadow maps, fog, planar and cube reflections, emission, contact AO, post-processing | Lighting at four times of day, planar river reflections, windows at night, bloom |
| Reducing rendering load | Batching, instancing, LOD, impostors, frustum culling, streaming, pooling, DPR, Web Workers | Meshes grouped by material, 6 wall part types, tree images at 82m, 556 tiles, 16 slots |
| Measurement | p95 frame time, GPU frame time, draw calls, polygons, texture count, tab and GPU memory | Frame performance regression checks, WebKit memory in iPhone Settings |

| id | Name | Type | Column | Row | Measured data |
| --- | --- | --- | --- | --- | --- |
| src | Public data sources | Source | 0 | 0 | 65,406 buildings in GIS data |
| dem | Heightmap | Source | 0 | 1.5 | 12m grid |
| photo | PBR textures | Source | 0 | 3 | 12 CC0 textures |
| tri | Triangulation | Processing | 1 | 0 | 0.05m tolerance |
| terr | Terrain mesh | Processing | 1 | 1.5 | 80×80 heightmap |
| parts | Modular assembly | Processing | 1 | 3 | Boxes and rods merged |
| uv | UVs and texture grain | Processing | 2 | 0 | Meters ÷ 10 |
| mat | Material shader | Processing | 2 | 1.5 | 10→12 exterior wall panels |
| atlas | Atlas | Processing | 2 | 3 | 2788→2258 lines |
| comp | Texture compression | Processing | 2 | 4 | 289.7→273.1MB |
| light | Shadow map | Processing | 3 | 0 | 2048² |
| fog | Fog and draw distance | Processing | 3 | 2 | 800~1,600m |
| refl | Planar reflection | Processing | 3 | 3 | 1 planar river reflection texture |
| merge | Mesh batching | Processing | 4 | 0 | 76 vs 223 draw calls |
| inst | Instancing | Processing | 4 | 1 | 6 wall part types |
| lod | LOD impostors | Processing | 4 | 2 | Trees at 82m |
| cull | Frustum culling | Processing | 4 | 3 | 441→332 draw calls |
| stream | Streaming | Processing | 4 | 4 | 820m, 556 tiles |
| pool | Object pooling | Processing | 4 | 5 | 16 tile slots |
| res | DPR | Processing | 4 | 6 | Scale factor of 2 |
| meas | Rendering measurement | Evaluation | 5 | 3 | p95 16.7ms |

| from | to | Label | Supporting data |
| --- | --- | --- | --- |
| src | tri | Outline polygons | Includes holes |
| src | parts | Facility locations | 84 bus stops (12-05) |
| dem | terr | Grid→polygons | Matching elevations along shared edges |
| photo | mat | Color, normal, and roughness | 768² or 512² |
| photo | comp | Precompression | ETC2 and BC1 |
| tri | uv | Wall and roof surfaces | 2 polygons per edge |
| tri | mat | Building meshes | Select panels using building register values |
| terr | mat | Ground shader | Texture grain at three scales |
| parts | mat | Vertex colors | One material |
| parts | atlas | Sign text | Bus stop name signs |
| uv | mat | Texture grain scale | Gwangju grid in meters |
| mat | light | Response to light | Four times of day |
| mat | fog | Atmospheric perspective | Shadows from above 8.2→18.9% |
| mat | refl | Glass and water | Cube and planar reflections |
| mat | merge | Merge by material | Roofs 252→228 draw calls |
| mat | inst | Repeat the same shape | 1 draw call per type |
| atlas | lod | Baked impostors | Tree images at three heights |
| comp | pool | Reuse slot textures | GPU 796→917 vs 558~623MB |
| light | res | Reduce when rendering slows | Shadows 2048→1024 |
| fog | stream | Draw distance | Fetch within 820m |
| refl | cull | Only when visible | 1.09 million→770 thousand polygons |
| merge | meas | Draw calls | 332 draw calls at ground level at the terminal |
| inst | meas | Draw call count | 6 part types = 6 draw calls |
| lod | meas | Polygons | 361 thousand (detail only at close range) |
| cull | meas | Draw call count | 441→332 draw calls |
| stream | meas | Tab memory | Median 705MB |
| pool | meas | GPU memory | No increase over two laps |
| res | meas | Frame time | 80% if it exceeds 18.4ms |

[3 circuit diagrams](circuits.en.md) · [Rendering strategy](../../design/RENDERING-STRATEGY-CANON.en.md) · [Graphics rendering](../../design/GRAPHICS-RENDERING-CANON.en.md) · [Lighting and effects](../../design/LIGHTING-EFFECTS-CANON.en.md)

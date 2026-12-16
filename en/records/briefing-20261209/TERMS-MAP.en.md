# Graphics Terminology: Literal Translations and Coined Terms → Standard Industry Terms

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../records/briefing-20261209/TERMS-MAP.md)

[Record](../../CANONICAL.en.md#document-tiers) · 2026-12-09 · [LocationQuest PRD](../../PRD.en.md) · [One-page technical briefing summary](summary.en.md)

2026-12-09 · Baseline commit on develop is `9f5c65e8`. This table covers graphics and engine terminology used throughout the briefing, in the repository root’s GLOSSARY.md, in the canonical spec under design/, and in THREEJS-ART-PRODUCTION-CANON.md.

**The briefing and canonical spec use the terms in the “Standard industry term” column in place of the terms on the left.** On first mention only, include the original English term in parentheses, as in “드로우콜 (draw call).” Follow the user’s Korean spelling “메쉬” for mesh (the Korean Unity and Unreal docs use “메시”). Preserve quoted user wording and code identifiers such as `GeometryBatch`.

## Terminology sources

| Source | Terms verified |
| --- | --- |
| [Unity Korean manual — Draw call batching](https://docs.unity3d.com/kr/current/Manual/DrawCallBatching.html) | draw call, batching, static batching, dynamic batching, mesh, vertex, material, shader |
| [Unity Korean manual — GPU instancing](https://docs.unity3d.com/kr/current/Manual/GPUInstancing.html) | GPU instancing |
| [Unity Korean manual — Occlusion culling](https://docs.unity3d.com/kr/current/Manual/OcclusionCulling.html) | occlusion culling, frustum culling, renderer |
| [Unity Korean manual — LOD](https://docs.unity3d.com/kr/current/Manual/LevelOfDetail.html) | level of detail (LOD), billboard, triangle |
| [Unity Korean manual — Shadow mapping](https://docs.unity3d.com/kr/current/Manual/shadow-mapping.html) | shadow map, shadow mapping, depth texture |
| [Unity Korean manual — Normal maps](https://docs.unity3d.com/kr/current/Manual/StandardShaderMaterialParameterNormalMap.html) | normal map, normal, bump map, polygon, height map |
| [Unity Korean manual — Mipmaps](https://docs.unity3d.com/kr/current/Manual/texture-mipmaps-introduction.html) | mipmap, mipmap level |
| [Unity Korean manual — Rendering statistics](https://docs.unity3d.com/kr/current/Manual/RenderingStatistics.html) | Tris, Verts, Batches, draw call, vertex |
| [Unreal Korean docs — Hierarchical LOD](https://dev.epicgames.com/documentation/ko-kr/unreal-engine/hierarchical-level-of-detail-in-unreal-engine) | hierarchical level of detail (HLOD), static mesh, proxy mesh, draw call |
| [Unreal Korean docs — World Partition](https://dev.epicgames.com/documentation/ko-kr/unreal-engine/world-partition-in-unreal-engine) | World Partition, streaming, grid cell, loading range, streaming source |
| [Three.js docs](https://threejs.org/docs/) | `BufferGeometry` (geometry), `InstancedMesh`, `LOD`, `frustumCulled`, `renderer.info.render.triangles` |

Terms absent from this list, such as impostor, splat map, object pooling, bloom, post-processing, and frustum culling, follow common industry usage and were not verified in official Korean documentation. When choosing between two Korean forms, we followed the coordinator’s instructions for draw call, frustum culling, and shadow map.

## Four basic terms

| Current term | Standard industry term | Original English term | Notes |
| --- | --- | --- | --- |
| vertex, corner point | vertex | vertex, vert (Verts in Unity statistics) | A point with coordinates, color, UVs, and a normal |
| triangle | triangle | triangle | A face that joins 3 vertices. The GPU renders in units of triangles |
| triangle count | tris, polygon count | tris (Tris in Unity statistics), poly count, `renderer.info.render.triangles` | The GPU divides all faces into triangles for rendering, so game developers use polygon count and triangle count interchangeably |
| surface | face | face | A single face bounded by vertices, usually a triangle |
| — | polygon | polygon | Literally a polygon. In game development, polygon count = triangle count. Also used in low-poly and high-poly |

## Terminology table

| Current term | Standard industry term | Original English term | Notes |
| --- | --- | --- | --- |
| mesh (“메시”) | mesh (“메쉬”) | mesh | User’s spelling. The Korean Unity and Unreal docs use “메시” |
| group of shapes, shape | geometry | geometry (`BufferGeometry`) | Keep the code identifier `GeometryBatch` |
| number table, corner-point number table | index buffer | index buffer | A table of vertex indices used by triangles |
| vertex array, corner-point data | vertex buffer | vertex buffer | |
| corner-point color | vertex color | vertex color | |
| corner-point position | vertex position | vertex position | |
| normal, face direction | normal | normal | |
| split normals at sharp edges | hard edge (creased normals) | hard edge, creased normals | three.js `toCreasedNormals` |
| material | material | material | |
| photo material | PBR texture | PBR texture set | Color, normal, roughness, and AO maps |
| surface roughness | roughness | roughness | |
| metallic quality | metallic | metalness | |
| procedural surface texture, code-generated pattern | procedural texture | procedural texture | |
| texture layering, painting in layers | texture blending (layered material) | texture blending, layered material | |
| plan view | splat map | splat map, terrain mask texture | Project-coined term for a terrain mask texture that marks water, land cover, paved areas, and road surfaces |
| detailed plan view | high-resolution splat map | high-res splat map | Only for tiles within 200m of the camera |
| print image sheet, sign image sheet | texture atlas | texture atlas | |
| image compression, GPU compression | GPU texture compression | GPU texture compression (ETC2·BC1·ASTC) | |
| shadow chart, shadow map | shadow map | shadow map | |
| directional light, sunlight | directional light | directional light | |
| environmental light | ambient light, environment lighting (IBL) | ambient light, image-based lighting | |
| light source | light | light | |
| main light | key light | key light | The sun serves as the key light (directional light) |
| hemispherical light | hemisphere light (hemispherical light) | hemisphere light | Three.js `HemisphereLight`. Uses sky and ground colors |
| reflected light (reflection from a smooth surface) | specular, reflection | specular, reflection | Implemented with environment maps, planar reflections, and cubemap reflections |
| reflected light (light that bounces off surfaces) | bounce light, indirect light, GI | bounce light, global illumination | The hemisphere light’s ground color approximates the effect. There is no real-time GI |
| darken corners | ambient occlusion (AO) | ambient occlusion | No SSAO pass or lightmaps |
| contact shade, contact shading, contact mask | AO (ambient occlusion) mask | ambient occlusion mask | The project applies the shading with a mask baked along the outlines |
| wet embankment layer | wetness blend layer | wetness blend layer | Project-coined term |
| light glow | bloom | bloom | |
| postprocessing | post-processing | post-processing | |
| tone curve | tone mapping | tone mapping | |
| air perspective, air color | aerial perspective, height fog | aerial perspective, fog | |
| river mirror, mirror reflection | planar reflection | planar reflection (three.js `Reflector`) | |
| cube reflection | cubemap reflection | cubemap reflection (`CubeCamera`) | |
| multisampling | MSAA | multisample anti-aliasing | |
| render target | render target | render target | Keep as is |
| drawing command | draw call | draw call | Unity uses “드로우 콜” and Unreal uses “드로 콜” |
| combining, combined mesh | mesh merging, batching | mesh merge, batching | |
| draw the same shape repeatedly | instancing | instancing (`InstancedMesh`) | |
| distance-based simplification, simplified shape | LOD, LOD mesh | level of detail | |
| distant tree image, images captured at three heights | impostor | impostor | |
| image panel | billboard | billboard | |
| distant ground | far-field LOD terrain | far-field terrain proxy (similar to HLOD) | Project-coined term |
| building box | bounding-box proxy | bounding-box proxy | Rectangular box enclosing a distant building |
| boundary box | bounding box | bounding box | |
| boundary sphere | bounding sphere | bounding sphere | |
| exclude objects outside the view, exclude off-screen objects, viewing-frustum culling | frustum culling | frustum culling | The Korean Unity docs use “절두체 컬링” |
| hidden-object culling | occlusion culling | occlusion culling | |
| limit of drawing | draw distance | draw distance, far clip | |
| drawing resolution | render resolution | render resolution | |
| pixel scale, pixel multiplier, resolution scale | DPR (device pixel ratio) | device pixel ratio | Same value as `UIScreen.scale` |
| lower image quality, lower resolution first | dynamic resolution | dynamic resolution | |
| time for one scene | GPU frame time | GPU frame time | |
| frame interval | frame time | frame time | |
| height map, elevation grid, height grid | heightmap | heightmap, DEM | |
| grid square | grid cell | grid cell | Always include the size (120m grid cell) |
| piece of ground, piece | terrain tile, tile | terrain tile | |
| piece slot, cell (reusable slot) | tile slot (object pool) | pool slot | |
| detailed plan view cell or slot | splat map slot | | |
| fetch and drop, fetch as you go | tile streaming (load and unload) | tile streaming, load/unload | |
| fetch range | loading range | loading range | Unreal terminology |
| point being viewed | streaming origin (camera target) | streaming source, camera target | |
| eye (distance reference) | camera position | camera position | |
| viewpoint location | camera position for a photo spot | camera pose | The photo spot gives the coordinates used for validation. The camera position is where the 3D camera sits |
| shot where the viewpoint descends | camera fly-in | camera fly-in | |
| build the surroundings in spare time | time slicing | time slicing | |
| worker thread | Web Worker | Web Worker | |
| send to the GPU | GPU upload | GPU upload | |
| discard the copy | release the CPU copy | release CPU-side copy (`onUpload`) | |
| main subject model | hero asset | hero asset | |
| assemble parts, fit boxes and rods together | modular assembly (kitbashing) | modular assembly, kitbashing | |
| raise the shape | extrude | extrude | Raise the outline by the specified height to create walls and a roof |
| divide into triangles | triangulation | triangulation (`ShapeUtils.triangulateShape`) | |
| simplify the outline | polygon simplification | polygon simplification (`preserve_topology`) | |
| topology | topology | topology | Keep as is |
| skeleton and joints | bones and joints | bone, joint | |
| rigging | rigging | rigging | Keep as is |
| skin | skinning | skinning (`SkinnedMesh`) | |
| use a shader to move vertices | vertex animation | vertex animation | Walking people, birds, and trees |
| painted window | window painted into a texture | painted window | |
| window depth (push the glass inward) | parallax interior mapping | interior mapping | |
| layer file | layer file | layer file | General term. Keep as is |
| location image | location image (pre-rendered still) | pre-rendered still | Include the parenthetical only in graphics documentation |

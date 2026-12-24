# LocationQuest game mode plan

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/GAME-MODE-PLAN-20261219.md)

This is a plan only. Implementation starts when the user gives the instruction, and section 9 is decided then.

2026-12-19 · LocationQuest `origin/main` 288f4d92, LQM (a viewer a Reddit user built from our Seoul map) [gelb2/lqm-viewer](https://github.com/gelb2/lqm-viewer) commit `4a44bf3f`, based on the draft [`ht_03_3_3d.html`](../../references/Gemini/ht_03_3_3d.html)

**The game mode goes on top of the current Three.js Seoul map.** The first finished product is a screen where a tank drives on real roads in Jongno and a building it rams collapses. The Seoul-wide expansion uses the same map and 960 m tiles, so the two jobs run at the same time.

In line references, `LQ` is `game-map/src/`, `LQM` is a file at the LQM commit above, and `HT` is the draft file above. "Measured" means a value counted by reading the Seoul tile data with Node this time. Screens and frame rates were not measured.

## 1. Base

| Option | Decision | Reason |
| --- | --- | --- |
| **(a) Add it on the current map** | **Adopted** | Building ids, outlines, heights and footprints stay available while the game runs. Every building draws all its walls, so removing one leaves no hole in its neighbors' walls. Functions for height, road, bridge and water queries exist. The draft is also Three.js |
| (b) Switch to the LQM pack and WebGPU | Rejected | The pack has no building ids or outlines. It leaves out shared walls at bake time ([`LQM:make_lqm.py:874`](https://github.com/gelb2/lqm-viewer/blob/4a44bf3fe3293a84a08f3b33f690cad3f5775540/make_lqm.py#L874)), so a wall opens when a neighbor collapses. Shade cast by neighbors is baked into the wall vertices. There is no place to draw moving objects, and the shaders must be fixed twice, once for WebGPU and once for WebGL2. The draft's tank, enemies and effects would all be rewritten for a new renderer |
| (c) Keep Three.js and take only LQM's bake and pack | Rejected | The id, wall and shade problems of (b) follow the data. Fixing them at bake time makes a format different from the original pack. Building materials and tile lifetime management would also need new work |

**What to take from LQM later.** If the step 10 measurement shows memory or vertex transfer over the target, put 16-bit vertices and a vertex id table into our web worker. Our building vertex (a corner point of a mesh) is 36 bytes now (position 12, face direction 4, texture coordinates 8, wall edge 12), and LQM's is 16 bytes. If draw calls (a draw call is one instruction from the CPU to the GPU to draw one mesh) become the bottleneck, use cell-based culling. If the CPU is the bottleneck, move distance tests into the vertex shader. Shared-wall removal and baked wall shade conflict with destruction, so they are not taken.

**Relation to the whole of Seoul.** LocationQuest and LQM use the same 156 tiles. LQM only added 27 tiles for gaps, so switching would not produce the rest of Seoul. 762 tiles touch the borders of Seoul's 427 administrative districts (measured). Subtracting the 156 original tiles and the 27 tiles LQM built leaves 579 tiles missing, and 606 if LQM's 27 tiles are not used. The current map holds only 16 tiles, so the in-memory structure stays the same as the tile count grows. Game code uses only tile ids and building ids and does not branch on district names, so the driving range grows as tiles are added.

2026-12-19 user decision: the distant view of the whole of Seoul is downloaded once on the loading screen and the map opens when it is ready. Detailed buildings are downloaded only where the player goes close.

## 2. Building destruction

### Ids and vertex ranges

A web worker (a browser script that runs apart from the main thread) builds walls, roofs and foundations from the tile JSON. `buildingSteps` and `foundationSteps` append buildings one by one ([`LQ:world-real/buildings.js:81`](../../game-map/src/world-real/buildings.js#L81), [`118`](../../game-map/src/world-real/buildings.js#L118)), so recording the vertex count before and after each building gives a range table. The tile files and the transfer format do not change.

- Each mesh returns `[building index, start vertex, vertex count]` as a `Uint32Array`. The building id (`id`) is found from the order of `data.structures.buildings`.
- The body of one building goes into at most 4 meshes (measured, three tiles).
- Building decoration, ground-floor shops and distant roof decoration also produce range tables. Repeated parts such as outdoor units and window frames record the start and count of their list (`facade-props.js`, `roof-props.js`).

### Hiding one building

Overwrite every position value in that building's range with 0, which turns its triangles into zero-area triangles. The main pass, the shadow and the river reflection read the same position buffer, so all of them lose the building at once and the shaders do not change.

- After upload the page discards the vertex array ([`LQ:webgl-resources.js:89`](../../game-map/src/webgl-resources.js#L89)). Three 0.187 accepts a partial update only when the array being uploaded is the same size as at first. Only the largest mesh shares one zero array. A view of the needed length is attached briefly, only the range is sent with `addUpdateRange`, and the view is discarded again.
- The body vertices of one building have a median of 39 to 66 and a maximum of 1,749 in three tiles (measured). Even the largest building resends only 21 KB of positions.

### The collapse

1. A building that takes damage for the first time is rebuilt as an independent mesh by feeding only that building to the same function. The material is the same, so the look at the moment of the switch is the same. Building every building of three tiles one by one took 46 to 157 ms (measured, Node on this Mac, scene merge excluded).
2. In the frame where the independent mesh enters the screen, erase the original range in the merged mesh.
3. Use the draft's rules as they are. The damage stage changes at 65% and 32% health and the building collapses at 0. A building 16 m or lower collapses on contact, and a taller one blocks the tank and takes damage. The four methods of sinking, shattering, floors scattering and toppling stay ([`HT:2752`](../../references/Gemini/ht_03_3_3d.html#L2752), [`3434`](../../references/Gemini/ht_03_3_3d.html#L3434), [`3598`](../../references/Gemini/ht_03_3_3d.html#L3598), [`3697`](../../references/Gemini/ht_03_3_3d.html#L3697)).
4. Floor groups are made by cutting the outline at floor height. Debris is drawn as one box instance group and dust as one plane instance group. A mesh or material is not created for each piece as in the draft.
5. When it ends, release the independent mesh and place a rubble pile whose shape is always the same for the same outline and building id. The rubble height is added to the tank's ground height, and the tank climbs over it instead of passing through, as in the draft.

### Empty spaces

| Place | Handling |
| --- | --- |
| Distant buildings seen from the ground | Within the fog end of 800 to 1,600 m they are in the same tile mesh and already gone |
| Overview from above, tiles not yet built | When selecting building boxes ([`LQ:world-real/far-ground.js:217`](../../game-map/src/world-real/far-ground.js#L217)), leave out the box of a destroyed building. Matching the minimum rectangle center within 1 m, 8,410 of 8,437 buildings in five tiles match, and no building matched two boxes (measured). The tool that makes the boxes will use the id order too, which covers the 27 that did not match |
| Neighbor walls | The walls already exist. Paste a soot decal on the exposed wall |
| Ground shade made by the building | It is baked into a 4 m grid image ([`LQ:world-real/relief.js`](../../game-map/src/world-real/relief.js)). Recompute only the 18 m cells around the building and upload only that part. Until then, rubble and the soot floor cover it |
| Sunlight shadow | Redraw when the collapse starts and when it ends |
| Signboards, main gates, landmarks | A building that has a separately made model is an obstacle that does not break until step 9 |

### Keeping it when a tile is reloaded

The destroyed state lives in a table outside the tiles, `building id → {health, stage, collapse method, direction}`. At the one place where tile parts enter the scene ([`tile-world.js:856`](../../game-map/src/world-real/tile-world.js#L856) `join`), the range table is compared with this table and the building is erased. A tile that the web worker was building at the moment of a collapse is caught here too. Decoration made later is kept from appearing by putting the id into that tile's exclusion list (`replaced`, [line 369](../../game-map/src/world-real/tile-world.js#L369)).

### How much can be destroyed at once

The number is set by measurement. At one spot, increase the number of buildings collapsing at the same time to 1, 2, 4, 8 and 16, and record the frame interval p95 (the 95th longest of 100 intervals), the time to build independent meshes, the bytes sent, the draw calls and the debris count. On the slowest of the reference devices, the largest value whose p95 stays within 16.7 ms is the limit. Buildings beyond the limit wait in a queue and collapse from the next frame, one after another. The size of the debris group is set the same way.

## 3. The tank

### What is carried over

| Part of the draft | Handling |
| --- | --- |
| Track driving, ballistics, target selection, four-point body attitude | The calculations carry over as they are |
| Tank, weapon and enemy shapes and texture images | Dimensions, colors and patterns carry over as they are. Parts that move together are merged into one mesh |
| The draft's terrain, 18 buildings, lighting, screen buttons, camera | Not carried over. The real map and new controls are used |
| Projectiles, debris, dust | Only the look carries over, reusing groups made in advance |

**What to fix when moving from r128 to 0.187**

- **Color.** r128 used hexadecimal colors without conversion and 0.187 converts from sRGB to linear. Keep the draft's values with `setHex(value, LinearSRGBColorSpace)`. For images, change `encoding` to `colorSpace`.
- **Light.** The default light intensity differs by a factor of π between r128 and 0.187. Match this value in a comparison screen that reproduces the draft. In the game, the tank takes the map's sun and sky light.
- **Point lights.** Putting the draft's 5 into the scene recompiles the map material shaders. The current map has no point lights (zero search hits). The same look is made with emissive materials and glow planes.
- **Attitude.** The draft's `max(average, maximum×0.62)` multiplies the elevation above sea level by 0.62 ([`HT:8087`](../../references/Gemini/ht_03_3_3d.html#L8087)). In the draft, where the ground is near 0 m, stepping on an enemy lifts the body, but the effect disappears when the ground is only 30 m. Compute with the ground under the body set to 0.

### Contact with the ground

- **Height.** Use `world.travelAt`, which knows road slope and bridge decks. The Namsan tile spans 38 to 266 m and the Jongno tile 25 to 45 m (measured). The first stage is done in Jongno, which is flat and has 5.4 km of 17 m wide arterial road, and Namsan is used in the slope stage.
- **Bridges.** The 156 official decks 8 m or wider already have a 24 m approach slope ([`LQ:mapped/bridge-grade.js`](../../game-map/src/mapped/bridge-grade.js)). But `travelAt` always returns the deck height when the point is inside a deck ([`road-height.js:7`](../../game-map/src/world-real/road-height.js#L7)). A tank that drives under a bridge would pop up onto the deck. Choose only the layer that can be climbed from the current height, and query the bridges of neighboring tiles too.
- **Rivers.** If `world.wet` is water and there is no deck to climb onto, the tank stops at the shore.
- **Buildings.** Compare the tank's rotated rectangle with the building outline polygons. 6,208 buildings (2.9%) cross tile borders, so neighboring tiles are queried too. The 24 m grid built for height queries ([`LQ:mapped/area-index.js`](../../game-map/src/mapped/area-index.js)) narrows the candidates.
- **Alleys.** The tank is about 13 m wide and residential roads are 6 m. In an alley the tank hits the buildings on both sides. The tank is not blocked by road width.

### Camera

A new perspective camera follows the tank from behind and above and plugs in with the same shape as `mappedCamera` (`camera`, `target`, `update`). When a building hides the tank, the camera is pulled toward the tank. The map camera's pan and zoom controls are turned off during the game.

**The current map makes close signboards, shops and street lamps only after the camera has been still for 0.4 seconds** ([`tile-world.js:84`](../../game-map/src/world-real/tile-world.js#L84), [`760`](../../game-map/src/world-real/tile-world.js#L760)). Used as is, street detail would not appear while driving. During the game, remove the stillness condition and build from the 240 m cells ahead in the direction of travel.

### Controls

| Action | Computer | Phone |
| --- | --- | --- |
| Drive | WASD and arrow keys (as in the draft) | Left-hand joystick. Up and down move forward and back, left and right turn |
| Look around and aim | Mouse | Drag on the right half of the screen |
| Main gun | Space | `Fire` at the lower right |
| Missile | Q | `Missile` |
| Secondary guns | The draft's automatic aim | Automatic |

The draft has no multi-finger handling. The joystick and the aim are read separately by finger id. Buttons are at least 44 px by 44 px and sit inside the screen's safe area. The feature for dragging to change attached weapons stays on the draft page, and the game uses the draft's default loadout.

## 4. Enemy units

The draft has four enemy types. The values stay as in the draft.

| Unit | Health | Movement | Attack |
| --- | --- | --- | --- |
| Heavy tank | 180 | Roads 9 m wide or more | Main gun, machine gun |
| Armored vehicle | 75 | Roads 6 m wide or more | 30 mm autocannon |
| Attack helicopter | 45 | Circles over buildings and approaches | Autocannon, rockets |
| Fighter | 75 | The draft's dive-bombing path | Bombs |

**Routes.** The draft's enemies circle and pass through buildings ([`HT:7498`](../../references/Gemini/ht_03_3_3d.html#L7498)). A route graph is built from road centerlines. Inside a tile, use the connection method of `walkingNetwork` ([`LQ:mapped/walking-route.js`](../../game-map/src/mapped/walking-route.js)), converted to Seoul coordinates, and join tiles to each other. Of 1,396 carriageway endpoints that touch the east-west tile borders, 1,387 match an endpoint in the next tile within 0.15 m (measured). The graph of one tile takes 6 to 48 ms in Node on this Mac, so it is built in a web worker. The current car route excludes `primary` and `trunk` ([`LQ:mapped/drives.js:3`](../../game-map/src/mapped/drives.js#L3)), so the enemy route list is kept separately. A bridge records its deck layer on the route, and sections blocked by rubble get a higher cost so enemies go around. Overpasses are drawn on the ground today, so they go into the route graph after the layer separation adopted in the Reddit review comes in.

**Detection and fire.** The draft's firing range of 11 to 122 m, turret speed and fire interval stay as they are. A line-of-sight test the draft lacks is added so buildings block fire. The line is checked with building height queries and run on a different frame for each unit.

**Shells.** The draft checks one point per frame, so a shell at 78 m/s can skip up to 3.9 m at once. Instead, check the line joining the previous and new positions against ground, buildings and units. Enemy shells destroy buildings too.

**Destruction.** Turret blow-off, burnt hulls and being crushed flat are carried over as in the draft.

**Off tile.** Enemies on a tile that was released stop, and resume moving when the tile comes back.

## 5. Entry

**Ask just before entering.** When `Game mode` on the home screen is pressed, `Battle` and `Free drive` are shown while the map downloads. Both modes use the same map, tank and destruction code, and only the part that summons enemies differs. A toggle is not recommended, because turning it off while enemies are already moving needs more rules for the remaining enemies and shells.

The addresses are split into `play=battle` and `play=free`, and with no value the current map opens as it is. Game code is downloaded only when this value is present. The advertising module is downloaded the same way ([`LQ:world-real/map.js:151`](../../game-map/src/world-real/map.js#L151)).

## 6. Sound

| When | What goes in |
| --- | --- |
| Step 1 | The draft's synthesized engine and collapse sounds. They start after the first touch or key press |
| Steps 3 to 7 | The draft's synthesized sounds are connected to separately controlled channels for gunfire, explosions, enemies, collapses, screams and background music, with distance and direction |
| Step 8 | As the project lead's note says, listen to Dust Front RTS as the reference and make low, heavy gunfire and explosions and lo-fi background music. The draft's `TODO(MediaRoom)` spots are replaced with the new audio. The original game's audio files are not included |

Only a set number of sounds play at once, nearest first. Bass that a phone cannot reproduce is checked by adding harmonics. Music is timed with the audio clock instead of the draft's `setInterval` and stops when the player leaves the screen.

## 7. Performance

**Order within one frame**

1. Read input.
2. Compute driving, shells, enemies and collapses at a fixed 1/60 s step. The number of catch-up steps on a late frame has a cap.
3. Turn buildings from the queue into independent meshes. This shares the spare time with tile building.
4. Send the instance data of tanks, enemies, debris and dust once each.
5. Update the camera and tiles, then draw shadows, the main pass and post-processing.

The current shadow map is redrawn only when the camera has moved a set distance. Tanks and enemies do not make the whole map redraw every frame. A small separate shadow map holds only the moving objects. The route graph is built in a web worker. The server does no game computation and uses no database or external LLM.

**Memory cleanup.** Tanks, enemies, debris, shells and dust reuse groups made at start. GPU resources are released in one place with `lifetime.defer`, and key and touch events with `AbortController`. The draft's `setTimeout` firing becomes a reservation on the game clock.

**What is measured**

| Item | Scene |
| --- | --- |
| Frame interval median, p95, longest | Standing still, driving 1 km in Jongno, a tile border, one building and several buildings collapsing, a draft-style wave battle |
| Compute time, independent mesh build time, shadow time | Same scenes |
| Draw calls, tris (triangle count), bytes sent | Same scenes |
| Geometry and texture counts in `renderer.info.memory` | Entering and leaving 10 times, going back and forth over the same tile 10 times |
| Peak tab memory | Compared with the canonical target of 750 MB |

Graphics checks are not run during development. Frame rates are measured after the user permits measurement, just before merging to main, while holding the shared measurement lock. Jongno and Namsan keep the current rule of not lowering the initial resolution ([`map/picture.js`](../../game-map/src/world-real/map/picture.js)). The number of debris and dust pieces is reduced first.

## 8. Stages

New code goes in `game-map/src/game/`. The current deployment rule gives all of `game-map/` to the graphics owner, so step 0 splits the ownership.

| Step | What can be seen | Files to change | Pass criteria | Previous step | Owner |
| --- | --- | --- | --- | --- | --- |
| 0. Agreement | None (documents and an empty hook) | `PRD.md`, new `design/GAME-MODE-CANON.md`, `.agents/team/BRIEF.md`, `map.js`, `game/index.js` | With no `play` value, map requests and the screen are the same as before | None | lq-product |
| 1a. Move the tank | The draft's tank and the new tank side by side from the same angles | `game/tank/` | Shape, color and pattern match in four views: front, side, top and rear. Part names and dimensions match the draft | 0 | lq-graphics |
| 1b. Detach one building | Before and after pictures with one building in Jongno gone and the neighbors untouched | `buildings.js`, `tile-shapes.js`, `tile-world.js`, `game/wreck/ranges.js` | The range table sums to the total vertex count. Bytes outside the erased range are the same. It stays gone after a tile is released and reloaded | 0 | lq-server |
| 1c. Driving and camera | A video of a box model driving on a Jongno arterial road and hitting buildings | `game/drive/`, `game/input/`, `game/camera.js` | It never goes below the ground. It also hits buildings on tile borders. Street detail appears while driving | 0 | lq-product |
| **1. First finished product** | **A video of a tank driving through Jongno and collapsing one building 16 m or lower** | `game/index.js` | Before and after the ram connect, and the tank climbs over the rubble. After leaving and re-entering, resource counts return | 1a, 1b, 1c | lq-product |
| 2. Full destruction | A scene with the four collapse methods, two damage stages, and decoration, overview and shade all gone | `game/wreck/`, `building-details.js`, `ground-floor.js`, `facade-props.js`, `roof-props.js`, `far-ground.js`, `relief.js` | No floating signs, outdoor units or shadows. Nothing remains seen from above. The rubble is the same after going back and forth over a tile | 1 | lq-graphics |
| 3. Shelling | A video of destroying distant buildings with the main and secondary guns | `game/weapons/`, `game/effects/` | Fast shells do not skip over walls. Repeated firing does not increase geometry counts | 1 | lq-product |
| 4. Slopes, bridges, rivers | A video of climbing Namsan, crossing a Han River bridge and passing under a bridge | `game/drive/surface.js` | It does not pop onto the deck. It stops at the shore | 1 | lq-server |
| 5. Free drive | Home screen → mode selection → driving and firing on a phone | `src/app/page.tsx`, `src/shared/ui/city-maps.ts`, `game/ui/`, `game/input/touch.js` | Driving and aiming work at the same time. Buttons do not overlap in landscape and portrait | 2, 3 | lq-product |
| 6. Routes and ground enemies | A video of heavy tanks and armored vehicles turning corners along roads | `game/data/road-graph.js` and a web worker, `game/enemy/` | They do not break at tile borders. They do not pass through buildings | 1c, 1a | Routes lq-server, units lq-graphics |
| 7. Combat | Detection, fire and kills, helicopters and fighters | `game/enemy/`, `game/battle.js` | They do not fire from behind buildings. The kill scenes of all four units match the draft | 3, 6 | lq-product |
| 8. Sound | A combat video with gunfire, collapses, screams and background music | `game/sound/`, `game-map/public/game/audio/` | Alternate with the reference audio and compare the low register and mood. Sound stops when the player leaves | 2, 7 | lq-product |
| 9. Landmarks | A video of Namsan Tower and other separately made buildings collapsing by the draft's toppling method | `seoul-landmarks.js`, `street-buildings/`, `jongno/` | The building record and the model disappear with the same id | 2 | lq-graphics |
| 10. Limit measurement | A measurement table per scene | `verification/`, `game/limits.js` | On the reference device p95 16.7 ms and memory within target. The measured values set the limits for simultaneous collapses and debris | 5, 7 | lq-server |
| Seoul expansion | A Seoul map that grows district by district | `game-map/tools/geography/`, `geodata/cities/seoul/` | Heights and roads match across neighboring tiles. A new tile can be driven without changing game code | None | Collection lq-cms, drawing lq-graphics |

**Groups that run at the same time**

1. 1a, 1b, 1c and Seoul data collection
2. 2, 3, 4 and the route graph of 6
3. Units of 5 and 6, and linking landmark ids in 9
4. Audio production for 7 and 8, and drawing Seoul districts

While lq-server edits `tile-world.js` and `buildings.js` in 1b, lq-graphics does not touch these two files. 1a and 1c edit only new folders. Step 5 is a finished game even without enemies, so it ships first and the driving and collapse items of step 10 are measured early then. Before step 7 goes into main, the combat scenes are measured.

Among the Reddit feedback, overpasses go into the route graph, per-building settings files go into landmark ids, and real phone testing goes straight into step 5. The data for the far ground of the whole of Seoul has its west edge about 1.3 km inside Seoul's west edge (east-west coordinate 180,480 against 179,151, measured), so the range is widened when expanding.

## 9. What the user decides

The first finished product is built without these decisions. The user decides the rest when implementation starts. The `Latest` column is the step that needs the decision.

| Decision | Options | Recommendation | Latest |
| --- | --- | --- | --- |
| How to enter | Ask just before / toggle on the map | Ask just before | 5 |
| Firing and destruction in free drive | Allowed / driving only | Allowed | 5 |
| Tank size | Draft size / larger | Draft size. At 15 m by 13 m, it is wider than the footprint of 83.9% of the buildings on the map, and its height of 6.3 m is at or above 34.3% of them. Change it after watching the step 1 video | 2 |
| Destroyed buildings | Restored on exit / kept next time | Restored on exit | 5 |
| Palaces and hanok | Destroyed like other buildings / indestructible | Indestructible | 9 |
| Player health | None (draft) / yes | None | 7 |
| Win or lose | None / all enemies destroyed / time limit | None | 7 |
| Score | None / buildings destroyed / points | None | 7 |
| How enemies appear | One wave per button press (draft) / automatic when all are destroyed / continuous | The draft's wave of 11 units by button | 7 |
| Civilians and cars | Cleared during combat / flee / crushed | Cleared, with screams added as sound | 7 |

## 10. Risks and what to test first

| Hypothesis | Test | If it fails |
| --- | --- | --- |
| A partial update with an inserted zero array erases only one building | The first job of 1b. Check the neighboring ranges and the shadow on a small mesh, then apply it to the Jongno tile | Put the building id into the vertex, read a state image and hide it in the shader. Put the same code into the shadow material |
| The switch to an independent mesh is invisible | Subtract the images before and after the switch from the same camera | Save the wall tone and ground-floor decoration inputs together with the range table and match them |
| The draft's colors are the same in 0.187 | In 1a, reproduce the draft's lighting and background and compare four directions | Match values per material. The map's light does not change |
| A shadow map holding only moving objects connects to the map's shadow | Draw one tank on ground, walls and a slope | Measure the time to redraw the whole shadow, and if it exceeds the budget use a floor shade plane like the cars |
| Tiles and street detail are built ahead while driving | Drive 1 km in Jongno and record empty cells and long frames | Build only terrain and bodies first, and reduce signboards and shops to the cells near the tank |
| The map and the game together fit in phone memory | Count resource bytes before and after entering in step 1 and measure on devices in step 10 | Reduce debris and enemy texture sizes, and if that is not enough add LQM-style 16-bit vertices |
| The route graph does not connect wrongly | Compare random routes with building outlines under bridges and overpasses and at tile borders | Turn off automatic joining of roads on different layers and use only the connections written in the data |
| A large tank is controllable in Jongno | Test turning on an arterial road and entering an alley with the box model of 1c | Change the camera distance and field of view. The user decides the tank size |

## Facts corrected from the survey reports

- `__blocked`, which a report said could be used for tank-building contact checks, is a test tool that exists only on the measurement address. After upload the vertex array is gone, so ray tests on ordinary meshes cannot use it either. Contact is decided by building outline and height.
- The statement that LocationQuest bridges have no slope was wrong. Official decks 8 m or wider have an approach road slope. What is missing is the distinction between above and below a bridge.
- Building assembly while the game runs is done by a web worker, not the main thread. The main thread does it only when the browser cannot use a web worker.
- The value of about 72 bytes of data per triangle left out the wall's `rim` attribute. A wall vertex is 36 bytes and one triangle is 108 bytes.
- The draft's body attitude calculation cannot be carried over as is. On a real map with large elevations above sea level, the motion of climbing onto enemies disappears.
- One obstacle the reports did not list is the rule that the camera must stop before street detail is built.

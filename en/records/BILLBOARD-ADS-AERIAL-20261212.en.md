# Aerial Ad Media and Ground Ad Meshes in Seoul

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/BILLBOARD-ADS-AERIAL-20261212.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-12 · [LocationQuest PRD](../PRD.en.md) · [Billboard Ad Integration](BILLBOARD-ADS-INTEGRATION-20261212.en.md)

1. We added an advertising airship and a banner-towing airplane to the Seoul Namsan map. A visibility check ran before each launch. All 19 launches met the impression criteria (8 airship passes and 11 banner plane passes). At the obstructed downtown stop viewpoint, the check prevented all 6 launches.
2. The impression criteria follow the IAB·MRC in-game guidelines and the Metamoa SDK settings. The visible portion must cover at least 1.5% of the screen, at least 50% of the ad face must be visible, and the angle must be 55° or less. Moving media must meet these criteria for 2 consecutive seconds. In testing, the airship met them for 3.8~4.6 consecutive seconds and the banner for 3.2~3.4 consecutive seconds.
3. With aerial media active, the p95 frame interval was 16.7~16.8ms in a Mac browser (390×844, 4× CPU slowdown). Rendering the airship, banner plane, and six digital billboards together added 32 draw calls and 7 textures. The airship model has 592 triangles and the banner plane has 68 triangles.
4. We counted candidate ad placements across 72 Seoul tiles. There are 3,022 shelter ad faces. Candidates for new digital billboards include 1,028 rooftops, 4,578 road-facing exterior walls, and 1,575 intersections. There are no rooftop candidates within 600m of the Namsan summit, and the forest blocks the view. Around the summit, only pole-mounted digital billboards raised above the trees met the criteria (2 of 6 candidates).
5. The public Metamoa and TargetPick docs do not cover the proposed moving placements or the airship and banner formats. Support still needs to be checked through an account. Metamoa's only moving placement is a character that walks within a 50m radius. Its `air` (aerial banner) placement is a fixed box.

## Impression Criteria

We accessed the original sources on 2026-12-12. For the map viewport (390×574 CSS pixels in portrait orientation, 57° vertical field of view), we calculated the maximum distance using the screen coverage formula `A ÷ (0.80 × 거리²)` for a head-on view of an ad face with area A㎡. [IAB·MRC In-Game Measurement Guidelines 2.0](https://www.mediaratingcouncil.org/sites/default/files/Standards/In-Game%20Advertising%20Measurement%20Guidelines%2008-31-22.pdf) · [Metamoa SDK](https://metamoa.com/ads/sdk.js) · [Metamoa Advertising Guide](https://metamoa.com/ads/llms.txt) · [TargetPick Media Integration API](https://docs.targetpick.io/api/common.md)

| Rule | Source | Aerial media (airship and banner plane) | Ground media (shelters and digital billboards) |
| --- | --- | --- | --- |
| At least 1.5% of the screen | IAB·MRC 3.2.2 (page 17) requires the visible portion to cover at least 1.5% of the screen. Metamoa SDK `area: 0.015` | The airship face (40×10m) must be within 182m and the banner (27.4×9.1m) within 144m. Set the flight path 120m from the camera. | The digital billboard (12×6.75m) must be within 82m and the shelter face (0.98×1.6m) within 11.4m. |
| At least 50% of the ad face visible | IAB·MRC 3.2 (page 16) requires 50% of pixels. Section 3.2.4 (page 19) includes on-screen UI in occlusion. Metamoa `inside: 0.5` | Before launch, place one same-sized quad in each of three upper bands (78%·66%·55% of the screen height, measured from the bottom). Check each quad against map depth and the map UI, then select the highest band with an average visible fraction of at least 0.8. If none qualify, skip the launch and the ad request. Check again after 10 seconds. | Check visibility at each placement and use only those with a visible fraction of at least 0.5. |
| Continuous duration | IAB·MRC 3.2 (page 16) specifies 1 second for static ads. Section 3.2.1 (page 17) specifies 2 seconds for video and dynamic ads. Metamoa `impMs: 2000` | Use 2 seconds for moving media. Set the speed so the ad meets the criteria for about 4 seconds (2 times 2 seconds). The airship travels at 12m/s and the banner plane at 22m/s. | Use 1 second for static ads. Use 2 seconds with Metamoa. |
| Angle of 55° or less | IAB·MRC 3.2.3 (page 18) recommends 55° or less on each axis. | The flight path is a straight line perpendicular to the line of sight, and the ad face points toward the camera. Angles in qualifying checks ranged from 3~20°. | Orient digital billboards toward the camera and road. Shelter faces have a preset orientation. |
| Check interval | IAB·MRC 3.2.6 (page 20) specifies 200ms, with 5 consecutive checks for static ads and 10 for video. | Check each quad against map depth every 200ms and track how long it continuously qualifies. | Same |
| Inverted or reflected ads | IAB·MRC 3.2.5 (page 19) excludes ads viewed upside down or in reflections. | A rear-facing quad displays the same banner artwork so it reads correctly from behind. The initial test code flipped the rear artwork a second time, which mirrored the lettering. The rear face pointed away from the camera and did not contribute to the measurements. We fixed it the same day. Checks use only the depth of the artwork in view and exclude reflections in the river. | Same |
| Low light | IAB·MRC 3.2.5 (page 19) covers low light and insufficient contrast. | The ad face uses an emissive material and remains legible at night. We tested with the map's nighttime lighting. | Same |
| Tab visibility and window focus | Metamoa events `vis` and `focus` | Reset the continuous duration when the tab becomes hidden. | Same |
| One at a time | Metamoa counts one impression per serve token. | Show one aerial ad at a time. Each pass makes 1 ad request and counts at most 1 impression. | One token per placement |
| Perspective view only | In the top-down orthographic view, the angle to the side face exceeds 55°. | Launch only with the close-up (perspective) camera. | Same |

[Aerial Media Test Code](../../research/billboard-ad-poc/aerial-probe.js) · [Visibility Check Code](../../research/billboard-ad-poc/map-probe.js)

## Design by Media Type

DuskSortie's airship (Zeppelin L 30, 198m) and bomber are built at real-world scale using hulls formed by connecting ring cross-sections (32 sides up close and 20 at a distance), merged parts, and lettering drawn on a canvas. LocationQuest media also use real-world dimensions and distance-based LOD, with separate ad faces for visibility checks and texture swaps. We reviewed the DuskSortie repository's aerial target code (airship and bomber in targets-air.js) and canonical size spec (DUSK-DESIGN-CANON.md, section 2) without modifying them.

| Media | Real-world reference | Test model | Ad face and texture | Distance and height | Speed and time in view |
| --- | --- | --- | --- | --- | --- |
| Advertising airship | Zeppelin NT 07 (75m long, 19.5m wide, 17.4m high). The Goodyear Wingfoot airship uses this model. | Ellipsoid hull (24×12), four tail fins, and a gondola, totaling 592 triangles. 6 meshes + 2 ad faces. In production, merge the hull components into one mesh to reduce the count to 2 draw calls (hull and ad faces). | 40×10m (4:1) on each side, 1024×256 image at 1.05MB | 120m from the camera, in an upper screen band. Set the height relative to the camera so the airship clears terrain and buildings. | 12m/s (43km/h). On screen for 9.6 seconds, meeting the criteria for 3.8~4.6 consecutive seconds. |
| Banner-towing airplane | A Piper Pawnee towing a 30×90 ft (9.1×27.4m) graphic banner | Box-shaped fuselage, wings, and tail, plus a towline, totaling 68 triangles | 27.4×9.1m banner (3:1), 768×256 image at 0.79MB, front and back | The banner trails 45m behind the plane. Shift the plane's flight path forward so the banner's center crosses the screen. 120m from the camera. | 22m/s (79km/h). On screen for 5.3 seconds, meeting the criteria for 3.2~3.4 consecutive seconds. |
| Pole-mounted digital billboard | Highway-side pole-mounted billboard design | Frame, two poles, and a panel, totaling 38 triangles. Render the frames and poles in 1 instanced draw per tile. | 12×6.75m (16:9), 640×360 image at 0.92MB | 14m poles (above the trees at the summit). Within 82m of the camera. | Fixed |
| Wall-mounted and rooftop digital billboards | Billboards on exterior walls and rooftops of urban buildings | Same panel. Wall-mounted panels sit 4m above ground, and rooftop panels sit 2.5m above the roof. | Same | Within 82m | Fixed |
| Shelter ad face | Already on the map | Quad 4mm in front of the existing image | 0.98×1.6m, 512×832 image at 1.70MB | Within 11.4m | Fixed |

[Zeppelin NT Specifications](https://www.zeppelinflug.de/en/zeppelin-nt/technik) · [Goodyear Airship and Zeppelin NT](https://www.aopa.org/news-and-media/all-news/2025/june/pilot/seldom-seen-the-goodyear-blimp) · [30×90 ft Banner Example](https://www.startribune.com/minnesota-aerial-banner-company-7-foot-tall-letters-in-sky/601466542)

Each launch computes its flight path from the current camera. It defines a straight line in world coordinates from offscreen left to offscreen right, and the aircraft follows that line at its actual speed. In the Namsan region, the camera is near Namsan, so the aircraft passes over the mountain. The camera height and the selected band determine the flight height. If terrain or buildings block the band, the aircraft does not launch.

## Seoul ad placement meshes

We loaded 72 Seoul terrain tiles (Namsan region, develop 40e8d0f9) using the same function as the map. Rooftop candidates are buildings at least 20m tall with a footprint of at least 300㎡, within 40m of the centerline of a major road (arterial, minor arterial, etc.). Wall candidates are faces at least 12m long on buildings at least 15m tall, where a point 8m outward from the face is within 25m of a major road. Intersections are clusters of traffic signal poles grouped using a distance threshold of 35m. [Candidate counting script](../../research/billboard-ad-poc/seoul-sites.mjs) · [Seoul candidates](../../research/billboard-ad-poc/evidence/sites-seoul.json) · [Seoul shelters](../../research/billboard-ad-poc/evidence/slots-seoul.json)

| Candidate | Seoul, 72 tiles | Within 600m of Namsan summit | Mesh components | Budget |
| --- | ---: | ---: | --- | --- |
| Shelter ad faces (existing faces) | 1,511 shelters, 3,022 faces. Maximum 61 shelters per tile (-13_-1), median 20 | 9 shelters | 1 panel in front of the current image | 1.70MB per panel. Only faces within the qualifying distance (11.4m) receive an image. |
| Rooftop digital billboards (new mesh) | 1,028 sites | 0 sites. The closest candidate is 668m from the summit stop | Panel, frame, and legs, 38 tris | 0.92MB per panel. Only panels within 82m receive an image. |
| Wall-mounted digital billboards (new mesh) | 4,578 faces, 95,391m total wall length | 3 faces | Panel and frame | Same |
| Intersection digital billboards (new mesh) | 1,575 sites | 13 sites | Pole-mounted | Same |
| Pole-mounted digital billboards around the summit (new mesh) | — | 30 sites tested per viewpoint, 3~10 visible | 14m pole | Same |

Limit simultaneous on-screen ads to around 1 aerial ad, 6 digital billboards, and 2 shelter faces. In this measurement, displaying two aerial ads and six digital billboards together added +32 draw calls and +7 textures (about 7.4MB of images in total). The p95 frame interval stayed the same. Each panel uses 1 image. Frames, poles, and ad bodies are instanced by shape and drawn once per tile. Off-screen or out-of-range panels keep their default appearance and receive no image.

## Measurements

From 2026-12-12 18:38~18:46 KST, we built the map from develop 40e8d0f9 and opened it locally. The test used headless Chrome 159 on a Mac, Apple M4 Pro (ANGLE Metal), 390×844 CSS pixels at DPR 3, and 4× CPU slowdown. We did not use a physical phone (user instruction, 2026-12-12). We measured frame intervals over 600 frames per condition and displayed the aerial ads in sequence over 26 seconds. The map used nighttime lighting. [Measurement script](../../research/billboard-ad-poc/aerial-measure.mjs) · [Raw measurement data](../../research/billboard-ad-poc/evidence/aerial-mac.json)

| Viewpoint | Location | First render |
| --- | --- | ---: |
| Summit stop | N Seoul Tower stop, the map's default close-up view | 2.2 seconds |
| Summit overlook | Same location, looking north over downtown from 30m above ground | 2.2 seconds |
| Downtown stop | Lotte Department Store stop (Myeongdong), the map's default close-up view | 2.9 seconds |

| Viewpoint | Condition | p95 frame interval | Draw calls | Textures | Aerial ads: launches and impressions | Skipped launches |
| --- | --- | ---: | ---: | ---: | --- | ---: |
| Summit stop | None | 16.7ms | 174 | 94 | — | — |
| Summit stop | 6 digital billboards | 16.8ms | 186 | 97 | — | — |
| Summit stop | Blimp | 16.8ms | 177 | 95 | 2 launches · 2 impressions | 0 |
| Summit stop | Banner plane | 16.7ms | 177 | 95 | 3 launches · 3 impressions | 0 |
| Summit overlook | None | 16.8 · 16.8ms | 185 · 200 | 99 · 107 | — | — |
| Summit overlook | 6 digital billboards | 16.7 · 16.8ms | 224 · 224 | 113 · 113 | — | — |
| Summit overlook | Blimp | 16.8 · 16.7ms | 203 · 204 | 108 · 108 | 4 launches · 4 impressions | 0 |
| Summit overlook | Banner plane | 16.7 · 16.7ms | 203 · 203 | 108 · 108 | 6 launches · 6 impressions | 0 |
| Summit overlook | All (6 digital billboards + alternating aerial ads) | 16.7 · 16.8ms | 232 · 232 | 114 · 114 | 4 launches · 4 impressions | 0 |
| Downtown stop | None | 16.8ms | 256 | 119 | — | — |
| Downtown stop | 4 digital billboards | 16.8ms | 262 | 120 | — | — |
| Downtown stop | Blimp | 16.8ms | 256 | 119 | 0 launches | 3 |
| Downtown stop | Banner plane | 16.8ms | 256 | 119 | 0 launches | 3 |

- For the summit overlook, `·` separates the two runs. The "None" condition in the first run had fewer draw calls because surrounding tiles were still being built.
- Each of the 19 launches counted as 1 impression. The blimp met the 2-second continuous visibility requirement 4.3~4.7 seconds after launch, and the banner plane met it after 2.8~3.0 seconds. Peak screen coverage was 5.9~6.4% for the blimp and 3.3% for the banner.
- At the downtown stop, the visible fraction was 0 for all three bands, so no ads launched. The shelter roof and buildings filled the top of the screen from this viewpoint.
- We checked 30 digital billboard candidates one at a time (4 wall faces in view downtown) and placed visible candidates first. When we placed six together, 2 panels qualified at the summit stop (7.3%·6.5%), 2 at the summit overlook (5.7%·5.2%), and 0 downtown. Trees, terrain, or other panels blocked the rest.
- The blimp has 592 tris, the banner plane 68, and the digital billboard 38. The JS heap ranged from 70~554MB and did not track the test conditions.

[View of the blimp passing by](../../research/billboard-ad-poc/evidence/aerial-blimp.jpg) · [Banner plane](../../research/billboard-ad-poc/evidence/aerial-plane.jpg) · [Pole-mounted digital billboards around the summit](../../research/billboard-ad-poc/evidence/aerial-screens.jpg)

In the blimp screenshot, the map's 2D·3D toggle covered the upper-right corner of the ad face. The visibility check excluded the covered area and passed the ad with 84% visible. The serving rule raises the band check threshold to 0.9 and checks bands below the map's top row of buttons first.

During testing, we found that when multiple panels overlapped in the visibility check, a panel drawn later could overwrite pixels from a panel in front, undercounting the visible fraction. The check also reused an old mesh after the panel list changed. We added a depth buffer to the visibility check's render target and rebuilt the check mesh whenever the panel list changed. The pre-launch check places one panel at a time. We remeasured the values above after these three fixes. We also updated the visibility check to exclude areas covered by the map UI. The Gwangju shelter values in the [Billboard integration record](BILLBOARD-ADS-INTEGRATION-20261212.en.md#measurements-on-the-live-map) were measured with the earlier visibility check code.

## Formats vendors accept

| Item | Metamoa | TargetPick |
| --- | --- | --- |
| Moving placements | Placement types are `floor`·`wall`·`air` (aerial banner)·`character`. The only movement is a `character` walking within a `roam` radius of 0~50m. A placement is a fixed box with a position, rotation, and size. | The public docs list no 3D or moving ad placements. |
| Blimp and banner formats | The public ad model table lists banner poles, billboards, buildings, shelter ad panels, booths, and props. It lists no blimps or planes. Metamoa accepts advertiser-provided GLB files (up to 6MB). | Native image products (640×960, etc.), banners, and video |
| Impression criteria | SDK `inside 0.5`, `area 0.015`, `impMs 2000`, visible time in 5-second increments | Call the `viewability.impression` URL after the ad has been visible for the response's `viewability.time` (for example, 2,000ms). The public docs specify no area threshold. |

## Checks after account setup

| Item | Vendor | What to check |
| --- | --- | --- |
| Moving aerial placements | Metamoa | Whether an `air` placement can be used for a blimp or banner that follows a camera-relative path, and whether impressions count when the ad moves outside the placement box |
| Blimp and banner models | Metamoa | Whether we can accept a blimp as an advertiser-provided GLB or render `faces[].image_url` on an operator-provided model (on the ad face of the blimp's hull) |
| Pre-launch check | Metamoa | How skipping both the ad launch and the ad request from an obstructed viewpoint affects the space rating and placement counts |
| Moving ad placements | TargetPick | Whether TargetPick approves aerial placements on a 3D map as ad inventory and offers native image products sized for 3:1·4:1 ad faces |
| Differences in impression criteria | TargetPick | Whether screen coverage and occlusion thresholds and `viewability.time` vary by product |
| Seoul space | Metamoa | Whether the Seoul map URL (`?city=seoul`) can be registered as a separate space from Gwangju |

## Use the camera's target point as the character position

User comment (2026-12-12): "If you mean around the character... there's no requirement for users to walk around Seoul, right? Aren't both the 3D and 2D views already there so users can look down at the map or zoom in for a closer look?"

The LocationQuest map has no walking character. Users look down at the map or move the camera closer. To support Metamoa's "50m character radius" moving placement, we use the camera's target point (the ground position at the center of the screen) as the character position. Impression checks use screen coverage, visible fraction, angle, and continuous visible time regardless of whether a character is walking (the measurements in this record also use camera viewpoints). The public docs do not say whether Metamoa accepts this mapping as a moving placement. We'll check after account setup.

## Integrating DuskSortie Objects

User’s concept (2026-12-12): "The ad provider doesn’t build the airships or airplanes. We already built the flight algorithms and objects in DuskSortie, so we’ll bring them into this project and attach billboards and ad banners to them. The ads they carry come from the ad platform. That’s my idea."

We loaded DuskSortie’s airship (L 30) and transport aircraft (C-130J) model code and flight calculations from the original files and flew both aircraft on the Namsan map in Seoul. The airship’s side billboard and the transport’s towed banner met the impression criteria on all 4 close passes, and the p95 frame interval was 16.7ms. We only read from the DuskSortie repository. [Loading and flight test code](../../research/billboard-ad-poc/dusk-probe.js) · [Measurement script](../../research/billboard-ad-poc/dusk-measure.mjs)

### What to import

DuskSortie is the user’s own game. Its aircraft models were built in-house with scripts using real aircraft as references. The only external assets listed in DuskSortie’s credits file (CREDITS.md) are map data and fonts. The paths below are relative to prototypes/dusk-patrol in the DuskSortie repository.

| File | What to import | What to leave out | What to change |
| --- | --- | --- | --- |
| game/flight.js (165 lines) | All point-mass flight calculations, including airframe characteristics (makeFrame), aircraft state (makeAircraft), a simulation step (step), the forward vector, and angle calculations | — | The calculations have no THREE dependency, so just wrap them in an ES module. Leave world wrapping (wrapAircraft) disabled. |
| game/enemy-ai.js | A few lines of orbit steering logic. The aircraft banks to follow a target direction that combines the circle’s tangent with a correction for the radial error. The climb rule checks terrain height 1.4 seconds ahead. | Attack, evasion, firing, and formation behavior | Use the map’s height function for terrain height. |
| game/encounter-runtime.js | Early-warning aircraft orbit (stepAwacs, which follows a circle at constant speed) and supply aircraft waypoint flight (stepSupplyRoute) | Combat spawning and waves | Set the orbit center relative to the map camera. |
| gfx/parts.js | Part assembly (Parts) and the decal sheet (PrintSheet) | DuskSortie’s part material (partsMaterial, which patches an r128 shader chunk) | Use LocationQuest’s part material (world-real/parts.js), map the 4 finish slots to 3, and move the 2 print slots to the map’s decal sheet. |
| gfx/targets-air.js | Helpers for fuselage skins, wings, tails, lines, and lights, model functions for aircraft including the L 30, C-130J, and B-52H, and distance-based LOD assembly (near and far) | Smoke, crashes, and weapon positions. Reuse the propeller rotation shader in the map material if needed. | Pass in the map’s three 0.187 module in place of the THREE r128 global. |

In the test, we assigned the map’s copy of three 0.187 to the THREE global and loaded the 5 original files (flight.js, shared.js, parts.js, targets.js, targets-air.js) unchanged to build the models. The page logged 0 errors. We copied only the models’ vertex positions, normals, and colors into the map meshes and used the map’s vertex-color material.

### Adapting to the map

| Item | DuskSortie | LocationQuest |
| --- | --- | --- |
| Units | Friendly aircraft scale of 12.38 units = 22.18m (1m = 0.558 units). Gravity is 34 units/s². | m. Models are scaled by 1.79 (L 30 length 198m, C-130J length 29.8m and wingspan 40.4m). We ran the flight calculations in DuskSortie units and converted only the positions to m. |
| Axes | The nose points along −z. Heading 0 points along −z. | x points east and z points south. Heading 0 points north. The formula stays the same. |
| World boundaries | The world wraps on both axes. | No wrapping |
| Minimum altitude | Map reference plane and terrain + 18 units, with a 1.4-second lookahead | Map terrain and roof heights (ground and topAt in map.js) + 30m |
| Tile streaming | — | Attach the aircraft group directly to the scene, as in the test. Aircraft remain when tiles unload. Over tiles that have yet to be built, use the highest known terrain height plus a margin as the minimum altitude. |
| Camera | Follows the player’s aircraft | Set the orbit relative to the map camera. The closest arc passes a fixed distance in front of the camera at the height of the selected band. If the camera moves significantly, recalculate the orbit after the pass ends. For the Metamoa character position, follow [the point the camera looks at](#use-the-cameras-target-point-as-the-character-position). |
| Shadows | Redraws the shadow map every frame | The map does not redraw the shadow map automatically. Airborne ad placements cast no shadows. |
| LOD | Switches between near and far LOD based on the projected width of the thinnest part | Uses the same rule. The test used only the near model. |

### Billboards and banners

| Ad placement | Flight | Ad surface | Ad creative |
| --- | --- | --- | --- |
| DuskSortie L 30 airship | Circular orbit (stepAwacs), 12m/s, radius 150m. The closest arc is 180m from the camera. | A 64×10m (6.4:1) panel on each side between the gondolas, at 12.35m from the center, outside the envelope (radius 11.95m). 1024×160 image | An adapter converts the ad platform response to an image URL. Load the image with CORS, pad it to match the panel’s aspect ratio, and upload it as a texture. |
| DuskSortie C-130J transport | Point-mass flight calculations + orbit steering, 22m/s, radius 150m. The closest arc is 120m from the camera. | A double-sided 27.4×9.1m (3:1) banner at the end of a 60m towline behind the tail. The two panels face opposite directions so the same image reads correctly from either side. 768×256 image | Same |

Impression counting uses the rules from the previous section (1.5% of the screen, 50% visible, 55° angle, 2 consecutive seconds, a check every 200ms, and a band check before spawning). We raised the band check threshold to 0.9 as specified in the previous section. The city switch buttons (Gwangju and Seoul) in the map header cover more of the top of the screen, so the band check samples at 66%, 55%, and 44% of screen height measured from the top.

### Measurements

On 2026-12-12 19:21~19:31 KST, we built develop 025e563e and measured the normal overlook and stop views on a Mac using headless Chrome 159 (390×844, DPR 3, 4× CPU slowdown). We did not use a physical phone. The airship orbited for 160 seconds (two laps), and the transport orbited for 90 seconds (two laps). We measured the baseline scene (no ad placements) separately after all tiles had finished building (200 draw calls, 1,239,134 triangles, 106 textures). [Raw measurements](../../research/billboard-ad-poc/evidence/dusk-mac.json) · [Baseline scene](../../research/billboard-ad-poc/evidence/dusk-base.json)

| Ad placement (normal overlook) | Model triangles | Draw calls | Added scene triangles | p95 frame interval | Close passes and impressions | Continuous time meeting criteria | Maximum screen coverage | Angle at check |
| --- | ---: | ---: | ---: | --- | --- | --- | ---: | --- |
| In-house airship (previous section) | 592 | 203~204 | 471~544 | 16.7~16.8ms | 4 passes · 4 impressions (straight-line passes) | 4.4~4.6 seconds | 6.4% | 3~17° |
| DuskSortie L 30 | 5,102 | 203 | 7,582 | 16.7ms | 2 passes · 2 impressions | 4.4 seconds, 7.2 seconds | 2.7% | 9~36° |
| In-house banner plane (previous section) | 68 | 203 | 12~25 | 16.7~16.8ms | 6 passes · 6 impressions (straight-line passes) | 3.2~3.4 seconds | 3.3% | 5~19° |
| DuskSortie C-130J + banner | 3,576 | 200 | 2,476 | 16.7ms | 2 passes · 2 impressions | 2.4 seconds, 2.4 seconds | 3.5~3.75% | 10~52° |

- Impressions registered 7.3 and 11.5 seconds after the start of the airship’s passes and 7.5 and 11.0 seconds after the start of the transport banner’s passes. A pass starts when the ad panel moves in front of the camera, even if it is off-screen. We excluded 39 brief appearances on the far side of the orbit (about 450m from the camera) because they covered less than 0.5% of the screen.
- The transport banner’s continuous qualifying time of 2.4 seconds was close to the 2-second threshold. The banner rotated during the turn, and its angle reached 52°. In the [second version](#version-two-4-seconds-for-the-transport-aircraft-and-the-metamoa-image-aspect-ratio), we changed the route and speed to bring the continuous qualifying time to 4.8~5.0 seconds.
- In the normal stop view, the visible fractions of the three bands were 0.76, 0.59, and 0 or less. All fell below the 0.9 threshold, so neither ad placement spawned.
- The airship added +3 draw calls while on-screen. The transport was on-screen for only a short part of the 10-second frame measurement, so its average matched the baseline. Each ad placement added +2 textures (the ad image and the target used for impression checks).

[DuskSortie airship billboard](../../research/billboard-ad-poc/evidence/dusk-airship.jpg) · [DuskSortie transport banner](../../research/billboard-ad-poc/evidence/dusk-transport.jpg)

### How to Display Vendor Creatives on Our Objects

| Vendor | What We Receive | Airship Panel (6.4:1) | Placard (3:1) |
| --- | --- | --- | --- |
| Metamoa | In [Version Two](#version-two-4-seconds-for-the-transport-aircraft-and-the-metamoa-image-aspect-ratio), we decided to change the airship panel to 2.6:1 (39×15m). The manual integration uses `ad.faces[].image_url` from the SDK's `serve(자리)`. Advertisers upload images that match the face dimensions of the Metamoa model they select (low billboard 2048:784=2.61:1, upright billboard 2048:848, flag banner 2048:1072=1.91:1, bus stop ad panel 512:1024, etc.). Report impressions with `report(자리, {type:'imp', token, …})`. | Fitting a 2.61:1 image to the panel height covers only 41% of the panel width. | A 2.61:1 image covers 87% of the panel width. |
| Targetpick | Our server sends a Native 1.2 request (image `type 3`, `wmin`, and `hmin` in `assets`) and uses the image URL from `adm` in the response. Call the `event 1` URL when the ad renders, then call the `viewability.impression` URL after the ad has been visible for `viewability.time`. | Product 87, `Native_외부판매용(CPM)_320x50_이미지` (Native image for external sales (CPM), 320x50), has the same aspect ratio as the panel (6.4:1). | The published product sizes (320×50, 300×250, 640×960) and the example request (1200×627=1.91:1) include no 3:1 option. A 1.91:1 image covers 64% of the panel width. |

[Metamoa Ad Guide](https://metamoa.com/ads/llms.txt) · [Targetpick Publisher Integration API](https://docs.targetpick.io/api/common.md) · [Targetpick Native Specification](https://docs.targetpick.io/for-dsp/native.md)

### Additional Checks After Account Setup

| Item | Vendor | What to Check |
| --- | --- | --- |
| Rendering creatives on publisher objects | Metamoa | Whether rendering `faces[].image_url` on our own airship or transport aircraft panels counts as a billable impression, and whether we can add margins on 6.4:1 and 3:1 panels |
| Placement mapping | Metamoa | Whether Metamoa accepts a circling ad surface as an `air` placement or as a `character` placement mapped to the point the camera looks at |
| 3:1 image | Targetpick | Whether we can request a native image size that matches the placard's 3:1 aspect ratio, and whether we can scale up a 320×50 image to fit a 64×10m panel |

### Version Two: 4 Seconds for the Transport Aircraft and the Metamoa Image Aspect Ratio

On 2026-12-12 at 21:20~21:58 KST, we repeated the measurements under the same conditions (develop build 025e563e, normal overview camera, headless Chrome on Mac at 390×844 with a 4× CPU slowdown). We used no physical phone. We paused measurements while another session measured frame timing for a deployment (the last line of its run record was `merged`), then resumed. We discarded and reran the two test conditions where deployment frame measurements began during our measurements. [Raw Measurement Data](../../research/billboard-ad-poc/evidence/dusk-round2.json)

The transport aircraft flies a racetrack route with two straight legs. The near leg runs straight across the view from offscreen left to offscreen right, 120m in front of the camera. The far leg is 200m beyond it. The aircraft uses the DuskSortie supply aircraft's (C-130J) waypoint logic (stepSupplyRoute) as is and flies through four waypoints at 15m/s (54km/h). One lap takes 77 seconds. In the first attempt, steering through the waypoints with flight.js caused the aircraft to drift off the near leg on the second lap, limiting screen coverage to 0.41%.

| Transport Aircraft Route | Speed | Near-Leg Passes and Impressions | Continuous Time Meeting Criteria | Peak Screen Coverage | Measured Angle | Frame Interval p95 |
| --- | --- | --- | ---: | --- | --- | --- |
| Version One: Circular route (150m radius) | 22m/s | 2 passes · 2 impressions | 2.4 seconds, 2.4 seconds | 3.5~3.75% | 10~52° | 16.7ms |
| Version Two: Racetrack route | 15m/s | 3 passes · 3 impressions | 5.0 seconds, 4.8 seconds, 5.0 seconds | 2.2% | 11~20° | 16.8ms |

Screen coverage was 0.2~0.36% on the 4 occasions when the far leg came into view, so those passes counted as zero impressions. We counted impressions 17.7~18.2 seconds after each pass began. A pass begins when the placard moves in front of the camera, including while it is offscreen. The near-leg waypoint sits 188m to the side of the center of the view, so the placard takes time to enter the frame. We retested the airship on the same circular route and measured 7.4 consecutive seconds that met the criteria.

We measured four ways to display Metamoa's model-face image (low billboard, 2.61:1) using the same airship and circular route (180m at the near arc). Impression checks apply only to panels that contain an ad image. Brand-colored margins are excluded from the measured ad area.

| Panel Layout | Ad Image Panels | Area per Image | Peak Screen Coverage (per Image) | Impressions | Draw Calls |
| --- | --- | ---: | ---: | --- | ---: |
| Current panel (6.4:1, Targetpick 320×50) | One 64×10m panel | 640㎡ | 2.74% | 1 impression, 7.4 consecutive seconds | 206 |
| Change the panel aspect ratio to 2.6:1 | One 39×15m panel | 585㎡ | 2.85% | 1 impression, 7.2 consecutive seconds | 205 |
| Two copies of the same image side by side | Two 26.1×10m panels | 261㎡ | 1.16% · 1.30% | 0 impressions | 209 |
| One centered image + brand colors on both sides | One 26.1×10m panel | 261㎡ | 1.31% | 0 impressions | 212 |

Use a 2.6:1 (39×15m) panel for the Metamoa image. Its area is close to that of the current panel, so it met the existing impression criteria. In the side-by-side and brand-colored margin layouts, each image occupies 41% of the panel, so screen coverage fell below 1.5%. Both layouts need the near arc to pass within 147m to meet the criteria. The Targetpick 320×50 image uses the current panel (6.4:1). The airship hull is 23.9m in diameter, so the top and bottom edges of the 15m-high panel sit about 3m from the hull. [Four Panel Layouts](../../research/billboard-ad-poc/evidence/dusk-layouts.jpg)


## Game Map Integration

Early on 2026-12-13, we added sky ads to the game map. The DuskSortie airship and transport aircraft appear on the Seoul map only when the URL contains `ads=1` or the city's `ads` setting is enabled. We moved the rules to the [Sky Ads Canonical Spec](../SKY-ADS-CANON.en.md).

- **Models** — We ran the original DuskSortie code (c57c7ab) as is to bake near- and far-distance models of the L 30 and C-130J into a file in m units (605KB, gzip 176KB). The map does not load the model code. The L 30 has 5,102 and 1,758 triangles, and the C-130J has 3,568 and 2,184. [Model Baking Tool](../../game-map/tools/ads/sky-models.mjs)
- **Flight** — We ported DuskSortie's early warning aircraft's circular route and its supply aircraft's waypoint flight, using m as the unit. [Route Calculation](../../game-map/src/ads/routes.js)
- **Creatives** — An intermediary module serves test creatives from the repository. Metamoa uses a 39×15m panel, and Targetpick uses a 64×10m panel. The module makes no calls to external ad networks. [Intermediary Module](../../game-map/src/ads/catalog.js)
- **Impressions** — Every 200ms, the map uses its depth data to check whether the ad covers at least 1.5% of the screen, at least 50% of it is visible (accounting for occlusion by map UI elements), and the viewing angle is at most 55°. These criteria must hold for 2 consecutive seconds. The map records impressions only in the tab. [Impression Checks](../../game-map/src/ads/exposure.js)
- **Preloading** — The map loads the ad module, models, test creatives, and shaders during map loading and compiles the shaders then. Gwangju and Seoul with ads disabled only read the activation conditions.

We verified the local build in headless Chrome on Mac (390×844, DPR 3, 4× CPU slowdown). At the user's direction, we skipped frame timing and measured only impressions while holding the GPU measurement lock. [Verification Script](../../research/billboard-ad-poc/sky-check.mjs) · [Raw Verification Data](../../research/billboard-ad-poc/evidence/sky-check.json) · [Airship and Placard on the Map](../../research/billboard-ad-poc/evidence/sky-map.jpg)

| Map | Ad Files Downloaded | Sky Ads | Passes and Impressions Over 150 Seconds |
| --- | ---: | --- | --- |
| Gwangju | 0 | No | — |
| Seoul (ads off) | 0 | No | — |
| Seoul `ads=1` (normal overview camera) | 4 (ad module, models, 2 creatives) | Yes | 5 passes · 5 impressions |

| Ad Surface | Passes | Continuous Time Meeting Criteria | Screen Coverage at Impression | Visible Portion | Angle |
| --- | ---: | --- | ---: | ---: | ---: |
| Airship (Metamoa 39×15m) | 3 | 8.7~8.8 seconds | 2.57~2.59% | 100% | 26° |
| Transport aircraft placard | 2 | 4.9~5.0 seconds | 2.2% | 96~97% | 11° |

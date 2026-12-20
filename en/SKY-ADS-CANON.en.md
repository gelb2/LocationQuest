# Canonical Spec for Aerial Ads and Ground Billboards on the Map

[안내](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../SKY-ADS-CANON.md)

[Canonical spec](CANONICAL.en.md#document-tiers) · [PRD LQ-05](PRD.en.md#first-trial-scope) · [Aerial ad research record](records/BILLBOARD-ADS-AERIAL-20261212.en.md) · [Ground billboard record](records/BILLBOARD-ADS-GROUND-20261213.en.md)

Place ads in the sky and along the streets of the Seoul 3D map. Fly DuskSortie’s airship and transport plane, and display creative from the ad platform on the airship’s side panel and the banner towed by the transport plane. User concept (2026-12-12): “We already built the flight algorithms and aircraft in DuskSortie, so my idea is to bring them into this project and attach an ad panel and a banner. The ad provider doesn’t need to build the aircraft. We’ll get the ads from the ad platform.” Install billboards and digital screens along the streets. User concept: “We can maximize the impact of the ads by using existing billboards or by building new billboard and digital screen meshes from multiple mesh pieces, then texturing and placing them.”

## Aerial Ad Carriers

| Item | Specification |
| --- | --- |
| When enabled | Enable only on the Seoul map (`city=seoul`) when the URL includes `ads=1` or `ads` is `true` in the city config (`game-map/geodata/cities.json`). Always disable ads in Gwangju. Maps with ads disabled read only the enablement settings and fetch no ad modules, models, or images. |
| Preparation | While the map loads, prepare the model files and test creative, and compile the shaders for the carriers, ad panels, and visibility checks. Do this before a carrier appears. |
| One at a time | Alternate between the airship and the transport plane, with one aircraft in flight at a time. Wait 1.5 seconds after each pass. If a carrier cannot launch, check again after 10 seconds. |
| Camera | Launch only when the close-up perspective camera is active. In the top-down orthographic view, the side panel angle exceeds 55°. |
| Preflight visibility check | At each of the 66%·55%·44% screen-height bands measured from the bottom, place an ad-sized test panel at each of three horizontal screen positions (−0.35·0·0.35) and check it against the map depth and on-screen map elements. Use the highest band with an average visible fraction of at least 0.9. If no band qualifies, skip the flight and the ad request. |
| Airship | DuskSortie L 30 (198m long). It flies at 12m/s around a circle with a radius of 150m that passes 180m in front of the camera. The pass starts off the left edge of the screen and ends when the airship exits off the right edge. |
| Transport plane | DuskSortie C-130J (29.8m long). A 60m towline behind the tail carries the banner. The plane flies at 15m/s along a racetrack route whose near straight leg crosses 120m in front of the camera and whose far leg is 200m beyond it. The pass ends when the plane reaches the end of the near leg. |
| Scene | Add carriers directly to the scene, outside the terrain tile groups. They stay in the scene when tiles close. They cast no shadows. Switch to the distant model beyond 600m. |

## DuskSortie Models and Flight

| Reused item | DuskSortie source | LocationQuest |
| --- | --- | --- |
| Airship and transport plane models | L 30 and C-130J model functions in `gfx/targets-air.js` and part assembly in `gfx/parts.js` | The [model baking tool](../game-map/tools/ads/sky-models.mjs) runs the original DuskSortie code as-is and bakes the near and distant models into a [binary model file](../game-map/public/ads/sky-models.bin) in meters. The map ships without the model code. It uses the map’s vertex-color material. |
| Circular flight | Early warning aircraft `stepAwacs` in `game/encounter-runtime.js`: flies in a circle at a constant speed | `stepOrbit` in [route calculation](../game-map/src/ads/routes.js) |
| Waypoint flight | Supply aircraft `stepSupplyRoute` in the same file: flies straight to the next waypoint at a constant speed, then advances to the following waypoint on arrival | `stepRoute` in the same file |
| Heading | Forward = (−sin yaw, 0, −cos yaw), nose along −z | Use the same convention. The map’s x-axis points east and its z-axis points south. |
| Units | Friendly aircraft: 12.38 units = 22.18m | The baking tool converts units to meters. |

The user owns DuskSortie and created its aircraft models with scripts based on real aircraft. Access to the DuskSortie repository is read-only. Each time the tool rebakes the models, it records the DuskSortie commit in the model file header.

## Ground Billboard Sites

Ground billboards use the same enablement conditions as aerial ads (`ads=1` on the Seoul map or `ads` in the city config). The [site selection tool](../game-map/tools/ads/ground-sites.mjs) selects sites for every region in the [Seoul region list](../game-map/geodata/cities/seoul/regions.json) and writes them to the [site file](../game-map/public/ads/seoul-ground-sites.json). The map reads only that file. The tool considers only locations covered by map tiles, up to 300m outside each region boundary. When Seoul gains a region or its tiles change, regenerate the file with the same command (`node game-map/tools/ads/ground-sites.mjs`) in the ad site step of the [region creation procedure](agents/skills/build-locationquest-region/SKILL.en.md). Site numbers are assigned within each region, so existing regions keep their numbers when new regions are added.

Use existing sites first. Apply the placement rules to create new sites only where no existing site is available.

| Priority | Site | Data and placement rules |
| --- | --- | --- |
| 1 | OpenStreetMap ad structures | `advertising=billboard·screen·column·poster_box` in the Seoul extract (`seoul-261211.osm.pbf`) ([extraction tool](../game-map/tools/ads/osm_ads.py), [extraction results](../game-map/tools/ads/seoul-osm-ads.json)). Use the `direction` tag when present. Otherwise, face the centerline of the nearest major road (motorway, trunk, primary, secondary, or tertiary). Place an 8×4m billboard 4m above ground or an advertising column measuring 1.2×2.4m on a 0.3m base. If the ad structure lies inside a map building (for example, if the structure was imported as a building), find walls of that building that are at least 3m long and face the road directly (wall normal dot product of at least 0.6). Mount a 16:9 digital screen 1m above ground on the wall that can fit the largest screen. Set the viewing point at the end of the clear distance in front of the wall, up to the next building or a maximum of 40m. |
| 1b | Roadside ad facilities in public data | List real facilities without point coordinates in the [real facility list](../game-map/tools/ads/seoul-real-ads.json) with their start, end, count, and source. According to Gangnam-gu data, the Gangnam-daero media poles (G-LIGHT) are 18 three-sided columns along 760m between Gangnam and Sinnonhyeon stations. Divide the line between the two stations into 18 sections and place a column at the middle of each, alternating sidewalks. Snap the point to the centerline of Gangnam-daero, then place the column on the sidewalk 1.5m beyond the farthest point, perpendicular to the centerline, where the road surface of Gangnam-daero (the lanes of both directions) ends. If a building or street stall lies within 1.2m of the column, move it along the road in 5m steps up to 15m. Station and underground mall outlines that cover the road centerline do not count as buildings. The face toward the roadway is reserved for media art and carries no ads. Hang ads on the two faces toward the sidewalk (±120° from the roadway face). |
| 2 | Billboards already on the map | Front and back faces of bus shelter ad boxes (0.98×1.6m). Add only the ad panel, 4mm in front of each ad box face on the bus shelter model ([bus-stops.js](../game-map/src/world-real/bus-stops.js)). |
| All | Sites with clear space in front | Skip the site if the panel center or any of the points 1m, 2.5m, and 5m in front of it is inside a building (shelter faces and OpenStreetMap panels). Building polygons that lie over a major road centerline, such as station and underground mall outlines that cover the roadway, do not block the view and do not count as walls for screens. A wall-mounted screen can be at most 0.6 times as wide as the distance to its viewing point. In portrait view (390×574, vertical field of view 57°), the screen spans a width of 0.74 times that distance, so the entire panel fits in the viewport. |
| 3 | Wall-mounted digital screens facing intersections | Use two kinds of intersections. One is a group of at least two traffic signal poles within 35m. The other is a point where the centerlines of major roads with different names meet, because signals at wide intersections are more than 35m apart and do not form a group. Merge signal groups within 60m of such a point into it. For each intersection, consider walls at least 10m long on buildings at least 12m high. The wall must be 12~45m from the intersection center (12~70m where major roads meet) and face it with a wall normal dot product of at least 0.6. Score = facing alignment × min(wall length, 20) / distance. Sample the line from the intersection center to the wall every 2m. Skip the wall if another building taller than the panel’s bottom edge blocks the view. Allow up to two screens per intersection and one per building. Keep wall-mounted screens at least 80m apart. Use a 16:9 panel with width min(12m, wall length − 2m, distance to the viewing point × 0.6). Place its bottom edge 5m above the base of the building and its top edge at least 1m below the roof. Offset it 0.35m from the wall. |
| 4 | Rooftop digital screens facing major roads | Use buildings at least 20m high with a footprint of at least 300㎡ and within 40m of a major road centerline. Start with the tallest buildings and place up to four screens per tile, at least 150m apart. Stand the panel 2m above the roof and 1m inside a roof edge at least 6m long that directly faces the nearest major road (normal dot product of at least 0.6), along that edge (16:9, width min(12m, edge length − 1m)). A panel in the middle of the roof would have its lower part hidden by the roof edge when seen from below. Place only panels that count as visible from the road. From an eye height of 1.7m, start at the distance where the center of the panel is seen at an angle of 30° and step back 5m at a time, up to a straight distance of 70m from the panel center (within the 76m at which a 12×6.75m panel seen at 30° fills 1.5% of the screen). Take the first position that is on a road surface, has no building within 3m, and has no other roof rising above the straight line from the eye to the panel's bottom edge. That position is the viewing point. If there is none, do not place a screen on that roof. |

The Seoul Open Data Plaza dataset “Outdoor Advertising Permit and Report Status” lists counts by district and gives no locations. The Public Data Portal’s outdoor advertising files give locations only down to the statutory neighborhood. Use OpenStreetMap and map data (bus stops, traffic signals, buildings, and roads) to determine locations. If coordinates from the permit register become public, add them ahead of priority 1.

Record a viewing point for each site (`view`: the intersection center for wall-mounted screens, the road position found by the rule above for rooftop screens, 8m in front of the ad face for media poles, 5m in front of a shelter face, and 8m in front of an OpenStreetMap panel or a point on the nearest road). The test tool places the camera at that point.

Current sites (tool run on 2026-12-20, 1,513 sites in eight regions. The run was made when the Seoul map had 198 tiles, and no sites have been chosen for the 564 tiles added since. One Gwanghwamun screen is at OpenStreetMap `way/1215689843`, `neo_qled_8k`, sized 5.4×3.04m because it faces a narrow street):

| Region | Shelter faces | Wall-mounted screens | Rooftop screens | Other |
| --- | --- | --- | --- | --- |
| Namsan | 46 | 6 | 0 | |
| Jongno and Gwanghwamun | 243 | 57 | 1 | |
| Gangnam and Sinnonhyeon stations | 208 | 32 | 5 | 18 media poles (36 ad faces) |
| Dongdaemun and Heunginjimun | 91 | 38 | 4 | 1 billboard (OpenStreetMap `node/9067484077`) |
| Hongdae | 182 | 41 | 1 | 3 billboards |
| Samseong and COEX | 124 | 23 | 3 | |
| Cheongnyangni | 118 | 36 | 3 | |
| Jamsil | 163 | 45 | 3 | |

Sites excluded by the rules: 387 rooftops too high to count from the road, 196 walls blocked from view at intersections, 139 rooftop screens whose viewing point is blocked, 59 shelter faces blocked in front, and 14 roofs without an edge facing the road.

## Ground billboard models

[Mesh generation](../game-map/src/ads/ground-parts.js) builds each type of ad display from several mesh parts. The origin is at the center of the display face, and +z points forward.

| Placement | Parts |
| --- | --- |
| Wall-mounted LED display | Frame, housing (a 0.3m box behind the display face), four wall mounting brackets, ad face, pixel grid |
| Rooftop LED display | Frame, housing (0.5m), one support leg per 4m of display width (at least two) with diagonal rear braces, three horizontal beams, housing brackets, ad face, pixel grid |
| Pole-mounted billboard or LED display | Pole from the ground to the center of the display, two crossbeams at the top and braces, frame, housing, maintenance platform and railing below the display, ad face (with a pixel grid for LED displays) |
| Ad column | Base, body, cap, frame, ad face |
| Media pole | Triangular column body with 1.5m sides, information box at the bottom (1.2m), cap, and, on each of the two sidewalk faces, a frame, ad panel (1.35×2.4m, bottom edge 2.6m above the ground), and pixel grid |
| Shelter ad box | Ad face only (the box is part of the bus stop model) |

The pixel grid is a plane layered 1.5cm in front of the display face. A repeating texture has dark gaps every 8cm, so it looks like individual LED pixels up close and mipmapping blends them evenly at a distance. Within each map tile, the parts are merged into one mesh per material (body, faces for each creative slot, and grid). The parts render only when the center of their map tile is within 1,400m of the camera. Only the body casts shadows.

| Lighting | Day | Night (when the streetlights turn on) |
| --- | --- | --- |
| LED display and media pole | 0.55 | 1.5 |
| Printed billboard | 0 | 0.55 |
| Ad column | 0 | 0.6 |
| Shelter ad box (backlit) | 0.12 | 0.9 |

The values set the emissive intensity of the ad face material (the creative image also serves as the emissive map).

## Fetching ad creatives

[The adapter](../game-map/src/ads/catalog.js) normalizes provider responses into one format for rendering on ad surfaces (image URL, token, display dimensions). It currently serves only the repository's [test creatives](../game-map/public/ads/) and makes no calls to external ad networks.

| Display | Size | Provider image |
| --- | --- | --- |
| Airship side (Metamoa) | 39×15m(2.6:1) | The Metamoa face image (low-profile billboard, 2048:784) covers the surface as-is. |
| Airship side (TargetPick) | 64×10m(6.4:1) | TargetPick native 320×50 image |
| Cargo plane placard | 27.4×9.1m(3:1), double-sided | Two faces are mounted facing opposite directions so the same image reads correctly from either side. |
| Ground LED display | 16:9(rooftop 12×6.75m, wall-mounted sized to the wall length) | Creative slot `screen` |
| Ground billboard | 8×4m(2:1) | Creative slot `board` |
| Shelter ad box | 0.98×1.6m(0.61:1) | Creative slot `shelter`. Same portrait orientation as the Metamoa bus stop shelter model (512:1024) |
| Media pole sidewalk face | 1.35×2.4m(9:16) | Creative slot `pole`. Same ratio as portrait digital outdoor ads (1080×1920) |
| Ad column | 1.2×2.4m(1:2) | Creative slot `column` |

The layout never places two copies of the same image side by side or fills unused space with the brand color. A single image would cover 41% of the display face, falling short of 1.5% of the screen. Each pass of an ad carrier shows one ad (one token). When the map opens, each ground billboard placement receives one creative (one token). Displays in the same slot share one image.

## Impression criteria

[Impression detection](../game-map/src/ads/exposure.js) follows the IAB and MRC In-Game Measurement Guidelines 2.0 (2022-08-31) and the Metamoa SDK values.

| Criterion | Value |
| --- | --- |
| Screen coverage | The visible ad surface covers at least 1.5% of the screen. |
| Visible fraction | At least 50% of the ad surface is visible. Exclude areas obscured by buildings, terrain, trees, or map UI elements (buttons and panels), as well as areas outside the screen. |
| Angle | The angle between the ad surface and the camera is 55° or less. |
| Continuous duration | 2 consecutive seconds (same for aerial ads and ground billboards). Restart the timer if the tab is hidden, the window loses focus, or any criterion stops being met. |
| Check interval | 200ms. Render only the ad faces once to a small render target (half the screen size), test them against the map depth, and read the pixels asynchronously. The scene is never rendered again for this check. River reflections and back faces are excluded. Aerial ads and ground billboards take turns using the same [ID pass](../game-map/src/ads/id-pass.js). |
| Ground display candidates | The display must be in a rendered tile, in view, facing the camera (within 65°), and within 1.1 times the distance at which it can cover 1.5% of the screen when viewed head-on. Measure up to 12 displays at once, starting with those expected to appear largest on screen. Restart the timer for any display that drops out of the candidate set. Exclude displays with a recorded impression. |
| Record | One impression per token. Currently, impressions are stored only in the tab's record (the latest 200 entries). The app sends them to neither the server nor the provider. |

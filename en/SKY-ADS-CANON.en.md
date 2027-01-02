# Canonical Spec for Aerial Ads and Ground Billboards on the Map

[안내](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../SKY-ADS-CANON.md)

[Canonical spec](CANONICAL.en.md#document-tiers) · [PRD LQ-05](PRD.en.md#first-trial-scope) · [Aerial ad research record](records/BILLBOARD-ADS-AERIAL-20261212.en.md) · [Ground billboard record](records/BILLBOARD-ADS-GROUND-20261213.en.md)

Both exploration and battle show ads on the 3D maps of Seoul and Gwangju. Fly DuskSortie’s airship and transport plane and a PA-25 agricultural plane, and show ads on the airship’s side panel and the banners towed by the planes. User concept (2026-12-12): “We already built the flight algorithms and aircraft in DuskSortie, so my idea is to bring them into this project and attach an ad panel and a banner. The ad provider doesn’t need to build the aircraft. We’ll get the ads from the ad platform.” Install billboards and digital screens along the streets, hang large banners on building walls, roofs, and plaza floors, and put LED ad boxes on some of the trucks that drive on the map, and place ads on the sides of city buses. The map currently shows four demo advertisers: sass.studio, DuskSortie, Shura Shrine, and Argos. User concept: “We can maximize the impact of the ads by using existing billboards or by building new billboard and digital screen meshes from multiple mesh pieces, then texturing and placing them.”

## Aerial Ad Carriers

| Item | Specification |
| --- | --- |
| When enabled | Both modes enable ads by default. Seoul uses aerial ads, billboards, digital screens, and ads on buses and trucks. Gwangju uses aerial ads and truck ads with no Seoul billboard sites or bus routes. The home screen hides ads and stops impression tracking. |
| Preparation | While the map loads, prepare the model files and ad images, and compile the shaders for the carriers, ad panels, and visibility checks. Create nothing when a carrier appears, and reuse the same arrays and objects while it flies. |
| Where it flies | A perspective camera is required. The flight path keeps the aircraft and its banner above buildings and in view. If no path meets both conditions, the next attempt uses the new camera position. [Flight path](../game-map/src/ads/sky.js) |
| One at a time | Take turns between the transport plane, the airship, and the agricultural plane, one in flight at a time. Remove it once it is off the screen, then wait 1.5 seconds. |
| Airship | DuskSortie L 30 (198m long). It crosses once, 120m in front of the camera, at 12m/s. |
| Transport plane and banner | DuskSortie C-130J (29.8m long). It crosses 110m in front of the camera at 28m/s, turns around, and crosses once more. A 76m towline behind the tail pulls a 39.6×13.2m banner. |
| Agricultural plane and banner | Piper PA-25 Pawnee (7.55m long, 11.02m span, 2.18m high). It crosses twice, 110m in front of the camera, at 22m/s with a banner of the same size. Its propeller turns. |
| Pause | Carriers hold their position in the battle's pause menu and operation report. They do not launch when reduced motion is on. |
| Scene | Add carriers directly to the scene, outside the terrain tile groups. They stay in the scene when tiles close. They cast no shadows. |
| Aircraft levels | The size of the aircraft in the picture picks its level, using the `airship` row of the [rules table](../game-map/src/shared/draw-rules.js): the near model down to 541 px, the distant model down to 181 px, a model with parts smaller than a pixel merged down to 79 px, and below that a picture taken during loading. An aircraft beyond 1,750 m or fully hidden by buildings is not sent. The airship uses 5,102, 1,758 and 949 triangles across the three model levels. The transport uses 3,568 near and 2,184 far, including the blades. The transport has four six-blade propellers, and the crop duster has one two-blade propeller. The body and moving blades draw as one model and share its frustum and building cover checks. At impostor distance, one two-triangle card shows the aircraft and its spinning blur. Pausing battle pauses the blades and the blur. [Hubs and rotation](../game-map/src/ads/propellers.js) |

The [Pawnee model](../game-map/src/ads/pawnee.js) is cut from published dimensions while the map loads: a cockpit raised behind the hopper, low wings braced from above, and a tailwheel. It has 1,244 triangles including the propeller.

The airship and the transport plane are DuskSortie's L 30 and C-130J models. The [model baking tool](../game-map/tools/ads/sky-models.mjs) bakes them into a [model file](../game-map/public/ads/sky-models.bin) in meters, and the map ships without the model code. The user owns DuskSortie and created the models with scripts based on real aircraft. Access to the DuskSortie repository is read-only. Each time the tool rebakes the models, it records the DuskSortie commit in the model file header.

## Ad Carrier Flight

The [flight calculation](../game-map/src/ads/flight.js) treats the craft as a single point and advances in steps of 1/60 second. The heading changes only as much as the bank allows (turn rate = 9.81 × tan bank / speed). Forward = (−sin yaw, 0, −cos yaw). The map's x-axis points east and its z-axis points south.

| Item | Transport plane | Agricultural plane | Airship |
| --- | --- | --- | --- |
| Speed | 28m/s | 22m/s | 12m/s |
| Bank | Up to 15°, changing 8° per second | Up to 15°, changing 12° per second | Turns by rudder, so the body does not bank |
| Turn radius | 298m, 67 seconds per full turn | 184m, 53 seconds per full turn | 150m |
| Climb and descent | Up to 8m/s up, 3m/s down | Up to 5m/s up, 3m/s down | Up to 3m/s up, 2m/s down |
| Look-ahead | 48 seconds | 80 seconds | 120 seconds |

- **Crossing line:** The carrier enters from beyond one side of the screen, crosses in front of the camera, and leaves on the other side. For a second pass it turns around on the far side of the camera and crosses again in the same direction. While it returns, the next line moves to the current camera view every 0.5 seconds.
- **Distance and size:** The game supports landscape only, so the values make each ad fill more than 1.5% of the screen at 1190×710, 755×297, and 746×420 (vertical field of view 47°). The table below lists the shares seen head-on. Banners towed by real planes go up to 130×65ft (39.6×19.8m) ([Van Wagner Aerial](https://vanwagneraerial.com/blog/sponsor-summer-fun-with-beach-banner-towing)). The creative is 3:1, so the banner is 130ft wide and 13.2m high.
- **Choosing the line:** Compare 1, 0.8, 1.2, and 1.4 times the set distance in both directions, one per frame. Use the first line on which the height that clears the roofs is still on the screen. If there is none, use the line with the lowest viewing angle.
- **Altitude.** Use 80% of the previous height above terrain or water. The minimum in open terrain drops from 60 to 48 m for the transport, 65 to 52 m for the crop duster, and 60 to 48 m for the airship. The 2D map, 3D map, and game mode share the [flight calculation](../game-map/src/ads/flight.js).
- **Clearance.** Keep 5 m between obstacles and the lowest part of the carrier, tow line, or banner. Add 1 mm to the required altitude so rounding when storing heights cannot reduce that clearance. The carrier climbs when the 80% altitude gives too little clearance. If no visible path clears the obstacles, it waits for the next pass. A roof that loads into the carrier or banner’s path withdraws the current flight.
- **Banner:** When buildings hide it completely, the cloth and the line are not sent to the picture; the reflection in the water keeps them. Use 80% of the prior drop from weight and drag. During level flight, the horizontal span and vertical drop keep the tow line at 76 m. Above open terrain, the banner center drops from 47.53 to 38.03 m for the transport and from 44.80 to 35.84 m for the crop duster. Rendering and obstacle checks use the same span and drop. [Flutter of Ad Cloths](#flutter-of-ad-cloths) describes how it bends and ripples.

| Screen | Banner 39.6×13.2m at 110m | Previous banner 27.4×9.1m at 130m | Airship 39×15m at 120m |
| --- | --- | --- | --- |
| 1190×710 | 3.4% | 1.2% | 3.2% |
| 755×297 | 2.2% | 0.8% | 2.1% |
| 746×420 | 3.2% | 1.1% | 3.0% |

The battle camera looks down 20.6° with a vertical field of view of 44°. At this angle, the top edge is 1.4° above the horizon, so carriers clearing obstacles stay above the frame. Lower the camera angle or move farther back to check for visible aerial ads.

## Flutter of Ad Cloths

The [cloth calculation](../game-map/src/ads/cloth.js) runs in the vertex shader. JavaScript passes only the time and points of the path the plane has flown. The vertex arrays are made once and never rewritten.

| Cloth | Movement |
| --- | --- |
| Towed banner and line | Pass 26 points of the flown path, from the tail to the end of the banner, every frame. The cloth and the line bend along that path and turn with the plane. The ripple is 0 at the front edge, largest at the rear edge, and runs from front to back. It is larger and faster behind a faster plane. |
| Wall banner | Tied on all four sides. The middle sways by 0.1m. |
| Ground banner | Does not sway. It bends along nine ground heights recorded for the site. |
| Balloon cloth | Tied to the bars at the top and bottom and sways by 0.25m. The balloon and the cloth tilt within 3° around the point where the line is tied to the roof. |

- **Two sides:** Both sides are drawn. The back side mirrors the image coordinates so the text reads correctly.
- **Light:** The shader recomputes the direction of the bent surface, so folds change in brightness.
- **Pause:** Wall cloths and balloons hold still in the battle's pause menu and with reduced motion.
- **Impression checks:** Measure with a flat panel in front of the bent cloth (0.8m in front of towed banners, 0.3m in front of hung cloths).

## Ad Trucks

[Ad trucks](../game-map/src/ads/trucks.js) put an LED box (3.0×1.6m with a 2.92×1.46m screen on each side) on the bed of one in three trucks that drive on the map. They read the vehicle positions set by the traffic and battle driving calculations, so they follow the same signals and queues, and the box disappears when the truck is destroyed. Up to 24 trucks in the picture are drawn, and a vehicle that is not drawn because it is outside the picture or behind buildings carries no ad either. When the screen is smaller than 19 pixels (beyond 126m in battle on an iPhone) it becomes one box, and it ends at 6 pixels ([how they are chosen](#ground-billboard-models)). Like other moving cars, they are not in the [sun's shadow map](design/RENDERING-STRATEGY-CANON.en.md#shadows). They do not count impressions.

## City buses

City buses with side ads run on the Seoul map in both modes. The code is in [bus routes](../game-map/src/mapped/bus-routes.js), the [bus model](../game-map/src/world-real/bus-model.js), and [traffic](../game-map/src/world-real/traffic.js).

| Item | Specification |
| --- | --- |
| Model | Low-floor bus, 11.6m long and 2.5m wide. Buses alternate between trunk-line blue and branch-line green. They carry no route numbers, company names, or logos. |
| Roads | Only the widest roads (`primary`: Eulji-ro, Sejong-daero, Gangnam-daero). A bus drives 3.2m to the right of the center line on roads that run more than 420m from one edge of a tile to another. 288 of the 762 tiles have buses, 1,817 in all. |
| Spacing and speed | One bus every 260m in each direction, 8.6–9.6m/s |
| Side ads | 8×2m on each side, format `side`. Up to 32 buses in the picture. The stages and the end are the same pixels as for ad trucks. They share one batch with the truck screens, so they add no draw call. They do not count impressions. |
| Overlap with other cars | A car that overlaps a bus is not drawn until the bus has passed. When two buses overlap, the later one is left out. |
| Slopes | The body tilts to the road height at the front and rear wheels. |
| Battle | Buses follow the same driving and damage rules as other civilian vehicles. When a bus is crushed or destroyed, its body and wheels remain as wreckage and its side ads disappear. [Civilian vehicles](design/BATTLE-CANON.en.md#civilian-vehicles) |

The web and packaged apps use the same map assets. Tauri packages for Mac, Windows, iPhone and iPad include the aircraft models, Seoul site data, and all three ad image tiers. If one ad system fails to prepare, the other can still open. If total setup takes more than 30 seconds, the map opens without ads. [App files](../tauri/scripts/files.mjs) · [Map ad preparation](../game-map/src/world-real/map/billboards.js)

## Ground Billboard Sites

Ground billboards and digital screens use the Seoul site data in both modes. Gwangju does not load those sites. The [site selection tool](../game-map/tools/ads/ground-sites.mjs) selects sites on every Seoul map tile and writes them to the [site file](../game-map/public/ads/seoul-ground-sites.json). The map reads only that file. When tiles change, regenerate the file with the same command (`node game-map/tools/ads/ground-sites.mjs`) in the ad site step of the [region creation procedure](agents/skills/build-locationquest-region/SKILL.en.md). Site numbers count per tile and type (`-1_3/wall-screen/2`).

User instruction (2026-12-24): "We need the locations of every advertising screen in Seoul and of every screen attached to a building." Sites found in data come first, then inferred sites for department stores and well-known places, and rules fill in the rest. Each site has one basis (`basis`).

| Basis | Meaning | Faces | Source |
| --- | --- | --- | --- |
| `listed` | Confirmed screens and ad facilities | 271 | [Screen list](../game-map/tools/ads/seoul-real-screens.json) (location, size, source address), OpenStreetMap, media poles, Seocho-gu LED notice boards |
| `permit` | Rooftop sign permits from district offices | 387 | [Permit list](../game-map/tools/ads/seoul-rooftop-permits.json): public data of Gangnam, Seocho, Songpa, Dongdaemun, Gwanak, Gwangjin, Dongjak, and Mapo-gu |
| `fund` | Fund-raising billboards | 52 | Same file. Seoul sites in the public list of the Korea Out of Home Advertising Center |
| `map` | Bus shelter ad boxes | 18,676 | The map's bus stop models |
| `store` | One per department store (inferred) | 24 | Stores without a confirmed screen, out of 32 department stores |
| `place` | Well-known places (inferred) | 12 | Kyobo Life Building, Korea Press Center, Chosun Ilbo, Seoul Express Bus Terminal, Lotte World Mall, IFC Mall, Wangsimni Bitplex, Times Square, Sindorim and Gangbyeon Techno Mart, Yongsan Electronics Market, shops at Konkuk University Station |
| `rule` | Intersection walls, major-road rooftops, empty roof floors, windowless walls, piers on major roads, plazas, and retail roofs (inferred) | 9,222 | The map's buildings, roads, and traffic signals, and the uses in the building register |

Tool run on 2026-12-27: 28,644 faces on 762 tiles. By type: 18,676 shelter faces, 3,298 projecting screen faces (1,649 two-sided units), 2,962 wall screens, 1,428 wall banners, 1,365 roof floor banners, 387 printed rooftop signs, 141 ground banners, 121 rooftop screens, 140 ad balloons, 60 pole billboard faces (30 two-sided units), 36 media pole faces, 26 pole screen faces (13 two-sided units), and 4 ad columns.

Fit boards on buildings to the shape that the map actually builds, not to the box in the building data. The [shape tool](../game-map/tools/ads/real-shapes.mjs) calls the map's own functions to apply the building settings and to make the triangles of walls, roofs, outdoor units, awnings, shop signs, parts models, and landmark models. If a landmark model has a different outline or floor height from the building data, use the model's. Hang nothing on buildings that the map or the battle does not build: houses replaced by hanok models, platform records, and stations that pass over a road.

| Board | Fitting rule |
| --- | --- |
| Wall screen | Place the panel 0.35m in front of the most protruding surface within its rectangle. Take the outer side of a wall from the direction in which the outline runs. Reject the position if more than 10% of the wall lies over 0.9m behind that surface, if another wall of the building stands within 6m in front, or if a shop sign or building name lies within 0.3m. Then try 1m steps up and down to 16m and shifts to both sides, then the next wall, then 0.8 and 0.6 times the size. |
| Wrapping screen | Measure the front of each joined wall, set all pieces at the most protruding one, and widen them at the bends until their ends meet. Frame the pieces only along the top and bottom and shorten the cabinet at both ends. A side frame or cabinet side would show at the bend and cover the letters. Where the map model already draws the same screen (Dong-A Ilbo building), cover it at the size and height of the model's screen given in the list. |
| Rooftop board | Measure the roof height under the six leg ends and match the lowest one. If the heights differ by more than 0.6m or the panel, legs or braces come within 0.1m of a stair house, elevator tower, water tank or condenser, including those on an adjoining building, move the board inward (1~8m from the roof edge) or sideways. If no spot remains, leave the board out. Signs low enough to be hidden by the parapet wrap around it and stand 0.2m in front of the roof edge. If a permitted sign has no even spot, accept a difference of up to 2.5m and sink the legs on the higher side into the roof. |
| Roof floor banner | Lay the banner 0.16m above the roof only if the roof inside the rectangle is even within 0.1m. |
| Wall banner | Hang the banner 0.3m in front of the most protruding surface, 0.4m inside the wall corners, and outside the window positions. |
| Projecting screen | Mount it perpendicular to the wall on 0.4m brackets. Use only walls whose piers between windows are wider than the housing (0.36m). |
| Ad balloon | The line ends on the roof surface. The roof within 1.2m of it is even, and nothing within 8m rises more than 6m. |

The [fit test](../game-map/src/ads-fit.test.js) checks all of the more than 9,700 faces on buildings and every ground banner against the same shapes and the ground. It fails if any board is buried in or detached from its wall, covers a window or a sign, has a leg or line that floats above the roof, is a rooftop ad that [cuts through roof equipment](../game-map/tools/ads/roof-goods.mjs), or has cloth that floats above the ground. Clear space in front also accounts for buildings across the tile border.

For data with only an address, use the coordinates of a shop at the same address in the small-business store data. If there is no shop, use the position between the neighboring numbers on the same street. Along the river and expressways, use the center of the parcel on the cadastral map ([address matching](../game-map/tools/ads/rooftop_permits.py)). Copy only the location, the size, and the source address. Copy no business names, media names, descriptions, or images. These districts have not published a rooftop sign permit list: Jung, Jongno, Yeongdeungpo, Yongsan, Seongdong, Seodaemun, Gangseo, Yangcheon, Guro, Geumcheon, Nowon, Dobong, Gangbuk, Seongbuk, Eunpyeong, Jungnang, and Gangdong-gu.

| Order | Site | Data and placement rules |
| --- | --- | --- |
| 1 | Confirmed screens and inferred places | Mount the screen at the size in the data on the wall that directly faces the major road, on a building within 30m of the coordinates, or within 120m if no wall fits. Without a size, use the size from rule 3. Continue screens that wrap a cylinder or a corner onto the neighboring walls, and record the horizontal share of the image for each piece. Put freestanding screens on a pole, and build tall freestanding screens as ad columns. |
| 1b | Permitted and fund-raising rooftop signs | Stand one per face, up to four per building, on the roof edge facing the major road. Without a size, use 12×6m, or 18×8m for fund-raising billboards. LED notice boards are 5×3m pole screens. |
| 1c | Large department store screens | User concept: "Every department store must have one large advertising screen." The 8 stores with a confirmed screen use it. For the others, use the longest wall that faces the major road with clear space in front, at 0.6 times its length (8~20m wide, 16:9), with the bottom edge 8m above the base. If another wall screen is within 60m, use the next wall of the same building. If there is no other wall, use the first one. If no wall faces a major road, use a wall with more than 5m of clear space in front. |
| 1d | OpenStreetMap ad structures | `advertising=billboard·screen·column·poster_box` in the Seoul extract (`seoul-261211.osm.pbf`) ([extraction tool](../game-map/tools/ads/osm_ads.py), [extraction results](../game-map/tools/ads/seoul-osm-ads.json)). Use the `direction` tag when present. Otherwise, face the centerline of the nearest major road (motorway, trunk, primary, secondary, or tertiary). Place an 8×4m billboard 4m above ground or an advertising column measuring 1.2×2.4m on a 0.3m base. If the ad structure lies inside a map building, find walls of that building that are at least 3m long and face the road directly (normal dot product of at least 0.6), and mount a 16:9 screen 1m above ground on the wall that fits the largest one. Set the viewing point at the end of the clear distance in front of the wall, up to 40m. |
| 1e | Roadside ad facilities in public data | List real facilities without point coordinates in the [real facility list](../game-map/tools/ads/seoul-real-ads.json) with their start, end, count, and source. According to Gangnam-gu data, the Gangnam-daero media poles (G-LIGHT) are 18 three-sided columns along 760m between Gangnam and Sinnonhyeon stations. Divide the line between the two stations into 18 sections and place a column at the middle of each, alternating sidewalks. Snap the point to the centerline of Gangnam-daero, then place the column on the sidewalk 1.5m beyond the farthest point, perpendicular to the centerline, where the road surface ends. If a building or street stall lies within 1.2m of the column, or the column touches a roadway surface, move it to the nearest free spot up to 15m along the road in 5m steps and up to 10m inward in 0.5m steps. The face toward the roadway is reserved for media art and carries no ads. Hang ads on the two faces toward the sidewalk (±120° from the roadway face). |
| 2 | Billboards already on the map | Front and back faces of bus shelter ad boxes (0.98×1.6m). Add only the ad panel, 4mm in front of each ad box face on the bus shelter model ([bus-stops.js](../game-map/src/world-real/bus-stops.js)). Find the shelters with the same rule the Seoul map uses to place its stops (`stopSites(data, true)`). |
| All | Sites with clear space in front | Skip the site if the panel center or any of the points 1m, 2.5m, and 5m in front of it is inside a building (shelter faces and OpenStreetMap panels). Building polygons that lie over a major road centerline, such as station and underground mall outlines, do not block the view and do not count as walls for screens. A wall screen can be at most 0.6 times as wide as the distance to its viewing point. In landscape view (1190×710, vertical field of view 47°), the screen spans a width of 1.46 times that distance, so the entire panel fits. |
| All | Freestanding ads | Seen from above, the whole rectangle of a pole billboard, pole screen, media pole, or ad column (full panel width, both faces, service walkway) stays at least 0.3m from buildings and roadways. Buildings include those of neighboring tiles and exclude the buildings over roads that the map does not draw ([over-road.js](../game-map/src/mapped/over-road.js)). Roadways are all roads except footpaths, plus the roadway surfaces in the road register. If the rectangle touches one, move the ad to the nearest free spot: up to 90m along the road for public-fund billboards and up to 30m around the point for the others. Spots with a blocked front, on water, or touching another panel are not used. If no spot fits, leave the ad out and record it under `unplaced` or `dropped` in the site file. The site tool and the test share the [overlap calculation](../game-map/tools/ads/stand-clear.mjs). |
| 3 | Wall screens facing intersections | Use groups of at least two traffic signal poles within 35m, and points where the centerlines of major roads with different names meet. Merge signal groups within 60m of such a point into it. For each intersection, consider walls at least 10m long on buildings at least 12m high, 12~45m from the center (12~70m where major roads meet) and facing it with a normal dot product of at least 0.6. Score = facing alignment × min(wall length, 20) / distance. Sample the line from the center to the wall every 2m and skip the wall if a taller building blocks the panel's bottom edge. Allow two screens per intersection and one per building, at least 80m from any other wall screen, including confirmed ones. Use only buildings registered as shops, offices, retail, lodging, culture, sports, broadcasting, transport, or entertainment. The panel is 16:9 with width min(12m, wall length − 2m, distance to the viewing point × 0.6), its bottom edge 5m above the base, and its top edge at least 1m below the roof. |
| 4 | Rooftop screens facing major roads | Use buildings at least 20m high with a footprint of at least 300㎡ and within 40m of a major road centerline, with the same uses as rule 3. Start with the tallest and place up to four per tile, at least 150m apart. Stand the panel 2m above the roof and 1m inside a roof edge (up to 8m if the roof is uneven) at least 6m long that directly faces the nearest major road (16:9, width min(12m, edge length − 1m)). Place only panels that count as visible from the road. From an eye height of 1.7m, start where the panel center is seen at 30° and step back 5m at a time, up to a straight distance of 70m. Take the first position that is on a road surface, has no building within 3m, and has no other roof above the line from the eye to the panel's bottom edge. If there is none, place no screen on that roof. |
| 5 | Roof floor banners | Flat roofs of buildings 6~30m high with a footprint of at least 260㎡ within 60m of a major road centerline. Add parking structures, factories, and warehouses to the uses in rule 3. Call the same function that places rooftop objects on the map, and find a rectangle 1.6m away from elevator towers, stairwells, water tanks, and outdoor units and 1.2m from the roof edge. Try sizes from 40×20m down to 8×4m. Place up to three per tile, at least 150m apart. |
| 6 | Wall banners | Windowless walls of buildings at least 18m high, within 120m of a major road centerline, facing the road with more than 20m of clear space in front. Count window positions with the same formula as the map's wall shader ([facade-skin.js](../game-map/src/world-real/factory/facade-skin.js)). Apartment end walls shorter than 9m have one column of windows in the first bay, so use the width beside it. The banner is 3.2~6.4m wide and up to 2.6 times as tall (16m), with its bottom edge at least 5m above the base. Start with wide walls near the road and place up to four per tile, more than 120m apart. |
| 7 | Projecting screens | Walls at least 5m long on buildings at least 10m high within 30m of a major road centerline, with the same uses as rule 3. Mount a two-sided 1.8×3.2m screen (2.7×4.8m on buildings 20m or higher) on the border between window bays, with its bottom edge 4.5m above the base. Place up to four per tile, more than 90m from other projecting and wall screens. |
| 8 | Ground banners | Sidewalk areas of at least 250㎡, plazas first and then by size. Within 90m of a major road, try 24×12, 20×10, 16×8, and 12×6m. The banner must be 2m inside the edge and clear of roadways, bicycle paths, water, grass, buildings, bridges, crosswalks, parking lots, bus stops, stairs, trees, streetlights, signs, fences, and landmarks. Lay it 5cm above the ground only where the slope is within 6% and the surface computed from 3 by 3 heights stays within 3cm of the real ground. The bottom of the text faces the major road. Place up to three per tile, more than 150m apart. |
| 9 | Ad balloons | Roofs of department stores and of retail buildings with a footprint of at least 1,000㎡, 10~70m high. Tie them at an even spot toward the major road, more than 600m apart. |

A roof floor faces the camera more directly than a wall once the camera looks down by more than 35°. With the opening battle camera (20.6°), a panel of the same area covers 3.3% of the screen on a wall and 0.6% on a roof floor. The same applies to plaza floors, so ground banners count when seen from above or up close.

Record a viewing point for each site (`view`: the intersection center or a point on the major road for wall screens, the road position found by the rule above for rooftop screens, 8m in front of the ad face for media poles, and 5m in front of a shelter face). The test tool places the camera at that point.

Sites excluded by the rules: 2,247 walls blocked from view at intersections, 333 walls without a position clear of signs and protrusions, 1,234 rooftops too high to count from the road, 988 rooftop screens whose viewing point is blocked, 890 shelter faces blocked in front, 32 roof floors without an empty rectangle, 360 roofs without an even spot for the legs or blocked by rooftop objects, 84 roofs without an edge facing the road, 128 windowless walls with a building or protrusion in front, 480 positions unfit for a projecting screen, and 3 roofs without an even spot for a balloon. Five sites in the data are left out because their buildings carry no ads: three confirmed screens (Koreana Hotel, Hamilton Hotel, and 152 Sejong-daero) and two permitted rooftop signs. 14 sites in the data could not be placed, and the tool prints their numbers.

### Buildings without ads

Keep ads off the walls and roofs of the buildings below, even where a real screen is confirmed. The site tool skips them, and the [fit test](../game-map/src/ads-fit.test.js) fails if a single face hangs on one.

| Building | How it is identified |
| --- | --- |
| Religious buildings | The building register lists a religious use, the building name contains a church, cathedral, temple, religious hall, or shrine ([name rules](../game-map/tools/factory/landmarks/faith.mjs)), or OpenStreetMap marks the building as religious. A commercial building with a church on one floor is also skipped if its name lists the church. |
| National heritage | Buildings linked to structures and registered heritage in the Korea Heritage Service list, buildings that contain the listed coordinates, and buildings inside designated heritage areas (OA-21138). A building that only stores artifacts such as paintings or books does not count as heritage. |
| Dedicated models | Landmarks, palaces, early modern buildings, religious buildings, and hotels built from photos ([model list](../game-map/src/world-real/factory/models/sights/)), Hamilton Hotel, and landmarks built as a church, temple, or hanok. |

Lay no ground banners inside designated heritage areas. Shelter ads on roads through those areas stay because they follow the real bus stops. The [list tool](../game-map/tools/ads/no-ads.mjs) extracts the numbers of religious and heritage buildings and the area shapes into the [list file](../game-map/tools/ads/seoul-no-ads.json). When a new region or model arrives, run this tool and then regenerate the sites.

## Ground billboard models

[Mesh generation](../game-map/src/ads/ground-parts.js) builds each type of ad display from several mesh parts. The origin is at the center of the display face, and +z points forward.

| Placement | Parts |
| --- | --- |
| Wall-mounted LED display | Frame, housing (a 0.3m box behind the display face), four wall mounting brackets, ad face |
| Rooftop LED display or printed sign | Frame, housing (0.5m), one support leg per 4m of display width (at least two) with diagonal rear braces, three horizontal beams, housing brackets, ad face |
| Pole-mounted billboard or LED display | Pole from the ground to the center of the display, two crossbeams at the top and braces, frame, housing, maintenance platform and railing below the display, two ad faces back to back with the pole between them |
| Projecting screen | Housing (0.32m) and frame, two wall brackets, two ad faces |
| Wall and ground banner | Cloth only (384 triangles) |
| Ad balloon | 5m balloon with two red stripes, bars above and below the cloth, a line down to the roof, a 3×6m cloth |
| Ad column | Base, body, cap, frame, ad face |
| Media pole | Triangular column body with 1.5m sides, information box at the bottom (1.2m), cap, and, on each of the two sidewalk faces, a frame and an ad panel (1.35×2.4m, bottom edge 2.6m above the ground) |
| Roof floor banner | Ad face and four timbers that weigh down its edges |
| Shelter ad box | Ad face only (the box is part of the bus stop model) |

Each part is cut once per type at a base size. Sites are drawn as instances (one mesh drawn at many sites in one call), stretched to the size of each panel.

| Drawing | Value |
| --- | --- |
| Ad faces | One batch for rigid panels and one for bending cloths (up to 64), two draw calls in total. Each panel picks one image from a single [texture array](#ad-images-and-textures). |
| Bodies | One batch per shape, ten including the pieces of wrapping screens. They cast shadows. Up to 270 triangles per ad face. |
| LED pixel grid | The ad face shader draws a dark gap every 8cm. Once a gap is narrower than three screen pixels it starts to blend into an even darkness, and at one pixel only the even darkness is left. |
| Gathering distance | The panel's long side × 75, from 250m to 2,500m. 900m for a 12m panel and 250m for shelter ads. The gathered displays are then filtered as below. |
| Displays drawn | Of the gathered displays, only those within the [end of what is drawn](design/RENDERING-STRATEGY-CANON.en.md#fog-and-draw-distance), inside the picture and not hidden by buildings. They are [chosen again](../game-map/src/ads/board-view.js) whenever the camera moves 5m or turns 2.7 degrees or what buildings hide changes, and only what is drawn is uploaded. Each body has a paired mesh that gathers only what the sun sees and casts the shadows, so bodies outside the picture still cast theirs. |
| Far away | When the panel's long side is smaller than 19 pixels, the display becomes a box in the average colour of its picture and a post, drawn in one box batch of the displays. Posts and legs leave first, once each is smaller than 6 pixels. The model goes once the box has finished its 0.25-second dither. A display that left the surroundings and came back stands at once in the one form for its distance. Below 6 pixels it is not drawn. A falling display is always drawn as the model. |
| Refilling the batch | Checked every 0.4 seconds, when the camera has moved 40m, a map tile has appeared, or a panel has broken or been rehung. Up to 256 faces at once. The busiest spot in Seoul has 140. |
| Preparation | The first load prepares all models, images, sites, and shaders before the screen opens. After that, no button in exploration or battle fetches a file for ads. Deploying from exploration adds five battle lights to the scene, which recompiles every map shader, and the 9 ad shaders are recompiled with them. |

| Lighting | Day | Night (when the streetlights turn on) |
| --- | --- | --- |
| LED display and media pole | 0.55 | 0.9 |
| Printed billboard | 0 | 0.55 |
| Ad column | 0 | 0.6 |
| Shelter ad box (backlit) | 0.12 | 0.6 |

The values set the emissive intensity of the ad face material (the ad image also serves as the emissive map). Lit LED displays and ad truck screens reflect only 12% of sunlight and skylight, like the black louvers on real displays, so the text reads the same on the sunlit and shaded sides. At night white stays below 1. At 1.5 the bloom spread over the background and washed out its color, leaving white text on blue at a contrast of 1.5:1. At 0.9 the contrast is 3.1:1, the same as by day. Printed faces (signs, banners, ad columns, shelters, bus sides, and the towed banner and airship) reflect only 20% of direct sunlight. At full reflection a sunlit banner burns out and white text on blue sinks to a contrast of 1.5:1.

## Billboard destruction and rehanging

User concept (2026-12-24): tank shells hit and destroy ads, and when a building collapses its ads move elsewhere. Panels break only in battle and stay intact in exploration. [Billboard state](../game-map/src/ads/boards.js) holds the state of each panel, and [battle billboards](../game-map/src/battle/boards.js) connects it to the battle. After exiting a battle, exploration uses the original billboards and buildings.

| Item | Specification |
| --- | --- |
| Hits | A shell hits when the line it traveled in one step crosses an ad face. The same applies to shells from the tank, its escorts, and enemies. |
| Where a shell stops | Shells explode at rooftop, pole, column, media pole, and projecting panels and at balloons. Wall screens, wall banners, and roof and plaza floors take damage and the shell continues to the building or the ground. Shelter ads take damage and the shell passes through. |
| Strength | The building damage of one main gun shell (155). Each shell reduces it by the damage it does to buildings. |
| Breaking | With a flash, the darkened panel and its body tip forward, fall, and disappear on reaching the ground. At that moment, and when the ad is hung again, [the shadow in that place](design/RENDERING-STRATEGY-CANON.en.md#shadows) is redrawn. The pieces of a screen that wraps several walls and the two faces of a two-sided panel fall together. Up to 32 pieces move at once. |
| Left log | `> BILLBOARD 12×7m -> [BURNED_OUT]` in Korean, English, Japanese, and German. Shelter ads and panels that fall with a building are not logged. |
| Moving the ad | Move the image and the impression number of a broken panel to the nearest intact panel within 320m. Skip panels in view of the camera and panels already holding another panel's ad. Shelter ads move to shelters. The moved ad starts a new impression count. |
| Rehanging | After 60 seconds, once the tank is more than 80m away and the site is out of view, the panel returns to its original place along with its ad. |
| Building collapse | All panels on the building fall. The sites stay empty until the player presses `Restore city`. |
| Cover | When a building that hides the tank fades, its panels fade with it. |
| Not an enemy | Billboards, banners, balloons, ad boxes, ad planes, and airships are not in the enemy list. They are excluded from automatic aiming, kill counts, waves, radar, and rewards. |

## Second 3D Ad Phase Plan

User instruction (2026-12-24): plan and start building 3D units and ad screens, the banners those units carry with a flutter effect, and oversized banners on building walls, roofs, and the ground, and verify them on a separate branch. The missing types come from comparing the current set with the 17 types in Article 3 of the Enforcement Decree of the Outdoor Advertisements Act.

| Ad type | Already built | New in this phase |
| --- | --- | --- |
| Aerial carriers | L 30 airship, C-130J transport plane | Piper PA-25 Pawnee agricultural plane (7.55m long, 11.02m span, 2.18m high). This type tows 30×90ft banners in service ([research record](records/BILLBOARD-ADS-AERIAL-20261212.en.md)). |
| Towed banner | 27.4×9.1m banner behind the transport plane. JavaScript rewrites 96 vertices every frame. | The shader computes the vertices of the cloth and the towline. JavaScript passes only 26 points of the flown path. |
| Vehicles | None | Ad truck: one in three trucks on the map carries an LED box (3.0×1.5m on both sides). |
| Ad balloon | None | A 5m balloon tethered to the roof of department stores and large shops, with a 3×6m vertical cloth |
| Screens | Wall, rooftop, pole, ad column, media pole | Projecting screens (perpendicular to the wall, two-sided) and the back faces of pole billboards |
| Wall banner | None | Vertical banners on walls without windows |
| Roof banner | 8×4 to 16×8m | 20×10, 24×12, 32×16, and 40×20m |
| Ground banner | None | 12×6 to 24×12m banners on plazas and wide sidewalks |

Not built: arch ads would block the streets the tank drives on. Posters, flyers, standing signs, and window ads fill 1.5% of the screen only from within 5m.

**Site rules**

| Site | Rule |
| --- | --- |
| Wall banner | Compute the windows with the same formula as the map's wall shader and use only the width without windows. On apartment end walls (shorter than 9m) that is everything except one column of stairwell windows. Keep 0.4m from the corners and 0.3m from signs, and hang the cloth 0.3m in front of the foremost surface. Take walls with more than 20m of open space that can be seen from a major road first, up to four per tile and more than 120m apart. |
| Roof banner | Keep the current rules (level roof, 1.6m from rooftop objects, 1.2m from the roof edge) and try the largest size first. The bottom of the text faces the major road. |
| Ground banner | Inside wide sidewalk areas, 2m or more from the edge. Reject sites that overlap a roadway, water, railway, building, tree, crosswalk, bus stop, stairs, or street furniture. Record the ground height at 3 by 3 points so the cloth bends with the ground. The computed surface must stay within 3cm of the real ground everywhere in the rectangle. |
| Projecting screen | Between windows on shop and office walls that face a major road. It stands perpendicular to the wall with a 0.4m gap. |
| Ad balloon | Roofs of department stores and of retail buildings with 1,000㎡ or more of floor area, more than 600m apart. |

**Cost limits**

| Item | Limit |
| --- | --- |
| One cloth | 384 triangles. Wall, ground, and balloon cloths share one batch: 1 draw call, up to 64 at a time |
| Towed banner | 2 draw calls (cloth and line), 500 triangles. 26 points are passed per frame |
| Ad plane | 2 draw calls, 1,500 triangles |
| Ad trucks | 2 draw calls (box and screens), 100 triangles per truck, up to 24 in the picture |
| New textures | 0. They share the ad image array. |
| Extra draw calls with ads on | Up to 8 more than the first phase |

**Acceptance criteria**

- JavaScript rewrites 0 cloth vertices per frame.
- Text reads correctly from both sides of the cloth. The cloth bends along the flown path when the plane turns.
- The fit test checks every new board against the real building shapes and ground: 0 boards overlap a window, sign, or corner, sink in, or float.
- When a building collapses, its wall banners, roof banners, projecting screens, and balloons disappear with it.
- Ads never count as targets, kills, wave units, or radar contacts.
- With ads on, the first load finishes preparing all models, images, and shaders, and no later button press fetches ad files. With ads off, 0 ad files are fetched.
- Photos from headless WebKit and Chrome show no sinking, floating, reversed text, or flicker.

**Measured values (2026-12-24, headless browsers on a Mac, 1190×710, ads on and off alternated twice)**

| Place | WebKit median frame (on/off) | Chrome median frame (on/off) | Draw calls (on/off) | Triangles (on/off) | Textures (on/off) | Compiled shaders (on/off) |
| --- | --- | --- | --- | --- | --- | --- |
| Yeouido | 8~9/9ms | 10.8~12.1/12.0~12.3ms | 247/235 | 1.06M/1.05M | 300/289MB | 122/149 |
| Mangwon-dong | 10~11/9ms | 9.8~15.0/9.0~12.2ms | 315/303 | 1.16M/1.15M | 352/341MB | 116/131 |
| Munjeong-dong | 9/10ms | 13.5~14.3/8.4~13.0ms | 270/253~259 | 0.91M/0.90M | 374/363MB | 118/142 |

Values varied widely between rounds, so two places were measured six more times each. The medians with ads on and off were 10.0ms and 9.7ms in Chrome at Mangwon-dong, 10ms and 9.5ms in WebKit at Mangwon-dong, and 13.9ms and 14.4ms in Chrome at Munjeong-dong. The differences are within the 1.5~3ms spread between rounds.

Turning ads on adds 11~17 draw calls, 11MB of textures, and 10 files (2.5MB). Fewer shaders are compiled with ads on because the light is set before the ads are prepared, so the map's shaders are not compiled an extra time without the reflection image. In exploration, and in a battle opened directly, ads compile 0 shaders and fetch 0 files after the screen opens. Deploying from exploration fetches 0 ad files and recompiles 271 shaders with ads on (9 of them for ads) and 262 with ads off.

## Ad images and textures

User instruction (2026-12-27): “Work out what each placement is, whether an LED screen, something on a wall, a bus, or something a plane can fly, then make the ads to fit and put them up.” S∆SS Studio, Dusk Sortie and Shura Shrine each use seven [formats](../game-map/src/ads/sheet.js). Every ARGOS placement uses the [Gemini atlas](#argos-ad-artwork).

| Format | Source size | Placements | Desktop cell (pixels) |
| --- | --- | --- | --- |
| `screen` 16:9 | 1920×1080 | Wall, rooftop, and pole LED displays | 608×352 |
| `board` 2:1 | 2048×1024 | Rooftop signs, roof floors, plaza floors, pole billboards, ad trucks | 544×352 |
| `column` 1:2 | 1024×2048 | Wall banners, ad balloons, ad columns | 320×608 |
| `pole` 9:16 | 1080×1920 | Projecting screens, media poles | 320×608 |
| `shelter` 0.615:1 | 1024×1664 | Bus shelter ad boxes | 512×800 |
| `banner` 3:1 | 2048×683 | Plane banners, airship sides, wide panels | 640×192 |
| `side` 4:1 | 2560×640 | City bus sides, the widest panels | 1152×256 |

- **Layers and cells.** Each of the three seven-format advertisers has one layer in the texture array. A layer is divided into seven cells, one per format. Shelter images are read from the closest distance and get the largest cell. The shader reads only inside a cell, so neighboring images do not bleed in.
- **Sharing.** Ground billboards, cloths, trucks, buses, the airship, and towed banners share the array and the ARGOS atlas. Changing an ad changes only its image number and creates no texture.
- **Fitting a panel.** Each panel uses the format closest to its aspect ratio. Panels taller than they are wide use only portrait formats (`column`, `pole`, `shelter`). The whole image is centered on the panel with no cropping or color change. Where the ratios differ, the space left takes a blurred extension of the nearest edge color: 11.5% at the top and bottom of a wall banner, 7% on an airship side. The layout never places two copies of an image side by side.
- **Baking.** `node game-map/tools/ads/ad-sheets.mjs <image folder>` reads seven PNGs from each of `sass`, `dusk` and `shura` and checks the aspect ratio and opacity. It leaves missing sets untouched and ignores any old `argos` folder. The map requests the three sheets for its device class and one ARGOS atlas.

| | Phone | Tablet | Desktop |
| --- | --- | --- | --- |
| One layer | 576×704 | 864×1056 | 1152×1408 |
| Whole array with mipmaps | 1.6MB | 3.6MB | 26.0MB |
| Without compression | 6.5MB | 14.6MB | 26.0MB |

On touch devices, a worker packs the array as ASTC 4×4 while the map loads. Desktops use uncompressed RGBA8.

## Ads on the 2D map

[Tow plane propellers](../game-map/src/pixel-real/ad-propellers.js) share [hub positions and angles](../game-map/src/ads/propellers.js) with the 3D map. The transport has four six-bladed propellers. The crop duster has one two-bladed propeller on its nose. Rotation follows flight time. Project the tips using the aircraft’s heading, pitch and bank and the map’s height scale. Skip the blades when the diameter spans less than four map pixels or the aircraft is off screen.

The [2D map](../game-map/src/pixel-real/ads.js) [assigns artwork](../game-map/src/ads/ground-art.js) in Seoul site file order before picking visible tiles. Every fixed panel uses the same artwork number and source rectangle as in 3D. The map uses each site’s centre and height. Floor panels follow their orientation. Upright artwork faces the reader. Tiny panels use the advertiser’s colour.

In both cities the [aircraft](../game-map/src/pixel-real/ad-flight.js) fly in order, starting with the transport, followed by the airship and crop duster. The 3D flight calculations use the 2D view width and ground elevation. Airship panels and towed banners count their own ARGOS passes. Reduced motion hides aircraft. Routes and pins appear above the artwork, which receives no input. The 2D map contributes no 3D impressions.

## ARGOS ad artwork

Use all six designs from the [Gemini original](../references/Gemini/argos_ci_3_6.html): OS, Enterprise, Autonomous, Defense, Cloud, and Pro. The artwork carries the original copy, triangular A and circular eye, and line breaks across 3:1 towed placards, 16:9 rooftop screens, and 2:3 wall and shelter posters.

| Original preview | Artwork used on the map |
| --- | --- |
| All white and all obsidian | Each of the six designs gets one white and one dark background. |
| Mixed day and night | OS, Autonomous, and Cloud use the white art. Enterprise, Defense, and Pro use the dark art. These images also appear in the single-color previews. |
| Breach override on and off | Cloud and Pro each get a red eye and warning on both backgrounds. The other four designs look the same in both original states. |

Each format has 12 regular images and four red warnings. The 2D map, 3D map and battle share these 48 images. Select the closest of the three original aspect ratios and centre the whole image. All sections of a wrapped screen share one image and show adjacent slices. Vehicle sides use the 16∶9 screen on trucks and the 3∶1 banner on buses. Aircraft use the banner. Keep advertiser rotation, distance cutoffs and impression rules. If the atlas cannot load, ARGOS panels use their distant colour. Do not package or request the old ARGOS sheets.

The [artwork baker](../game-map/tools/ads/argos-ci.mjs) captures the original HTML’s ad faces into 1,536×1,536 and 768×768 atlases. Pass `--evidence <directory>` to produce a side-by-side sheet of the 48 original faces and rendered assets. The [placement lookup](../game-map/tools/ads/argos-ci-sites.mjs) reports Seoul roof, wall, and shelter IDs and coordinates for every design, color, and warning. On every new ARGOS aerial pass, the existing rotation advances to the next artwork.

## Assigning advertisers to placements

The [assignment rule](../game-map/src/ads/catalog.js) goes through the placement file in order, so a placement always shows the same advertiser. It makes no calls to external ad networks.

- It picks the advertiser whose nearest ad within 160m is farthest away. When several advertisers have none nearby, it picks the one with the fewest ads in that format.
- When a new placement becomes the nearest neighbor of an earlier one, the earlier advertiser is excluded. Of 28,644 faces in Seoul, none shares an advertiser with its nearest neighbor.
- One advertiser uses every piece of a screen that wraps around several walls.
- The airship and planes switch to the next advertiser on every pass in front of the camera. A plane that crosses twice carries the next advertiser on its way back.
- Trucks and buses rotate through the four advertisers in batch order.

| Format | Faces | sass.studio | DuskSortie | Shura Shrine | Argos |
| --- | --- | --- | --- | --- | --- |
| `shelter` | 18,773 | 4,690 | 4,692 | 4,704 | 4,687 |
| `pole` | 3,342 | 835 | 835 | 833 | 839 |
| `screen` | 3,117 | 781 | 779 | 778 | 779 |
| `board` | 1,713 | 428 | 432 | 427 | 426 |
| `column` | 1,584 | 395 | 401 | 392 | 396 |
| `side` | 65 | 19 | 15 | 11 | 20 |
| `banner` | 50 | 11 | 14 | 10 | 15 |

These are the panels in the placement file (2026-12-27), counted by the format closest to each panel. Moving buses, trucks, and aerial ads are not included.

## Fixed-term sponsorship trial

See the [Fly Pieter case study](records/BILLBOARD-ADS-FLY-PIETER-20261229.en.md) for the paid sponsorship example. In the [local preview](research/billboard-ad-poc/README.en.md#local-fixed-term-sponsorship-preview), operators check the date, approved period, creative, and reason for falling back to demo artwork.

| Who or what | Local trial rules |
| --- | --- |
| Player | Choose Explore or ARGOS deployment from the home screen. Placements live in the 3D scene. Aerial placements follow the current visibility rules, including the battle camera angle. |
| Advertiser and operator | Advertisers propose a placement and period with artwork in the required format. Operators change the approval state and dates of mock proposals and compare the sponsored and demo creative in each mode. |
| Placements | Seoul has a towed plane banner, one wall-mounted digital screen, and one printed rooftop billboard. Gyeonggi Gwangju has a towed banner. The preview marks its digital screen and billboard as unsupported. The airship and moving vehicles are outside the trial inventory. |
| Dates and approval | Korean calendar dates include the first day and exclude the end date. Select a creative only when exactly one approved campaign is active for that mode. Demo artwork covers dates with multiple approvals, missing or withdrawn approvals, expired campaigns, or a format mismatch. |
| Ground placement check | Store the placement ID, source, position, direction, slope, building key, and face dimensions with the approval. Use the current placement’s demo creative if the fingerprint is missing or differs from the current record. |
| Reporting | Fixed-term sponsorship contracts specify placement and dates. Visibility is a separate metric. Ad networks settle based on their eligible impressions and payout statements. This trial uses mock data to check placement assignment. |

## Impression criteria

[Impression detection](../game-map/src/ads/exposure.js) follows the IAB and MRC In-Game Measurement Guidelines 2.0 (2022-08-31) and the Metamoa SDK values.

Since 2027-01-02, neither exploration nor battle runs this check. It stays off until a feature uses the impression data. The values below apply when it is turned back on. Ads still render as before.

| Criterion | Value |
| --- | --- |
| Screen coverage | The visible ad surface covers at least 1.5% of the screen. |
| Visible fraction | At least 50% of the ad surface is visible. Exclude areas obscured by buildings, terrain, trees, or map UI elements (buttons and panels), as well as areas outside the screen. |
| Angle | The angle between the ad surface and the camera is 55° or less. |
| Continuous duration | 2 consecutive seconds (same for aerial ads and ground billboards). Restart the timer if the tab is hidden, the window loses focus, or any criterion stops being met. |
| Check interval | 200ms. Render only the ad faces once to a small render target (half the screen size), test them against the map depth, and read the pixels asynchronously. The scene is never rendered again for this check, and the buffers are created once and reused. River reflections and back faces are excluded. Aerial ads and ground billboards take turns using the same [ID pass](../game-map/src/ads/id-pass.js). |
| Ground display candidates | The display must be in the current batch, in view, facing the camera (within 65°), and within 1.1 times the distance at which it can cover 1.5% of the screen when viewed head-on. Measure up to 12 displays at once, starting with those expected to appear largest on screen. Restart the timer for any display that drops out of the candidate set. Exclude displays with a recorded impression. |
| Record | One impression per token. When the check is on, impressions are stored only in the tab's record (the latest 200 entries). The app sends them to neither the server nor the provider. |

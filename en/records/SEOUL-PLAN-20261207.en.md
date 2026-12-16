# Seoul Expansion Assessment and Plan

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/SEOUL-PLAN-20261207.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-07 · [LocationQuest PRD](../PRD.en.md) · Current rules: [Terrain Data Canonical Spec](../design/TERRAIN-DATA-CANON.en.md) · [Rendering Strategy](../design/RENDERING-STRATEGY-CANON.en.md) · [Infrastructure Canonical Spec](../INFRASTRUCTURE-MIGRATION-CANON.en.md) · [Operations Pause Record](PAUSE-TODO-PLAN-20261207.en.md)

Original user instruction: "Use everything you've learned building Gwangju, including the pain points, bugs, risks, techniques, and ways to get source data. Assess whether you can build Seoul, how you would build it, and what else you would need. Then make a plan."

On 2026-12-07, four people split up the assessment. They made no changes to the code or operations and downloaded no new Seoul source files. The assessment distinguishes measurements from the Gyeonggi-do building files, nationwide business and bus stop files, and Gwangju tile outputs already on the Mac mini from estimates based on official statistics. The individual assessments provide the details: [Map Rendering and Build](SEOUL-DIAG-MAP-20261207.en.md) · [Source Data and Places](SEOUL-DIAG-SOURCES-20261207.en.md) · [Delivery, Hosting, and Infrastructure](SEOUL-DIAG-DELIVERY-20261207.en.md) · [Game Rules, Courses, and Screens](SEOUL-DIAG-GAME-20261207.en.md)

## Can We Build It?

1. **Yes.** The 960m tile streaming, distant terrain, worker-thread floor plans, course rules, course builder, and on-site verification screen work across cities. First, roughly 40 places in the implementation need to stop assuming Gwangju is the only city. Seoul is west and north of Gwangju's grid origin, so its tile indices are negative, and the tile list validator rejects them. Other Gwangju-specific settings include municipal code 41610, the city boundary, the limit of 36 neighborhood names (Seoul has 427 administrative neighborhoods), the 38.4km distant terrain extent, the lookup tables that find courses and places by name, the 9 regions, stamps, ranks, and the first course.
2. **There are four requirements.**
   - Move map data out of the app deployment. Adding Seoul raises the upload size to 514~1,207MB (917MB expected), above the team's 300MB deployment cap. The upper estimate also exceeds the Vercel Pro limit of 1GB. Moving the maps to R2 brings the app deployment to about 26MB.
   - Read build inputs one line at a time. The Seoul business file has 552,422 rows (33 times Gwangju's measured 16,662 rows). Reading all buildings and businesses at once, as the build does now, brings memory use to 7~8GB, exceeding the Mac mini's 8GB build budget.
   - Reduce memory use for dense tiles. A dense residential tile in Seoul is estimated to contain about 4 times as many buildings as Gwangju's densest tile (1,298 buildings in Gyeongan-dong), using the measured count of 5,473 buildings in a 960m cell in old Seongnam. Estimated WebKit tab memory use on the iPhone configuration is 1.0~1.2GB, above the 750MB target.
   - Obtain Seoul source data. Get the V-World integrated GIS building dataset for Seoul (login required), the OpenStreetMap South Korea extract (280MB), individual datasets from Seoul Open Data Plaza (walking network, crosswalks, bridges, and pedestrian entrances), and elevation tile N37 E126.
3. **The three biggest risks are as follows.**
   - Memory use and frame rates for dense tiles on physical phones. Gwangju has yet to be measured on a physical phone either.
   - GPS between high-rise buildings. Estimates based on published measurements put the pass rate within 15m at 20~44% between high-rises and 65~97% in typical urban areas.
   - The volume of places to review. Seoul has 17,082 candidate bus stops alone. For half the stop IDs, the two rows with the same ID differ in position by more than 8m (median 8.2m), so Gwangju's rule requiring the two sources to agree within 8m cannot be applied as written.

## Gwangju and Seoul

| Item | Gwangju | Seoul | Basis |
| --- | ---: | ---: | --- |
| Area | 430km² | About 605km² | Official statistics |
| 3D tiles (960m) | 556 | About 760 | Calculation |
| Buildings | 58,364 | About 610,000 | Gwangju measured, Seoul 2020 statistics |
| Buildings per dense tile | 1,298 (Gyeongan-dong) | About 5,000 | Based on the measured count in a cell in old Seongnam |
| Businesses | 16,662 rows | 552,422 rows | Measured (2026-09 version) |
| Bus stops | — | 17,082 | Measured (2026-11-09 version) |
| Administrative neighborhoods | — | 427 | Measured |
| Gzipped tile data | 29.1MB | 135~175MB | Gwangju measured, Seoul estimated |
| Map build | 22 minutes | 1.3~2.5 hours | Gwangju measured, Seoul estimated |
| Initial 3D load | 3.85MiB | About 8.7MiB | Gwangju measured, Seoul estimated |
| App deployment | 267MB | 514~1,207MB (maps included) · About 26MB (maps hosted separately) | Calculation |
| Database growth | — | About 138MB per 10,000 places | 13.8KB per place |

## What Seoul Needs

- **Source data:** V-World's Seoul building files, the OpenStreetMap South Korea extract and a tool to clip it, individual Seoul Open Data Plaza datasets, elevation tile N37 E126, and Seoul's administrative neighborhood boundaries. Seoul has no equivalent bundle for the 23 geospatial datasets Gwangju published (road surfaces, streetlights, contour lines, and others). S-Map and the 3D buildings from V-World and the National Geographic Information Institute have restricted public access and are outside the plan.
- **Remove Gwangju-specific assumptions:** Make grid origins and tile indices city-specific. Handle municipal district codes (each of Seoul's 25 districts starts building numbering over), at least 427 neighborhood names, and a distant terrain extent of at least 46km. Add city and region tables to the database, look up courses and places by ID, and make regions, stamps, ranks, leaderboards, first courses, and UI copy city-specific. Include the city in MCP course lookup and chat prompts.
- **Build:** Read building and business records one line at a time (NDJSON). Convert large shapefiles once into spatially indexed files and read only the bounds of each tile. Clip OpenStreetMap data from a regional extract (tile downloads fail above the 50,000-point limit of the editing API). Record build time and memory use per tile. Keep a second copy of the source data.
- **Rendering:** Use a binary tile format, reuse cell buffers (medium priority for Gwangju, required for Seoul), remove shared walls (18.7% of total wall length), and simplify outlines based on their size on screen. Add rendering for 94 road overpasses, 43 grade-separated intersections, surface and elevated rail lines, 32 major bridges over the Han River, and water level differences at submerged weirs. Adjust the shadow range (+160m), the southward search for tall buildings when rendering 2D image tiles (80m), and the sign texture atlas limit (1,472 per 240m cell) for high-rises.
- **2D:** In dense parts of Seoul, a single region exceeds the 2MB layer limit. Seoul needs 2D rendering that reads terrain tiles directly. This is the unstarted estimate item "Join the 2D map into one continuous map."
- **Delivery and hosting:** Set up an R2 bucket, a dedicated map URL, and a production domain for that URL (a custom domain on R2's free tier requires moving the nameservers to Cloudflare). Use content hashes in filenames and maintain a version list. Serve one file per layer and compress at transfer time, which also resolves Gwangju's issue with 618 gzip copies. Work around the admin screen's 1MB source upload limit by splitting files by district.
- **Game rules and courses:** Place photo spots where the sky is open. Publish only places that pass on-site verification on two phones, an iPhone and a Galaxy. Find a second source to cross-check Seoul data. Adjust for traffic signal waits and uphill walking (the current formula uses 63m per minute + 5 minutes, and 500m at a 10% grade uses 3.4 minutes of the 5-minute buffer). Add a picker that goes from city → 5 areas → district (25 district buttons cannot fit on the city map with 50px spacing). Add 25 Seoul stamps. Exclude facilities and hazardous locations (the Presidential Office, the Ministry of National Defense and Joint Chiefs of Staff, U.S. Forces Korea facilities, foreign diplomatic missions, government complexes, correctional facilities, interiors of subway stations and underground shopping centers, areas that charge admission, median bus lane stops, bike paths, motor vehicle-only roads, crowded alleys, and private property).
- **Licensing and legal:** Credit Seoul data as "Seoul Metropolitan Government Public Data." Address ODbL requirements for the OpenStreetMap layer and update the license screen copy. Exclude Korea Open Government License Type 4 data (commercial use and modification prohibited). Ask the Location Information Support Center whether expanding the service area requires filing an amendment for the location-based service. Review the legal rules for taking photos inside stations, Han River parks, and historic palaces, and for including bystanders' faces in photos.

## How to Prevent Gwangju's Problems in Seoul

All 30 items are in [Section 5 of the Map Rendering and Build Assessment](SEOUL-DIAG-MAP-20261207.en.md#5-gwangju-bugs-and-process-gaps-and-how-to-prevent-them-in-seoul). The table lists the major issues.

| What happened in Gwangju | How to prevent it in Seoul |
| --- | --- |
| Adding 13 new courses on 12-07 left out the photo spot list, the region creation record, and the share image | Use one command to add a course and generate its region, photo spots, place images, course image, and share image. Stop if any are missing. |
| Chowol Station displayed the Gonjiam Station model, and a park object with no model froze the map | Assign models and images by their source IDs. Render objects without models using the default rendering. |
| A tile was read before its elevation function was attached (Gonjiam) | Read tiles only when their state is ready. Reuse the Gwangju fix for Seoul tiles. |
| A 3D place marker intercepted drag gestures (Namhansanseong) | Use the input handling fixed on 2026-12-07. |
| Gzip copies exceeded the size of the originals, and both versions downloaded (618 files) | Serve one file per layer and compress at transfer time. |
| pyshp held compressed shapefiles in memory, workers used 15~24GB, and the Mac mini restarted | Convert the data to spatially indexed files and read only the bounds of each tile. Use one reader per process and record memory use per tile. |
| Building and business JSON loaded all at once (up to 1,152MB) | Read NDJSON one line at a time. |
| The OpenStreetMap editing API downloaded 556 tiles in one day | Download and clip a regional extract (the editing API's usage policy prohibits bulk downloads). |
| Neighborhood names changed, and the Eommi-ri course stamp appeared as "Downtown" | Store the administrative neighborhood code and boundary version for each place. Assign stamps using district and neighborhood boundaries. |
| 0 on-site verifications for 232 places | Require on-site verification on two devices before publishing Seoul places (user decision). |

## Phase Plan

| Phase | Tasks | Acceptance criteria | Owners |
| --- | --- | --- | --- |
| 0. Decisions | Make the user decisions below | The PRD includes the decisions | User → product |
| 1. Generalize in Gwangju first | Parameterize the grid origin, tile IDs, municipality and district codes, neighborhood names, and distant terrain extent. Add city and region tables to the DB. Look up courses and locations by ID. Support city-specific UI elements. Move map data to R2 (one file per layer, plus a version list) | Rebuilding Gwangju’s 556 tiles with the updated code produces identical hashes. The UI, rankings, stamps, and API responses for Gwangju’s 30 courses match their previous behavior. A test city with 2 tiles opens without fetching Gwangju tiles. Requests for browsing Gwangju drop from 5,352 to 4,700 or fewer, and the app deployment is 50MB or less | graphics · server · product · cms |
| 2. Seoul source data and build foundation | Start with small sources that require no login (Seoul Open Data Plaza, standard datasets, administrative neighborhood boundaries, and elevation tiles) → compare the two sources for stops and parks to define Seoul’s second data rule → V-World building files → OSM extract. Add NDJSON reading, a spatial index, and extract paths | Record the version, SHA-256, and terms of use for each file. Rebuild Gwangju’s 556 tiles with the new foundation and get byte-for-byte identical output. Peak RSS during tile splitting is below 1,283MB | cms · graphics · user (login and download approval) |
| 3. Measure sample tiles | Measure tiles in dense residential areas (Myeonmok or Sillim), Jongno 3-ga, Gangnam Station, and Yeouido, including the surrounding 3×3 area at each site. If a limit is exceeded, apply memory fixes one at a time and measure again | Maximum layer size of 3,000,000B or less, memory per worker of 3,000MB or less, 0 swap increase, p95 frame interval of 16.7ms or less on a Mac under phone test conditions, median peak WebKit tab memory of 750MB or less under iPhone settings, and 3 runs with the same view on a physical iPhone and Galaxy | graphics · coordinator (time on physical devices) |
| 4. Decide after measurement | Set the distance in m for rendering fully built tiles in the overhead view (also applies to Gwangju), decide when to start tile-based 2D work, and set the Seoul PRD wording | Attach the Phase 3 measurement table for the user to make the decisions | User · product |
| 5. Seoul rules and 3 pilot courses | Create 1 course each along the Han River, in a residential area, and in a high-rise downtown area. Verify each location in the field 3 times each with an iPhone and a Galaxy. Check whether two people can walk each course within the time limit and measure actual crosswalk wait times | Publish only locations that meet the 15m and 30m thresholds in at least 2 of 3 attempts on both devices. Finalize the photo spot rules if at least 80% of locations qualify for publication (80% and 2 of 3 attempts are proposed thresholds) | product · field staff |
| 6. District build → full Seoul build | Build about 80 tiles around Jongno and Jung districts and part of the Han River → about 760 tiles, plus distant terrain, elevated roads, railways, and bridges over the Han River | Build time of 3 hours or less, memory per worker of 3,000MB or less, 0 swap increase, total gzipped tile size within 135~175MB, 0 errors on the full-map browse page, and no white lines or steps in the water surface when viewed from above the Han River | graphics · server |
| 7. 1 course per district | 25 courses and about 193 missions, city → area → district screens, and 25 Seoul stamps | Field verification for 100% of the 25 courses, with 0 missing course assets (photo spots, production records, location images, course images, and sharing images) | product · graphics |
| 8. Measure the Seoul version and test on physical devices | Use the test version on R2 to measure the initial 3D load, map browsing, and one course. Open a Seoul course on the demo phones and walk it | Initial distant terrain download of 2MiB or less, initial 3D load of 6MiB or less, and no tab restarts or `3D 지도가 중단됐습니다` (The 3D map stopped) messages on iPhone or Galaxy | graphics · server · coordinator |
| 9. Expand | Use the time per course measured in Phase 7 to decide between 116 courses (local areas) and 427 courses (administrative neighborhoods) | User decision | User |

Workload by course count (assuming one person walks 3 courses per day for field verification): 1 course per district means 25 courses, 193 missions, and 9 days, one per local area means 116 courses, 897 missions, and 39 days, and one per administrative neighborhood means 427 courses, 3,302 missions, and 143 days.

## User Decisions

1. Whether to add Seoul and how much to cover. The original customer requirements do not mention Seoul. Decide whether to cover all 25 districts or a subset, and choose the course count (25 · 116 · 427 courses).
2. Where to host the map data. Moving it to R2 (recommended, $29, $138, and $1,129 for 3,000, 30,000, and 300,000 monthly users, respectively) requires a Cloudflare account, a domain, and a change to PRD LQ-06. Keeping it on Vercel ($49, $218, and $1,329 with flat-rate CDN pricing) puts the app deployment up against the Pro 1GB limit.
3. Whether to buy a domain and what name to use.
4. Approval to download source data: log in to V-World and use its dedicated downloader, download the 280MB OSM Korea extract and install a tool to clip it, and apply for road-name object address data as needed (identity verification and review).
5. Licensing for the OpenStreetMap layer: publish the layer that combines it with public building data under the ODbL, or keep the layers separate.
6. Whether field verification is required to publish Seoul locations, and who will walk the courses.
7. If the 15m pass rate in the pilot falls below the threshold: keep the values specified on 2026-12-04 and move the photo spots, or use a separate radius for downtown Seoul only.
8. The distance for rendering fully built tiles in the overhead view (the PRD says "the same at the same distance everywhere," so Gwangju changes too).
9. Whether to keep rankings, stamps, and tiers per city, tier names (Gwangju Guide and Gwangju Local), the default city for new users, whether to add "Too crowded" as a skip reason, the cap on the share of stops in Seoul (keep 50% or use 25%), and whether to integrate crowding data (requires a Seoul Open Data Plaza API key).
10. Whether to allow cloud builds. The estimated build time on a Mac mini is 82 minutes (about 2 hours 40 minutes with 1 worker), so cloud builds are discouraged.

## Findings from Gwangju

Add these findings as task A5 in the [Operations Pause Record](PAUSE-TODO-PLAN-20261207.en.md).

- On 2026-12-05, we downloaded 556 Gwangju tiles in one day through the OpenStreetMap editing API. Its usage policy prohibits bulk read-only collection. Starting with the next build, clip the tiles from a regional extract.
- We publish OpenStreetMap data and public building data together in one layer. The license screen lacks a statement that the layer is available under the ODbL.
- There are 0 field verification records across all 232 locations.
- All 8 locations on the Eommiri Walk are in Namhansanseong-myeon, but the neighborhood stamp shows "Downtown." The stamp is based on the nearest map point.
- The terrain data canonical spec says the 2026-09 version of the commercial establishment data was not retained, but the source folder contains a file with the same hash (c83b30e7a1d1) at `game-map/.terrain-cache/public-data/shops-raw/15083033.bin`.

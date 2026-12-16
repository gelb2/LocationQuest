# Numbers Ledger

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../records/briefing-20261209/LEDGER.md)

[Record](../../CANONICAL.en.md#document-tiers) · 2026-12-09 · [LocationQuest PRD](../../PRD.en.md) · [One-page technical briefing summary](summary.en.md)

The baseline commit is `9f5c65e8` on develop (2026-12-09 13:39:15 KST). Every chapter in the briefing uses the values and counting methods in these tables. Values with different counting methods appear on separate rows, with the difference explained in a “Relationship” row. “Today's count” means a count made on this Mac mini on 2026-12-09 by reading the files at the baseline commit and the source files in `game-map/.terrain-cache/` and `.local-data/` directly. Chapter names use file names (sources = chapter 1, crossval = chapter 1-2, graphics = chapter 2, buildings = chapter 2-2, circuits = chapter 2-3, agents = chapter 3, product = chapter 4, models = appendix, prereq = chapter 0, req = chapter 0-2, index = cover).

## 1. Repository and Work

| Item | Value | Unit | Counting method (what was counted and how) | Date or time | Evidence | Chapters using it |
| --- | --- | --- | --- | --- | --- | --- |
| Commits, including merges | 911 | commits | `git rev-list --count --since='2026-12-02 00:00 +0900' --until='2026-12-09 00:00 +0900' 9f5c65e8` | 12-02~12-08 | Today's count | index, product, models, agents |
| Commits, excluding merges | 429 | commits | Command above with `--no-merges` | 12-02~12-08 | Today's count | product, models |
| Merge commits | 482 | commits | 911 − 429 | 12-02~12-08 | Calculation | — |
| Non-merge commits with a Claude trailer | 351 | commits | `Co-Authored-By: Claude` in the commit message body | 12-02~12-08 | Today's count | models |
| Non-merge commits without a trailer | 78 | commits | 429 − 351 = 77 Codex (gpt-6.2-sol) commits (12-02 20:35~12-04 12:42) + 1 storage cleanup commit at 12-07 06:01 (`a097694e`) | 12-02~12-08 | Today's count · models.md:23 | models, product, agents |
| Commits with a Claude trailer, full history | 368 | commits | Commits with the trailer among all 913 commits through the baseline = 352 non-merge commits + 16 merge commits | ~12-09 13:39 | Today's count | models |
| Relationship | 368 − 351 = 17 | commits | For 12-02~12-08, 351 non-merge commits + 16 merge commits = 367. Add 1 commit from 12-09, `d77cf122`, to reach 368 | — | Calculation | — |
| GitHub PR merges | 278 | merges | Merge commits with `Merge pull request` in the subject (since 12-02). PR prefixes by count are feat 262 · docs 10 · chore 4 · perf 1 · fix 1 | ~12-09 | Today's count | agents |
| Relationship | 278 = 34 + 220 + 24 | merges | 34 PRs from the Claude-only session (12-04 12:43~12-05 01:23), 220 assigned PRs (server 69 · product 75 · graphics 46 · cms 27 · cms2 3), and 24 with no recorded breakdown | — | agents.md:18,149-152 · Calculation | agents |
| Start of parallel work | 12-05 01:24:37 | time | Timestamp of commit `7e2057f1`, which added agents for each workstream and tools for parallel work | 12-05 | git log | agents (lists 01:20), product |
| 12-07 repository cleanup | 06:19:45~06:46:07 | time | Timestamps of the first (`b06e0893`) and last (`5a56f238`) commits with `위생` (hygiene) in the subject. The final merge was at 06:54:56 (`c0328249`) | 12-07 | git log | agents (06:13~06:56), product (06:19~06:53) |
| Relationship | 06:13~06:56 | time | Range listed in agents.md. The repository has no record supporting this range | — | agents.md:133 | agents |
| Lines of product code | about 48,100 (3D 10,660) | lines | Figure on the cover. The counting method (folders and excluded files) is undocumented | — | index.html:72 | index |
| Lines of product code (current count) | 41,308 | lines | `src/` 24,246 + `game-map/src/` 17,062. Excludes test files and generated files (starting with `Written by`), includes blank lines | Baseline commit | Today's count | — |
| Lines of 3D code (current count) | 11,078 | lines | `game-map/src/world-real/`, excluding test files | Baseline commit | Today's count | — |
| Relationship | 48,100 ↔ 41,308 | lines | The counting method for the cover figure could not be found. Document the method on the cover or use the current count · coordinator | — | — | index |
| Screens | 49 | screens | `page.tsx` files under `src/app` | Baseline commit | Today's count | index |
| APIs | 92 | APIs | `route.ts` files under `src/app` | Baseline commit | Today's count | index |
| DB tables | 73 | tables | Unique table names in `CREATE TABLE` statements under `db/migrations` | Baseline commit | Today's count | index |
| Production launch → pause | 12-06 launch, 12-07 08:5x pause | date | Made the production URL public without requiring login (12-06), then paused the Vercel project (12-07) | — | product.md:44,107 · records/PAUSE-TODO-PLAN-20261207.md:9 | index (lists “12-07 in production”), product |

## 2. Source Data

| Item | Value | Unit | Counting method | Date or time | Evidence | Chapters using it |
| --- | --- | --- | --- | --- | --- | --- |
| Source data archive | 5.5 | GB | All of `game-map/.terrain-cache/` (`du -sh`). Buildings 4.6GB, public data 817MB | Today | Today's count | sources |
| Source data for places and courses | 65 | files | Rows in `db/places/sources.csv`. All 65 hashes matched when checked against the evidence | Today | Today's count · `db/places/check_places.py` | sources, crossval |
| Gwangju geospatial data | 38 | files | Numbered files (`.bin`) in `public-data/city/`. 23 types of street facilities and 15 downloaded types that went unused | Today | Today's count · design/TERRAIN-DATA-CANON.md | sources |
| Map data on the licenses screen | 9 | entries | The `data` array in `src/app/licenses/page.tsx` | Baseline commit | src/app/licenses/page.tsx:9-19 | sources |
| Relationship | 65 · 38 · 9 · 7 | — | The counts cover files (65·38), entries on the screen (9), and source data groups shown in the flowchart (7) | — | — | sources, index flowchart |
| Gyeonggi-do buildings (AL_D010) | 2,298,190 | buildings | `.dbf` row counts for the three SHP files, 1,000,000 + 1,000,000 + 298,190 | 2026-11-09 version | Today's count | sources, buildings |
| Expanded extract | 245,412 | buildings | Filtered the files above to longitude 127.11~127.49°, latitude 37.26~37.53° | Same version | Today's count · `ed20476def12` | index, sources, buildings, graphics |
| Extract for places | 199,682 | buildings | Longitude 127.12~127.48°, latitude 37.29~37.53° | Same version | Today's count · `4facc6827a9c` | sources |
| Previous extract | 81,896 | buildings | Longitude 127.145~127.362°, latitude 37.335~37.495° | Same version | Today's count · `1becb4b8189f` | sources |
| Gwangju buildings | 58,364 | buildings | Buildings in the expanded extract whose parcel numbers start with 41610 | Same version | Today's count | index, sources, buildings |
| Buildings in tiles | 67,307 | buildings | Buildings in the building layer files (`structures-*.json`) for 556 tiles = GIS 65,406 + OSM 1,901 | Baseline commit | Today's count | sources, buildings, circuits, graphics |
| Relationship | 65,406 − 58,364 = 7,042 | buildings | Each 960m tile that touches the city boundary is included in full, so the tiles contain buildings outside the city. There is no record of a separate count for buildings outside the city | — | Calculation | buildings |
| Height sources for buildings in tiles | 37,153 · 13,040 · 15,213 | buildings | `heightQuality` for 65,406 GIS buildings, with 56.8% from heights in the building register, 19.9% from floor counts in the register, and 23.3% estimated | Baseline commit | Today's count | crossval, buildings, circuits |
| Height sources for OSM buildings in tiles | 504 · 23 · 1,374 | buildings | Of 1,901 OSM buildings, counts from OSM heights, OSM floor counts, and estimates, respectively | Baseline commit | Today's count | crossval, circuits |
| Buildings on the first map | 542 of 551 estimated | buildings | One Gyeongancheon Stream scene from 12-03, with footprints from OSM and Overture | 12-03~04 | evidence/verification.md:220 | buildings (one location), graphics |
| Businesses | 16,662 | rows | Rows with Gwangju as the municipality in the Gyeonggi CSV from the 2026-09-30 version of the business listings | 2026-09-30 | Today's count · `616f4bf61f1b` | index, sources, circuits |
| Ground-floor businesses | 4,570 | locations | Gwangju rows for the ground floor | 2026-09-30 | records/SEOUL-DIAG-SOURCES-20261207.md:56 | sources |
| Stops nationwide | 227,102 | rows | Data rows in the 2026-11-09 CSV version, excluding the header | 2026-11-09 | Today's count | sources |
| Gwangju stop rows | 1,373 | rows | `도시명` (city name) is `경기도 광주시` (Gwangju, Gyeonggi-do) | 2026-11-09 | Today's count | sources, crossval |
| Surveyed stops in Gwangju | 1,117 | points | Number of geometries in 15120724 | 2025-11-24 | Today's count | sources, crossval |
| `전남광주통합특별시` (Jeonnam–Gwangju Integrated Special City) rows | 23,207 | rows | Same nationwide file | 2026-11-09 | Today's count | sources |
| OSM terrain tile extracts | 556 | files | `.local-data/sources/graphics-raw/osm/*.osm.gz` 31MB | — | Today's count | sources, graphics |
| OSM extract download times | 319 · 237 | files | File modification times show 319 files at 12-05 22:04~22:20 and 237 files at 12-06 02:58~03:10 | — | Today's count | sources, graphics |
| Deletion of 237 OSM files | before 12-06 02:57 | time | There is no record of when the archiving tool deleted the files. The build restarted at 12-06 02:49 and stopped 456 seconds later because `8_20.osm.gz` was missing → downloads resumed at 02:58 | 12-06 | evidence/verification.md:590 · .local-data/docs/interview/2026-12-06-macmini-crash/INTERVIEW.md:58 | sources, graphics (lists “the same day, 12-05”) |
| OSM tile requests | at least 793 | requests | 556 + 237 downloaded again | — | Calculation | sources |
| OSM region extracts | 18 | files | Region files in `public-data/world2/osm/`, excluding 13 administrative boundaries. Used to verify place names and geometries | 12-03, 12-05 | Today's count | sources |

## 3. Places, Courses, and Missions

| Item | Value | Unit | Basis | Time | Evidence | Chapters using it |
| --- | --- | --- | --- | --- | --- | --- |
| Courses | 30 | courses | `db/places/*.json` course files | Baseline commit | Counted today | All chapters |
| Places = missions = photo spots | 232 | places · items | Places in the course files. Each place has 1 entrance sign mission and 1 photo spot | Baseline commit | Counted today | All chapters |
| Place types in the source data | 89 · 62 · 32 · 24 · 24 · 1 | places | Stops · buildings · bridges · parks · OSM (way 20, node 3, relation 1) · national heritage | Baseline commit | Counted today | sources, circuits |
| Places other than stops | 143 | places | 232 − 89 | Baseline commit | Calculated | crossval |
| Manually selected place rows | 128 | rows | `db/places/landmarks.csv` = parks 24 + bridges 32 + buildings 62 + OSM 9 + national heritage 1 | Baseline commit | Counted today | crossval, sources |
| Relationship | 143 = 128 + 15 | places | The 8 places on the Gyeongancheon Stream Loop and the 7 on the Namhansanseong Fortress Gate Walk were entered manually in the course files and have no rows in the place list. All 15 are from OSM, so OSM 24 = place list 9 + 15 | — | Traced the evidence in db/places/README.md | crossval |
| Stop matching within 8m, production screen criteria | 603 / 1,145 | places | Within 8m of a survey point, among candidates with a stop number, an eligible facility, and coordinates inside the bounding box | 2026-11-09 version | Counted today | crossval, product |
| Stop matching within 8m, course generation criteria | 621 / 1,184 | rows | Within 8m, among candidates with a stop number and an eligible facility (no bounding box check). The current courses were generated using these criteria | 2026-11-09 version | Counted today · `db/places/build_walks.py` `confirmed` | crossval, sources, product |
| Relationship | 621 − 603 = 18 | rows | Of the 39 rows outside the box (33 south of latitude 37.29, 6 north of 37.53, all in Gwangju, Gyeonggi-do), 18 are within 8m | — | Counted today | crossval |
| Stops included in courses | 89 / 621 | places | Stops selected by the course generator from 621 candidates | Baseline commit | Counted today | crossval |
| Stops registered in the production DB on 12-06 | 49 | places | Stops among the 132 places in 17 courses. The sign-number features for those same 49 stops have 49 `위치 일치` (Location match) entries | 12-06 | SOURCE-PIPELINE-CANON.md:192 · db/places/README.md | sources, crossval |
| Relationship | 89 − 49 = 40 | places | Stops added by the 13 new courses on 12-07. No query record shows whether the features for these 40 stops were added to the production DB | — | Calculated | sources |
| Production DB feature verification status | Location match 49 · Both datasets agree 20 · Verified on site 0 | entries | Coordinator’s production DB query | 12-06 | SOURCE-PIPELINE-CANON.md:192 | sources, crossval |
| Mission prompt types | 143 · 89 | missions | 143 sign missions with an entrance name ending in `…보이게` (with … visible) (`<장소> <찍을 것> 찍으세요.` (At <place>, take a photo of <subject>.)), and 89 stop sign missions (`<장소> <번호>번 승차장의 표지판 전체를 찍으세요.` (At <place>, photograph the entire sign for boarding point <number>.)). Both are entrance sign missions | Baseline commit | Counted today · `db/places/backfill_courses.mjs` | sources, crossval |
| Place stories | 82 verified · 150 missing | rows · places | Results of checking against the evidence | Today | Counted today | sources, crossval |
| Photo spot counts over time | 96 → 93 → 132 → 232 | places | 12-05 morning, 12 courses and 96 spots (84 stops) → 12-05 redesigned, 12 courses and 93 spots (40 stops) → 12-05 17 courses and 132 spots (49 stops) → 12-07 30 courses and 232 spots (89 stops) | Over time | AUDIT-FOLLOWUP.md, “Distinct places in place of stops” · commit `8fc26042` | sources, graphics, buildings, circuits |
| 3D photo spot list | 232 | places | `game-map/src/mapped/shots.json`. Stayed at 132 immediately after the 12-07 backfill and reached 232 in `d89b7421` | Baseline commit | Counted today | graphics, circuits |
| Place images | 247 | images | `public/places/*.webp` = 232 images keyed by original IDs + 14 images with the names of surveyed stops around Gyeongancheon Stream (`stop-<번호>`) + 1 default image (`gyeongan`) | Baseline commit | Counted today | graphics, buildings, circuits |
| Course map images | 336 | files | `public/maps/` 335 WebP files + 1 folder, 5,351,458 bytes | Baseline commit | Counted today | sources, circuits (listed as “7.8MB”) |
| Course map images, 12-05 | 167 | images | 1 city map + 17 course maps + 17 thumbnails + 132 photo spot maps | 12-05 | Rebuild verified in db/places/README.md | sources |
| Share images | 30 | images | `public/share/` | Baseline commit | Counted today | sources |
| Regions (for 2D and place display) | 11 → 16 → 29 | regions | 12-05 05:55, 11 regions → 12-05, added Toechon, Namjong, Docheok, Tanbeol, and Ssangnyeong to reach 16 (17 courses, with the Gyeongancheon Stream Loop and the Gyeongan-dong Walk sharing a region) → 12-07, added 13 regions cropped from terrain tiles to reach 29 (30 courses) | Over time | game-map/geodata/regions.json · graphics.md:31,134 | graphics, index (listed as “nearby regions”) |
| Relationship | 29 regions ↔ 18 OSM regions | — | The 18 OSM regions are download bounding boxes used to verify places | — | — | sources, graphics |

## 4. Maps and Measurements

| Item | Value | Unit | Basis | Time | Evidence | Chapters using it |
| --- | --- | --- | --- | --- | --- | --- |
| Terrain tiles | 556 | tiles | 960m cells touching the Gwangju city boundary (OSM relation 2409170), plus course cells | 12-06 | game-map/geodata/tiles.json | All chapters |
| Tile size | 960 | m | EPSG:5186 grid, heightmap 12m × 80 | — | game-map/geodata/tiles.json | graphics |
| Tile files | 3,892 | files | 114.5MB uncompressed, 29.1MB gzip, 22.4MB Brotli | 12-06 | evidence/verification.md:593 | graphics |
| Tile expansion | 167 → 556 | tiles | 12-05 22:27, 167 around the courses → 12-06 04:57, 556 in total | Over time | evidence/verification.md:566 · graphics.md:34,36 | graphics, sources |
| Build incident ① 12-05 | 7 workers, 17,304~18,369MB each | MB | 22:35 `--all --jobs 7`, kernel panic at 22:59:51 (Mac mini with 24GB). Worker memory usage from the panic log | 12-05 | INTERVIEW.md:22,40,83 | graphics, agents |
| Build incident ② 12-06 | 5 workers, 02:30 14~17GB → 02:35 21~24GB, 75.1GB swap | GB | 02:25 reran the same generator, 02:34:37 SIGTERM. 75,057MB is the same measurement in MB | 12-06 | INTERVIEW.md:23,48,50,53 · evidence/verification.md:585 | graphics, agents |
| Relationship | "15~24GB" | GB | Combined summary of both incidents (records). The main text uses two rows, ①·② | — | records/MAP-RENDERING-HISTORY-20261207.md:86 | graphics |
| Build memory after the fix | 1,171 · 1,196 | MB | Peak worker memory of 1,171 for 14 course tiles (12-06 02:45) · peak worker memory of 1,196 for all 556 tiles (03:57~04:20) | 12-06 | evidence/verification.md:589,592 | graphics, agents |
| Exterior wall panels | 10 → 12 | panels | Exterior wall panels in `game-map/src/mapped/spatial.js`. 12-05 00:04 (`ee904d42`), 10 → 12-05 06:19 (`93c79dd3`), 12 (including 3 high-rise apartment bands) | Over time | git show for each commit | graphics (10 types), buildings (10 types · 12 panels), circuits, prereq |
| OPEN CRAB side-by-side comparisons | 8 | comparisons | 12-03 1 (Safari) + 12-05 3 + 12-06 4 | 12-03~06 | records/MAP-RENDERING-HISTORY-20261207.md:91-118,126 | graphics (listed as 8), buildings·circuits (“four times through 12-06”) |
| Relationship | 7 ↔ 8 | comparisons | At the time of the review, graphics counted 2 on 12-05. The history records three on 12-05 (:93, :106, :108) | — | — | — |
| Frame time target | 16.7 | ms | One frame at 60Hz. Baseline for regression tests on Mac under phone conditions | — | design/RENDERING-STRATEGY-CANON.md:13 | graphics, prereq |
| Threshold for lowering resolution | 18.4 | ms | When the median frame time over 36 frames exceeds 16.7ms × 1.1 | — | design/RENDERING-STRATEGY-CANON.md:85 | graphics |
| Pass threshold for physical device checks | 25 | ms | Phone check p95. Midpoint between an on-time frame at 16.7ms and a frame that misses one refresh at 33.3ms | — | FIELD-CHECK-GUIDE.md:41 · DEVICE-REHEARSAL.md:50 | product |
| Relationship | 16.7 · 18.4 · 25 | ms | Target (16.7) · threshold for lowering image quality (18.4, median) · threshold for a `정상` (Normal) result in physical device checks (25, p95) | — | — | graphics, product, baselines |
| Draw calls at ground level at the terminal | 332 | calls | After limiting rendering of the river’s planar reflection to when it is in view. 441 before the fix | 12-06 | evidence/verification.md:714 | graphics, prereq |
| Screen area covered by shadows, viewed from above Taejeon-dong | 8.2 → 18.9 | % | Result of the shadow fix (sun elevation and fog) | 12-06 | evidence/verification.md:653,657 | graphics (one entry in the shadow section), prereq |
| Paldang tab memory | 1,005 | MB | Peak WebKit tab memory with iPhone 15 settings, version with an 800m buffer around the region | 12-05 17:25 | evidence/verification.md:520 | graphics |
| Tab memory during memory reduction work | 1,370 · 874 → 802 · 704 | MB | Same tool. The record does not identify the camera views for the two readings. Exceeded the 750MB target once | 12-05 19:07 | evidence/verification.md:508 | graphics |
| Paldang tab memory, tile phase 1 | 873 → 557 | MB | Same tool, 167-tile version | 12-05 22:27 | evidence/verification.md:542 | graphics |
| First 3D region load | 0.85~1.87 (median 1.39), Sangnim-ri 4.39 | seconds | From opening `?view=3d&region=<구역>` until the 3D view appeared, across 29 regions | 12-07 08:16~08:23 | records/GWANGJU-DATA-TRAFFIC-20261207.md:95 | graphics |
| Mission 3D map load time | 1.31~1.84 | seconds | Mission 3D maps at 8 spots while completing one course from start to finish | 12-07 | records/GWANGJU-DATA-TRAFFIC-20261207.md:109 | circuits |
| Region load time (12-05) | 1.9~3.1 · 4.1~4.7 | seconds | Load times with the 12-05 region-file approach (11 regions · Gyeongancheon Stream version with an 800m buffer) | 12-05 | graphics.md:31-32 | graphics |
| Data downloaded on first visit to a 3D region | 3.42~4.55 (median 3.85) | MiB | 29 regions, fresh browser profile | 12-07 | records/GWANGJU-DATA-TRAFFIC-20261207.md:82 | graphics (“3.4~4.6”) |
| Data downloaded on first visit to one course | 5.73 | MiB | All 8 spots on the Gyeongancheon Stream Loop from start to finish, 285 requests | 12-07 | records/GWANGJU-DATA-TRAFFIC-20261207.md:90 | circuits |
| Objects without models | 6 · 9 | places | 6 = number of new parks with missions to photograph objects without models, 9 = number of places opened in the UI after the fix (0 page errors). The counts refer to different sets | 12-07 | evidence/verification.md:1150,1152 | graphics, circuits |

## 5. Location cross-validation results

| Item | Value | Unit | Criterion | When | Evidence | Sections |
| --- | --- | --- | --- | --- | --- | --- |
| Stop distance between datasets, candidates | Median 7.3, 90th percentile 148.2, max 978 | m | National listing point → nearest survey point for 1,145 candidates on the operations screen | Today | Calculated today | crossval |
| Stop distance between datasets, courses | Median 3.0, 90th percentile 6.8, max 7.7 | m | 89 stops on the courses | Today | Calculated today | crossval |
| Second standard dataset | 70 / 155 | locations | Parks 22/46 · bridges 40/87 · libraries 5/16 · museums 3/6 | 12-05 | Second dataset in evidence/cms-record.md | crossval, sources |
| Second Gwangju geospatial dataset | 22/113 · 39/279 · 8/26 | locations | Parks · bridges · landmark buildings | 12-05 | Same | crossval |
| Photo locations ↔ original records | 232 / 232 | locations | Within the distance thresholds (stops 0.5m, parks 1m, bridges 2m, buildings 3m, OSM 15m) | Today | Calculated today | crossval, sources |
| Waterways under bridges | 282 locations, 283 rows / 559 | locations | Gwangju waterways and OSM water features with the same name within 15m of a bridge | 12-06 | SOURCE-PIPELINE-CANON.md:172 | crossval |
| Contour lines ↔ satellite elevations | Terminal site 21.6 → 7.2m, median downtown slope 5.4% → about 0% | m·% | Before and after replacing the terrain from the satellite surface model with 159 Gwangju contour lines | 12-05 | evidence/verification.md:238 | crossval |

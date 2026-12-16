# Measured Map Data, Database Size, and Traffic for Gwangju

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/GWANGJU-DATA-TRAFFIC-20261207.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-07 · [LocationQuest PRD](../PRD.en.md) · Current rules: [Infrastructure and Migration Canonical Spec](../INFRASTRUCTURE-MIGRATION-CANON.en.md) · [Hosting Cost Technical Review](HOSTING-COST-REVIEW-20261207.en.md) · [Service Shutdown Record](PAUSE-TODO-PLAN-20261207.en.md)

Original user request: “Measure how much data is loaded in the DB and how much traffic it takes to render Gwangju now.” Part 1 covers map data measured by the graphics team. Part 2 covers the production database and traffic measured by the server team. The service shutdown on 2026-12-07 left one scenario without a measurement: opening all 29 regions in 2D in a single visit.

## Part 1. Map Data


**Partial measurements, interrupted by the 12-07 service shutdown.** The graphics team took these measurements on 2026-12-07. Production map data contains 9,454 files with an original size of 229MiB. The browser transfers 69.3MiB if it fetches each file once. Opening a 3D region for the first time with a mobile viewport transfers 3.4~4.6MiB (71~102 requests). Sweeping across all 556 Gwangju tiles transfers 30.4MiB (5,352 requests). On a return visit, opening one 3D region takes 15 requests and 1.6KB, and sweeping all 556 tiles takes 88 requests and 0.12MiB. The 2D map downloads no images for its zoom levels. The service shut down during the measurement of the 2D sweep across all 29 regions in one visit, so that scenario has no result.

The code and configuration stayed the same. The server team's [Hosting Usage](HOSTING-COST-REVIEW-20261207.en.md) covers production database size and Vercel production traffic.

### Measurement Conditions

| Item | Value |
| --- | --- |
| Target | Production URL `https://locationquest-self.vercel.app`, main `8e285dbd` (same map data as develop `44e69832`) |
| Data size | Rebuilt the map from the same source data in a temporary directory using `vite build`. The hash in the built script filename matched the one in production |
| Transfer size | For files served with compression (JSON, scripts, binaries, and SVG), sizes came from production responses fetched with `curl` using the same `Accept-Encoding` as Chrome (2026-12-07 07:57 KST). The `.gz` copies fetched directly by the map and the images (WebP and JPEG) are served as-is, so their transfer sizes equal their file sizes (all 18 files fetched from production matched) |
| Traffic | Headless Chromium 159 (Metal) on a Mac mini M4 Pro. Viewport 390×844, scale factor 3, touch enabled, no CPU throttling. Bytes transferred over the network came from the browser's network logs (CDP) and worker logs |
| First and return visits | First visits used a fresh profile (no cache). Return visits used a new tab in the same profile (with disk cache). Production cache rules applied: 1 year for map assets and scripts with hashed filenames, and revalidation on every visit (304) for the tile index, region manifests, surface textures, and HTML |
| Blocked requests | The only request blocked was `POST /api/failures`, which logs map failures, to prevent writes to the production database. The app sent it 0 times |

### Data Size (Production Deployment)

| Item | File Count | Original Size | Transfer Size |
| --- | ---: | ---: | ---: |
| 556 3D tiles, 7 layers | 7,784 | 109.20MiB | 27.48MiB |
| · Elevation | 1,112 | 33.82MiB | 10.35MiB |
| · Buildings | 1,112 | 27.85MiB | 5.68MiB |
| · Street fixtures (streetlights, traffic signals, fences, etc.) | 1,112 | 24.84MiB | 5.27MiB |
| · Roads and bridges | 1,112 | 10.97MiB | 3.46MiB |
| · Adjacent tile edges | 1,112 | 5.96MiB | 1.40MiB |
| · Trees | 1,112 | 3.38MiB | 0.43MiB |
| · Water and green spaces | 1,112 | 2.38MiB | 0.90MiB |
| Tile index and neighborhood names | 2 | 0.40MiB | 0.16MiB |
| Distant terrain | 4 | 2.07MiB | 1.85MiB |
| 3D data for 29 regions (8 layers) | 435 | 62.33MiB | 14.16MiB |
| Region perimeters | 189 | 27.40MiB | 5.83MiB |
| 2D image tiles (8 zoom levels) | 0 | 0 | 0 |
| Mission screen street map tiles (one level, about 2m/pixel) | 350 | 1.17MiB | 0.57MiB |
| Location images | 247 | 9.02MiB | 9.02MiB |
| Route map images (large and small images for 30 routes, plus a citywide map) | 61 | 1.11MiB | 1.11MiB |
| Mission screen location map images | 274 | 3.98MiB | 3.98MiB |
| Route sharing images | 17 | 2.17MiB | 2.17MiB |
| Map app scripts and UI | 30 | 1.38MiB | 0.46MiB |
| Surface textures (ETC2 and WebP for mobile / total including BC1 for desktop) | 60 | 6.72MiB | 1.16MiB / 2.16MiB |
| Footbridge model | 1 | 2.03MiB | 0.31MiB |
| **Total** | **9,454** | **228.99MiB** | **69.26MiB** |

- The file count includes the `.gz` copy that the map build places next to each JSON layer. Original size sums the source files alone. The deployment totals 278.32MiB with the copies included (the 260.86MiB 3D map from the server team's table, plus images and street maps).
- Transfer sizes for 3D tiles, region data, and perimeters reflect the `.gz` copies the map fetches. Vercel uses Brotli to compress the tile index, manifests, distant terrain binaries, scripts, models, and SVGs.
- The 2D map fetches region data and perimeters and renders them in 192-pixel cells in the browser. The 8 zoom levels (3.2~0.3m per pixel) require no separate image downloads.
- Of the 3,892 tile layers, 618 are nearly empty, so their `.gz` copies (about 92 bytes) are larger than the originals (about 76 bytes). The map fetches the copy first and fetches the original if the copy hits the size limit. This accounts for the 706 requests for original JSON during the 556-tile sweep.
- After measurement, develop gained 13 more route sharing images (pending production deployment).

### Build Inputs Excluded from Production

| Input | File Count | Size |
| --- | ---: | ---: |
| Buildings: Integrated GIS Building Information shapefile for Gyeonggi-do (3 copies of the same version) | 15 | 4,575,219,587 bytes (4.26GiB) |
| Buildings: compressed archive of the source data above | 1 | 395,265,580 bytes |
| Buildings: Gwangju extract in JSON (gzip) | 1 | 18,632,436 bytes (100,230,913 bytes uncompressed, 245,412 buildings) |
| Shops: Gwangju shop JSON | 1 | 21,989,073 bytes (16,662 rows) |
| Shops: source data | 1 | 349,070,686 bytes |
| Elevation: Copernicus 30m elevation data | 1 | 49,403,795 bytes |
| Elevation: region contours (in the repository and included in the source upload, but not served) | 16 | 7,864,015 bytes |
| Full terrain tile source data folder | 1,160 | 191,746,577 bytes |
| · Original public datasets | 38 | 85,141,564 bytes |
| · Per-tile OpenStreetMap data and download URLs | 1,112 | 28,810,992 bytes |
| · Administrative neighborhood boundaries | 4 | 34,744,112 bytes |
| · Land cover | 3 | 1,815,665 bytes |
| Source data for the 16 regions with collected source data (world2) | 65 | 236,504,788 bytes |
| Full source data cache in the base folder | 205 | 5,877,466,990 bytes (5.47GiB) |
| Repository directory `game-map/geodata` (included in the source upload, but not served) | 145 | 20,602,020 bytes |

### Traffic

| Scenario | Requests | Data Transferred |
| --- | ---: | ---: |
| ① Open each of the 29 3D regions for the first time (fresh profile per region) | 71~102 per region, median 90, total 2,601 | 3.42~4.55MiB per region, median 3.85MiB, total 112.0MiB |
| ① Revisit the same region | 15 per region (13 revalidations with 304 responses) | 1.5~1.7KB per region, total 46.6KB |
| ② Sweep the 3D map until all 556 Gwangju tiles load, first visit | 5,352 (including 1,051 canceled requests) | 30.37MiB |
| ② Repeat the same sweep on a return visit | 88 | 0.12MiB |
| ③ Open each of the 29 2D regions for the first time (fresh profile per region) | 35~41 per region, total 1,096 | 0.81~1.77MiB per region, median 1.22MiB, total 35.2MiB |
| ③ Revisit the same region | 6 per region | 0.7~1.1KB per region |
| ③ Pan across all 8 2D zoom levels (per region) | 1 (2KB audio script fetched on first touch), 0 for map data | 2KB |
| ③ Sweep all 29 2D regions in one visit | Measurement interrupted | Measurement interrupted |
| ④ Follow one route from start to finish (Gyeongancheon Stream Loop, 8 stops), first visit | 285 | 5.73MiB |
| ④ Revisit the same route | 164 (142 revalidations with 304 responses) | 22.4KB |

### Scenario Details

**① Opening a 3D region for the first time.** 2026-12-07 08:16~08:23 KST. The test opened `game-map/index.html?view=3d&region=<구역>` and collected requests until 5 seconds passed without a new one. The 3D view appeared in 0.85~1.87 seconds in 28 regions (median 1.39 seconds) and in 4.39 seconds in Sangnim-ri (4.65 seconds on retest, with 3.7 seconds between receiving the origin tile and rendering the first frame). Each region fetched 4~8 tiles. Across the 29 first visits, distant terrain (1.85MiB), surface textures (0.70MiB), the map app (0.39MiB), and the tile index (0.16MiB) transferred the same amounts in every region. Tile data (about 0.62MiB per region) and region data (0.14MiB) varied by region. The 15 requests on a return visit include revalidations that returned 304 for the HTML, tile index, neighborhood names, region manifest, 8 surface textures, and distant terrain index, plus 2 user profile API requests.

**② Sweeping all 556 tiles.** First visit 2026-12-07 09:00~09:06 KST (349.5 seconds), return visit 09:06~09:10 KST (280.9 seconds). The test used `at=` to start over tile 10_10, then panned 93 times with one finger to the nearest tile it had yet to fetch, until all 556 tiles had loaded. The map canceled 1,051 requests for tiles as the camera moved past them. It fetched the same URLs again in 811 requests, and the cache served 6,035 requests (for tiles it revisited or reread to draw a more detailed top-down view at close range). The return visit fetched the layers for 10 tiles with previously canceled requests and the nearly empty layers again (73 tile-layer requests, 0.12MiB).

**③ 2D.** 2026-12-07 08:27~08:59 KST. The test opened each region in 2D and zoomed in one level at a time from the farthest view to the closest, panning 8 times at each level. The first 2D view appeared in 1.35~2.92 seconds (median 1.87 seconds). The browser fetched region data (about 0.51MiB per region), perimeters (about 0.38MiB, only for the 16 regions with collected source data), the map app (0.36MiB), and the tile index (0.16MiB). The 13 regions cut from terrain tiles include their perimeters in the region data and need no separate perimeter layer. The 2D map renders one region at a time, so viewing “all of Gwangju” means opening the 29 regions one by one. The test started opening all 29 regions in a single visit at 09:17. The service shut down before the test finished.

**④ One route.** First visit 2026-12-07 08:23~08:25 KST, return visit 08:25~08:27 KST. Home screen → route screen → ‘Explore on the 3D map’ on the route screen → mission screen images for each of the 8 stops (requested the location map image and location image directly) → the mission's 3D map for that stop (zoomed down to the photo spot). The mission screen requires sign-in, so the test fetched only the images it uses.

| Step | First-Visit Requests | First-Visit Transfer | Return-Visit Requests | Return-Visit Transfer |
| --- | ---: | ---: | ---: | ---: |
| Home screen (fully loaded in 0.64 seconds) | 21 | 334KB | 10 | 1.2KB |
| Route screen (0.18 seconds) | 4 | 16KB | 3 | 7.0KB |
| Route 3D map (appeared in 1.82 seconds) | 82 | 4.30MiB | 15 | 1.4KB |
| Mission screen images for 8 stops | 16 | 387KB | 16 | 1.8KB |
| Mission 3D maps for 8 stops (appeared in 1.31~1.84 seconds) | 162 | 0.71MiB | 120 | 11.0KB |
| **Total** | **285** | **5.73MiB** | **164** | **22.4KB** |

Of the 8 mission 3D maps, 3 fetched new tiles (Gwangju Bus Terminal, the Memorial Tower, and Pabalgyo Bridge), transferring 0.19~0.29MiB. The other maps reused tiles they had already fetched and transferred 3.1~3.3KB. Each time the 3D map opens, it revalidates 13 resources, including the HTML, tile index, manifest, and 8 surface textures, so opening the map sends 15 requests even when all assets are cached.

### Production traffic generated by measurements

These figures let the server team subtract measurement traffic from Vercel usage. All times are on 2026-12-07 KST.

| Time | Activity | Transfer |
| --- | --- | ---: |
| 07:54~07:57 | 462 `curl` requests to check the amount of data loaded | 2.79MiB |
| 08:04~08:13 | Measurement tool tests (2 Gyeongan 3D runs, 1 Gyeongan 2D run, 1 course run) | 11.45MiB |
| 08:16~08:23 | ① First and repeat visits to 29 locations in 3D | 112.03MiB |
| 08:23~08:27 | ④ First and repeat visits to the course | 5.75MiB |
| 08:27~08:59 | ③ First and repeat visits to 29 locations in 2D | 35.25MiB |
| 09:00~09:10 | ② First and repeat visits for the 556-tile sweep | 30.50MiB |
| 09:2x | Repeat measurement of Sangnim-ri in 3D | 3.42MiB |
| 08:13~09:30 | 1 drag adjustment, reproduction of dragging in Namhansanseong (4 headless runs, 1 Galaxy run), production map views for missions at 12 new locations, single-visit 2D sweep (stopped) | Not counted separately |

### What remains unverified

- Transfer volume when opening 29 2D regions in sequence during one visit · graphics · Measure with `netrun.mjs sweep2d` once production reopens.
- Transfer volume on physical phones (iPhone and Galaxy) was not measured. With the same cache size and policy, the byte count will be the same, but how long the phone browser retains its disk cache needs to be checked on the device · graphics · During the demo phone check.
- Why Sangnim-ri takes 2.5 seconds longer to appear in 3D than other regions · graphics · Use the measurement tool to time the build phase for origin tile 19_28.

Measurement tools and raw data are in the graphics measurement folder under the team status folder (outside the repository). The files are `inventory.mjs` and `netrun.mjs`, along with `mapdata/inventory.tsv`, `mapdata/measured.tsv`, `net-prod/*-summary.jsonl`, and `*-requests.jsonl`.

## Part 2. Production DB and traffic


The server team took these measurements on 2026-12-07 07:20~07:55 (Korea time). It used a read-only transaction on the production DB to query aggregate figures such as table sizes, row counts, and average row sizes. It did not open individual member rows. It used Vercel observability metrics to read traffic from project creation on 2026-12-04 through the time of the query. The user’s original requests were "Measure how much data is loaded in the DB and how much traffic we're using to render Gwangju right now" and "Reason: Candidate went over the free tier and crossed 1 gigabyte".

- **The DB is 17.4MB, of which app tables account for 5.5MiB (75 tables).** The remaining 11.2MiB is in PostgreSQL system tables. Gwangju location, source data, course, and mission definition tables account for 3.1MiB (232 locations). Member, mission progress, and photo records account for 1.4MiB, AI records for 0.4MiB, and operational records for 0.6MiB. The 3D and 2D map images and terrain are stored as static files outside the DB.
- **Time to reach 1GB.** If each participant completes one 8-location course per month, the DB grows by about 29.7KB per participant per month. Mission rows are retained. At 3,000 monthly participants, the DB exceeds Neon’s free storage limit (1GB per project) in about 11 months. At 30,000, it takes about 34 days. At 300,000, it takes about 3 days. The production DB is already on Launch, so it continues to operate past the limit and incurs storage charges ($0.35 per GB-month).
- **Traffic (3 and a half days).** There were 27,095 requests and 652.8MiB of outbound transfer. The 3D map accounted for 79% of transfer (517.9MiB). Automated UI checks (headless Chrome) accounted for 59% of requests (16,085) and 71% of transfer (461.5MiB). Browsers used by people (iPhone, Mac, and Android) made 9,634 requests and transferred 173.3MiB. Most of that browser traffic came from team and demo checks because the game was still pre-release.
- **Candidate exceeded 1GB in Vercel Blob.** The collector uploads original photos from source articles without compression (3.75MB on average), and the production code has no deletion path (1,227MB as of 12-07). LocationQuest also retains participant photos. Each photo takes up 0.24MB, and the DB stores neither source text nor files. Retained mission rows drive LocationQuest’s DB growth.

### 1. Data loaded in the DB

### By group

| Group | Tables | Size (including indexes) | Table data | Indexes | Rows |
| --- | ---: | ---: | ---: | ---: | ---: |
| Gwangju locations, source data, courses, and mission definitions | 27 | 3,128KiB | 1,112KiB | 1,408KiB | 4,268 |
| Member, participation, mission progress, and photo records | 27 | 1,472KiB | 192KiB | 1,008KiB | 348 |
| AI chat and AI app connections | 7 | 424KiB | 96KiB | 224KiB | 162 |
| Operator, job, error, and migration records | 14 | 576KiB | 80KiB | 392KiB | 177 |
| **Total app tables** | **75** | **5,600KiB (5.5MiB)** | | | |
| PostgreSQL system tables (total minus app tables) | | 11.2MiB | | | |
| **Total DB (`neondb`)** | | **17,448,960 bytes (17.4MB)** | | | |

- The same Neon branch also has the default `postgres` DB. It is 8.2MB and has 3 tables (98KiB). All databases on the server total 41.2MB, including templates. The write-ahead log (WAL) directory contains one 16MB segment.
- Most tables have tens to hundreds of rows, so their sizes are determined by minimum page allocations (8KiB for table data and 16KiB per index). As a result, “table size ÷ row count” overstates the current per-row size. The growth rate in [Section 2](#2-growth-rate-and-time-to-reach-the-limit) uses row sizes and measurements from a local run with 1,000 participants.
- Content tables use 3,128KiB ÷ 232 locations = about 13.8KB per location (including locations, versions, source data, entrances, mission definitions, candidate text, and minimum page allocations). Even with 10,000 locations in Gwangju, they would use about 138MB.

### Large tables

| Table | Purpose | Size | Rows | Average row size |
| --- | --- | ---: | ---: | ---: |
| Location reports | Original location submissions | 664KiB | 232 | 953B |
| Location version sources | References linked to each version | 376KiB | 1,392 | 63B |
| Location versions | Versions of location names, coordinates, and descriptions | 248KiB | 232 | 140B |
| Mission identifiers | Mission numbers by location and action | 208KiB | 232 | 83B |
| Mission text candidates | Mission instructions | 192KiB | 232 | 186B |
| Mission definitions | Mission conditions | 160KiB | 235 | 136B |
| Location sources | Public datasets and other source data | 152KiB | 232 | 187B |
| Photo submissions | Photos submitted by participants | 144KiB | 33 | 151B |
| Mission assignments | Missions issued to participants | 136KiB | 35 | 240B |
| AI chat records | Questions, answers, tools, and cards | 112KiB | 74 | 524B (maximum 1,792B) |

### Neon storage and transfer

| Item | Value | Source |
| --- | --- | --- |
| Plan and region | Launch, Singapore | Vercel storage details |
| Compute usage | 11.06 hours (as of 2026-12-06 21:58 UTC, 26.3 hours after DB creation) | Compute field in Vercel storage details. It updates once a day |
| Storage (including branches and restore history) | Unavailable | Vercel storage details show only Compute. The branch list and storage usage require access to the Neon console or a Neon API key |
| Data transfer | Unavailable | Same reason |
| Logical size measured inside the DB | `neondb` 17.4MB + `postgres` 8.2MB | Read-only query against the production DB |

According to the Neon docs (updated 2026-12-01), the free plan includes 1GB of storage per project, 20GB per account, a 6-hour restore window (up to 1GB of change history), and 5GB of monthly transfer. When storage exceeds the limit, inserts, updates, and deletes fail. Queries and `pg_dump` still work. Launch has no storage cap, charges $0.35 per GB-month for storage and $0.20 per GB-month for restore history, and includes 500GB of monthly transfer. [Neon plans](https://neon.com/docs/introduction/plans)

### 2. Growth rate and time to reach the limit

### Bytes retained per unit

| Unit | DB | Photo storage (Blob) | Basis |
| --- | ---: | ---: | --- |
| 1 participant | About 1,170B (4 rows) | — | Local measurement with 1,000 participants on 2026-12-06, including indexes (“DB size projection” in the storage infrastructure canonical spec). Of that, 311B is for the web session, which is deleted after it expires |
| 1 mission (including the record for 1 photo) | About 3,540B (12 rows) | — | Same measurement. Includes 603B for the photo file record, 515B for submission, 501B for assignment, 410B for review, and 335B for the capture session |
| 1 photo file | — | 0.24MB (1 production photo, including the original and 2 previews at 1200px generated during validation, 244,510B). Original file limit is 4MiB | Blob storage listing and 1 photo file record |
| 1 AI conversation | About 850B | — | Production average of 524B for the conversation row, 0.77 tool calls per conversation × 147B, and 3 indexes × about 40B (estimated) |
| 1 AI app tool call record | About 290B | — | Production average row size of 164B + 3 indexes |
| 1 hourly job run | About 400B | — | Job record row of 283B + 3 indexes |
| Participant access records | No records retained in the DB | — | Participant requests appear only in Vercel access logs. Rate-limit counters are kept in an `UNLOGGED` table and deleted after 1 hour |

### Tables with retention cleanup and their limits

The hourly job calls the cleanup function (`remove_expired_sessions` in `db/migrations/061_ai_usage_logs.sql` in the repository, with job logs in `044_job_runs.sql` and AI app logs in `051_mcp_operator.sql`).

| Table | Deletion condition | Limit |
| --- | --- | --- |
| AI chat logs and AI tool calls | After 90 days. Also when users delete their records or close their accounts | Monthly participants × 10% × 3 sessions × 3 months × 850B: 3,000 participants 2.3MB, 30,000 participants 23MB, 300,000 participants 230MB |
| Hourly job logs | After 90 days | 2,160 rows × 400B = about 0.9MB |
| UI error logs | After 30 days | Accepts up to 500 rows per day (repeat errors only increment the count). 30 days × 500 rows × about 170B = about 2.6MB. Currently 2 rows |
| Rate-limit counters | At the end of the window (1 hour) | Scales with concurrent participants and does not accumulate |
| Web sessions and operator sessions | On expiration | Scales with concurrent logins |
| AI app tool call logs, operator access logs, and operator authentication failures | After 1 year | Scales with usage |
| Photo capture location distance | Clears distance and accuracy after 30 days (keeps the row) | No change in size |
| Missions, photo submissions, reviews, status history, and members | Never deleted | No limit |

### Time to reach 1GB by monthly participant count

The assumptions match the pricing review. Each participant completes one 8-stop course per month (8 missions and 8 photos), and 10% of participants use AI chat 3 times per month. The estimate counts every participant as a new member that month. The starting size is the current `neondb` size of 17.4MB.

| Monthly participants | DB growth per month | Time to 1GB (10⁹B) | Time to 1GiB | Photo file growth per month (0.24MB ~ 0.5MB per photo) |
| --- | ---: | ---: | ---: | ---: |
| 3,000 | 89.5MB | 11.0 months (334 days) | 11.8 months | 5.9GB ~ 12GB |
| 30,000 | 892.6MB | 1.1 months (34 days) | 1.2 months | 59GB ~ 120GB |
| 300,000 | 8.9GB | 3.3 days | 3.6 days | 587GB ~ 1.2TB |

- Mission rows account for 95% of DB growth. Of the 29.7KB per participant per month, 8 missions account for 28.3KB, the member record accounts for 1.2KB, and AI chat accounts for 0.3KB. Tables with retention cleanup stop growing at their limits, so they have little effect on the time estimates.
- Photo files accumulate in Vercel Blob. Each photo has two stored files, the original and the preview. The app keeps submitted photos until the participant deletes them. On the Pro plan, photo storage costs $0.025 per GB-month and continues past the limit.
- In the 2026-12-06 local measurement (1,000 participants, 8,000 missions), the DB grew by 30MB, in line with the table's estimate of 89.5MB per month for 3,000 participants.

### 3. Production traffic

Reporting period runs from 2026-12-04 00:00 UTC (project creation) to 2026-12-06 22:55 UTC (2026-12-07 07:55 Korea time).

### By route type

| Type | Requests | Outbound transfer | Cache hit rate |
| --- | ---: | ---: | ---: |
| 3D map total | 15,290 | 517.9MiB | 68% |
| · Map tiles | 8,357 | 133.2MiB | 55% |
| · Region data | 831 | 28.4MiB | 58% |
| · Ring of surrounding regions | 245 | 13.8MiB | 36% |
| · Distant terrain | 501 | 201.2MiB | 90% |
| · Map app scripts, textures, and bridge models | 4,947 | 138.0MiB | 91% |
| 2D map (images and street tiles) | 958 | 9.3MiB | 80% |
| · Street tiles | 1 | 0.0MiB | 0% |
| Place images | 246 | 4.4MiB | 30% |
| Static app assets (scripts and styles) | 6,284 | 101.7MiB | 92% |
| API | 1,337 | 0.2MiB | 0% |
| MCP and authentication metadata endpoints | 273 | 0.5MiB | 0% |
| Pages (HTML), icons, and other | 2,707 | 18.8MiB | 23% |
| **Total** | **27,095** | **652.8MiB** | **65%** |

- Response status counts were 23,913 for 200, 2,188 for 304, 487 for 499 (client disconnected), 211 for 404, and 20 for 503.
- Distant terrain accounted for 201.2MiB across 501 requests. Opening the map downloads 4 files totaling 1.85MiB. Phones cache the files for 1 year. Automated UI checks launch a fresh browser each time, so they download the files on every map load. The 90% cache hit rate in the table is for the Vercel CDN cache.

### By day (UTC)

| Date | Requests | Transfer | 3D map requests | 3D map transfer | Static app asset requests | API requests |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 12-04 | 2,492 | 29.0MiB | 140 | 1.4MiB | 1,345 | 51 |
| 12-05 | 1,993 | 28.5MiB | 180 | 1.9MiB | 1,176 | 68 |
| 12-06 | 22,610 | 595.3MiB | 14,970 | 514.6MiB | 3,763 | 1,218 |

Requests for 3D map tiles, surrounding region rings, and distant terrain first appear on 12-06.

### Automated UI checks, bots, and human visitors

| Client type | Requests | Share | Transfer | Share |
| --- | ---: | ---: | ---: | ---: |
| Automated UI checks (headless Chrome) | 16,085 | 59% | 461.5MiB | 71% |
| Human browser (iPhone) | 4,186 | 15% | 122.2MiB | 19% |
| Human browser (Mac) | 5,115 | 19% | 44.7MiB | 7% |
| Human browser (Android) | 333 | 1% | 6.4MiB | 1% |
| Scripts and tools (curl, node, etc.) | 937 | 3% | 9.4MiB | 1% |
| Bots and link previews | 80 | 0.3% | 4.7MiB | 0.7% |
| AI app (requests Claude made on behalf of users) | 136 | 0.5% | 0.5MiB | 0.1% |
| Other or no information | 223 | 0.8% | 3.5MiB | 0.5% |

- The client categories group 38 distinct User-Agent values. Vercel's bot detection assigned names to only 136 `claude-user` requests and 2 `kakaotalk-scrap` requests. The remaining values were either "Unknown" (17,476 requests) or blank.
- The metrics contain no field that distinguishes traffic from team members and demo checks from traffic from external visitors. Client addresses could distinguish them, but the review did not look them up because they are personal information.

### Items not obtained

| Item | Reason |
| --- | --- |
| Before 12-04 | The project was created on 2026-12-04 |
| Response time distribution by route | Outside the scope of this review (function CPU and execution times are in [Hosting Measurements](HOSTING-COST-REVIEW-20261207.en.md)) |
| Neon storage usage, branches, and transfer | Table in section 1 |
| Number of external visitors among human visits | Paragraph above |

### 4. Comparison with Candidate

Candidate's primary Vercel Blob store (`choiwoongju-comments-sg`) exceeded 1GB. The morning of 2026-12-07, the Vercel storage list showed 1,226,891,383 bytes and 1,681 files. The code showed the cause. The council data crawler uploads original photos, PDFs, and HWP files from the source material without compression (15MB limit per file), and production code never deletes these files. The Neon DB (`choiwoongju-sg`) is on the Launch plan and continues past 1GB.

The review covered the code and migrations in the Candidate repository. The review did not open the Candidate production DB or console. The research agent calculated Blob sizes by prefix and DB table sizes from local backups outside the repository (a 2026-11-29 object listing and a DB backup whose contents were only listed locally). Reading these backups went beyond the requested scope of reading the repository. The agent retrieved only size totals. The review rechecked three findings directly in the code (the table that preserves source content, the 15MB limit and upload behavior, and the absence of Blob deletion in production code).

### Where Candidate stores data (based on the 2026-11-29 local backup)

| Service and location | Stored data | Size | Cleanup |
| --- | --- | ---: | --- |
| Blob `council-media/` | Original photos, PDFs, and HWP files from council and news sources, uncompressed, up to 15MB per file | 195 files, 732MB (179 JPGs totaling 730MB from 10-14 to 11-26, averaging 3.75MB) | None in production code. Only a manual script exists |
| Blob `council-media-webp/` | WebP files served by the app | 210 files, 140MB | None |
| Blob `android-apk/` | App installers for all versions | 16 files, 129MB | None |
| Blob image cache for display | WebP images generated on request in 5 widths | 1,008 files, 93MB | No expiration |
| DB `council_crawl_pages` | Crawled source HTML (up to 3MB per page), stored again on every run | 12,850 rows, 953MB before compression (93% of the total uncompressed DB size) | None. References from other tables prevent deletion |
| DB crawl job, audit, and AI output tables | JSON job details, errors, snapshots, and raw AI output | Tens of MB | None (only search status records have 90-day and 365-day cleanup) |

The primary Blob store grew from 515 files and 304MB immediately after cleanup on 10-07 to 1,490 files and 1,109MB on 11-29, then to 1,681 files and 1,227MB on 12-07. The largest contributor was original photos, which have never been deleted and accumulate at about 100MB per week.

### Whether LocationQuest has the same risks

| Risk | Candidate | LocationQuest |
| --- | --- | --- |
| Keeps uncompressed original files indefinitely | **Yes.** Source photos average 3.75MB. Production code has no deletion logic | **Same storage pattern.** The app keeps participant photo originals (1280px on the long edge, JPEG, 4MiB limit) and previews. One photo takes 0.24MB (1 production photo, original and preview combined), about 1/15 of Candidate's 3.75MB average original. Storage growth scales with participant count (5.9GB per month at 3,000 monthly participants) |
| Stores source HTML and snapshots in the DB on every run | **Yes.** 953MB, 93% of the total | **No.** Public source data files stay outside the DB. The DB stores only their paths, hashes, and sizes (1MB limit). Place report rows average 953B |
| Logs, audit records, and AI output without cleanup | **Yes.** No cleanup for crawl job, audit, and AI output tables | **Limited.** AI logs are kept for 90 days, job logs for 90 days, UI errors for 30 days with a limit of 500 rows per day, and AI app logs and operator access logs for 1 year. The operator audit table has no cleanup and records only operator actions |
| Keeps every version of the app installer | **Yes.** 129MB | **No.** The photo store holds only photos |
| Accumulates request-generated cache files in storage | **Yes.** 93MB, no expiration | **No.** The app generates 360px previews in memory on request and sends them in the response. It stores one preview per photo (1200px) |
| DB grows as records are retained indefinitely | Crawled source content | **Yes.** The app keeps mission rows indefinitely. At 30,000 monthly participants, the DB reaches 1GB in about 34 days |
| Stores embeddings, vectors, files, or base64 in the DB | No | No. The only `bytea` values are 32-byte key digests |
| Accumulates backups in Blob or the DB | No (downloads them locally) | No |
| Behavior at the limit | Blob exceeded 1GB | Vercel Pro and Neon Launch continue operating and charges increase. Switching to Neon's Free plan would block writes at 1GB |

### 5. What remains unverified

- Neon storage usage (including branches and restore history) and data transfer volume · Owner: server · Verify when the coordinator opens the usage page in the Neon console.
- Number of missions and AI chats per participant over one month · Owner: server · Verify using database row counts after the first commercial event.
- The estimate of 40B per index entry assumes a B-tree entry size · Owner: server · Recalculate using the table size once the AI records exceed 1,000 rows.

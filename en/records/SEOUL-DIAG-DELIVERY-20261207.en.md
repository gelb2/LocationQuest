# Seoul Map: Delivery, Hosting, Server, and Infrastructure Assessment (server)

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/SEOUL-DIAG-DELIVERY-20261207.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-07 · [LocationQuest PRD](../PRD.en.md) · [Seoul Expansion Assessment and Plan](SEOUL-PLAN-20261207.en.md)

2026-12-07 · Owner: server · Repository reviewed: `ProjectGameDev-Hub/LocationQuest` develop `b06c1c60` · Work was limited to research and calculations. Code, configuration, and operations were unchanged (production remained paused).

**Conclusion in 3 lines**

1. **Seoul is feasible.** The existing server and database can handle 10,000 places at about 138MB, including Seoul. The Seoul build takes 1~2 hours on the Mac mini. The bottleneck is the current setup, which bundles map data with the app deployment.
2. **The main requirement is to separate map data from the app deployment.** Adding Seoul brings the upload to 514MB / 917MB / 1,207MB (minimum / expected / maximum), exceeding the release script’s 300MB limit in every case. The maximum also exceeds the Vercel Pro limit of 1GB. Hosting the files separately in Cloudflare R2 with hashed filenames reduces the app deployment to about 50MB. Monthly costs are $138 for 30,000 participants and $1,129 for 300,000 participants.
3. **The biggest risk is that Seoul’s tile density has yet to be measured.** Based on building counts, the expected tile size is 3.3 times Gwangju’s (672KB). If worker memory scales with tile size, it exceeds the 3,000MB limit (1,196MB × 3.3 ≈ 3.9GB). The distant-terrain building boxes grow to 5.5MB, bringing the calculated initial 3D load to 8.7MiB (2.3 times the Gwangju median of 3.85MiB). Once the source data arrives, build the 20 densest tiles first and measure these values.

## 1. Deployment Limits

### Current Values (Measured 2026-12-07)

| Item | Value | Basis |
| --- | --- | --- |
| Source files Vercel receives (CLI upload) | **267.0MB across 6,304 files**. This includes 114.9MB across 3,894 files in `game-map/public/tiles`, 65.4MB in `data`, 28.7MB in `rings`, and 20.2MB in data collection extracts | Counted from the base directory using the same method as the release script (the list in `.agents/team/release.sh:17-19`) |
| Map data in the Vercel build output | 9,454 files, 228.99MiB of original files, 278.32MiB including `.gz` copies | [Gwangju Map Data Measurements](../../../../../../Git/ProjectGameDev-Hub/LocationQuest/records/GWANGJU-DATA-TRAFFIC-20261207.md), Part 1 |
| Where the map is built | On every deployment, the Vercel build runs `check:map` → `build:map` (recompresses every layer at gzip level 9) → `next build` | `package.json:26`, `game-map/vite.config.js:13-18`, `.vercelignore` (excludes the `public/game-map` build output) |
| Git repository | 201.77MiB compressed, 6 commits that changed the tile directory | `git count-objects -vH` |

| Limit | Value | Source |
| --- | --- | --- |
| Vercel CLI source size | Hobby 100MB, **Pro 1GB**. The deployment fails if the upload exceeds the limit | [Vercel Limits](https://vercel.com/docs/limits) (2026-09-16) |
| Vercel CLI source file count | **15,000 files**. Vercel skips deployment creation above this limit. Use `--archive=tgz` to upload more files | Same document |
| Vercel build output file count | No limit. Builds fail if they run longer than 45 minutes | Same document |
| Vercel build disk and cache | 64GB disk, 5GB build cache | Same document |
| Release script limits | **300MB** (`LQ_DEPLOY_LIMIT_MB`), 15,000 files. The script stops before merging into main if either limit is exceeded | `.agents/team/release.sh:17`, [Map Tile Delivery in the Infrastructure Canonical Spec](../../../../../../Git/ProjectGameDev-Hub/LocationQuest/INFRASTRUCTURE-MIGRATION-CANON.md#지도-조각-전달) |
| Fallback order in the canonical spec | ① Keep only `.json.gz` tiles ② Use a public Vercel Blob store if the upload still exceeds the limits | Same canonical spec |
| Cloudflare static assets (Pages and Workers) | 20,000 files on the free plan, 100,000 on the paid plan, 25MiB per file | [Hosting Cost Review](../../../../../../Git/ProjectGameDev-Hub/LocationQuest/records/HOSTING-COST-REVIEW-20261207.md), Section 5 |
| Single tile layer | The map rejects the index if a layer exceeds 3,000,000 bytes | `game-map/src/mapped/tile-index.js:25` |
| GitHub repository | Under 1GB recommended, under 5GB strongly recommended, files over 100MiB blocked | [Large Files on GitHub](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github) |

### Estimated Size for Seoul

No Seoul tiles have been built yet. The estimates below scale the Gwangju measurements by Seoul’s area and building count.

- **About 780 tiles.** Gwangju’s 430.12㎢ boundary intersects 556 tiles of 960m each (1.293 tiles per ㎢). For Seoul, 605.2㎢ × 1.293 = 782. Seoul’s area comes from [Seoul Land Area by Land Category](https://news.seoul.go.kr/citybuild/archives/29271) (2013-12-31, 605,204,154.5㎡).
- **Size per tile.** The Gwangju average is 205.9KB (109.20MiB uncompressed ÷ 556). By layer, elevation is 63.8KB (scales with tile count), buildings take 434B × the number of buildings (67,307 buildings across Gwangju’s tiles, 27.85MiB), and the remaining 5 layers (street fixtures, roads, edges, trees, and water) total 89.6KB.
- **610,000 buildings in Seoul** (Seoul Institute of Technology, 2020, [Newsis 2020-08-01](https://mobile.newsis.com/view/NISX20200801_0001115299)). Seoul has 6.5 times as many buildings per tile as Gwangju. Recalculate using the row count from the Seoul file in the Integrated GIS Building Information dataset.

| Scenario | Calculation | Total Uncompressed Tile Size | Per Tile | gzip (Gwangju ratio 0.252) |
| --- | --- | ---: | ---: | ---: |
| Minimum | Same density as Gwangju: 780 × 205.9KB | 160.6MB | 205.9KB | 40.4MB |
| Expected | Elevation 780 × 63.8KB + buildings 610,000 × 434B + remaining layers at 3 times the size (780 × 89.6KB × 3) | 524.2MB | 672.0KB | 131.9MB |
| Maximum | Remaining layers also scale by the building density multiplier of 6.5 | 768.9MB | 985.7KB | 193.5MB |

“Remaining layers at 3 times the size” has no measurement behind it. Replace it with measurements from the sample build in Section 5, Step 3.

### Limits When Bundling Map Data With the App

The estimates cover 29 Seoul regions, ranging from Gwangju’s average of 2.25MB per region (minimum) to 5MB per region where a layer reaches the 1.9MB limit (maximum). Place and course images are estimated at 19MB, the same as Gwangju.

| Item | Minimum | Expected | Maximum | Assessment |
| --- | ---: | ---: | ---: | --- |
| Source upload (current 267.0MB + tiles + region data 65/100/145MB + distant terrain + images 19MB) | 514MB | 917MB | 1,207MB | All 3 exceed the 300MB release limit. The expected upload leaves 83MB under the Vercel Pro limit of 1GB. The maximum exceeds it and the deployment fails |
| Uploaded file count (6,304 + tiles 780×7 + region files 435 + images 650) | 12,849 files | Same | Same | Below 15,000 files. Adding a third city exceeds the limit |
| Vercel build output file count (including `.gz` copies) | About 21,850 files | Same | Same | Vercel has no limit. This exceeds Cloudflare’s free static asset limit of 20,000 files |
| Git repository growth (per tile rebuild, compressed) | About 40MB | About 130MB | About 190MB | At the expected size, five rebuilds exceed the recommended 1GB threshold |

The canonical spec’s first fallback (keeping only `.json.gz`) needs a fix before it can be used for Seoul. When the map fetches `.gz` files, it uses the uncompressed byte count as the size limit (`load-tiles.js:29` passes the original size and `load-scene.js:39` uses it as the cutoff). For the 618 layers whose gzip copies are larger than the originals, the copy hits the limit and the map retries with the original. If that file has been removed, the request returns 404 and the map fails to load.

### Separate Map Data Hosting (R2 + Cloudflare Cache)

**URL.** Host each city under one dedicated map URL (`https://map.<운영 도메인>`). Include a content hash in every data filename and keep each uploaded file immutable.

| File | URL | `Cache-Control` (object metadata) |
| --- | --- | --- |
| Tile layer | `/<도시>/tiles/<동>_<남>/<층>-<SHA-256 12자리>.json` | `public, max-age=31536000, immutable` |
| Tile index and neighborhood names | `/<도시>/tiles/index-<12자리>.json`, `areas-<12자리>.json` | Same |
| Region data and perimeters | `/<도시>/data/<도시>-<구역>/<층>-<12자리>.json`, `manifest-<12자리>.json` | Same |
| Distant terrain | `/<도시>/far/<heights·ground·boxes>-<12자리>.bin·webp`, `ground-<12자리>.json` | Same |
| Version manifest | `/<도시>/releases/<판본 ID>.json`: names and hashes of the index files above | Same |

- **Versions.** The app deployment carries a version ID for each city (one value set at build time). The map fetches the version manifest → tile index → layers. Because every filename is versioned, cache invalidation is unnecessary. The map currently revalidates 13 resources each time the 3D view opens (map HTML, tile index, neighborhood names, region manifest, 8 surface textures, and distant terrain index). Only the map HTML still needs revalidation once the surface textures also get hashed filenames (`surfaces.js:104-105` uses fixed names).
- **Upload order.** New hashed files → version manifest → app deployment. Rolling back the app deployment loads the previous version as before. The upload script fetches the uploaded objects, compares their hashes, and checks `content-type`, `content-encoding`, and `cache-control`.
- **Deletion.** Use a cleanup script that keeps the objects referenced by the latest 3 versions and deletes the rest. R2 lifecycle rules delete by prefix and date, so they cannot account for version references. If an open map encounters a deleted file, it fetches the index again as it does today.
- **Cache.** Cloudflare caching requires a custom domain (`r2.dev` is rate-limited, intended for development, and has no cache). Cloudflare does not cache JSON by default, so apply a cache rule to the entire map hostname. Enabling Smart Tiered Cache, as the docs recommend, routes R2 reads through a single upper-tier cache. [R2 Public Buckets](https://developers.cloudflare.com/r2/buckets/public-buckets/) (2026-12-06) · [R2 Caching](https://developers.cloudflare.com/cache/interaction-cloudflare-products/r2/) (2026-05-07)
- **Domain requirements.** An R2 custom domain must belong to a Cloudflare zone in the same account as the bucket. A CNAME-only partial setup requires Business or higher. To use the free plan, move the domain’s nameservers to Cloudflare. The current production address is `locationquest-self.vercel.app`, so there is no usable domain. [Partial Setup](https://developers.cloudflare.com/dns/zone-setups/partial-setup/) (2026-10-15)
- **App changes.** The map app uses `import.meta.env.BASE_URL` for both script and data URLs (`explorer.js:47·101·119·129·162·287`, `load-tiles.js:11·17·29`, `far-ground.js:15`, `surfaces.js:105`, `world-3d.js:82`). Add a separate base URL for data. Add the map origin to the map page’s `connect-src 'self'` policy (`next.config.mjs:18`) and allow GET requests from the app origin in the bucket’s CORS configuration. The map app scripts, map page, and `/api/me/places` stay on the app origin.
- **App deployment size.** Removing the map data (`game-map/public`, 220.4MB) and the data collection extracts (20.2MB) reduces the upload from 267.0MB → about 26MB. That figure includes the place and course images, which stay in the app. Vercel also stops recompressing the entire map on every deployment.

### How to remove the 618 gzip copies that are larger than the originals

The build always creates a `.gz` copy alongside every layer (`vite.config.js:17`). The map fetches the `.gz` first, then fetches the original if the copy is larger (`load-scene.js:37-44`). In a scan of 556 tiles, 706 requests fetched the original again (13% of 5,352 total requests).

1. **Keep one file per layer.** Stop generating `.gz` copies.
2. **Compress files during delivery.**
   - For R2, upload gzip bytes with `Content-Encoding: gzip` only for layers where gzip 9 is smaller than the original. Upload layers with smaller originals as-is. Cloudflare passes through the `gzip` sent by the origin to browsers that accept it ([Cloudflare compression](https://developers.cloudflare.com/speed/optimization/content/compression/), 2026-11-25). Another option is to upload only the original JSON and let Cloudflare compress it at the edge (the free plan defaults to Zstandard and skips compression below 48 bytes). Use the measurements from step 1 to pick the option that transfers fewer bytes.
   - If keeping the files on Vercel, remove the `.gz` copies and keep only the originals. Vercel compresses JSON with gzip or br on each request. The difference from precompressed gzip 9 was within 2% (2026-12-05 measurement in the infrastructure canonical spec).
3. **Have the map request each `.json` file once.** The browser decompresses it, so the existing size and hash checks (`load-tiles.js:29-30`) still see the original bytes. The map also opens on versions earlier than iOS 16.4, which lack `DecompressionStream`.

Calculated effect for the 556-tile scan is 5,352 → about 4,646 requests, with 4,199 fewer `.gz` files in the build output. Each of the 618 layers that took two fetches now takes one.

## 2. Traffic and cost

### Monthly downloads per person

The Gwangju calculation in the hosting cost review uses measured data and assumes 4 3D map opens per month. It gives **8MB, 300 static requests, and 100 server requests per person per month**. The Seoul calculation uses the same number of opens and Seoul tile sizes.

- First 3D map open = data shared across all regions (distant terrain + surface textures 0.70MiB + map app 0.39MiB + tile index) + region-specific data (6 tiles + region data).
  - Measured in Gwangju, shared data of 3.10MiB (distant terrain 1.85) + region-specific data of 0.76MiB = median of 3.85MiB.
  - Seoul distant terrain = elevation 0.35 + imagery 0.99 + 610,000 building boxes × 9 bytes = 5.49MB (4.45MiB assuming a compression ratio of 0.85) → 5.8MiB. Seoul tile index = 780 × 677B = 528KB (about 0.22MiB transferred).
  - Seoul region-specific data = 235KB transferred per tile (estimated average of 168KB × 1.4, using a smaller multiplier for Seoul because Gwangju's region tiles were 2.1 times its citywide average) × 6 + 0.2MiB of region data = 1.6MiB.
- 3 opens in other regions = region-specific data × 3. App screens add 0.5MB.

| Per person per month | Calculation | Value |
| --- | --- | ---: |
| Minimum | Seoul tiles at Gwangju's density, with distant terrain reduced to Gwangju's size = Gwangju estimate | 8MB |
| Expected | 7.1 + 1.6 + 1.6 × 3 + 0.48 = 14.0MiB | 15MB |
| Maximum | Maximum density (2.35MiB of region-specific data) with distant terrain at full size gives 7.1 + 2.35 × 4 + 0.48 = 17.0MiB | 18MB |
| Requests | Same as Gwangju because the tile count is the same (820m perimeter, 960m tiles) | 300 static (260 map + 40 app), 100 server |

### Monthly transfer and requests

| Monthly participants | Static requests (300 × N) | Server requests (100 × N) | Minimum / expected / maximum transfer (N × 8·15·18MB) | Maximum R2 reads (260 map requests × N, assuming zero cache hits) |
| ---: | ---: | ---: | ---: | ---: |
| 3,000 | 900,000 | 300,000 | 24 / 45 / 54GB | 780,000 |
| 30,000 | 9,000,000 | 3,000,000 | 240 / 450 / 540GB | 7,800,000 |
| 300,000 | 90,000,000 | 30,000,000 | 2.4 / 4.5 / 5.4TB | 78,000,000 |

### Monthly cost

Prices are in US dollars, excluding tax. Photo, function, and database costs depend on participant count across cities, so the calculation uses the figures from Section 3 of the [hosting cost review](../../../../../../Git/ProjectGameDev-Hub/LocationQuest/records/HOSTING-COST-REVIEW-20261207.md) (functions for 3,000 participants $2.82, 30,000 $28.02, and 300,000 $280.09, transfer through functions $3.59·$35.88·$358.83, photo storage $2.58·$25.75·$257.52, Neon $9.08·$27.92·$132.98, and a $20 Pro base fee with a $20 usage credit).

| Monthly participants | ① Stay on Vercel with flat-rate CDN | ② Stay on Vercel if deemed ineligible for flat-rate CDN, minimum / expected (quoted price) / maximum | ③ Move map data to R2, expected (quoted price) / maximum |
| ---: | ---: | ---: | ---: |
| 3,000 | $49 | $30 / $37 / $40 | $29 / $29 |
| 30,000 | $218 | $233 / $306 / $338 | $138 / $138 |
| 300,000 | $1,329 | $2,181 / $2,916 / $3,231 | $1,129 / $1,154 |

- **① Calculation.** Request volume determines the flat-rate CDN tier. 400 requests per person × N = 1,200,000 / 12,000,000 / 120,000,000 requests → $20 / $100 / $300 tiers. Transfer peaks at 5.4TB and stays within the applicable tier allowances of 1TB and 50TB. Seoul therefore costs the same as Gwangju even with larger map data. [Flat-rate CDN](https://vercel.com/docs/pricing/flat-rate-cdn)(2026-09-14)
- **② Calculation.** Vercel excludes “large-scale delivery where media and file delivery account for most bandwidth” from flat-rate CDN pricing. Map data accounts for most of the transfer, so usage-based pricing applies if Vercel classifies it this way. CDN = GB transferred × $0.35 (Seoul) + millions of requests × $2.60 → 3,000 participants $11.52 / $18.87 / $22.02, 30,000 participants $115.20 / $188.70 / $220.20, 300,000 participants $1,152 / $1,887 / $2,202. Total = $20 + (CDN + functions + transfer through functions + photos − $20 credit) + Neon.
- **③ Calculation.** Requests remaining on Vercel are 40 static app requests + 100 server requests = 140 × N = 420,000 ($0 included tier) / 4,200,000 ($20 tier) / 42,000,000 ($100 tier). Map data fits within the R2 free tier, which includes 10GB-month of storage (Gwangju + 3 Seoul versions take less than 1GB with gzip), 1,000,000 writes (about 6,000 objects per complete Seoul version), and free egress. Smart Tiered Cache serves most reads from cache (expected cost $0). The maximum assumes zero cache hits, so 78,000,000 − 10,000,000 free reads = 68,000,000 × $0.36/1,000,000 = $24.48 (only at 300,000 participants). [R2 pricing](https://developers.cloudflare.com/r2/pricing/)
- **③ Excluded costs.** Domain registration (price not researched), paid Cloudflare plans (the estimate uses the free tier), and development labor.
- **Expected savings.** $20 / $80 / $200 compared with ①. $8 / $168 / $1,787 compared with ②.
- **Cloudflare static assets (Pages)** have free, unlimited requests, so there are no R2 read charges. Removing `.gz` copies leaves about 11,000 files for Gwangju + Seoul, within the free limit of 20,000 files. A third city would exceed that limit. R2 has no file count limit.

## 3. Multi-city architecture

### Proposed structure

- **Give each city its own grid origin.** The current grid has one origin (west 210,240 and north 551,040 in `game-map/geodata/tiles.json`), and tile IDs use the form `<동쪽 번호>_<남쪽 번호>` (east index followed by south index). Seoul lies west and north of this origin, so the shared grid would produce negative indices (east about −33~6, south about −16~16). The map only accepts `^\d+_\d+$` (`tile-index.js:24`). Set a separate origin northwest of Seoul and include the city in the URL to preserve Gwangju's tile names and URLs. Seoul uses the same coordinate reference system (EPSG:5186, Central Belt).
- **Associate each area code with a city.** The database stores Gwangju area names in `area_code` (`gyeongan`, for example) and has no city column. Add a migration that creates a city table (`cities` with code, name, municipal district code, bounding box, grid, and map version) and an area table (`areas` with area code, city, name, and bounding box). Backfill existing areas with `gwangju`. This forward migration works with the existing code.
- **Prefix region IDs for new cities with the city code** (`seoul-jongno`). The URL rewrite for region boundaries only accepts `/data/([a-z-]+)/` (`load-scene.js:79`).
- **Replace place names with place IDs as table keys.** Different cities can have places with the same name (for example, Memorial Tower).

### Files to change (file:line)

| Component | File:line | Current Gwangju-specific dependency | Owner |
| --- | --- | --- | --- |
| Grid and coordinate bounds | `game-map/geodata/tiles.json` (grid), `game-map/tools/geography/tiles.py:2·12-13` | Single grid origin | graphics |
| | `game-map/src/mapped/tile-index.js:24` | Tile IDs accept only positive numbers | graphics |
| | `game-map/tools/geography/build_far_ground.py:29·49-53` | Distant terrain is 38.4km per side. Seoul spans about 37km east to west and 34km north to south and needs at least 45km per side for a 4km buffer. | graphics |
| | `src/features/manage-sources/datasets.ts:84`, `build_walk_grid.py:18`, `db/places/get_standard.py:13` | Gwangju latitude and longitude bounding box | cms·product |
| City boundaries | `game-map/tools/geography/build_tiles.py:423·426·439` | OSM relation 2409170 | graphics |
| | `game-map/tools/geography/collect_region.py:31`, `tile_areas.py:19-25`, `db/places/find_places.py:73` | Municipal district code 41610 | graphics·product |
| | `src/features/manage-places/dong-outlines.ts:3`, `dong.ts:14`, `build_dong_outlines.py:1` | 16 administrative neighborhoods in Gwangju | cms |
| Region list | `game-map/geodata/regions.json`, `game-map/src/mapped/regions.js:1·10-13` (falls back to the first region if none matches) | 29 Gwangju regions | graphics |
| | `src/entities/quest/map-regions.ts:3` | Region bounding boxes | product |
| | `src/entities/quest/course-notes.ts:4·37·50` | Course table keyed by title, 9 areas, and city map image bounds | product |
| | `src/app/account/page.tsx:44·48` | Neighborhood stamp denominator = 9 Gwangju areas | product |
| Tile index paths | `game-map/src/mapped/load-tiles.js:11·17·29` | `tiles/index.json`, `tiles/areas.json`, `tiles/<ID>/` | graphics |
| | `game-map/src/world-real/far-ground.js:15` | `far/ground.json` | graphics |
| | `game-map/src/mapped/explorer.js:47·101·119·129·162` | Single base URL | graphics |
| | `game-map/vite.config.js:13-18` | `.gz` copy for every layer | graphics |
| | `next.config.mjs:18·59·62`, `src/proxy.ts:19-20` | Map paths and security policy assume the same origin as `/game-map` | server |
| | `package.json:26·35`, `.vercelignore`, `.agents/team/release.sh:17` | Map build on every deployment, 300MB limit | server |
| Place and course tables | `db/migrations/001_places_and_quests.sql:37` (place versions), `016_quest_cms.sql:9·106` (course drafts, mission count), `036_source_pipeline.sql:12` (source data versions) | Free-text `area_code` with no city column | server |
| | `src/features/manage-quests/server/candidates.ts:82·91`, `editions.ts:84·91` | Only places in the same area as the course | server |
| | `src/entities/quest/place-maps.ts`, `place-stills.ts`, `course-boards.ts`, `place-stories.ts` (generated by `db/places/build_notes.py`) | Place names serve as keys | product |
| | `game-map/src/mapped/shots.json` | 232 camera locations | graphics |
| Source data pipeline | `src/features/manage-sources/datasets.ts:6` | 1MB upload limit | cms |
| | `datasets.ts:42·64-68·86-91·188-217·282-302`, `cut_bus_stops.py:16`, `collect_shops.py:21` | Gwangju dataset list, filter for Gwangju rows, and default address | cms·graphics |
| | `src/features/manage-sources/ui/SourceForms.tsx:10·20`, `src/app/admin/(dash)/sources/page.tsx:32` | Gwangju-specific guide text | cms |
| Admin screens | `src/features/manage-places/ui/PointPicker.tsx:38·42`, `PlaceSummary.tsx:9`, `PlaceForm.tsx:12·89` | City map image, default area `gyeongan`, and default address | cms |
| MCP and chat | `src/features/quest-mcp/server/chat-engines.ts:23` | Guide prompt says “real places in Gwangju, Gyeonggi-do” | server |
| | `src/features/quest-mcp/server/course-tools.ts:18·54·126` | Course search uses the 9 Gwangju areas for `region` and looks up the area by course title | server |
| UI copy | `src/shared/ui/site.ts:4·7`, `course.tsx:57`, `course-facts.ts:39`, `grade.tsx:3`, `finish-card.tsx:61`, `src/app/licenses/page.tsx:10`, `course-picker.tsx:49` | “Gwangju, Gyeonggi-do,” the “Gwangju Guide” rank, and source attribution | product |
| | `game-map/src/mapped/explorer.js:16-17·105`, `world-real/stop-prints.js:74` | Map attribution, “Outside Gwangju,” and bus stop sign text | graphics |
| Other | `game-map/src/mapped/day-time.js:5-7` | Latitude and longitude 37.41·127.26 for calculating solar elevation | graphics |
| | `src/features/phone-check/map-frames.ts:12` | Sample locations for mobile testing | server |
| | `game-map/tools/geography/build_tiles.py:212-267`, `layers.py:152`, `src/mapped/contract.js:80` | Special handling for Gwangju-daero (Gyeongancheon Stream only) | graphics |

### Database Growth

| Seoul places | Calculation (13.8KB × number of places) | Neon Launch storage pricing (GB-month $0.35) |
| ---: | ---: | ---: |
| 1,000 places | 13.8MB | $0.005 |
| 3,000 places | 41.4MB | $0.014 |
| 10,000 places | 138MB | $0.048 |

- The 13.8KB figure comes from dividing the 3,128KiB Gwangju content table by 232 places (including the minimum overhead for empty pages).
- The source candidate table (`place_candidates`) retains the original rows and stores up to 8,000 bytes per row. Uploads are capped at 1MB, which also limits how much each version can add. The actual increase in bytes was not measured.
- Retained mission rows drive database growth (29.7KB per person per month). This growth is independent of the number of cities.

## 4. Build Infrastructure

### Running on the Mac mini

The Mac mini has an M4 Pro, 24GB of memory, 12 cores, and 154GiB of free disk space. Swap usage was 3.6GB when measured on 2026-12-07. The full Gwangju build processed 556 tiles with 2 workers in 1,333 seconds (366 seconds for elevation lookup and 8 seconds for splitting buildings). Peak memory per worker was 1,196MB ([Tile build memory usage](../../../../../../Git/ProjectGameDev-Hub/LocationQuest/evidence/verification.md#조각-빌드의-메모리--2026-12-06)).

| Seoul | Calculation (780 × 1.72 seconds per tile × density multiplier + 513 seconds for elevation lookup) | Time | Peak memory per worker (assuming it scales with tile size) |
| --- | --- | ---: | ---: |
| Minimum | Multiplier 1.0 | About 31 minutes | 1.2GB |
| Expected | Multiplier 3.26 | About 82 minutes | 3.9GB, above the 3,000MB limit |
| Maximum | Multiplier 4.79 | About 116 minutes | 5.7GB, above the limit |

- Whether memory usage scales with tile size was not measured. The build stops if a worker exceeds the limit. Running with 1 worker and raising its limit to 4GB stays within the 8GB total budget and doubles the build time (about 2 hours 40 minutes in the expected case).
- Loading the building and business JSON files all at once peaked at 1,152MB for Gwangju. Seoul has about 2.5 times as many buildings as the wider Gwangju extract (245,412 buildings), so the same approach would use about 2.9GB, plus memory for the business rows. Switch to reading NDJSON in chunks before building Seoul.
- The current approach fetches each tile through the OpenStreetMap API (`map?bbox=`). The API returns 400 if a request exceeds 50,000 nodes. Check whether downtown Seoul tiles hit this limit. If they do, cut the tiles from a regional extract. [OSM API 0.6](https://wiki.openstreetmap.org/wiki/API_v0.6)
- Seoul extends west of 127 degrees east, so it also needs the Copernicus elevation tile N37 E126 (Gwangju only needs N37 E127).

### Cloud Build Machines

| Option | Cost | Time | Constraints |
| --- | --- | --- | --- |
| Mac mini (recommended) | No additional cost | Expected 82 minutes, or about 2 hours 40 minutes with 1 worker | Shares memory with other sessions. Run at night or when no deployment lock is active |
| AWS EC2 Mac `mac-m4pro.metal` (M4 Pro, 48GB) | $1.97 per hour (us-east-1, secondary sources [Vantage](https://instances.vantage.sh/aws/ec2/mac-m4pro.metal) and [RunsOn](https://go.runs-on.com/instances/ec2/mac-m4pro), official AWS pricing table could not be verified) × minimum 24 hours = at least $47.28 per run | Enough memory for 4 or more workers, with an estimated build time of about 40 minutes | 24-hour minimum charge ([AWS](https://aws.amazon.com/ec2/instance-types/mac/)). ADR-001 requires builds to run on the Mac mini, so switching requires a user directive and an ADR change |
| Linux cloud VM | Not researched | — | ADR-001 prohibits Linux hosts. Build memory monitoring relies on macOS commands (`sysctl vm.swapusage`, `memory_pressure`, `footprint`, `build_tiles.py:582-598`) and would need to be rewritten |

### Artifact Storage and Backups

- **Current setup.** The original tile files are in Git (`game-map/public`, 220MB). The only copy of the source data is on the Mac mini (`game-map/.terrain-cache`, 5.47GiB). The original business data was never archived, so that version cannot be downloaded again.
- **Starting with Seoul.** Store map artifacts in an R2 bucket and keep only the version manifest (names, hashes, and sizes) in Git. Retain 3 versions for rollbacks.
- **Second copy of the source data.** Store it in a private R2 bucket (GB-month $0.015, with the free 10GB shared with the map bucket) or on an external drive. Gwangju 5.47GiB + Seoul (no source size estimate yet, so measure it at download time). Continue recording hashes in the build records (`game-map/geodata/builds.json`, `tiles.json`).
- Keep the source data and build directories outside `log-*` and `runs`, which the archiving tool deletes (237 OSM extracts were deleted on 2026-12-06).

## 5. Plan

While production is paused, work only in the test bucket and locally. Switch production over when it reopens.

| Step | Work | Acceptance criteria | Owners |
| --- | --- | --- | --- |
| 0 | User decisions below | Decisions recorded | User and coordinator |
| 1. Map delivery architecture (Gwangju first) | One file per layer, a version manifest, a separate base URL for map data, upload and cleanup scripts, cache rules, security policy, and CORS. First update the statement “Map data is served from the same Vercel static deployment as the app” in PRD LQ-05 and LQ-06 and in the infrastructure canonical spec | Requests when panning across 556 tiles drop from 5,352 → 4,700 or fewer, transfer stays at or below 30.4MiB, the second request for the same layer hits the cache, responses include `immutable`, 0 map errors, app deployment at or below 50MB | server, graphics |
| 2. Multi-city architecture | Migrate the city and region tables. Add per-city paths for the grid, tile manifest, distant terrain, and neighborhood names. Prefix region IDs with the city, replace place name keys with place IDs, add city to MCP course search, and update chat instructions | Gwangju screens and API responses match their pre-change behavior (compare responses). A test city with 2 tiles opens without fetching any Gwangju tiles. The MCP course list shows the city | server, product, graphics, cms |
| 3. Seoul sample build (after receiving the source data) | Read NDJSON in chunks, use an OSM regional extract, and add Copernicus N37 E126. Build the 20 densest tiles and 20 typical tiles | Peak memory per worker at or below 3,000MB, maximum layer size at or below 3,000,000 bytes, and the Section 2 table recalculated from tile sizes | graphics |
| 4. Full Seoul build | Use the Mac mini with 1~2 workers. Wait while a deployment lock is active | 0 failed tiles, 0 increase in swap usage, and total size within ±25% of the Step 3 estimate | graphics |
| 5. Measure the Seoul version | Upload the test version to R2 and use the same measurement tool to measure the first 3D load, panning, and one course. Measure data transfer and frame timing on physical iPhone and Galaxy devices | Initial distant terrain transfer at or below 2MiB (Gwangju 1.85MiB), initial 3D load at or below 6MiB, and Mac p95 stays at 16.7ms | graphics, server |
| 6. Costs after launch | First-month Vercel usage and R2 request count | Within the Section 2 maximums | server |

### Decisions for the User

| Decision | Options and impact |
| --- | --- |
| Where to host map data | **Keep Vercel:** No additional account. If flat-rate CDN pricing applies, costs stay the same ($49, $218, $1,329). At 514~1,207MB, the app deployment reaches or exceeds the Pro 1GB limit. If the deployment does not qualify for flat-rate pricing, costs are $306 for 30,000 users and $2,916 for 300,000 users. **Move map data to R2 (recommended):** $29, $138, $1,129. Requires a Cloudflare account, a domain, and the Step 1 code changes. PRD LQ-06 specifies Vercel and Neon for the initial launch, so it also needs updating |
| Domain | An R2 custom domain requires a free Cloudflare zone (with nameservers moved to Cloudflare). The only current address is on `vercel.app`. Decide whether to buy a domain and what name to use |
| Whether to allow cloud builds | Allowing cloud builds requires changing ADR-001 and costs at least $47.28 per run (EC2 Mac). The Seoul build can run on the Mac mini in an estimated 82 minutes, or about 2 hours 40 minutes with 1 worker |
| Seoul coverage | Cover all 25 districts (about 780 tiles) or a subset. Tile count, build time, and deployment size scale with coverage |

## New Requirements for Seoul

1. Public map data storage (a Cloudflare R2 bucket), a dedicated map URL, and a production domain for that URL (with Cloudflare nameservers)
2. Code to separate the map data base URL from the script URL, a version manifest, and upload and cleanup scripts
3. One file per layer (remove the `.gz` copies) and corresponding map loading code
4. Database changes for the city and region tables, plus per-city grids, tile manifests, distant terrain, and neighborhood names
5. A distant terrain extent of at least 45km and smaller building boxes (5.5MB for 610,000 buildings)
6. Chunked NDJSON reads for buildings and businesses during the build, an OSM regional extract, and Copernicus N37 E126
7. A second copy of the source data (in a private R2 bucket or on an external drive)
8. Seoul files split by district to fit the CMS source file limit of 1MB, or an adjustment to that limit
9. A city field in MCP course search, updated chat instructions, and city names in UI text

## Unverified items

- Actual size and density of the Seoul tiles and memory usage during the build · graphics · during the phase 3 sample build
- Building count and source file size for the Seoul Integrated GIS Building Information file (610,000 buildings is the figure from the 2020 building statistics) · graphics · when obtaining the source data
- Row count for the Seoul commercial establishment data · graphics · when obtaining the source data
- Whether objects uploaded to R2 with `Content-Encoding: gzip` are served through the custom domain with only one layer of compression (double compression reported in 2022, fix recorded on 2024-08-21) · server · with `curl` against the phase 1 test bucket
- Whether flat-rate CDN is enabled for this team and whether it covers map data · server · when opening the Vercel billing page
- How many additional bytes the candidate source table takes up when it grows to a single 1MB file · server · by loading it once into the local database
- Whether the Seoul OSM tiles exceed 50,000 nodes · graphics · in the phase 3 sample
- Domain registration fee · coordinator · when choosing the domain

## Sources

All sources were accessed on 2026-12-07. Dates in parentheses are the dates the documents were updated.

- Repository: [Measured Gwangju map data, database, and traffic](../../../../../../Git/ProjectGameDev-Hub/LocationQuest/records/GWANGJU-DATA-TRAFFIC-20261207.md), [Hosting cost review](../../../../../../Git/ProjectGameDev-Hub/LocationQuest/records/HOSTING-COST-REVIEW-20261207.md), [Infrastructure canonical spec](../../../../../../Git/ProjectGameDev-Hub/LocationQuest/INFRASTRUCTURE-MIGRATION-CANON.md), [Terrain data canonical spec](../../../../../../Git/ProjectGameDev-Hub/LocationQuest/design/TERRAIN-DATA-CANON.md), [ADR-001](../../../../../../Git/ProjectGameDev-Hub/LocationQuest/ADR-001-MACOS-NATIVE.md), [Verification record](../../../../../../Git/ProjectGameDev-Hub/LocationQuest/evidence/verification.md)
- Vercel: [Limits](https://vercel.com/docs/limits) (2026-09-16), [Flat-rate CDN](https://vercel.com/docs/pricing/flat-rate-cdn) (2026-09-14)
- Cloudflare: [R2 public buckets](https://developers.cloudflare.com/r2/buckets/public-buckets/) (2026-12-06), [R2 caching](https://developers.cloudflare.com/cache/interaction-cloudflare-products/r2/) (2026-05-07), [Compression](https://developers.cloudflare.com/speed/optimization/content/compression/) (2026-11-25), [Partial setup](https://developers.cloudflare.com/dns/zone-setups/partial-setup/) (2026-10-15), [R2 release notes](https://developers.cloudflare.com/r2/platform/release-notes/), [R2 pricing](https://developers.cloudflare.com/r2/pricing/)
- AWS: [EC2 Mac](https://aws.amazon.com/ec2/instance-types/mac/), [Dedicated Host pricing](https://aws.amazon.com/ec2/dedicated-hosts/pricing)(24-hour minimum for Mac), hourly rates from [Vantage](https://instances.vantage.sh/aws/ec2/mac-m4pro.metal) and [RunsOn](https://go.runs-on.com/instances/ec2/mac-m4pro)
- OpenStreetMap: [API 0.6](https://wiki.openstreetmap.org/wiki/API_v0.6)
- GitHub: [Large files](https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github)
- Statistics: [Seoul land statistics by cadastral category](https://news.seoul.go.kr/citybuild/archives/29271), [Newsis, 2020-08-01, 610,000 buildings in Seoul](https://mobile.newsis.com/view/NISX20200801_0001115299), [Ministry of Land, Infrastructure and Transport 2025 building statistics (posted by KDI)](https://eiec.kdi.re.kr/policy/materialView.do?num=287574)

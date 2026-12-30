# Hosting Cost Review: Vercel and Neon Measurements and Cloudflare Migration

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/HOSTING-COST-REVIEW-20261207.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-07 · [LocationQuest PRD](../PRD.en.md) · Current rules: [Infrastructure and Migration Canonical Spec](../INFRASTRUCTURE-MIGRATION-CANON.en.md)

1. **Only the static site and 3D map assets can be hosted entirely for free.** The build produces 9,503 files, and the largest is 2.03MiB, within Cloudflare’s free limits (20,000 files, 25MiB per file). Server requests average 136ms of CPU time, exceeding the Workers free tier’s 10ms limit. Development traffic alone used 11.06 compute hours on Neon over 26.3 hours. The lowest server cost is $5 per month for paid Workers plus Neon Launch.
2. **Savings recalculated using measured usage.** With 30,000 participants per month, the cost goes from $218 today → $138 (37% savings) if only static files and 3D assets move → $52 (76%) if the entire web app moves. With 300,000 participants, it goes from $1,329 → $1,129 (15%) → $351 (74%) ([3. Monthly Cost by Scenario](#using-measured-values)). The 3D maps generate about 300 static requests per participant per month, so moving just the static files and 3D assets drops Vercel’s flat-rate CDN plan by one tier. These figures replace “B savings: 0%” in the pricing research.
3. **Migration blockers.** Photo processing with sharp (3 places), fetching external URLs while pinning the connection to a verified IP address (2 places, and Workers’ `node:https` does not accept `lookup`), the Node proxy (experimental support in OpenNext), `after()` and `unstable_cache`, Vercel Blob, hourly jobs, 3 decisions based on Vercel environment variables, and static file headers (`_headers` in place of `next.config`).

The demo will stay on Vercel and Neon. This record evaluates hosting options for commercial operation. Production usage was measured on 2026-12-07 using read-only access.

## Can Next.js Run on Cloudflare?

Yes. Next.js 16 apps run on Cloudflare Workers. There are two options.

- **vinext.** Cloudflare recommends this option by default. It reimplements the Next.js API on top of Vite and is currently in beta.
- **OpenNext adapter** (`@opennextjs/cloudflare`). The adapter documentation lists support for all versions of Next.js 16.

Some features this app uses pose migration blockers even though Next.js itself runs on Workers.

| Blocker | Where the App Uses It | Status | Migration Option |
| --- | --- | --- | --- |
| ① Node.js runtime proxy | [`src/proxy.ts`](../../src/proxy.ts) selects the visitor’s initial screen and applies the page security policy | OpenNext offers experimental support starting with adapter 1.20.3, according to the adapter documentation. Cloudflare’s OpenNext guide (updated 2026-10-12) still lists it as unsupported. vinext passes the Node.js proxy test in its compatibility matrix, and `vinext check` recognized this file. | Use vinext or verify OpenNext’s experimental support in a test deployment |
| ② sharp | Photo previews (360px WebP), photo inspection (1200px JPEG, 16×16 color statistics), and previews for on-site location verification | sharp uses a native image library (libvips) and cannot run on Workers. It brings the photo submission function to 29.7MiB. | Use a WebAssembly image library or Cloudflare Images, or resize in the browser before upload |
| ③ `after()`, `unstable_cache` | Start photo inspection after submission and cache visitor lookups (30 minutes, tag `visitors`) | In vinext, `after()` fails 3 of 8 deployment tests, and `unstable_cache` has no tests. OpenNext supports `after()`. Caching and tag invalidation require configuring an R2 cache, a Durable Object queue, and a tag cache backed by D1 or Durable Objects. | Use `waitUntil` and a KV or R2 cache |
| ④ Login password verification | scrypt(N=32,768, r=8, p=2) | Each verification uses 83ms of CPU time and 32MiB of memory. It fails on the Workers free tier (10ms of CPU time per request). | Use paid Workers (30 seconds of CPU time per request by default) |
| ⑤ Fetching external URLs | [`photo-fetch.ts`](../../src/features/quest-mcp/server/photo-fetch.ts), [`client-metadata.ts`](../../src/features/quest-mcp/server/client-metadata.ts) | The code passes `lookup` to `node:https` requests to pin connections to a verified public IP address. Workers does not accept this option, according to Cloudflare’s documentation. A direct migration would lose IP pinning. | Rewrite the code to resolve the hostname and verify the IP before calling `fetch`, and decide how to protect against DNS responses changing between those steps |

**Measured `vinext check` results.** On 2026-12-07, we ran vinext 1.4.7 on a temporary copy of the same source as production (main), with the code and configuration unchanged.

- The result was “100% compatible (18 supported, 0 partial, 0 issues)”.
- It reported support for 6/6 imports and 4/4 `next.config` options (rewrites, headers, env, poweredByHeader). zod was the only library listed, with 1/1 supported.
- It recognized 49 pages, 4 layouts, 92 route handlers, and `src/proxy.ts` (Next.js 16).
- The check looks only at file structure and Next.js import names. It did not check pg, sharp, Vercel Blob, the MCP SDK, or `node:https` options. It does not execute routes. The server team will verify runtime behavior in a test deployment on Workers after the migration decision.

## 1. Measurements: Current Production Resources

We measured usage between 07:00 and 08:00 Korea time on 2026-12-07. We queried the production database using read-only transactions and left the production configuration unchanged.

### Deployment Artifacts

We rebuilt the same source as production (main) with `npm run build` in a temporary directory. Vercel runs the same command during deployment.

| Group | File Count | Size |
| --- | ---: | ---: |
| Static app files (scripts, styles, icons, social sharing images) | 66 | 3.37MiB |
| 3D maps | 8,505 | 260.86MiB |
| · Map tiles | 7,786 | 137.08MiB |
| · Region data | 435 | 76.42MiB |
| · Rings around neighboring regions | 189 | 33.22MiB |
| · Distant terrain | 4 | 2.07MiB |
| · Map app scripts, textures, and bridge models | 91 | 12.07MiB |
| Location images | 247 | 9.02MiB |
| 2D maps | 685 | 6.26MiB |
| **Total** | **9,503** | **279.51MiB** |

- Of the 3D map files, 4,199 (49.3MiB) are gzip copies of the same data. The map app requests `.gz` first and fetches the original only if the browser lacks `DecompressionStream`.
- The largest file is a bridge model (2,130,812 bytes, 2.03MiB). The largest map data file is the street layer for the Yangbeol region (1,801,506 bytes, 1.72MiB).
- Server functions include 140 routes (pages and APIs) that run on each request, plus one proxy.
  - Vercel’s deployment details show 22.55MB per function.
  - The per-route bundles are 4.0MiB for the home page, 3.6MiB for MCP, and 4.1MiB for web chat.
  - The photo submission bundle is 29.7MiB. It includes 17.5MiB of libvips and an 8.4MiB WebAssembly version used by sharp (measured from a Mac build).
- The Vercel CLI uploads 6,286 source files, according to the deployment file list. `.vercelignore` excludes the built map assets, and Vercel generates them during the build.

### Data Downloaded per Page Load

We opened the production URL in headless Chrome on a Mac mini with a 390×844 viewport and a device scale factor of 3. The figures cover the first 20~30 seconds after opening each page with an empty cache.

| Page | Requests | Transfer | Breakdown |
| --- | ---: | ---: | --- |
| 3D map, Gyeongan region | 84 | 4.24MiB | Distant terrain 1.85MiB (4 files), tiles 1.26MiB (44 files), map app 1.03MiB (27 files), region data 0.10MiB (3 files) |
| 3D map, Gonjiam region | 102 | 3.78MiB | Distant terrain 1.85MiB, tiles 0.78MiB (61 files), map app 1.03MiB (28 files), region data 0.13MiB |
| Home page | 24 | 0.33MiB | App scripts 0.18MiB (11 files), 2D map images |
| Course page | 17 | 0.21MiB | App scripts 0.17MiB, 2D map 0.03MiB |

The distant terrain (1.85MiB) and map app (1.03MiB) have content hashes in their filenames, so phones cache them for 1 year. Starting with the second region, the app downloads only tiles and region data (0.9~1.4MiB, 47~64 requests).

### Vercel Usage

We read 3 days of Vercel Observability metrics from 2026-12-04 (the project creation date) to midnight UTC at the start of 2026-12-07. This covers the project’s entire lifetime at the time of measurement.

| Metric | Value |
| --- | --- |
| Requests | 26,822 total, with 23,143 static requests, 3,545 function requests, and 91 prerendered page requests |
| Outbound transfer | 643.4MiB, including 514.9MiB (80%) for 3D maps, 101.0MiB for app scripts, 9.2MiB for 2D maps, and 4.4MiB for location images |
| Transfer by client | Automated page checks (headless Chrome) 452MiB (70%), iPhone 116.6MiB, Mac 44.6MiB. Includes 4 measurements from this review. |
| Cache | 17,556 hits and 8,662 misses |
| Function executions | 3,574 executions. Total CPU time was 482.7 seconds, memory usage was 0.616GB-hours, and transfer through functions was 15.4MB. |
| Proxy executions | 1,955 executions, with median CPU time of 10ms and mean CPU time of 15.6ms |
| Function CPU time per request | Median 30ms, 90th percentile 518ms, mean 136ms |
| Execution time per request | Median 31ms, 90th percentile 916ms, mean 304ms |
| Memory | 2,048MB allocated, median peak usage 230MB |
| Function response size | Mean 4.3KB |
| Peak daily requests | 22,556 on 2026-12-06 |

Among routes, the home page for signed-in participants uses the most CPU time.

| Route | Executions | Median CPU Time | Median Execution Time |
| --- | ---: | ---: | ---: |
| Home page `/` | 548 | 540ms | 855ms |
| Course page | 596 | 30ms | 31ms |
| My Info API (name, next mission, location) | 945 | 10ms | 8~22ms |
| MCP | 194 | 20ms | 28ms |
| Health check | 138 | 150ms | 295ms |
| Web chat | 97 | 60ms | 309ms |
| Hourly photo job | 68 | 270ms | 1.3 seconds |

- **Billing.** LocationQuest accounted for $3.56 of Vercel usage during 2026-12-01~07. Build CPU cost $3.47, Observability $0.04, function CPU $0.03, and memory $0.01. The actual charge was $0 because Pro usage credits covered it. The team shares the Pro base fee with its other projects, and LocationQuest’s share for this period was $4.56.
- **Deployments.** There were 225 production deployments over 3 days (75, 56, and 94 per day). The median build time was 34 seconds, and the maximum was 53 seconds.

### DB

| Item | Value |
| --- | --- |
| Size | 17MB. 11 accounts, 35 missions, 33 photo submissions, and 1 stored photo file. The largest table is place submissions (664kB). |
| Plan and region | Neon Launch, Singapore |
| Compute usage | 11.06 hours (the Compute field in Vercel storage details, measured in hours, as of 2026-12-06 21:58 UTC). This was 26.3 hours after the DB was created at 2026-12-05 19:38 UTC. During that period, there were 225 deployments with migrations, plus checks, hourly jobs, and status checks. |
| Wake-up frequency | At the time of inspection, the DB compute node had started at 07:17:50, when the hourly job also ran. The hourly job wakes the sleeping DB every hour. |

### Photo storage and scheduled jobs

- **Photo storage.** The private Vercel Blob store is in Singapore. It holds 2 files totaling 238.78KB.
- **Scheduled jobs.** The photo job runs at minute 17 of each hour. The function ran 21, 24, and 23 times on the respective days. Since the current DB was created, 27 job runs have been recorded, all successful. Each run took 0.1 seconds on average and processed 0 photos.

## 2. Assumptions and measurements

We recalculated the costs by replacing the pricing study assumptions that differed from the measurements. The [original assumptions](#pricing-study-assumptions) lists the assumptions we kept (three monthly participant counts, 8 photos per participant per month × 0.5MB, 6 months of retention, projected DB size, AI chat usage, and 100 server requests per participant per month).

| Item | Pricing study assumption | Measurement | Value used in the recalculation |
| --- | --- | --- | --- |
| Static requests per participant per month | 150 requests | 84 requests for the first 3D map load, 47~64 for another region, 17~24 for app screens | **300 requests**: 1 initial 3D map load (84 requests), 3 other region loads (58 requests each), and 40 requests from app screens |
| Static data transferred per participant per month | 15MB | 3.78~4.24MiB for the first 3D map load, 0.9~1.4MiB for another region | **8MB** |
| CPU time per server request | 10ms | 136ms average (30ms median) | **136ms**. Cost scales with total CPU time, so we used the average. |
| Execution time per server request | 0.3 seconds | 0.304 seconds on average | 0.304 seconds |
| Server response size | 30KB | 4.3KB on average | **4.3KB** |
| Function memory | 2GB | 2,048MB | Unchanged |
| Hourly job | 720 runs per month | 21~24 runs per day | Unchanged. We used 270ms of CPU time and 1.3 seconds of execution time. |
| Neon at 3,000 participants | Free to Launch ($0~9.08) | 11.06 hours out of 26.3 hours under development load alone | **Launch $9.08**. We dropped the free tier from the estimate. |
| Deployment files | About 5,900 files, largest chunk 1.43MB | 9,503 files, largest file 2.03MiB | Used to check deployment limits |

- The static request estimate applies the measured request counts to the pricing study assumption that each participant opens the 3D map 4 times per month. We did not measure how often participants actually open it.
- We measured the 136ms of CPU time on Vercel's Node.js runtime. We used the same value to calculate Workers costs. We did not measure it on Workers.
- Neon does not specify whether the 11.06 hours represent CU-hours or the time the compute node was awake. If it is CU-hours, usage is about 300 CU-hours per month (about $33 on Launch). If it is time awake at 0.25 CU, usage is about 77 CU-hours (77% of the free allowance of 100). In either case, adding the load from 3,000 participants exceeds the free allowance.

## 3. Monthly costs by scenario

### Using measured values

Amounts are in US dollars before tax. Percentages in parentheses show savings compared with the current setup (A).

| Monthly participants | A. Current setup | B. Static assets and 3D only on Cloudflare | C. Entire web app on Cloudflare + Neon | D. Everything on Cloudflare (D1) |
| --- | ---: | ---: | ---: | ---: |
| 3,000 participants | $49 | $29 (41%) | $15 (69%) | $6 (87%) |
| 30,000 participants | $218 | $138 (37%) | $52 (76%) | $25 (89%) |
| 300,000 participants | $1,329 | $1,129 (15%) | $351 (74%) | $253 (81%, DB partitioning required) |

In A (the current setup), the flat-rate CDN tier is the largest cost at 3,000~30,000 participants. At 300,000 participants, data transfer through functions is the largest cost.

| Item | 3,000 participants | 30,000 participants | 300,000 participants |
| --- | ---: | ---: | ---: |
| Pro base fee | $20 | $20 | $20 |
| Flat-rate CDN tier | $20 (1.2 million requests) | $100 (12 million requests) | $300 (120 million requests) |
| Functions (invocations, CPU, memory) | $2.82 | $28.02 | $280.09 |
| Data transfer through functions (photo uploads + responses) | $3.59 | $35.88 | $358.83 |
| Blob photo storage, operations, and read transfer | $2.58 | $25.75 | $257.52 |
| Credits applied | −$8.99 | −$20 | −$20 |
| **Vercel total** | **$40.00** | **$189.66** | **$1,196.44** |
| Neon | $9.08 | $27.92 | $132.98 |
| **Total** | **$49** | **$218** | **$1,329** |

- **B.** Vercel still serves 40 static app requests and 100 server requests per participant, for a total of 140. At 3,000 participants, 420,000 requests fall within the included tier ($0). At 30,000 participants, 4.2 million requests fall in the $20 tier. At 300,000 participants, 42 million requests fall in the $100 tier. Cloudflare serves the 3D assets for free. Vercel costs $20 at 3,000 participants, $109.66 at 30,000, and $996.44 at 300,000.
- **C.** Workers Paid costs $5.32 at 3,000 participants, $13.52 at 30,000, and $101.63 at 300,000. We used 136ms of CPU time per server request and 200ms of CPU time to process each photo (the pricing study assumption). R2 photo storage and Neon costs use the pricing study values.
- **D.** Workers costs the same as in C, and D1 costs $0, $0.75, and $34.50.
- We excluded flat-rate CDN tier fees and Neon charges from the Pro usage credit calculation, as in the pricing study.
- The pricing study formulas reproduce the pricing study table (below) when given the original assumptions. We substituted only the measured values above.

### Original assumptions (pricing study)

| Monthly participants | A. Current setup | B. Static assets and 3D only on Cloudflare | C. Entire web app on Cloudflare + Neon | D. Everything on Cloudflare (D1) |
| --- | ---: | ---: | ---: | ---: |
| 3,000 participants | $20~29 | $20~29 (0%) | $6~15 (48~70%) | $6 (70~79%) |
| 30,000 participants | $142 | $142 (0%) | $45 (68%) | $17 (88%) |
| 300,000 participants | $1,369 | $1,169 (15%) | $276 (80%) | $177 (87%, DB partitioning required) |

The estimates changed for three reasons.

- Static requests rose from 150 to 300 per participant, moving A's flat-rate CDN tier from $0→$20 at 3,000 participants and from $20→$100 at 30,000 participants.
- CPU time rose from 10ms to 136ms, increasing function costs in A and Workers costs in C and D.
- Response size fell from 30KB to 4.3KB, reducing the cost of data transfer through functions in A and B.

### Pricing study assumptions

| Item | Value | Basis |
| --- | --- | --- |
| Monthly participants | 3,000 / 30,000 / 300,000 participants | Three participant counts for comparison |
| Static assets transferred per participant per month | 15MB, 150 requests (13MB and 120 requests for 3D maps, place images, and 2D maps, plus 2MB and 30 requests for app scripts) | We assumed about 3~4 loads based on measurements of 2.0~2.9MB for a single 3D region load (11 regions) and up to 3.73MB for the tiled map. We estimated the request count without measuring it. |
| Server requests (page rendering and API) | 100 per participant per month, 30KB average response, 10ms CPU time per request, 0.3 seconds execution time per request | Measurements in the canonical spec: 13 requests for one pass through the measured route, 6.4~8.5ms of CPU time for participant screens, and 70~100KB of HTML. We modeled one course with 8 locations at 5 requests per mission. |
| Photos | 8 photos per participant per month × 0.5MB = 4MB | Photos are JPEGs with a long edge of 1280px and a maximum size of 4MiB. The load test photo was 0.29MB. |
| Photo retention | 6 months of accumulated storage (72GB at 3,000 participants, 720GB at 30,000, 7.2TB at 300,000) | The app does not automatically delete submitted photos (privacy canonical spec). We assumed 6 months for comparison. |
| DB size | About 3.5KB per mission, accumulated over 6 months (0.5GB / 5GB / 50GB) | Measurements in the canonical spec (1,000 participants and 8,000 missions) |
| AI chat | 10% of participants use it 3 times per month for 20 seconds each | Assumption. We excluded AI model charges because they are the same in all scenarios. |
| Hourly scheduled job | 720 runs per month | Current schedule (minute 17 of every hour) |
| Region | Server functions in Singapore, Seoul CDN for visitors in Korea | Current configuration |
| Neon compute usage | 3,000 participants: 0.25 CU for 10 hours per day (about 84 CU-hours) / 30,000 participants: 0.5 CU on average for 16 hours per day (about 245 CU-hours) / 300,000 participants: 1.5 CU on average for 24 hours (1,080 CU-hours) | Assumption |

The estimate excludes taxes, domain registration fees, AI model charges, additional developer seats (Vercel Pro includes 1 person who can deploy, with each additional person costing $20 per month), and Vercel build time. Pro build time starts at $0.0035 per CPU minute, and build costs scale with the number of deployments. During current development, builds cost $3.47 over 3 days.

### Scenario notes (pricing study)

- **What drives up costs in A.** Photos travel from the browser through a server function to Blob, so the photo bytes count as data transfer through the function. The Blob documentation states that direct browser uploads to Blob (Client Uploads) incur no upload transfer charges.
- **Flat-rate CDN eligibility.** Vercel says it excludes “large-scale delivery where media and file delivery account for most of the bandwidth” from flat-rate CDN pricing. 3D assets make up most of the transfer volume, so if Vercel determines that the app is ineligible, usage-based pricing applies ($0.35 per GB in Seoul and $2.60 per 1 million requests). Under the original assumptions, A would cost $34~44 at 3,000 participants, $372 at 30,000, and $3,574 at 300,000. B would cost $226 at 30,000 participants and $2,115 at 300,000.
- **Why Hobby (free) is unavailable.** Section 4 of Vercel's terms limits Hobby to personal, non-commercial use. Hobby also rejects deployments with scheduled jobs that run more than once a day. The current job runs hourly.
- **Minimum cost for B.** The API stays on Vercel, so the Pro fee of $20 per month is the minimum.
- **Photo processing in C.** Cloudflare Images provides up to 5,000 previews per month for free, then charges $0.50 per 1,000. At 30,000 participants (240,000 photos), this adds about $118 per month.
- **Free tier limits for C and D.**
  - Workers Free allows 100,000 requests per day, and Hyperdrive Free allows 100,000 queries per day. One participant generates 49 DB statements on the measured route (13 requests), so if 1,000 participants each walk one course in a day, usage exceeds both limits.
  - R2's 10GB of free storage holds about 20,000 photos.
  - D1 Free allows 500MB per DB and 100,000 row writes per day.
- **D1 size limit.** Each DB can hold up to 10GB on the paid plan, and the limit cannot be increased. At 300,000 participants, data grows by about 8.4GB per month and exceeds the capacity of one DB within two months. The data therefore needs to be split across databases by program or time period.

## 4. What to change during migration

### Move the static web and 3D assets to Cloudflare static assets (same origin)

If the entire site moves to Workers, Workers serves the static files as static assets under the same limits as Pages. The map and app stay on the same origin, so the map asset URLs stay the same.

- **Limits.** There are 9,503 files, and the largest is 2.03MiB. All files fit within the free limits of 20,000 files and 25MiB per file. Each additional tile adds 2 files, the original and a gzip copy. Removing the 4,199 originals that have gzip copies would reduce the file count by that amount, but the map would fail to load in browsers without decompression support.
- **Headers.** The OpenNext docs say that `headers` in `next.config` does not apply to static files. Move the headers currently set by [`next.config.mjs`](../../next.config.mjs) to `public/_headers`.
  - The map page's Content Security Policy (CSP) and Permissions Policy.
  - A 1-year cache lifetime for files with content hashes.
  - HSTS, nosniff, and frame policies for all paths.
- **Cache rule syntax.** The current cache rule uses a regular expression to cache only hashed filenames (`<층>-<12자리>.json`) for 1 year. `_headers` accepts only path wildcards and supports up to 100 rules. Split the rules to keep fixed-name files in the same folders (58 `manifest.json` files, one per region, plus `far/ground.json` and textures) out of the 1-year cache.
- **`/game-map` URL.** Test whether the `/game-map` → `/game-map/index.html` rewrite (`afterFiles`) behaves the same with static assets.
- **Deployment method.** The site currently deploys 56~94 times a day. Pages allows 500 Git-integrated builds per month on the free plan. During the test deployment, the server owner should check whether building locally and uploading the output counts toward this limit.

### Move only the 3D assets to a different origin on R2 (configuration B)

- **Asset URLs.** The map app builds all asset URLs from a single Vite base path (`import.meta.env.BASE_URL`, build option `--base /game-map/`). This path is used for tile lists, region data, rings, and places in [`explorer.js`](https://github.com/gelb2/LocationQuest/blob/40cd8990d/game-map/src/mapped/explorer.js), bridge models in [`world-3d.js`](../../game-map/src/world-3d.js), textures in [`surfaces.js`](../../game-map/src/surfaces.js), and distant terrain, which receives the same base path. The same base path also sets the map app's script URLs. Moving only the assets to R2 requires changing the code to use a separate asset base URL. Moving the entire map page to R2 or another Pages project requires fewer code changes. The following two uses would then cross origins.
  - The map's call to `/api/me/places` ([`live-places.js`](../../game-map/src/mapped/live-places.js)).
  - The mobile check that opens the map in a same-origin frame.
- **Security policy.** Add the R2 origin to the map page's `connect-src 'self'` and `img-src 'self' data:` directives ([`next.config.mjs`](../../next.config.mjs)). If place images and 2D maps also move, add it to the app page's `img-src` directive ([`src/proxy.ts`](../../src/proxy.ts)).
- **CORS.** The bucket must allow GET requests from the website's origin.
- **Cache headers.** R2 has no `next.config`. Set `Cache-Control` on each object at upload time. Cache hashed files for 1 year and give `manifest.json` and `ground.json` short cache lifetimes. The default cache on an R2 custom domain covers only certain extensions, so add separate cache rules for `.json.gz` and `.bin`.
- **Separate build output.** Upload the output that `npm run build:map` writes to `public/game-map` to R2 and exclude it from the app deployment. Update the deployment script to upload hashed tiles before deploying the app.
- **gzip copies.** Serve `.gz` files as `application/gzip`, or set `Content-Encoding: gzip` so the browser decompresses them first. The map app checks the received bytes for a gzip header and handles both cases.

### Move server features to Workers

| What to change | Current setup | On Workers |
| --- | --- | --- |
| DB connection | `pg` 8.23.1, imported in 7 places. Each process has one connection pool | Hyperdrive supports `pg` 8.16.3 and later. Open a Hyperdrive connection per request. Neon is in Singapore, so place the Worker close to the DB |
| Photo storage | [`evidence-store.mjs`](../../src/shared/server/evidence-store.mjs) writes, reads, and deletes photos in a private Vercel Blob store. The local fallback uses the filesystem's `link()` | Use an R2 binding. Move the 2 existing photos and update their storage locations in the DB |
| Photo processing | sharp in 3 places | Use the approach in ② above |
| Work after the response | `after()` in the photo submission route | `waitUntil` (30 seconds after the response) or a queue |
| Shared query cache | `unstable_cache` and `revalidateTag` in [`visitor-query.ts`](../../src/shared/server/visitor-query.ts) | OpenNext uses an R2 cache, a Durable Object queue for time-based invalidation, and a D1 or Durable Object tag cache. vinext uses a response cache or KV |
| Proxy | `src/proxy.ts` runs on the Node.js runtime. It uses the Vercel deployment ID to set the visitor view version | Use ① above. Replace the deployment ID with the build ID |
| Fetching external URLs | `node:https` with `lookup` pins the request to the verified IP address, and `BlockList` from `node:net` blocks private addresses | Use ⑤ above. `node:dns` uses 1.1.1.1 DNS over HTTPS and lacks only `lookupService`. Each lookup counts as one subrequest |
| Scheduled jobs | `17 * * * *` in `vercel.json` calls `/api/jobs/evidence` with `CRON_SECRET` | Use a Cron Trigger. Add a scheduled handler to the Next.js Worker or use a small Worker that calls the same route with the secret |
| Vercel environment variables | [`auth.ts`](../../src/shared/server/auth.ts) disables local login when `VERCEL` is set (the primary check verifies the localhost address). [`provider.ts`](../../src/shared/server/provider.ts) hides draft terms when `VERCEL_ENV=production`. Photo job records use `VERCEL_GIT_COMMIT_SHA` as the deployment version | Cloudflare lacks the variables used in all three places. Leaving the code as is disables the first two safeguards. Define a separate variable to identify production and update the code to use it |
| CPU | 136ms on average per request, 540ms median for the first screen, 83ms for login | The free limit of 10ms is too low. The paid plan defaults to 30 seconds per request |
| Function size | 3.6~4.1MiB per route. Photo submission is 29.7MiB because of sharp | Workers allows up to 64MiB before compression (Cloudflare limits docs, updated 2026-11-25. The OpenNext docs still say 3/10MiB after compression). Measure the size of all routes bundled together in a test build |
| Request body | Vercel's 4.5MB limit led to a 4MiB cap on photos and a 4.5MB cap on MCP request bodies | The limit is 100MB for domains on Free or Pro. The app can keep its current caps |
| Other Node modules | `node:crypto` (30 places), `node:zlib`, `node:async_hooks`, `node:timers/promises`, and `node:path`. The license screen uses `node:fs` for reads only at build time | All are listed as supported under `nodejs_compat`. `child_process` and `worker_threads` are listed but do not work (the app uses neither) |
| Login memory | 32MiB per scrypt operation | Concurrent requests in the same Workers isolate share 128MB of memory. 4 simultaneous logins reach the limit |

## 5. Pricing and limits (pricing research)

Research date is 2026-12-07. Pricing and limits come only from each company's official pricing pages, documentation, and terms. Prices are in US dollars and exclude tax.

### Cloudflare Pages

| Item | Free | Paid (Pro/Business) |
| --- | --- | --- |
| Files per site | 20,000 | 100,000 |
| Size per file | 25MiB | 25MiB |
| Monthly builds | 500 builds, 1 concurrent build, 20 minutes per build | 5,000 / 20,000 builds |
| Custom domains per project | 100 | 250 / 500 |
| Bandwidth | The limits docs do not list a bandwidth limit. Static asset requests are free and unlimited (Functions pricing docs) | Same |
| `_headers` rules | 100 rules, 2,000 characters per line | Same |

- To use an apex domain (`example.com`), move the domain's nameservers to Cloudflare. For a subdomain (`map.example.com`), add a single CNAME record to the existing DNS.
- **Commercial use.**
  - No noncommercial-use restriction was found in Cloudflare's Self-Serve Subscription Agreement (updated 2025-09-12).
  - The CDN clause in the Service-Specific Terms (updated 2026-09-28) says customers without Enterprise must use a paid service such as the Developer Platform (Pages, R2, Workers, and others) to serve video and large files. Serving 3D assets from Pages or R2 complies with this clause.
  - The terms do not say whether Pages or R2 usage within the free allowance counts as a "paid service" under this clause.
  - Placing only Cloudflare CDN in front of Vercel and serving 3D files from its cache would violate this clause.
- **Next.js server features.** Cloudflare's Next.js guide for Pages directs apps with server rendering, Server Components, Route Handlers, or middleware to Workers with vinext. Deploy only static exports to Pages. Pages Functions uses the same pricing and limits as Workers.

### Workers (including Pages Functions)

| Item | Free | Paid ($5/month) |
| --- | --- | --- |
| Requests | 100,000 per day (resets at 00:00 UTC) | Includes 10 million per month, then $0.30 per million |
| CPU per request | 10ms | 30 seconds by default, up to 5 minutes. Includes 30 million ms per month, then $0.02 per million ms |
| Execution time (wall-clock) | HTTP requests have no limit while the connection stays open. Scheduled jobs have a 15-minute limit | Same |
| Memory | 128MB per isolate, shared by concurrent requests | Same |
| Worker size | 64MiB before compression, no limit after compression | Same |
| Subrequests per request | 50 | 10,000 |
| Scheduled jobs (Cron Triggers) | 5 per account | 1,000 per account |
| Static assets | 20,000 per version, 25MiB per file, free requests | 100,000 assets, 25MiB per file, free requests |
| Data transfer | — | No additional egress or bandwidth charges |
| Request body size | Depends on the domain's plan. Free and Pro: 100MB. Business: 200MB | Same |
| Work after the response (`waitUntil`) | Up to 30 seconds after the response | Same |

- Requests that exceed the daily free limit fail (static asset requests remain free). The paid plan costs $5 per account per month and includes usage across Workers, Pages Functions, KV, Hyperdrive, and Durable Objects.
- If you set a Workers spending limit, Cloudflare blocks new requests when spending reaches that amount. All Workers on the account stop at the same time.
- If you enable Workers Caching for static assets, requests served from cache also incur request charges. Leave it disabled for 3D asset paths.
- A Workers custom domain must be in a Cloudflare zone on the same account. You cannot create one for a hostname that already has a CNAME record. Test on the `workers.dev` address before migrating.
- Static assets return the full file (200) even for `Range` requests. This does not affect map assets or audio because the app loads them with `fetch`.

### R2

| Item | Free (monthly) | Paid (Standard) |
| --- | --- | --- |
| Storage | 10GB-month | $0.015 per GB-month |
| Class A operations (uploads and listings) | 1 million | $4.50 per million |
| Class B operations (downloads and metadata lookups) | 10 million | $0.36 per million |
| Outbound data transfer | Free | Free |
| Single object | 5TiB, with a 5GiB limit per upload | Same |

- R2 rounds usage up to the next billing increment (1,000,001 operations are billed as 2 million).
- The `r2.dev` address is rate-limited and intended for development. In production, connect a domain managed by Cloudflare to the bucket to use Cloudflare caching and WAF.
- Pages is a better fit for 3D assets than R2. Pages serves unlimited static requests for free, while R2 charges for each read from storage on a cache miss. The R2 docs give an example of 10 million reads per day costing $104.40 per month. Use R2 for files that exceed Pages limits and for participant photos.
- The Infrequent Access tier has no free allowance and charges $0.01 per GB retrieved, which makes it a poor fit for 3D assets.

### Vercel

| Item | Hobby | Pro |
| --- | --- | --- |
| Base price | $0, personal and non-commercial use only (Section 4 of the Terms, updated 2026-10-19) | $20/month (includes 1 deployment seat and $20 in usage credit), $20 per additional seat |
| CDN | 1 million requests, 100GB of transfer | Included flat-rate CDN tier: 1 million requests and 1TB of transfer. Higher tiers: $20 (10 million requests and 50TB), $100 (50 million requests), $300 (150 million requests) |
| CDN usage charges (when flat-rate pricing does not apply) | — | Seoul: $0.35 per GB transferred, $2.60 per million requests. Singapore: $0.16 per GB transferred, $2.60 for requests |
| Data transfer through functions | 10GB | $0.24 per GB in Seoul, $0.27 per GB in Singapore |
| Functions | 4 CPU hours, 360GB-hours of memory, 1 million invocations | Singapore: $0.16 per CPU hour, $0.0133 per GB-hour of memory, $0.60 per million invocations |
| Function execution time | 300 seconds | 300 seconds by default, up to 800 seconds |
| Request body | 4.5MB (20MiB for Node.js is in public beta) | Same |
| Blob | 1GB of storage, 2,000 uploads, 10,000 reads, 10GB of transfer. Exceeding the allowance disables Blob for 30 days | Singapore: $0.025 per GB-month of storage, $5.00 per million uploads, $0.40 per million reads, $0.053 per GB transferred |
| Scheduled jobs | Up to once per day, ±59 minutes | As often as once per minute |
| CLI deployment | 100MB of source files, 15,000 files | 1GB of source files, 15,000 files |

With Vercel-managed Neon, you choose a standard Neon plan (Free, Launch, or Scale), and the charges appear on the Vercel invoice. The team's production database is on Launch (1. Measurements).

### DB

| Item | Neon Free | Neon Launch | D1 Free | D1 Paid (included in Workers $5) | Supabase Free | Supabase Pro |
| --- | --- | --- | --- | --- | --- | --- |
| Base price | $0 | No minimum charge (usage only) | $0 | Included in Workers at $5/month | $0 | From $25/month |
| Storage | 1GB per project, 20GB per account | $0.35 per GB-month, no cap | 500MB per DB, 5GB per account | Includes 5GB, then $0.75 per GB-month, 10GB per DB | 500MB database, 1GB of file storage | 8GB of disk ($0.125 per GB), 100GB of file storage |
| Compute | 100 CU-hours per month, up to 2 CU | $0.106 per CU-hour, up to 16 CU | 5 million rows read and 100,000 rows written per day | Includes 25 billion rows read and 50 million rows written per month | Shared | $10 in compute credit (1 Micro instance) |
| Automatic suspension | Suspends after 5 minutes of inactivity, cannot be disabled | 5 minutes, can be disabled | — | — | Project pauses after 1 week of inactivity | No suspension |
| Data transfer | 5GB | Includes 500GB, then $0.09 per GB | — | No extra charge | 5GB (+5GB cached) | 250GB, then $0.09 per GB |
| When limits are exceeded | Suspends until the next month when CU-hours or transfer run out. Writes are blocked above 1GB | Charges increase | Queries fail for the rest of the day | Charges increase | Pauses | Charges increase |
| Compatibility with current code | Same database | Same database | Requires a rewrite for SQLite | Same | PostgreSQL, change the connection URL | Same |

- Keep the current DB through C. Neon charges 0 for compute while it is idle. Currently, the hourly job wakes the DB every hour (1. Measurements).
- **What needs rewriting for a move to D1.**
  - Rewrite all PostgreSQL migrations for SQLite.
  - D1 does not support separate runtime roles (the web account and the photo inspection account) or timeouts set on roles.
  - Workers reject `BEGIN` and `COMMIT`, so group multiple statements with `batch()`.
  - Each query is limited to 30 seconds, 50MB of results, and 100 bind parameters.

## 6. Unverified items

- The unit for Neon's 11.06 hours of compute (CU-hours or time spent awake) and the compute size · Owner: server · When to verify: when the coordinator opens the Neon console usage page.
- The number of static and server requests a real participant sends, and how often they open the 3D map · Owner: server · When to verify: in Vercel observability metrics after the first commercial event.
- Bundle size for a single Worker, a replacement for sharp, and whether the proxy, MCP SDK, and Anthropic SDK work · Owner: server · When to verify: with a test build and a test deployment to `workers.dev` once the migration decision is made.
- The cause of the 540ms median CPU time for the initial screen. Other participant screens take 10~30ms · Owner: server · When to verify: during the next performance work.
- Whether this team has flat-rate CDN enabled and whether the 3D assets qualify for it · Owner: server · When to verify: when the Vercel billing page is opened.
- Whether the $20 Pro usage credit applies to Neon (Marketplace) charges and flat-rate CDN tier fees: Vercel's docs do not say.
- Whether Pages and R2 usage within the free allowances qualifies as a "paid service" under Cloudflare's CDN clause: the terms do not say.

## 7. Sources

All sources were read on 2026-12-07. Dates in parentheses are the update dates listed in the documents.

**Measurements**

- Vercel observability metrics (`vercel metrics`), usage (`vercel usage`), deployment and file listings and storage information (read via the Vercel API), and Blob store listings.
- Read-only queries against the production DB for database size, table sizes, row counts, job records, and settings.
- Data transfer measured with headless Chrome against the production URL.
- Build from a temporary copy of the same source as production (main), plus `vinext check` (vinext 1.4.7).

**Cloudflare**

- Pages limits (2026-11-28): https://developers.cloudflare.com/pages/platform/limits/
- Pages Functions pricing (2026-12-03): https://developers.cloudflare.com/pages/functions/pricing/
- Pages custom domains (2026-11-28): https://developers.cloudflare.com/pages/configuration/custom-domains/
- Next.js guide for Pages (2026-08-25): https://developers.cloudflare.com/pages/framework-guides/nextjs/
- Workers pricing (2026-12-03): https://developers.cloudflare.com/workers/platform/pricing/
- Workers limits (2026-11-25): https://developers.cloudflare.com/workers/platform/limits/
- Workers static asset pricing and limitations (2026-11-12): https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/
- Workers Next.js guide (vinext) (2026-11-05): https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/
- Vercel → Workers migration guide for Next.js (2026-11-11): https://developers.cloudflare.com/workers/static-assets/migration-guides/vercel-to-workers/nextjs/
- Cloudflare's OpenNext guide (2026-10-12): https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/
- Workers Node.js compatibility: https://developers.cloudflare.com/workers/runtime-apis/nodejs/
- Workers `node:http` and `node:https`: https://developers.cloudflare.com/workers/runtime-apis/nodejs/http/
- Workers `node:dns`: https://developers.cloudflare.com/workers/runtime-apis/nodejs/dns/
- Workers `node:crypto` (2026-10-17): https://developers.cloudflare.com/workers/runtime-apis/nodejs/crypto/
- Connecting to Neon from Workers: https://developers.cloudflare.com/workers/databases/third-party-integrations/neon/
- Cron Triggers (2026-11-18): https://developers.cloudflare.com/workers/configuration/cron-triggers/
- Workers placement (2026-10-12): https://developers.cloudflare.com/workers/configuration/placement/
- Workers custom domains (2026-11-12): https://developers.cloudflare.com/workers/configuration/routing/custom-domains/
- R2 pricing (2026-10-30): https://developers.cloudflare.com/r2/pricing/
- R2 limits (2026-12-01): https://developers.cloudflare.com/r2/platform/limits/
- R2 public buckets (2026-12-06): https://developers.cloudflare.com/r2/buckets/public-buckets/
- D1 pricing (2026-10-30): https://developers.cloudflare.com/d1/platform/pricing/
- D1 limits (2026-11-30): https://developers.cloudflare.com/d1/platform/limits/
- D1 transactions (SQL statements): https://developers.cloudflare.com/d1/sql-api/sql-statements/
- Hyperdrive pricing (2026-06-18): https://developers.cloudflare.com/hyperdrive/platform/pricing/
- Hyperdrive limits (2026-11-27): https://developers.cloudflare.com/hyperdrive/platform/limits/
- How Hyperdrive works (2026-07-05): https://developers.cloudflare.com/hyperdrive/concepts/how-hyperdrive-works/
- Hyperdrive PostgreSQL drivers: https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/
- Images pricing (2026-10-19): https://developers.cloudflare.com/images/pricing/
- Self-Serve Terms (2025-09-12): https://www.cloudflare.com/terms/
- Service-Specific Terms, Application Services (CDN clause) (2026-09-28): https://www.cloudflare.com/service-specific-terms-application-services/
- Service-Specific Terms, Developer Platform (2026-09-28): https://www.cloudflare.com/service-specific-terms-developer-platform/
- vinext compatibility matrix (latest run 2026-12-06): https://vinext.dev/compatibility

**OpenNext**

- Cloudflare adapter (supported versions, features, and Node middleware): https://opennext.js.org/cloudflare
- Caching (static file headers, ISR, and tag cache): https://opennext.js.org/cloudflare/caching

**Vercel**

- Pricing overview (2026-09-14): https://vercel.com/docs/pricing
- Pro plan (2026-09-15): https://vercel.com/docs/plans/pro-plan
- Flat-rate CDN (2026-09-14): https://vercel.com/docs/pricing/flat-rate-cdn
- CDN pricing and usage (2026-09-14): https://vercel.com/docs/manage-cdn-usage
- Regional pricing (2026-09-14): https://vercel.com/docs/pricing/regional-pricing · Seoul https://vercel.com/docs/pricing/regional-pricing/icn1 · Singapore https://vercel.com/docs/pricing/regional-pricing/sin1
- Functions pricing (2026-06-16): https://vercel.com/docs/functions/usage-and-pricing
- Functions limits (2026-08-24): https://vercel.com/docs/functions/limitations
- Limits (2026-09-16): https://vercel.com/docs/limits
- Fair use guidelines (2026-11-12): https://vercel.com/docs/limits/fair-use-guidelines
- Hobby plan (2026-11-12): https://vercel.com/docs/plans/hobby
- Blob pricing (2026-09-23): https://vercel.com/docs/vercel-blob/usage-and-pricing
- Cron job pricing (2026-07-15): https://vercel.com/docs/cron-jobs/usage-and-pricing
- Terms of Service, Section 4, Hobby (2026-10-19): https://vercel.com/legal/terms
- Neon on the Marketplace: https://vercel.com/marketplace/neon

**Neon, Supabase, and Next.js**

- Neon plans (2026-12-01): https://neon.com/docs/introduction/plans
- Neon pricing table (2026-12-01): https://neon.com/pricing
- Vercel-managed Neon integration: https://neon.com/docs/guides/vercel-managed-integration
- Neon Terms of Service (2026-10-14): https://neon.com/terms-of-service
- Supabase pricing: https://supabase.com/pricing
- Next.js Proxy (`proxy.ts`) runtime: https://nextjs.org/docs/app/api-reference/file-conventions/proxy

**Project measurements (unofficial pricing)**

- 3D download size by region (assumptions for pricing research), concurrent participants, projected DB size, and photo sizes: [Infrastructure and Migration Canonical Spec](../INFRASTRUCTURE-MIGRATION-CANON.en.md) and verification record (measured 2026-12-05~06)
- scrypt CPU time: measured 5 times on 2026-12-07 on a Mac mini M4 Pro, using Node.js with the same arguments as the app

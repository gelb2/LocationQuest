# Production pause, remaining work, and restart plan

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/PAUSE-TODO-PLAN-20261207.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-07 · [LocationQuest PRD](../PRD.en.md) · Current rules: [Infrastructure and migration canonical spec](../INFRASTRUCTURE-MIGRATION-CANON.en.md) · [Action items](../AUDIT-BACKLOG.en.md)

On 2026-12-07, we took the production site offline at the user's request ("Take the server down right now. Make sure nobody can access it"). This document records how we took it offline, how to bring it back, what work we had identified by then, and what order to start it in once the user directs us to resume development.

## Current status

- **Reopened on 2026-12-11 (behind a password).** At the user's request ("Bring the server up, and once it's up, make people enter a password … before they can access this web page"), we unpaused the project and deployed password protection (migration 063). Pages redirect to the password screen, and API requests and map files return 401. Health checks, MCP, OAuth, and hourly scheduled jobs are exempt because they use their own authentication. Change the password on the admin settings screen. [Access password record](ACCESS-GATE-20261211.en.md)

The following is the record from the 2026-12-07 pause.

- **How we took it offline:** Paused the Vercel project (`POST /v1/projects/prj_ecro6ZJrPS8dnoOm6ZPJjbo79Hzk/pause`, 2026-12-07 08:5x KST).
- **Verification:** The home page, admin login, `/api/health`, `/mcp`, `/chat`, course pages, sign-up, 3D maps, and sharing images all return `503 DEPLOYMENT_PAUSED`. Hourly scheduled jobs also stop running.
- **Remaining resources:** We kept the production DB (Neon Launch, 17MB) and photo storage (Vercel Blob). With no connections, DB compute stays automatically suspended and only storage charges remain.
- **R2 map storage (from 2026-12-12):** The next time production goes offline, pause Vercel and disable the public development URL (r2.dev) for the `locationquest-maps` R2 bucket. [Cloudflare R2 map storage](../INFRASTRUCTURE-MIGRATION-CANON.en.md#cloudflare-r2-map-storage)
- **Reopening:** Run `vercel api /v1/projects/prj_ecro6ZJrPS8dnoOm6ZPJjbo79Hzk/unpause -X POST` from the repository directory and check that `/api/health` returns 200.
- **Alternate access checks (2026-12-07):**
  - Previous deployment URLs: The most recent deployment returns 503. The others redirect to Vercel login (protection scope `prod_deployment_urls_and_all_previews`). The team has 1 member, the owner. There are no protection bypass secrets, allowed IPs, or password exceptions.
  - Photos: Blob uses `access: 'private'`, so a token is required.
  - DB: The Neon Data API rejects unauthenticated requests with 401, and direct connections require a password.
  - Source code: The GitHub repository is private.
- **What pausing the server cannot block:**
  - Copies already held elsewhere: The sitemap (31 URLs) was public through 12-06, and Googlebot, KakaoTalk, and Slack fetched pages. Index entries, archived copies, and link previews on those companies' servers remain after Vercel is paused. To remove them, request removal from each company (use Search Console for Google).
  - Quotes and reports on sass.studio: A single access code opens them, and there is no limit on incorrect attempts.
- **Rules during the pause:** Do not run ship, release, or `vercel deploy`. The Vercel project has no GitHub auto-deploy integration, so merging into develop or main does not trigger a deployment. Documentation and code merges can continue.

## To do

### A. Completed fixes and work in progress (deploy after reopening)

| ID | Task | Status | Owner |
| --- | --- | --- | --- |
| A1 | When a drag started on a place marker (48px button) on the 3D map, the browser treated it as a page scroll and the map stopped moving (reported by the user in the Namhansanseong Temporary Palace region). Changed the marker to let drags pass through and select the place only on a short tap. | Commit `77ed5007`, merged into develop and main (#488·#489), pending deployment. Headless tests in Namhansanseong, Gyeongan, and Gonjiam recorded 0 missed drags. Galaxy tests recorded 0/13. This commit introduced no additional unit test failures. | graphics |
| A2 | The 100 places in the 13 courses added on 12-07 are missing from the 3D photo spot list (`game-map/src/mapped/shots.json`, 132 spots). The build record is also missing for the 13 regions split into terrain tiles during the same work. | Commit `d89b7421` (merged into develop and main, pending deployment) brings the list to 232 places and fixes the build record. Remaining work: 1 unit test (represent the 6 parks with open areas and name signs because they have no models, and keep only the main entrance for Chowol Station, removing the Gonjiam Station model), check pages for errors across all 100 new places (0 errors across 9 places), and update "93 spots" in GRAPHICS-RENDERING-CANON. | graphics |
| A3 | Combined measured map data load and download sizes for Gwangju with DB and production traffic measurements in one record. | Completed measurements for DB and traffic, 29 3D regions, browsing 556 3D tiles, 29 2D regions, and 1 course. The production pause left one measurement unavailable: opening all 29 2D regions in sequence during a single visit. See [Gwangju measurements](GWANGJU-DATA-TRAFFIC-20261207.en.md). | graphics·server |
| A4 | Measurements revealed two map defects. For 618 of the 3,892 3D tile layers, the gzip copy is larger than the original, so the map downloads the original after downloading the copy. The Sangnim-ri region takes 4.4~4.7 seconds to open in 3D for the first time (0.85~1.87 seconds for the other 28 regions). | Causes still unknown. [Gwangju measurements](GWANGJU-DATA-TRAFFIC-20261207.en.md) | graphics |
| A5 | Gwangju issues also found during the Seoul review: downloaded 556 tiles in one day through the OpenStreetMap editing API (which prohibits bulk downloads), missing OSM ODbL attribution on the license screen, 0 on-site checks for 232 places, the Eommi-ri walking stamp displays "Downtown", and the terrain data canonical spec contains an incorrect archive record for the 2026-09 version of the commercial property data. | Causes identified, fixes pending. [Seoul expansion assessment and plan](SEOUL-PLAN-20261207.en.md#findings-from-gwangju) | graphics · cms · product |

### B. Correct the report (quote amounts and line items stay the same)

These statements in the status report (on sass.studio, managed in the PriceReport session) differ from the code or production behavior. After deploying A2, add the photo spot count and send all corrections together to the PriceReport session.

| Location | Current wording | Facts |
| --- | --- | --- |
| 2-1·Section 3·Risks·Decision 7 | The database runs on the free plan, the free limit is 1GB, it stops until the next month if the limit is reached, the smallest paid plan costs about $19 per month, and a plan decision is pending. | The production DB has used Neon Launch since it was created on 2026-12-05 (usage-based pricing, no monthly minimum, $0.106 per compute hour, $0.35 per GB of storage per month). |
| Section 3 Database | Current size is 14MB, and photo checks ran successfully 18 times in 24 hours. | 17MB, with 24 successful runs in 24 hours. |
| Section 7 Service data recovery | A service DB restore demonstration and photo backup are pending. | Production backup restore verification passed on 12-06. Photo backup is still pending. |
| Section 1 Production permissions check | Verified permissions on 27 screens with 7 accounts. | The last recorded pass covered 6 accounts, 24 screens, and 34 APIs. |
| Section 3 Operations guide | 127 screenshots. | 132 screenshots. |
| Section 3 Sign-up | There are only three rejection cases. | Sign-up also rejects invalid nicknames (2~20 characters, limited to letters, digits, `_`, and `-`). |
| Section 3 Automatic approval and glossary | Photos taken within 15m of the photo spot are approved immediately. | Automatic approval requires a location error within 30m and a photo taken with the in-game camera. Reused files, unusually short travel times, coordinates that exactly match the photo spot, and single-color photos go to an operator for review. |
| Section 3 User AI integration and glossary | Focuses on finding courses and saving drafts. | Also supports joining courses, personal courses, accepting missions, and submitting photos (photos from AI apps go to an operator for review). Only registered accounts can connect (the server rejects other accounts too, #480). |
| Section 3 Operations screens | Describes the dashboard, place registration, courses, photo review, and reports. | Omits retake requests, timeouts, pending AI app photos, and new member counts, as well as direct registration, tip review, new version comparisons, on-site checks, manual authoring, rule suggestions, operator AI drafts, filters for AI app photos and photos with unverified locations, and per-program reports. |
| Section 4 Maps | 16 3D regions at 0.8~1.9 seconds, 2D at 0.65~2.4 seconds, the first completed 2D version for Gyeongancheon Stream, and where 2D is used. | 29 3D regions at 0.85~1.87 seconds (Sangnim-ri takes 4.4 seconds), 0.64 seconds for the initial 2D screen and 0.18 seconds for the course screen, 30 course maps and 29 2D regions publicly available, and 2D views also used on the mission and map screens. |
| Sections 1·3·4 | Scenes for 93 photo spots. | 232 spots after A2 is deployed (132 in the current list). |
| Section 6 Step 1 | First super admin login and entry of demo records. | Both are complete (1 record of an admin password being set, 5 demo participants). |
| Appendix A | Screen 10 (old sign-up flow), no screen 12. | Replace it with the current `/signup` screen and correct the numbering. |

### C. Items to verify

- Neon console: compute usage units (CU-hours), storage and data transfer usage, and the restore window setting.
- Photo backups (the service data recovery item in the risk table).
- Test the operator AI integration and connect ChatGPT using a real account.
- Check the demo phone (time to display the initial 3D view, memory usage, and location error) and run a two-person field test.

### D. User decisions

- Sinhyeon-dong walking route: 4 of the 6 stops are transit stops, exceeding the PRD limit of “no more than half may be transit stops.” ① Replace them with other verified locations ② Remove 2 transit stops ③ Make an exception for Sinhyeon-dong only.
- Photo retention: Keep photos for now. At 3,000 participants per month, photo storage grows by 5.9~12GB per month.
- Whether to move hosting: [Hosting Cost Technical Review](HOSTING-COST-REVIEW-20261207.en.md).
- Whether to expand into Seoul and what to cover: the 10 decisions in the [Seoul Expansion Assessment and Plan](SEOUL-PLAN-20261207.en.md#user-decisions).

### E. Candidates for future development

- Research monetization through billboards on the city map: Task handed over from Dusk Sortie (2026-12-10 user: “Pass along the billboard research I asked for to the LocationQuest session too. Include my original wording. They’re building a city map, so I think they can do the research more efficiently.”). Original task (12-09): “This is something I’ll look into later. One option is to put billboards on the map and sell ad space. That’s how Roblox and Minecraft do it. An Android developer at Alami suggested I consider it as a way to turn traffic into revenue.” Scope: in-game ad examples (such as Roblox Immersive Ads), requirements for web game ad networks, platform policies, privacy, rules for children, age ratings, how real building exteriors and digital billboard locations relate to place data, zero impact on the HUD or 60 fps, and whether this can work in Dusk Sortie. The user decides when to start. Research document: [Billboard Monetization Research](BILLBOARD-ADS-RESEARCH-20261210.en.md)
- Metamoa is the first candidate for a billboard provider, followed by TargetPick. Ad delivery and in-view visibility checks passed locally. Once the vendor approves the account, verify live ad creative delivery, reporting, and settlement. [Billboard Research](BILLBOARD-ADS-RESEARCH-20261210.en.md) · [Integration Review](BILLBOARD-ADS-ADAPTER-REVIEW-20261210.en.md) · [Local Verification](BILLBOARD-ADS-POC-20261210.en.md)
- Explore developing LocationQuest into a user-owned service that earns revenue from map billboards and serves users in South Korea. [Seoul Map Reassessment](SEOUL-REVIEW-20261210.en.md)
- Replace literal translations of graphics terms in the canonical specs with standard industry terminology: 2026-12-10 user instruction (“We’ll switch to standard industry terms later”). About 388 occurrences across 14 of 26 canonical specs (by string match, including 191 in `design/RENDERING-STRATEGY-CANON.md`). See the [Glossary](../GLOSSARY.en.md) and the industry terminology section (#500) of the technical documentation skill for term mappings.
- Convert the building files used by the build script to NDJSON, pool mesh buffers for fragments, simplify distant fragments, and cull individual instances: [Map Performance Techniques Review](MAP-PERFORMANCE-TECHNIQUES-REVIEW-20261207.en.md).
- Changes for the Cloudflare migration (scheduled jobs, `unstable_cache`, proxy, environment variable checks, and headers). Section G removes the photo feature, including its related components (sharp, Blob, and direct photo uploads): [Hosting Cost Technical Review](HOSTING-COST-REVIEW-20261207.en.md).
- Start the eight items listed as “Not Yet Built” in the estimate once the customer signs the contract. Keep the Android test build code and the search visibility code as the foundation for those items.

- Research target Sansa (sansatemple.com): Donations use Kakao Pay. Review the UI design when instructed. [Research Target Record](RESEARCH-TARGET-SANSA-20261211.en.md)
- Research target, a helicopter the player flies (Reddit feedback, 2026-12-26): Review Desert Strike and Cleared Hot when instructed. [Research Target Record](RESEARCH-TARGET-HELICOPTER-20261226.en.md)
- Alleys running through houses (2026-12-26): move lines to the 1:5,000 road surface and centrelines and remove the fixed-width band. Map data is unchanged so far. [Source data and fix plan](RESEARCH-TARGET-ALLEY-WIDTH-20261226.en.md)

### G. Remove photo records and photo verification

2026-12-10 user instruction: “Take photo records and verification by photo upload out of the canonical specs, and add a to-do to remove those features.” The only ways to complete a mission will be to pass the location arrival check (15m·30m accuracy) or to skip it. The Seoul plan and Cloudflare assessment already exclude photos from their scope.

- **Remove from the canonical specs.** Remove statements about taking and uploading photos, automated photo checks, operator photo review, photo retention, and photo deletion. String counts for “photo·capture·photo” on 2026-12-10: `INFRASTRUCTURE-MIGRATION-CANON.md` 65, `QUEST-SYSTEM-CANON.md` 52, `OPERATOR-GUIDE.md` 52, `OPERATOR-SECURITY-CANON.md` 38, `TIMED-QUEST-EVIDENCE-CANON.md` 37, `design/UI-CANON.md` 23, `PRD.md` 19, `WEB-ARCHITECTURE-CANON.md` 18, `USER-LLM-CANON.md` 18, `PRIVACY-CANON.md` 16, `QUEST-COURSE-CANON.md` 13, `PRIVACY-TERMS-DRAFT.md` 13, `FIELD-CHECK-GUIDE.md` 10, and 12 other canonical specs. In the graphics specs (`design/ASSET-BUILD-CANON.md`·`TERRAIN-DATA-CANON.md`·`GRAPHICS-RENDERING-CANON.md` and others), “photo” may refer to aerial imagery or reference photos, so remove only statements about the feature. Update the canonical specs in order of precedence, starting with the PRD.
- **Remove from the code.** Photo submission (`src/features/submit-evidence`), photo checks (`src/features/inspect-evidence`), operator photo review (`src/features/review-evidence`), photo deletion (`src/features/remove-photos`), photo previews for on-site place checks (`src/features/phone-check`), the evidence entity (`src/entities/evidence`), photo paths in the quest entity (`src/entities/quest`), MCP photo retrieval (`src/features/quest-mcp/server/photo-fetch.ts`), related APIs and admin pages (`src/app/api`, `src/app/admin`), the sharp dependency, and Vercel Blob photo storage. Add a database migration to drop the photo columns and tables. Keep the 21 existing migration files as history. Keep the Android test build code and the search visibility code (Section E).
- **Related reductions.** This clears the following Cloudflare migration blockers: 3 uses of sharp, `photo-fetch.ts`, `after()` for photo checks, and Blob. Photo storage and transfer costs drop to 0. [Hosting Cost Technical Review](HOSTING-COST-REVIEW-20261207.en.md)
- **Order.** Canonical specs → code and database migration → cleanup of existing photos (test data) in the production database and files in Blob. Finish before reopening the service.

### H. Service direction decisions (2026-12-12)

Original user wording: “The goal is to cover all of Seoul. Build and add one region at a time, like we did with Gwangju, and match or exceed Gwangju’s quality.” · “Remove all the gamification, login, and signup policies the original client requested. Keep only MCP. Replace all the buttons, text, icons, and similar elements with a modern design that avoids the retro look and AI slop.” · “By keeping only MCP, I mean we don’t accept signups. Users handle their own MCP login, and you get their information that way. Freeze courses, mission acceptance, photo submission, and personal courses for now. Only offer personal courses.”

- Build and add Seoul one region at a time, starting with Namsan. Match or exceed Gwangju’s quality. [Namsan Reference Material](RESEARCH-TARGET-NAMSAN-SUMMIT-20261212.en.md)
- Start installing billboards in Seoul (2026-12-12 user: “Ads will start in Seoul, not Gwangju”). Recalculate ad placements and redesign the integration around Seoul’s regions. [Billboard Integration Record](BILLBOARD-ADS-INTEGRATION-20261212.en.md)
- Purpose of the ad research (2026-12-12 user): “Dusk Sortie -- Add objects like its planes, airships, and bombers to LocationQuest too --> put ads on airships like Amazon in the US / have a plane tow a banner back and forth across the screen like aerial advertising planes in the US -- set a policy that ensures we meet the ad impression requirements.” · “I wanted to build out all of Seoul’s ground area because I thought the more places users can see or check, the more effective the ads would be. We can use existing billboards or add new billboard and digital display meshes by shaping them from several mesh pieces, texturing them, and placing them on the map.” Research record: BILLBOARD-ADS-AERIAL-20261212.md (the ads lead is drafting it).
- Disable web signup and participant login. Create participant accounts only through the MCP connection (OAuth). Keep admin login.
- Freeze courses, mission acceptance, and photo submission. Offer only personal courses through MCP.
- Replace all buttons, text, and icons with a modern design.

### F. Commands the user runs

- Command to set the password for all five demo accounts to 12345 (it writes directly to the database, so it works even while production is paused): `cd ~/Git/ProjectGameDev-Hub/LocationQuest && printf '12345\n12345\n' | vercel env run -e production -- node scripts/demo-data.mjs password --stdin`

## Restart sequence

1. When instructions arrive, first decide whether to reopen production. If you reopen it, unpause it, check `/api/health` and the initial screen, and enable deployment monitoring.
2. Split the work into parallel tracks.
   - graphics: Run the 1 remaining unit test for A2 and check the pages for the 100 new locations for errors → identify the cause of A4 → deploy A1, A2, and A4 to the reopened production environment → finish the remaining measurements for A3.
   - server: Combine the Neon check and photo backup from C with the database and traffic portions of A3 in a single record document.
   - product and CMS: Once the user decides on D, carry out that work (the Sinhyeon-dong course version and photo retention periods).
   - coordinator: After A2 is deployed, hand off B to the PriceReport session and verify that the change is live on sass.studio.
3. If the instruction is to continue development with production still paused, skip shipping, merge the branch into develop, and deploy all changes together when production reopens.

## Branches and worktrees

- On 2026-12-07, following the user's instruction ("Merge it into develop and main so there's no confusion"), we merged `feat/graphics-32` into develop and main and deleted the branch and worktree. Only develop and main remain.
- Create a new worktree from develop to continue the remaining A2 work.

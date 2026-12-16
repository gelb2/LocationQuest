# Minimum baseline (product)

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../records/briefing-20261209/baselines.md)

[Record](../../CANONICAL.en.md#document-tiers) · 2026-12-09 · [LocationQuest PRD](../../PRD.en.md) · [One-page technical briefing](summary.en.md)

2026-12-09 · Baseline commit develop `9f5c65e8`(12-09 13:39 KST) · Combines the PRD, the relevant canonical specs, and the baseline tables from Chapter 1 Section 4, Chapter 2 Section 7, Chapter 3 Section 5, and Chapter 4 · Figures follow the numeric ledger (LEDGER.md) · [PRD](../../PRD.en.md)

This answers the question “What is the minimum baseline?” from the original user request.

1. **Data.** Publish a location only when two different public sources point to the same place (8m for stops, 15m or a matching geometry for other locations). Record the SHA-256 hash and version of each source file. Do not store coordinates.
2. **Game rules.** The server uses the DB clock to set the deadline when the player accepts. Auto-approval requires a photo taken with the in-game camera and a location reading within 15m of the photo spot, with accuracy within 30m, and taken within 30 seconds before the photo. Mission issuance and review make 0 external LLM calls.
3. **Graphics.** Compare matching views against the Heavy Mech series for 2D and the original OPEN CRAB for 3D. The 3D target is 60 frames per second. The pass threshold on a physical phone is a p95 frame time of 25ms.
4. **Server.** Allow 1,000 participants sharing a single carrier IP address to join in succession without blocking them. The DB connection limit per server process is 4 for web traffic and 4 for photo checks.
5. **Current status.** Most checks run on a Mac with a disposable DB passed. Physical iPhone frame time and memory, field verification (0 of 232 locations), attribution (OSM ODbL), and the share of stops in Sinhyeon-dong are below target or unmeasured. Deployment checks have been off since the night of 12-06, so subsequent versions have had no regression testing.

**How the two frame-time thresholds relate.** 16.7ms is the frame time at 60 frames per second and the target when measuring on a Mac under simulated phone conditions (Chrome 390×844 with 4× CPU slowdown). 25ms is the pass threshold at which the phone check screen on a physical phone shows `정상` (Normal). On a 60Hz display, a missed frame yields a 33.3ms interval, so a p95 of 25ms or less indicates that even the slowest 5% did not miss a frame. The intermediate threshold of 18.4ms is where the median frame time over 36 frames exceeds 1.1 times 16.7ms and render resolution starts to drop. Deployment regression checks use a separate Mac regression baseline. [Phone checks](../../FIELD-CHECK-GUIDE.en.md#3d-map-frame-timing)

Status labels are **Pass** (measured within the limit), **Below target** (measured outside the limit), **Pass on Mac, unmeasured on a physical device**, **Unmeasured**, and **Not applicable**.

## Data

| Criterion | Requirement | Measured result | Reference | Current status |
| --- | --- | --- | --- | --- |
| Source data record | For each file, record the provider, download location, retrieval method, terms of use, version, size, and SHA-256 | Hashes for 65 source files match the records (12-09) | Chapter 1 Section 4 · [Source data pipeline](../../SOURCE-PIPELINE-CANON.en.md) | Pass |
| Map tile record | For each tile, record the hashes of the raw data and extract, plus the command used to build it | Raw data hashes are on record for 556 tiles | Chapter 1 Section 4 · [Terrain tile](../../design/TERRAIN-DATA-CANON.en.md#terrain-tiles) | Pass |
| Location publication | Two sources agree within 8m for stops and within 15m or on the geometry for other locations. Locations must be within Gwangju city limits. Exclude schools, childcare centers, children’s parks, police and military facilities, funeral homes, private residences, and religious facilities | All 232 registered locations passed the source cross-check (12-09). The 8m stop cross-check varies by dataset: 603 of 1,145 candidates in the admin interface and 621 locations out of 1,184 rows in the course generation code | Chapter 1 Section 4, Chapter 1-2 Sections 1-3 · [Course policy](../../QUEST-COURSE-CANON.en.md#course-policy) | Pass |
| Field verification | The location manager verifies features using a photo taken within 15m of the photo spot | 0 of 232 locations | Chapter 1 Section 4 · PRD LQ-07 | Below target |
| Course mix | Stops can make up at most half of a course | 4 of 6 locations in Sinhyeon-dong | Chapter 4 Section 4.3 · [Pause record D](../PAUSE-TODO-PLAN-20261207.en.md) | Below target (awaiting user decision) |
| Mission text | Ask players to photograph only facilities and numbers listed in the source data. Feature missions use only features verified in the field | 232 entrance sign missions (143 signs and 89 stop signs) | Chapter 1 Section 4 | Pass |
| Location stories | Use only facts found in the source and preserve its tone. Validation fails if supporting terms cannot be found in the source | 82 locations verified, 150 have no story (left blank, 12-09) | Chapter 1 Section 4 | Pass |
| Attribution | For each published location, show the provider, terms of use, original ID, and data URL. List map data sources on the license screen | Public-sector and OSM buildings are published in a single layer. The ODbL database disclosure is missing, and attribution for the unused Overture data remains | Chapter 1 Sections 3-1 and 4 | Below target |
| Personal data in source data | Exclude contact names and phone numbers, OSM contributor names, and business names that could be personal names | Two Gyeongancheon Stream extracts created before the rule still contain OSM contributor names and one business name | Chapter 1 Section 4 | Below target |
| New source data version | If the previous version had at least 10 candidates and the count drops by more than half, skip saving the new version. Only flag published locations that are missing | Disposable DB test passed | PRD LQ-07 | Pass |
| Map data storage | Serve original files and map tiles as static assets outside the production DB | Production DB 17MB (12-07), map data 9,454 files totaling 229MiB | [Gwangju measurements](../GWANGJU-DATA-TRAFFIC-20261207.en.md) | Pass |
| LLM | The location and course pipelines use no LLM | 0 calls | Chapter 1 Section 4 | Pass |

## Game rules

| Criterion | Requirement | Measured result | Reference | Current status |
| --- | --- | --- | --- | --- |
| Auto-approval | Within 15m of the photo spot, location accuracy within 30m, location reading within 30 seconds before capture, in-game camera, and a passing file check | 6 cases in a disposable DB: 5m and 14m approved. The 16.5m case, the case with 60m location error, the case with no location, and the reused photo went to moderator review | Chapter 4 Section 4.3 · PRD LQ-03 | Pass on Mac, unmeasured on a physical device (on-site GPS accuracy) |
| Auto-approval holds | Duplicate file, implausibly fast movement, an exact match to published coordinates, or a single-color image → moderator review | Of 12 manipulation methods, 3 were held and 9 were auto-approved | Chapter 4 Section 4.3 · [Location spoofing review](../../research/SPOOFING-DEFENSE-REVIEW.en.md) | Pass (works as specified). The web app cannot prevent location overrides or virtual cameras |
| Deadline | The server sets the deadline using the DB clock at acceptance. Accept submissions only at or before the deadline | Deadline boundary test passed | PRD LQ-03 | Pass |
| Timer load | Updating the seconds display causes 0 API requests, 0 DB reads, and 0 DB writes | 0 over 4 seconds in Chrome at 390×844 | PRD LQ-03 | Pass |
| Retries | The same request key returns the same receipt and writes 0 additional rows | 0 rows | PRD LQ-03 | Pass |
| Issuance | 0 external LLM calls for suggestions, issuance, and review, and 0 writes when fetching suggestions | 0 | PRD LQ-02 | Pass |
| Time limit | Allow travel from the previous location at 63m per minute + 5 minutes, rounded up to a whole minute, with a minimum of 10 minutes. Use 500m for the first location | At the snapshot with 17 courses, 125 positions across 16 courses matched. Namhansanseong has no time limit | Chapter 4 Section 4.3 | Pass |
| Coordinates | Store only distance and location error. Retain distance for 30 days and the location check timestamp for 6 months | Hourly deletion job | PRD LQ-09 · [Privacy](../../PRIVACY-CANON.en.md) | Pass |
| Points | Award 10 points per approved location. Points cannot be redeemed for money or goods | — | PRD LQ-04 | Not applicable |

## Graphics

| Criterion | Requirement | Measured result | Reference | Current status |
| --- | --- | --- | --- | --- |
| Minimum visual quality | Compare matching views side by side with the Heavy Mech series for 2D and the original OPEN CRAB for 3D. Judge each independently | Remaining gaps: hero assets with many parts and particles such as spray | Chapter 2 Section 7 · PRD LQ-05 | Below target (3D) |
| Frame target | 60 frames per second, p95 frame time of 16.7ms. Same detailed criteria for phones and desktops | 16.7~16.8ms after 9.5 seconds under simulated phone conditions on a Mac | Chapter 2 Section 7 · PRD LQ-05 · User instruction (12-05) | Pass on Mac, unmeasured on a physical device |
| Physical-device pass threshold | p95 of 25ms or less at all three phone check points | No physical phone records | [Phone checks](../../FIELD-CHECK-GUIDE.en.md#3d-map-frame-timing) | Unmeasured |
| Slow device threshold | Lower resolution when the median over 36 frames reaches 18.4ms (1.1 times 16.7) | — | Chapter 2 Section 7 | Unmeasured |
| Resolution cap | The smaller of the device pixel ratio and 2 | — | Chapter 2 Section 7 | Not applicable (configuration value) |
| Frame regression | Remeasure if a scene exceeds 1.3 times its regression baseline + 2ms or if frame interval p50 or p95 exceeds 1.3 times its baseline + 4ms | Passed on 12-06. The check has been off in deployment since the night of 12-06 | Chapter 2 Section 7 · [Frame regression check](../../FIELD-CHECK-GUIDE.en.md#frame-regression-check) | Passed through 12-06, unmeasured since |
| Tab memory | Peak WebKit tab process memory of 750MB or less in iPhone Settings | Median at ground level in Gyeongan Market was 631~705MB. Exceeded the limit about once every twenty runs (827·839MB) | Chapter 2 Section 7 | Below target (occasional spikes) |
| JavaScript memory | 300MB or less under simulated phone conditions in Chrome | 201MB at ground level in Gyeongan Market | Chapter 2 Section 7 | Pass |
| First load | 3.5 seconds | 28 of 29 3D regions loaded in 0.85~1.87 seconds. Sangnim-ri took 4.39 seconds | Chapter 2 Section 7 | Below target (1 location) |
| Region data size | 1.9MB compressed for the region and its surroundings combined, 2.9MB total downloaded by the phone | First visits to 29 3D regions used 3.42~4.55MiB (median 3.85, including tiles and distant scenery) | Chapter 2 Section 7 | Below target (limits date from the region-based implementation) |
| Tile layer size | 3,000,000B per layer | Maximum 586,970B | Chapter 2 Section 7 | Pass |
| Draw distance | 800~1,600m, with fog thickening at 0.55R and fully obscuring the view at R | p95 of 16.7ms at 800m under simulated phone conditions | Chapter 2 Section 7 · [Rendering strategy](../../design/RENDERING-STRATEGY-CANON.en.md#fog-and-draw-distance) | Pass on Mac, unmeasured on a physical device |
| Build workers | Stop any worker that exceeds 3,000MB. Total limit 8GB, with 2 workers | Peak worker memory 1,196MB | Chapter 2 Section 7 | Pass |
| Deployment size | Upload limit of 300MB and 15,000 files | 217MB and 5,872 files (12-06) | Chapter 2 Section 7 | Pass |
| Lighting, signs, and coordinates | Sunlight comes from the upper left. Use only verified text on signs. Exclude map rendering coordinates from approval decisions | Unverified sign text removed on 12-07 | PRD LQ-05 | Pass |

## Server and Operations

| Criterion | Target | Measured result | Basis | Current status |
| --- | --- | --- | --- | --- |
| 1,000 people on the same network | Allow people to join in succession without blocking them | All 1,000 people who arrived over 10 seconds completed the flow, with 0 non-2xx responses (local production build and disposable DB) | Chapter 3, 5.1 · PRD LQ-07 | Passed locally · Production unmeasured |
| DB connections | Per server process, 4 for the web app and 4 for photo checks. Pooled connections only for Neon | — | Chapter 3, 5.1 | Not applicable (configuration) |
| 300 concurrent users on a Mac mini | No target | p95 across all requests at or below 1,080ms, 5.6 seconds total | Chapter 3, 5.1 | Not applicable (measurement only) |
| Request limits | Per account per hour, 200 acceptances, 600 photo captures and uploads, and 200 place submissions. Per network, 3,000 new joins, 5,000 logins, and 20 uses of the same nickname | Set in the 1,000-person test | Chapter 3, 5.2 · [Request limits](../../WEB-ARCHITECTURE-CANON.en.md#request-limits) | Passed |
| DB permission separation | The web app and photo checker use separate credentials. Run access-denial checks for each role before deployment | Ran on every deployment through 12-06 | PRD LQ-07 · Chapter 3, 5.3 | Passed through 12-06, unmeasured since |
| Admin account separation and login | Admin accounts use a separate table from participant accounts, with 10 attempts per 5 minutes per username and a 12-hour expiration | Latest role check passed for 6 accounts, 24 screens, and 34 APIs | Chapter 3, 5.3 | Passed |
| Backups | Restore to a disposable DB and compare rows, constraints, and photo hashes | Production backup restore and comparison passed on 12-06. The production backup has yet to be restored again with the corrected backup command. Photo backup is still pending | PRD · Chapter 3, 4.7 | Partially unmeasured |
| Scheduled jobs | Record each hourly run and alert in the admin UI if more than 2 hours pass without a completed run | 24 successful runs in 24 hours (12-07) | PRD LQ-07 · [Pause record B](../PAUSE-TODO-PLAN-20261207.en.md) | Passed |
| Retention periods | Distance data 30 days, location verification timestamps 6 months, AI records 90 days, UI errors 30 days, admin access records 1 year | Deleted hourly | Chapter 3, 5.4 | Passed |
| Secrets | No keys in the repository or deployments | On 12-09, all 103 findings from the gitleaks scan of the full history were false positives | Chapter 3, 5.3 | Passed |

## User Interface

| Criterion | Target | Measured result | Basis | Current status |
| --- | --- | --- | --- | --- |
| Tap target size | At 390px, buttons and links are at least 44px wide and tall, and map zoom buttons are 48×48 | Across 20 participant screens at 390px and 1280px, 0 targets below 44px (12-06) | PRD · [UI canonical spec](../../design/UI-CANON.en.md) · [Work record](../../AUDIT-FOLLOWUP.en.md) | Passed |
| Accessibility | Screen reader and keyboard users can access the same information shown on screen | 0 unnamed elements, 0 low text contrast findings, and 23 → 0 focus outlines with contrast below 3:1 (Chromium and WebKit with iPhone 15 settings). VoiceOver itself remains unverified | PRD · Work record | Passed in browsers · Unmeasured on physical devices |
| Reduced motion | Turn off animations, vibration, and map background audio | Checked on 12-05 | PRD LQ-05 | Passed |
| Sound | No sound before the first tap or while iPhone Silent Mode is on, and no audio files | No record of a Silent Mode check on a physical iPhone | PRD LQ-05 | Unmeasured |
| Status messages | Show `제출 확인 중` (Checking submission) after upload while waiting for the server response, then `사진 접수 완료` (Photo received) when the receipt arrives | Participant flow test | [Writing skill](../../agents/skills/write-locationquest-text/SKILL.en.md) | Passed |
| Typography | Noto Sans KR, 16/25px body text, respects the device text size setting | At 200% text size, 0 contrast or tap target failures (12-05) | [UI canonical spec](../../design/UI-CANON.en.md) | Passed |
| Search | Only the landing page and public courses appear in search results and link previews | 31 sitemap URLs were public through 12-06, and publication paused on 12-07 | PRD | Passed |

## Writing

| Criterion | Target | Measured result | Basis | Current status |
| --- | --- | --- | --- | --- |
| Prohibited wording | Meta copy, disclaimers, evasive wording, commentary on the writer’s attitude, self-justification, AI clichés, exaggeration, and unsupported numbers | 0 writing checker findings in each briefing document | [Writing skill](../../agents/skills/write-locationquest-text/SKILL.en.md) · [Checker](../../../verification/check_writing.py) | Passed |
| Plain language | Keep internal terms, abbreviations, paths, and hashes out of the body text ("No jargon only you understand.") | The checker cannot detect this, so a person reads the text | Same skill | Manually verified |
| Evidence | Report only measured or verified results. Distinguish synthetic tests, actual runs, user reports, and plans | — | [Report writing skill](../../agents/skills/write-locationquest-report/SKILL.en.md) | Manually verified |

## Unverified Items

| Item | Owner | When |
| --- | --- | --- |
| p95 frame time and tab memory on physical iPhones and Galaxy phones | graphics | Rehearsal on the physical demo phones |
| On-site GPS error and 15m pass rate | product·server | Two-person field test after operations resume |
| 1,000-user load in production (Vercel functions and Neon round trips) | server | In a test project after operations resume |
| Frame performance regressions and role-based access denials in versions since deployment checks were disabled (night of 12-06 onward) | Coordinator session | When the user asks to re-enable the checks |
| Whether to revise the 3D region data size limit for tiles | graphics | Next tile build |

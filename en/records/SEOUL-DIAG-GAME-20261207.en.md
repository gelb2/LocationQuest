# Adding Seoul to the game: Product, course, and UI assessment

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/SEOUL-DIAG-GAME-20261207.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-07 · [LocationQuest PRD](../PRD.en.md) · [Seoul expansion assessment and plan](SEOUL-PLAN-20261207.en.md)

2026-12-07 · product · Based on repository branch develop at `b06c1c60` · No code or operational changes were made.

**Conclusion in 3 lines**

1. **It is feasible.** The course rules, course generation commands, and the admin tools for on-site verification and course assembly work across cities. Parts of the UI and data rules assume Gwangju is the only city. Before building Seoul courses, look up courses and places by ID, support region selection, stamps, ranks, and leaderboards by city, and remove hardcoded Gwangju values.
2. **On-site verification is required.** Gwangju has 232 places and 0 on-site verifications. In Seoul, put photo spots where the sky is unobstructed. Publish only places where the place manager passes the existing on-site verification on both an iPhone and a Galaxy phone. The existing screen blocks saving if the distance exceeds 15m or the location error exceeds 30m.
3. **The biggest risk is failed automatic approval at photo spots between high-rise buildings.** A model using published measurements estimates that readings fall within 15m nearly 100% of the time in open areas, 65~97% in typical urban areas, and 20~44% in high-rise urban canyons. Failed checks go to admin review.

## 1. Rules and UI text that assume Gwangju, and what to change

### 1-1. PRD

| Location | Current behavior | When adding Seoul |
| --- | --- | --- |
| Introduction (line 7) | The first test uses courses in one region | List the supported cities (Gwangju and Seoul) in the PRD. Seoul is absent from the [original customer requirements](CUSTOMER-REQUIREMENTS-20261202.en.md), so the user first needs to decide whether to expand the scope. Update the PRD first, following its change order. |
| LQ-05 home screen | Show new players the region where the game takes place and `경안천 한 바퀴` (Gyeongancheon Stream Loop) | Define a starter course for each city. New players choose a city first. Open the nearest city by default using the browser’s approximate location to preserve the current behavior of keeping location data off the server. |
| LQ-05 course selection | Regions on the Gwangju map, nearest first, easiest first | Regions on the selected city’s map (area → district in Seoul), nearest first, easiest first |
| LQ-05 game map | Gwangju as one continuous map, distant terrain around Gwangju, current time in Gwangju, buildings along Gwangju-daero prioritized | Decide whether to give each city its own map or connect the two cities (coordinate with the graphics lead’s report). Keep using Korea time. |
| LQ-08 leaderboards and stamps | Overall leaderboard for the public program, one stamp per neighborhood | Decide whether to add city leaderboards, and maintain a neighborhood list for each city. |

The PRD text for LQ-02 (course assembly rules), LQ-03 (15m and 30m, skipping), and LQ-07 (source data rules) contains no references to Gwangju. The hardcoded Gwangju values are in the supporting canonical specs and code.

### 1-2. Supporting canonical specs

| Canonical spec | Gwangju assumptions | When adding Seoul |
| --- | --- | --- |
| Places in [Course Policy](../QUEST-COURSE-CANON.en.md) | Nationwide bus stop coordinates must be within 8m of Gwangju survey coordinates. Stops must be within the Gwangju city boundary. | Cross-check against Seoul’s bus stop data (section 2-3). Stops must be within the city boundary. |
| Excluded facilities in the same table | Schools, daycare centers, children’s parks, police facilities, military facilities, funeral homes, private homes, and religious facilities | Additional exclusions for Seoul (section 4-2) |
| Photo spots in the same table | Gwangju park points, bridge geometries, and landmark building points. Building photo spots are 2.5m out from the street-facing wall. | Redefine photo spots using Seoul data. In high-rise areas, a spot 2.5m from a wall is prone to reflected signals because the building blocks one side of the sky. Add a requirement for open sky (section 2-1). |
| Distances in the same table | The 40m rule for national and provincial highway carriageways. Only five courses count pedestrian paths and bike paths as walking routes. | Revise the rules using Seoul’s road classes. Exclude motor-vehicle-only roads from walking routes. Propose excluding Hangang bike paths from walking routes. |
| Ranks in the same table | 35 places for `광주 길잡이` (Gwangju Guide), 70 places for `광주 토박이` (Gwangju Local) | Choose rank names (user decision 3). |
| Neighborhood stamps in the same table | 9 neighborhoods. A course belongs to the neighborhood with the closest reference point. | In Seoul, assign courses using district boundaries. The nearest-point method also gave incorrect results in Gwangju. All 8 places on `엄미리 걷기` (Eommi-ri Walk) are in Namhansanseong-myeon, yet the stamp is `시내` (Downtown). The center of the places on `서하리 걷기` (Seoha-ri Walk) is in Chowol-eup, yet the stamp is `퇴촌` (Toechon). Both were checked against Statistics Korea’s administrative neighborhood boundaries on 2026-12-07. |
| Course of the day in the same table | Rotate through all registered courses by date | Rotate courses separately for each city. |
| [Source Data Pipeline](../SOURCE-PIPELINE-CANON.en.md) | Gwangju rows, Gwangju geospatial ZIP file, Gwangju rows from the nationwide bus stop list, 4 of 8 allowed datasets specific to Gwangju, 1MB limit, walking grid bounded by the Gwangju bounding box | Seoul allowlist, bus stop filtering that takes a city argument, and walking route calculations for Seoul |
| [Place Data](../PLACE-DATA-CANON.en.md) | Submission review displays `광주시 <동>` (Gwangju <neighborhood>). Player submissions use the Gwangju street map. | Neighborhood boundaries and street maps by city |
| [UI Canonical Spec](../design/UI-CANON.en.md) lines 11·56·66 | Gwangju pixel map, starter course `경안천 한 바퀴` (Gyeongancheon Stream Loop), and Gwangju map in My Records | Provide these for each city |
| [Web Architecture](../WEB-ARCHITECTURE-CANON.en.md) line 125 | Home screen title `LocationQuest · 경기도 광주시 장소 찾기 게임` (LocationQuest · A place-finding game in Gwangju, Gyeonggi-do) | A title that covers both cities |

The draft privacy policy and location terms ([PRIVACY-TERMS-DRAFT.md](../PRIVACY-TERMS-DRAFT.en.md)) and their screens contain no mention of `광주` (Gwangju). Adding a region requires no changes to this text.

### 1-3. UI and code tied to Gwangju

Paths are relative to the repository root.

**A. Name-based lookup tables (adding Seoul would cause collisions here, so fix these first)**

| File:line | Details |
| --- | --- |
| `src/entities/quest/course-notes.ts:4~33` | Looks up course maps, distances, starting points, and neighborhoods by **course name**. `src/entities/quest/course.tsx:32` (list order), `:35` (sorting), `:40` (course name), `:44` (starting point and neighborhood), and `:50` (course of the day) all use this key. Seoul’s Seongdong-gu has a Songjeong-dong, so if both cities get a course called `송정동 걷기` (Songjeong-dong Walk), one course will overwrite the other’s values. Even within Seoul, both Gangnam-gu and Gwanak-gu have a Sinsa-dong. |
| `src/entities/quest/place-maps.ts:3`, `place-stills.ts:2`, `place-stories.ts` | Looks up photo spot maps, 3D scenes, and place stories by **place name**. Call sites include `src/app/quests/[issueId]/page.tsx:59`, `src/entities/quest/mission-map.tsx:17`, `fog.tsx:6`, `place-still.tsx:1~2`, and `src/features/manage-quests/server/editions.ts:10`. In the nationwide bus stop list (2026-11-09 version), 80% of Gwangju rows and 13,081 of 17,082 Seoul rows (77%) share a name with another row (11 Seoul rows named `신대방역` (Sindaebang Station)). The 232 places selected in Gwangju currently work because their names are unique. Selecting hundreds to thousands of places in Seoul and putting them in the same table as Gwangju will introduce duplicate names. In Gwangju, matching models by name already assigned the Gonjiam Station model to Chowol Station. |

**B. Region selection, stamps, ranks, and starter course**

| File:line | Details |
| --- | --- |
| `src/entities/quest/course-notes.ts:37`, `:50` | Map positions for 9 neighborhoods, plus the city map’s dimensions and center |
| `db/places/build_city.py:4`, `:6~7` | City map frame (29.6km, 380×400) and reference points for 9 neighborhoods |
| `db/places/build_notes.py:45~46` | Assigns the stamp neighborhood using the neighborhood reference point closest to the center of the course’s places |
| `src/entities/quest/course-picker.tsx:48~55` | Region buttons on the city map, with alt text `경기도 광주시 지도` (Map of Gwangju, Gyeonggi-do) at `:49` |
| `src/app/account/page.tsx:44~49` | `동네 도장 N / 9` (Neighborhood stamps N / 9) and the city map |
| `src/app/runs/[runId]/page.tsx:73` | `<동네> 도장을 받았습니다` (You earned the <neighborhood> stamp) |
| `src/entities/quest/grade.tsx:3` | Ranks `광주 길잡이` (Gwangju Guide) and `광주 토박이` (Gwangju Local) |
| `src/app/page.tsx:51` | New players get the first registered course (`경안천 한 바퀴` (Gyeongancheon Stream Loop)) as their starter course |

**C. UI and AI text**

| File:line | Text |
| --- | --- |
| `src/shared/ui/site.ts:4`, `:7` | `경기도 광주시` (Gwangju, Gyeonggi-do) in the site description and title |
| `src/entities/quest/course.tsx:57` | `경기도 광주시에서 장소를 찾아갑니다.` (Find places in Gwangju, Gyeonggi-do.) |
| `src/entities/quest/course-facts.ts:39` | Course description `경기도 광주시에서 장소 N곳을…` (N places in Gwangju, Gyeonggi-do…) |
| `src/entities/quest/finish-card.tsx:61` | Completion card `지도 자료 경기도 광주시 · …` (Map data from Gwangju, Gyeonggi-do · …) |
| `src/app/licenses/page.tsx:10` | The data credits list only Gwangju geospatial data |
| `src/features/quest-mcp/server/chat-engines.ts:23` | Web AI chat instruction `경기도 광주시의 실제 장소를…` (Real places in Gwangju, Gyeonggi-do…) |
| `src/features/quest-mcp/server/course-tools.ts:18`, `:123` | The AI tool lists 9 regions in Gwangju and uses `경안천` (Gyeongancheon Stream) as an example |
| `src/features/quest-mcp/ui/AiApps.tsx:13` | Example `곤지암 쪽 1시간 코스` (1-hour course around Gonjiam) |

**D. Admin screens and data rules**

| File:line | Details |
| --- | --- |
| `src/features/manage-sources/datasets.ts:6` | Uploads are capped at 1MB. Seoul’s bus stop rows total about 1.72MB (138,491 bytes in the filtered Gwangju file ÷ 1,373 rows × 17,082 rows), so they cannot be uploaded in one file. |
| Same file `:64~68`, `:83~84`, `:86~92`, `:188`·`:197`·`:206`·`:217`, `:295` | 3 Gwangju-specific datasets, Gwangju bounding box (latitude 37.29~37.53, longitude 127.12~127.48), Gwangju row matching (municipality code 41610), address prefix `경기도 광주시` (Gwangju, Gyeonggi-do), and exclusion reason `광주시 밖` (Outside Gwangju) |
| `src/features/manage-sources/ui/SourceForms.tsx:10`, `:20`, `src/app/admin/(dash)/sources/page.tsx:32` | Admin text `광주시 행만…` (Only Gwangju rows…) and `광주시에서 쓸 수 있는 행이…` (Rows usable in Gwangju…) |
| `src/features/manage-sources/cut_bus_stops.py:16` | The bus stop filter hardcodes the city as `경기도 광주시` (Gwangju, Gyeonggi-do) |
| `src/features/manage-sources/build_walk_grid.py:18`, `src/entities/quest/walk-grid.ts` | The walking grid uses the Gwangju bounding box (6,392×5,349 cells of 5m, file size 443,279 bytes). The course assembler and AI-generated personal courses use this grid to measure distances. |
| `src/features/manage-places/dong.ts:12~14`, `dong-outlines.ts`, `build_dong_outlines.py:1` | Uses the boundaries of 16 Gwangju neighborhoods to label the locations in submissions |
| `src/features/manage-places/ui/PointPicker.tsx:38`, `PlaceSummary.tsx:9`, `PlaceForm.tsx:12`·`:89` | Submissions use the Gwangju map, the labels `광주시 <동>` (Gwangju <neighborhood>) and `광주시 밖` (Outside Gwangju), the default region code `gyeongan`, and the default address `경기도 광주시` (Gwangju, Gyeonggi-do) |
| `src/features/phone-check/map-frames.ts:12` | The sample 3D location for phone checks is `광주종합터미널` (Gwangju Bus Terminal) |

**E. Course generation commands**

| File:line | Details |
| --- | --- |
| `db/places/find_places.py:17`, `:21`, `:48`, `:73`, `:84` | Gwangju boundary, legal neighborhood code 41610, and `광주시 측량 좌표 8m` (within 8m of Gwangju survey coordinates) |
| `db/places/build_walks.py:36`, `:134`, `:331` | Course list, bus stop `도시명` (city name) filter, and default address |
| `db/places/get_standard.py:1`, `:42`, `db/places/build_boards.mjs:7` | Gwangju rows from the standardized dataset and course maps drawn from Gwangju road surfaces and crosswalks |
| `db/places/README.md:5`, `:94` | Still says `코스 17개` (17 courses). The table omits the 13 courses added on 12-07. |

All courses share the region code `gyeongan`. The admin screen’s rule-based candidate list and course assembler use this code to filter places (`src/features/manage-quests/server/candidates.ts:82`, `:91`). Assign Seoul places distinct region codes by district to reuse the course assembler as is.

## 2. Do the validation rules work in central Seoul?

### 2-1. Automatic approval at 15m with 30m accuracy

The current rules require a location fix within 15m of the photo spot, a device-reported accuracy of 30m or better, and a fix taken within 30 seconds before the photo (2026-12-04 user instruction, [Validation criteria](../QUEST-SYSTEM-CANON.en.md)). No field calibration was done in Gwangju. The canonical spec contains only a plan to compare 20·30·50m.

**Findings from public sources**

- Browsers and Android report accuracy as a 68% confidence radius. If a fix reports an accuracy of 30m, there is a 32% chance that the actual location is more than 30m from the fix. [W3C Geolocation API section 6.6](https://www.w3.org/TR/geolocation/) · [Android getAccuracy](https://developer.android.com/reference/android/location/Location#getAccuracy())
- Under open sky, smartphone GPS is typically accurate within a radius of 4.9m. Accuracy worsens near buildings, bridges, and trees. [Archived GPS.gov page](https://archive.gps.gov/systems/gps/performance/accuracy/)
- In a US city, the iPhone 6 had a mean horizontal error of 7~13m. [Merry & Bettinger 2019, PLOS ONE](https://ideas.repec.org/a/plo/pone00/0219890.html)
- In Hong Kong's high-rise street canyons, the Huawei P40 Pro had a mean horizontal error of 28.0m (maximum 375m) using satellite signals alone and 17.4m after Kalman filtering. Tall buildings also pushed the maximum error of another receiver to 88m. [Wen·Zhang·Hsu 2021, arXiv 2109.00667](https://arxiv.org/abs/2109.00667) The same lab reports that using 3D building maps for correction reduced urban positioning error from tens of meters to about 3m. [Hong Kong Polytechnic University overview](https://www.polyu.edu.hk/rio/research-highlight/impact-stories/im0073/?sc_lang=en)
- According to Google's 2020 post, its 3D building correction for the Android location provider covered only Japan and Taiwan in Asia. South Korea was absent from the list. [Android Developers Blog 2020-12-07](https://android-developers.googleblog.com/2020/12/improving-urban-gps-accuracy-for-your.html)

**Estimated share within 15m.** The estimates use the measurements above and assume that errors are spread equally in all directions (Rayleigh distribution, `P = 1 − exp(−r² / 2σ²)`, `σ = 평균 오차 ÷ 1.2533`).

| Setting in Seoul | Error used | Within 15m | Within 30m |
| --- | --- | --- | --- |
| Open areas (Hangang parks, plazas, inside large parks) | 95% radius of 4.9m | Nearly 100% | Nearly 100% |
| Typical urban streets (buildings with 5~15 floors) | Mean of 7m / 13m | 97% / 65% | 100% / 98.5% |
| High-rise street canyons (wide roads lined with high-rises on both sides) | Mean of 17.4m / 28.0m (measured in Hong Kong) | 44% / 20% | 90% / 59% |

The model assumes that errors are spread evenly in all directions. In street canyons, reflected signals can shift the reported location to one side, for example across the street. The pilot will measure actual errors on site in Seoul (section 5, step 3).

**Review workload.** If the automatic approval rate falls from 95% to 60%, the number of submissions that operators must review rises eightfold, from 50 to 400 per 1,000 submissions.

**Proposed rules for Seoul**

1. **Open-sky requirement.** If buildings within 30m on opposite sides of a photo spot face each other and are more than twice as tall as the street is wide, move the spot to a plaza, inside a park, to an intersection corner, or to the riverbank. Estimate building height from floor counts in the GIS Integrated Building Information dataset. Set the 30m and two-times thresholds after taking measurements in the pilot.
2. **Publication requirement.** Publish a spot only after a place manager saves a field verification from both an iPhone and a Galaxy device. When a fix falls outside the 15m·30m limits, the current field verification screen disables the Save button and the server rejects the request ([Field verification](../SOURCE-PIPELINE-CANON.en.md)). A saved verification therefore shows that the spot passed the same check used for automatic approval of player submissions. The verification record stores the distance and reported accuracy.
3. **Exclude underground and indoor sites.** Keep photo spots out of subway stations, underground shopping centers, areas beneath elevated roads, and tunnels.
4. Keep 15m·30m as directed by the user. If the pass rate falls below the threshold in the pilot, ask the user to decide the radius policy (user decision 7).

### 2-2. Time limits and walking speed

The rule calculates walking time at 63m per minute (1.05m per second), adds 5 minutes, and sets a minimum time limit of 10 minutes. It counts the first leg as 500m.

- Pedestrians at crosswalks walked at a mean speed of 1.30m per second and a 15th-percentile speed of 1.11m per second (Ahn Gye-hyeong et al. 2006, Journal of Korean Society of Transportation, volume 24, issue 5, [Study on calculating pedestrian signal times](https://koreascience.kr/article/JAKO200613738216816.page?lang=en)). The lower speed of 1.05m per second works for stretches of uninterrupted walking on level ground.
- **The rule omits time spent waiting at signals.** A 500m leg has a time limit of 13 minutes (7.9 minutes + 5 minutes). If taking and submitting a photo takes 1~2 minutes (assumption), 3~4 minutes remain out of the 5-minute buffer. Allowing 1~2 minutes per signal on a major road (assumption, since no Seoul signal cycle data was found), two major-road crossings use up the buffer. The city says it has very few fixed-time signals and sets the pedestrian green interval at 7 seconds to enter the crosswalk + 1 second per 1m of crosswalk length ([Seoul city transportation website](https://news.seoul.go.kr/traffic/archives/12356), updated 2018-10-22). Measure wait times on site.
- **The rule omits uphill grades.** Using Tobler's hiking function (`속도 = 6·exp(−3.5·|경사 + 0.05|) km/h`), a 10% uphill grade takes 1.42 times as long as level ground, and a 15% grade takes 1.69 times as long. On a 500m leg with a 10% uphill grade, 7.9 minutes becomes 11.3 minutes, using 3.4 minutes of the buffer. These grades occur around Namsan and Naksan and in hillside residential areas.
- **Proposal.** For each leg, add the number of crosswalks × the wait time measured on site and apply Tobler's multiplier to the uphill portions when calculating the time limit. Keep the full time allowance on downhill portions, in line with the Gwangju decision to preserve players' time. For elevation, add the DEM tile at 126°E because western Seoul falls outside the Gwangju tile (37°N·127°E). Seoul spans 126°45′~127°11′ in longitude.
- **Distance data.** Gwangju rasterized the city's road surfaces on a grid of 5m cells. The [Seoul pedestrian network by district](https://data.seoul.go.kr/dataList/OA-21208/S/1/datasetView.do) represents pedestrian routes as points and lines and includes crosswalks, pedestrian overpasses, bus stops, and subway entrances. It has no usage restrictions, updates daily, and uses WGS84.

### 2-3. Bus stop share and data

- Seoul has plenty of data on parks, bridges, libraries, museums, and cultural heritage sites, so it is easy to keep bus stops to "at most half." In Gwangju, 1 of the 30 courses exceeded the cap. It was in Sinhyeon-dong and used bus stops for 4 of its 6 locations.
- **Gwangju's cross-check rule fails on the Seoul data.** The figures below come from the local copy of the national bus stop list (2026-11-09 version).

| Rows labeled Seoul Special City | Value |
| --- | --- |
| Total | 17,082 rows (12,963 managed by Seoul, 4,119 managed by Gyeonggi). 12.4 times Gwangju's 1,373 rows |
| Coordinates outside Seoul | 550 rows (including Incheon Airport) |
| Same stop sign number appears at least twice | 2,951 numbers. Median distance between the two rows was 8.2m, the 90th percentile was 37.8m, and 1,496 pairs were more than 8m apart |
| Median bus lane stops `(중)` (median) | 421 rows |

  Half of the pairs with the same stop sign number are more than 8m apart, so exclude the national list as a source of photo spots. In Seoul, use [Seoul bus stop location data](https://data.seoul.go.kr/dataList/OA-15067/A/1/datasetView.do) for photo spots, use the national list as a second source, and filter by the Seoul boundary. The Seoul dataset requires attribution under Korea Open Government License Type 1.
- Exclude median bus lane stops from missions because they sit on islands in the middle of the road.
- Decide whether to lower the cap on bus stops in Seoul to 25%. The course builder already offers 0·25·50% options (user decision 6).

### 2-4. Reasons for skipping a spot

The current reasons are `공사 중` (Under construction), `들어갈 수 없음` (Cannot enter), `찍을 것이 없음` (Nothing to photograph), and `길이 위험함` (Unsafe route). Common situations in Seoul such as access restrictions during rallies or events, closures of paths along the Han River and other streams during heavy rain, and visits outside palace or park opening hours all fall under `들어갈 수 없음` (Cannot enter). The list has no reason for crowds. Adding `사람이 너무 많음` (Too crowded) would let operators use the existing screen's per-place reason counts to identify crowded spots. The reason list is specified in PRD LQ-03, so the user decides (user decision 5). Keep the rule that lets one skipped spot per course count toward completion.

## 3. Work required to create courses and missions

### 3-1. What Gwangju actually took

| Item | Gwangju results |
| --- | --- |
| Courses and missions | 30 courses, 232 missions (232 places). 89 bus stops, 62 buildings, 32 bridges, 24 parks, 24 OpenStreetMap locations, and 1 cultural heritage site |
| Course averages | 3,211m of walking, 7.7 places, and about 66 minutes of estimated time (canonical spec formula) |
| Place rows selected manually | 128 rows (a command selected the bus stops). For the 13 courses from 12-07, 60 of 100 place rows were selected manually |
| Place stories | 82 lines, all for the first 132 places. The 100 places from 12-07 have 0 lines |
| Course map images | 336 images, 7.8MB. 30 share images, 3.9MB |
| Regeneration time | 86 seconds for 16 course files, less than 1 second for card values, and 42 seconds for 167 map images ([Regeneration check](../db/places/README.en.md)) |
| Manual work time | No record. About 60 hours elapsed between the first course commit (12-04 14:37) and the 30th course commit (12-07 02:38), with other work happening in parallel. |
| Field verifications | 0 (production DB query on 2026-12-06 showed 0 field verifications, 49 location matches, and 20 matches between the two sources) |
| Steps missed for the 13 courses from 12-07 | Added after registration: the 3D photo spot list and the creation record for 13 regions (commit `d89b7421`), and share images (commit `fa61871c`, 12-07 08:20). Still missing: updates to the course table in the data documentation (still at 17), follow-up records, and place stories |

### 3-2. Seoul workload by rollout size

Place counts use the Gwangju average (7.73 places per course). Ratios use actual Gwangju results.

| Item | 1 course per district | 1 course per local living area | 1 course per administrative neighborhood | Calculation |
| --- | --- | --- | --- | --- |
| Courses | 25 | 116 | 427 | Seoul has 25 districts, 116 local living areas, and 427 administrative neighborhoods |
| Missions (places) | 193 | 897 | 3,302 | Courses × 7.73 |
| Place rows to select manually | 107 | 495 | 1,822 | Missions × 128/232 |
| Place stories (if written) | 120 | 557 | 2,051 | Missions × 82/132 |
| Map images + share images | 269 images | 1,246 images | 4,584 images | 1 + courses×3 + missions |
| Image storage | 9.8MB | 45MB | 167MB | 0.39MB per course |
| DB place and mission tables | 2.7MB | 12.4MB | 45.6MB | 13.8KB per place ([Gwangju measurements](GWANGJU-DATA-TRAFFIC-20261207.en.md)) |
| Field verification (1 person) | 9 days | 39 days | 143 days | Courses ÷ 3. Assumes walking 3 courses in the same area back to back each day (estimated 66 minutes per course, 30~60 minutes by public transit to the starting point) |
| 3D and 2D map regions | 25 | 116 | 427 | Report from the graphics lead |

Gwangju has no time records for desk work (selecting places and photo spots, cross-checking stories, and reviewing the results), so there is no basis for an estimate. Record start and end times in each course file for the 3 pilot courses. Even at the administrative neighborhood scale, the 4,584 static image files are within the Cloudflare Pages free limit of 20,000 files (see the graphics lead’s report for 3D tile files).

### 3-3. Region selection screen

**The current layout cannot fit Seoul.** Gwangju places 9 neighborhood buttons at their locations on a 380×400 city map, with 50px between buttons (`db/places/build_city.py:5`). Fitting Seoul’s 36.78km east–west span into 380px makes 1px about 97m. The average district area of 24.2km² (605÷25) is equivalent to a square about 4.9km on each side, or about 51px on the map. There is no room to space 25 buttons 50px apart, and buttons like `강남구 12` (Gangnam District 12) are wider than that gap. Making district shapes tappable would still leave below-average districts under 44px (the PRD’s tap target size).

**Proposed flow — City → Area → District**

1. **City.** `광주시` (Gwangju) and `서울시` (Seoul). For first-time players, use the browser’s approximate location to expand the closer city first. If location is unavailable, show both buttons.
2. **Area.** Show 5 buttons for Seoul’s 5 major living areas on the Seoul map (Central, Northeast, Northwest, Southwest, and Southeast). With fewer buttons than Gwangju’s 9, the existing layout rules still work. [Seoul Living Area Plan](https://mediahub.seoul.go.kr/archives/1143216)
3. **District.** Tapping an area shows its 3~8 districts as a list of buttons with course counts. Tapping a district shows its courses, with the existing nearest-first and easiest-first sorts. Even at the administrative neighborhood scale, districts average 17 courses each, so the current `다섯 개 먼저 + 더 보기` (show five first + show more) pattern still works.
4. **URL and stamps.** Store the city, area, and district in the URL in place of `?region=`. Show Seoul’s 25 district stamps grouped by area in My Records. Keep courses within district boundaries.

Districts by area (working assumption to confirm against documents on Seoul’s urban planning portal) — Central: Jongno, Jung, and Yongsan. Northeast: Seongdong, Gwangjin, Dongdaemun, Jungnang, Seongbuk, Gangbuk, Dobong, and Nowon. Northwest: Eunpyeong, Seodaemun, and Mapo. Southwest: Yangcheon, Gangseo, Guro, Geumcheon, Yeongdeungpo, Dongjak, and Gwanak. Southeast: Seocho, Gangnam, Songpa, and Gangdong. Include the district in course names (`강남구 신사동 걷기` (Sinsa-dong Walk, Gangnam District), `관악구 신사동 걷기` (Sinsa-dong Walk, Gwanak District)).

## 4. Location information and safety

### 4-1. Legal and administrative matters (beyond location-based service reporting)

| Item | Findings | Action |
| --- | --- | --- |
| Service area and reporting | The canonical spec’s list of questions for the Location Information Support Center has no question about changing the service area. | Add `서비스 지역을 넓히면 변경 신고가 필요한가` (Does expanding the service area require filing an amendment?) to the list (user, 02-588-0185). |
| Attribution | Seoul’s bus stop data uses Korea Open Government License Type 1 (attribution). Gwangju’s data and pedestrian network have no license scope restrictions. | Add an entry for the Seoul data to the licenses screen. |
| Military facilities | Article 9(1) of the Military Bases and Installations Protection Act prohibits photographing military facilities within protected zones. The Gwangju canonical spec also excluded military facilities. | Use boundary data to filter out sites in central Seoul such as the Ministry of National Defense and Joint Chiefs of Staff (Yongsan) and U.S. Forces Korea facilities. [Summary of the provision](https://www.lawtalk.co.kr/posts/116352) |
| Presidential office, foreign diplomatic missions, government buildings, and correctional facilities | These are absent from the Gwangju exclusion list. | Add them to the list of facilities to exclude. |
| Subway stations | Seoul Metro takes advance applications through its website for photographing station facilities (inquiries 02-6311-9415). [Seoul Media Hub 2023-03-23](https://mediahub.seoul.go.kr/archives/2007305) | GPS is unavailable inside stations, so place photo spots on sidewalks outside street-level entrances. Check whether mission photos require an application. |
| Areas with admission fees or opening hours | The course canonical spec requires no purchases. | Place photo spots for royal palaces, paid parks, and observation decks outside the ticketed area at locations open 24 hours. Add a legal review question about whether photography inside Hangang parks and royal palaces requires a permit for a commercial service. |
| Bystanders in photos | Participant photos are kept, and the retention period awaits the user’s decision. The share of photos that show bystanders’ faces has never been measured. | Measure the share of pilot photos that show faces and add a legal review question about whether to blur faces in the operator preview. |
| Events where participants gather at the same time | Article 66-11 of the Framework Act on the Management of Disasters and Safety covers safety management for local festivals (expected peak attendance of 1,000 or more at any one time, as summarized in the local council review materials). Ministry of the Interior and Safety guidelines on crowd safety management (2024-09-05). | Check applicability only when holding an event in Seoul with simultaneous participation. [Gangseo District Council review materials](https://gsc.gangseo.seoul.kr/cserver/data/burok/08/3B/0Q/083B0Q00.pdf) |

### 4-2. Rules for hazardous locations (proposed additions to the course policy)

| Location | Rule |
| --- | --- |
| Private property (inside apartment complexes, shops and department stores, and private campuses) | Place photo spots on land designated for roads, parks, plazas, or waterways. Check whether the land category in the continuous cadastral map can be used to filter locations. |
| Motor vehicle-only roads (Olympic-daero, Gangbyeonbuk-ro, Naebu Ring Road, and others) | Exclude them from walking routes. Article 63 of the Road Traffic Act prohibits pedestrians from walking on or crossing these roads. |
| Major roads | Cross only at marked crosswalks, pedestrian overpasses, or underpasses (keep the Gwangju rule and use crossing data from Seoul’s pedestrian network). Use Seoul’s road classifications to define major roads in place of national and provincial highway categories. |
| Median bus lane stops | Exclude them from missions (421 rows). |
| Bike paths along the Han River and other waterways | Keep photo spots off bike paths. Exclude bike-only sections from walking distance. |
| Subway stations, underground shopping centers, areas beneath elevated roads, and tunnels | Do not place photo spots there. |
| Narrow alleys that draw crowds | Do not place photo spots there. [Seoul Real-Time City Data](https://data.seoul.go.kr/dataList/OA-21285/A/1/datasetView.do) provides crowd levels for about 120 major locations every 5 minutes (API key required). Decide whether to add an operator switch that stops issuing new missions at crowded locations (user decision 8). |
| Riverside walking paths | During a heavy rain advisory or warning, the operator uses the existing bulk suspension feature to stop issuing new missions at all affected places at once. |

## 5. Plan

| Stage | Work | Acceptance criteria | Owner |
| --- | --- | --- | --- |
| 0. Decisions | User decisions 1~9 below | The PRD includes the decisions | User → product |
| 1. Support a second city | Look up course and place records by numeric ID in place of names. Scope regions, stamps, levels, rankings, today’s course, and the first course by city. Add a city parameter to the Gwangju-specific text and data rules in Section 1-3. Hold off on adding Seoul courses. | All 30 Gwangju courses retain their screens, rankings, and stamps (test all courses). Add 2 test courses for a second city to a disposable DB, including one with the same name as a Gwangju course, and verify that maps, stories, stamps, and rankings stay separate. At 390px, city and area buttons are at least 44px and do not overlap. | product (UI), server (queries), cms (data rules) |
| 2. Seoul rules and data | Seoul source data inventory and hashes, rules for excluded facilities and hazardous locations, road classifications, open-sky criteria, bus stop cross-checks, and traffic signal and uphill adjustment formulas (values in Stage 3) | Finalize the Seoul entries in the course policy. The Seoul version of the source validation command checks whether bus stops, parks, and bridges fall within the allowed distances. | product, graphics (building heights and elevation data) |
| 3. Pilot 3 courses and take field measurements | Build 1 course each along the Han River, in a residential area, and in a high-rise downtown area. Check each place in the field 3 times each on an iPhone and a Galaxy. Check whether two people can walk within the time limit, measure crosswalk wait times, and log desk work time. | Publish only places that fall within the 15m and 30m limits in at least 2 out of 3 checks on each device. If at least 80% of places qualify for publication, finalize the photo spot rules. If the rate is lower, revise the rules and measure again. If it is still below 80%, refer to user decision 7. Both people finish every segment within its time limit. (80% and 2 out of 3 are proposed thresholds.) | product + field staff |
| 4. 1 course per district | 25 courses and about 193 missions, City → Area → District screen, and 25 Seoul stamps | Field verification covers 100% of the 25 courses. Each course has a share image, a list of 3D photo spots, a region production record, a table in the data documentation, and a follow-up record (12-07 checklist for missed steps). Measure frame rates on physical devices (graphics lead). | product, graphics, server |
| 5. Expansion | Use the time per course measured in Stage 4 to decide between 116 and 427 courses | User decision | User |

### Decisions for the user

| No. | Question | Options and impact |
| --- | --- | --- |
| 1 | Whether to add Seoul and at what scale | The original customer requirements do not include Seoul. 1 course per district (193 missions, 9 days of fieldwork for 1 person) / by local living area (897 missions, 39 days) / by administrative neighborhood (3,302 missions, 143 days) |
| 2 | Whether to keep rankings, stamps, and ranks separate by city | By city, the rankings screen gains one city tab. With combined rankings, Seoul has more courses, which pushes Gwangju players down the overall rankings. |
| 3 | Rank names `광주 길잡이` (Gwangju Guide) and `광주 토박이` (Gwangju Native) | Names without city names / city-specific ranks |
| 4 | Whether to require field checks before releasing Seoul, and who walks the courses | Requiring field checks adds 9 days of fieldwork in stage 4. Without that requirement, Seoul launches with 0 field checks, as Gwangju did, and automatic approval failures only surface after players submit. |
| 5 | Add `사람이 너무 많음` (Too crowded) as a skip reason | This changes the list of reasons in PRD LQ-03 and lets us count crowded locations by skip reason. |
| 6 | Cap on Seoul bus stops | Keep 50% / lower to 25% |
| 7 | What to do if the 15m pass rate falls below the threshold in the pilot | Keep the value the user specified on 2026-12-04 and move more photo spots / set a separate radius for central Seoul in a version of the photo policy |
| 8 | Crowd density integration | This requires an API key from the Seoul Open Data Plaza. The system automatically stops issuing new missions at crowded locations. |
| 9 | City selection for first-time players | Automatically open a city based on approximate location / always let players choose |

## New requirements for Seoul

1. Scope courses, places, areas, stamps, ranks, rankings, today's course, the first course, and UI copy by city. Look up records in the course and place tables by ID.
2. A selection screen and addresses organized by city → 5 regions → district, 25 Seoul stamps, and course neighborhoods determined by district boundaries
3. Seoul source data allowlist with Seoul bus stop locations, the Seoul pedestrian network, Seoul rows from the standard datasets for parks, bridges, libraries, and museums, cultural heritage, and Seoul administrative neighborhood boundaries. Handle the 1MB cap on the bus stop file (Seoul rows total about 1.72MB).
4. Walking distance calculations for Seoul (using the pedestrian network or Seoul's 5m grid), adjustments for traffic signal waits and uphill walking, and elevation data for longitude 126 east
5. An open-sky requirement for photo spots and field checks on two devices before release
6. Additional facilities and hazards to exclude, including the presidential office, Ministry of National Defense and Joint Chiefs of Staff facilities, U.S. Forces Korea facilities, foreign diplomatic missions, government office buildings, correctional facilities, interiors of subway stations and underground shopping centers, areas that charge admission, median bus lane stops, bike paths, roads reserved for motor vehicles, crowded alleys, and private property
7. The skip reason `사람이 너무 많음` (Too crowded), if approved
8. Seoul data source credits on the license screen (Korea Open Government License Type 1)
9. Sources for place stories. Gwangju used a city government webpage (origins of eup, myeon, and dong names), the National Heritage Portal, and standard datasets. A single source for the origins of Seoul's dong names has yet to be found. Check each source's terms of use.
10. Field check staffing and schedule (9 days for 1 person at 1 course per district)
11. Course creation checklist (steps missed on 12-07 include the photo spot list, region records, shared images, tables in the data docs, follow-up records, and stories)
12. Add a question for the Location Information Support Center (changing the service area) and questions for legal review (permission to take photos in subway stations, Hangang Parks, and royal palaces, and passersby's faces)

## Items to verify

| Item | Owner | When to verify |
| --- | --- | --- |
| Actual 15m and 30m pass rates in Seoul's high-rise areas, residential areas, and riverside areas | product + field staff | Stage 3 pilot |
| Crosswalk wait times on major roads in Seoul | product + field staff | Stage 3 pilot |
| Whether land-use categories in the continuous cadastral map can filter out private property | server and graphics | Stage 2 |
| Whether taking photos in Seoul Metro stations requires an application | User (02-6311-9415) | Before stage 1 |
| Whether Google 3D building corrections currently apply in South Korea | product | Use stage 3 measurements to make the call |
| Districts in each region | product | Stage 2 (Seoul Urban Planning Portal) |
| Sources and terms of use for the origins of Seoul's dong names | product | Stage 2 |
| Seoul 3D and 2D map regions and data sources | graphics | Graphics team report |

## References (read on 2026-12-07)

- Repository references include [PRD](../PRD.en.md) · [Course policy](../QUEST-COURSE-CANON.en.md) · [Validation criteria](../QUEST-SYSTEM-CANON.en.md) · [Source data pipeline](../SOURCE-PIPELINE-CANON.en.md) · [Personal information and location data](../PRIVACY-CANON.en.md) · [Place and course data](../db/places/README.en.md) · [Operations pause and to-do list](PAUSE-TODO-PLAN-20261207.en.md) · [Gwangju field measurements](GWANGJU-DATA-TRAFFIC-20261207.en.md)
- For the nationwide bus stop cross-check, we read and counted entries in the local file `game-map/.terrain-cache/public-data/world2/15067528.bin` (Ministry of Land, Infrastructure and Transport 15067528, 2026-11-09 version, 22,328,212 bytes). We did not download a fresh copy.
- The Gwangju neighborhood cross-check used `src/features/manage-places/dong-outlines.ts` (Statistics Korea administrative neighborhood boundaries, ver20261001) and place coordinates from 30 course files
- Seoul administrative divisions · [Seoul district guide](https://www.seoul.go.kr/seoul/autonomy_sub.do) (427 administrative neighborhoods, 467 legal neighborhoods, updated 2025-08-18) · [Wikipedia entry for Seoul](https://ko.wikipedia.org/wiki/서울특별시) (area 605.25km², population 9,299,548 in 2025, citing the Ministry of the Interior and Safety, 36.78km east to west and 30.30km north to south)
- Location accuracy · [W3C Geolocation API](https://www.w3.org/TR/geolocation/) · [Android Location](https://developer.android.com/reference/android/location/Location#getAccuracy()) · [Archived GPS.gov page](https://archive.gps.gov/systems/gps/performance/accuracy/) · [Merry & Bettinger 2019](https://ideas.repec.org/a/plo/pone00/0219890.html) · [Wen, Zhang & Hsu 2021](https://arxiv.org/abs/2109.00667) · [Hong Kong Polytechnic University overview](https://www.polyu.edu.hk/rio/research-highlight/impact-stories/im0073/?sc_lang=en) · [Android Developers Blog 2020-12-07](https://android-developers.googleblog.com/2020/12/improving-urban-gps-accuracy-for-your.html)
- Walking · [Study on calculating pedestrian signal timing](https://koreascience.kr/article/JAKO200613738216816.page?lang=en) · [Seoul traffic signal operations](https://news.seoul.go.kr/traffic/archives/12356)
- Seoul data · [Bus stop locations OA-15067](https://data.seoul.go.kr/dataList/OA-15067/A/1/datasetView.do) · [Pedestrian network OA-21208](https://data.seoul.go.kr/dataList/OA-21208/S/1/datasetView.do) · [Real-time city data OA-21285](https://data.seoul.go.kr/dataList/OA-21285/A/1/datasetView.do) · [Living area plan](https://mediahub.seoul.go.kr/archives/1143216)
- Safety and law · [Subway station photography application](https://mediahub.seoul.go.kr/archives/2007305) · [Summary of Article 9 of the Military Bases and Installations Protection Act](https://www.lawtalk.co.kr/posts/116352) · [Summary of local festival safety management](https://gsc.gangseo.seoul.kr/cserver/data/burok/08/3B/0Q/083B0Q00.pdf) · [Safety guidelines for crowd incidents at large gatherings](https://cse.snu.ac.kr/api/v1/file/1730252035876_%5B%EB%B6%99%EC%9E%843%5D%20240905%20%EB%8B%A4%EC%A4%91%EC%9A%B4%EC%A7%91%EC%9D%B8%ED%8C%8C%EC%82%AC%EA%B3%A0%20%EC%95%88%EC%A0%84%EA%B4%80%EB%A6%AC%20%EA%B0%80%EC%9D%B4%EB%93%9C%EB%9D%BC%EC%9D%B8(%EB%B0%B0%ED%8F%AC%EC%9A%A9).pdf)

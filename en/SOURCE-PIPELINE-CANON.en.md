# Source Data Pipeline Canonical Spec

[안내](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../SOURCE-PIPELINE-CANON.md)

[Canonical spec](CANONICAL.en.md#document-tiers) · [PRD LQ-01·LQ-07](PRD.en.md#first-trial-scope) · [Candidate pipeline review](research/CANDIDATE-CMS-PIPELINE-REVIEW.en.md) · [Operations CMS](OPERATOR-SECURITY-CANON.en.md) · [Place data](PLACE-DATA-CANON.en.md) · [Course policy](QUEST-COURSE-CANON.en.md#course-policy)

Operators upload public data files through the CMS, and the server uses predefined rules to create place candidates without an LLM. Place administrators review the original rows, and only candidates they approve become public places. Editors use the published candidates to create course drafts. Publishing follows [Quest management and versions](OPERATOR-SECURITY-CANON.en.md#quest-management-and-versions).

```mermaid
flowchart LR
  Archive["Original file · source archive folder on the Mac"] -. Same file .-> File
  File["Public data file · uploaded by the operator"] --> Snap["Source version · name, URL, SHA-256, data as-of date · DB"]
  Snap --> Rule["Rule-based mapping · column names, Gwangju, excluded facilities"]
  Rule --> Cand["Place candidate · original row number and sample photo instructions"]
  Cand --> Review["Place administrator review · second source or on-site verification"]
  Review --> Place["Public place version"]
  Place --> Draft["Course draft · editor"]
  Draft --> Publish["Publish using the preview hash · publisher"]
```

## Roles

| Step | Role | Screen |
| --- | --- | --- |
| Upload files and approve or exclude candidates | `place_admin` | `/admin/sources`, `/admin/sources/<판본>`, `/admin/sources/candidates/<후보>` |
| Create course drafts from published candidates | `quest_editor` | `/admin/sources/<판본>` |
| Edit and preview drafts | `quest_editor` | `/admin/quests/<초안>` |
| Publish and stop new issuance | `quest_publisher` | `/admin/quests/<초안>` |

Both roles can view the list and version details. For writes, the database function rechecks the role when the request is made.

## Accepted Data

The CMS accepts three types of files. For Public Data Portal standard datasets, `db/places/get_standard.py` saves the Gwangju rows as a JSON array. For Gwangju, Gyeonggi-do geospatial data, upload the ZIP from the Public Data Portal as downloaded (`<번호>.bin` in the archive folder). The nationwide bus stop location file (22,328,212 bytes in the 2026-11-09 version) exceeds the CMS limit of 1MB. Upload the CSV produced by [Filtering bus stops](../src/features/manage-sources/cut_bus_stops.py), which preserves the original bytes of the header and only the rows where `도시명` is `경기도 광주시` (`bus-stops-41610-<정보수집일>.csv`, 138,491 bytes and 1,373 lines in the 2026-11-09 version). The command prints the SHA-256 of both files, so keep both in the archive folder. The ZIP must contain one geometry file (`.shp`), one attribute file (`.dbf`, EUC-KR), and one coordinate reference system file (`.prj`). The coordinate reference system must be Korea 2000 Central Belt (EPSG:5186). Choose a dataset from the allowlist below. The CMS rejects datasets outside the list and files that exceed 1,000,000 bytes, use a different format, or lack required columns.

| ID | Dataset | Original ID | Type | Photo location | Sample photo instructions |
| --- | --- | --- | --- | --- | --- |
| [15012890](https://www.data.go.kr/data/15012890/standard.do) | Nationwide Standard Dataset for Urban Parks | `std-park/<관리번호>` | Park | `위도` and `경도` | For each facility listed in a `공원보유시설(…)` column, `안에서 <시설>이 보이게` (Show <facility> from inside the park), plus `앞에서 공원 안쪽이 보이게` (Show the interior of the park from the front) |
| [15028196](https://www.data.go.kr/data/15028196/standard.do) | Nationwide Standard Dataset for Bridges | `std-bridge/<교량명>/<시작점 위도>,<시작점 경도>` | Bridge | If a sidewalk width is provided, 1.5m from the start point toward the end point. Otherwise, use the start point. | `앞에서 다리가 보이게` (Show the bridge from the front) |
| [15013109](https://www.data.go.kr/data/15013109/standard.do) | Nationwide Standard Dataset for Libraries | `std-library/<도서관명>` | Library | `위도` and `경도` | `앞에서 건물이 보이게` (Show the building from the front) |
| [15017323](https://www.data.go.kr/data/15017323/standard.do) | Nationwide Standard Dataset for Museums and Art Galleries | `std-museum/<시설명>` | Museum | `위도` and `경도` | `앞에서 건물이 보이게` (Show the building from the front) |
| [15120882](https://www.data.go.kr/data/15120882/fileData.do) | Parks in Gwangju, Gyeonggi-do (geospatial data) | `park/<PNU>` | Park | Park point | For each facility in the `PARK_FAC` column, `안에서 <시설>이 보이게` (Show <facility> from inside the park), plus `앞에서 공원 안쪽이 보이게` (Show the interior of the park from the front) |
| [15120675](https://www.data.go.kr/data/15120675/fileData.do) | Bridges in Gwangju, Gyeonggi-do (geospatial data) | `bridge/<FTR_IDN>` | Bridge | End of the long axis of the bridge outline. If a sidewalk width (`UBD_WID`) is provided, use a point 1.5m inward from that end. | `앞에서 다리가 보이게` (Show the bridge from the front) |
| [15120682](https://www.data.go.kr/data/15120682/fileData.do) | Building Symbols in Gwangju, Gyeonggi-do (geospatial data) | `symbol/<동쪽 m>,<북쪽 m>` | Library if the name contains library. Museum if it contains museum, art gallery, memorial hall, history museum, literature museum, or exhibition hall. | Symbol point | `앞에서 건물이 보이게` (Show the building from the front) |
| [15067528](https://www.data.go.kr/data/15067528/fileData.do) | Ministry of Land, Infrastructure and Transport Nationwide Bus Stop Locations (Gwangju rows) | `bus/<모바일단축번호>` | Bus stop (named `<정류장명> 정류장` (<stop name> Bus Stop)) | `위도` and `경도` | `<번호>번 승차장` (Boarding bay <number>) |

The Public Data Portal lists the terms of use for all eight datasets as "No restrictions on permitted use." For public places, `place_sources` records the provider, terms of use, original ID, and dataset URL.

## Storage Locations

| What | Where | Why |
| --- | --- | --- |
| Original files for public data, Ministry of Land, Infrastructure and Transport buildings (AL_D010), and terrain | Source archive folder `game-map/.terrain-cache/` on the Mac (`public-data/world2/` for standard datasets) | The complete source data takes up 5.5GB. The production database has a free limit of 1GB and uses 13MB as of 2026-12-05. |
| Map tiles and derived map files | Static deployment (`public/`) | The map does not read from the database. |
| Walking grid | Server code [walk-grid.ts](../src/entities/quest/walk-grid.ts) (320KB compressed) | The server calculates time limits for course drafts. The original files are excluded. |
| Source metadata (dataset name, download URL, version (data as-of date), SHA-256, byte count, terms of use, date received, and storage location) | Production database `source_snapshots` | The CMS shows the version and hash so operators can trace public places back to their source. |
| Parsed place candidates and their original rows | Production database `place_candidates` | Each place candidate has one row. For other rows in the file and excluded rows, only counts by reason are retained. Original rows are limited to 8,000 bytes. |
| Reviewed places, courses, and quests | Existing tables in the production database | Used for publishing and issuance. |

### Seoul Source Data

Seoul source data goes under `seoul/` in the same archive folder. It includes terrain (`dem/`), the OpenStreetMap extract for South Korea and the clipped Seoul version (`osm/`), administrative neighborhood boundaries (`admin/`), nationwide files from the Public Data Portal (`public-data/`), river, road, and district office files from the Public Data Portal (`national/<번호>.bin`), Seoul rows from standard datasets (`standard/`), Seoul Open Data Plaza files (`seoul-open/<데이터셋 번호>/`), VWorld buildings (`vworld/`), and Namsan place candidates (`places/`). The commands in [Download Seoul source data](../src/features/manage-sources/seoul/) download the files without signing in and print the byte counts and SHA-256 hashes. See the [Seoul source data collection record](records/SEOUL-SOURCES-20261212.en.md) for each file’s version, hash, and terms of use. Terms change. Check them again with `get_seoul_open.py list <번호>` whenever you download a new edition. Remove a dataset that bars commercial use from the places and match the places with other data. The cultural venue dataset (OA-15487) was [removed](records/SEOUL-SOURCES-20261212.en.md#replacing-the-cultural-venue-dataset-2026-12-26) this way.

- The build uses only files whose terms of use are "No restrictions on permitted use," Korea Open Government License Type 1, ODbL, or CC BY. Files under Korea Open Government License Types 2, 3, and 4 (no commercial use or no modifications) go in `seoul/restricted/`, which the build skips. The build also skips the National Geographic Information Institute’s continuous digital topographic map (`seoul/ngii/`). [Download record](records/SEOUL-SOURCES-20261212.en.md#national-geographic-information-institute-continuous-digital-topographic-map-downloaded-excluded-from-the-build)
- For Seoul bus stops, the Ministry of Land, Infrastructure and Transport’s nationwide file and the Seoul city bus stop location dataset count as one source because the median distance between stops with matching IDs is 0.01m. Use OpenStreetMap stops as the second source for Seoul stops (within 8m, or within 25m with the same name).
- Seoul geospatial files use several coordinate reference systems, including Bessel Central Belt (EPSG:5174, urban planning files and contour lines), EPSG:5186 (bridges, crosswalks, and traffic safety facilities), WGS84 (entrances and tables), and Web Mercator (EPSG:3857, river polygons from the Ministry of Climate, Energy and Environment and road alignments from Korea Expressway Corporation). The operations UI accepts only EPSG:5186 for geospatial imports, so add conversion rules before uploading Seoul files.

Keep original files and map tiles out of the production database. If there are multiple operators or operations move off the Mac, store originals in a separate private object store at `sources/<번호>/<SHA-256>.<확장자>`. Keep them separate from photo storage because photo backup and restore match files against photo references in the database.

## Source Versions

- The server reads the uploaded file into memory, computes its SHA-256 hash, counts its bytes, parses it according to the rules, and discards it. The server, database, and object store do not retain the file.
- The version screen shows where to keep the original, `public-data/world2/<파일 이름>`, and its SHA-256 hash. The operator puts the same file there, and the [source verification script](../db/places/check_places.py) and [source inventory](../db/places/sources.csv) verify the hash. File names may contain only English letters, digits, and `._-`.
- If the dataset already contains the same SHA-256 hash, the server returns the existing version without creating a new one. If the agency posts an updated file under the same number, the different hash creates a new version that goes through [new version comparison](#new-version-comparison).
- Each version records the data reference date (the latest `데이터기준일자` across the rows, or `정보수집일` for stops), parser version, row count, row count by exclusion reason, upload operator, and upload time.
- Source versions and candidates are retained. A published place has a lineage from candidate to place submission to published place version. That lineage lets you trace the place back to the file hash, original row number, and values in that row.

## Mapping Rules

The code is in [manage-sources](../src/features/manage-sources/datasets.ts) and [geospatial data reader](../src/features/manage-sources/shapefile.ts). The parser versions are `standard-v2` for standard datasets (adds bridge start-to-end lines to v1), `city-shp-v1` for Gwangju geospatial data, and `stops-csv-v1` for stops.

1. For standard datasets, use the row's `시군구명`, `시군구코드`, and address to keep only rows for Gwangju, Gyeonggi-do (`41610`). Count rows from Yongin and Seongnam that the download box includes as `광주시 밖` (Outside Gwangju). Gwangju geospatial data contains only Gwangju rows, so it skips this check. For stops, use only rows where `도시명` is `경기도 광주시`. Files use UTF-8, or EUC-KR (CP949) for nationwide files.
2. Coordinates must fall within latitude 37.29~37.53 and longitude 127.12~127.48. A coordinate of 0 or a nonnumeric value counts as `좌표 없음` (Missing coordinates).
3. Apply the facility exclusions in the [course policy](QUEST-COURSE-CANON.en.md#course-policy). Exclude children's parks, school libraries, university museums, and landmark buildings whose names mention a school, kindergarten, daycare center, religious facility, research building, or greenhouse, or end in `공원` (park). Count them as `뺄 시설` (Excluded facility). Expressway bridges (`도로종류` `01`) are inaccessible on foot, so count them as `걸어갈 수 없음` (Inaccessible on foot). Count landmark building rows outside the library and museum categories as `다른 시설` (Other facility).
4. A missing name or the name `무명교` (Unnamed Bridge) counts as `이름 없음` (Missing name). If an original ID repeats within a file, mark the second and subsequent occurrences as `중복` (Duplicate). For stops, a missing `모바일단축번호` or a value of 0 counts as `번호 없음` (Missing number). Replace `.` and `,` in the name with `·`, then apply the same rules used for imported courses (`UNFIT` in [course generation](../db/places/build_walks.py) covers schools, kindergartens, police, bypassed stops, virtual stops, temporary stops, stops on routes that pass through, depots, turnaround points, funeral facilities, and similar cases). A match counts as `뺄 시설` (Excluded facility). The 2026-11-09 version has 1,373 Gwangju rows, with 1,145 candidates, 125 excluded facilities, 64 missing numbers, and 39 missing coordinates (those rows contain coordinates for Gwangju Metropolitan City).
5. Generate photo targets using only the sentence patterns in the table above. Use only the facility names in the source data (drop a trailing `등` (“etc.”)) and omit restrooms. Use the Korean subject particle `이` after a final consonant and `가` otherwise.
6. Store numeric facts (park area, bridge completion year and length, library collection size, and so on) in the candidate's `facts` under their original column names and show them on the review screen. Write geospatial values such as `1.8e+02` as 180 and omit 0. To use a fact in a story on the success screen, apply the story rules in the [course policy](QUEST-COURSE-CANON.en.md#course-policy) and verify it against the source.

7. Keep geometry for matching against a second source. Store a start-to-end line for bridges in standard datasets and an outline for bridges in Gwangju geospatial data in the candidate's `shape` using latitude and longitude. All other geometries are points.

If a required column is missing or the file has no Gwangju rows, do not save a version. Do not report success after keeping only some rows.

## Review and Publication

For each candidate, the place manager sees the original row, the mapped name, type, address, and coordinates, the photo target options, the distances to nearby published places, and the distances to candidates in other datasets.

| Decision | Criteria | Result |
| --- | --- | --- |
| Approve with a second source | A candidate from another dataset refers to the same place under the criteria below. The database function measures the distance again at approval. | Published place |
| Approve after an on-site check | The operator verified the photo target and access on site. Record the date and what the operator verified in the reason. | Published place |
| Exclude | Record the reason. | Only the candidate status changes. |

A second source is a candidate from another dataset with the same type, a matching name, and geometry within 15m. To match names, remove whitespace, `·.,()-`, and `경기도` (Gyeonggi-do), `광주시` (Gwangju City), and `광주` (Gwangju). One remaining name must contain the other, with at least two characters in the shorter name. `광동교(상)` (Gwangdong Bridge, upper) matches `광동교` (Gwangdong Bridge), and `중앙도서관` (Central Library) matches `광주시립중앙도서관` (Gwangju Municipal Central Library). The [course policy](QUEST-COURSE-CANON.en.md#course-policy) specifies “when the coordinates from the two sources agree within 15m or geometry is available.” Measure distance by type as follows.

| Type | Sources to Match | Distance Measured |
| --- | --- | --- |
| Park | Standard dataset parks ↔ Gwangju city parks | Between the two points. The available data lacks citywide park boundaries, so the calculation uses points. |
| Bridge | Standard dataset bridges ↔ Gwangju city bridges | Between the start-to-end line and the bridge outline. If the line passes through the interior or touches the outline, the distance is 0m. |
| Library or museum | Standard dataset libraries and museums ↔ Gwangju landmark buildings | Between the two points. |

The code is in `source_second_source_m` in [migration 037](../db/migrations/037_source_versions.sql). The second-source list on the review screen and the approval function use the same function.

- Select the photo target from the candidate's options. The field does not accept free text.
- Reject approval if a published place with the same name is within 100m. Ignore whitespace and case when comparing names. To edit the existing place, use [place management](PLACE-DATA-CANON.en.md).
- Reject approval if a candidate with the same original ID has already been published. To update the place from a new version, edit it on the existing place screen.
- Approval calls the existing place publication function, `submit_place`, and records the place submission ID on the candidate in one transaction. A decision submitted against a stale candidate version returns a conflict.
- An approved place uses the region code selected when the operator uploaded the file. The current code is `gyeongan`.

## New Version Comparison

For a new file in the same dataset and region, compare it with the immediately preceding version by original ID. The basis is the [Candidate fail-closed behavior](research/CANDIDATE-CMS-PIPELINE-REVIEW.en.md#versions-and-hashes).

- Parsing succeeds only if every row becomes a candidate or has exactly one exclusion reason. Failed files never become versions, so detect removals only by comparing successful versions.
- If the previous version had at least 10 candidates and the new file has fewer than half as many, treat the file as truncated and do not save it (`SOURCE_SHRUNK`).
- The version screen shows added, removed, and changed candidates. A candidate counts as changed if its name, address, photo target, or facts (excluding the data reference date) change, or if its coordinates move by more than 1m. The changes and candidate lists show 100 entries per page, along with the total count and current position. Search for candidates by name.
- Published places link to their original rows in two ways. For places published by approving a source candidate, use that candidate's original ID. For places imported through `db/places`, use the original ID in the place's source record (`place_sources.external_id`) and the data URL (`/data/<데이터셋>/`). Link an imported place only if its region matches the version's region (all imported courses use `gyeongan`).
- If a published place's original ID is missing from the latest version of the dataset, flag it in the source data list, on the operations home screen, and on the place screen. Keep the place published. After checking it on site, the place manager uses [place management](PLACE-DATA-CANON.en.md) to update the place or stop issuing new quests for it.

### Impact of a new version and bulk pause of new issuance

The version screen compares the current version with the previous one. For each removed or changed candidate that became a public place, it shows how many open courses currently include the place and how many missions are in progress there. Place managers can select places, enter one reason, and pause new issuance for all selected places at once. They can also choose to cancel in-progress missions. Removed public places are selected by default. Changed places and places that are already paused are left unselected.

- The request includes the published version shown on screen for each place. Each request can include up to 50 places. The `pause_places` function locks the places in ID order. If any place no longer exists or its version has changed, the function makes no changes and returns `409 STALE_PLACE_VERSION` and the affected places. Otherwise, it pauses issuance and handles mission cancellation in the same transaction, then returns the result for each place (paused or already paused, and the number of missions canceled).
- For a single place, the `set_place_availability` function handles both pausing issuance and canceling in-progress missions. If the operation fails partway through, it cannot leave the place paused with its missions still active. Each pause is recorded in `place_availability_audit`.

### Place features affected by a new version

[Place features](#place-features-and-action-templates) store the dataset ID and source ID from the imported file. On the version screen, the comparison covers features of public places in the area covered by that version that were imported from a different file in the same dataset (a file with a different SHA-256). The screen matches candidates across versions by source ID and shows the changes below under `장소 특징에 미치는 영향` (Impact on place features). The comparison performs no writes. See [Feature impact](../src/features/manage-places/source-changes.server.ts).

| Change | Rule | UI text |
| --- | --- | --- |
| A source ID disappears and the same place gets a new ID | A source row from the previous version is missing in the new version, and a candidate found only in the new version has the same type, a matching name, and geometry within 15m (the same `source_second_source_m` threshold as for the [second source](#review-and-publication)) | For bus stop sign numbers, `번호 38297 → 99297` (Number 38297 → 99297). For other features, `원본 번호 bridge/1 → bridge/2` (Source ID bridge/1 → bridge/2) |
| A source ID disappears | No candidate in the new version has that source ID. The screen checks this even without a previous version (including when the first version is newer than the file the feature came from) | `새 판본에 없음(bus/38297)` (Missing from the new version (bus/38297)) |
| A name changes | The candidate name differs between the previous and new versions | `이름 A → B` (Name A → B) |
| A location moves | The two candidates’ photo points are farther apart than the 15m photo radius | `위치 30m 이동` (Location moved 30m) |
| An amenity is removed | The amenity feature’s `안에서 <시설>이 보이게` (Show the <amenity> from inside) appears in the previous version and is absent from the new version | `시설 목록에서 정자 빠짐` (Pavilion removed from the amenity list) |

- For each feature, the screen shows the place, the feature type and value, what changed, the current verification status, and any open courses with missions that use the value. These include feature missions at that place (`quest_identities.target_id` points to the feature) and missions whose entrance name or prompt contains the value. A numeric match cannot have an adjacent digit on either side, as in `38297번 승차장` (Boarding stop 38297) in a registered course. Features marked `현장과 다름` (Differs from on-site observations) or `현장에 없음` (Missing on site) are already excluded from mission candidates and do not appear here.
- Place managers select features, enter one reason, and click `고른 특징 현장 확인 전으로 돌리기` (Reset selected features to pending on-site verification) (`POST /api/admin/sources/<판본>/rechecks`, up to 50 at a time). The server recalculates the impact using the same rules and returns `409 STALE_FEATURE` if any selected feature is missing from the resulting list. The `recheck_source_features` function locks the features in ID order. If any feature no longer exists, the version has changed since the screen was opened, or any feature is now marked as differing from on-site observations or missing on site, the function makes no changes and returns `409 STALE_FEATURE` and the affected features. Otherwise, it records the version, change, previous verification status, reason, person responsible, and timestamp in `place_feature_rechecks` for each feature, and resets the feature to `자료만` (Source data only), pending on-site verification. For a feature already reset for the same version, it leaves the feature as is and returns `unchanged`, so retrying after a lost response has the same effect.
- Reset features reappear in [On-site verification tasks](#on-site-verification), with the change shown below the question, for example `새 판본 2026-12-01: 번호 38297 → 99297` (New version 2026-12-01: Number 38297 → 99297). The features are excluded from [Rule-based mission candidates](#rule-based-mission-candidates) with the status `현장 확인 전` (Pending on-site verification). Prepublication checks reject any feature missions already added to drafts that use those features. Missions in published courses and missions already issued stay as they are. The publisher decides whether to pause new issuance for an open course in [Course management](OPERATOR-SECURITY-CANON.en.md#quest-management-and-versions).
- On 2026-12-06, uploads to a disposable app included the actual bus stop file (a subset of the 2026-11-09 version), a copy with 38297 changed to 99297, the actual Gwangju bridge file (2025-11-20), and a copy with the Ssangnyeonggyo Bridge ID changed. The resulting feature changes were `번호 38297 → 99297` (Number 38297 → 99297) for the open Gyeongan-dong Walk course and `원본 번호 bridge/4 → bridge/90000004` (Source ID bridge/4 → bridge/90000004) for Gyeongancheon Stream. The actual files contained all source IDs for the 49 registered bus stops, 20 bridges, and 8 parks, and none were incorrectly reported as missing. [Record](evidence/cms-record.en.md)
- The system retains previous on-site verification records (`place_feature_checks`). In the super administrator’s [Change and access record](OPERATOR-SECURITY-CANON.en.md#change-and-access-records), the event appears under `장소 특징 현장 확인` (Place feature on-site verification) as `현장 확인 전으로 돌림 · 이전 상태 …` (Reset to pending on-site verification · Previous status …).

## Course drafts

Editors create a draft from the version details by selecting published candidates and choosing a program and title. The selection order determines the mission order. Each place gets one entrance sign mission. Publishing uses the existing draft version and preview hash rules.

The server calculates time limits using the distance and time limit rules in the [Course policy](QUEST-COURSE-CANON.en.md#course-policy). It makes no calls to external routing services.

1. The [Walking grid](../src/entities/quest/walk-grid.ts) divides the Gwangju bounding box (latitude 37.29~37.53, longitude 127.12~127.48) into 5m cells. The [grid generator](../src/features/manage-sources/build_walk_grid.py) marks cells using Gwangju road surfaces (15120688), Gwangju bicycle paths (15121070), Gwangju crosswalks (15120746), and OpenStreetMap paths (`walkways.json`), with the same functions and rules used for registered courses ([Course generation](../db/places/build_walks.py)).
2. The route finder searches for the lowest-cost path between consecutive places within a 400m margin around the pair. The cost per 1m is 1 on roads, footpaths, and bicycle paths, 5 off paths, 30 on major-road carriageways without an adjacent sidewalk or footpath, and 60 on major-road carriageways and medians away from crosswalks, pedestrian overpasses, and underpasses. Routes cannot exit a major-road median diagonally. The Toechon-myeon, Namjong, Docheok-myeon, Tanbeol-dong, and Ssangnyeong-dong courses use the same method.
3. The route finder measures the path, counting each 1m off paths as 1.5m, and rounds the result to the nearest 10m. For a segment with a straight-line distance greater than 10km, it multiplies the straight-line distance by 1.5.
4. The server applies the time limit formula in the [Course policy](QUEST-COURSE-CANON.en.md#course-policy) to that distance. The first place also follows the rules in that table. The implementation is `missionSeconds` in [Walking time](../src/entities/quest/walk.ts).

When a source file changes, rerun the grid generation command. The generated file header lists the SHA-256 hashes of all four sources, which must match the values in the [source list](../db/places/sources.csv). On 2026-12-05, a recalculation of 109 segments across 16 registered courses produced time limits that matched the registered values for 93 segments. The largest difference was 3 minutes. [Record](evidence/cms-record.en.md)

## Place features and action templates

To support more than one mission per place, the system stores what a place has separately from how a mission asks players to photograph it. This implements items 1 and 2 of the [Quest generation proposal](research/QUEST-GENERATION-REVIEW.en.md#5-rule-based-generation). The system stores one row per feature and does not store the original files.

**Place features (`place_features`).** For each public place, the system stores one row per feature with its type (amenity, adjacent stream, bus stop sign number, object visible from above, or sunset subject), value, verification status, and the source file it came from. [Feature sources](../db/migrations/050_feature_missions.sql) (`place_feature_sources`) records the dataset ID, title, source ID, and SHA-256 of each source file.

| Verification status | When it applies | Source file |
| --- | --- | --- |
| `자료만` (Source data only) | A park amenity listed only in the original row of an approved source candidate | The candidate’s version |
| `위치 일치` (Location match) | Both sources identify the same place, but only one provides the value. This applies to sign numbers for bus stops published through registered courses. The number comes from `모바일단축번호` (Mobile short code) in the nationwide bus stop location dataset. The Gwangju bus stop geospatial dataset has no number column, so a surveyed point within 8m ([Evidence comparison](../db/places/check_places.py)) confirms only the location | Both versions |
| `두 자료 일치` (Two sources agree) | Two different sources provide the same value. This applies when the original rows for an approved park candidate and a candidate for the same place in another dataset list the same amenity ([second source](#review-and-publication): same type, matching name, and within 15m), or when a Gwangju stream geometry and an OpenStreetMap water feature are both within 15m of a Gwangju bridge geometry and have the same name after ignoring spaces and text in parentheses | Both versions for amenities · Three files for streams (bridges, streams, and OpenStreetMap) |
| `현장 확인` (Verified on site) | A photo subject marked as verified on site during approval, a feature the place manager saved as matching in [On-site verification](#on-site-verification), or a feature added after an on-site observation with a photo | The source file for imported features. No file for manually added features (the verification photo serves as evidence) |
| `현장과 다름` (Differs from on-site observations) · `현장에 없음` (Missing on site) | A feature the place manager marks during on-site verification as different (with the observed value and reason) or missing on site (with a reason). The system records it as a source discrepancy | The file that differed from on-site observations |

- On-site verification records whether a photo taken at the place’s photo point (the reviewed entrance) shows the feature. See [On-site verification](#on-site-verification) for the procedure and records.
- Bridge and stream associations come from the `bridge_streams` table, which [Streams under bridges](../src/features/manage-sources/build_bridge_streams.py) builds using the Gwangju bridge dataset (15120675), the Gwangju stream dataset (15120865), and OpenStreetMap water features (`water.json`) in the [source list](../db/places/sources.csv). The stream ID in the bridge dataset (`RVR_IDN`) and the ID in the stream dataset (`FTR_IDN`) use different systems, so the script matches by geometry alone. It excludes streams whose names differ between the two sources or that appear in only one source. On 2026-12-06, it generated 283 rows for 282 of 559 bridges, including all 20 bridges in registered courses. For Origyo Bridge, the Gwangju data returned Usancheon Stream (0m) and Gyeongancheon Stream (1.2m), while OpenStreetMap returned only Usancheon Stream, so the script included only Usancheon Stream. When a source file changes, rerun the command and update the table through a new migration.
- `public_source_features()` uses the source IDs of public places to insert each bus stop sign number (`bus/<번호>`) and stream under a bridge (`bridge/<번호>`) once. It runs once in the migration and once whenever a source candidate is approved. The DB owner runs it again after registering new courses. It preserves existing features.
- The system retains features. If a new version of the same dataset changes a source row, a place manager can reset the feature to `자료만` (Source data only) ([Place features affected by a new version](#place-features-affected-by-a-new-version)). Missions use only features marked `현장 확인` (Verified on site). `위치 일치` (Location match) and `두 자료 일치` (Two sources agree) help prioritize places for on-site verification and do not make features eligible for missions. Features marked `현장과 다름` (Differs from on-site observations) or `현장에 없음` (Missing on site) are ineligible for missions and are excluded from rechecks.
- Missions in already published registered courses, such as the bus stop mission `38297번 승차장` (Boarding stop 38297) and the bridge mission `옆에서 다리와 하천이 함께 보이게` (Show both the bridge and the stream from the side), are sign missions created from reviewed entrances. The system does not recreate them under this rule. Rule-based missions apply only when selecting new missions.

**Action templates (`action_templates`).** Each template stores its version, action and condition category, required feature type, prompt template, judging method, difficulty (1~3), whether it requires on-site verification, and whether it is enabled. A template change adds a new version, and the system uses the highest version of each template. On 2026-12-06, the amenity, bridge and stream, and bus stop number templates moved to version 2. All feature missions use only features verified on site (PRD LQ-07). As with missions of the same form in registered courses (`안에서 파고라가 보이게` (Show the pergola from inside), `옆에서 다리와 하천이 함께 보이게` (Show both the bridge and the stream from the side), and `38297번 승차장` (Boarding stop 38297)), the server approves photos taken within 15m of the photo point if they pass file validation. An operator reviews the rest. [Photo radius](QUEST-SYSTEM-CANON.en.md#capture-radius-and-metadata) Sunset and downward-view templates are disabled because time-of-day missions are on hold and sightlines still need on-site verification (the default set by the coordinator on 2026-12-06).

| Template | Version | Required feature | Prompt template | Judging | Enabled |
| --- | --- | --- | --- | --- | --- |
| `sign/whole` | 1 | Reviewed entrance | `{장소}의 표지판 전체를 찍으세요.` (Photograph the entire sign for {place}.) | Automatic approval within 15m or operator review | Yes |
| `facility/inside` | 2 | Facility (on-site verification) | `{장소} 안에서 {대상}{조사} 보이게 찍으세요.` (Take a photo from inside {장소} with {대상} visible.) | Automatic approval within 15m or operator approval | Used |
| `pair/bridge-stream` | 2 | Stream (on-site verification) | `{장소} 옆에서 다리와 {대상}{조사} 함께 보이게 찍으세요.` (Take a photo from beside {장소} with both the bridge and {대상} visible.) | Automatic approval within 15m or operator approval | Used |
| `sign/number` | 2 | Bus stop sign number (on-site verification) | `{장소} 표지판에 적힌 {대상}번이 보이게 찍으세요.` (Take a photo showing the number {대상} on the sign at {장소}.) | Automatic approval within 15m or operator approval | Used |
| `view/below` | 1 | Subject visible below (on-site verification) | `{장소}에서 아래쪽 {대상}{조사} 보이게 찍으세요.` (Take a photo from {장소} with {대상} visible below.) | Operator approval | Unused |
| `time/sunset` | 1 | Sunset subject (on-site verification) | `해 질 무렵 {장소}에서 서쪽 하늘과 {대상}{조사} 함께 보이게 찍으세요.` (At sunset, take a photo from {장소} with both the western sky and {대상} visible.) | Operator approval | Unused |

**Feature missions.** Course drafts accept feature missions (`feature`, with a template and version, a feature, a verification entrance that serves as the photo location, and a time limit) alongside entrance sign (`entrance-sign`) and product price (`product-price`) missions. For each mission, the [mission spec validator](../src/entities/quest/server/course/mission-spec.ts) checks that the feature belongs to the place, that the template is the highest version in use and matches the feature type, and that the feature has the status `현장 확인` (Verified on site). If any check fails, the draft screen, preview, and publishing flow reject the mission and show the reason. When the course is published, the mission identifier consists of the template's action family, the place, the feature, and the condition family. The mission text inserts the place name and feature value into the template (the Korean particle depends on the final consonant). When a place is edited and the course is reopened, the mission is regenerated with the same feature and the current version of its template.

## On-site verification

Place administrators verify pending features (`자료만` (Source data only), `위치 일치` (Location match), and `두 자료 일치` (Two sources match)) by taking a photo at the photo location. The process uses administrator photos because there are no actual users yet to supply approved participant photos, and this keeps participant photos private from place administrators. On 2026-12-06, the coordinator queried the production database and found 0 on-site verifications, 49 location matches, and 20 matches between two sources.

1. **To do.** The admin menu item `현장 확인` (On-site verification) (`/admin/places/checks`) shows the number of pending features, on-site verifications, and source discrepancies for each open course. It groups places outside open courses under `코스에 없는 장소` (Places outside courses), sorted by name in groups of 50. Opening a course shows its places in course order. Each feature has a question that tells the administrator what to check. For a bus stop sign number, it shows `정류장 표지판의 번호가 54056인가?` (Is the number on the bus stop sign 54056?). For a stream, it shows `다리 아래 하천 이름이 경안천인가?` (Is the stream under the bridge Gyeongancheon Stream?). For a facility, it shows `촬영 지점에서 파고라가 보이는가?` (Is the pergola visible from the photo location?). The screen is designed for phone use on site. It shows the question and `사진 찍고 확인하기` (Take photo and verify) below the place name, or shows the result first if one has been saved. Expanding `근거 자료` (Evidence) for a feature shows its verification status, the imported file details (source name, original record number, and first 12 characters of its SHA-256 hash), and the photo's SHA-256 hash. Features on the place screen work the same way. Places without recorded features have nothing to verify and are grouped at the bottom on one line labeled `특징을 기록하지 않은 장소 N곳` (N places without recorded features), along with their course numbers. `course_check_places`, which only place administrators call, supplies the course order (since 2026-12-13, the web database account has also read `course_slots.position` for the personal course screen). On the admin home screen, `현장 확인을 기다리는 장소 특징` (Place features awaiting on-site verification) opens this screen.
2. **Photo.** `사진 찍고 확인하기` (Take photo and verify) uses the same rear camera and location capture as participant photos (JPEG with a 1280px long edge). The screen continuously shows the distance to the photo location. It enables the save button only if the location at the moment of capture is within 15m of the nearest verification entrance and the reported location error is 30m or less. The server recalculates the distance with the same formula that `locate_capture` uses for participant photos. If either threshold is exceeded, it rejects the request with `409 TOO_FAR` (including the measured distance) or `LOCATION_INACCURATE`. The place screen allows camera access only under `/admin/places/…` ([response headers](../next.config.mjs)), so links from other admin screens trigger a full page load.
3. **Result.** Select `맞음` (Matches), `다름` (Differs, requires the value observed on site, up to 60 characters, and a reason), or `현장에 없음` (Missing on site, requires a reason), then select `확인 결과 저장` (Save verification result). A match sets the status to `현장 확인` (Verified on site), and the feature immediately appears in [rule-based mission candidates](#rule-based-mission-candidates). The other two results set the status to `현장과 다름` (Differs from on-site observation) or `현장에 없음` (Missing on site). The feature is excluded from the candidates for that reason and remains under `원천 차이` (Source discrepancies) in `현장 확인 할 일` (On-site verification to-do list), alongside the file that supplied it. Once a result is saved, further verification requests for that feature return `409 FEATURE_DECIDED`. Each feature has a version, so if two people save at the same time, only one result is applied.
4. **Record.** For each verification, `place_feature_checks` stores one row with the administrator, timestamp, result, reason, value observed on site, verification entrance used, distance, location error, and the photo's SHA-256 hash, byte count, storage key, and preview version. The table has no coordinate columns. Photos and previews use the same storage and path patterns as participant photos (`<키>`, `previews/<키>.<미리보기 SHA-256>`) and pass the same file checks before saving (format, 4MB, and obstructed lens). The system deletes photos from rejected requests. The place screen and source discrepancy view show the result, administrator, timestamp, distance, reason, photo preview, and first 12 characters of the photo's SHA-256 hash. The source discrepancy view keeps the file and photo SHA-256 hash expanded because the file that supplied the value is evidence for the decision. The super administrator's [change and access record](OPERATOR-SECURITY-CANON.en.md#change-and-access-records) shows the event under the type `장소 특징 현장 확인` (On-site verification of a place feature).
5. **Adding a feature observed on site.** On the place screen, `특징 더하기` (Add feature) uses the same photo and distance requirements to add a feature type (facility, stream, or bus stop sign number) and name. The feature starts with the status `현장 확인` (Verified on site). If a feature of the same type and name already exists at that place, the server returns `409 FEATURE_EXISTS`.

After the code that uses 052 was deployed, 053 revoked the web runtime role's execute privileges on the note-only verification functions from 047 (`check_place_feature`, `add_place_feature`). The migration revoked execute privileges from every role except the owner and removed the functions from the [runtime grants](../db/runtime-grants.sql) list. The functions and existing rows remain, and as of 052, `check_place_feature` leaves features with saved results unchanged. Changes to place features are only possible through `record_feature_check` and `add_feature_on_site`, both of which require a photo.

## Rule-based mission candidates

On the course draft screen, the editor uses `규칙으로 미션 후보 만들기` (Generate mission candidates from rules) to select 1~10 public places in order, set a seed (the default is today's date in Korea), and select `후보 보기` (View candidates). The server returns [mission candidates](../src/features/manage-quests/server/candidates.ts) without writing to the database.

1. For each place, the server checks whether new issuance is enabled, the place is in the same region as the draft, and it has a verification entrance. If a check fails, the place appears with the reason and no candidates. The first verification entrance serves as the photo location.
2. The server collects the `sign/whole` mission for that entrance and pairs place features with active templates (the highest version, with use enabled) where the feature type matches the template. Only pairs with the status `현장 확인` (Verified on site) become candidates. The screen shows the other pairs separately with their verification status and reason (`현장 확인 전` (Pending on-site verification), `현장과 다름` (Differs from on-site observation), or `현장에 없음` (Missing on site)).
3. The server generates candidate text with the same function used for publishing. It calculates time limits using the selected order and the same formula as the [course draft](#course-drafts).
4. Candidates within each place are sorted by the SHA-256 hash of `씨앗:장소:양식:대상` (seed:place:template:subject). The same places, order, seed, and database contents produce the same candidates in the same order. Changing the seed changes only the order.
5. Selecting `미션으로 넣기` (Add as mission) adds the candidate as a draft mission with source `규칙` (Rule) (`origin: 'rule'`). The editor can change the time limit or photo entrance, or remove the mission. After saving, preview and publishing run the same [mission spec validator](../src/entities/quest/server/course/mission-spec.ts) used for other missions.

## Course Composer

In `/admin/quests/compose`, the editor selects a region, a time budget (15–240 minutes), place types, a stop ratio (0·25·50%), and a seed (defaults to today's date in Korea). The server builds and displays a course using rules alone. It writes nothing. If the editor likes the result, they select a program and enter a title to create a draft with the same settings, then preview and publish it as described in [Course Drafts](#course-drafts). For the participant AI's [Personal Course](USER-LLM-CANON.en.md#personal-courses), the AI chooses the places and their order, and the server calculates walking distance and course duration using the same grid and formulas as the composer. Only this screen uses the composition function (`composeCourse`).

1. Load public places in the region that are open for new issuance, along with the first reviewed entrance for each place. Keep only the selected types.
2. Use the seed's SHA-256 hash to pick a place other than a stop as the starting point. The same seed and place list produce the same course.
3. Pick the nearest remaining place by straight-line distance. Pick a stop only if adding it would keep the stop ratio within the selected limit.
4. Measure the walking route to the next place using the [walking route grid](../src/entities/quest/walk-grid.ts). Calculate the total with the estimated duration formula in the [Course Policy](QUEST-COURSE-CANON.en.md#course-policy) and stop if it would exceed the budget. Also stop at 20 places.
5. Set the estimated duration and difficulty using the rules in the [Course Policy](QUEST-COURSE-CANON.en.md#course-policy). Calculate each mission's time limit using the same formula as in [Course Drafts](#course-drafts).
6. The preview also returns a SHA-256 hash of the selected places, versions, and entrances. When creating a draft, the server recomposes the course with the same settings. If the hash differs, it returns `409 COMPOSITION_CHANGED` without saving. The saved draft has the source `rule`, just like a draft created from source candidates.

## Collecting district news

Once a day, festivals, exhibitions, performances, events and places to visit in Seoul's 25 districts are collected and made into [pages in four languages](WEB-ARCHITECTURE-CANON.en.md#district-pages) and [the map's event list](design/UI-CANON.en.md#seoul-events-on-the-map) (user instruction, 2026-12-26; [PRD](PRD.en.md#service-direction)). This runs apart from the place-candidate and course pipeline above. It does not use the production DB.

```mermaid
flowchart LR
  Gu["Sites of district offices and cultural foundations"] --> Read["Read lists and posts · keep versions in SQLite"]
  City["Seoul Open Data Plaza"] --> Merge
  Read --> Merge["Merge · join the same event · drop ended events"]
  Merge --> Say["Translate new names and notes only"]
  Say --> Page["104 pages · map list · sitemap"]
  Page --> Store["Upload to R2, fetch again and compare"]
```

- **Sites read.** One line of the [settings](../src/features/manage-sources/districts/sources.json) per site gives the list address and the shape of post addresses. A site that is not read has its reason under `closed`.
- **Courtesy.** Each site's robots.txt is read first, and an address it blocks is not fetched. A site gets one request at a time, more than 1.2 seconds apart, or the longer delay its robots.txt states. Sites that ask for a sign-in or a human check are not read. Requests carry nothing that identifies the user or the project.
- **What is shown.** Only the name, dates, times, venue, price and original address appear on the pages. Most district posts are under KOGL Type 4, so their text and pictures are not copied. The pages received stay in the SQLite archive inside the private R2 state bucket (`locationquest-districts-state`) and are never published. Pictures and attachments are not downloaded.
- **Failure.** When a site cannot be read or its list is empty, what was received earlier is used until each event ends, and the day it began to fail is recorded. Nothing is overwritten with zero events. When one district fails, the others go on.
- **Schedule.** GitHub Actions server workflows ([daily collect & publish](../.github/workflows/seoul-districts-daily.yml), [recover](../.github/workflows/seoul-districts-recover.yml), [weekly maintenance](../.github/workflows/seoul-districts-maintenance.yml)) run [the daily command](../src/features/manage-sources/districts/daily.mjs) under a shared concurrency group (`seoul-districts-pipeline`) and R2 distributed lock ([state sync](../src/features/manage-sources/districts/state-sync.mjs)). Each runner pulls and SHA-256-verifies the SQLite state and address book from private R2, then commits a verified `VACUUM INTO` snapshot with monotonic append-only row-count guards and CAS manifest updates. Public pages upload directly via the [R2 S3 client](../src/features/manage-sources/districts/r2-s3.mjs) without `wrangler`. The Mac `schedule.sh` launchd setup is deprecated, keeping `schedule.sh run` for local debugging only.
- **Watch.** The state is uploaded to `/seoul-events/health.json` whenever collection, publication, search check or backup finishes. A [GitHub workflow](../.github/workflows/seoul-districts-watch.yml) reads that file at 07:00 KST and reports not run, not finished and failed separately. It also reports when `/seoul-events/map.json`, the file the map reads, has no events or no places. On failure, the [alert sender](../src/features/manage-sources/districts/alert.mjs) posts to the configured HTTPS webhook. Counts and failures per district are under `서울 자치구 소식` (Seoul district news) on the operations screen `/admin/sources`.

| Time (Korea) | Task |
| --- | --- |
| Daily 03:17 | Collect, store, translate, build pages, upload to R2 ([daily workflow](../.github/workflows/seoul-districts-daily.yml)) |
| Daily 06:17 | Recover. Continues what is left, only when collection or pages are incomplete ([recover workflow](../.github/workflows/seoul-districts-recover.yml)). |
| Daily 07:00 | Public health watch and alert ([watch workflow](../.github/workflows/seoul-districts-watch.yml)) |
| Monday 00:17 | Search check. Compares the titles, addresses and structured data of the uploaded pages with the public address ([maintenance workflow](../.github/workflows/seoul-districts-maintenance.yml)). |
| Sunday 09:17 | R2 weekly backup and restore check ([maintenance workflow](../.github/workflows/seoul-districts-maintenance.yml)) |

### Collection and storage

By user instruction of 2026-12-27, everything is received again every day and stored as versions. [Collection](../src/features/manage-sources/districts/collect.mjs) · [Rules](../src/features/manage-sources/districts/rules.mjs) · [Storage](../src/features/manage-sources/districts/store.mjs) · [Tests](../src/features/manage-sources/districts/collect.test.mjs)

- **One run a day.** Each date has one key, and only one run is open at a time. A run that stopped midway receives only what is missing. A failure while building the pages does not undo a successful collection.
- **Range.** Lists are read until a page has no new post, up to 20 pages. The details of every post seen are received again every day. Posts that do not concern visitors, such as recruitment, job and official notices, keep only their title, and their details are not received. Many of them contain names and phone numbers.
- **One request.** No answer within 12 seconds or more than 3 MB is a failure. Redirects are followed twice at most, within the same site.
- **Retries.** 408, 429, 5xx and timeouts are tried again after 30 seconds and 2 minutes, with up to 20% jitter. The third failure is left for a person. Answers of the wrong type, size or address are not requested again. Three connection timeouts in a row stop that site for the day.
- **Judgement.** Posts are new, changed or unchanged. View counts and days remaining do not count as content, and the modified date stays when the content is the same. A post missing from two complete runs in a row of its source is gone. When a list drops to zero, or to less than half of ten or more, the source is recorded as failed and missing posts are not counted.
- **Storage.** A SQLite file holds sources, runs, tasks, attempts, pages, posts, versions, sightings, and the append-only AI call ledger (`ai_calls`). The result of one request is one transaction. Versions, pages, and AI call rows are append-only. Pages are compressed, and identical content is kept once. Runners pull and verify the compressed DB and manifest from the private R2 state bucket (`locationquest-districts-state`), and abort commits if any append-only table shrinks. City and public-data feed JSON files are synced under `state/feeds/`.
- **Complete.** The run succeeded, has an end time, read every source and has no errors.
- **Backup.** Every Sunday a `VACUUM INTO` copy is made, reopened to compare row counts and hashes of every table, and stored in R2 under `backups/districts-YYYY-MM-DD.sqlite.gz` with its manifest. The latest four are kept. After a failure it is tried again 30 minutes and 2 hours later the same day. [Code](../src/features/manage-sources/districts/backup.mjs) · [State sync](../src/features/manage-sources/districts/state-sync.mjs)

### Event and place tables

Events and places taken from the posts and the city's data are kept in the same SQLite file (user instruction, 2026-12-27). The 104 pages and the map file are made from these tables. [Code](../src/features/manage-sources/districts/records.mjs) · [Tests](../src/features/manage-sources/districts/records.test.mjs)

| Table | Holds |
| --- | --- |
| `events` | Name, kind, dates, times, venue and coordinates, price, district, organiser's address, state, first and last day seen |
| `event_versions` | A version of the event added each time its content changes, with the posts it was based on |
| `event_sources` | The posts an event came from and their list and detail versions. When several posts become one event, all are linked. Rows from the city's tables carry the table name and row number. |
| `places` | Name, kind, coordinates, opening hours, closing days, admission, directions, address, source, first and last day seen |
| `place_versions` | A version of the place added each time its content changes |

An event is listed (`open`), cancelled (`cancelled`), postponed (`postponed`), over (`ended`) or no longer in its source (`gone`). A row merged into another event is also `gone`. Versions cannot be changed or deleted.

### Positions of places

The tourism data (OA-21050, 21051, 21052) has no coordinates. Positions are [looked up by name and address](../src/features/manage-sources/districts/addresses.mjs) in an [address book](../src/features/manage-sources/districts/address_book.py) made from the map's own sources. No outside service is asked.

- **Order.** If OpenStreetMap has the same name close to the parcel of the address, that position is used. Otherwise the parcel of the road address is used, then the parcel of the lot number. The building register links road addresses to parcels, and the cadastral map gives the parcel's position.
- **Rejected positions.** On a parcel larger than 30,000 m², the name or the building's address must match as well. If the road address and the lot number point to places far apart, neither is used. A place without a position appears in lists but not on the map.
- **Coordinates in the source.** Where a source such as the standard data gives coordinates, those are used. If the tourism data lists the same place, the position found by address is replaced with them.
- **Accuracy.** On 2026-12-27, 853 of 873 places were found. Compared with the coordinates in the national standard data, the same method differs by a median of 6 m for 192 traditional markets and 16 m for 158 museums. Twelve sites on large grounds, such as facilities in universities and Olympic Park, differ by more than 300 m.
- **Rebuilding.** After a new edition of the cadastral map or the building register, run `python address_book.py <game-map/.terrain-cache/seoul> <the repository's .git>/locationquest/address-book.sqlite` with the [map tools' Python](../game-map/README.md). It takes about three minutes and the file is 103 MB. `schedule.sh install` copies a newer file to the storage folder. If neither place has one, it prints the reason and stops, leaving the previous schedule in place.

### Processing district news

[Rules](../src/features/manage-sources/districts/facts.mjs) read dates and venues from labelled values such as `기간` (period), `장소` (venue) and `요금` (price). A posting date is never used as an event date. Posts whose dates cannot be read, ended events, residents' classes, recruitment, job notices, online events, and rows lasting more than three years are left out. A date without a year is used only when exactly one year fits its weekday and the post has been on the first page of its list. When names and dates match within a district, they are [joined into one event](../src/features/manage-sources/districts/gather.mjs) and the organiser's post comes first. Coordinates come only from the city's data, or from past events at a venue of the same name whose positions lie within 150 m. An event without coordinates is listed but not marked on the map.

### The life of a news item

[Collecting](../src/features/manage-sources/districts/collect.mjs) and [finding changed dates](../src/features/manage-sources/districts/changes.mjs) compare today with what was shown yesterday. [Test](../src/features/manage-sources/districts/changes.test.mjs)

| What happened | What is done |
| --- | --- |
| Gone from the list | When the event has not ended, its post is read separately. If it is still there, the event stays until it ends. If it was deleted or another post answers, the event is removed that day. If there is no answer, what was received earlier is used. In lists whose posts have no address of their own, the event is removed after two absences in a row. |
| Dates changed | The new dates replace the old ones, and the old ones are shown beside them for seven days. Dates that appear only in the post are also updated the next day. |
| Cancelled or postponed | On the day it is announced, the event leaves `On now`, `Coming up` and the map, and stays under `Cancelled or postponed` until its original last day. A separate cancellation post is matched by name. A post of the same name that came later counts as the event being held again. |
| Ended | Removed the next day. |

This year's dates are never guessed from last year's.

### Public service reservations

From Seoul's cultural reservations (OA-2269), only what a visitor can book alone is taken. The name must mention a guided tour, a docent, a tour, a viewing, a performance or traditional crafts; the audience must be open to all or include adults; and booking must be open or about to open. Group, toddler, children's, education and recruitment entries, kids' cafes, care centres, library programmes and entries for Korean nationals only are left out. The same tour at the same place, posted anew each month, is joined into one.

### Sources covering several districts

They are listed under `citywide` in the [settings](../src/features/manage-sources/districts/sources.json). [Tests](../src/features/manage-sources/districts/citywide.test.mjs)

| Source | Events listed | What decides the district |
| --- | --- | --- |
| Visit Seoul | Festivals, exhibitions and shows chosen by the Seoul Tourism Organization | Address in the article |
| National Museum of Korea | Current exhibitions | Yongsan-gu |
| National Folk Museum of Korea | Special exhibitions | Jongno-gu |
| National Museum of Modern and Contemporary Art | Current and upcoming exhibitions | Seoul branch is Jongno-gu, Deoksugung branch is Jung-gu. Gwacheon and Cheongju are left out. |
| Ministry of Culture, local festivals | Current and upcoming festivals in Seoul | Host area |
| Royal Palaces and Tombs Center | Events at palaces, Jongmyo and royal tombs | Name of the palace or tomb |

Only the name, dates, times, venue, price and original address are listed. Descriptions and pictures are not copied. Hours that differ by weekday stay empty when the weekday cannot be read. When the English or Japanese edition of Visit Seoul has the same event number, its name and address are used, and German is translated from the English name. Sources give different districts for a large festival, so events with the same name and dates are one event even when the district differs.

### Nearby districts and annual festivals

Two more lists keep the pages of districts with few events from being empty. Neither is counted among the district's events or put on the map or in the structured data. [Tests](../src/features/manage-sources/districts/nearby.test.mjs)

- **Events in nearby districts.** Only districts with fewer than eight events have this list. It takes events in other districts within 7 km of the middle of the district, [nearest first and up to six](../src/features/manage-sources/districts/nearby.mjs), with at most three per district and two per venue. The middle of a district is the median position of the venues where its events were held.
- **Annual festivals.** Festivals listed in the city's event data [under the same name in two or more years](../src/features/manage-sources/districts/yearly.mjs) and held within the last year. Only the last dates and the venue are given, with a line asking visitors to check the next dates with the organiser. A festival whose new dates are out appears only in the event list.

### Events and places across Seoul

The [Hangang collector](../src/features/manage-sources/districts/hangang.mjs) reads every page of [current and upcoming events](https://hangang.seoul.go.kr/www/eventMng/list.do?mid=538) and checks the dates for [sledding](https://hangang.seoul.go.kr/www/contents/757.do?mid=506) and [swimming and splash pools](https://hangang.seoul.go.kr/www/contents/774.do?mid=505). It keeps event names, dates, hours, venues, coordinates supplied by Seoul, fees and source links. Descriptions and images covered by KOGL Type 4 stay on the original site. Each park gets a separate listing for a festival held in several parks. A pin applies only to the venue it identifies. The notice gives no coordinates for the sledding hills, so they are placed at the Ttukseom and Yeouido swimming pools in OpenStreetMap. The data is received with the daily collection, and a detail page or facility that cannot be read is added to the problem list on the operator screen. The collector removes the festival suffix before comparing individual programme names.

Tables of the [Seoul Open Data Plaza](https://data.seoul.go.kr) are received without an API key ([code](../src/features/manage-sources/districts/seoul-open.mjs)). When a table has fewer rows than the set minimum, the table received earlier is used.

| No. | Data | Terms | Values used |
| --- | --- | --- | --- |
| OA-15486 | Seoul cultural events | KOGL Type 1 | Name, dates, times, venue, coordinates, price, address |
| OA-2269 | Seoul public service reservations, culture | No restriction | Name, dates, times, venue, coordinates, free or paid, booking address |
| OA-21050 | Seoul sights (Korean, English, Japanese) | No restriction | Name, address, hours, closing days, directions |
| OA-21051 | Seoul nature (Korean, English, Japanese) | No restriction | As above |
| OA-21052 | Seoul culture (Korean, English, Japanese) | No restriction | As above |

#### Original addresses in tourism data

Seoul Open Data Plaza's `POST_URL` is a tourism detail address and `CMMN_HMPG_URL` is the website field in the source data. `POST_SN` identifies an individual language row. The shared item identifier in the Visit Seoul address ties the language rows together. The collected data preserves the original address and the [review file](../src/features/manage-sources/districts/place-link-review.json) records the outcome.

When choosing a public address, match the place ID and the current address against the review. Hide an address when a GET request ends in 404 or 410. Access restrictions and connection timeouts do not count as missing pages. When the provider changes the original address, the old decision no longer applies. Remove a missing result when the same address again serves the detail for that place.

Find replacements on the publisher's or operator's official website. Check the name, address and language. Record the Visit Seoul item identifier when it stays the same after a URL change. If the identifier or publisher changes, corroborate the specific facility or event as well as the name and address. A homepage, search page or general directory does not replace an item page. Use a confirmed replacement for its language. German can reuse a confirmed English address. The [publication code](../src/features/manage-sources/districts/place-links.mjs) applies the review and preserves the collected data and stored place record.

### Hours of museums, traditional markets and palaces

Places missing from the tourism data, and fields it leaves empty, are filled from other public sources, received with the daily collection. [Standard data](../src/features/manage-sources/districts/standard.mjs) · [Palaces](../src/features/manage-sources/districts/royal.mjs) · [Wording](../src/features/manage-sources/districts/opening.mjs) · [Test](../src/features/manage-sources/districts/standard.test.mjs)

| Source | Terms | Values used |
| --- | --- | --- |
| data.go.kr `15017323`, national standard data on museums and galleries | No restriction | Name, address, coordinates, hours, closing days, adult admission, website |
| data.go.kr `15012894`, national standard data on traditional markets | No restriction | Name, address, coordinates. The source has no hours |
| [Royal Palaces and Tombs Center, opening hours](https://royal.khs.go.kr/ROYAL/contents/R702000000.do) | Facts only | Hours of palaces and royal tombs by month, last entry, closing day |

- **Receiving.** Standard data is requested the same way as by the download button on its page, and phone number columns are dropped on arrival. If there are fewer Seoul rows than the set minimum, or the palace page has changed its layout, the data received earlier is used.
- **Rows left out.** Museums whose reference date is more than two years old, places that are closed for now, and seasonal rows such as `(11월~2월)` outside their months are not listed.
- **The same place.** If a name is the same within a district, or nearly the same within 400 m, only the empty fields of the tourism entry are filled. Different markets with similar names, such as `평화시장` and `신평화시장`, stand side by side, so markets are matched only by an identical name.
- **Palaces.** Twelve palaces and royal tombs show this month's hours and closing day in place of the tourism text. Jongmyo also names the days when visits are by guided tour.
- **Wording.** Hours, closing days and admission are written from set phrases in four languages. A closing day that cannot be fully read appears only in Korean, on the Korean page and the map. Notices such as "hours may change" are removed from the tourism hours.
- **Admission.** A price of 0 in the source covers both free museums and those whose price varies by exhibition. Only prices above 0 and places that say they are free are shown.

### Events from the Korea Heritage Service and the standard data

These add events missing from the district and city data. They are received with the daily collection. [Heritage code](../src/features/manage-sources/districts/heritage.mjs) · [Standard data code](../src/features/manage-sources/districts/standard.mjs) · [Test](../src/features/manage-sources/districts/heritage.test.mjs)

| Source | Terms | What is received |
| --- | --- | --- |
| [Korea Heritage Service event list](https://www.khs.go.kr/html/HtmlPage.do?pg=/publicinfo/pbinfo3_0202.jsp&mn=NS_04_04_03#eventApi) | Facts only | Seoul rows for this month and the next: heritage nights, and activities and tours at old houses and historic sites |
| data.go.kr `15013104`, national standard data on festivals | No restriction | Seoul rows |
| data.go.kr `15013106`, national standard data on performances and events | No restriction | Seoul rows |

- **Not kept.** Contacts and descriptions in the heritage list and phone numbers in the standard data are not stored.
- **Dates in the heritage list.** The source has one row per open day. The nearest day from today and the days that follow it without a gap become one event. Heritage nights are posted again when their dates change, so the latest row is used.
- **Audience.** Only events open to anyone, the general public, adults or foreign visitors are listed. Events for schools or residents and guide training are left out.
- **Rows without real open days.** In the standard data, a row that is not an exhibition but spans more than 45 days describes a season's programme and is left out. When a district gives the same time in nearly every row, that time is not used.
- **When dates differ.** Many of these rows were filed up to a year ahead. If the district or city data has the same event within two months, its dates are used.
- **An empty list.** The heritage list is empty in winter. That is not treated as a failure.

### Translating district news

Event names and venues are translated into English, Japanese and German, and the hours, closing days and directions of places from English into German, and the names of museums and markets that have no foreign name into all three ([code](../src/features/manage-sources/districts/tongues.mjs)). An LLM is used for nothing else.

- Calls the official Google Gemini REST HTTPS API directly via `fetch()` (`gemini-3.5-flash-lite` default, configurable via `LQ_GEMINI_MODEL`, validated against `^gemini-[a-z0-9.-]+$`). The API key `GEMINI_API_KEY` is sent only in the `x-goog-api-key` header and redacted from logs and error records. Hard KST daily caps enforce at most 200 new texts, 8 calls (`LQ_GEMINI_MAX_DAILY_CALLS`), and 100,000 tokens (`LQ_GEMINI_MAX_DAILY_TOKENS`), with every call logged in `ai_calls`.
- A translated text is remembered by the hash of its original and never asked again.
- A language's text is discarded when it has a number the original lacks, misses a number of three or more digits, keeps Korean letters, or is too long. After three discards the original stays.
- When the daily limit is reached, `GEMINI_API_KEY` is absent, or a transient failure occurs, the original is shown and the text is translated the next day. `401` and `403` responses abort remaining batches immediately. [Test](../src/features/manage-sources/districts/daily.test.mjs) · [Translation test](../src/features/manage-sources/districts/tongues.test.mjs)
- Names of traditional markets are written by sound, not by meaning, followed by `Market`, `市場` or `Markt` (`Mangwon Market`, `望遠市場`, `Mangwon-Markt`). Any other form is discarded and asked again, and so is an English or German name that does not begin with the [sound in Revised Romanization](../src/features/manage-sources/districts/roman.mjs).
- An English or Japanese name set by the organiser is used as it is.
- For a place's opening hours, closing days and directions, if there is no English text or a foreign-language field contains Hangul, translate from the Korean (under 400 characters). Such a field is treated as missing.
- A name discarded three times is written into the [hand-written names](../src/features/manage-sources/districts/name-words.json), and opening hours or closing days that stay untranslated go into the [hand-written guide text](../src/features/manage-sources/districts/guide-words.json). When the pages are built, both are read before the translation memory, and the [same tables](../src/features/manage-sources/districts/mend.mjs) replace Korean left in data already received.
- Pages show the Korean original under a foreign name and say at the bottom that names without an official translation are machine translated. Dates, prices and coordinates are not sent to the LLM; rules write them.

## LLM

The place-candidate and course pipeline uses no LLM. Only [the names and short notes of district news](#translating-district-news) are translated by one. Rules and human choices determine place names, what to photograph, coordinates, and time limits. To use an LLM to write mission copy or stories about places later, implement all of the following requirements, then update this canonical spec and the PRD before using the LLM. The basis is [Candidate's validation approach](research/CANDIDATE-CMS-PIPELINE-REVIEW.en.md#4-where-the-llm-is-used-and-how-evidence-is-tracked).

- The input is an immutable bundle containing only the source version IDs and the candidates' original rows. Store the bundle hash, model, prompt version, and raw output.
- Attach a source version ID and an excerpt of the original value to each output sentence. The server checks that the excerpt appears verbatim in the original row and that all numbers and high-risk wording appear there. It discards the output if any check fails.
- Do not use LLM output to set coordinates, what to photograph, or time limits.
- Copy that passes validation still requires human approval before publication. The pipeline above works the same way with the LLM turned off.

## Validation

The [source data test](../verification/check_source_pipeline.py) uses a disposable DB and a local app to verify rejection of accounts without a role and requests from another origin, version records with no file contents column, reuse of versions with the same hash, original rows for each candidate, exclusion reasons, the Gwangju spatial data ZIP, rejection of a second dataset whose type, name, and geometry do not match, comparison of bridge lines with outlines, field verification approval and public place creation, rejection of duplicate approvals, version conflicts, comparison with the previous version and flags for missing public places, rejection of files that reduce the candidate count by more than half, and course drafts created by editors. The [runtime role test](../verification/check_runtime_roles.py) verifies that the web runtime role cannot write directly to `source_snapshots` or `place_candidates` and that the photo checker cannot query candidates. The [version impact and bulk suspension test](../verification/check_place_batches.py) verifies rejection of the entire request when it includes changed versions and rollback of place suspensions when mission cancellation fails. The [new version test](../verification/check_source_editions.py) uses a CP949 file with registered stops and 110 test stops → a UTF-8 file with one number changed, and a registered bridge file → a file with one number changed and a location moved by 30m. It verifies four stop exclusion reasons, candidate pagination in batches of 100 and name search, flags for missing registered places, changes to feature numbers and original source numbers, location shifts, missing facilities, and open courses that use those values. It also verifies rejection of requests from another origin, requests without a reason, unchanged features, and old versions. It checks resetting a field-verified number to its pre-verification state and resubmitting it, new-version rows in the field verification task list, exclusion of rule-based candidates, superadmin records, and rejection of direct writes by the web runtime role. The [feature and composer test](../verification/check_features_composer.py) verifies candidate facility features, concurrent field verification, identical courses for identical requests, and rejection of saves when the preview has changed. The [field verification test](../verification/check_feature_field_checks.py) verifies the task count and questions for each course. It checks rejection of missing location, 40m distance, 45m location error, obscured photos, non-photo files, missing photos, mismatch reports without a field value, absence reports without a reason, version conflicts, and requests from another origin, and checks that rejected requests leave no photos or rows behind. It verifies that records include the person responsible, the photo's SHA-256 hash, and the distance, and have no coordinate columns. It also checks the sequence from exclusion before verification → candidacy after a match → permanent exclusion after a mismatch or confirmed absence, differences in source data, a single record from concurrent verification, and superadmin records. On the course screen, it checks that questions and buttons appear before `근거 자료` (Supporting Data) and that places without features are grouped at the bottom. It also verifies that calling the two functions from 047 as the web runtime role returns `permission denied` and that the statement in 053 revokes execute permissions that were granted again.

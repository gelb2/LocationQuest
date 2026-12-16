# Chapter 1-2. Cross-checking sources, source priority, and decision process

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../records/briefing-20261209/sources-crossval.md)

[Record](../../CANONICAL.en.md#document-tiers) · 2026-12-09 · [LocationQuest PRD](../../PRD.en.md) · [One-page technical briefing](summary.en.md)

2026-12-09 · Baseline commit on develop `9f5c65e8` (2026-12-09 13:39 KST) · See the [Numbers Ledger](LEDGER.en.md) for definitions and evidence behind the figures

A place is published only when two independent sources point to the same location. For bus stops, a point in the Ministry of Land, Infrastructure and Transport’s national list must be within 8m of a Gwangju survey point. For parks, bridges, and buildings, two sources must agree on type and name, and their locations must be within 15m of each other or one source’s point must fall inside the other source’s geometry. When sources disagree, surveyed and statutory public data take precedence (Gwangju geospatial data and ministry building data). OpenStreetMap fills gaps in public data. Satellite data (Copernicus elevation and ESA land cover) are used only outside the city boundary and for water surface elevations. There were no field measurements to determine “which source is more accurate.” The measurements show differences between sources, and there were 0 field checks across all 232 places.

Comparing two sources is like an app checking whether two server responses refer to the same record. If they match, the app uses the record. If it appears in only one source, the app holds it for manual review. See [Chapter 1 terminology](sources.en.md#terms) for definitions of second source, location match, and source ID. “Today’s count” means the figures recalculated on this Mac mini on 2026-12-09 using files from the baseline commit and the source files.

## 1. Cross-checks

### 1-1. Checks before publishing places

| Check | Source A ↔ Source B | Method | Tolerance | Passed | Failed or held | Evidence |
| --- | --- | --- | --- | --- | --- | --- |
| Bus stop location | National bus stop list (Ministry of Land, Infrastructure and Transport) ↔ 1,117 Gwangju bus stop survey points | Distance from each national list point to the nearest survey point. Names are excluded from the comparison | 8m | Route generation criteria: 621 of 1,184 rows with an ID and no excluded facility type (the basis for the current routes). Admin screen candidate criteria: 603 of 1,145 stops inside the bounding box (today’s count) | Under the route generation criteria, 563 stops are outside 8m. The difference of 18 stops between the two criteria comes from stops outside the bounding box | `confirmed` in [route generation](../../../db/places/build_walks.py) |
| Parks | National Urban Park Standard Dataset ↔ Gwangju park points | The types match, one name contains the other after removing spaces, symbols, and `광주시` (Gwangju City), with at least two characters, and the two points are within 15m | 15m | 22 of 46 standard dataset candidates and 22 of 113 Gwangju candidates | Same-name matches were 16.5m (Jangji No. 1 Small Park), 16.6m, 19.8m, 20.4m, and 22m apart. The threshold stayed the same | [CMS record](../../evidence/cms-record.en.md#second-sources) |
| Bridges | Start-to-end lines in the National Bridge Standard Dataset ↔ Gwangju bridge outlines | Distance is 0m if the line crosses or touches the outline | 15m | 40 of 87 standard dataset candidates and 39 of 279 Gwangju candidates | 47 had no matching bridge. Either no bridge had a matching name (Taejeon IC Ramp Bridge and Gyeongan Bridge (upper) and (lower)), or bridges with matching names were 138m~1.4km apart (Guyang Bridge, Taejeon Bridge, Ohyang Bridge, Neukhyeon Bridge, and Yongsu Bridge) | Same |
| Libraries and museums | Standard datasets ↔ Gwangju landmark building points | Distance between the two points | 15m | 5 of 16 libraries, 3 of 6 museums, and 8 of 26 landmark buildings | Remaining candidates require field verification for approval | Same |
| Places in the route file (128 manually selected rows) | 24 parks: Gwangju parks ↔ 11 standard dataset entries, ↔ 12 OSM park geometries, ↔ 1 sports facility · 32 bridges: Gwangju bridge geometries ↔ 32 overlapping OSM roads · 62 buildings: 62 Gwangju landmark building points inside ministry building geometries (with 15 parcel IDs from the building register and 6 from the public building inventory as additional evidence) · 9 OSM places · 1 national heritage site: OSM parcel center ↔ Korea Heritage Service coordinates | Point inside geometry, overlapping geometries, or distance between two points | 15m or a geometry match | All 128 rows list a source pair in the evidence column (today’s count) | Protected trees with only parcel coordinates, unnamed stream covers, and survey control point plaques from 2006 were excluded because “their current presence could not be verified” | [Place list](../../../db/places/landmarks.csv) |
| 15 manually entered places | 8 places on the Gyeongancheon Stream Loop and 7 on the Namhansanseong Fortress Gate Walk ↔ OSM geometries with the same IDs | One line in the route file explains why each place was published. There is no second source record | — | All 15 places are within the allowed distance of their OSM geometries | No rows in the place list | [Place and route data](../../db/places/README.en.md#source-verification-results) |
| Photo location ↔ original record | Coordinates in the route file ↔ original row for the place | Distance to the original geometry or point | Stops 0.5m, parks 1m, bridges 2m, buildings 3m, OSM 15m | All 232 places passed (today’s count) | 0 | [Evidence cross-check](../../../db/places/check_places.py) |
| Place story ↔ source document | One line of factual text on the success screen ↔ the file cited as its source | Look for exact matches for numbers, stream names, and words in the evidence column. For standard datasets, check only rows within 300m of the place or rows that contain its name | Exact text match | 82 lines (today’s count) | Facts without a match were removed from the stories. 150 places have no story | Same |
| Streams under bridges | Gwangju bridges ↔ Gwangju streams ↔ OSM water | Both stream datasets must show a stream within 15m of the bridge geometry with the same name, ignoring spaces and text in parentheses | 15m · matching names | 283 lines across 282 of 559 bridges | Excluded when the names differ or the stream appears in only one dataset | [Source pipeline canonical spec](../../SOURCE-PIPELINE-CANON.en.md#place-features-and-action-templates) |
| Source files ↔ manifest | Archived files ↔ SHA-256 hashes in the source data manifest | Compare hashes | Exact match | 65 files (today’s count) | 0 | Same |
| New version ↔ previous version | New file for the same dataset ↔ last successful version | Use source IDs to detect additions, removals, and changes (name, address, movement over 1m, photo target, or fact) | Reject saves when fewer than half the candidates remain | Tests with actual bus stop and bridge files did not incorrectly flag registered places as removed | Rejected a file that kept only 15 parks | [CMS record](../../evidence/cms-record.en.md) |

### 1-2. Checks when building the map

| Check | Source A ↔ Source B | Result | Evidence |
| --- | --- | --- | --- |
| Building heights | Registered heights in ministry building data ↔ registered floor counts ↔ display estimates | Of 65,406 buildings from public data in the terrain tiles, 37,153 (56.8%) use registered heights, 13,040 (19.9%) use registered floor counts, and 15,213 (23.3%) use estimates because neither value is available (today’s count). See [Chapter 2-2](buildings-method.en.md) for the height formula | `heightQuality` in the building layer file |
| Building footprints | Ministry buildings ↔ OSM buildings | OSM supplies 1,901 buildings only where ministry footprints are missing. Of these, 504 use OSM heights, 23 use OSM floor counts, and 1,374 use estimates (today’s count) | Same |
| Alternative building height source | 3D-GloBFP model heights ↔ registered floor counts | Excluded because the model could not distinguish floor counts ([Chapter 1, section 1-2](sources.en.md#1-2-source-data-we-received-but-do-not-use)) | — |
| Buildings on the first map | OSM footprints ↔ Gwangju building register ↔ tenant floor numbers in the business dataset | Parcel IDs linked the sources to fill in missing heights. Ministry building data later replaced them. See [Chapter 2-2](buildings-method.en.md) for the counts and method | — |
| Bridge dimensions | Length in the Gwangju bridge register ↔ bridge outline | Gyeongan No. 1 Bridge has a registered length of 180m and a 40 × 12m outline. The name sign goes on the long side of the outline | [Terrain data canonical spec](../../design/TERRAIN-DATA-CANON.en.md) |
| Bridge names | Gwangju bridges ↔ OSM bridges | The bike path bridge for Gwiyeo Bridge is unnamed in OSM. The unnamed bridge within 12m of the photo location was treated as Gwiyeo Bridge | Same |
| Neighborhood boundaries | 16 SGIS administrative divisions ↔ administrative division names in the business dataset ↔ Gwangju administrative boundaries (10 divisions) | All 16 names match the business dataset. Area overlap with the Gwangju file (IoU) was 0.957~0.984 for the 6 unchanged eup and myeon divisions, 0.975 for Opo 1-dong, Opo 2-dong, Sinhyeon-dong, and Neungpyeong-dong combined versus Opo-eup, and 0.989 for the outer boundary | Same |
| City boundary | OSM Gwangju boundary (430.12㎢) ↔ combined area of the 16 administrative divisions (428.53㎢) | The areas outside the overlap are 2.93㎢ and 1.34㎢, respectively, mostly around Paldang Lake and along riverbanks | Same |
| City boundary ↔ bounding box | OSM Gwangju boundary ↔ bounding box for the admin screen and walking grid (latitude 37.29~37.53) | The boundary spans latitudes 37.265~37.536 (today’s count). The box cuts off parts of Docheok-myeon to the south and Namjong-myeon to the north. 39 stops fall outside the box (33 south, 6 north), and 18 of them pass the 8m check (today’s count) | City boundary relation 2409170 · [Source loading](../../../src/features/manage-sources/datasets.ts) |
| Neighborhood stamps | Nearest map point to the route ↔ administrative boundaries | All 8 places on `엄미리 걷기` (Eommi-ri Walk) are in Namhansanseong-myeon, but the stamp reads `시내` (Downtown). The midpoint of `서하리 걷기` (Seoha-ri Walk) is in Chowol-eup, but the stamp reads `퇴촌` (Toechon) (2026-12-07). See [Chapter 1, section 3-3](sources.en.md#3-3-the-eommi-ri-walk-stamp-shows-downtown) for details | [Seoul expansion assessment](../SEOUL-DIAG-GAME-20261207.en.md) |
| Ground elevation | Copernicus satellite surface model ↔ 159 Gwangju contour lines | Terrain built from the satellite surface model included building and tree heights. The terminal site stood 21.6m above the water surface, and the downtown median slope measured on a 12m grid was 5.4%. With contour lines, the terminal site stood 7.2m above water and the median slope was close to 0% (12-05) | [Verification record](../../evidence/verification.en.md#real-terrain-from-contour-lines--2026-12-05) |
| Water surfaces | OSM water surfaces ↔ Gwangju waterways ↔ ESA WorldCover water | The OSM tile extract had no water surfaces for Paldang Lake, the Han River, or the lower Gyeongancheon Stream, so these came solely from Gwangju waterway data. In 20 tiles that straddle the city boundary, the waterway records end at the boundary. The water surfaces were redrawn by merging in satellite-mapped water areas larger than 2ha | Terrain data canonical spec |
| Land cover | ESA WorldCover ↔ Gwangju river regions | The satellite land cover classified the Gyeongancheon Stream floodplain as built-up, so the river regions were also used to place grass | Verification record |
| Business names on signs | Business dataset ↔ ministry buildings ↔ field observations | Parcel IDs derived from business building management numbers link the records to buildings. There is no record of field checks for sign placement or whether the businesses were still operating | Terrain data canonical spec |
| Walking distance | Server’s 5m walking grid ↔ time limits for registered routes | 93 of 109 segments matched, with a maximum difference of 3 minutes | CMS record |

### 1-3. Distance distribution between the two bus stop datasets

| Sample | Count | Median | 25% | 75% | 90% | Maximum | Evidence |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Candidates for the operations screen (have a number, are eligible facilities, and fall inside the bounding box) | 1,145 | 7.3m | 3.1m | 27.5m | 148.2m | 978m | Counted today |
| Of those, within 8m | 603 | 3.3m | — | — | — | 8m | Counted today |
| Stops included in courses | 89 | 3.0m | — | — | 6.8m | 7.7m | Counted today |

The cumulative counts are 169 stops within 2m, 381 within 4m, 603 within 8m, 748 within 15m, 871 within 30m, and 1,003 within 100m (out of 1,145 stops). There is no record explaining the choice of 8m. Some pairs within 8m have different names across the two datasets, and only one dataset has stop numbers, so the sign number status remains `위치 일치` (Location match). For example, `금호리첸시아` (Kumho Richencia) in the national list and `삼성병원앞` (In front of Samsung Hospital) in the Gwangju survey are 1.8m apart.

## 2. Source priority and accuracy

### 2-1. Which source takes priority for each attribute

| Attribute | Primary source | Supplement or fallback | How conflicts are resolved | Other options | Documented rationale |
| --- | --- | --- | --- | --- | --- |
| Building footprint | Ministry of Land, Infrastructure and Transport Integrated GIS Building Information | OSM for recent buildings missing from the register (omit the previous building at the same site). Separately recorded footprints for 3 buildings | Ministry of Land, Infrastructure and Transport | All OSM footprints, Overture | Reusable public vector source data takes priority (terrain data canonical spec). Attribution allows commercial use and modification |
| Floor count and height | Height in the building register | Registered floor count → estimate from footprint area (see [Section 2-2](buildings-method.en.md) for the formula). For OSM buildings, OSM height → OSM floor count → estimate | Height in the building register | 3D-GloBFP model height | Use surveyed or reported values when available. Use the formula only when neither is available. 3D-GloBFP cannot distinguish individual floors |
| Use, structure, and year | Building register attributes in the ministry’s building dataset | For place stories, take the occupancy approval date from the building register summary or the ministry’s building dataset | Cite the file that contains the value | No record | The occupancy approval date for Songjeong Cultural Center was in the ministry’s building dataset, so the source citation was updated |
| Place name | Bus stops: national list. Parks and bridges: Gwangju spatial data. Buildings: registered building names (excluding houses) and landmark buildings. OSM places: OSM | Check only whether the names in the two datasets match | For bus stops, use the national list name | Names of Gwangju survey points | The course generation code uses the national list for the “current name and sign number” and Gwangju’s bus stop data for the “survey point” |
| Photo spot coordinates | Bus stops: Gwangju survey points. Parks: Gwangju park points. Bridges: 1.5m inside the Gwangju bridge geometry from the end approached. Buildings: the landmark building point inside the footprint or 2.5m outside the street-facing wall | For OSM geometries, use the boundary on the approach side or the center | Gwangju spatial data | National list points, standard dataset points | Use city survey points for feature types that have them. A person chose the approach side and did not record the point used to make that choice |
| Bus stop sign number | Mobile short code in the national list | None (Gwangju survey points have no number column) | — | None | No second dataset can verify the number, so the status is `위치 일치` (Location match) |
| Park facilities to photograph | Gwangju park `PARK_FAC` or standard park `공원보유시설` (Park facilities) | If both datasets list the same facility, use `두 자료 일치` (Both datasets match). If only one lists it, use `자료만` (Dataset only) | Include only facilities verified on site in missions | Open a mission based on one dataset | Even when the datasets agree, only an on-site check can confirm the facility is still there |
| Waterway under a bridge | Name identified by both Gwangju waterway data and OSM water features | None | Use only names present in both. At Origyo Bridge, Gwangju shows Usancheon Stream (0m) and Gyeongancheon Stream (1.2m), and OSM shows only Usancheon Stream → Usancheon Stream | Waterway ID in the bridge dataset | Bridge and waterway datasets use different ID systems, so matching uses geometry only |
| Operating status and closures | No source | Participant reports, reasons for skipping (under construction, inaccessible, nothing to photograph, unsafe route), and place managers stopping new issuance | Operator judgment | Commercial establishment data | Commercial establishment data is updated quarterly and is not used to select candidate places |
| Ground elevation | Gwangju 5m contour lines | Use Copernicus GLO-30 only for reference water surface elevation (median of at least 8 samples over water) and distant LOD terrain outside the tiles | Contour lines | Copernicus alone (used on 12-03~05, then replaced) | Copernicus is a surface model that includes building and tree heights, so it is not used for surveyed elevations of embankments, water surfaces, or bridge decks (see the ground elevation comparison in 1-2) |
| Water outlines | OSM water surfaces + Gwangju waterways | For lakes and rivers outside the city beyond the coverage of Gwangju’s waterway data, use WorldCover water (10m grid). Use OSM waterways for flow direction | Legally designated river zones are excluded from the water fill | Fill legally designated river zones as water | Observed water surface geometries and statutory boundaries serve separate purposes |
| Roadways and sidewalks | Gwangju road surface polygons (`AD004` for roadways, `AE002` for sidewalks) | Use OSM centerlines for lanes. For Gwangju-daero, use four road boundary records and OSM `lanes=6` | Road surface polygons | OSM lane widths | No code reference was available, so width, location, and crosswalks were used to interpret the codes |
| Walking routes | Gwangju road surface polygons + crosswalks | The 5 courses in Toechon, Namjong, Docheok, Tanbeol, and Ssangnyeong also count OSM footpaths and Gwangju bike paths as walkable | Cross major roads only at crosswalks, pedestrian overpasses, or underpasses | External routing service | Time limits are based on routes that go to a usable crossing |
| Land cover | ESA WorldCover 2021 | Use detailed data for road, building, and water boundaries | Detailed data | No record | The 2021 data does not reflect later changes to land cover |
| Neighborhood names | SGIS administrative neighborhood boundaries, 2026-10-01 version | None | — | Gwangju administrative boundaries, the administrative neighborhood of the nearest business (used through 12-06) | The names match the 16 neighborhoods in the commercial establishment data. The Gwangju boundary file contains 10 divisions from before the reorganization |
| Whether a location is inside the city | Operations screen: municipal code 41610 → bounding box. Map tiles: OSM Gwangju boundary | — | The two criteria differ (see city boundary ↔ bounding box in 1-2) | Municipal code only | The Seoul expansion assessment recommends using the code alone to decide and the bounding box as a secondary reference |

### 2-2. Source observation dates and update frequencies

| Source | Version used | Update frequency | Description |
| --- | --- | --- | --- |
| Ministry of Land, Infrastructure and Transport Integrated GIS Building Information | 2026-11-09 | Full dataset monthly, changes daily | Public building footprints linked to the building register |
| Commercial establishment and district data | 2026-09-30 | Quarterly | Reported business names and floors occupied |
| Nationwide Bus Stop Location Information | 2026-11-09 | Annually | List compiled from local government bus data |
| Gwangju bus stops (spatial data) | 2025-11-24 | Not checked | Points surveyed by the city |
| Gwangju spatial data (road surfaces, bridges, parks, waterways, etc.) | 2025-11-20 ~ 2026-05-29 | Road surfaces annually, others not checked | Geometries surveyed by the city |
| Standard datasets | Parks 2026-06-22, bridges 2025-06-12 (data reference date 2020-01-01) | Parks annually, others not checked | Tables published by local governments and agencies in a standard format |
| OpenStreetMap | Collected 2026-12-03 ~ 06 | Ongoing | Edited by volunteers |
| Administrative neighborhood boundaries | 2026-10-01 version | Dated versions | Statistics Korea boundaries |
| Copernicus GLO-30 | 2021 release | Fixed | Satellite-derived surface model on a 30m grid |
| ESA WorldCover | 2021 v200 | Fixed | Satellite-derived classification on a 10m grid |

### 2-3. Positional accuracy

Section 1-3 gives the differences between the two bus stop datasets. Measured differences between other sources are listed below.

| Comparison | Sample | Difference | Evidence |
| --- | --- | --- | --- |
| Standard park dataset ↔ Gwangju park dataset | Evidence column in the course file | Same location · 1m · within 3m | Place list |
| Standard park dataset ↔ already published place | Daessangnyeong No. 1 Small Park | 1.7m | CMS record |
| Standard park dataset ↔ other standard datasets | Using only four standard datasets | Nearest match at 63m | CMS record |
| Standard bridge lines ↔ Gwangju bridge outlines | 40 locations | 0m (line inside the outline) | CMS record |
| Standard bridge dataset ↔ Gwangju bridges with the same name | 5 locations | 138m ~ 1.4km | CMS record |
| Gwangju sports facility ↔ landmark building | 1 location | 3m | Place list |
| Songjeong-dong Small Gymnasium: sports facility point ↔ photo spot | 1 location | 13.2m (no building geometry for that lot number) | Place and course data |
| OSM parcel center ↔ Korea Heritage Service coordinates (Gonjiam Rock) | 1 location | 5m | Place list |
| On-site GPS ↔ any source | 0 locations | No record | 0 on-site checks |

Determining which source is more accurate requires on-site measurements. The on-site procedure is defined. The place manager stands within 15m of the photo spot with a reported location error of 30m or less, takes a photo, and saves `맞음` (Matches), `다름` (Differs), or `현장에 없음` (Missing on site). The system records `다름` (Differs) and `현장에 없음` (Missing on site) as `원천 차이` (Source discrepancy) along with the source file that supplied the value. As these records accumulate, they can be used to calculate the on-site match rate for each source.

## 3. Flow diagrams

The two branches are shown separately. All 30 courses and 232 places came from the course file branch. The admin UI branch was tested with actual files in a disposable database. The measured value at each node covers the same population and point in time as the sum of its incoming edges. Columns run from left (source) to right (result). Edges within a column run from top to bottom.

### 3-1. Course file branch (30 current courses)

Source versions are 2026-11-09 for bus stops and 2025-11-24 for survey points. See the [source data list](../../../db/places/sources.csv) for the rest. Counts are from the baseline commit as of today.

| id | Name | Type | Column | Row | Measured value |
| --- | --- | --- | --- | --- | --- |
| f_stop | Nationwide bus stops | Source | 0 | 0 | 1,373 Gwangju lines |
| f_survey | Gwangju survey points | Source | 0 | 1.5 | 1,117 points |
| f_land | Public source data | Source | 0 | 3 | Parks, bridges, buildings, etc. |
| f_osm | OSM geometries | Source | 0 | 4.5 | 18 regions |
| f_hand | Manual entries | Source | 0 | 6 | 15 places |
| f_rule | Stop numbers and excluded facilities | Check | 1 | 0 | 1,373 → 1,184 |
| f_find | Find candidates | Check | 1 | 3.5 | Two sources, 15m and geometry |
| f_8m | 8m match | Check | 2 | 1 | 1,184 → 621 |
| f_pick | Manual selection | Decision | 2 | 3.5 | 128 rows |
| f_build | Generate courses | Decision | 3 | 3 | 621 → 89, 232 places |
| f_check | Distance limit | Check | 4 | 3 | 232 → 232 |
| f_course | 30 courses | Result | 5 | 2 | 232 places, 232 missions |
| f_spare | Remaining bus stops | Result | 5 | 4 | 532 places |
| f_drop | Excluded | Result | 5 | 5.5 | 752 lines |

| from | to | Label | Supporting count |
| --- | --- | --- | --- |
| f_stop | f_rule | Gwangju lines | 1,373 lines |
| f_rule | f_8m | Has a stop number | 1,184 lines |
| f_rule | f_drop | Missing stop number or excluded facility | 189 lines (64 + 125) |
| f_survey | f_8m | Survey points | 1,117 points |
| f_8m | f_build | Within 8m | 621 places |
| f_8m | f_drop | Beyond 8m | 563 lines |
| f_land | f_find | Public data | — |
| f_osm | f_find | OSM geometries | — |
| f_find | f_pick | Match across two sources | No candidate count recorded |
| f_pick | f_build | Place list | 128 rows |
| f_hand | f_build | Course files | 15 places |
| f_build | f_check | Course places | 232 places (89 + 128 + 15) |
| f_build | f_spare | Unselected | 532 places (621 − 89) |
| f_check | f_course | Within the distance limit | 232 places |
| f_check | f_drop | Beyond the distance limit | 0 places |

`f_drop` has 752 lines = 189 with missing stop numbers or excluded facilities + 563 beyond 8m + 0 beyond the distance limit. `f_build` received 621 + 128 + 15 = 764 and produced 232 + 532 = 764. We added 17 courses to the production database with the registration command and 13 courses with migration 059.

### 3-2. Admin UI branch (disposable database test)

Source versions include the filtered 2026-11-09 bus stop file, 4 standard datasets, and Gwangju’s park, bridge, and building symbol data (2025-11-20). Counts come from uploads to the disposable app on 2026-12-05~06 ([CMS record](../../evidence/cms-record.en.md)). The admin UI counts a match as a second source only if the matching candidate comes from a different dataset. There is only one bus stop dataset, so bus stop candidates require on-site verification for approval.

| id | Name | Type | Column | Row | Measured value |
| --- | --- | --- | --- | --- | --- |
| c_stop | Nationwide bus stops | Source | 0 | 0 | 1,373 lines |
| c_std | 4 standard datasets | Source | 0 | 2 | 534 rows |
| c_city | 3 Gwangju datasets | Source | 0 | 4 | 23,689 rows |
| c_hash | Version hash | Check | 1 | 1 | 25,596 rows |
| c_rule | Rule-based filtering | Check | 1 | 3 | 25,596 → 1,718 |
| c_reject | Save rejected | Decision | 2 | 0 | 1 test file |
| c_two | 15m match | Check | 2 | 2 | 573 places |
| c_drop | Excluded | Result | 2 | 4.5 | 23,878 rows |
| c_ok | Match across two sources | Decision | 3 | 1.5 | 139 places |
| c_hold | On hold | Decision | 3 | 3.5 | 1,579 places |
| c_field | On-site verification | Check | 3 | 5 | 0 in production |
| c_human | Manual approval | Decision | 4 | 1.5 | 139 places pending |
| c_wait | Awaiting verification | Result | 4 | 4 | 1,579 places |
| c_diff | Mismatch or missing | Result | 4 | 5.5 | 0 cases |
| c_flag | Flagged as missing | Result | 5 | 0 | 1 test place |
| c_place | Published places | Result | 5 | 1.5 | No production count recorded |
| c_course | Course draft | Result | 5 | 3 | Course assembler and draft |

| from | to | Label | Supporting count |
| --- | --- | --- | --- |
| c_stop | c_hash | File hash | 1,373 lines |
| c_std | c_hash | File hash | 534 rows |
| c_city | c_hash | File hash | 23,689 rows |
| c_hash | c_rule | New version | 25,596 rows |
| c_hash | c_reject | Fewer than half the candidates | File with 15 parks |
| c_hash | c_flag | Published place missing | 1 test place |
| c_rule | c_two | Parks, bridges, and libraries | 573 places (155 standard + 418 Gwangju) |
| c_rule | c_hold | Bus stops | 1,145 places |
| c_rule | c_drop | Reason for exclusion | 23,878 rows |
| c_two | c_ok | Within 15m and same name | 139 places (70 standard + 69 Gwangju) |
| c_two | c_hold | No second source | 434 places |
| c_ok | c_human | Awaiting approval | 139 places |
| c_hold | c_field | On-site verification | 1,579 places |
| c_field | c_human | Match | 0 cases |
| c_field | c_wait | Verification pending | 1,579 places |
| c_field | c_diff | Mismatch or missing | 0 cases |
| c_human | c_place | Approved | No production record |
| c_place | c_course | Course draft | — |

`c_rule` retained 1,718 places = 1,145 bus stops + 155 from standard datasets (46 parks, 87 bridges, 16 libraries, 6 museums) + 418 from Gwangju datasets (113 parks, 279 bridges, 26 building symbols). `c_drop` has 23,878 rows = 228 bus stops (125 excluded facilities, 64 missing stop numbers, 39 outside the bounding box) + 379 from standard datasets (outside Gwangju, children’s parks, national expressways, coordinates of 0, etc.) + 23,271 from Gwangju datasets (building symbols for facilities other than libraries and museums, unnamed bridges, etc.). We left the count for `c_human → c_place` blank because there is no record of a production database query for the number of places approved through this branch.

## What we could not verify

| Item | Owner | When |
| --- | --- | --- |
| On-site match rate by source (0 on-site checks) | User to assign an on-site verifier | Before production operations resume |
| Number of places approved and published through the admin UI branch | cms | When querying the production database |
| Number of candidates found in the course file branch (`f_find → f_pick`) | product | Save the output when building the next course |
| Rationale for the 8m and 15m thresholds (no record). To revise them, use the distribution in 1-3 to compare how many candidates pass each threshold | cms | Seoul expansion phase 2 |
| Update frequency for Gwangju bus stop survey points and park data | cms | When the next version arrives |
| On-site check of sign locations and whether businesses are open | graphics | During on-site verification |

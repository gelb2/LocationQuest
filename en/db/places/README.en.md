# Place and course data and how it was built

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../db/places/README.md)

[Guide](../../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../../PRD.en.md) · Canonical spec: [Course authoring](../../QUEST-COURSE-CANON.en.md#course-policy) · [Place data](../../PLACE-DATA-CANON.en.md#sources-for-places-created-from-public-data)

This folder contains place files for 17 courses and the commands that use public data to generate those files, the stories shown on the success screen, and the course map images. The 65 source data files are stored in `game-map/.terrain-cache/public-data/world2/` under the base directory. Their names, sources, and hashes are listed in [sources.csv](../../../db/places/sources.csv). The [course policy](../../QUEST-COURSE-CANON.en.md#course-policy) defines the rules for the 15m check, which facilities to exclude, distances, and time limits. The [course building skill](../../agents/skills/build-locationquest-course/SKILL.en.md) and [course registration skill](../../agents/skills/register-locationquest-course/SKILL.en.md) describe the workflow.

| File | Contents |
| --- | --- |
| `*.json` | The program and course IDs for one course, followed by its places in order. The production registration command reads this file. |
| [landmarks.csv](../../../db/places/landmarks.csv) | Names, types, photo subjects, photo spots, source record numbers, and verification sources for places other than bus stops |
| [stories.csv](../../../db/places/stories.csv) | A one-line fact about each place for the success screen, its source, and keywords to find in the source data (evidence column) |
| [sources.csv](../../../db/places/sources.csv) | Source data filenames, titles, providers, download locations, download methods, terms of use, versions, sizes, and SHA-256 hashes |
| [records.py](../../../db/places/records.py) | Shared code for reading source data. It uses only the standard library. |
| [find_places.py](../../../db/places/find_places.py) | Candidate parks, bridges, public buildings, and bus stops within the bounding box, plus a second source to verify them |
| [check_places.py](../../../db/places/check_places.py) | Checks source file hashes, distances from each place to its source record, and numbers, stream names, and evidence keywords in the stories |
| [build_walks.py](../../../db/places/build_walks.py) | Bus stop selection, walking order, distances, and time limits |
| [build_notes.py](../../../db/places/build_notes.py) | Course card values, a list of place images, and place stories (generated files in `src/entities/quest/`) |
| [build_boards.mjs](../../../db/places/build_boards.mjs) | City, course, and photo spot map images (`public/maps/`) |
| [build_city.py](../../../db/places/build_city.py) · [build_streets.py](../../../db/places/build_streets.py) · [build_share.mjs](../../../db/places/build_share.mjs) | City map layout and neighborhood locations, the street map on the reporting screen, share images (one for the site and one per course), and icons |
| [get_standard.py](../../../db/places/get_standard.py) | Downloads Gwangju rows from standard datasets on the Public Data Portal |

## Source data

SHA-256 hashes were computed for all files on 2026-12-05. The version of each data portal dataset is the modification date on its page. File datasets from the Public Data Portal can be downloaded without signing in using `.agents/team/tools/get_public_data.py <폴더> <번호>`. If an agency uploads a new file under the same ID, the hash changes and `check_places.py` displays `다름` (Mismatch).

| File | Dataset (version) | Provider | Download | Terms of use | First 12 characters of SHA-256 | Used for |
| --- | --- | --- | --- | --- | --- | --- |
| `15067528.bin` | Nationwide bus stop locations (2026-11-09) | Ministry of Land, Infrastructure and Transport | [15067528](https://www.data.go.kr/data/15067528/fileData.do) | No restrictions on use | `ed0d652469aa` | Candidate stops, stop names, and sign numbers |
| `15120724.bin` | Gwangju bus stop spatial data (2025-11-24) | City of Gwangju, Gyeonggi-do | [15120724](https://www.data.go.kr/data/15120724/fileData.do) | No restrictions on use | `37f3fa54c0b8` | Bus stop photo spots (surveyed coordinates) |
| `15120688.bin` | Gwangju road surfaces (2025-11-20) | City of Gwangju, Gyeonggi-do | [15120688](https://www.data.go.kr/data/15120688/fileData.do) | No restrictions on use | `68ed2c9713bb` | Walking distances, roads in map images, and the reporting map |
| `15120746.bin` | Gwangju crosswalks (2025-11-25) | City of Gwangju, Gyeonggi-do | [15120746](https://www.data.go.kr/data/15120746/fileData.do) | No restrictions on use | `ac077caddfa8` | Crosswalks in map images and points where 5 new courses cross major roads |
| `15121070.bin` | Gwangju bike paths (2025-11-24) | City of Gwangju, Gyeonggi-do | [15121070](https://www.data.go.kr/data/15121070/fileData.do) | No restrictions on use | `b59e02d91568` | Walking routes for the Toechon, Namjong, Docheok, Tanbeol, and Ssangnyeong courses |
| `15120675.bin` | Gwangju bridges (2025-11-20) | City of Gwangju, Gyeonggi-do | [15120675](https://www.data.go.kr/data/15120675/fileData.do) | No restrictions on use | `09ad16bdbd3d` | Candidate bridges, photo spots, construction years, and lengths |
| `15120882.bin` | Gwangju parks (2025-11-20) | City of Gwangju, Gyeonggi-do | [15120882](https://www.data.go.kr/data/15120882/fileData.do) | No restrictions on use | `18bcf87a064b` | Candidate parks, photo spots, facilities, and areas |
| `15120682.bin` | Gwangju landmark buildings (2025-11-20) | City of Gwangju, Gyeonggi-do | [15120682](https://www.data.go.kr/data/15120682/fileData.do) | No restrictions on use | `b20a9a1a4095` | Public building names and locations |
| `15120865.bin` | Gwangju streams (2025-11-25) | City of Gwangju, Gyeonggi-do | [15120865](https://www.data.go.kr/data/15120865/fileData.do) | No restrictions on use | `aad0206350e3` | Names of streams that run under bridges |
| `15120877.bin` | Gwangju sports facilities (2025-11-24) | City of Gwangju, Gyeonggi-do | [15120877](https://www.data.go.kr/data/15120877/fileData.do) | No restrictions on use | `86c16184826f` | Gym locations, opening years, and facilities |
| `15112903.bin` | Gwangju public building inventory (2026-07-02) | City of Gwangju, Gyeonggi-do | [15112903](https://www.data.go.kr/data/15112903/fileData.do) | No restrictions on use | `cbc27e2cd9c3` | Verifying public building lot numbers |
| `15122657.bin` | Gwangju thematic building map by floor count (2026-05-29). Only the legal district code table is used. | City of Gwangju, Gyeonggi-do | [15122657](https://www.data.go.kr/data/15122657/fileData.do) | No restrictions on use | `2698fed9e427` | Linking lot numbers to the building register |
| `15122660.bin` | Gwangju building register listing (2026-05-29) | City of Gwangju, Gyeonggi-do | [15122660](https://www.data.go.kr/data/15122660/fileData.do) | No restrictions on use | `0e288affa610` | Building names and lot numbers |
| `15122760.bin` | Gwangju building register summary records (2026-06-12) | City of Gwangju, Gyeonggi-do | [15122760](https://www.data.go.kr/data/15122760/fileData.do) | No restrictions on use | `e11e5af343ed` | Building uses and occupancy approval dates |
| `buildings.json.gz` | Buildings from the Gyeonggi-do integrated GIS building dataset `AL_D010_41_20261109` within longitude 127.12~127.48 and latitude 37.29~37.53 | Ministry of Land, Infrastructure and Transport · V-World | [V-World](https://www.vworld.kr/dtmk/dtmk_ntads_s002.do?svcCde=NA&dsId=18) (sign-in required) | CC BY as listed by V-World | `4facc6827a9c` | Building footprints, lot numbers, names, occupancy approval dates, and floor counts |
| `std-15012890.json` | Gwangju rows from the nationwide urban park standard dataset (2026-06-22) | Local governments | [15012890](https://www.data.go.kr/data/15012890/standard.do) | No restrictions on use | `34c8860b6d5f` | Verifying park coordinates and identifying facilities |
| `std-15028196.json` | Gwangju rows from the nationwide bridge standard dataset (2025-06-12) | Ministry of Land, Infrastructure and Transport | [15028196](https://www.data.go.kr/data/15028196/standard.do) | No restrictions on use | `23637dcfbf95` | Bridge construction years |
| `std-15021145.json` | Gwangju rows from the nationwide tree-lined street standard dataset (2026-11-11) | Local governments | [15021145](https://www.data.go.kr/data/15021145/standard.do) | No restrictions on use | `efd462ceadcf` | Lengths of tree-lined stretches and their trees |
| `std-15017323.json` | Gwangju rows from the nationwide museum and art gallery standard dataset (2026-09-03) | Local governments | [15017323](https://www.data.go.kr/data/15017323/standard.do) | No restrictions on use | `0f609949c253` | Museum locations and descriptions |
| `std-15013109.json` | Gwangju rows from the nationwide library standard dataset (2026-05-11) | Local governments and offices of education | [15013109](https://www.data.go.kr/data/15013109/standard.do) | No restrictions on use | `d6127c72d79e` | Library locations |
| `dem.tif` | Copernicus DEM GLO-30 N37 E127 (2021 public release) | Copernicus · ESA | [AWS Open Data](https://registry.opendata.aws/copernicus-dem/) | Copernicus DEM GLO-30 Public | `4f8fef79da8c` | Hills and hillshading in map images |
| `cover.tif` | ESA WorldCover 10m 2021 v200 N36E126 | ESA | [WorldCover](https://esa-worldcover.org/en) | CC BY 4.0 | `85e6cfa1b0b0` | Forests, fields, and built-up areas in map images |
| `water.json` | OSM water bodies and waterways (Overpass, as of 2026-12-04 19:58 UTC) | OpenStreetMap contributors | [OSM](https://www.openstreetmap.org/copyright) | ODbL 1.0 | `c09ef5c170b9` | Rivers and lakes in map images |
| `wall.json` | OSM Namhansanseong Fortress walls (Overpass, as of 2026-12-04 20:40 UTC) | OpenStreetMap contributors | [OSM](https://www.openstreetmap.org/copyright) | ODbL 1.0 | `683569194364` | Fortress walls in map images |
| `path.json` | OSM mountain trails and pedestrian paths (Overpass, as of 2026-12-04 20:42 UTC) | OpenStreetMap contributors | [OSM](https://www.openstreetmap.org/copyright) | ODbL 1.0 | `0266670b7a81` | Mountain trails in map images |
| `walkways.json` | All OSM roads and paths in Gwangju (Overpass, downloaded 2026-12-05) | OpenStreetMap contributors | [OSM](https://www.openstreetmap.org/copyright) | ODbL 1.0 | `bf07c21eb57b` | Pedestrian paths, bike paths, and shoulders of major roads |
| `osm/<구역>.osm` (18 files) | Full OSM data for each region (API `map?bbox=`, downloaded 2026-12-05) | OpenStreetMap contributors | [OSM API](https://api.openstreetmap.org/api/0.6/map?bbox=127.2920,37.4520,127.3220,37.4810) (the bounding box varies by region) | ODbL 1.0 | Per file in [sources.csv](../../../db/places/sources.csv) | Verifying place names and geometry |
| `osm/rel-*.osm` (13 files) | OSM boundary relations for Gwangju and its towns, townships, and neighborhoods | OpenStreetMap contributors | [Gwangju 2409170](https://www.openstreetmap.org/relation/2409170) | ODbL 1.0 | Per file in [sources.csv](../../../db/places/sources.csv) | Checking whether places are within Gwangju |
| `web/names.html` | Origins of Gwangju's town, township, and neighborhood names | City of Gwangju, Gyeonggi-do | [City of Gwangju website](https://www.gjcity.go.kr/portal/contents.do?mId=0101090000) | No Korea Open Government License type shown | `e2dc7df7d867` | Origins of neighborhood names |
| `web/fort.html` | City of Gwangju guide to Namhansanseong Fortress | City of Gwangju, Gyeonggi-do | [Gwangju Culture and Tourism](https://www.gjcity.go.kr/tour/contents.do?mId=0101010100) | No Korea Open Government License type shown | `482a981d360f` | Namhansanseong Fortress gates and temporary palace |
| `web/rock.html` · `shrine.html` · `arsenal.html` | National Heritage Portal entries for Gonjiam Rock, Cheongnyangdang Shrine, and Chimgwaejeong Pavilion | Korea Heritage Service | [Gonjiam Rock](https://www.heritage.go.kr/heri/cul/culSelectDetail.do?VdkVgwKey=66,00010000,31) | Could not verify | Per file in [sources.csv](../../../db/places/sources.csv) | Cultural heritage stories |
| `web/rock-text.html` · `shrine-text.html` · `arsenal-text.html` | Description text from the three pages above (saved 2026-12-05) | Korea Heritage Service | [Gonjiam Rock description](https://www.heritage.go.kr/DATA1/heritage/hub_img/html/cul_2663100010000.html) | Could not verify | Per file in [sources.csv](../../../db/places/sources.csv) | Cultural heritage stories |

The `get` column in [sources.csv](../../../db/places/sources.csv) lists download methods. Use `python3 db/places/get_standard.py <폴더> <번호>` for standard datasets and the API URLs in the `get` column for OSM regions. For the building file, download the Gyeonggi-do file from V-World and filter it with `game-map/tools/geography/collect_gis_buildings.py <폴더> buildings.json.gz --bbox 127.12 37.29 127.48 37.53`. The command's output had the same SHA-256 hash as the existing file. The queries for the four Overpass files were not saved. The tag filters are listed in the table above and in the opening comments of `build_boards.mjs` and `build_walks.py`. On each National Heritage Portal detail page, a script loads the description text from `/DATA1/heritage/hub_img/html/cul_<번호>.html`. Each file was downloaded separately as `web/<이름>-text.html`.

## Build process

```mermaid
flowchart TD
  Raw["65 source data files · world2"] --> Find["find_places.py · candidates and a second source"]
  Find --> Pick["A person chooses the places, photo subjects, and shooting locations"]
  Pick --> Marks["landmarks.csv · stories.csv"]
  Raw --> Walks["build_walks.py · bus stops, order, distance, and time limit"]
  Marks --> Walks
  Walks --> Files["Course files *.json"]
  Files --> Notes["build_notes.py · card values, list of place images, and stories"]
  Files --> Boards["build_boards.mjs · city, course, and shooting location maps"]
  Raw --> Boards
  Files --> Check["check_places.py · distance to source features and story verification"]
  Raw --> Check
  Check --> Register["register-area-course.mjs · preview and save"]
```

| Step | Input | Command | Output | Check |
| --- | --- | --- | --- | --- |
| 1. Download source data | Data portal IDs, OSM bounding box, V-World files | Commands in the `get` column above | Files in `world2/` | `check_places.py` compares the hashes against [sources.csv](../../../db/places/sources.csv) |
| 2. Find candidates | Bounding box for the course | `python3 db/places/find_places.py <서> <남> <동> <북> [폴더]` | Candidate parks, bridges, buildings, and bus stops, with sources checked | Check whether the two source records are within 15m of each other or geometry is available, which facilities to exclude, and the Gwangju city boundary |
| 3. Choose places and shooting locations | Candidate list | A person chooses coordinates using the [shooting location rules](../../QUEST-COURSE-CANON.en.md#course-policy) and writes one row per location in `landmarks.csv` | `landmarks.csv` | Run `check_places.py` after step 4 |
| 4. Set order, distance, time limit, and walking route | `landmarks.csv`, two bus stop datasets, road surfaces, crosswalks, and pedestrian paths for the new courses | `python3 db/places/build_walks.py <폴더>` | 16 course files excluding Namhansanseong, with a `path` for each place ([format](../../QUEST-COURSE-CANON.en.md#walking-paths-in-course-files)). Keep the order when the places are the same. Recalculate distances and times for the 5 new courses and leave the other 11 as they are | Bus stops make up at most half the places. Stop if walking along the shoulder of a major road exceeds 40m. Review changed files with `git diff` |
| 5. Generate mission text and stories | Entrance names (`…보이게`), `stories.csv` | `python3 db/places/build_notes.py` | `src/entities/quest/course-notes.ts` · `place-maps.ts` · `place-stories.ts` | Stop if a story refers to a place outside the course. Use `check_places.py` to verify numbers, stream names, and evidence keywords |
| 6. Render map images | Course files (plot the walking `path` as-is using yellow dots), elevation, land cover, water, fortress walls, mountain trails, road surfaces, and crosswalks | `node db/places/build_boards.mjs <폴더> [코스 파일 이름]` | `public/maps/*.webp`, `src/entities/quest/course-boards.ts` | Inspect the images and verify that images for unchanged courses are byte-for-byte identical |
| 7. Verify against source data | Course files, source data | `python3 db/places/check_places.py [폴더]` | One line per place and story | Exits with 0 if every place is within the allowed distance of its source feature and every story fact is found |
| 8. Register in production | Course files | [Course registration skill](../../agents/skills/register-locationquest-course/SKILL.en.md) | Places and courses in the production DB | `바뀐 내용이 없습니다` (No changes) |

`node game-map/tools/shots.mjs` builds the list of shooting locations for the 3D map from the course files. `python3 db/places/build_streets.py <폴더>` generates the street map for the report screen, and `node db/places/build_share.mjs` generates the share image.

## 17 courses

All courses use the region code `gyeongan`. The number in parentheses is the bus stop count. The source type comes from the prefix of the place's `record` or `osm` field.

| Course | File | Neighborhood stamp | Places (bus stops) | Walking distance | Source type | Build command and inputs |
| --- | --- | --- | --- | --- | --- | --- |
| Gyeongancheon Stream Loop | `gyeongan.json` | Downtown | 8(0) | 2,080m | OSM roads and buildings 8 | Uses the places selected from OSM on 2026-12-04. The Pabalgyo and Songjeonggyo coordinates come from Gwangju's bridge geometry. `build_walks.py` recalculates only distance and time using the order that starts at the terminal |
| Namhansanseong Fortress Gate Walk | `namhansanseong.json` | Namhansanseong | 7(0) | 5,740m | OSM 7 | Places and distances were entered by hand. The distance equals the straight-line distance ×1.5. The user decided on 2026-12-05 to remove the time limit (`"timeLimit": false`). There is no rebuild command |
| Gyeongan-dong Walk | `gyeongan-stops.json` | Downtown | 10(5) | 2,880m | Parks 3, buildings 2 | `build_walks.py` · center 37.4115, 127.2575 · radius 620m |
| Songjeong-dong Walk | `walk-songjeong.json` | Downtown | 8(4) | 2,550m | Parks 2, bridge 1, building 1 | `build_walks.py` · 37.4165, 127.2575 · 700m |
| Taejeon-dong Walk | `walk-taejeon.json` | Taejeon and Opo | 8(4) | 2,360m | Bridges 2, buildings 2 | `build_walks.py` · 37.3931, 127.2321 · 700m |
| Taejeon Hillstate Walk | `walk-taejeon-south.json` | Taejeon and Opo | 6(3) | 1,420m | OSM 3 | `build_walks.py` · 37.3789, 127.2309 · 800m |
| Opo 1-dong Walk | `walk-opo.json` | Taejeon and Opo | 8(4) | 3,580m | Bridges 2, buildings 2 | `build_walks.py` · 37.3670, 127.2285 · 900m |
| Sinhyeon-dong Walk | `walk-sinhyeon.json` | Sinhyeon | 6(4) | 2,250m | OSM 1, building 1 | `build_walks.py` · 37.3625, 127.1615 · 800m |
| Chowol-eup Walk | `walk-chowol.json` | Chowol | 8(4) | 3,390m | Bridges 2, park 1, building 1 | `build_walks.py` · 37.3907, 127.2906 · 800m |
| Gonjiam-eup Walk | `walk-gonjiam.json` | Gonjiam | 8(4) | 2,000m | Cultural heritage site 1, OSM 1, bridge 1, building 1 | `build_walks.py` · 37.3492, 127.3444 · 800m |
| Jiwol-ri Walk | `walk-jiwol.json` | Chowol | 8(4) | 2,180m | Bridges 2, buildings 2 | `build_walks.py` · 37.4185, 127.2929 · 900m |
| Mokhyeon-dong Walk | `walk-mokhyeon.json` | Downtown | 8(4) | 2,760m | Bridges 2, park 1, building 1 | `build_walks.py` · 37.4288, 127.2389 · 900m |
| Toechon-myeon Walk | `walk-toechon.json` | Toechon | 8(2) | 3,010m | Buildings 5, bridge 1 | `build_walks.py` · 37.4715, 127.3070 · 700m · includes pedestrian paths |
| Namjong Paldang Lake Walk | `walk-paldang.json` | Namjong | 8(1) | 4,040m | Buildings 3, OSM 2, bridge 1, park 1 | `build_walks.py` · 37.5020, 127.3100 · 900m · includes pedestrian paths |
| Docheok-myeon Walk | `walk-docheok.json` | Docheok | 8(0) | 3,050m | Buildings 4, bridges 2, OSM 2 | `build_walks.py` · 37.2995, 127.3310 · 800m · includes pedestrian paths |
| Tanbeol-dong Walk | `walk-tanbeol.json` | Downtown | 9(3) | 2,790m | Buildings 4, bridges 2 | `build_walks.py` · 37.4185, 127.2470 · 800m · includes pedestrian paths |
| Ssangnyeong-dong Gyeongancheon Stream Walk | `walk-ssangnyeong.json` | Downtown | 6(3) | 2,610m | Bridges 2, building 1 | `build_walks.py` · 37.4080, 127.2670 · 900m · includes pedestrian paths |

There are 132 locations in total, including 49 bus stops. The five courses starting with Toechon-myeon Walk were registered in the production DB on 2026-12-05. On the same day, their walking routes were recalculated to cross major roads only at crosswalks or pedestrian overpasses. This changed their distances and time limits. Registering the updates in production will create new versions. Distances were also recalculated that day for 11 courses, covering Gyeongancheon Stream Loop and the courses from Gyeongan-dong Walk through Mokhyeon-dong Walk. The calculation followed the canonical spec, which counts cells without paths at 1.5 times their normal distance. Time limits changed for 6 courses. [Recalculation results](../../AUDIT-FOLLOWUP.en.md#remeasuring-the-distance-of-11-existing-courses) The IDs for the 10 courses from Gyeongan-dong Walk through Mokhyeon-dong Walk use `uuid5(NAMESPACE_URL, "locationquest/<파일 이름>.json/program")` and `…/run`. The IDs for Gyeongancheon Stream Loop, Namhansanseong, and the five courses starting with Toechon-myeon Walk differ from this formula. There is no record of how they were generated. Use the IDs as written in the files and generate IDs for new courses with the formula above.

## Source verification results

These are the results from `check_places.py` on 2026-12-05. The hashes of all 65 source files matched [sources.csv](../../../db/places/sources.csv). All 132 locations across the 17 courses were within the allowed distance of their source records.

| Source type | Locations | Distance to source | How it was verified |
| --- | --- | --- | --- |
| Bus stop `bus/<표지 번호>` | 49 | At most 0.1m | The national listing with the same number was within 8m of the Gwangju survey point. The shooting location was the survey point |
| Park `park/<지번>` | 8 | 0m | Gwangju park point |
| Bridge `bridge/<시설 번호>` | 20 | 0m | Inside Gwangju bridge geometry |
| Building `building/<지번>` | 30 | 29 locations 0~2.5m, 1 location 13.2m | Measured to the Ministry of Land, Infrastructure and Transport's building geometry. There is no geometry for the parcel of the Songjeong-dong Small Gymnasium. The location is on the road, 13.2m from Gwangju's sports facility point |
| OSM `way`·`node`·`relation` | 24 | 0~1.1m | OSM geometry with the same ID. For Pabalgyo and Songjeonggyo on the Gyeongancheon Stream Loop, the locations fall inside the same-named Gwangju bridge geometry rather than on the OSM roads |
| Cultural heritage `heritage/…` | 1 | 2.1m | Gonjiam Rock. Center of the OSM parcel geometry. There is no saved copy of the Korea Heritage Service coordinates |

The following entries lack evidence or could not be verified from a saved copy. No evidence was made up to fill the gaps.

- Every row in `landmarks.csv` has a value in the evidence column.
- The 8 places on Gyeongancheon Stream Loop and the 7 places on Namhansanseong Fortress Gate Walk have no rows in `landmarks.csv`. The only evidence is the one-line reason for publishing each place in the course file (`공개 지도 좌표로 등록` (Registered using public map coordinates), `건물 외곽이 중심에서 11m 안` (The building outline is within 11m of the center)). Distances to OSM geometry can be measured as shown in the table above.
- 50 places have no story. As specified in the canonical spec, places that could not be verified from the source data were left blank.
- All 82 story lines have the status `확인` (Verified). The numbers, stream names, and keywords in the evidence column were found in the cited source data. The evidence keywords must also appear verbatim in the story. For standard datasets, only rows within 300m of the place or rows whose bridge, park, facility, or tree-lined street name appears in the place name or story are checked. The Hoedeokgyo, Geumhogyo, and Pabalgyo rows in the national bridge standard dataset have coordinates of 0, so they are matched by name.
- Chim gwaejeong's `1751년에 고쳤습니다` (It was repaired in 1751) and `무기고나 무기 제작소` (an arsenal or weapons workshop), Cheongnyangdang's `누명을 쓰고` (was falsely accused), and Gonjiam Rock's `벼락` (lightning strike) were found in the description text (`web/*-text.html`) that the National Heritage Portal detail pages load separately. If these three files are missing from `world2/web/`, `check_places.py` displays `파일 없음` (File missing) and marks the three stories as `실패` (Failed).
- The 34 lines about origins or introductions that contained no numbers or stream names were grouped by how the sources worded them. The 20 lines whose sources used `~다고 한다` (it is said that), `~는 것이다` (the explanation is that), or `전해진다` (the story goes), or recounted past events with `~었다고 해서` (because it is said that), end with `~라고 합니다` (it is said that) or `전합니다` (the story goes). The 14 lines whose sources stated something directly use direct wording. The entries for Cheongnyangdang (the shrine is documented, and the false accusation comes from an oral account), Gosangyo (the merger of the two villages is documented, and the meaning of Gojam comes from an oral account), and Namjong-myeon (incorporation in 1914 is documented, and the meaning of the name comes from an oral account) each use two sentences. For Gyeongan-dong, `일제강점기에 바뀐 것으로 봅니다` (It appears to have changed during the Japanese colonial period) was replaced with the record on the same page (慶安里 was changed to 京安里 in 1932).
- The source for Songjeong Cultural Center's `2021년에 사용 승인을 받은 2층 건물` (a 2-story building approved for use in 2021) was the Ministry of Land, Infrastructure and Transport's integrated GIS building data rather than Gwangju's building register. The source citation was corrected.

## Regeneration Check

On 2026-12-05, we cloned the repository into a new folder, removed the places from `walk-toechon.json`, and deleted 10 map images for the Toechon-myeon Walk. We ran steps 4·5·6 with the source files from `world2` and the commands in this document.

| Command | Time | Result |
| --- | --- | --- |
| `python3 db/places/build_walks.py <폴더>` | 86 seconds | All 16 course files matched the repository byte for byte. The Toechon-myeon Walk had 8 places (2 bus stops) and covered 2,900m |
| `python3 db/places/build_notes.py` | Under 1 second | All 3 generated files matched |
| `node db/places/build_boards.mjs <폴더>` | 42 seconds | All 167 images generated by this command (1 city map, 17 course maps and 17 thumbnails, and 132 photo spot maps) and `course-boards.ts` matched. The 10 deleted images were also regenerated byte for byte |

We excluded the rows in `landmarks.csv` from this check because a person selected them from the candidates. Running `find_places.py` with the Toechon bounding box (127.299, 37.465, 127.315, 37.478) returns all 8 places on the course as `통과` (Pass) candidates. A person chose the approach side for photo spots at bridges and OSM geometries. We did not record those points. `check_places.py` verifies that the resulting coordinates are within the allowed distance of the source geometry.

## Missing Records and Discrepancies

- Until 2026-12-05, the source URL for places other than bus stops also pointed to the national bus stop list (15067528). Each course file had a single `source` for the entire course. Now `build_walks.py` sets each place’s `source.url` to the URL of its dataset for 20 bridges, 29 buildings, the Songjeong-dong Small Gymnasium, 8 parks, and 59 Gonjiam rock sites. [Migration 033](../../../db/migrations/033_place_source_urls.sql) corrects the source URLs already registered. Keeping the provider names preserves the identity of the places. [Place Sources](../../PLACE-DATA-CANON.en.md#sources-for-places-created-from-public-data)
- For 6 of the 7 places on the Namhansanseong Fortress Gates Walk, the time limits exceeded the rule (walking time + 5 minutes, with a minimum of 10 minutes and a distance of 500m for the first place). The rule and file values were Hannamnu 13 minutes→18 minutes in the file, North Gate 14→16, West Gate 26→32, Cheongnyangdang 18→22, South Gate 25→32, and East Gate 33→41 minutes. On 2026-12-05, the user removed the time limits for Namhansanseong, so this course has no time limits. [Course Policy](../../QUEST-COURSE-CANON.en.md#course-policy)
- The source ID `building/4161010300101010088` for the Songjeong-dong Small Gymnasium is a land parcel number from the sports facilities dataset. It has no building geometry.

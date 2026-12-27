# Seoul Source Data Collection (Namsan Region and Seoul Expansion)

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/SEOUL-SOURCES-20261212.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-12 · [LocationQuest PRD](../PRD.en.md)

1. **Downloaded the files.** On 2026-12-12, we downloaded 96 files (2,558,390,950 bytes) of public source data and Seoul extracts without signing in. We stored them in `game-map/.terrain-cache/seoul/` on the Mac mini and recorded each file’s version, byte count, SHA-256, and terms of use in the tables below. Git excludes this directory through `/.terrain-cache/` in `game-map/.gitignore`, and Vercel excludes it from deployments through `/game-map/.terrain-cache` in `.vercelignore`.
2. **The build contains no data that prohibits commercial use.** All downloaded files are available under one of these terms: “No restrictions on permitted use,” Korea Open Government License Type 1, ODbL 1.0, CC BY 4.0, or the Copernicus DEM public terms. We skipped the portal listings marked Korea Open Government License Type 4 (pedestrian-only roads 15147477) and Type 3 (Seoul bridges 15125828) because they only linked to VWorld or the Seoul Open Data Plaza. The guide file in `restricted/` records their exclusion from the build.
3. **Found source data that was unavailable for Gwangju.** The Seoul Open Data Plaza dataset `서울시 경사도` (OA-22241) contains Seoul contour and spot elevation files (2025-03-20) from the 1:5,000 digital topographic map. This is the item the December 7 assessment marked “Could not find public contour data for Seoul.” The two Seoul bus stop datasets (the national file from the Ministry of Land, Infrastructure and Transport and Seoul’s bus stop location data) count as one source because the median distance between stops with matching IDs is 0.01m. We used OpenStreetMap bus stops as the second source for candidate stops in Namsan.
4. **Searched again for road surfaces, crosswalks, street trees, bridges, and missing layers.** At the user’s request that afternoon, we downloaded 36 more files covering Seoul’s traffic safety layers (lane markings, pavement markings, directional markings, safety zones, humps, safety signs, posts, advance crosswalk markings, intersections, and bus-only lanes, EPSG:5186), the crosswalk inventory updated on 2026-12-01, river polygons from the Ministry of Climate, Energy and Environment, building register title records and basic summaries, pedestrian overpasses, green strips, Yongsan-gu street trees (including sidewalk widths), steep slopes and retaining walls, and district speed bumps. The VWorld road centerline and building layers require sign-in, so we only listed them ([Sources that require sign-in](#sources-that-require-login)). The coordinator downloaded the National Geographic Information Institute’s 1:5,000 seamless digital topographic map (2024, 64 ZIP files). The build does not use it.
5. **Namsan place candidates.** In a 5×5 tile grid (4.8km on each side) centered on the N Seoul Tower tile, we selected 37 parks, 100 landmarks, and 386 bus stops that matched across two sources. We saved them as GeoJSON in `places/` for display on the map. We did not create courses or missions.

The commands for downloading the files and generating the Namsan candidates are in [Download Seoul source data](../../src/features/manage-sources/seoul/). Install the Python packages using the pinned versions in `requirements.txt` in the same directory.

## Downloaded Files

Paths are relative to `game-map/.terrain-cache/seoul/`. Only the first 12 characters of each SHA-256 hash are shown. To recompute the full hash, run `shasum -a 256` in the same directory.

### Terrain and Basemap

| Data | Provider · Download source | Path | Version | Bytes | SHA-256 | Terms of use |
| --- | --- | --- | --- | --- | --- | --- |
| Copernicus GLO-30 DSM N37 E126 | ESA · [AWS public bucket](https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N37_00_E126_00_DEM/Copernicus_DSM_COG_10_N37_00_E126_00_DEM.tif) | `dem/Copernicus_DSM_COG_10_N37_00_E126_00_DEM.tif` | 2021 public release (bucket file dated 2022-05-09) | 29,862,574 | `f530dd28308e` | Copernicus DEM GLO-30 Public. Required attribution wording. Commercial use allowed |
| OpenStreetMap South Korea extract | Geofabrik · [South Korea](https://download.geofabrik.de/asia/south-korea.html) | `osm/south-korea-261211.osm.pbf` | 2026-12-11T21:21:20Z (replication timestamp in the file header), downloaded 2026-12-12 | 294,040,428 | `01e61622be8f` | ODbL 1.0. Attribution required. Modified databases must use the same license. Commercial use allowed. Matches the accompanying MD5 `45ce055874c6` |
| OpenStreetMap Seoul extract | Extracted from the file above using longitude 126.72~127.22 and latitude 37.40~37.73. Includes complete ways that intersect the bounding box and member ways of non-boundary multipolygon relations. 3,919,428 nodes · 592,172 ways · 15,012 relations | `osm/seoul-261211.osm.pbf` | Same as above | 38,491,807 | `a3585c9dd8f5` | ODbL 1.0 |
| Administrative neighborhood boundaries | Statistics Korea SGIS → [vuski/admdongkor](https://github.com/vuski/admdongkor/blob/master/ver20261001/HangJeongDong_ver20261001.geojson) (commit `078ef4ac13b8`) | `admin/HangJeongDong_ver20261001.geojson` | ver20261001 (latest in the repository) | 34,652,038 | `843ece3a0b34` | CC BY 4.0. The original boundaries are under Korea Open Government License Type 1. Same SHA-256 as the file used for Gwangju. Seoul has 427 neighborhoods with `sido` set to `11` |

### Public Data Portal

| Data | Path | Version | Bytes | SHA-256 | Terms of use |
| --- | --- | --- | --- | --- | --- |
| [Retail business and commercial district data 15083033](https://www.data.go.kr/data/15083033/fileData.do) | `public-data/15083033.bin` (ZIP, includes Seoul CSV) | 2026-09-30, latest on the portal. Next version scheduled for 2027-01-31 | 349,070,686 | `c83b30e7a1d1` | No restrictions on permitted use |
| [National bus stop locations 15067528](https://www.data.go.kr/data/15067528/fileData.do) | `public-data/15067528.bin` (CSV, CP949) | 2026-11-09, latest on the portal | 22,328,212 | `ed0d652469aa` | No restrictions on permitted use |
| [National standard dataset for urban parks 15012890](https://www.data.go.kr/data/15012890/standard.do) 1,787 Seoul rows | `standard/std-15012890.json` | Row reference dates 2023-08-18 ~ 2026-11-12 | 907,645 | `4287c90b8c2d` | No restrictions on permitted use |
| [National standard dataset for bridges 15028196](https://www.data.go.kr/data/15028196/standard.do) 281 Seoul rows | `standard/std-15028196.json` | Row reference date 2020-01-01 | 330,689 | `a3eb367de99e` | No restrictions on permitted use |
| [National standard dataset for tree-lined streets 15021145](https://www.data.go.kr/data/15021145/standard.do) 831 Seoul rows | `standard/std-15021145.json` | Row reference dates 2022-10-31 ~ 2026-11-20 | 540,569 | `d5ab73d634a3` | No restrictions on permitted use |
| [National standard dataset for museums and art galleries 15017323](https://www.data.go.kr/data/15017323/standard.do) 173 Seoul rows | `standard/std-15017323.json` | Row reference dates 2018-05-15 ~ 2026-11-16 | 157,316 | `5e196c8f0113` | No restrictions on permitted use |
| [National standard dataset for libraries 15013109](https://www.data.go.kr/data/15013109/standard.do) 533 Seoul rows | `standard/std-15013109.json` | Row reference dates 2018-05-01 ~ 2026-11-30 | 515,318 | `0edd22e8b681` | No restrictions on permitted use |
| [National standard dataset for tourist attractions 15021141](https://www.data.go.kr/data/15021141/standard.do) 64 Seoul rows | `standard/std-15021141.json` | Row reference dates 2025-08-13 ~ 2026-11-16 | 55,200 | `2dfafbbfd498` | No restrictions on permitted use |

- The latest portal versions of the retail business and national bus stop files had the same SHA-256 hashes as the copies archived for Gwangju (`public-data/shops-raw/15083033.bin`, `public-data/world2/15067528.bin`). We deleted the downloaded copies and created hard links to the archived files. The links require no additional space for file contents.
- We fetched the national standard datasets using the same requests as for Gwangju (10,000 rows at a time). We kept rows with `서울특별시` or `서울시` in a value, or with coordinates inside the Seoul bounding box and no mention of Gyeonggi or Incheon. We dropped the phone number column. All retained rows have Seoul addresses and Seoul providers.
- Only the bridge dataset page displays terms of use (“No restrictions on permitted use”). The other five pages show no terms, so we used the records for the same dataset IDs in Gwangju’s [source list](../../db/places/sources.csv), which say “No restrictions on permitted use.”

### Seoul Open Data Plaza

The Seoul Open Data Plaza terms reviewed in the [December 7 assessment](SEOUL-DIAG-SOURCES-20261207.en.md#3-seoul-only-data-sources-and-licenses) generally allow free use with attribution (Article 11), require the results screen to state that it uses “Seoul Metropolitan Government public data” (Article 10③), and allow file downloads without membership (Article 5①). These downloads also worked without signing in. On 2026-12-12, we recorded the permitted uses shown on each dataset page. “Full table export” means we downloaded the entire table for a dataset without a file listing using the same request as the page’s `CSV 내려받기` (Download CSV) button. The version is the data update date shown that day.

| Dataset | Data | Path | Version | Bytes | SHA-256 | Terms of use |
| --- | --- | --- | --- | --- | --- | --- |
| [OA-11674](https://data.seoul.go.kr/dataList/OA-11674/S/1/datasetView.do) | Seoul bridge locations (GRS80 coordinate system) | `OA-11674/TL_SPOT_BRIDGE.zip` | File modified 2020-03-02 | 181,575 | `e1aa49edb1c4` | No restrictions on permitted use |
| [OA-11680](https://data.seoul.go.kr/dataList/OA-11680/S/1/datasetView.do) | Seoul motor vehicle-only road locations (GRS80 coordinate system) | `OA-11680/TL_SPRD_MTRWY.zip` | File modified 2020-03-02 | 531,892 | `07f66317b112` | No restrictions on permitted use |
| [OA-13122](https://data.seoul.go.kr/dataList/OA-13122/S/1/datasetView.do) | Seoul public parking guide | `OA-13122/서울시 공영주차장 안내 정보.csv` | Full table export · Data updated 2026-12-12 | 787,521 | `0d7f877b9439` | No restrictions on permitted use |
| [OA-15017](https://data.seoul.go.kr/dataList/OA-15017/S/1/datasetView.do) | Seoul road sign installations | `OA-15017/서울특별시 도로표지 설치현황(20250417).csv` | File modified 2025-04-17 | 2,295,328 | `05d58f4f581b` | No restrictions on permitted use |
| [OA-15067](https://data.seoul.go.kr/dataList/OA-15067/S/1/datasetView.do) | Seoul bus stop locations | `OA-15067/컬럼정의_서울시 버스정류소 위치정보.xlsx` | File modified 2024-04-23 | 9,207 | `04d179b155b7` | No restrictions on permitted use |
| [OA-15067](https://data.seoul.go.kr/dataList/OA-15067/S/1/datasetView.do) | Seoul bus stop locations | `OA-15067/서울시버스정류소위치정보(20261102).xlsx` | File modified 2026-11-24 | 741,535 | `0de717f98670` | No restrictions on permitted use |
| [OA-15487](https://data.seoul.go.kr/dataList/OA-15487/S/1/datasetView.do) | Seoul cultural venues | `OA-15487/서울시 문화공간 정보.csv` | Full table export · Data updated 2026-12-12 | 1,554,138 | `6a7d1d24a257` | Korea Open Government License Type 1 (Type 4 when checked on 2026-12-26). [Removed from the places](#replacing-the-cultural-venue-dataset-2026-12-26) |
| [OA-15529](https://data.seoul.go.kr/dataList/OA-15529/S/1/datasetView.do) | Seoul neighborhood planning facilities (park spatial data) | `OA-15529/UPIS_SHP_ZON216.zip` | File modified 2023-11-13 | 963,192 | `6530ac26df19` | No restrictions on permitted use |
| [OA-15546](https://data.seoul.go.kr/dataList/OA-15546/S/1/datasetView.do) | Seoul traffic signal data | `OA-15546/교통안전시설물 테이블 정의서(부착대).pdf` | File modified 2022-11-15 | 99,985 | `d4b0e2db709d` | No restrictions on permitted use |
| [OA-15546](https://data.seoul.go.kr/dataList/OA-15546/S/1/datasetView.do) | Seoul traffic signal data | `OA-15546/신호등(부착대).csv` | File modified 2023-06-23 | 13,284,355 | `b41a21af6a4d` | No restrictions on permitted use |
| [OA-15554](https://data.seoul.go.kr/dataList/OA-15554/S/1/datasetView.do) | Seoul traffic safety facilities (crosswalk data) | `OA-15554/횡단보도 위치 및 부착대 정보.zip` | File modified 2021-08-09 | 20,500,176 | `a99a0e19c0b0` | No restrictions on permitted use |
| [OA-15765](https://data.seoul.go.kr/dataList/OA-15765/F/1/datasetView.do) | Seoul median barriers and barriers against unauthorized crossing | `OA-15765/서울시 중앙분리대 및 무단횡단 방지시설 현황(20181231).zip` | File modified 2019-09-26 | 408,047 | `423be215795d` | No restrictions on permitted use |
| [OA-15788](https://data.seoul.go.kr/dataList/OA-15788/S/1/datasetView.do) | Seoul river region register | `OA-15788/서울시 하천구역 대장 정보.csv` | Full table export · Data updated 2026-12-12 | 123,444 | `b21e1f06f804` | No restrictions on permitted use |
| [OA-15791](https://data.seoul.go.kr/dataList/OA-15791/S/1/datasetView.do) | Seoul levees and bank protection structures | `OA-15791/서울시 제방 및 호안 정보.csv` | Full table export · Data updated 2026-12-12 | 189,453 | `1668f32547eb` | No restrictions on permitted use |
| [OA-20961](https://data.seoul.go.kr/dataList/OA-20961/F/1/datasetView.do) | Seoul urban planning facility locations (public, cultural, and sports facilities) | `OA-20961/534_UQ155_도시계획시설(공공문화체육시설)_202609.zip` | File modified 2026-09-10 | 1,092,535 | `c5d4e0667656` | No restrictions on permitted use |
| [OA-20962](https://data.seoul.go.kr/dataList/OA-20962/F/1/datasetView.do) | Seoul urban planning facility locations (disaster prevention facilities) | `OA-20962/537_UQ156_도시계획시설(방재시설)_202609.zip` | File modified 2026-09-10 | 496,388 | `e84ef99d59da` | No restrictions on permitted use |
| [OA-21129](https://data.seoul.go.kr/dataList/OA-21129/S/1/datasetView.do) | Seoul urban planning facility spatial data (open-space facilities) | `OA-21129/533_UQ153_도시계획시설(공간시설)_202609.zip` | File modified 2026-09-10 | 3,082,678 | `d85d814efcfc` | No restrictions on permitted use |
| [OA-21134](https://data.seoul.go.kr/dataList/OA-21134/S/1/datasetView.do) | Seoul urban planning facility spatial data (roads) | `OA-21134/536_UQ151_도시계획시설(도로)_202609.zip` | File modified 2026-09-10 | 14,479,305 | `f308443e39a2` | No restrictions on permitted use |
| [OA-21135](https://data.seoul.go.kr/dataList/OA-21135/S/1/datasetView.do) | Seoul land-use zone geospatial data (urban nature park zones) | `OA-21135/561_UQ142_용도구역(도시자연공원구역)_202609.zip` | File modified 2026-09-11 | 312,570 | `33fef2a0e280` | Unrestricted use |
| [OA-21137](https://data.seoul.go.kr/dataList/OA-21137/S/1/datasetView.do) | Seoul designated cultural heritage zone geospatial data | `OA-21137/544_CUL211_문화재지정구역_202609.zip` | File modified 2026-09-11 | 23,385 | `3c8a777bf069` | Unrestricted use |
| [OA-21138](https://data.seoul.go.kr/dataList/OA-21138/S/1/datasetView.do) | Seoul designated cultural heritage zone geospatial data (line features) | `OA-21138/545_CUL210_문화재지정구역(선형)_202609.zip` | File modified 2026-09-11 | 160,881 | `27a343bf9824` | Unrestricted use |
| [OA-21208](https://data.seoul.go.kr/dataList/OA-21208/S/1/datasetView.do) | Seoul pedestrian network geospatial data by district | `OA-21208/서울시 자치구별 도보 네트워크 공간정보.csv` | Full table export · Data updated 2026-12-12 | 112,280,517 | `6d1a12508fd5` | Unrestricted use |
| [OA-21209](https://data.seoul.go.kr/dataList/OA-21209/S/1/datasetView.do) | Seoul crosswalk locations along major roads | `OA-21209/서울시 대로변 횡단보도 위치정보.csv` | Full table export · Data updated 2026-12-12 | 4,754,306 | `3ad4098497b0` | Unrestricted use |
| [OA-21211](https://data.seoul.go.kr/dataList/OA-21211/S/1/datasetView.do) | Seoul subway entrance wheelchair lift locations | `OA-21211/서울시 지하철 출입구 리프트 위치정보.csv` | Full table export · Data updated 2026-12-12 | 10,489 | `098903484250` | Unrestricted use |
| [OA-21212](https://data.seoul.go.kr/dataList/OA-21212/S/1/datasetView.do) | Seoul subway station elevator locations | `OA-21212/서울시 지하철역 엘리베이터 위치정보.csv` | Full table export · Data updated 2026-12-12 | 70,155 | `383584be7bfb` | Unrestricted use |
| [OA-21213](https://data.seoul.go.kr/dataList/OA-21213/S/1/datasetView.do) | Seoul geospatial data on underground passages connected to subway stations | `OA-21213/서울시 지하철역 연계 지하도 공간정보.csv` | Full table export · Data updated 2026-12-12 | 1,244,972 | `2b2c858427d3` | Unrestricted use |
| [OA-21232](https://data.seoul.go.kr/dataList/OA-21232/S/1/datasetView.do) | Seoul subway station master data | `OA-21232/서울시 역사마스터 정보.csv` | Full table export · Data updated 2026-12-12 | 40,334 | `bd2080962641` | Unrestricted use |
| [OA-21247](https://data.seoul.go.kr/dataList/OA-21247/S/1/datasetView.do) | Seoul City Wall Trail information for 6 sections (Korean) | `OA-21247/서울시 한양도성 순성길 6개구간 정보(국문).csv` | Full table export · Data updated 2026-12-12 | 31,171 | `763965db2e43` | Korea Open Government License Type 1 |
| [OA-21306](https://data.seoul.go.kr/dataList/OA-21306/S/1/datasetView.do) | Seoul firefighting water supply facility inventory | `OA-21306/소방용수시설 표준등록 현행화_2026.xlsx` | File modified 2026-09-11 | 7,113,355 | `7ee13b1a5efa` | Unrestricted use |
| [OA-21696](https://data.seoul.go.kr/dataList/OA-21696/S/1/datasetView.do) | Seoul Safe Routes Home safety infrastructure | `OA-21696/안심귀갓길 안전시설물 통합데이터_SHP.zip` | File modified 2023-07-03 | 482,869 | `3f833eb22cc7` | Unrestricted use |
| [OA-21696](https://data.seoul.go.kr/dataList/OA-21696/S/1/datasetView.do) | Seoul Safe Routes Home safety infrastructure | `OA-21696/안심귀갓길_안전시설물(코드유형).xlsx` | File modified 2023-07-03 | 10,470 | `6d3ce8568b86` | Unrestricted use |
| [OA-21698](https://data.seoul.go.kr/dataList/OA-21698/S/1/datasetView.do) | Seoul facility data | `OA-21698/서울시 시설물 정보(공간파일).zip` | File modified 2023-01-02 | 521,203 | `feb8e80acb57` | Unrestricted use |
| [OA-21699](https://data.seoul.go.kr/dataList/OA-21699/S/1/datasetView.do) | Seoul pedestrian access point data | `OA-21699/서울시 보행자 출입구 정보(공간파일).zip` | File modified 2023-01-02 | 2,486,018 | `cfcce59f1d61` | Unrestricted use |
| [OA-21699](https://data.seoul.go.kr/dataList/OA-21699/S/1/datasetView.do) | Seoul pedestrian access point data | `OA-21699/출입구 관련 세부정의서.hwpx` | File modified 2023-04-21 | 88,727 | `e057f77b97fa` | Unrestricted use |
| [OA-21700](https://data.seoul.go.kr/dataList/OA-21700/S/1/datasetView.do) | Seoul vehicle access point data | `OA-21700/서울시 차량 출입구 정보(공간파일).zip` | File modified 2023-01-02 | 360,031 | `4aec8ab5ceda` | Unrestricted use |
| [OA-22205](https://data.seoul.go.kr/dataList/OA-22205/S/1/datasetView.do) | Seoul streetlight locations | `OA-22205/서울시 가로등 위치 정보_20261118.csv` | File modified 2026-11-18 | 648,034 | `b47d304ac046` | Unrestricted use |
| [OA-22241](https://data.seoul.go.kr/dataList/OA-22241/F/1/datasetView.do) | Seoul terrain slopes | `OA-22241/서울시 경사도.zip` | File modified 2023-12-26 | 103,960,741 | `0243111efc7b` | Unrestricted use |
| [OA-22241](https://data.seoul.go.kr/dataList/OA-22241/F/1/datasetView.do) | Seoul terrain slopes | `OA-22241/서울시 등고선.zip` | File modified 2025-03-20 | 45,852,601 | `4fbe3c7e061b` | Unrestricted use |
| [OA-22354](https://data.seoul.go.kr/dataList/OA-22354/F/1/datasetView.do) | Seoul pedestrian lighting inventory (latitude and longitude) | `OA-22354/서울시 보행등 경도 위도 현황_20260213.xlsx` | File modified 2026-02-13 | 1,207,643 | `dfb40b37d776` | Unrestricted use |
| [OA-22364](https://data.seoul.go.kr/dataList/OA-22364/F/1/datasetView.do) | Seoul traffic signal and crosswalk inventory and locations by district | `OA-22364/서울특별시_자치구별 신호등 및 횡단보도 위치 및 현황_20230530.xlsx` | File modified 2024-05-22 | 5,610,262 | `d8b681b8db45` | Unrestricted use |
| [OA-22438](https://data.seoul.go.kr/dataList/OA-22438/S/1/datasetView.do) | Seoul Trail route information | `OA-22438/서울둘레길 코스정보.csv` | Full table export · Data updated 2026-12-12 | 11,734 | `bfc322fbbb1e` | Unrestricted use |
| [OA-22579](https://data.seoul.go.kr/dataList/OA-22579/S/1/datasetView.do) | Seoul nighttime viewpoints | `OA-22579/서울시 야경명소 정보.csv` | Full table export · Data updated 2026-12-12 | 86,810 | `f0586e0ba141` | Korea Open Government License Type 1 |
| [OA-22650](https://data.seoul.go.kr/dataList/OA-22650/S/1/datasetView.do) | Seoul road route data | `OA-22650/서울시 도로노선 정보.csv` | Full table export · Data updated 2026-12-12 | 850,613 | `b926c1f284b7` | Unrestricted use |
| [OA-22904](https://data.seoul.go.kr/dataList/OA-22904/S/1/datasetView.do) | Seoul street tree locations (longitude, latitude) | `OA-22904/2026 서울시 가로수 위치정보.xlsx` | File modified 2026-08-26 | 12,928,578 | `a24e0f9d26d1` | Unrestricted use |
| [OA-22906](https://data.seoul.go.kr/dataList/OA-22906/S/1/datasetView.do) | Seoul crosswalk data by district | `OA-22906/서울시 자치구 횡단보도 정보.csv` | File modified 2026-08-10 | 4,884,124 | `2ccd31ed15f9` | Unrestricted use |
| [OA-23081](https://data.seoul.go.kr/dataList/OA-23081/F/1/datasetView.do) | Seoul intersection and crosswalk facility and location data | `OA-23081/서울시 교차로 및 횡단보도 시설·위치정보_20260824.xlsx` | File modified 2026-09-07 | 1,735,662 | `1a5db9ea7a1c` | Unrestricted use |
| [OA-394](https://data.seoul.go.kr/dataList/OA-394/S/1/datasetView.do) | Seoul major park inventory | `OA-394/서울시 주요 공원현황(2026 하반기).xlsx` | File modified 2026-09-23 | 153,429 | `9a64b3159973` | Unrestricted use |

### Additional files received (2026-12-12 afternoon)

User instruction (2026-12-12): "The source data for Seoul's road surfaces, crosswalks, street trees, and bridges hasn't been incorporated yet. - Incorporate it using the source data we already have, and find more sources where data is missing." The Seoul Open Data Plaza files were obtained in the same way as the files in the table above.

| Dataset | Data | Path (relative to `seoul-open/`) | Version | Bytes | SHA-256 | Terms of use |
| --- | --- | --- | --- | --- | --- | --- |
| [OA-1321](https://data.seoul.go.kr/dataList/OA-1321/S/1/datasetView.do) | Seoul green space locations (WGS1984 coordinate system) | `OA-1321/서울시 녹지대 위치정보 (좌표계: WGS1984).csv` | Full table export · Data updated 2022-10-14 | 285,452 | `ca4b82c5fc2b` | Unrestricted use |
| [OA-1324](https://data.seoul.go.kr/dataList/OA-1324/S/1/datasetView.do) | Seoul tree locations in parks and on private land (WGS1984 coordinate system) | `OA-1324/서울시 공원 및 사유지수목 위치정보 (좌표계: WGS1984).csv` | Full table export · Data updated 2022-10-14 | 652,614 | `e864c0a46606` | Unrestricted use |
| [OA-15533](https://data.seoul.go.kr/dataList/OA-15533/S/1/datasetView.do) | Seoul traffic safety zone data | `OA-15533/A005_A(20250417).zip` | File modified 2025-04-17 | 1,533,805 | `79a4758ac7e2` | Unrestricted use |
| [OA-15534](https://data.seoul.go.kr/dataList/OA-15534/S/1/datasetView.do) | Seoul intersection data | `OA-15534/A008_P_20250814.zip` | File modified 2025-08-14 | 534,342 | `a77b4d4fd288` | Unrestricted use |
| [OA-15535](https://data.seoul.go.kr/dataList/OA-15535/S/1/datasetView.do) | Seoul pavement text marking data | `OA-15535/A054_P(노면표시).zip` | File modified 2025-04-17 | 26,612,703 | `58dd2b4fdf1e` | Unrestricted use |
| [OA-15536](https://data.seoul.go.kr/dataList/OA-15536/S/1/datasetView.do) | Seoul directional marking data | `OA-15536/A055_P_방향표시_20260910.zip` | File modified 2026-09-17 | 6,071,161 | `641432b09b0c` | Unrestricted use |
| [OA-15537](https://data.seoul.go.kr/dataList/OA-15537/S/1/datasetView.do) | Seoul lane marking data | `OA-15537/차선시설물현황_0724.xlsx` | File modified 2023-07-24 | 20,653,300 | `d3056d40a251` | Unrestricted use |
| [OA-15537](https://data.seoul.go.kr/dataList/OA-15537/S/1/datasetView.do) | Seoul lane marking data | `OA-15537/A058_L_차선.zip` | File modified 2021-08-09 | 27,185,849 | `6a930a8b70b7` | Unrestricted use |
| [OA-15538](https://data.seoul.go.kr/dataList/OA-15538/S/1/datasetView.do) | Seoul traffic signal controller data | `OA-15538/A061_P_제어기.zip` | File modified 2021-08-09 | 377,655 | `39c1185668ca` | Unrestricted use |
| [OA-15539](https://data.seoul.go.kr/dataList/OA-15539/S/1/datasetView.do) | Seoul traffic infrastructure support pole data | `OA-15539/A062_P_지주.zip` | File modified 2021-08-09 | 6,980,557 | `f391eebdbf13` | Unrestricted use |
| [OA-15540](https://data.seoul.go.kr/dataList/OA-15540/S/1/datasetView.do) | Seoul traffic safety sign data | `OA-15540/A064_P_안전표시_20260213.zip` | File modified 2026-02-13 | 11,796,462 | `7b089d2908c5` | Unrestricted use |
| [OA-15541](https://data.seoul.go.kr/dataList/OA-15541/S/1/datasetView.do) | Seoul speed hump data | `OA-15541/교통안전시설물 테이블 정의서(험프).pdf` | File modified 2024-11-11 | 155,272 | `021d69b2d71e` | Unrestricted use |
| [OA-15541](https://data.seoul.go.kr/dataList/OA-15541/S/1/datasetView.do) | Seoul speed hump data | `OA-15541/A067_A(험프20250417).zip` | File modified 2025-04-17 | 1,409,940 | `9a92b15256a0` | Unrestricted use |
| [OA-15542](https://data.seoul.go.kr/dataList/OA-15542/S/1/datasetView.do) | Seoul advance crosswalk warning marking data | `OA-15542/A068_P(20250417).zip` | File modified 2025-04-17 | 1,391,827 | `18a3c62c91b6` | Unrestricted use |
| [OA-15546](https://data.seoul.go.kr/dataList/OA-15546/S/1/datasetView.do) | Seoul traffic signal data | `OA-15546/서울시 신호등 관련 정보.csv` | Full table export · Data updated 2026-12-01 | 21,030,722 | `941de165c738` | Unrestricted use |
| [OA-15554](https://data.seoul.go.kr/dataList/OA-15554/S/1/datasetView.do) | Seoul traffic safety infrastructure data for crosswalks | `OA-15554/서울시 교통안전시설물 횡단보도 정보.csv` | Full table export · Data updated 2026-12-01 | 26,833,312 | `13905178b5f9` | Unrestricted use |
| [OA-15554](https://data.seoul.go.kr/dataList/OA-15554/S/1/datasetView.do) | Seoul traffic safety infrastructure data for crosswalks | `OA-15554/교통안전시설물 테이블 정의서(횡단보도).hwpx` | File modified 2023-08-04 | 65,920 | `09120325763f` | Unrestricted use |
| [OA-21210](https://data.seoul.go.kr/dataList/OA-21210/S/1/datasetView.do) | Seoul pedestrian overpass geospatial data | `OA-21210/서울시 육교 공간정보.csv` | Full table export · Data updated 2026-12-12 | 482,476 | `5044a9e5315b` | Unrestricted use |
| [OA-21291](https://data.seoul.go.kr/dataList/OA-21291/S/1/datasetView.do) | Seoul bicycle amenities | `OA-21291/서울시 자전거 편의시설.csv` | Full table export · Data updated 2026-12-12 | 2,694,634 | `87a010b97db0` | Unrestricted use |
| [OA-22353](https://data.seoul.go.kr/dataList/OA-22353/F/1/datasetView.do) | Pedestrian overpass locations in Seoul | `OA-22353/서울특별시_보도육교 위치현황_20211220.csv` | File modified 2024-05-22 | 7,628 | `0c24abc03ece` | No restrictions on permitted use |
| [OA-22361](https://data.seoul.go.kr/dataList/OA-22361/F/1/datasetView.do) | Pedestrian overpass information for Seoul | `OA-22361/서울특별시_육교정보_20221231.csv` | File modified 2024-05-22 | 14,943 | `907ee8b18d9a` | No restrictions on permitted use |
| [OA-22396](https://data.seoul.go.kr/dataList/OA-22396/S/1/datasetView.do) | Bus-only lane locations in Seoul | `OA-22396/A058_L_20260213.zip` | File modified 2026-02-13 | 277,781 | `949a712fcb04` | No restrictions on permitted use |
| [OA-22422](https://data.seoul.go.kr/dataList/OA-22422/S/1/datasetView.do) | Seoul building register basic overview | `OA-22422/서울시 건축물대장 기본개요.csv` | Full table export · Data updated 2026-12-12 | 849,340,900 | `ac7a3c04d13a` | No restrictions on permitted use |
| [OA-22424](https://data.seoul.go.kr/dataList/OA-22424/S/1/datasetView.do) | Seoul building register title section | `OA-22424/서울시 건축물대장 표제부.csv` | Full table export · Data updated 2026-12-12 | 276,444,684 | `14446439e531` | No restrictions on permitted use |

Files from the Public Data Portal are stored at `national/<번호>.bin` (the original filenames had ZIP or CSV extensions).

| ID | Dataset | Path | Version | Bytes | SHA-256 | Terms of use |
| --- | --- | --- | --- | --- | --- | --- |
| [15036595](https://www.data.go.kr/data/15036595/fileData.do) | Retaining walls and stone masonry in Gwangjin-gu, Seoul | `national/15036595.bin` | 2022-01-28 (modified 2025-08-01) | 3,083 | `4f563e97ce50` | No restrictions on permitted use |
| [15043012](https://www.data.go.kr/data/15043012/fileData.do) | Speed bumps in Dongjak-gu, Seoul | `national/15043012.bin` | 2026-06-16 | 99,855 | `4c0b1d013469` | No restrictions on permitted use |
| [15083292](https://www.data.go.kr/data/15083292/fileData.do) | Ministry of the Interior and Safety steep slope inventory (nationwide, including retaining walls and embankment walls) | `national/15083292.bin` | 2026-06-30 | 2,516,425 | `32ef60ea85e9` | No restrictions on permitted use |
| [15084652](https://www.data.go.kr/data/15084652/fileData.do) | Steep slopes in Seongdong-gu, Seoul | `national/15084652.bin` | 2025-09-11 | 2,211 | `c996482989a9` | No restrictions on permitted use |
| [15086272](https://www.data.go.kr/data/15086272/fileData.do) | Traffic safety facilities in Gwangjin-gu, Seoul (speed bumps) | `national/15086272.bin` | 2026-09-04 | 296,590 | `ed7d1c886c06` | No restrictions on permitted use |
| [15104218](https://www.data.go.kr/data/15104218/fileData.do) | Korea Expressway Corporation road alignments (expressway outlines and centerlines) | `national/15104218.bin` | 2026-06-09 | 54,180,456 | `26f1e22c1fd2` | No restrictions on permitted use |
| [15109298](https://www.data.go.kr/data/15109298/fileData.do) | Spatial data for walking tours in Yongsan-gu, Seoul | `national/15109298.bin` | 2022-12-07 (modified 2025-08-18) | 10,019 | `a325d795bce5` | No restrictions on permitted use |
| [15109415](https://www.data.go.kr/data/15109415/fileData.do) | Street tree information for Yongsan-gu, Seoul | `national/15109415.bin` | 2026-09-22 | 2,937,294 | `60c0b903fda7` | No restrictions on permitted use |
| [15111353](https://www.data.go.kr/data/15111353/fileData.do) | Speed bumps in Seongdong-gu, Seoul | `national/15111353.bin` | 2022-12-15 (modified 2025-09-18) | 191,697 | `f60e279ac78e` | No restrictions on permitted use |
| [15143788](https://www.data.go.kr/data/15143788/fileData.do) | Seoul Facilities Corporation bridge information for motor vehicle-only roads in Seoul | `national/15143788.bin` | 2026-07-27 | 10,675 | `3dd1daaa73e4` | No restrictions on permitted use |
| [15164994](https://www.data.go.kr/data/15164994/fileData.do) | Ministry of Climate, Energy and Environment river information management data for flood management regions | `national/15164994.bin` | Modified 2026-10-06 | 2,917,600 | `38bc9eb1c24a` | No restrictions on permitted use |
| [15165046](https://www.data.go.kr/data/15165046/fileData.do) | Ministry of Climate, Energy and Environment river information management spatial data (3,873 river polygons, 88 in the Seoul bounding box) | `national/15165046.bin` | Added 2026-09-14, modified 2026-10-06 | 72,696,125 | `f47bb8b0f4d7` | No restrictions on permitted use |

- The traffic safety facility layers (OA-15533~15542, OA-22396) are shapefiles from Seoul's traffic safety facility management system. All use EPSG:5186. Feature counts are 341,957 lane marking lines, 220,827 safety sign points, 177,175 pavement text points, 158,373 directional marking points, 141,389 post points, 35,476 advance crosswalk warning points, 18,384 speed hump polygons, 12,425 safety zone polygons, 8,097 intersection points, 4,383 traffic signal controller points, and 3,249 bus-only lane lines.
- Crosswalks. The inventory updated 2026-12-01 (full OA-15554 table, latest installation date 2026-11-19) contains 51,981 crosswalk IDs. Of those IDs, 37,323 appear in the 2021-08-09 polygon file, 40,282 appear in the district crosswalk points (OA-22906, 2026-03-20), and 9,681 appear in neither file. The inventory's spatial column is empty, so we join it to the polygon and point files by crosswalk ID to get the geometry.
- The river dataset (15165046) contains 3,873 polygons in Web Mercator (EPSG:3857). Of those, 88 are inside the Seoul bounding box, including the Han River, Cheonggyecheon Stream, Jungnangcheon Stream, Anyangcheon Stream, Tancheon Stream, and Yangjaecheon Stream.
- The Yongsan-gu street tree dataset (15109415) includes latitude, longitude, sidewalk width, and road width for each tree. Its version is from the same year as the citywide Seoul street tree dataset (OA-22904).
- The nationwide steep slope dataset (15083292) provides addresses and has no coordinates. It lists 739 sites in Seoul, including 38 in Jung-gu and Yongsan-gu. The Gwangjin-gu retaining wall and stone masonry dataset (15036595) includes start and end coordinates. The four district speed bump datasets (Dongjak-gu, Gwangjin-gu, and Seongdong-gu) cover areas outside the Namsan region.
- The building register basic overview (OA-22422, 849,340,900 bytes) and title section (OA-22424, 276,444,684 bytes) cover all of Seoul and include building names, parcel numbers, uses, and floor counts. They have no coordinates, so we use parcel numbers to join the records to VWorld buildings.

### Datasets excluded from the build

| Dataset | Terms of use | Handling |
| --- | --- | --- |
| [Ministry of Land, Infrastructure and Transport urban planning data for existing pedestrian-only roads 15147477](https://www.data.go.kr/data/15147477/fileData.do) | Korea Open Government License Type 4 (attribution required, no commercial use, no modifications) | The portal only provides a VWorld link that requires login, so we could not download the file. The build excludes it even if we obtain it |
| [Ministry of Land, Infrastructure and Transport existing roads 15125057](https://www.data.go.kr/data/15125057/fileData.do) · [Road land-use zones (continuous thematic layer) 15147050](https://www.data.go.kr/data/15147050/fileData.do) · [Integrated building information master dataset 15146873](https://www.data.go.kr/data/15146873/fileData.do) | Korea Open Government License Type 4 | The portal only provides VWorld links. We did not download the files, and the build excludes them |
| [Seoul bridge locations 15125828](https://www.data.go.kr/data/15125828/fileData.do) | The Public Data Portal lists Korea Open Government License Type 3 (no modifications) | The portal only provides a link. We downloaded the same file from the Seoul Open Data Plaza as OA-11674 ("No restrictions on permitted use") |

We recorded the same information in `restricted/README-빌드제외.txt`. The map and place builds skip files added to this folder.

## Sources that require login

The datasets below use Korea Open Government License Type 1 or have "No restrictions on permitted use." The Public Data Portal only links to VWorld, the National Geographic Information Platform, or Architecture HUB, so we could not download them without logging in. The National Geographic Information Platform's map page checks login and user authentication before download, as shown by the login and user authentication variables in the page source. The coordinator obtained the continuous digital topographic map ([below](#national-geographic-information-institute-continuous-digital-topographic-map-downloaded-excluded-from-the-build)).

| Dataset | Terms of use | Download source | What it provides for Seoul |
| --- | --- | --- | --- |
| [National Geographic Information Institute basic spatial data 15059910](https://www.data.go.kr/data/15059910/fileData.do) · [Digital maps 15015482](https://www.data.go.kr/data/15015482/fileData.do) | Korea Open Government License Type 1 | National Geographic Information Platform map.ngii.go.kr | We obtained the continuous digital topographic map using the procedure below |
| [Ministry of Land, Infrastructure and Transport continuous digital topographic map building layer 15125047](https://www.data.go.kr/data/15125047/fileData.do) | Korea Open Government License Type 1 | VWorld | Names of buildings marked with map symbols |
| [Ministry of Land, Infrastructure and Transport road centerlines 15146878](https://www.data.go.kr/data/15146878/fileData.do) | Korea Open Government License Type 1 | VWorld | Road centerlines and widths |
| [Ministry of Land, Infrastructure and Transport building register title section 15044720](https://www.data.go.kr/data/15044720/fileData.do) | No restrictions on permitted use | Architecture HUB | We obtained the Seoul version from the Seoul Open Data Plaza as OA-22424 |
| [Digital map of road name addresses and object addresses 15096723](https://www.data.go.kr/data/15096723/fileData.do) | No restrictions on permitted use | Road Name Address website | Entrance and object points (requires an application and review) |

### National Geographic Information Institute Continuous Digital Topographic Map (Downloaded, Excluded from the Build)

The coordinator downloaded the 2024 version of the 1:5,000 continuous digital map for all of Seoul from the National Land Information Platform on 2026-12-12. The build does not use it.

| Item | Value |
| --- | --- |
| Path | `game-map/.terrain-cache/seoul/ngii/continuous-5000-2024/` (folder excluded from Git and deployment) |
| Files | 64 ZIP files containing SHP files, 450,502,842 bytes. By category: transportation (A) 17, buildings (B) 2, facilities (C) 24, vegetation (D) 2, hydrography (E) 6, terrain (F) 4, boundaries (G) 5, and annotations (H) 4. Filename pattern: `(B021)연속수치지도(서울특별시)_<N3A·N3L·N3P>_<레이어 코드>.zip` |
| Hash | `SHA256SUMS` in the same folder (8,000 bytes, SHA-256 `aecd5a51a998`). On 2026-12-12, the coordinator verified again that all 64 files matched |
| Version | 2024 |
| Terms of use | Korea Open Government License Type 1 |

Download process:

1. The user signed in to the National Land Information Platform in Safari with a KakaoTalk account.
2. On the map screen, the coordinator requested the 1:5,000 continuous digital topographic map (SHP) for the Seoul administrative area. The coordinator entered the date of birth supplied by the user and the purpose "Production and use › Building application systems and platforms" on the form. The coordinator agreed to the requirements and registered 2024 and all 8 categories in the data selection section of the request history.
3. The coordinator downloaded the files with INNORIX Agent, the transfer software required by the National Geographic Information Institute (signed by INNORIX LLC and notarized by Apple, `nlippd.ngii.go.kr/nlippd/install/INNORIX-Agent.pkg`, 47,198,459 bytes). Installation creates the `~/Applications/INNORIX` app, the startup item `~/Library/LaunchAgents/com.innorix.innorixas.plist`, the `INNORIX.CA` root certificate in the system keychain, and 10 installation receipts.
4. Following the user's instruction ("Make sure to remove it after everything has downloaded"), the coordinator and user removed all of it after the download. The coordinator disabled automatic startup, stopped the program, and removed the app folder, configuration files, installer, and removal script. The user entered a password in Terminal to remove the root certificate and 10 installation receipts, which required administrator privileges. The macOS password prompt did not appear in the background session (error -60007).
5. After removal, the coordinator confirmed that the keychain search returned no results for `INNORIX.CA`, there were 0 administrator trust settings and 0 installation receipts (`pkgutil`), the app folder, startup item, and configuration files were gone, and no processes were running.


## 23 Gwangju Geospatial Datasets and Their Seoul Counterparts

Seoul has no collection equivalent to Gwangju's geospatial data collection. Each Gwangju dataset was matched to Seoul data by type. "No spatial file" means that searches on 2026-12-12 found no spatial file available for download without signing in. The searches covered the Seoul Open Data Plaza (street trees, crosswalks, bridges, streams, streetlights, security lights, traffic signals, bike paths, parks, entrances, sidewalks, parking lots, speed bumps, medians, signs, firefighting water supplies, retaining walls, walls and fences, roads, subways, contours, geospatial data, Namsan, traffic safety facilities, pavement markings, pedestrian overpasses, green spaces, buildings, and trees) and the Public Data Portal (Seoul road surfaces, sidewalks, pavement, retaining walls, walls and fences, electrical distribution cabinets, road occupancy, bike paths, streams, guardrails, protective barriers, building registers, digital topographic maps, stream networks, national rivers, road zones, speed humps, and steep slopes).

| Gwangju data | Seoul data | Coordinates |
| --- | --- | --- |
| Contours | Contours (N3L_F001) and elevation points (N3P_F002) from OA-22241 `서울시 등고선.zip`, 1:5,000 | Bessel Central Belt (EPSG:5174) |
| Road surfaces | No public file shows actual paved surfaces. Draw lanes on OA-21134 urban planning road polygons (planned road zones, 2026-09) using lane marking lines (OA-15537), safety zone polygons (OA-15533), bus-only lanes (OA-22396), and points for pavement text and direction markings from traffic safety datasets. For expressways, use Korea Expressway Corporation road alignments (15104218). The continuous digital topographic map has actual road boundaries (sign-in required) | EPSG:5174 · 5186 · 3857 |
| Streams | Ministry of Climate, Energy and Environment stream polygons (15165046, 88 in the Seoul bounding box) and flood management zones (15164994). OA-15788 and OA-15791 are tables without coordinates | EPSG:3857 |
| Crosswalks | OA-15554 polygons (2021-08-09) and the 2026-12-01 management register (join by number), OA-22906 points (2026-03-20), OA-15542 advance crosswalk marking points, OA-21209 crosswalks along major roads, and OA-23081 intersections and crosswalks | EPSG:5186 · WGS84 |
| Bus stops | OA-15067 Seoul bus stop locations (2026-11-02 version) | WGS84 |
| Streetlights and security lights | OA-22205 streetlight points, OA-22354 pedestrian light points, and OA-21696 safety facility points along safe routes home | WGS84 |
| Traffic signals and traffic signs | OA-15546 traffic signal mounts table (updated 2026-12-01, with Central Belt coordinate columns), OA-15539 pole points, OA-15540 safety sign points, OA-15538 traffic signal controller points, and OA-22364 traffic signals and crosswalks by district | EPSG:5186 |
| Medians | OA-15765, 9 Excel tables by road maintenance office (as of 2018-12-31) | Table |
| Road signs | OA-15017 inventory of road signs installed in Seoul (2025-04-17) | Table |
| Firefighting facilities | OA-21306 firefighting water supply facilities (2026) | Table |
| Parking lots | OA-13122 public parking lots | Table |
| Bridges and pedestrian overpasses | OA-11674 bridge polygons (2020-03-02, latest on the Seoul Open Data Plaza), standard bridge dataset, Seoul Facilities Corporation bridge data for motor vehicle-only roads (15143788, 2026-07-27, table), OA-21210 pedestrian overpass geospatial data (pedestrian network format), and OA-22361 pedestrian overpass data | EPSG:5186 · WGS84 |
| Stream zones | OA-15788 stream zone register (no coordinates) | — |
| Street trees and green spaces | OA-22904 2026 street tree points (latest for Seoul), Yongsan-gu street trees (15109415, 2026-09-22, includes sidewalk width), standard tree-lined street dataset, OA-1321 green strip points, and OA-1324 points for trees in parks and on private property | WGS84 |
| Parks | OA-15529 neighborhood plan park polygons (with names), OA-21129 urban planning facility polygons (open-space facilities, without names), OA-21135 urban nature park zones, OA-394 major parks (second half of 2026), and the standard park dataset | EPSG:5174 · WGS84 |
| Sports and public facilities | OA-20961 urban planning facility polygons (public, cultural, and sports facilities) | EPSG:5174 |
| Pedestrian entrances | OA-21699 pedestrian entrance points, OA-21700 vehicle entrances, and OA-21698 facilities (2023-01-02, no updates) | WGS84 |
| Walking routes | OA-21208 pedestrian network for all 25 Seoul districts (279,016 links and 212,066 nodes), and OA-21213 underground passages connected to subway stations | WGS84 |
| Cultural heritage | OA-21137 designated cultural heritage area polygons and OA-21138 line geometry for the same data | EPSG:5174 |
| Speed bumps | OA-15541, 18,384 speed hump polygons (2025-04-17, all of Seoul). District office tables for Dongjak, Gwangjin, and Seongdong | EPSG:5186 |
| Retaining walls | Nationwide steep slope dataset (15083292, addresses only), Gwangjin-gu retaining and stone walls (with coordinates), and 233 OpenStreetMap `barrier=retaining_wall` features | Addresses · WGS84 |
| Bike paths | No spatial file (OA-15643 is a 2019 PDF map). OpenStreetMap has 6,368 `highway=cycleway` features and 4,451 ways with the `cycleway` tag. OA-21291 provides bicycle amenity points | WGS84 |
| Vehicle barriers, walls and fences, pavement, weirs, electrical distribution cabinets, and facilities occupying road space | No Seoul spatial file. OpenStreetMap has 137 `barrier=guard_rail`, 1,385 `wall`, and 1,088 `fence` features, 34,101 ways with the `surface` tag, 13 `waterway=weir` features, and 6 `man_made=street_cabinet` features. The continuous digital topographic map includes walls, fences, and retaining walls (sign-in required) | WGS84 |
| Buildings shown as map symbols and building registers | OA-22424 building register cover records and OA-22422 basic building summaries (all of Seoul, with building names, lot numbers, uses, and floor counts). The records have no coordinates. Join them to VWorld buildings by lot number. The continuous digital topographic map and VWorld provide the building symbol layer (sign-in required) | Lot number |

The data uses four coordinate systems. Stream polygons and expressway alignments use Web Mercator (EPSG:3857). Urban planning files (UPIS) and contours use the Bessel ellipsoid and Central Belt origin (`.prj` name Korean_1985_Modified_Korea_Central_Belt, false northing 500,000m, EPSG:5174 → WGS84 transformation in pyproj). Bridges, motor vehicle-only roads, crosswalks, and traffic safety facility layers use EPSG:5186. Entrances and tabular data use WGS84. The two methods for transforming the center of Namsan Park from EPSG:5174, pyproj's EPSG transformation and a Bessel→WGS84 7-parameter transformation, gave latitude and longitude values that differed by less than one unit in the sixth decimal place. The production interface accepts only EPSG:5186 when it reads geospatial data.

## Namsan Place Candidates

The area is centered on tile `-12_0`, which contains N Seoul Tower (EPSG:5186 960m grid, origin easting 210,240 and northing 551,040). It covers tile indices -14~-10 eastward and -2~2 southward, longitude 126.964~127.018 and latitude 37.533~37.576. A candidate was retained only when one public data row and one OpenStreetMap feature referred to the same place.

| Type | Public data | OpenStreetMap | Matching rule | Candidates retained | Public data rows |
| --- | --- | --- | --- | --- | --- |
| Parks | Standard park dataset, OA-394 major parks, and OA-15529 park polygons | `leisure=park·garden·nature_reserve`, plus 107 woods, grasslands, and protected areas with names ending in `공원` (park) | The names match or one contains the other (excluding matches on just one generic word), and the public data point is inside or within 150m of the OSM polygon. Similar names (similarity of 0.75 or higher) match only within 10m | 37 places | 162 rows |
| Landmarks | OA-15487 cultural venues, OA-22579 night-view spots, and standard datasets for tourist attractions, museums, and art galleries | 735 named tourism features, historic sites, towers, performance venues, cultural centers, religious facilities, and libraries | Same as for parks | 100 places | 280 rows |
| Bus stops | Seoul rows from the Ministry of Land, Infrastructure and Transport's nationwide file | 501 `highway=bus_stop` features | Within 8m, or within 25m with the same name. One row per OSM stop, with closest pairs matched first | 386 places | 756 rows |

- Main candidates around Namsan: Namsan Park (OA-394 ↔ OSM woodland polygon `남산공원` (Namsan Park), with the point inside the polygon), N Seoul Tower (night-view spot and tourist attraction ↔ OSM tourist attraction, 0m), Namsangol Hanok Village 4.0m, Ahn Jung-geun Memorial Hall 0.8m, Seoul Namsan Gugakdang 24.7m, National Theater of Korea 0m, Seoul City Wall Site Exhibition Hall (OSM name `한양도성 유가전시관` (Seoul City Wall Yuga Exhibition Hall), similar name, 0m), Sungnyemun Gate 0m, and Baekbeom Square bus stop.
- Independence of the two bus stop datasets: Of the 756 nationwide file rows in the region, 737 match the Seoul bus stop location dataset by stop number (ARS). The distance between the two datasets' points is 0m for 136 rows and within 1m for 546 rows, with a median of 0.01m and a maximum of 173.58m. The two files share a source, so neither can serve as a second source for the other. For the 386 matched stops, the median distance to OSM is 8.2m, and 188 are within 8m.
- The 634 rows without a match between the two sources (110 parks, 154 landmarks, and 370 bus stops) were retained in `places/namsan-single-source.json`. For example, the cultural venue `남산공원 백범광장- 서울한양도성 성곽` (Namsan Park Baekbeom Square – Seoul City Wall) has only a bus stop named `백범광장` (Baekbeom Square) in OSM, and `장충체육관` (Jangchung Arena) is an OSM building tagged `leisure=stadium`, which falls outside the landmark tags.

| File | Contents | Bytes | SHA-256 |
| --- | --- | --- | --- |
| `places/namsan-places.geojson` | 523 points. Properties: `kind` (park·landmark·stop), `name`, `tile`, `rule`, and `sources` (public data ID and name, OSM ID, name, tags, and distance in m) | 245,616 | `f03240d24231` |
| `places/namsan-single-source.json` | 634 unmatched public data rows | 91,137 | `9bf3a7d028e2` |
| `places/namsan-manifest.json` | Region, rules, counts, and full SHA-256 hashes of the input files | 3,192 | `9cf0e1b2fc77` |

The coordinates come from the public data points. The distance to the OSM coordinates is stored in `distance_m` within `sources`.

## Source Data Preparation for the Gangnam Station and Sinnonhyeon Region

The next region covers tiles -11~-7 east and 4~8 south, centered on Gangnam Station (tile `-9_7`) and Sinnonhyeon Station (`-9_6`). Its EPSG:5186 bounds are 199,680~204,480 east and 542,400~547,200 north. The build will start after Namsan and Jongno are complete. The source data was prepared on 2026-12-12.

### Place Candidates

We used the same command and matching rule as for Namsan (one public data row and one OSM feature must refer to the same place).

| Type | Remaining candidates | Public data rows | OSM |
| --- | --- | --- | --- |
| Parks | 46 places | 177 | 74 |
| Landmarks | 29 places | 89 | 170 |
| Bus stops | 425 stops | 712 | 551 |

- As in Namsan, the two public bus stop datasets come from the same source (the median distance across 668 pairs matched by stop ID is 0.01m). Of the 425 stops matched to OSM, the median distance is 4.7m and 284 are within 8m.
- Key candidates include Dosan Park, Hakdong Park, the National Library of Korea, Seocho Culture and Arts Center, Dosan Ahn Chang Ho Memorial Hall, the National Customs Museum, the National Library for Children and Young Adults, and KEPCO Art Center.
- We set aside 442 unmatched public data rows (100 parks, 55 landmarks, and 287 bus stops).

| File (relative to `places/`) | Bytes | SHA-256 |
| --- | --- | --- |
| `gangnam-places.geojson` (500 points) | 236,289 | `7e171e524eb7` |
| `gangnam-single-source.json` | 62,605 | `11280a3e301a` |
| `gangnam-manifest.json` | 3,190 | `d09fc6eede5d` |

### Seoul Source Layer Check

We counted features within the region bounds and compared the counts with Namsan ([Count features by region and layer](../../src/features/manage-sources/seoul/zone_layers.py)). A polygon or line counts if its bounding box touches or overlaps the region bounds. A point counts if it lies within the bounds.

| Layer | Namsan | Gangnam Station |
| --- | --- | --- |
| VWorld buildings | 45,574 | 24,217 |
| OSM buildings | 15,983 | 14,364 |
| Crosswalk polygons (2021) · points (2026) | 2,403 · 2,584 | 2,153 · 2,236 |
| Lane lines · safety zone polygons · speed hump polygons | 18,384 · 931 · 727 | 22,280 · 582 · 1,455 |
| Road surface text · traffic safety signs | 12,198 · 12,684 | 7,578 · 11,841 |
| Urban planning road polygons | 1,432 | 654 |
| Bridge polygons · river polygons | 41 · 5 | 18 · 3 |
| Pedestrian entrances · walking network links | 1,610 · 16,459 | 1,102 · 11,489 |
| Street trees (2026) | 16,451 | 13,461 |
| Streetlights · Safe Way Home facilities | 330 · 683 | 746 · 875 |
| Seocho-gu security lights · streetlight distribution boxes | 0 · 0 | 4,221 · 198 |
| OSM cycleways · retaining walls · walls and fences · sidewalks | 284 · 43 · 322 · 485 | 112 · 6 · 25 · 507 |

- The Gangnam Station bounds contain features from every Seoul-wide layer. No layer is empty.
- We found no file for Gangnam-gu security lights on the Public Data Portal. We use Seocho-gu security lights and Safe Way Home facilities to fill the gap. OSM contains only 6 retaining walls. The nationwide steep slope dataset lists addresses for 140 sites in Gangnam-gu and Seocho-gu.
- The Gangnam Station region extends past 127° east, so Copernicus ground elevation data requires the N37 E127 tile. The archived Gwangju copy (`copernicus.tif`, SHA-256 `4f8fef79da8c`, 49,403,795 bytes) came from the same S3 file, so we hard-linked it to `dem/Copernicus_DSM_COG_10_N37_00_E127_00_DEM.tif`.

### Additional Files Downloaded

| ID | Dataset | Path | Version | Bytes | SHA-256 | Terms of use |
| --- | --- | --- | --- | --- | --- | --- |
| [15128039](https://www.data.go.kr/data/15128039/fileData.do) | Seoul, Seocho-gu security light inventory (latitude and longitude) | `national/15128039.bin` | 2024-05-13 | 1,081,608 | `117c741e6d4e` | No restrictions on permitted use |
| [15164090](https://www.data.go.kr/data/15164090/fileData.do) | Seoul, Seocho-gu streetlight distribution boxes (latitude and longitude) | `national/15164090.bin` | 2026-09-09 | 66,379 | `37b2f24160eb` | Korea Open Government License Type 1 |
| [15127620](https://www.data.go.kr/data/15127620/fileData.do) | Seoul, Gangnam-gu bench inventory | `national/15127620.bin` | 2024-04-12 | 558 | `1322425532d9` | No restrictions on permitted use |

The streetlight distribution box dataset is the first Seoul dataset that can serve the same role as the distribution boxes in Gwangju's geospatial data (Seocho-gu only).

## Source Data Preparation for the Dongdaemun and Hongdae Regions

We prepared the two regions after Gangnam Station using the same command and rules (2026-12-13). We did not run the builds.

| Region | Tiles (EPSG:5186) | Center | Easting and northing ranges (m) |
| --- | --- | --- | --- |
| Dongdaemun | -12~-8 east, -3~1 south | DDP `-10_-1`, Heunginjimun Gate and Dongdaemun Station `-10_-2` | 198,720~203,520 · 549,120~553,920 |
| Hongdae | -20~-16 east, -2~2 south | Hongik University Station and Hongik University `-18_0`, Sangsu Station `-18_1` | 191,040~195,840 · 548,160~552,960 |

The Dongdaemun and Namsan bounds overlap in tiles -12~-10 east and -2~1 south. Candidates such as Namsan Park and Namsangol Hanok Village therefore appear in both region files.

### Place Candidates

| Region | Parks | Landmarks | Bus stops | Unmatched public data rows | Median bus stop match distance to OSM · within 8m |
| --- | --- | --- | --- | --- | --- |
| Dongdaemun | 33 | 72 | 313 | 641 (131 parks, 97 landmarks, 413 bus stops) | 8.3m · 149 stops |
| Hongdae | 29 | 16 | 345 | 604 (137 parks, 57 landmarks, 410 bus stops) | 7.8m · 178 stops |

- The two public bus stop datasets come from the same source in both regions. The median distance between pairs matched by stop ID is 0.01m in both Dongdaemun (719 pairs) and Hongdae (733 pairs). Hongdae’s maximum distance of 14,830.62m comes from rows with the same stop ID and different locations. It does not affect the results because matching uses OSM as the reference.
- Key candidates in Dongdaemun include Marronnier Park, Heunginjimun Park, Naksan Neighborhood Park, Jongmyo Plaza, and the Traditional Culture Experience Center at Seoul Folk Flea Market. In Hongdae, they include Gyeongui Line Forest Park, Wau Park, Yanghwajin History Park, Seogang Naru Culture Park, Mapo Art Center, Hongdae Rolling Hall, and the Lee Han-yeol Memorial Museum.

| File (relative to `places/`) | Bytes | SHA-256 |
| --- | --- | --- |
| `dongdaemun-places.geojson` (418 points) | 198,680 | `eef9460a01d3` |
| `dongdaemun-single-source.json` | 91,808 | `ac13f5505847` |
| `dongdaemun-manifest.json` | 3,201 | `af0d0709664b` |
| `hongdae-places.geojson` (390 points) | 182,328 | `57fe8f08ce41` |
| `hongdae-single-source.json` | 84,949 | `a18133d6b25a` |
| `hongdae-manifest.json` | 3,194 | `55381ea37f9e` |

### Seoul Source Layer Check

| Layer | Dongdaemun | Hongdae |
| --- | --- | --- |
| VWorld buildings · OSM buildings | 53,862 · 12,615 | 33,490 · 19,514 |
| Crosswalk polygons (2021) · points (2026) | 2,306 · 2,467 | 1,875 · 1,957 |
| Lane lines · safety zones · speed humps | 17,626 · 750 · 819 | 16,714 · 627 · 1,160 |
| Road surface text · traffic safety signs | 9,885 · 12,151 | 8,856 · 10,826 |
| Urban planning road polygons | 1,360 | 791 |
| Bridge polygons · river polygons | 76 · 6 | 35 · 5 |
| Pedestrian entrances · walking links | 1,384 · 19,482 | 688 · 12,335 |
| Street trees (2026) · streetlights · Safe Way Home facilities | 14,288 · 650 · 652 | 13,938 · 1,270 · 430 |
| District security lights and lighting (additional files below) | Dongdaemun-gu security lights 881 | Seodaemun-gu security lights 3,070 · Seodaemun-gu road lights 4,485 |
| OSM cycleways · retaining walls · walls and fences · sidewalks | 305 · 31 · 339 · 502 | 258 · 112 · 169 · 827 |

- Both regions contain features from every Seoul-wide layer, so no layer is empty.
- We found security light point files only for Dongdaemun-gu and Seodaemun-gu. Jongno-gu has only a table of counts by neighborhood. We found no files for Jung-gu or Mapo-gu. We use Safe Way Home facilities to fill those gaps.
- The nationwide steep slope dataset lists only addresses for 108 sites across Jongno-gu, Jung-gu, Dongdaemun-gu, and Seongdong-gu, and 64 sites across Mapo-gu and Seodaemun-gu.
- Both regions lie within 126~127° east, so the Copernicus N37 E126 tile covers their ground elevation. Dongdaemun’s eastern edge (about 127.04°) extends into the E127 tile. We already downloaded that tile.

### Additional Files Downloaded

| ID | Dataset | Path | Version | Bytes | SHA-256 | Terms of use |
| --- | --- | --- | --- | --- | --- | --- |
| [15012186](https://www.data.go.kr/data/15012186/fileData.do) | Seoul, Dongdaemun-gu security light data (latitude and longitude, 3,075 lights) | `national/15012186.bin` | 2026-09-29 | 487,777 | `c6b01c748488` | No restrictions on permitted use |
| [15166254](https://www.data.go.kr/data/15166254/fileData.do) | Seoul, Dongdaemun-gu streetlight data (table of counts by road) | `national/15166254.bin` | 2026-09-18 | 4,454 | `31681c17aa69` | No restrictions on permitted use |
| [15128090](https://www.data.go.kr/data/15128090/fileData.do) | Seoul, Seodaemun-gu security light locations (9,529 lights) | `national/15128090.bin` | 2025-01-01 | 1,166,356 | `1887cb2bb8e0` | No restrictions on permitted use |
| [15109206](https://www.data.go.kr/data/15109206/fileData.do) | Seoul, Seodaemun-gu geotagged road lighting fixtures (12,205 fixtures) | `national/15109206.bin` | 2022-12-07 | 503,367 | `fd19e4833272` | No restrictions on permitted use |
| [15062578](https://www.data.go.kr/data/15062578/fileData.do) | Seoul, Seodaemun-gu streetlight inventory (addresses and asset IDs, no coordinates) | `national/15062578.bin` | 2024-01-01 | 191,421 | `20ef62b5305b` | No restrictions on permitted use |

## Source Data Preparation for the Samseong–COEX, Jamsil, Seongsu, Yeouido, and Itaewon Regions

We prepared the next five regions in the demand ranking using the same commands and rules as for Gangnam Station (2026-12-13). We did not run a build.

| Region | Tiles (EPSG:5186) | Center | Easting and northing ranges (m) | Overlapping regions |
| --- | --- | --- | --- | --- |
| Samseong–COEX | East -7~-3, south 3~7 | COEX `-6_5`, Samseong Station `-5_5` | 203,520~208,320 · 543,360~548,160 | Gangnam Station (east -7, south 4~7) · Jamsil (east -4~-3) · Seongsu (east -7~-5, south 3) |
| Jamsil | East -4~0, south 3~7 | Jamsil Station · Lotte World Tower · Seokchon Lake `-2_5` | 206,400~211,200 · 543,360~548,160 | Samseong–COEX |
| Seongsu | East -9~-5, south -1~3 | Seongsu Station `-6_1`, Seoul Forest `-8_1` | 201,600~206,400 · 547,200~552,000 | Dongdaemun (east -9~-8, south -1~1) · Samseong–COEX (east -7~-5, south 3) |
| Yeouido | East -20~-16, south 1~5 | Yeouido Station `-18_4`, National Assembly `-19_3` | 191,040~195,840 · 545,280~550,080 | Hongdae (south 1~2) |
| Itaewon | East -14~-10, south 0~4 | Itaewon Station · Noksapyeong Station `-12_2` | 196,800~201,600 · 546,240~551,040 | Namsan (south 0~2) · Dongdaemun (east -12~-10, south 0~1) |

### Candidate Places

| Region | Parks | Landmarks | Bus stops | Unmatched public records | Median bus stop distance between the two public datasets | Median bus stop distance to OSM · stops within 8m |
| --- | --- | --- | --- | --- | --- | --- |
| Samseong–COEX | 37 | 16 | 230 | 318 (63 parks · 47 landmarks · 208 bus stops) | 0.04m (419 pairs) | 6.8m · 131 stops |
| Jamsil | 56 | 14 | 218 | 353 (75 parks · 32 landmarks · 246 bus stops) | 0.13m (436 pairs) | 9.1m · 100 stops |
| Seongsu | 25 | 14 | 245 | 492 (113 parks · 54 landmarks · 325 bus stops) | 0.01m (558 pairs) | 7.6m · 134 stops |
| Yeouido | 23 | 12 | 292 | 438 (68 parks · 34 landmarks · 336 bus stops) | 0.01m (594 pairs) | 9.2m · 126 stops |
| Itaewon | 20 | 29 | 275 | 381 (86 parks · 87 landmarks · 208 bus stops) | 0.01m (471 pairs) | 6.3m · 165 stops |

The main candidates include Cheongdam Neighborhood Park and Samseong Sunrise Neighborhood Park in Samseong–COEX, Olympic Park, the Bangi-dong Ancient Tombs, and Seokchon in Jamsil, Seoul Forest and Hwayang Park in Seongsu, Yeouido Neighborhood Park, Yeouido Riverside Park, Seonyudo Neighborhood Park, and KBS Hall in Yeouido, and Yongsan Family Park, the National Hangeul Museum, and the Leeum Museum of Art in Itaewon.

| Files relative to `places/` | Bytes | SHA-256 |
| --- | --- | --- |
| `samseong-places.geojson` · `-single-source.json` · `-manifest.json` | 134,773 · 44,751 · 3,191 | `57f393f3366b` · `d7a3e9350eab` · `c4829440cf01` |
| `jamsil-places.geojson` · `-single-source.json` · `-manifest.json` | 137,785 · 50,424 · 3,184 | `09d73cdc9246` · `d42e34a3b80d` · `ec6fe8f9a036` |
| `seongsu-places.geojson` · `-single-source.json` · `-manifest.json` | 134,358 · 69,717 · 3,190 | `c00c3fe19048` · `59334a34f96c` · `447397724469` |
| `yeouido-places.geojson` · `-single-source.json` · `-manifest.json` | 153,798 · 61,249 · 3,191 | `f46d248c62d0` · `85c33a315065` · `9e0156c27f70` |
| `itaewon-places.geojson` · `-single-source.json` · `-manifest.json` | 152,685 · 55,310 · 3,192 | `dedc6c91b312` · `0c46ecb18529` · `ba64c6eaa297` |

### Seoul Source Layer Checks

| Layer | Samseong–COEX | Jamsil | Seongsu | Yeouido | Itaewon |
| --- | --- | --- | --- | --- | --- |
| VWorld buildings · OSM buildings | 18,567 · 11,262 | 19,632 · 6,669 | 33,925 · 8,153 | 25,212 · 5,995 | 32,065 · 8,207 |
| Crosswalk polygons (2021) · points (2026) | 1,510 · 1,564 | 1,444 · 1,502 | 1,623 · 1,656 | 1,818 · 1,941 | 1,269 · 1,296 |
| Lane markings · safety zones · speed humps | 15,648 · 459 · 567 | 15,541 · 614 · 650 | 15,159 · 614 · 752 | 16,089 · 822 · 715 | 11,678 · 710 · 545 |
| Pavement text markings · safety signs | 6,201 · 9,726 | 7,750 · 9,791 | 6,837 · 9,033 | 8,744 · 9,555 | 7,667 · 8,586 |
| Urban planning road polygons | 596 | 760 | 784 | 597 | 805 |
| Bridges · river polygons | 28 · 3 | 38 · 4 | 46 · 4 | 33 · 5 | 21 · 2 |
| Pedestrian entrances · pedestrian links | 921 · 9,886 | 1,263 · 8,382 | 694 · 12,962 | 614 · 11,530 | 496 · 11,233 |
| Street trees (2026) · streetlights · safe-route-home facilities | 14,099 · 1,722 · 514 | 15,539 · 1,462 · 434 | 10,372 · 2,583 · 377 | 17,337 · 2,228 · 370 | 9,845 · 1,464 · 719 |
| District lighting points (files below) | Songpa lights 1,378 · Gwangjin streetlights 178 | Songpa lights 6,247 · Gwangjin streetlights 132 | Gwangjin streetlights 419 | — | Seocho security lights 171 |
| Gwangjin-gu speed bump points | 196 | 160 | 211 | — | — |
| OSM cycleways · retaining walls · walls and fences · sidewalks | 200 · 6 · 50 · 124 | 612 · 1 · 42 · 291 | 278 · 0 · 54 · 423 | 384 · 0 · 15 · 476 | 153 · 9 · 108 · 273 |

All five bounding boxes contain the citywide Seoul layers. Of the district lighting files listed below, only Songpa-gu and Gwangjin-gu provide coordinates. Yeongdeungpo-gu provides streetlight addresses only. The Public Data Portal search returned no security light point files for Gangnam-gu, Seongdong-gu, Yongsan-gu, or Mapo-gu. Safe-route-home facility points cover those areas.

### Additional Files Obtained

| ID | Dataset | Path | Version | Bytes | Terms of use |
| --- | --- | --- | --- | --- | --- | --- |
| [15070592](https://www.data.go.kr/data/15070592/fileData.do) | Seoul Metropolitan Government, Gwangjin-gu streetlight locations (latitude and longitude, 2,722 records) | `national/15070592.bin` | 2022-02-14 | 99,300 | `883082209dc6` | Unrestricted use |
| [15097746](https://www.data.go.kr/data/15097746/fileData.do) | Seoul Metropolitan Government, Songpa-gu lighting facilities (latitude and longitude, 11,269 records) | `national/15097746.bin` | 2021-11-22 | 545,611 | `e9cee7d9983f` | Unrestricted use |
| [15107876](https://www.data.go.kr/data/15107876/fileData.do) | Seoul Metropolitan Government, Yeongdeungpo-gu streetlight locations (addresses, 9,009 records) | `national/15107876.bin` | 2024-08-26 | 549,280 | `8c6251494f3b` | Unrestricted use |

## Source Data Preparation for the Top Five Regions in the Remaining Districts

We prepared the top five regions in the [demand ranking for the remaining districts](SEOUL-DEMAND-20261210.en.md#remaining-districts) using the same commands and rules (2026-12-13). We did not run a build.

| Rank | Region (file prefix) | Tiles (EPSG:5186) | Parks | Landmarks | Bus stops | Unmatched public records | Median bus stop distance to OSM · stops within 8m |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Sillim–Guro Digital Complex (sillim) | East -22~-18, south 4~8 | 24 | 11 | 517 | 566 | 9.1m · 221 stops |
| 2 | Cheongnyangni–Hoegi (cheongnyangni) | East -7~-3, south -7~-3 | 35 | 12 | 432 | 440 | 7.3m · 247 stops |
| 3 | Yeongdeungpo District Office–Kkachisan (yeongdeungpo) | East -25~-21, south 1~5 | 43 | 8 | 369 | 454 | 8.3m · 179 stops |
| 4 | Guui–Gunja (guui) | East -6~-2, south -3~1 | 28 | 10 | 238 | 416 | 7.5m · 134 stops |
| 5 | Cheonho–Gangbyeon (cheonho) | East -1~3, south -1~3 | 30 | 9 | 243 | 352 | 7.5m · 125 stops |

Across all five regions, the median distance between bus stops matched by stop ID in the two public datasets ranges from 0.01~0.1m. The main candidates include Boramae Park and Mullae Neighborhood Park in Sillim, children’s parks in Sangbong and Myeonmok in the Cheongnyangni region, Mokdong and Omok Park in the Yeongdeungpo District Office region, Children’s Grand Park and Achasan Park in Guui, and Gildong Ecological Park and Amsa Park in Cheonho.

| Files relative to `places/` | Bytes | SHA-256 |
| --- | --- | --- |
| `sillim-places.geojson` · `-single-source.json` · `-manifest.json` | 260,847 · 79,863 · 3,187 | `8619dc68671f` · `fd219978d8a2` · `ff3ac0979240` |
| `cheongnyangni-places.geojson` · `-single-source.json` · `-manifest.json` | 224,729 · 63,175 · 3,207 | `f581b5b731c3` · `adc258692da5` · `711e64b34826` |
| `yeongdeungpo-places.geojson` · `-single-source.json` · `-manifest.json` | 198,969 · 65,097 · 3,205 | `7d431d2ccdb5` · `85c66863beb1` · `b22ae8486ae9` |
| `guui-places.geojson` · `-single-source.json` · `-manifest.json` | 130,698 · 59,525 · 3,180 | `81722ed5ea7d` · `5711c955d266` · `daaa222cc2f1` |
| `cheonho-places.geojson` · `-single-source.json` · `-manifest.json` | 134,500 · 50,056 · 3,186 | `bf0249690087` · `da4e75cfff9c` · `81e9a058b2f1` |

### Seoul Source Layer Checks

| Layer | Sillim | Cheongnyangni | Yeongdeungpo District Office | Guui | Cheonho |
| --- | --- | --- | --- | --- | --- |
| VWorld buildings · OSM buildings | 45,873 · 5,484 | 53,468 · 10,259 | 29,089 · 8,419 | 40,988 · 8,838 | 21,489 · 2,570 |
| Crosswalk polygons (2021) · points (2026) | 2,599 · 2,888 | 2,038 · 2,183 | 2,059 · 2,275 | 1,557 · 1,652 | 1,437 · 1,568 |
| Lane markings · safety zones · speed humps | 23,595 · 872 · 961 | 17,128 · 557 · 935 | 19,184 · 605 · 960 | 14,951 · 398 · 765 | 13,026 · 389 · 659 |
| Pavement text markings · safety signs | 11,153 · 14,642 | 10,350 · 11,536 | 10,913 · 13,054 | 8,851 · 10,863 | 5,963 · 9,259 |
| Urban planning road polygons | 859 | 1,054 | 785 | 669 | 657 |
| Bridges · river polygons | 30 · 5 | 21 · 7 | 35 · 4 | 13 · 5 | 20 · 4 |
| Pedestrian entrances · pedestrian links | 1,212 · 19,398 | 516 · 19,717 | 870 · 14,513 | 326 · 14,776 | 614 · 10,060 |
| Street trees (2026) · streetlights · safe-route-home facilities | 20,179 · 1,157 · 858 | 10,880 · 1,031 · 863 | 15,730 · 783 · 408 | 9,822 · 614 · 498 | 13,535 · 1,402 · 508 |
| District lighting and speed bump points | Gwanak security lights 2,510 · Dongjak security lights 1,772 | Dongdaemun security lights 1,557 | — | Gwangjin streetlights 1,610 · Gwangjin speed bumps 884 · Dongdaemun security lights 772 | Gangdong security lights 6,730 · Songpa lights 1,219 · Gwangjin streetlights 158 |
| OSM cycleways · retaining walls · walls and fences · sidewalks | 223 · 0 · 17 · 197 | 266 · 2 · 95 · 930 | 183 · 0 · 9 · 211 | 384 · 2 · 113 · 766 | 400 · 0 · 16 · 35 |

All five bounding boxes contain the citywide Seoul layers. There are no district security light point files for the Yeongdeungpo District Office–Kkachisan bounding box (Yangcheon-gu and Yeongdeungpo-gu provide only tables and addresses). The 408 safe-route-home facility points cover that area.

### Additional files received

| Number | Dataset | Path | Version | Bytes | SHA-256 | Terms of use |
| --- | --- | --- | --- | --- | --- | --- |
| [15163308](https://www.data.go.kr/data/15163308/fileData.do) | Seoul, Gwanak-gu_Security light locations and status by installation site (13,989 lights) | `national/15163308.bin` | 2026-09-04 | 1,229,730 | `791953417922` | No restrictions on use |
| [15078439](https://www.data.go.kr/data/15078439/fileData.do) | Seoul, Dongjak-gu_Security light status and locations (8,469 lights) | `national/15078439.bin` | 2026-04-06 | 1,191,444 | `71b3dc0afeff` | No restrictions on use |
| [15128093](https://www.data.go.kr/data/15128093/fileData.do) | Seoul, Gangdong-gu_Security light locations (7,299 lights) | `national/15128093.bin` | 2024-05-16 | 273,426 | `683c25b58c77` | No restrictions on use |

## Source data preparation for regions ranked 6~10 among the remaining districts

We used the same commands and rules to prepare the regions in the [demand rankings for the remaining districts](SEOUL-DEMAND-20261210.en.md#remaining-districts) (2026-12-13). We did not run a build. We kept only place candidates where one public data row and one OSM feature identified the same place. Across all regions, the median distance between pairs matched by stop ID in the two public stop datasets was 0.01~0.1m. We therefore treated the two datasets as a single source and matched the stops to OSM.

| Rank | Region (filename prefix) | Tiles (EPSG:5186) | Parks | Landmarks | Stops | Unmatched public data records | Median stop distance to OSM · Within 8m |
| --- | --- | --- | ---: | ---: | ---: | --- | --- |
| 6 | Gasan Digital Complex · Gaebong (gasan) | East -26~-22, south 5~9 | 18 | 8 | 428 | 476 | 9.2m · 188 stops |
| 7 | Sangdo · Hyochang Park Front (sangdo) | East -17~-13, south 3~7 | 23 | 11 | 321 | 336 | 8.5m · 149 stops |
| 8 | Sungshin Women's University Entrance · Gireum (seongsin) | East -12~-8, south -6~-2 | 27 | 79 | 335 | 681 | 8.6m · 157 stops |
| 9 | Mia Intersection · Wolgye (miasageori) | East -10~-6, south -9~-5 | 19 | 7 | 355 | 744 | 8.2m · 174 stops |
| 10 | Sadang · Seoul National University Entrance (sadang) | East -15~-11, south 6~10 | 33 | 7 | 386 | 326 | 7.5m · 209 stops |

| Files (relative to `places/`) | Bytes | SHA-256 |
| --- | --- | --- |
| `gasan-places.geojson` · `-single-source.json` · `-manifest.json` | 214,388 · 67,614 · 3,182 | `09ff564f3d93` · `3d497da40381` · `b46538090748` |
| `sangdo-places.geojson` · `-single-source.json` · `-manifest.json` | 167,492 · 47,329 · 3,188 | `1fdc6ef8fcc5` · `138c8f8f8f45` · `3a62d170ea85` |
| `seongsin-places.geojson` · `-single-source.json` · `-manifest.json` | 206,292 · 96,677 · 3,195 | `e8e273e11b14` · `b79f2af515a1` · `4d1e29b529bb` |
| `miasageori-places.geojson` · `-single-source.json` · `-manifest.json` | 179,271 · 105,265 · 3,200 | `ca26556e866a` · `8ab41292ff4e` · `397b30faab5e` |
| `sadang-places.geojson` · `-single-source.json` · `-manifest.json` | 200,417 · 46,884 · 3,187 | `2ab85152e317` · `3573e86d89ad` · `a33685553811` |

### Seoul source layer checks

| Layer | Gasan Digital Complex · Gaebong | Sangdo · Hyochang Park Front | Sungshin Women's University Entrance · Gireum | Mia Intersection · Wolgye | Sadang · Seoul National University Entrance |
| --- | --- | --- | --- | --- | --- |
| VWorld buildings · OSM buildings | 21,767 · 4,274 | 26,568 · 7,835 | 54,670 · 10,465 | 47,580 · 4,545 | 29,226 · 5,251 |
| Crosswalk polygons (2021) · Points (2026) | 1,525 · 1,715 | 1,086 · 1,074 | 2,285 · 2,376 | 2,214 · 2,318 | 1,234 · 1,330 |
| Lane markings · Safety zones · Speed humps | 14,729 · 587 · 904 | 10,116 · 552 · 447 | 17,175 · 874 · 838 | 17,627 · 707 · 1,304 | 11,874 · 413 · 895 |
| Road surface text · Traffic safety signs | 6,637 · 8,239 | 5,335 · 6,237 | 9,552 · 11,892 | 9,670 · 11,882 | 5,731 · 8,402 |
| Urban planning road polygons | 635 | 637 | 1,323 | 1,140 | 638 |
| Bridge polygons · River polygons | 24 · 5 | 34 · 6 | 74 · 7 | 24 · 6 | 22 · 5 |
| Pedestrian entrances · Walking links | 971 · 10,757 | 367 · 9,096 | 1,158 · 19,233 | 563 · 18,039 | 429 · 9,653 |
| Street trees (2026) · Streetlights · Safe route home facilities | 11,169 · 395 · 208 | 9,170 · 1,550 · 419 | 10,922 · 405 · 793 | 8,964 · 399 · 1,085 | 9,738 · 512 · 695 |
| District office lighting and speed bump points | — | Dongjak security lights 4,721 · Gwanak security lights 484 · Seocho security lights 160 · Seocho electrical distribution boxes 5 | Dongdaemun security lights 924 | Dongdaemun security lights 112 | Seocho security lights 3,545 · Gwanak security lights 3,203 · Dongjak security lights 2,848 · Seocho electrical distribution boxes 129 |
| OSM bike paths · Retaining walls · Walls and fences · Sidewalks | 83 · 0 · 9 · 210 | 179 · 3 · 47 · 70 | 306 · 12 · 152 · 501 | 90 · 0 · 19 · 215 | 81 · 6 · 28 · 71 |

Every bounding box includes the Seoul-wide layers. Safe route home facility points provide coverage in the region without a district office lighting point file (Gasan Digital Complex · Gaebong).

## Source data preparation for regions ranked 11~15 among the remaining districts

We used the same commands and rules to prepare the regions in the [demand rankings for the remaining districts](SEOUL-DEMAND-20261210.en.md#remaining-districts) (2026-12-13). We did not run a build. We kept only place candidates where one public data row and one OSM feature identified the same place. Across all regions, the median distance between pairs matched by stop ID in the two public stop datasets was 0.01~0.26m. We therefore treated the two datasets as a single source and matched the stops to OSM.

| Rank | Region (filename prefix) | Tiles (EPSG:5186) | Parks | Landmarks | Stops | Unmatched public data records | Median stop distance to OSM · Within 8m |
| --- | --- | --- | ---: | ---: | ---: | --- | --- |
| 11 | Suseo · Munjeong (suseo) | East -2~2, south 5~9 | 70 | 13 | 298 | 456 | 8.5m · 143 stops |
| 12 | Nowon · Changdong (nowon) | East -7~-3, south -14~-10 | 32 | 12 | 286 | 431 | 9.2m · 128 stops |
| 13 | Gayang · Deungchon (gayang) | East -27~-23, south -2~2 | 56 | 8 | 350 | 416 | 8.5m · 168 stops |
| 14 | Bongcheon · Doksan (bongcheon) | East -21~-17, south 8~12 | 42 | 11 | 469 | 474 | 7.8m · 243 stops |
| 15 | Yeonsinnae · Bulgwang (yeonsinnae) | East -20~-16, south -9~-5 | 16 | 4 | 319 | 401 | 8.1m · 159 stops |

| Files (relative to `places/`) | Bytes | SHA-256 |
| --- | --- | --- |
| `suseo-places.geojson` · `-single-source.json` · `-manifest.json` | 182,357 · 64,991 · 3,182 | `cfc99cd3c6da` · `97f6340bc3a9` · `70dd55315e52` |
| `nowon-places.geojson` · `-single-source.json` · `-manifest.json` | 154,782 · 61,759 · 3,185 | `f3f992900cd2` · `ec0947749071` · `822549bf2d3f` |
| `gayang-places.geojson` · `-single-source.json` · `-manifest.json` | 195,649 · 59,396 · 3,188 | `29c3a79025fb` · `86a399790352` · `0a519ecdd0ca` |
| `bongcheon-places.geojson` · `-single-source.json` · `-manifest.json` | 247,502 · 67,584 · 3,199 | `bf4779de4d1a` · `73b43da9e0ef` · `28bd2b6968d7` |
| `yeonsinnae-places.geojson` · `-single-source.json` · `-manifest.json` | 158,746 · 57,456 · 3,201 | `1554147715be` · `841c914112e2` · `d9bb2201d9a2` |

### Seoul source layer checks

| Layer | Suseo · Munjeong | Nowon · Changdong | Gayang · Deungchon | Bongcheon · Doksan | Yeonsinnae · Bulgwang |
| --- | --- | --- | --- | --- | --- |
| VWorld buildings · OSM buildings | 17,400 · 5,676 | 19,205 · 2,469 | 24,530 · 9,667 | 42,784 · 4,535 | 28,963 · 5,127 |
| Crosswalk polygons (2021) · Points (2026) | 1,623 · 1,797 | 1,360 · 1,526 | 1,670 · 1,852 | 1,415 · 1,485 | 1,060 · 1,159 |
| Lane markings · Safety zones · Speed humps | 17,607 · 597 · 801 | 13,134 · 379 · 785 | 13,219 · 421 · 609 | 15,862 · 355 · 499 | 9,333 · 329 · 818 |
| Road surface text · Traffic safety signs | 6,984 · 8,735 | 6,147 · 7,013 | 8,375 · 10,128 | 7,506 · 10,688 | 5,426 · 8,331 |
| Urban planning road polygons | 931 | 698 | 474 | 600 | 622 |
| Bridge polygons · River polygons | 36 · 4 | 33 · 6 | 11 · 2 | 35 · 6 | 17 · 6 |
| Pedestrian entrances · Walking links | 1,547 · 9,194 | 675 · 11,267 | 769 · 9,446 | 699 · 14,406 | 434 · 9,567 |
| Street trees (2026) · Streetlights · Safe route home facilities | 18,129 · 597 · 345 | 13,343 · 280 · 401 | 10,992 · 862 · 270 | 9,762 · 206 · 874 | 6,729 · 76 · 328 |
| District office lighting and speed bump points | Songpa lights 7,114 | Gwangjin speed bumps 1 | — | Gwanak security lights 8,565 · Dongjak security lights 472 | Eunpyeong security lights 7,608 · Seodaemun road lights 986 · Seodaemun security lights 930 |
| OSM bike paths · Retaining walls · Walls and fences · Sidewalks | 753 · 0 · 61 · 491 | 114 · 0 · 13 · 195 | 191 · 0 · 16 · 436 | 85 · 2 · 23 · 227 | 94 · 0 · 16 · 584 |

Every bounding box includes the Seoul-wide layers. Safe route home facility points provide coverage in the regions without district office lighting point files (Nowon · Changdong, Gayang · Deungchon).

### Additional files received

| Data | Path | Version | Bytes | SHA-256 | Terms of use |
| --- | --- | --- | --- | --- | --- |
| Security light data for Eunpyeong-gu, Seoul (latitude and longitude). Public Data Portal entry [15128038](https://www.data.go.kr/data/15128038/fileData.do) linked to Eunpyeong-gu's open data page, where we downloaded the CSV | `national/eunpyeong-security-lamps-20260226.csv` | 2026-02-26 | 1,052,615 | No restrictions on permitted use (as listed on the Public Data Portal) |

## Source data preparation for regions ranked 16~20 in the remaining districts

We prepared the regions in the [demand rankings for the remaining districts](SEOUL-DEMAND-20261210.en.md#remaining-districts) using the same commands and rules (2026-12-13). We did not run a build. We kept only place candidates where a public data record and an OSM feature referred to the same place. We treated the two public transit stop datasets as one source because the median distance between records matched by stop ID ranged from 0.01~0.16m across the regions. We matched the stops to OSM features.

| Rank | Region (file prefix) | Tiles (EPSG:5186) | Parks | Landmarks | Transit stops | Unmatched public records | Median distance to OSM stops · count within 8m |
| --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| 16 | Digital Media City · Saejeol (dmc) | East -22~-18, south -4~0 | 29 | 13 | 384 | 557 | 8.5m · 184 stops |
| 17 | Suyu · Ssangmun (suyu) | East -12~-8, south -12~-8 | 15 | 10 | 250 | 363 | 8.2m · 120 stops |
| 18 | Sangil-dong · Gangil (sangil) | East 2~6, south -3~1 | 26 | 2 | 191 | 239 | 7.3m · 109 stops |
| 19 | Gimpo Airport · Magongnaru (gimpo) | East -30~-26, south -3~1 | 28 | 7 | 224 | 300 | 8.5m · 106 stops |
| 20 | Onsu (onsu) | East -29~-25, south 3~7 | 28 | 6 | 267 | 301 | 8.1m · 133 stops |

| Files (relative to `places/`) | Bytes | SHA-256 |
| --- | --- | --- |
| `dmc-places.geojson` · `-single-source.json` · `-manifest.json` | 201,253 · 78,842 · 3,182 | `ceef472c41a3` · `2871f83343ab` · `311c9d911e40` |
| `suyu-places.geojson` · `-single-source.json` · `-manifest.json` | 130,170 · 50,655 · 3,182 | `7601b7d3de8a` · `7e33a9146b1f` · `37cd68ff6993` |
| `sangil-places.geojson` · `-single-source.json` · `-manifest.json` | 106,294 · 34,288 · 3,180 | `a2175b8beebe` · `4998e542a7f0` · `46e76c39959b` |
| `gimpo-places.geojson` · `-single-source.json` · `-manifest.json` | 122,767 · 42,440 · 3,183 | `bea0d75db38f` · `4f66056cce8d` · `91bd69ce6b61` |
| `onsu-places.geojson` · `-single-source.json` · `-manifest.json` | 143,611 · 43,490 · 3,181 | `5919c392350f` · `70d51c138f63` · `a87c118b88d4` |

### Seoul source layer check

| Layer | Digital Media City · Saejeol | Suyu · Ssangmun | Sangil-dong · Gangil | Gimpo Airport · Magongnaru | Onsu |
| --- | --- | --- | --- | --- | --- |
| VWorld buildings · OSM buildings | 29,703 · 17,140 | 34,699 · 1,510 | 5,821 · 3,024 | 13,848 · 5,045 | 18,814 · 3,576 |
| Crosswalk polygons (2021) · points (2026) | 1,590 · 1,753 | 1,261 · 1,378 | 732 · 808 | 1,228 · 1,322 | 1,029 · 1,105 |
| Lane markings · safety zones · speed humps | 16,605 · 553 · 906 | 11,058 · 167 · 973 | 6,698 · 228 · 331 | 9,678 · 407 · 345 | 9,700 · 229 · 725 |
| Pavement lettering · traffic safety signs | 8,231 · 9,999 | 6,104 · 8,720 | 3,143 · 4,459 | 5,392 · 6,123 | 5,180 · 6,199 |
| Urban planning road polygons | 678 | 993 | 426 | 371 | 560 |
| Bridges · river polygons | 48 · 7 | 39 · 8 | 22 · 7 | 10 · 2 | 10 · 3 |
| Pedestrian entrances · walking links | 639 · 11,874 | 346 · 12,519 | 284 · 4,862 | 636 · 5,856 | 328 · 8,163 |
| Street trees (2026) · streetlights · safe-route-home facilities | 14,388 · 1,250 · 328 | 6,993 · 0 · 1,042 | 10,142 · 182 · 138 | 9,893 · 246 · 127 | 5,709 · 127 · 275 |
| District lighting and speed bump points | Seodaemun road lights 4,838 · Seodaemun security lights 3,351 · Eunpyeong security lights 1,714 | — | Gangdong security lights 2,038 | — | — |
| OSM bike paths · retaining walls · walls and fences · sidewalks | 195 · 7 · 34 · 199 | 55 · 0 · 6 · 125 | 1,006 · 0 · 137 · 270 | 123 · 0 · 25 · 328 | 18 · 0 · 7 · 48 |

Every bounding box contains the Seoul-wide layers. Safe-route-home facility points provide coverage in regions without district lighting point files (Suyu · Ssangmun, Gimpo Airport · Magongnaru, and Onsu).

## Source data preparation for the Jongno · Gwanghwamun region

We prepared a 5×5 grid of tiles around the center tile (`-13_-2`) of the Jongno · Gwanghwamun map region's bounding box using the same commands and rules (2026-12-13). We did not run a build. We kept only place candidates where a public data record and an OSM feature referred to the same place. We treated the two public transit stop datasets as one source because the median distance between records matched by stop ID was 0.01m. We matched the stops to OSM features.

| Rank | Region (file prefix) | Tiles (EPSG:5186) | Parks | Landmarks | Transit stops | Unmatched public records | Median distance to OSM stops · count within 8m |
| --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| First 2 | Jongno · Gwanghwamun (jongno) | East -15~-11, south -4~0 | 39 | 174 | 348 | 711 | 8.8m · 158 stops |

| Files (relative to `places/`) | Bytes | SHA-256 |
| --- | --- | --- |
| `jongno-places.geojson` · `-single-source.json` · `-manifest.json` | 261,365 · 101,148 · 3,194 | `95dd439f68ff` · `6620890f7736` · `ca1915b609de` |

### Seoul source layer check

| Layer | Jongno · Gwanghwamun |
| --- | --- |
| VWorld buildings · OSM buildings | 43,467 · 17,411 |
| Crosswalk polygons (2021) · points (2026) | 2,270 · 2,429 |
| Lane markings · safety zones · speed humps | 16,768 · 814 · 723 |
| Pavement lettering · traffic safety signs | 10,543 · 10,632 |
| Urban planning road polygons | 1,337 |
| Bridges · river polygons | 29 · 5 |
| Pedestrian entrances · walking links | 1,281 · 15,477 |
| Street trees (2026) · streetlights · safe-route-home facilities | 14,601 · 75 · 660 |
| District lighting and speed bump points | Seodaemun road lights 2,137 · Seodaemun security lights 1,575 |
| OSM bike paths · retaining walls · walls and fences · sidewalks | 243 · 66 · 513 · 886 |

Every bounding box contains the Seoul-wide layers.

## Source data preparation for regions ranked 21~25 in the remaining districts

We prepared the regions in the [demand rankings for the remaining districts](SEOUL-DEMAND-20261210.en.md#remaining-districts) using the same commands and rules (2026-12-13). We did not run a build. We kept only place candidates where a public data record and an OSM feature referred to the same place. We treated the two public transit stop datasets as one source because the median distance between records matched by stop ID ranged from 0.01~0.26m across the regions. We matched the stops to OSM features.

| Rank | Region (file prefix) | Tiles (EPSG:5186) | Parks | Landmarks | Transit stops | Unmatched public records | Median distance to OSM stops · count within 8m |
| --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| 21 | Hagye · Gongneung (hagye) | East -5~-1, south -9~-5 | 32 | 7 | 377 | 334 | 7.5m · 206 stops |
| 22 | Gaepo-dong · Guryong (gaepo) | East -9~-5, south 7~11 | 43 | 14 | 341 | 401 | 5.0m · 223 stops |
| 23 | Seoul National University Venture Town · Seowon (gwanaksan) | East -17~-13, south 9~13 | 24 | 3 | 160 | 167 | 7.7m · 88 stops |
| 24 | Gupabal (gupabal) | East -19~-15, south -12~-8 | 5 | 4 | 124 | 136 | 8.2m · 62 stops |
| 25 | Irwon (irwon) | East -4~0, south 8~12 | 18 | 7 | 139 | 209 | 7.4m · 75 stops |

| Files (relative to `places/`) | Bytes | SHA-256 |
| --- | --- | --- |
| `hagye-places.geojson` · `-single-source.json` · `-manifest.json` | 194,600 · 47,654 · 3,182 | `e2c4a709fe34` · `980c0a844ce7` · `ae4121ddc3dc` |
| `gaepo-places.geojson` · `-single-source.json` · `-manifest.json` | 188,082 · 56,924 · 3,184 | `dd892e8d35f0` · `4641c9414481` · `d07572a4fbfd` |
| `gwanaksan-places.geojson` · `-single-source.json` · `-manifest.json` | 87,801 · 23,992 · 3,192 | `3326451a0cae` · `e580d6b2f177` · `ffafe5daf03f` |
| `gupabal-places.geojson` · `-single-source.json` · `-manifest.json` | 62,984 · 19,068 · 3,188 | `41b27c9b2bac` · `05e5e02acc40` · `c73b706600ea` |
| `irwon-places.geojson` · `-single-source.json` · `-manifest.json` | 77,721 · 29,734 · 3,180 | `00f63b58dc0d` · `7bd3a98213d3` · `7c68a56b7120` |

### Seoul source layer check

| Layer | Hagye · Gongneung | Gaepo-dong · Guryong | Seoul National University Venture Town · Seowon | Gupabal | Irwon |
| --- | --- | --- | --- | --- | --- |
| VWorld buildings · OSM buildings | 26,287 · 7,917 | 15,073 · 4,202 | 16,593 · 3,506 | 8,254 · 1,724 | 4,536 · 2,552 |
| Crosswalk polygons (2021) · points (2026) | 1,587 · 1,754 | 1,234 · 1,413 | 382 · 424 | 452 · 487 | 539 · 621 |
| Lane markings · safety zones · speed humps | 13,687 · 463 · 785 | 12,420 · 445 · 878 | 5,121 · 154 · 130 | 3,460 · 142 · 206 | 6,006 · 293 · 317 |
| Pavement lettering · traffic safety signs | 7,637 · 7,808 | 6,097 · 7,497 | 2,388 · 4,049 | 1,962 · 2,527 | 2,352 · 2,572 |
| Urban planning road polygons | 704 | 614 | 240 | 235 | 264 |
| Bridges · river polygons | 11 · 4 | 28 · 5 | 17 · 5 | 19 · 5 | 24 · 4 |
| Pedestrian entrances · walking links | 500 · 12,007 | 783 · 7,771 | 167 · 4,475 | 179 · 3,175 | 687 · 3,740 |
| Street trees (2026) · streetlights · safe-route-home facilities | 10,153 · 969 · 328 | 13,679 · 49 · 267 | 3,446 · 44 · 256 | 3,139 · 0 · 31 | 7,664 · 470 · 27 |
| District lighting and speed bump points | Dongdaemun security lights 234 | Seocho security lights 4,103 · Seocho electrical distribution boxes 163 | Gwanak security lights 4,977 · Dongjak security lights 727 · Seocho security lights 171 · Seocho electrical distribution boxes 12 | Eunpyeong security lights 1,792 | Songpa lights 455 · Seocho security lights 60 · Seocho electrical distribution boxes 11 |
| OSM bike paths · retaining walls · walls and fences · sidewalks | 151 · 1 · 51 · 651 | 136 · 0 · 6 · 218 | 56 · 0 · 16 · 163 | 139 · 0 · 0 · 483 | 153 · 1 · 21 · 126 |

Every bounding box contains the Seoul-wide layers.

## Source Data Preparation for Regions Ranked 26~30 in the Remaining Districts

We prepared the regions in the [demand ranking for the remaining districts](SEOUL-DEMAND-20261210.en.md#remaining-districts) using the same commands and rules (2026-12-13). We did not run a build. We kept only place candidates where a public data record and an OSM feature referred to the same place. We treated the two public bus stop datasets as one source because, across all regions, the median distance between pairs matched by stop ID ranged from 0.01~6.96m. We matched the stops against OSM.

| Rank | Region (file prefix) | Tiles (EPSG:5186) | Parks | Landmarks | Bus stops | Unmatched public records | Median distance to OSM bus stop · within 8m |
| --- | --- | --- | ---: | ---: | ---: | --- | --- |
| 26 | Nowon-gu -5_-15 (suraksan) | East -7~-3, south -17~-13 | 12 | 2 | 150 | 251 | 8.8m · 70 stops |
| 27 | Hongje (hongje) | East -15~-11, south -7~-3 | 10 | 99 | 179 | 377 | 8.6m · 85 stops |
| 28 | Bukhansan Ui (ui) | East -11~-7, south -15~-11 | 19 | 12 | 244 | 236 | 8.9m · 102 stops |
| 29 | Gangseo-gu -32_0 (gaehwa) | East -34~-30, south -2~2 | 0 | 0 | 3 | 2 | 3.0m · 3 stops |
| 30 | Seocho-gu Cheonggye (cheonggye) | East -8~-4, south 10~14 | 9 | 1 | 98 | 154 | 5.3m · 66 stops |

| Files (relative to `places/`) | Bytes | SHA-256 |
| --- | --- | --- |
| `suraksan-places.geojson` · `-single-source.json` · `-manifest.json` | 77,469 · 35,992 · 3,190 | `9c2348367630` · `bed4c93ba0e8` · `a5ea134837b3` |
| `hongje-places.geojson` · `-single-source.json` · `-manifest.json` | 132,872 · 53,648 · 3,188 | `ab02b08b7e52` · `8bde9503b550` · `2aa05b790abc` |
| `ui-places.geojson` · `-single-source.json` · `-manifest.json` | 129,234 · 33,690 · 3,176 | `7b7f7b8f89f4` · `50ae8a5c6e51` · `a200a519d13d` |
| `gaehwa-places.geojson` · `-single-source.json` · `-manifest.json` | 1,378 · 266 · 3,161 | `d96969d9cac2` · `bf02b37fa29c` · `93ec22615429` |
| `cheonggye-places.geojson` · `-single-source.json` · `-manifest.json` | 51,058 · 21,646 · 3,188 | `f5c415aa7ae8` · `16be308ec742` · `360dc5b512f1` |

### Seoul Source Layer Checks

| Layer | Nowon-gu -5_-15 | Hongje | Bukhansan Ui | Gangseo-gu -32_0 | Seocho-gu Cheonggye |
| --- | --- | --- | --- | --- | --- |
| VWorld buildings · OSM buildings | 11,328 · 1,487 | 22,219 · 6,937 | 19,334 · 1,499 | 332 · 355 | 3,446 · 544 |
| Crosswalk polygons (2021) · points (2026) | 611 · 699 | 603 · 625 | 903 · 1,036 | 1 · 2 | 240 · 293 |
| Lane markings · safety zones · speed humps | 6,030 · 180 · 369 | 5,447 · 281 · 356 | 8,400 · 198 · 599 | 22 · 0 · 1 | 3,113 · 215 · 263 |
| Pavement text · traffic safety signs | 2,293 · 3,057 | 2,784 · 3,960 | 4,086 · 5,178 | 2 · 1 | 2,018 · 1,733 |
| Urban planning road polygons | 459 | 450 | 877 | 8 | 278 |
| Bridges · river polygons | 12 · 7 | 15 · 4 | 45 · 6 | 0 · 5 | 12 · 5 |
| Pedestrian entrances · walking links | 175 · 5,696 | 269 · 8,534 | 254 · 8,174 | 12 · 12 | 99 · 1,776 |
| Street trees (2026) · streetlights · safe walk home facilities | 5,133 · 134 · 236 | 4,077 · 138 · 366 | 7,076 · 83 · 417 | 0 · 0 · 0 | 3,761 · 13 · 67 |
| District office lighting and speed hump points | — | Seodaemun road lights 206 · Seodaemun security lights 188 | — | — | Seocho security lights 1,632 · Seocho electrical distribution boxes 74 |
| OSM bike paths · retaining walls · walls and fences · sidewalks | 72 · 0 · 34 · 178 | 45 · 33 · 254 · 255 | 82 · 0 · 8 · 171 | 121 · 0 · 6 · 50 | 81 · 0 · 8 · 66 |

Every bounding box includes the citywide Seoul layers. Safe walk home facility points provide coverage in regions without a district office lighting point file (Nowon-gu -5_-15, Bukhansan Ui, and Gangseo-gu -32_0).

## Landmark Source Evidence

On 2026-12-13, we linked each landmark selected for exterior modeling across the nine regions to a footprint source, a building and its height from the Integrated GIS Building Information dataset, and a Building Register header record ([Region landmarks](../../src/features/manage-sources/seoul/zone_landmarks.py)). The landmarks include place candidates, sites visited in the Seoul Tourism Survey, and buildings, bridges, and sculptures that help identify the neighborhood. We use OSM footprints where available. Otherwise, we use a GIS building with a matching name and neighborhood. OSM has only a point for Lotte World Tower, so we selected GIS building `11710-21902` on the same parcel (Sincheon-dong 29). We joined the Building Register using the parcel number from the GIS building's PNU. We did not attach building records to bridges, gates, parks, or historic sites. The per-region tables are in the “Landmark Source Evidence” section of the shared status file and in the files below.

| Region | Landmarks | With footprint source | Matched GIS buildings | Matched Building Register records | No source | File (relative to `places/`) | Bytes | SHA-256 |
| --- | ---: | ---: | ---: | ---: | --- | --- | ---: | --- |
| Jamsil | 11 | 10 | 6 | 6 | World Peace Gate | `jamsil-landmarks.json` | 15,455 | `4248c9aff607` |
| Seongsu | 11 | 9 | 3 | 3 | Trimage, Eungbongjeong Pavilion | `seongsu-landmarks.json` | 9,113 | `80529d7331a7` |
| Yeouido | 13 | 13 | 8 | 7 | — | `yeouido-landmarks.json` | 19,606 | `bf07c715e576` |
| Itaewon | 9 | 9 | 7 | 5 | — | `itaewon-landmarks.json` | 17,686 | `5964048564fa` |
| Sillim · Guro Digital Complex | 6 | 6 | 4 | 4 | — | `sillim-landmarks.json` | 9,616 | `abec7f5b81ae` |
| Cheongnyangni · Hoegi | 4 | 4 | 3 | 1 | — | `cheongnyangni-landmarks.json` | 4,839 | `2df42d68db38` |
| Yeongdeungpo-gu Office · Kkachisan | 7 | 6 | 6 | 5 | Hyundai Department Store Mokdong | `yeongdeungpo-landmarks.json` | 10,111 | `8a9c90663d5e` |
| Guui · Gunja | 2 | 2 | 0 | 0 | — | `guui-landmarks.json` | 781 | `bbcdf03cce9c` |
| Cheonho · Gangbyeon | 6 | 5 | 1 | 0 | Hyundai Department Store Cheonho | `cheonho-landmarks.json` | 3,570 | `d887632724a2` |

### Follow-up Search for District Office Security Lights

We searched again for the 13 districts without district office security light points (Geumcheon, Dobong, Gangbuk, Seongbuk, Mapo, Yangcheon, Gangseo, Nowon, Jungnang, Guro, Gangnam, Yongsan, and Jongno) on Seoul Open Data Plaza (5 pages each for security lights, streetlights, and crime-prevention lights) and the Public Data Portal (7 pages each for the same terms). For the remaining 11 districts, the available data consists only of counts by neighborhood, tables by route, and IoT measurements.

| Dataset | Path | Version | Bytes | SHA-256 | Terms of use |
| --- | --- | --- | ---: | --- | --- |
| [Seoul Dobong-gu Security Light Data OA-13483](https://data.seoul.go.kr/dataList/OA-13483/S/1/datasetView.do) 5,918 records. The file's `위도` (latitude) column contains longitude, and its `경도` (longitude) column contains latitude | `seoul-open/OA-13483/서울시 도봉구 보안등정보.csv` | Data as of 2017-05-17 | 1,092,100 | No restrictions on permitted use |
| [Seoul Guro-gu Smart Security Light Installations, On/Off Timing Deviations, and Events 15155293](https://www.data.go.kr/data/15155293/fileData.do) ZIP, installation addresses (parcel numbers) only | `national/15155293.bin` | 2025-11-28 | 905,974 | No restrictions on permitted use |

The Dobong-gu security light points fall within the region bounding boxes as follows: Bukhansan Ui 4,838, Suyu · Ssangmun 2,810, Nowon · Changdong 1,459, Nowon-gu -5_-15 1,364, and Mia Sageori · Wolgye 240.

## Replacing the Cultural Venue Dataset (2026-12-26)

The terms of OA-15487, Seoul cultural venues, changed to Korea Open Government License Type 4 (Type 1 on December 12). Type 4 bars commercial use, so we removed the dataset from the Seoul places. Of the 9,013 places in `db/places/seoul/`, 429 came from it. We matched them again using other public datasets and OpenStreetMap, replaced 342, and removed 87 that no other public dataset lists. There are now 8,926 places.

| Dataset | Data | File | Edition | Bytes | SHA-256 |
| --- | --- | --- | --- | --- | --- |
| [OA-15272](https://data.seoul.go.kr/dataList/OA-15272/F/1/datasetView.do) | Seoul museums and art galleries | `OA-15272/서울특별시_박물관미술관정보_20260827.xlsx` | 2026-08-27 | 40,634 | `eba9a2f9c9a5` |
| [OA-15446](https://data.seoul.go.kr/dataList/OA-15446/S/1/datasetView.do) | Seoul Future Heritage | `OA-15446/서울시 서울미래유산 정보.csv` | 2026-12-26 | 1,167,932 | `35aa782cce9c` |
| [OA-15480](https://data.seoul.go.kr/dataList/OA-15480/S/1/datasetView.do) | Seoul public libraries | `OA-15480/서울시 공공도서관 현황정보.csv` | 2026-12-26 | 54,670 | `3d772300835f` |
| [OA-15481](https://data.seoul.go.kr/dataList/OA-15481/S/1/datasetView.do) | Seoul small libraries | `OA-15481/서울시 작은도서관 현황정보.csv` | 2026-12-26 | 260,708 | `b8dd6210a4d5` |
| [OA-16021](https://data.seoul.go.kr/dataList/OA-16021/S/1/datasetView.do) | Seoul performance venue licenses | `OA-16021/서울시 공연장 인허가 정보.csv` | 2026-12-26 | 572,354 | `c69f872a4ce4` |
| [OA-21050](https://data.seoul.go.kr/dataList/OA-21050/S/1/datasetView.do) | Seoul attractions | `OA-21050/서울시 관광 명소.csv` | 2026-12-26 | 1,345,960 | `d601c97abc02` |
| [OA-21051](https://data.seoul.go.kr/dataList/OA-21051/S/1/datasetView.do) | Seoul nature attractions | `OA-21051/서울시 관광 자연.csv` | 2026-12-26 | 301,484 | `0cb2f43005ca` |
| [OA-21052](https://data.seoul.go.kr/dataList/OA-21052/S/1/datasetView.do) | Seoul cultural attractions | `OA-21052/서울시 관광 문화.csv` | 2026-12-26 | 735,047 | `20d7a1bdda66` |
| [OA-22843](https://data.seoul.go.kr/dataList/OA-22843/S/1/datasetView.do) | Seoul cultural heritage status | `OA-22843/서울시 문화재 관리 현황.csv` | 2026-12-26 | 3,655,309 | `a2c5f9ba19e8` |

All nine datasets have no restrictions on permitted use. The 342 replacements come from performance venue licenses (113), public libraries (73), the standard museum and gallery dataset (49), Seoul attractions (47), museums and art galleries (16), cultural attractions (13), cultural heritage status (11), night-view spots (6), small libraries (5), the standard tourist attraction dataset (5), and Seoul Future Heritage (4).

[Migration 073](../../db/migrations/073_seoul_places_without_culture_list.sql) updates the production DB. For the 342 places it keeps the place IDs and changes the provider, record number, and address of the source to the new dataset. It closes the 87 places and keeps any that already have a mission. `register-area-course.mjs` then registers `db/places/seoul`, which publishes the new names and coordinates as new versions. In a disposable DB with the 9,013 places of the old list, the migration moved 342 rows, closed 86 places, and kept the 1 place we had given a mission. Registering the new list afterwards created 0 places, updated 307, and left 8,619 unchanged.

The Hanyangdoseong exhibition hall and Sosulguem Gallery are not in the place list, but their models still stand on the map. Their coordinates are in `game-map/geodata/cities/seoul/landmarks/namsan.json`. The building factory's registry keeps this dataset in the `culture-spaces` group with `use: false` and the reason `이용 조건` (terms of use). No step reads it.

- **Matching rules.** Datasets with coordinates follow the landmark rules above. The attraction, nature, culture, and museum lists have no coordinates. We accept an OpenStreetMap feature only when its name matches and it lies in the district given in the address, and we use its OpenStreetMap position. Each district numbers its own venue licenses, so the numbers repeat. We put the district code in front.
- **Names.** When a new name differs only in spacing, we keep the spelling in use. When datasets add different words, we use the shortest name that contains the map name or is contained in it. 54 names changed (for example, 국립정동극장 → 정동극장).
- **Positions.** Nine places moved more than 100m. No other public dataset points to the Sujeongjeon or Nakseonjae buildings, so those entries became Gyeongbokgung and Changdeokgung.
- **The 87 removed places.** 24 performance venues, 21 galleries, 17 libraries, 10 cultural centers, 10 museums, 4 sights, and 1 heritage site. Examples: Mapo Art Center, Gangdong Arts Center, the National Assembly Library, Samcheonggak, and galleries in Insa-dong.

## Rows to Add to the Terrain Data Canonical Spec

The graphics team owns the [Terrain Data Canonical Spec](../design/TERRAIN-DATA-CANON.en.md), so we left it unchanged. The graphics team will copy these rows into the Seoul source data table.

| Dataset | Provider · download source | Terms of use | Version | SHA-256 | Storage location | Login |
| --- | --- | --- | --- | --- | --- | --- |
| Copernicus GLO-30 DSM N37 E126 | Copernicus · ESA · public TIFF on AWS | Copernicus DEM GLO-30 Public | 2021 | `f530dd28308e` | `seoul/dem/` | None |
| Seoul contour lines and elevation points 1:5,000 | Seoul Metropolitan Government · Seoul Open Data Plaza OA-22241 | No restrictions on permitted use | 2025-03-20 | `4fbe3c7e061b` | `seoul/seoul-open/OA-22241/서울시 등고선.zip` | None |
| OpenStreetMap Seoul | Clipped from the Geofabrik Korea extract | ODbL 1.0 | 2026-12-11T21:21:20Z | Korea `01e61622be8f` · Seoul `a3585c9dd8f5` | `seoul/osm/` | None |
| Seoul administrative neighborhood boundaries | vuski/admdongkor ver20261001 | CC BY 4.0 · Korea Open Government License Type 1 | ver20261001 | `843ece3a0b34` | `seoul/admin/` | None |
| Seoul pedestrian network | Seoul Metropolitan Government · OA-21208 | No restrictions on permitted use | 2026-12-12 export | `6d1a12508fd5` | `seoul/seoul-open/OA-21208/` | None |
| Seoul urban planning polygons for roads and spatial facilities | Seoul Metropolitan Government · OA-21134 · OA-21129 | No restrictions on permitted use | 2026-09 | `f308443e39a2` · `d85d814efcfc` | `seoul/seoul-open/` | None |
| Seoul crosswalks, bridges, street trees, and streetlights | Seoul Metropolitan Government · OA-15554 · OA-11674 · OA-22904 · OA-22205 | No restrictions on permitted use | 2021-08-09 · 2020-03-02 · 2026 · 2026-11-18 | Table above | `seoul/seoul-open/` | None |
| Seoul traffic safety features (lane markings, pavement markings, directional markings, safety zones, speed humps, traffic safety signs, signposts, advance crosswalk warnings, intersections, and bus-only lanes) | Seoul Metropolitan Government · OA-15533~15542 · OA-22396 | No restrictions on permitted use | 2021-08-09 ~ 2026-09-10 | Table above | `seoul/seoul-open/` | None |
| River polygons and flood management zones | Ministry of Climate, Energy and Environment · Public Data Portal 15165046 · 15164994 | No restrictions on permitted use | 2026-10-06 | `f47bb8b0f4d7` · `38bc9eb1c24a` | `seoul/national/` | None |
| Seoul Building Register header records and basic summaries | Seoul Metropolitan Government · OA-22424 · OA-22422 | No restrictions on permitted use | 2026-12-12 export | `14446439e531` · `ac7a3c04d13a` | `seoul/seoul-open/` | None |

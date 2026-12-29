# 지형 데이터와 렌더러 인계

[정본](../CANONICAL.md#문서-등급) · [LocationQuest PRD LQ-05](../PRD.md#첫-시험-범위)

경기도 광주시의 코스 30개가 지나는 구역 29곳을 공공·공개 자료로 그린다. 16곳은 원천 자료에서 수집했고, 2026-12-07에 더한 13곳은 같은 자료로 만든 광주시 땅 조각에서 잘랐다. 구역마다 촬영 지점을 담은 범위와 그 둘레 800m를 같은 자료와 같은 방식으로 담는다. 지물마다 원래 식별자와 출처를 유지한다. 원천 파일, 만든 명령, 산출물 해시는 구역마다 [제작 기록](../game-map/geodata/builds.json)에 남긴다. 새 구역은 [지도 자료 만들기 스킬](../.agents/skills/build-locationquest-region/SKILL.md)의 순서로 만든다.

## 원천 자료

서울의 [원천 자료 등록부](../game-map/tools/factory/sources/README.md)는 보관 파일과 그 내용을 확인한다. 파일명 규칙에 맞아도 등록한 해시가 없거나 다르면 실패한다. 등록, 실제 읽기, 건물에 채택한 값과 화면 검사는 각각 기록한다. 보조 자료를 열어 확인한 것만으로 건물이나 도로에 적용했다고 기록할 수 없다.

보관 위치는 맥미니 기준 checkout(`ProjectGameDev-Hub/LocationQuest`)의 `game-map/.terrain-cache/` 아래 경로다. 저장소에는 구역별 추출본이 [geodata/source](../game-map/geodata/source/)에 들어 있다. SHA-256은 앞 12자리를 적었다. 전체 값은 [제작 기록](../game-map/geodata/builds.json)의 `files`와 구역의 [수집 목록](../game-map/geodata/gonjiam.json)에 있다.

| 자료 | 제공처 · 내려받는 곳 | 이용 조건 | 판본 | SHA-256 | 보관 위치 | 로그인 | 읽는 코드 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GIS건물통합정보 경기도 전체(AL_D010) | 국토교통부 · [V-World](https://www.vworld.kr/dtmk/dtmk_ntads_s002.do?svcCde=NA&dsId=18) · [공공데이터포털 15083092](https://www.data.go.kr/data/15083092/fileData.do) | CC BY | 2026-11-09 | `2523bbbc81a1` | `vworld/AL_D010_41_20261109.zip`과 압축을 푼 폴더 | 필요. 사용자가 받았다 | [건물 추리기](../game-map/tools/geography/collect_gis_buildings.py) |
| 광주시와 둘레 건물 245,412채 | 위 파일을 `--bbox 127.11 37.26 127.49 37.53`으로 추린 중간 자료. 광주시 밖 건물은 시군구 코드를 붙인 번호를 쓴다 | CC BY | 2026-11-09 | `ed20476def12` | `public-data/gwangju-buildings-wide.json.gz`. 2026-12-05 그래픽 작업 폴더의 `game-map/.terrain-cache/raw/buildings.json.gz`에서 옮겨 보관한다 | — | [구역 수집](../game-map/tools/geography/collect_region.py) |
| 광주시 건물 81,896채 | 위 파일을 `--bbox 127.145 37.335 127.362 37.495`로 추린 이전 중간 자료. 신현동·곤지암읍의 둘레 800m가 범위를 벗어나 위 파일로 바꿨다 | CC BY | 2026-11-09 | `1becb4b8189f` | `public-data/gwangju-buildings.json.gz` | — | — |
| 상가(상권)정보 | 소상공인시장진흥공단 · [15083033](https://www.data.go.kr/data/15083033/fileData.do) | 이용허락범위 제한 없음 | 2026-09-30 | `c83b30e7a1d1` | 보관하지 않았다. 다음 판이 올라오면 이 판은 받을 수 없다 | 없음 | [상가 추리기](../game-map/tools/geography/collect_shops.py) |
| 광주시 상가 16,662행 | 위 파일의 경기 CSV에서 시군구명이 광주시인 행 | 이용허락범위 제한 없음 | 2026-09-30 | `616f4bf61f1b` | `public-data/shops-city.json` | — | [간판 상호](../game-map/tools/geography/collect_register.py) |
| 행정동 경계 2026-10-01 | 통계청 SGIS 행정동 경계를 vuski/admdongkor가 고치고 시점별로 묶은 것 · [GitHub](https://github.com/vuski/admdongkor/blob/master/ver20261001/HangJeongDong_ver20261001.geojson) (커밋 `3bc00489b766`, Git blob `877acdc676ee`) | CC BY 4.0. 원 경계는 공공누리 제1유형. SGIS와 저장소 출처를 함께 적는다 | ver20261001, 전국 3,559개 중 광주시 16개 | `843ece3a0b34` | 팀 보관 폴더 `graphics-sources/raw/admin/` | 없음 | [동네 이름](../game-map/tools/geography/tile_areas.py) |
| 광주시 공간정보 23종 | 경기도 광주시 · 공공데이터포털 번호별. [아래 표](#광주시-공간정보-파일) | 이용허락범위 제한 없음 | 2025-11-20 ~ 2026-05-29 | 아래 표 | `public-data/city/<번호>.bin` | 없음 | [거리](../game-map/tools/geography/collect_street.py) · [등고선](../game-map/tools/geography/collect_contours.py) · [하천](../game-map/tools/geography/collect_cover.py) |
| 교량 · 하천구역 · 자전거도로 · 가로수 | 경기도 광주시 · [15120675](https://www.data.go.kr/data/15120675/fileData.do) · [15121086](https://www.data.go.kr/data/15121086/fileData.do) · [15121070](https://www.data.go.kr/data/15121070/fileData.do) · [15120830](https://www.data.go.kr/data/15120830/fileData.do) | 이용허락범위 제한 없음 | 2025-11-20 · 11-24 · 11-24 · 11-20 | `09ad16bdbd3d` · `baa1bf64d981` · `b59e02d91568` · `a430048c325d` | `bridges.zip` · `river.zip` · `paths.zip` · `trees.zip` | 없음 | [공공 레이어](../game-map/tools/geography/layers.py). `build_scene.py --fetch`가 수집 목록의 주소에서 받는다 |
| 도로경계선(RDL_RBLN_LS) | 경기도 광주시 · [15121076](https://www.data.go.kr/data/15121076/fileData.do?recommendDataYn=Y) | 이용허락범위 제한 없음 | 2025-11-20 | ZIP `936bcd9a4b68` · SHP `c451794ab053` | 보관하지 않았다. 네 행을 뽑은 [추출본](../game-map/geodata/source/gwangjudaero-20251120.json) | 없음 | [광주대로](../game-map/tools/geography/gwangjudaero.py). 경안천만 |
| 건축물대장 목록 · 표제부 | 경기도 광주시 · [15122660](https://www.data.go.kr/data/15122660/fileData.do) · [15122760](https://www.data.go.kr/data/15122760/fileData.do) | 이용허락범위 제한 없음 | 2026-05-29 | `0e288affa610` · `e11e5af343ed` | `public-data/15122660.bin` · `public-data/15122760.bin` | 없음 | 경안천 `building_register`를 만든 59ee5ce의 `collect_register.py`. 현재 코드는 읽지 않는다 |
| Copernicus GLO-30 DSM N37 E127 | Copernicus · ESA · [AWS 공개 TIFF](https://registry.opendata.aws/copernicus-dem/) | Copernicus DEM GLO-30 Public | 2021 | `4f8fef79da8c` | `copernicus.tif` | 없음 | [수면 기준 높이](../game-map/tools/geography/elevation.py) · 코스 지도 |
| ESA WorldCover 10m N36E126 | ESA · [S3 TIFF](https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N36E126_Map.tif) | CC BY 4.0 | 2021 v200 | `85e6cfa1b0b0` | 구역 수집은 S3에서 창만 읽는다. `public-data/world2/cover.tif`는 S3 파일과 크기가 같다 | 없음 | [토지 피복](../game-map/tools/geography/collect_cover.py) · 코스 지도 |
| OpenStreetMap | OpenStreetMap 기여자 · API `map?bbox=` | ODbL 1.0 | 경안천 2026-12-03, 나머지 2026-12-05 | 수집 목록의 `osm` | 추출본만 저장소에 있다 | 없음 | [OSM 읽기](../game-map/tools/geography/vector_sources.py) |
| Overture Maps 건물 · 수면 | Overture Maps Foundation · [안내](https://docs.overturemaps.org/guides/buildings/) | ODbL 1.0 · CC BY 4.0 | 2026-11-18 | 추출본 `65537b4ad2a2` | 입력 GeoJSON은 보관하지 않았다 | 없음 | 2026-12-05부터 읽지 않는다. 경안천 둘레도 GIS건물통합정보로 그린다 |
| 전국 버스정류장 위치정보 | 국토교통부 · [15067528](https://www.data.go.kr/data/15067528/fileData.do) | 이용허락범위 제한 없음 | 2026-11-09 | `ed0d652469aa` | `public-data/world2/15067528.bin` | 없음 | 코스 정류장의 이름과 번호. [코스 작성](../db/places/build_walks.py) |
| OSM Overpass 추출 | OpenStreetMap 기여자 | ODbL 1.0 | 2026-12-05 | 보행로 `bf07c21eb57b` · 물 `c09ef5c170b9` · 성벽 `683569194364` · 남한산성 길 `0266670b7a81` | `public-data/world2/*.json` | 없음 | [코스 작성](../db/places/build_walks.py) · [코스 지도](../db/places/build_boards.mjs) |
| 재질 12장 | Poly Haven · CC0 | CC0 | 1k JPG | [변환 기록](../game-map/atlas/surface-sources.json) | 저장소 `game-map/public/assets/surfaces/`(GPU 압축판 ETC2·BC1 KTX와 WebP) | 없음 | [재질 생성](../game-map/tools/build_surfaces.py). 압축 변환기는 [Basis Universal](https://github.com/BinomialLLC/basis_universal) v2.50(Apache-2.0)을 받은 원본(`v2_50.tar.gz`, SHA-256 `216e49e1f4213d4bfa4afaa07527e16bac28533dddd444197d3aa19230ac130c`)에서 빌드했다 |
| 장소 사진 | 위키미디어 공용 · 국가유산청 · 광주시 누리집 | 각 사진의 조건 | — | — | 받지 않고 링크만 둔다 | 없음 | 모양을 확인하는 데만 쓴다. [자료값과 표현값](#자료값과-표현값) |

### 서울 원천

보관 위치는 `game-map/.terrain-cache/seoul/` 아래다. 판본·해시·이용 조건의 전체 기록은 cms의 서울 원천 기록에 있다. 남산 조각이 읽는 것은 [도시 원천 자르기](../game-map/tools/geography/collect_city.py)가 빌드 범위만 한 번 읽어 만든 줄 파일이다. [도시](#도시)

| 자료 | 제공처 · 내려받는 곳 | 이용 조건 | 판본 | SHA-256 | 보관 위치 | 로그인 | 읽는 코드 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| GIS건물통합정보 서울특별시 전체(AL_D010_11) | 국토교통부 · [V-World](https://www.vworld.kr/dtmk/dtmk_ntads_s002.do?svcCde=NA&dsId=18) | CC BY | 2026-12-09 | `.shp` `1e1522427dee` | `seoul/vworld/AL_D010_11_20261209/` | 필요. 조정자가 받았다 | [도시 원천 자르기](../game-map/tools/geography/collect_city.py) |
| 상가(상권)정보 서울 | 소상공인시장진흥공단 · [15083033](https://www.data.go.kr/data/15083033/fileData.do)의 서울 CSV | 이용허락범위 제한 없음 | 2026-09-30 | `c83b30e7a1d1` | `seoul/public-data/15083033.bin` | 없음 | [상가 추리기](../game-map/tools/geography/collect_shops.py) |
| Copernicus GLO-30 DSM N37 E126 | Copernicus · ESA · AWS 공개 TIFF | Copernicus DEM GLO-30 Public | 2021 | `f530dd28308e` | `seoul/dem/` | 없음 | [조각 만들기](../game-map/tools/geography/build_tiles.py) · [먼 땅](../game-map/tools/geography/build_far_ground.py) |
| 서울시 등고선·표고점 1:5,000 | 서울특별시 · 열린데이터광장 OA-22241 | 이용허락범위 제한 없음 | 2025-03-20 | `4fbe3c7e061b` | `seoul/seoul-open/OA-22241/서울시 등고선.zip` | 없음 | [도시 원천 자르기](../game-map/tools/geography/collect_city.py)(EPSG:5174를 바꿔 읽음) |
| OpenStreetMap 서울 | Geofabrik 한국 추출본에서 자름 | ODbL 1.0 | 2026-12-11T21:21:20Z | 한국 `01e61622be8f` · 서울 `a3585c9dd8f5` | `seoul/osm/` | 없음 | [국가 추출본에서 자르기](../game-map/tools/geography/osm_tiles.py) |
| 행정동 경계 서울 | vuski/admdongkor ver20261001 | CC BY 4.0 · 공공누리 제1유형 | ver20261001 | `843ece3a0b34` | `seoul/admin/` | 없음 | [동네 이름](../game-map/tools/geography/tile_areas.py) |
| 서울 도보 네트워크 | 서울특별시 · OA-21208 | 이용허락범위 제한 없음 | 2026-12-12 내보내기 | `6d1a12508fd5` | `seoul/seoul-open/OA-21208/` | 없음 | [거리층 원천 읽기](../game-map/tools/factory/layers/ingest.py)(보행길) · [명소 자료](../game-map/tools/factory/landmarks/extra_sources.py)(출입구 쪽 길 후보) |
| 서울 도시계획 도로·공간시설 면 | 서울특별시 · OA-21134 · OA-21129 | 이용허락범위 제한 없음 | 2026-09 | `f308443e39a2` · `d85d814efcfc` | `seoul/seoul-open/` | 없음 | 도로 면(OA-21134)만: 그린 차도 9m 안의 차도 밖 부분을 보도로 깐다([거리층](../game-map/tools/geography/street_layer.py)). 짓지 않은 도로·터널 위 땅은 그린 차도에서 멀어 남지 않는다 |
| 서울 가로등·신호등 부착대·도로표지 | 서울특별시 · OA-22205 · OA-15546 · OA-15017 | 이용허락범위 제한 없음 | 2026-11-18 · — · 2025-04-17 | cms 기록 | `seoul/seoul-open/` | 없음 | [도시 원천 자르기](../game-map/tools/geography/collect_city.py). 신호등 부착대는 `X좌표`·`Y좌표`를 EPSG:5186으로 읽는다 |
| 전국 버스정류장 서울 줄 | 국토교통부 · [15067528](https://www.data.go.kr/data/15067528/fileData.do) | 이용허락범위 제한 없음 | 2026-11-09 | cms 기록 | `seoul/public-data/15067528.bin` | 없음 | [도시 원천 자르기](../game-map/tools/geography/collect_city.py) |
| 서울 횡단보도·교량·가로수·소방용수·보행등 | 서울특별시 · OA-15554(횡단보도 면 A004, EPSG:5186) · OA-11674 · OA-22904 · OA-21306(지상식만) · OA-22354 | 이용허락범위 제한 없음 | 2021-08-09 · 2020-03-02 · 2026 · 2026 · 2026-02-13 | cms 기록 | `seoul/seoul-open/` | 없음 | [도시 원천 자르기](../game-map/tools/geography/collect_city.py) |
| 서초구 보안등 | 서초구 · [15128039](https://www.data.go.kr/data/15128039/fileData.do) | 이용허락범위 제한 없음 | 2024-05-13 | `117c741e6d4e` | `seoul/national/15128039.bin` | 없음 | [도시 원천 자르기](../game-map/tools/geography/collect_city.py). CSV의 위도·경도를 골목 보안등 점으로 읽는다 |
| 서초구 가로등 분전함 | 서초구 · [15164090](https://www.data.go.kr/data/15164090/fileData.do) | 공공누리 제1유형 | 2026-09-09 | `37b2f24160eb` | `seoul/national/15164090.bin` | 없음 | [도시 원천 자르기](../game-map/tools/geography/collect_city.py). CSV의 위도·경도를 배전함 점으로 읽는다 |
| 동대문구 보안등정보 | 동대문구 · [15012186](https://www.data.go.kr/data/15012186/fileData.do) | 이용허락범위 제한 없음 | 2026-09-29 | `c6b01c748488` | `seoul/national/15012186.bin` | 없음 | [도시 원천 자르기](../game-map/tools/geography/collect_city.py). CSV의 위도·경도를 골목 보안등 점으로 읽는다 |
| 동대문구 가로등 현황 | 동대문구 · [15166254](https://www.data.go.kr/data/15166254/fileData.do) | — | 2026-09-18 | `31681c17aa69` | `seoul/national/15166254.bin` | — | CSV 62행은 도로명별 집계다. 개별 주소와 좌표가 없어 지도에 추가할 점이 없다 |
| 서대문구 보안등 위치정보 | 서대문구 · [15128090](https://www.data.go.kr/data/15128090/fileData.do) | 이용허락범위 제한 없음 | 기준일 2025-01-01 | `1887cb2bb8e0` | `seoul/national/15128090.bin` | 없음 | [도시 원천 자르기](../game-map/tools/geography/collect_city.py). CSV의 위도·경도를 골목 보안등 점으로 읽는다 |
| 서대문구 도로상 조명시설 지오태깅 데이터 | 서대문구 · [15109206](https://www.data.go.kr/data/15109206/fileData.do) | 이용허락범위 제한 없음 | 포털 수정 2025-08-06 | `fd19e4833272` | `seoul/national/15109206.bin` | 없음 | [도시 원천 자르기](../game-map/tools/geography/collect_city.py). CSV의 위도·경도를 가로등 점으로 읽는다 |
| 광진구 가로등 위치정보 | 광진구 · [15070592](https://www.data.go.kr/data/15070592/fileData.do) | 이용허락범위 제한 없음 | 2022-02-14 | `883082209dc6` | `seoul/national/15070592.bin` | 없음 | [도시 원천 자르기](../game-map/tools/geography/collect_city.py). CSV의 위도·경도를 가로등 점으로 읽는다 |
| 송파구 조명 시설 | 송파구 · [15097746](https://www.data.go.kr/data/15097746/fileData.do) | 이용허락범위 제한 없음 | 2021-11-22 | `e9cee7d9983f` | `seoul/national/15097746.bin` | 없음 | [도시 원천 자르기](../game-map/tools/geography/collect_city.py). CSV의 위도·경도를 가로등 점으로 읽는다 |
| 광진구 교통안전시설물 과속방지턱 | 광진구 · [15086272](https://www.data.go.kr/data/15086272/fileData.do) | 이용허락범위 제한 없음 | 2026-09-04 | `ed7d1c886c06` | `seoul/national/15086272.bin` | 없음 | [도시 원천 자르기](../game-map/tools/geography/collect_city.py). CSV의 점이 서울 험프 면(A067)에서 5m 이내면 제외한다. 남은 점을 가장 가까운 OpenStreetMap 차도 중심선에 맞춰 진행 방향 길이 3.6m, 폭은 지도 차도와 같은 험프 면으로 그린다. 길이와 폭은 지도 표현값이다 |
| 서대문구 가로등 현황 | 서대문구 · [15062578](https://www.data.go.kr/data/15062578/fileData.do) | 이용허락범위 제한 없음 | 기준일 2024-01-01 | `20ef62b5305b` | `seoul/national/15062578.bin` | 없음 | CSV 3,281행에 주소와 위치 설명이 있고 좌표가 없어 수집 목록에서 제외한다 |
| 강남구 벤치 설치 현황 | 강남구 · [15127620](https://www.data.go.kr/data/15127620/fileData.do) | 이용허락범위 제한 없음 | 2024-04-12 | `1322425532d9` | `seoul/national/15127620.bin` | 없음 | [도시 원천 자르기](../game-map/tools/geography/collect_city.py). CSV 30행 모두 좌표가 없어 지도에 추가할 점이 없다 |
| 서울 안심귀갓길 안전시설물 | 서울특별시 · [OA-21696](https://data.seoul.go.kr/dataList/OA-21696/S/1/datasetView.do) | 이용허락범위 제한 없음 | 파일 수정 2023-07-03 | 도형 `3f833eb22cc7` · 코드표 `6d3ce8568b86` | `seoul/seoul-open/OA-21696/` | 없음 | [도시 원천 자르기](../game-map/tools/geography/collect_city.py). 코드표의 305(보안등)를 WGS84 점으로 읽는다 |
| 전국길관광정보표준데이터 서울 줄 | 서울 자치구 · [15017321](https://www.data.go.kr/data/15017321/standard.do) | 이용허락범위 제한 없음 | 2026-12-24 받음, 183행 | `aaa9cbf04841` | 쓴 11행을 [코스 목록](../game-map/geodata/cities/seoul/courses.json)에 옮겨 적음 | 없음 | [서울 관광코스](../QUEST-COURSE-CANON.md#서울-관광코스)의 장소 순서. 좌표는 없다 |
| 서울 관광코스 장소의 자리 | 서울특별시 · 문화재 관리 현황 [OA-22843](https://data.seoul.go.kr/dataList/OA-22843/S/1/datasetView.do) · 서울미래유산 [OA-15446](https://data.seoul.go.kr/dataList/OA-15446/S/1/datasetView.do) | 이용허락범위 제한 없음 | 2026-12-24 받음 | `a2c5f9ba19e8` · `1083684b483e` | 쓴 기록을 코스 목록의 `evidence`에 옮겨 적음 | 없음 | 장소 3곳의 좌표와 다른 장소의 대조. 이용허락범위 제한 없음인 서울시 OA-12957·15272·15367·15481·21050·21242·21243·21248·394와 공공데이터포털 15012890·15017323·15021141은 이름과 자리를 대조하는 데만 썼다 |
| 서울 차선·안전지대·방향표시·노면 문자·과속방지턱·안전표지 | 서울특별시 · OA-15537(차선 A058, 차선 종류는 같은 폴더 `차선시설물현황` 표의 점을 선에 맞춰 읽음) · OA-15533(안전지대 A005) · OA-15536(방향표시 A055) · OA-15535(노면 문자 A054) · OA-15541(험프 A067) · OA-15540(안전표지 A064) | 이용허락범위 제한 없음 | 2021-08-09 · 2025-04-17 · 2026-09-10 · 2025-04-17 · 2025-04-17 · 2026-02-13 | cms 기록 | `seoul/seoul-open/` | 없음 | [도시 원천 자르기](../game-map/tools/geography/collect_city.py). 차선은 가장 가까운 그린 차도의 칠로 붙고([도로 칠](../game-map/src/world-real/roads.js)), 안전지대는 외곽과 1.5m 빗금으로 칠한다. 방향표시는 열린데이터광장의 `교통안전시설물 테이블 정의서(방향표시)`(2022-11-15) 종류 코드대로 직진·좌회전·우회전·유턴과 그 조합 화살표 5m를 칠하고, 금지·양보·오르막·자전거 표시는 칠하지 않는다. `DRN`은 동쪽에서 반시계 방향 각도다(직진 화살표 368개 중 359개가 가장 가까운 차선과 15° 안, 363개가 중앙선을 왼쪽에 둠). 노면 문자는 `CTT`의 한 단어를 기록 점에서 차로를 가로지르는 한 줄로 칠하고 글자마다 진행 방향으로 2.6m 늘인다(한 줄 폭 3m 이하)([노면 문자](../game-map/src/world-real/road-text.js)). 차선·화살표·글자는 그린 차도에서 0.3m 안에만 칠한다. 차선 기록(2021-08-09)이 광화문광장 재구조화(2022-08) 전이라 옛 차로가 광장 잔디 위를 지난다 |
| 하천 면 | 기후에너지환경부 · [15165046](https://www.data.go.kr/data/15165046/fileData.do) | 이용허락범위 제한 없음 | 2026-10-06 | cms 기록 | `seoul/national/15165046.bin` | 없음 | 광주 하천 기록(15120865)과 같은 자리에서 읽는다(청계천·한강) |
| 건축물대장 표제부 | 서울특별시 · OA-22424 | 이용허락범위 제한 없음 | 2026-12-12 | cms 기록 | `seoul/seoul-open/OA-22424/` | 없음 | [도시 원천 자르기](../game-map/tools/geography/collect_city.py): 지번(PNU)과 동 이름으로 건물에 지상층수·높이·지붕 재료를 채운다. 지붕이 기와이고 3층 이하·600㎡ 이하면 경사 지붕(목구조면 한옥 지붕) |
| OpenStreetMap 점·길 | 지하철 출입구·벤치·가로등·나무(natural=tree), 공원 운동기구·정자·놀이터·분수, 남산 케이블카 길, 담장·울타리·가드레일·옹벽(`barrier`), 지상 주차장(`amenity=parking` 면, 지하·건물 주차장 제외) | ODbL 1.0 | 2026-12-11 | 위 OpenStreetMap 서울 | `seoul/osm/seoul-261211.osm.pbf` | 없음 | [도시 원천 자르기](../game-map/tools/geography/collect_city.py) · [서울 랜드마크](../game-map/tools/geography/seoul_landmarks.py) |
| 비오톱유형도(2025) | 서울특별시 · [OA-21145](https://data.seoul.go.kr/dataList/OA-21145/S/1/datasetView.do) · 같은 자료 공공데이터포털 [15134539](https://www.data.go.kr/data/15134539/fileData.do) | 이용허락범위 제한 없음 | 파일 수정 2025-08-27, 2026-12-13 받음 | `7ff3802116ec` | `seoul/seoul-open/OA-21145/비오톱유형_평가도(2025년기준).zip` | 없음 | [숲의 수종](#숲의-수종). EPSG:5174 면의 `비오톱유형` 코드 가운데 산림지(H1~H12)와 조경녹지(E1~E9)만 읽는다 |
| OpenStreetMap 숲의 잎 형태 | `natural=wood`·`landuse=forest` 면의 `leaf_type`(needleleaved·broadleaved·mixed) | ODbL 1.0 | 2026-12-11 | 위 OpenStreetMap 서울 | `seoul/osm/seoul-261211.osm.pbf` | 없음 | [숲의 수종](#숲의-수종) |
| 국토지리정보원 연속수치지형도 서울 1:5,000, 64개 층 | 국토지리정보원 · 국토정보플랫폼 | 공공누리 제1유형 | 2024년판, 2026-12-12 받음 | `SHA256SUMS` `aecd5a51a998` | `seoul/ngii/continuous-5000-2024/` | 필요. 조정자가 받았다 | [건물 대조표](../game-map/tools/factory/facts/README.md)(층수·윤곽·이름) · [거리층 원천 읽기](../game-map/tools/factory/layers/collect_raw.py)(담장·옹벽·제방·분리대·도로면·보도·물·보호수) |

### 사진과 이미지 보관

2026-12-21 사용자 지시. 작업을 끝내면 다시 받을 수 있는 사진과 이미지 파일을 지운다. 출처 목록과 다시 받는 명령만 남긴다. 목록에는 받은 크기의 파일 주소, 설명 페이지와 이용 조건이 있으면 그 값, 파일 크기와 SHA-256을 적는다. 주소를 찾지 못했거나 다시 받아 파일이 달라진 자료는 원본을 보관한다. [서울 명소 사진 출처와 복구 명령](../records/LANDMARK-PHOTO-SOURCES-20261221.md)

### 광주시 공간정보 파일

파일 이름의 날짜가 판본이다. 2026-12-05에 [내려받기 도구](../game-map/tools/geography/get_public_data.py)로 다시 받은 23개와 교량·하천구역·자전거도로·가로수 4개의 SHA-256이 보관본과 같았다.

| 번호 | 자료 | 판본 | SHA-256 | 수집 목록에서 |
| --- | --- | --- | --- | --- |
| [15120692](https://www.data.go.kr/data/15120692/fileData.do) | 등고선 | 20251120 | `0a509d0a5465` | contours |
| [15120688](https://www.data.go.kr/data/15120688/fileData.do) | 도로면 | 20251120 | `68ed2c9713bb` | street_objects. 코스 작성·코스 지도도 읽는다 |
| [15120865](https://www.data.go.kr/data/15120865/fileData.do) | 하천 | 20251125 | `aad0206350e3` | streams |
| [15120746](https://www.data.go.kr/data/15120746/fileData.do) | 횡단보도 | 20251125 | `ac077caddfa8` | street_objects. 코스 지도도 읽는다 |
| [15120737](https://www.data.go.kr/data/15120737/fileData.do) | 과속방지턱 | 20251120 | `385c0141d07d` | street_objects |
| [15120728](https://www.data.go.kr/data/15120728/fileData.do) | 주차장 | 20251124 | `06cb10c09b1d` | street_objects |
| [15101144](https://www.data.go.kr/data/15101144/fileData.do) | 가로등 | 20251120 | `7367a4c43348` | street_objects |
| [15120724](https://www.data.go.kr/data/15120724/fileData.do) | 정류장 | 20251124 | `37f3fa54c0b8` | street_objects. 코스 작성도 읽는다 |
| [15036910](https://www.data.go.kr/data/15036910/fileData.do) | 차량방호안전시설 | 20251126 | `a036f21638d5` | street_objects |
| [15120742](https://www.data.go.kr/data/15120742/fileData.do) | 보안등 | 20251124 | `6c412b9e0fd7` | street_objects |
| [15036928](https://www.data.go.kr/data/15036928/fileData.do) | 옹벽 | 20251126 | `ecb18951abd7` | street_objects |
| [15120686](https://www.data.go.kr/data/15120686/fileData.do) | 담장 | 20251120 | `1e5e971ed5f1` | street_objects |
| [15120858](https://www.data.go.kr/data/15120858/fileData.do) | 호안 | 20251125 | `f1ab21cdcd14` | street_objects |
| [15120863](https://www.data.go.kr/data/15120863/fileData.do) | 저수호안 | 20251124 | `3b75068e3444` | street_objects |
| [15101132](https://www.data.go.kr/data/15101132/fileData.do) | 포장 | 20251125 | `dfde80048bc3` | street_objects |
| [15120850](https://www.data.go.kr/data/15120850/fileData.do) | 보 | 20251124 | `873ba5f48c17` | street_objects |
| [15120729](https://www.data.go.kr/data/15120729/fileData.do) | 중앙분리대 | 20251124 | `dc9213c4a561` | street_objects |
| [15120739](https://www.data.go.kr/data/15120739/fileData.do) | 교통표지판 | 20251120 | `e8862b0ce31d` | street_objects |
| [15120690](https://www.data.go.kr/data/15120690/fileData.do) | 도로표지판 | 20251120 | `15f44fd18006` | street_objects |
| [15120708](https://www.data.go.kr/data/15120708/fileData.do) | 소방시설 | 20251124 | `c1651f4b176f` | street_objects |
| [15121143](https://www.data.go.kr/data/15121143/fileData.do) | 배전함 | 20251125 | `fad44317d807` | street_objects |
| [15120820](https://www.data.go.kr/data/15120820/fileData.do) | 점용시설(점) | 20251124 | `606d2f4f30cf` | street_objects |
| [15091505](https://www.data.go.kr/data/15091505/fileData.do) | 신호등 | 20260529 | `1be6661cb9c7` | street_objects |

### 받았지만 코드가 읽지 않는 자료

- `public-data/gwangju-buildings-all.json.gz`(`4facc6827a9c`, 199,682채, 경도 127.120~127.480): 저장소의 어느 코드도 읽지 않는다.
- `public-data/city/`의 지류 15042224, 도로중심선 15042237, CCTV 15101143, 석축 15120707, 육교 15120721, 미끄럼방지시설 15120741, 기타시설점 15120815, 배수문 15120853, 낙차공 15120855, 고수호안 15120856, 공원 15120882, 기타시설면 15121071, 제방 15121079, 하천예정지 15121085, 소교량 15121089. 공원 15120882는 장소 이야기의 출처 링크로만 쓴다.
- 팀 보관 폴더 `graphics-sources/raw/admin/15120731.bin`(경기도 광주시_행정구역경계 [15120731](https://www.data.go.kr/data/15120731/fileData.do), 2025-11-24 등록, `3116690e0e0c`): `BML_ADMB_AS` 10개 면에 오포읍·광남동이 한 덩이로 남은 이전 구획이다. 상가정보(2026-09-30)와 행정동 경계 파일은 16개 행정동을 쓴다. 읽지 않고 대조에만 썼다. 바뀌지 않은 6개 읍면과의 면적 겹침(IoU)은 0.957~0.984, 오포1·2동·신현동·능평동의 합과 오포읍은 0.975, 광주시 바깥 경계는 0.989였다.
- `public-data/`의 기호건물 15120682, 건축물주제도 층수별 15122657, 건축물주제도 15122764, 건축물 층별개요 15123233과 3D-GloBFP 비교 자료(`glob3d.json`). 3D-GloBFP는 층수를 구분하지 못해 쓰지 않았다. [기록](../evidence/verification.md#건축물대장과-상가정보로-만든-건물-749채--2026-12-04)
- 저장소의 `gyeongan-overture-2026-11-18.geojson.gz`와 `gyeongan-street-202605.geojson.gz`는 이전 판이다. 어느 수집 목록도 가리키지 않는다.
- `public-data/city/buildings.json.gz`, `public-data/city/shops.json`, `public-data/world2/dem.tif`는 임시 작업 폴더를 가리키는 링크다. 그 폴더가 지워지면 끊긴다. 같은 내용이 `gwangju-buildings.json.gz`, `shops-city.json`, `copernicus.tif`에 있다.

## 가공 과정

```mermaid
flowchart LR
  VW["V-World AL_D010 경기 ZIP"] -->|collect_gis_buildings.py| B["buildings.json.gz"]
  SH["상가정보 15083033 ZIP"] -->|collect_shops.py| S["shops.json"]
  GO["광주시 공간정보 23종"] -->|get_public_data.py| R["원자료 폴더"]
  B --> R
  S --> R
  R --> C["collect_region.py"]
  OSM["OpenStreetMap API"] --> C
  WC["ESA WorldCover S3"] --> C
  C --> CAT["geodata/구역.json · source/구역-*.gz 7개"]
  SHARED["교량·하천구역·자전거도로·가로수 ZIP · Copernicus TIF"] --> SC["build_scene.py"]
  CAT --> SC
  SC --> L["public/data/구역 · manifest와 레이어 7개"]
  L --> P2["2D 픽셀 지도"]
  L --> W3["3D 장면"]
  PL["db/places"] -->|shots.mjs| SJ["src/mapped/shots.json"]
  SJ --> W3
  HA["src/mapped/halls.json"] --> P2
  HA --> W3
  W3 -->|capture.mjs stills| PIC["public/places 장소 그림"]
  BD["Copernicus · WorldCover · Overpass · 도로면 · 횡단보도"] -->|build_boards.mjs| MAP["public/maps 코스 지도 그림"]
```

| 단계 | 입력 | 명령 | 출력 | 검사 |
| --- | --- | --- | --- | --- |
| 1. 원천 받기 | 공공데이터포털 번호 | `get_public_data.py <원자료 폴더> <번호>…` | `<번호>.bin`. 출력 줄에 판본이 든 파일 이름과 SHA-256 | 제작 기록 `files`의 해시와 대조 |
| 2. 건물 추리기 | AL_D010 ZIP을 푼 폴더 | `collect_gis_buildings.py <폴더> <원자료 폴더>/buildings.json.gz --bbox 127.11 37.26 127.49 37.53` | 245,412채 | `ed20476def12` |
| 3. 상가 추리기 | 15083033 ZIP | `collect_shops.py <ZIP> <원자료 폴더>/shops.json` | 16,662행 | `616f4bf61f1b` |
| 4. 구역 수집 | 원자료 폴더, OSM API, WorldCover S3 | `collect_region.py <원자료 폴더> <구역> --day <날짜>` | 수집 목록 `geodata/<구역>.json`과 추출본 7개. 범위 둘레 800m를 함께 모은다 | `npm run check:map`이 추출본 해시를 대조 |
| 5. 장면 만들기 | 수집 목록, 공유 원천 5개 | `build_scene.py --fetch --catalog geodata/<구역>.json --output <새 폴더>/<구역>` | `manifest.json`과 레이어 7개 | 지물 ID가 겹치거나 출처가 없거나 필수 레이어가 비면 멈춘다. 새 폴더를 `public/data/<구역>`에 옮긴 뒤 `npm run check:map`, `node verification/audit-map-features.mjs <구역>` |
| 6. 기록 | 원자료 폴더, 수집 목록, manifest | `record_build.py <구역> --raw <원자료 폴더> --day <날짜>` | [제작 기록](../game-map/geodata/builds.json)의 구역 항목 | `npm test --workspace game-map`의 [기록 검사](../game-map/src/builds.test.js) |
| 7. 촬영 지점 목록 | `db/places` | `node game-map/tools/shots.mjs` | [장소 목록](../game-map/src/mapped/shots.json) | 다르면 지도 검사가 실패한다 |
| 8. 2D·3D 그리기 | 장면 자료, 장소 목록, [따로 적은 건물](../game-map/src/mapped/halls.json) | 브라우저가 [2D](../game-map/src/pixel-real/)와 [3D](../game-map/src/world-real/)를 조립 | 지도 화면 | `node game-map/tools/capture.mjs look` |
| 9. 장소 그림 | 지도 빌드, `db/places` | `node game-map/tools/capture.mjs stills <새 폴더> [이름 정규식]` | 960×520 WebP 품질 64. 빛은 [제작 기록](../game-map/geodata/builds.json)의 `stills.day`에 있으면 한낮, 없으면 아침 | 접촉 시트를 보고 고른 그림만 `public/places`에 옮긴다 |
| 10. 코스 지도 그림 | Copernicus, WorldCover, Overpass 추출, 도로면, 횡단보도 | `node db/places/build_boards.mjs <폴더>` | `public/maps/*.webp` | 코스 작성 담당이 만든다. [코스 작성](../QUEST-COURSE-CANON.md) |
| 11. 성능 | 지도 빌드 | `node game-map/tools/capture.mjs phone region=<구역>` | 열리는 시간, 내려받는 양, p95, 드로콜, 메모리 | [렌더링 전략](RENDERING-STRATEGY-CANON.md#구역) |

명령은 `game-map/`에서 `tools/geography/` 아래 스크립트를 실행한다. 파이썬은 [requirements](../game-map/tools/geography/requirements.txt)를 설치한 Python 3.13이다. 원천에서 구역을 다시 만든 경과는 [지도 렌더링 경과 기록](../records/MAP-RENDERING-HISTORY-20261207.md#지형-데이터에서-옮긴-것)에 있다.

- 경안제1교(교량 `bridges/10`)는 대장의 길이가 180m이지만 외곽은 40×12m다. 이름판은 외곽의 긴 변에 단다.
- 귀여다리는 OSM 자전거길 다리(`way/636593836`)에 이름이 없다. 코스의 장소 기록이 같은 길을 가리키므로 촬영 지점 12m 안의 이름 없는 다리를 그 다리로 본다.

## 자료값과 표현값

자료로 확인한 값만 실제 값으로 쓴다. 표현값은 장면을 읽히게 하려고 정한 값이며 현장 확인값으로 기록하지 않는다. 다른 정본은 이 표를 링크한다.

| 지물 | 자료로 확인한 것 | 표현값 |
| --- | --- | --- |
| 지면 | 구역과 둘레 800m는 광주시 등고선 5m 간격 | 등고선 사이의 보간. 다리로 이어지는 길이 상판에서 24m 안에서 상판 높이로 오르고, 길에서 벗어난 땅이 2.4m 안에서 원래 높이로 돌아가는 경사 |
| 수면 | 외곽은 OpenStreetMap 수면과 광주시 하천. 광주시 하천 기록이 닿지 않는 시 경계 밖의 호수·강은 ESA WorldCover 2021 물 칸(10m). 흐르는 방향은 OpenStreetMap 물길. 수면 기준 높이는 Copernicus 수면 부근 표본의 중간값 | 수면 높이. 하천구역 안의 개울은 지면보다 0.7m, 길 사이 개울은 2.1m(서울에서 벽 기록이 먼 곳은 0.7m, [하천의 벽](#하천의-벽)), 촬영하는 다리 둘레는 상판보다 3m 낮다. 개울은 조각의 `waterY`가 더 높아도 그 자리 땅을 따른다. 큰 강과 만나는 60m 안에서는 강 수면으로 이어지되 둘레 땅보다 0.2m 낮게 둔다. 물 자리의 땅을 지우는 높이도 그 조각에서 가장 낮은 물에 맞춘다. 언덕이 있는 한강 조각은 `waterY`가 한강보다 높아, 이 높이를 한강 수면 아래로 내려야 강바닥이 물을 덮지 않는다. 두 도시의 모든 조각은 [시험](../game-map/src/brook-level.test.js)이 잰다. 광주시 하천 기록의 넓은 물(너비 18m 넘음)은 제 물가의 낮은 땅보다 0.2m 낮다. 위성 물 칸의 외곽은 6m 격자에서 칸 사이를 섞어 그은 선이다. 물색, 물결, 포말, 갈대와 자갈 |
| 건물 외곽 | GIS건물통합정보. 대장에 없는 최근 건물은 OpenStreetMap. 신현행정문화체육센터와 태전국민체육센터는 OpenStreetMap. 윤곽이 도는 방향은 자료마다 달라 건물 설정을 걸 때 한 방향으로 맞춘다. 창틀·문·기둥은 이 방향으로 벽의 바깥쪽을 정한다. 방향을 바꾸거나 10cm 안의 짧은 변을 지우면 설정의 문 자리를 새 윤곽의 같은 자리로 옮긴다 | 송정동 소규모체육관의 외곽 |
| 건물 높이 | 대장 높이(`register_height`) 또는 대장 층수 × 3.2m + 0.6m(`register_floors`) | 대장에 둘 다 없으면 바닥 면적 120㎡ 미만 3.8m, 그 이상 5.2m(`display_estimate`). [따로 적은 건물](../game-map/src/mapped/halls.json) 세 곳의 높이 |
| 제작기로 만든 서울 건물의 층수와 높이 | 브이월드 값이 있으면 그대로 쓴다. 2층 이상인데 층당 2m가 안 되는 짝은 유효한 값이 아니다. 다른 자료로 층수와 높이 가운데 틀린 쪽을 가려 바꾼다. 높이가 틀렸으면 대장, OpenStreetMap, 층수가 같은 옆 동의 잰 높이를 차례로 쓰고, 없으면 층수로 어림한다. 어림한 높이는 자료에 `display_estimate`로 적는다. [205채를 고친 기록](../records/SEOUL-FLAT-TOWERS-20261225.md) 브이월드 값이 비었으면 건축물대장, 수치지도(층수만, 윤곽 겹침 0.7 이상), OpenStreetMap 순서로 내려간다. 여기까지 층수도 높이도 없으면 건물을 절반 이상 덮는 수치지도 윤곽의 층수를 쓴다. 한 윤곽에 여러 채가 들면 가장 큰 건물에 주고, 나머지는 윤곽에 80% 이상 들고 200㎡ 이상일 때만 준다. [순서와 버리는 조건](../game-map/tools/factory/facts/README.md) | 층수와 높이 가운데 하나만 있으면 용도·준공 10년·층수 구간별 층높이 중간값으로 나머지를 채운다. 둘 다 없으면 1층으로 두고 바닥 면적 120㎡ 미만 3.8m, 그 이상 5.2m로 한다 |
| 벽과 창 | 창 줄 수는 대장 층수. 철골 구조는 금속판 벽 | 벽 색과 무늬, 창 모양, 커튼·블라인드·얇은 커튼·시트지의 종류, 저녁 불빛, 물때와 얼룩의 위치. 커튼과 불 켜진 창의 자리는 건물과 벽마다 다르다. 밤에는 방의 48%, 유리벽은 방의 40%에 불이 켜진다. 전용 모형으로 그리는 건물은 종류의 기본 창, 외벽 자료의 창, 사진을 보고 적은 창 가운데 뒤의 것을 쓴다. 교회·절·한옥·궁궐 전각은 종류의 창을 지키고, 지하철 출입구와 주차장에는 방의 창이 없다([모형의 종류](../game-map/src/world-real/factory/models/landmark.js)). 불이 켜지는 비율은 전용 모형도 같다. 성당·교회·절, 한옥과 궁궐 전각, 박물관·미술관·기념관은 밤에 비므로 6%만 켠다([모형의 창](../game-map/src/world-real/factory/models/curtain.js)). 서울은 10층 아래 쌍창 건물을 쌍창·넓은 네 짝·위아래 두 단·낮은 창 넷으로 나눈다. 창 간격은 [창 종류의 간격](../game-map/src/world-real/factory/windows.json)에서 앞벽이 칸 수로 나누어떨어지는 데 필요한 만큼만 움직인다. 앞벽은 제작기가 창을 맞춘 벽이고, 그 값이 없으면 가장 긴 벽이다. 제작기 설정에 있는 1층 돌 마감, 아파트 발코니의 바닥판과 난간, 1층 위와 지붕 아래의 돌림띠를 그린다. 종류별 모형으로 선 백화점·마트·쇼핑몰도 외벽 자료의 창 종류로 창을 내고, 창 자료가 없는 창고형 매장만 창 없는 판벽으로 둔다. 벽 아래 기단은 설정의 높이(비탈에서 최대 3m)로 두른다. 1·2층 건물과 기단이 벽 높이의 3분의 1을 넘는 건물에서는 1층 창턱 아래까지만 둔다. 오르막 땅에 잘린 1층 창은 그 창만 기단 마감의 판으로 막고, 다 묻힌 창에는 아무것도 대지 않는다. 막거나 묻힌 창에는 창틀을 달지 않는다. 3층부터는 기단이 1층 창의 아래쪽을 덮을 수 있다. 그런 창의 창턱·창틀·띠창 문설주는 기단 윗면에서 시작하고, 남은 유리가 0.4m보다 낮으면 달지 않는다. 필로티로 들어 올린 벽에는 기단을 두르지 않는다. 이 벽은 둘째 층 바닥 아래 0.5m에서 끝나고 기둥은 그 밑에 서서, 같은 면에 겹치는 자리가 없다. 필로티의 기둥·안쪽 벽·현관은 딛는 자리의 땅까지 내려간다. 기둥은 1.2m 안에 하나만 서고 건물 윤곽 안에 든다. 주차칸의 차는 네 바퀴 자리의 땅 높이차가 0.2m 안일 때만 세운다 |
| 벽에 붙은 것 | 대장 용도·사용승인 연도·층수 | 칠한 창마다 창틀. 벽돌·긴 벽돌·회벽·줄눈 회벽에는 돌 창턱과 문틀(11~15cm 돌출)을 외벽 목록의 trim 색 그대로, 나머지 마감에는 유리 가장자리에 붙은 얇은 금속 틀(3.5~5cm 돌출)을 frame 색 그대로 단다. 어느 마감에 돌 테두리를 두를지는 표현 규칙이다. 건물마다 테두리가 있는지 적은 자료는 없다. 2000년 전에 지었거나 연도가 없는 5층 이하 건물의 창 35%에 차양, 그런 주택의 1·2층 창 3분의 2에 방범창(벽돌 벽이 그림에 칠한 칸은 빼고). 2000년부터 지은 3~6층 주택의 2층부터 창 4분의 1에 화분대 난간. 10층 이하 건물의 2층부터 창에 실외기(주택 22%, 그 밖 33%). 5층 이하 건물의 6m 넘는 벽 3분의 2에 선홈통. 띠창 건물은 층마다 유리 띠의 아래와 위에 붙여 창턱과 윗틀을 벽 길이만큼 달고, 칠한 창틀마다 알루미늄 문설주 셋을 단다(창턱 13cm·윗틀 7cm·문설주 6cm 돌출, 표현값). 벽 끝에 걸려 잘린 창은 보이는 폭만큼 줄인 창틀·방범창·난간·차양을 달고, 실외기는 한 대가 다 들어갈 때만 단다. 아파트 단지에는 창틀만 단다. 이웃 건물에 닿는 창은 그 지붕보다 1m 위부터 달고, 위층 상가 간판 자리에는 실외기와 차양을 달지 않는다. 가게 간판과 간판 띠, 돌출 간판에 걸리는 실외기는 옆 창과의 가운데를 넘지 않게 70cm 안에서 옆으로 옮긴다. 옆에 자리가 없으면 실외기가 없는 위층 창 밑으로 옮기고, 그런 창도 없으면 달지 않는다. 간판에 걸리는 차양과 난간은 달지 않는다 |
| 서울 저층 주택 | 건물통합정보의 외곽·용도·층수, 한옥·경사 지붕 분류 | [지붕 모양과 색](GRAPHICS-RENDERING-CANON.md), 옥상 설비와 창 안쪽은 표현값이다. 건물 수와 외곽은 유지한다. |
| 옥상 | 대장 층수·용도·사용승인 연도, 윤곽의 넓이, 제작기 설정의 입구 벽·승강기·태양광·정원 | 계단실은 2층부터 입구 반대쪽 모서리에 붙인다. 길이는 바닥 넓이의 제곱근에 맞춰 2.6~6.6m, 개수는 바닥 700·2,000·4,500㎡를 넘을 때마다 하나씩 는다. 6층부터는 승강기탑을 계단실 옆에 붙인다. 아파트 탑은 긴 벽 26m마다 승강기탑 하나를 넷까지 세운다. 물탱크는 2000년 전에 지은 4~12층 주택·상가·숙박·의료·교육·업무 건물에만 두고, 5층까지는 계단실 위에, 더 높으면 옆에 놓는다. 통의 재료를 적은 자료가 없어 강판색·노랑·파랑 가운데 건물 번호로 고르고, 강판색이 절반이다. 실외기는 계단실이 붙은 벽을 따라 한 줄로 서고, 바닥 150㎡ 아래는 한두 대, 넓으면 열 대까지다. 계단실·승강기탑·난간·갓돌은 그 건물의 벽 색을 쓴다. 가스 배관, 화분, 천막, 태양광 판, 안테나, 지붕의 얼룩과 녹은 표현값이다 |
| 1층과 간판 | 대장 용도. 상가정보의 상호와 입점 층 | 문의 위치, 유리 안쪽 방, 간판의 글꼴·색·크기·칸 위치, 간판이 깊은 라이트박스인지 얇은 판인지. 1층 칸마다 상가정보의 1층 상호를 차례로 하나씩 달고 같은 상호를 되풀이하지 않는다. 상가정보에 빠진 가게가 건물 설정의 간판에 적혀 있으면 정면의 빈 칸에 하나 단다. 빌딩·타워 같은 건물 이름과 이미 있는 상호는 이 자리에 쓰지 않는다. 상호가 없는 칸은 다섯에 둘을 셔터로 내리고, 상호가 있는 칸의 일곱에 하나는 셔터를 유리 위쪽까지 내린다. 위층 상호는 건물마다 셋까지 돌출 간판으로 단다. 사람 이름일 수 있는 상호는 쓰지 않는다. 문은 문 앞 땅의 높이차가 0.3m 안인 자리에 땅을 딛고 선다. 설정의 자리가 비탈이면 같은 벽에서 가까운 자리, 길 쪽 벽, 이웃에 막히지 않은 벽 순서로 옮기고, 맞는 자리가 없거나 지붕에 걸리면 문을 내지 않는다. 가게 칸은 칸마다 제 앞의 땅에 서고, 한 칸 안에서 땅이 0.9m 넘게 기울면 벽으로 둔다. 필로티 건물에는 가게 정면을 달지 않는다. 벽 밑과 땅 사이는 둘레를 1m마다 재어 가장 낮은 땅까지 기초로 막는다 |
| 옛 건물과 성벽 | OpenStreetMap의 문화유산 표시, 산성 마을의 나무 구조 건물, 성벽 선 | 기와지붕, 문·기둥·지붕·벽의 높이, 여장 |
| 차도와 보도 | 광주시 도로면 `AD004`를 차도, `AE002`를 보도로 읽는다(코드 설명서 없이 폭·위치·횡단보도로 해석). OpenStreetMap 중심선. 광주대로는 도로경계선 네 행과 OSM `lanes=6` | 차로 수와 선 종류(폭으로 정함), 차선 폭, 중앙선 간격, 다리 위 보도 폭. 고가도로는 [고가도로와 다리](#고가도로와-다리)를 따른다 |
| 거리 시설 | 횡단보도, 과속방지턱, 주차장, 가로등, 보안등, 정류장, 신호등, 방호 울타리, 옹벽, 담장, 교통표지, 도로표지, 소화전, 배전함, 중앙분리대, 보의 위치 | 시설의 모양. 표지판은 기록의 종류(주의·규제·지시·도로안내)만 알 수 있어 글자와 숫자 없이 그린다. 도로안내표지는 초록 판과 테두리만 그린다 |
| 전봇대와 전선 | 점용시설 `JYP005`의 위치. 골목을 따라 25~35m마다 있어 전봇대로 읽는다 | 52m 안의 이웃 전봇대를 잇는 전선, 애자 |
| 다리 | 광주시 교량의 외곽·이름·길이·폭, 난간 높이 13곳, 경간 수 6곳 | 상판 높이, 난간 모양과 화분, 이름돌과 그 자리, 교대와 날개벽, 경간 수가 없는 8곳의 교각. 선린교의 난간 높이. 지월아치교의 아치는 확인하지 못해 그리지 않았다 |
| 서울 육교 | OA-21210 도보 링크의 평면 위치와 원본 ID | 묶음에서 이어진 가장 긴 길을 상판 중심선으로 쓴다. 상판 윗면은 중심선 아래 지면의 최고점보다 5.5m 높다. 폭 3m(지도에 없던 육교를 자료로 더한 것은 자료의 폭), 두께 0.8m의 상판에 1.2m 난간과 지름 0.6m 기둥을 세운다. 양 끝에서 폭 2.4m인 계단을 지면까지 잇고 가운데에 참을 둔다. |
| 서울 고가도로와 다리 | 중심선은 OpenStreetMap `bridge=yes`, 폭은 국토지리정보원 교량 면, 높이는 상판 위에서 잰 표고점 | 자료가 없는 자리의 높이와 폭, 교각의 자리와 모양, 거더와 방호벽의 모양, 차선. [고가도로와 다리](#고가도로와-다리) |
| 가로수와 숲 | 광주시 가로수 위치. 서울시 가로수의 수종 이름. ESA WorldCover 2021의 숲·잔디·포장 구분. 서울 비오톱유형도와 OpenStreetMap `leaf_type`([숲의 수종](#숲의-수종)). 광주시 하천구역 | 광주 가로수의 수종, 높이, 수종 여섯 가지의 모형과 활엽수 나눔, 숲 안 나무의 자리, 잔디 잎. 하천구역과 피복 풀밭의 풀 높이·색. 비닐하우스의 줄과 아파트 사이 나무 |
| 정류장 40곳 | 이름, 번호, 위치, 길의 방향, 보도의 폭 | 쉘터 두 가지, 의자, 도착 안내기와 노선 안내판의 그림(읽히지 않는 무늬), 화분, 자전거. 보도가 좁으면 기둥 표지만 세운다 |
| 공원 8곳 | 이름, 위치, 찍을 물건의 이름. 농구장은 외곽과 방향 | 파고라, 정자, 벤치, 미세먼지 안내판과 농구대의 모양, 나무와 바닥. 안내판에는 `미세먼지`만 쓴다 |
| 공공건물 정문 | 이름, 건물 외곽, 건축물대장의 용도·층수·구조·사용승인 연도. 터미널의 승차 마당. 우체국 간판의 형식 | 정문의 위치와 틀, 캐노피, 계단과 경사로, 벽의 재료와 창. 종류별 틀은 [정문의 형식](GRAPHICS-RENDERING-CANON.md#정문의-형식) |
| 마을회관과 복지회관 5곳 | 이름, 건물 외곽, 건축물대장의 층수·구조·사용승인 연도 | 정문의 위치, 현관, 외부 계단, 이름판과 이름돌의 모양, 평상, 확성기, 벽의 색 |
| 곤지암 바위 | 두 덩이로 갈라진 바위, 바위 틈의 향나무, 받침대와 낮은 울타리. [사진](https://commons.wikimedia.org/wiki/File:Gonjiam.jpg) | 크기와 안내석 |
| 곤지암역 1번 출구 | 출구의 위치, 표지판의 글자, 노란 기둥과 초록 유리. [사진](https://commons.wikimedia.org/wiki/File:Gonjiam_Station_Exit_1.jpg) | 크기, 기둥의 수, 위층의 유리 |
| 성문 4곳, 한남루, 청량당, 침괘정 | 외곽. 성문 네 곳의 홍예 높이와 너비는 [광주시 남한산성 안내](https://www.gjcity.go.kr/tour/contents.do?mId=0101010100). 벽돌 여장, 흰 마루, 현판 글자는 [남문](https://commons.wikimedia.org/wiki/File:Namhansanseong_South.jpg), [동문](https://commons.wikimedia.org/wiki/File:Namhansanseong_eastgate.jpg), [서문](https://commons.wikimedia.org/wiki/File:남한산성_서문_(2).jpg), [한남루](https://commons.wikimedia.org/wiki/File:한남루_(2).jpg) 사진. 침괘정의 높은 마루와 청록색 문은 [국가유산청 사진](https://www.heritage.go.kr/heri/cul/culSelectDetail.do?VdkVgwKey=21,00050000,31) | 돌의 크기, 문루의 칸과 높이, 깃발, 침괘정의 칸 수. 북문은 현판을 확인하지 못해 달지 않았다 |
| 현충탑, 청석공원, 태전 한아람공원 | 이름, 위치, 가까운 길 | 탑과 표지석의 모양 |
| 사람과 차 | — | 사람과 차의 수·모양·움직임, 세워 둔 차와 전조등. 실제 교통량이 아니다. 촬영 지점의 사람 수는 아침 70%, 노을 60%, 밤 30%로 줄고 적어도 한 명 남는다 |
| 먼 땅 | 조각의 고도 격자, 조각 밖은 Copernicus GLO-30. ESA WorldCover 2021의 피복 구분. 조각의 물·잔디밭·도로면·주차장·건물 외곽과 높이 | 피복과 지물마다의 색, 숲의 덩어리 무늬, 높은 건물 둘레의 그늘, 그림을 받는 지면의 밝기(0.62배). 건물마다 외곽을 감싸는 가장 작은 직사각형 상자와 벽·지붕 색 |
| 빛 | 지도의 시각에서 계산한 해의 높이로 아침·한낮·노을·밤을 고른다. [기본 시각](LIGHTING-EFFECTS-CANON.md#타임랩스)을 쓴다 | 시각마다의 빛 색, 하늘, 안개 |

### 하천의 벽

서울의 개울 옹벽은 물가 4m 안에서 30도 안으로 나란히 지나는 옹벽(수치지도·국가 자료·OpenStreetMap)이나 제방·호안 기록이 있는 구간과 촬영하는 다리 옆에만 세우고, 물 면 안에 완전히 들어간 옹벽·담장(4m 조각마다, 물가 선에서 30cm 넘게 안쪽)은 그리지 않는다. 물가 선에 걸친 벽과 차도 가운데의 분리벽은 남긴다. 광주시의 개울 옹벽은 그대로다. [판정](../game-map/src/mapped/water-walls.js) · [시험](../game-map/src/water-walls.test.js)

서울의 제방·호안 기록에는 돌을 물가 6m 안에만 놓는다. 안양천 둔치를 물 면에서 뺀 뒤 둔치 위의 둑 선에 깔린 돌이 흰 줄 여러 개로 보였다(조각 -22_4의 6,432개 자리 가운데 4,798개가 물에서 6m 밖). 광주시는 그대로다. [판정](../game-map/src/mapped/water-walls.js) · [시험](../game-map/src/water-walls.test.js)

벽을 세우지 않는 자리에서 수면이 벽 높이 2.1m만큼 낮으면 차도 사이 도랑에 2~3m 흙 절벽이 드러났다. 서울의 개울은 옹벽·제방 기록이 7m 안이거나 촬영하는 다리 옆 60m 안이면 2.1m, 기록이 22m 밖이면 둑 깊이 0.7m만큼 낮게 흐르고, 그 사이는 거리에 따라 잇는다. [수면](../game-map/src/mapped/water-level.js) · [시험](../game-map/src/water-walls.test.js)

### 한강 물가

한강 물 면은 서울시 하천 윤곽(`streams/water/434`)에서 OpenStreetMap이 땅으로 적은 곳을 뺀 것이다. 서울시 윤곽은 강둑 안쪽 전체라서 한강공원, 밤섬, 노들섬, 선유도가 물로 덮여 있었다. 조각을 만들 때 이를 바로잡는 OpenStreetMap 한강 관계(152336, 3769500)는 받은 범위에서 선이 빠져 통째로 버려졌다. 2026-12-25에 [도구](../game-map/tools/geography/han_banks.py)로 조각 79개를 고쳐 땅 74곳 348.1ha를 드러냈다. 한강은 3,804.8ha에서 3,456.8ha가 됐다.

- **물가.** OpenStreetMap의 물가 선을 따른다. 폭 6m가 안 되는 띠와 500㎡보다 작은 덩어리는 물로 둔다. 위성 피복(ESA WorldCover 2021)의 절반 넘게 물인 덩어리도 물로 둔다(15곳 7.2ha, 가장 큰 곳 1.9ha).
- **되살린 것.** 드러난 땅에 실측 노면 252개, 녹지 168개, 찻길 15.7km, 보행로와 자전거길 56.8km를 새 항목으로 더했다. 원래 있던 항목과 땅 높이, 한강 수면 높이, 다리 상판은 그대로다.
- **전차의 길.** 되살린 길은 id에 `~bank:`가 붙는다. 지도에는 그리고 [전차 도로망](BATTLE-CANON.md#목적지와-경유지)에는 넣지 않는다. 넣으면 한남대교 북단의 연결이 바뀌어 긴 길의 강남→이태원이 454m 늘어난다. [시험](../game-map/src/battle-argos-navigation.test.js)
- **버린 관계.** 조각을 만드는 도구는 선이 빠져 버린 관계의 이름과 빠진 선 수를 출력한다. 물가가 한 조각에서 400m 이상인 물 관계를 버리게 되면 만들기를 멈춘다. 다른 도구가 고친 관계는 [도시 목록](../game-map/geodata/cities.json)의 `patchedWater`에 관계 번호와 도구 이름을 적는다.
- **조각 경계의 물.** 물색은 물가까지의 거리로, 물결의 결은 가까운 물길 선의 방향으로 정한다. 경계 양쪽이 같은 값을 내도록 [도구](../game-map/tools/geography/river_edges.py)가 옆 조각의 한강 물가(40m 안)와 물길 선(250m 안)을 조각의 `edge` 층에 적는다. 2026-12-27에 한강 조각 95개의 맞닿은 변 126곳을 쟀다. 적기 전에는 경계의 점 3,370개 가운데 1,514개에서 흐름이 10도 넘게, 464개에서 물가 거리가 3m 넘게 달랐다. 적은 뒤에는 79개와 0개다.
- **잘린 상판.** 조각은 변 밖 160m까지만 상판을 담는다. 원효대교(`bridges/306`, `bridges/503`)는 그 밖으로 14m가 더 나가 남쪽 끝 171㎡가 비어 있었다. [도구](../game-map/tools/geography/whole_decks.py)로 공식 윤곽 끝까지 늘렸다. 번호와 높이는 그대로다.
- **다시 만들기.** 한강 조각을 새로 만들었으면 `han_banks.py <서울을 담은 .osm.pbf> <수치지도 폴더>`와 `river_edges.py`를 차례로 돌린다. 이어서 [먼 한강](../game-map/tools/build-han-distance.mjs)과 [먼 땅 그림](../game-map/tools/geography/build_far_ground.py)(`--dry-only`), 다리 목록, 빠진 포장, 도로망을 차례로 다시 만든다. 다리 목록부터 도로망까지는 `viaducts.py --all`, `bridge-decks.mjs <서울을 담은 .osm.pbf>`, `pier-spots.mjs`, `road_paving.py`, `battle-navigation.mjs`, `battle-starts.mjs`, `battle-argos-legs.mjs` 순서로 돌리고, 끝에 `deck-roads.mjs`를 돌린 다음 `build-seoul-boxes.mjs --check`로 먼 건물 상자를 확인한다. 2026-12-25에는 `seoul-261211.osm.pbf`로 만들었다. 한강 땅이 바뀐 조각과 그 이웃의 고가 파일 40개가 달라졌고, 세 작전 길을 전차로 달려 1.5m 넘게 떨어지는 곳과 막히는 곳이 없음을 확인했다.

### 안양천 물가

안양천 물 면(`streams/water/366`, [15165046](https://www.data.go.kr/data/15165046/fileData.do))도 제방 안쪽 전체라 둔치와 야구장 건물(`ngii/B0010000000RCT3FQ`, `RCWV7D`, `RCWV8E`)이 물에 있었다. 저수로는 OpenStreetMap 물 면(relation 4482990)과 수치지도 실폭 물(`N3A_E0032111`)이 가른다. 2026-12-26에 `han_banks.py <서울을 담은 .osm.pbf> <수치지도 폴더> --river streams/water/366`으로 윤곽 234.0ha에서 땅 31덩어리 126.2ha를 드러냈다. 위성 피복의 절반 넘게 물인 덩어리 1곳(0.1ha)은 물로 둔다. 물가의 폭 기준, 되살리는 항목, 전차 도로망에서 빼는 규칙은 [한강 물가](#한강-물가)와 같고, 되살린 id는 `~bank:366-`이다. 강에서 떨어진 물은 못으로 나누지 않는다. 안양천 조각을 새로 만들었으면 이 명령을 다시 돌린다.

### 탄천 물가

탄천 물 면(`streams/water/401`, [15165046](https://www.data.go.kr/data/15165046/fileData.do))도 제방 안쪽 전체였다. 넓은 물의 수면은 제 물가 땅에서 재므로 둑마루 높이(14~15m)를 따랐고, 10m인 바닥보다 여섯 조각에서 3.7~5.8m 높이 떠 있었다. 2026-12-27에 `han_banks.py <서울을 담은 .osm.pbf> <수치지도 폴더> --river streams/water/401`로 윤곽 171.1ha에서 땅 25덩어리 106.8ha를 드러냈다(조각 13개). 저수로는 OpenStreetMap 물 면과 수치지도 실폭 물(`N3A_E0032111`)이 가르고, 위성 피복의 절반 넘게 물인 덩어리 2곳(0.6ha)은 물로 둔다. 되살린 실측 노면 133개, 찻길 1.4km, 보행로와 자전거길 13.5km의 id에는 `~bank:401-`이 붙고 [전차 도로망](BATTLE-CANON.md#목적지와-경유지)에는 넣지 않는다. 물가의 폭 기준은 [한강 물가](#한강-물가)와 같다. 탄천 조각을 새로 만들었으면 이 명령을 다시 돌린다. [시험](../game-map/src/tancheon-water.test.js)

### 맞닿은 물 면

하천 면(15165046), 수치지도의 하천경계·실폭 물·못, OpenStreetMap 물은 같은 물을 0.4~3m 띄워 담고, 지도는 물 면의 가장자리마다 물가를 그려 물 한가운데에 흙 띠와 벽이 섰다. [도구](../game-map/tools/geography/join_water.py)가 3.4m보다 좁은 틈을 메우고, 둘레의 40% 넘게 수면 높이를 셈하는 방식(`role`)이 같은 더 큰 물에 붙은 면을 그 물에 넣고(수면 표의 호수는 넣지 않는다), 맞닿은 면이 같은 꼭짓점을 쓰게 한다. 길, 노면, 건물이 놓인 틈은 메우지 않는다. 섬, 둔치, 수중보 선, 중심선에서 만든 5m 개울은 바꾸지 않는다. 광주시 조각은 고치지 않는다.

`join_water.py [--only=조각,…] [--dry] [--list 조각.json]`. 서울 물 면을 새로 만들었거나 `han_banks.py`를 돌린 뒤에 다시 돌리고, 이어서 `lake-levels.mjs`를 돌린다. 다시 돌리면 실금 279㎡ 때문에 조각 529개가 새 파일이 되므로 물 면이 바뀐 조각만 `--only`로 준다.

- **수면이 다른 두 물.** 서울에는 맞닿은 두 물의 수면이 0.1m 넘게 다른 변이 1,472개, 30.7km 있다(1m 넘는 것 7.2km). 물가 선은 두 물이 함께 쓰는 변을 지우므로 [지도](../game-map/src/mapped/water-falls.js)가 이 변을 따로 찾아 높은 물의 끝을 낮은 수면 0.3m 밑까지 물 면으로 막는다. 단이 1m를 넘으면 [젖은 물가](../game-map/src/world-real/bank-join.js)의 둑을 함께 세운다. 둑이 바깥으로 꺾이는 모서리는 비탈로 메우고, 둑이 끝나는 자리는 옆면을 막는다. 광주시 조각에는 이런 변이 하나 있고 단이 1m보다 낮다.
- **기울어 내려가는 하구.** 도림천 어귀의 OpenStreetMap 물 면(way 314992659, 조각 -23_7)은 이름이 없어 호수 높이 9.39m를 받아, 안양천(`streams/water/366`, 4.80m)보다 4.59m 높이 떠 있었다. [하구 표](../game-map/src/mapped/water-mouths.json)에 적은 면은 만나는 강의 물가에서 그 강의 수면이고, 120m 떨어진 자리부터 제 높이가 되도록 거리에 비례해 올라간다. [지도](../game-map/src/mapped/water-level.js) · [시험](../game-map/src/water-mouths.test.js)
- **조각 변의 물가.** 조각은 제 변을 따라 정확히 잘린다. 물의 변이 조각 변 0.5m 안에 있을 때만 잘린 자리로 보고, 나머지는 물가로 그린다. 조각 이전의 구역은 원자료의 경위도를 따라 비스듬히 잘려 7m를 그대로 쓴다. 7m를 조각에도 쓰던 때는 서울 35.1km, 광주시 9.9km의 물가에 둑이 없었다. [시험](../game-map/src/water-falls.test.js)
- **조각 변의 수면표.** 개울과 넓은 물은 제 조각의 땅과 벽 기록만 보고 수면을 정하므로 조각이 바뀌는 자리에서 높이가 어긋난다(삼성동 개천 `streams/water/3870`은 조각 -18_10에서 넓은 물, -17_10과 -18_11에서 개울이라 0.51m와 1.36m). [도구](../game-map/tools/geography/water-seams.mjs)가 이웃한 두 조각을 함께 열어 변의 2m마다 높이 하나를 [표](../game-map/src/mapped/water-seams.json)에 적고, 지도는 변에서 그 높이가 되게 한다. 한쪽이 강·한강·호수면 그 수면이고, 아니면 두 조각의 수면 가운데 낮은 쪽이다. 개울이 넓은 물을 만나면 개울이 제 땅보다 0.2m 낮은 데까지 올라간다. 넓은 물은 120m, 개울은 차이에 따라 22~60m 안쪽에서 제 높이로 돌아간다. 변을 건너는 물 1,841곳 100.8km 가운데 0.05m 넘게 어긋난 곳이 510곳 8.6km에서 18곳 0.2km로 줄었다. 물 면이나 땅을 다시 만들면 `lake-levels.mjs` 다음에 돌리고 `--check`로 맞춰 본다. 광주시 조각은 이 표를 읽지 않는다. [지도](../game-map/src/mapped/water-level.js) · [시험](../game-map/src/water-seams.test.js)
- **조각 변에서 끝나는 둑.** 광주시 조각과 수면표로도 맞지 않는 짧은 변에서는 같은 물이 이웃한 두 조각에서 다른 수면을 가진다. 두 둑의 단면 사이로 하늘이 비치지 않게, 조각 변에서 끝나는 둑은 단면을 물가 3m 밑까지 벽으로 막는다. [젖은 물가](../game-map/src/world-real/bank-join.js) · [시험](../game-map/src/water-falls.test.js)
- **개울과 넓은 물의 면.** 수면은 면의 꼭짓점마다 잰다. 물가 선 모서리의 높이를 이어 놓던 때는 골짜기를 건너는 큰 삼각형이 땅 위로 53m(-19_14), 36m(-14_-10)까지 떴다. 조각을 건너 이어지는 강과 한강만 모서리를 잇는다. 단과 조각 변의 물 커튼은 8m 이하로 나눠 같은 수면을 따른다. [물 면](../game-map/src/world-real/water-mesh.js) · [시험](../game-map/src/water-falls.test.js)
- **조각 변의 강 높이.** 조각을 건너 이어지는 강은 조각 변의 높이를 변의 두 끝과 가운데를 이은 선에 맞춘다. 섞은 수면이 변의 가운데에서 꺾이기 때문이다. 두 끝만 이으면 강이 지나지 않는 모서리의 높이가 섞여, 중랑천 조각 -5_-4의 북쪽 변이 4.6m 떴다. 한강은 잠실 수중보의 경사(동향 208,200~208,440m)가 조각 안에 있어 변을 120m마다 나눈 점을 잇는다. [물 면](../game-map/src/world-real/water-mesh.js) · [시험](../game-map/src/river-field.test.js)
- **조각 변의 강 커튼.** 조각을 건너 이어지는 강도 조각 변에서 물 커튼을 내린다. 퇴촌(광주 37.46479,127.29920) 남쪽 조각 변에서 북쪽 조각(16_10)의 넓은 물은 23.75m, 남쪽 조각(16_11)의 강은 24.5m여서 0.75m 틈이 가는 흰 선으로 보였다. [물 면](../game-map/src/world-real/water-mesh.js) · [시험](../game-map/src/water-falls.test.js)

### 다리 밑의 물

노량대교(`bridges/528:0`)는 한강 남쪽 물 위를 따라가는 고가도로인데, 서울시 하천 윤곽이 그 밑을 비워 두어 물 대신 맨땅이 보였다. [도구](../game-map/tools/geography/water_under_decks.py)가 OpenStreetMap 한강 관계(152336)의 물이면서 조각의 물 면에 없고 그 절반 넘게 상판 밑인 덩어리를 한강 면에 더한다. `water_under_decks.py <서울을 담은 .osm.pbf> [--dry]`로 돌리고, 한강 조각을 새로 만들었으면 `han_banks.py` 다음에 돌린다.

도림천은 OpenStreetMap 물 면이 둔치의 보행로와 자전거길까지 덮어 그 밑이 빈 물로 세어졌다. 수치지도에는 그 자리에 실폭 물(`N3A_E0032111`)과 하천 면(`N3A_E0010001`)이 없고 실측 보도가 있어 물을 더하지 않는다.

### 고가도로와 다리

[만드는 도구](../game-map/tools/geography/viaducts.py)가 서울 조각의 고가도로와 다리를 [조각별 파일](../game-map/src/world-real/viaducts/)로 쓰고, 서울 지도는 첫 화면을 준비할 때 [고가도로와 다리 자료](../game-map/src/world-real/viaduct-files.js)를 한 번에 읽는다. 조각을 열 때 해당 조각의 [상판과 교각](../game-map/src/world-real/viaducts.js)을 세운다. 조각의 층 파일과 해시는 바뀌지 않는다. 새 구역은 `viaducts.py --zone <구역>`이고 [자동 제작기](../game-map/tools/factory/README.md)의 '고가도로와 다리' 단계에서 같은 명령이 돈다. 지도에 있는 조각을 모두 다시 만들 때는 `viaducts.py --all`이다.

항목마다 앞 자료에 값이 없으면 다음 자료로 내려가고, 다리마다 어느 자료에서 왔는지 장부(`seoul/factory/run/viaducts/<구역>.json`)에 적는다.

| 항목 | 자료의 차례 |
| --- | --- |
| 선과 윤곽 | 서울시 교량 상판 OA-11674 → 국토지리정보원 교량 면 A0070000 → OpenStreetMap `bridge` → 수치지도 도로면 A0010000 가운데 물 위를 지나는 부분 |
| 폭 | 교량 면에서 중심선에 수직으로 잰 폭 → OpenStreetMap `width` → 차로 수 × 3.5m + 길어깨 3m |
| 높이 | 상판 위에서 잰 표고점(수치지도 F0020000, 국가기본도) → 전국교량표준데이터의 교량높이 → 같은 노선의 표고점 → OpenStreetMap `layer` 1은 7.5m, 2는 14m, 3은 16m |

- 길 사이의 높이는 표고점을 지나도록 잇고 종단경사를 6% 아래로 둔다. 다리가 아닌 길과 만나는 끝은 지면까지 내려온다. 물 위의 지면은 양쪽 둑의 높이다.
- 30m 위성 표면 높이(Copernicus)는 쓰지 않는다. 표고점이 있는 길 110구간에서 위성 값의 평균 오차는 layer 1에서 6.1m, 2에서 9.6m로 기준값의 오차 4.1m, 4.7m보다 크다.
- 교각은 32m 간격이고 건물과 차도를 피해 8m까지 자리를 옮긴다. 상행과 하행이 맞붙으면 교각 하나가 함께 받친다. 너비 24m를 넘는 상판은 기둥 둘로 받친다.
- 서울시 상판이 OpenStreetMap의 다리 길보다 20m 넘게 일찍 끝나고 그 끝이 땅보다 1.2m 넘게 높으면 남은 구간을 상판 높이에서 고가로 잇는다. 2026-12-25에 길 48개, 52구간을 이었다. 천호대교·한남대교·노량대교의 길 6개는 진입로가 상판 끝에서 땅까지 내려오므로 잇지 않는다. 이은 길은 고가가 덮은 외곽과 중심선만 땅에서 빼고, 나머지는 조각별 파일의 `trim`에 적어 그대로 칠한다.
- 고가가 된 길은 지면에 칠하지 않는다. 상판에 닿는 전봇대·나무와 밑의 길에 선 가로등은 그리지 않는다. 고가와 다리 모두 같다. 고가와 다리 위의 가로등은 그 상판 높이에 세운다.
- 조각을 열 때 고가도로, 터널, 다리의 순서로 자료를 고친다. 페이지와 평면도 작업 스레드가 같은 순서로 부른다. 다리는 [정리 도구](../game-map/tools/geography/bridge-decks.mjs)가 쓴 [조각별 목록](../game-map/src/world-real/bridges.json)을 따른다. 여러 자료에 겹쳐 적혔거나 땅에 묻힌 상판을 빼고, 이웃 조각끼리 다르게 적힌 상판 높이를 하나로 맞춘다. OpenStreetMap 도로망에서 다리로 이어지는 길에만 진입로를 놓는다. 부술 수 없는 큰 다리는 상판이 도로망의 다리 길보다 먼저 끝나면 상판이 끝난 자리에서 내린다. 큰 다리의 상판 위를 20m 넘게 지나 옆으로 갈라지는 길에도 진입로를 놓는다. 나머지 다리는 고가가 이어받지 않은 끝에만 둑을 쌓고, 둑이 곁이나 밑의 차도를 1.5m 넘게 막으면 폭을 반폭 2m까지 좁힌다. 그래도 막으면 쌓지 않는다. 서울시 상판의 끝에서 1.2m 넘는 턱은 98곳에서 83곳으로, 2.5m 넘는 턱은 53곳에서 42곳으로 줄었다(2026-12-25). 같은 날 고가 끝을 늘리고 옆 갈래에 진입로를 놓은 뒤, 길을 따라 상판 끝을 지날 때 1.2m 넘게 어긋난 자리는 95곳에서 77곳으로, 전차가 떨어지는 자리는 35곳에서 32곳으로 줄었다. 경계에 걸친 진입로는 닿는 조각에 모두 적는다. [적용](../game-map/src/mapped/bridge-grade.js)
- 부술 수 없는 큰 다리 밑을 간선도로가 지나면 차도에서 상판 윗면까지 10m를 둔다. 전차 높이 8.9m와 상판 두께 0.82m를 더한 값이다(2026-12-23 사용자 지시: 한강 큰 다리를 높인다). 도로 다리는 7.5m까지 올리고, 이어진 상판을 함께 올리며, 이어진 고가는 150m에 걸쳐 원래 높이로 내린다. 이어진 땅이 상판보다 4m 넘게 높은 큰 다리(월드컵대교, 원본 10.2m)는 그 땅의 높이로 맞추고, 상판에 맞춰 내려와 있던 고가도 함께 올린다. 철교, 위로 고가가 지나는 한강대교, 짧은 서울교처럼 올리지 못하는 다리는 밑의 간선도로를 10% 아래의 경사로 낮춘다. 낮춘 땅은 옆으로 30m 안에서 원래 높이로 돌아온다. [올리기와 낮추기](../game-map/tools/geography/lift-decks.mjs)
- 상판을 뚫고 솟은 땅은 상판 밑 1.3m까지 낮춘다. 등고선만으로 이은 땅은 물길 위와 입체교차 옆에서 부풀어 상판과 그 위의 전차를 덮는다. 상판의 양 끝 6m는 이어진 길을 위해 그대로 둔다. 곁의 차도가 0.4m 넘게 함께 꺼지면 0.7m, 0.3m로 얕게 낮추고, 그래도 꺼지면 그대로 둔다(2026-12-24에 상판 51개 가운데 29개를 낮췄다. 땅이 면적의 5분의 1 넘게 덮은 상판은 50개에서 35개가 됐다. 2026-12-25부터 육교와 입체교차도 함께 보아 97개 가운데 55개를 낮춘다). 낮추지 못해 땅이 상판을 덮은 자리는 상판의 길을 [땅 위 차도로 잇는다](#포장이-빠진-도로). [낮추기](../game-map/tools/geography/lift-decks.mjs)
- 지나가는 차와 미션 안내선은 길 전체에서 가장 덜 튀는 면을 따른다. 상판 밑을 지나면 땅에, 건너면 상판에 놓인다. 땅에서 2.8m 안에 있는 상판은 길 자체로 본다. 상판 두께 0.82m와 차 높이 1.9m를 더한 값이다. [길 높이](../game-map/src/mapped/road-height.js) · [시험](../game-map/src/drives.test.js) 차 길은 넓은 도로와 그 도로의 다리, 공공 자료의 상판만 잇는다. OpenStreetMap에 보행로·자전거길·계단·산길로 적힌 다리는 잇지 않는다. 폭이 2.2m인 보행 다리에 차 길을 이으면, 가운데 선에서 오른쪽으로 1.8m 비켜 달리는 차가 상판을 벗어나 강 위에 놓인다. 상판 끝이 길보다 높아 다리 밑의 물 위를 5m 넘게 지나는 길에는 차를 세우지 않는다. [차 길](../game-map/src/mapped/drives.js)
- 작전 길과 적의 길은 길목마다 바닥을 적는다. 바닥은 땅이거나 상판이고, 상판이면 그 높이다. 한 도로의 점과 두 도로가 함께 쓰는 점은 높이가 달라도 잇는다. 가까워서 잇는 자리(끝과 끝, 길 옆에 닿는 끝, 끊긴 구역)는 두 점 사이의 바닥이 1.5m 넘는 턱이나 4m 넘는 틈 없이 이어질 때만 잇는다. 높이를 보지 않으면 한남대교 상판의 길이 그 밑 강변도로와 이어져, 전차가 상판에서 12.9m 떨어진다. 차도 선이 없는 구간이 60m 넘게 이어지는 상판에는 가운데 선을 따라 길을 놓는다. 전투 화면은 상판 밑과 둘레 22m의 땅 높이를 6m 칸으로 재어 작업 스레드에 넘긴다. [바닥](../game-map/src/mapped/way-floors.js) · [길 잇기](../game-map/src/mapped/walking-route.js) · [시험](../game-map/src/way-floors.test.js)
- 다리 끝의 벽은 길이 상판과 2.5m 안의 높이로 만나는 자리에만 세운다. 상판 밑을 지나는 길에는 세우지 않는다. 높이 뜬 선로는 상판, 차도, 큰 강을 건너 내려오는 구간에서 둑 대신 2.6m 높이의 옆판과 기둥으로 그린다. [벽](../game-map/src/world-real/bridge-supports.js) · [선로](../game-map/src/world-real/street-rails.js)
- 올린 상판 밑의 고가 교각은 상판 바닥까지 올린다. 차도에 서거나 아래층 상판을 뚫는 고가 교각은 고가를 따라 16m까지, 옆으로는 머리보 안에서 옮긴다. 너비 24m를 넘는 상판의 두 기둥은 자리가 없으면 상판 가운데 쪽 기둥 하나로 세운다. 그래도 없으면 두 방향 차도의 중심선에서 5.5m 넘게 떨어진 자리를 중앙 분리대로 보고 세우고, 마지막으로 앞뒤 교각 사이가 72m 안이면 뺀다. 물을 건너는 다리의 교각 줄이 상판을 가로지르는 차도에 걸리면 상판을 따라 9m까지 옮기고, 자리가 없으면 그 차도의 기둥을 뺀다(2026-12-24에 올린 교각 233개, 옮긴 고가 교각 469개, 뺀 교각 37개, 차도에 선 고가 교각 470개 → 242개, 가로지르는 차도의 지상 교각 66개 → 0개). [고가 교각](../game-map/tools/geography/pier-spots.mjs)은 다리 정리 도구 다음에 돌린다 · [지상 교각](../game-map/src/world-real/bridge-supports.js)
- 이어진 길은 끝 높이를 맞춘다. 네모난 고가 끝이 비스듬한 상판과 만나 쐐기 꼴 틈이 남으면 두 모서리가 상판에 들 때까지 고가를 14m 안에서 늘리고, 늘린 자리는 상판보다 5cm 낮게 둔다(51곳). 고가를 만들 때 끝을 붙인 상판의 높이가 다리 정리에서 바뀌면 고가 끝과 이어진 고가를 그 상판 높이로 올리거나(20m까지) 내린다(12m까지). 고가 끝에 땅 위 길이 이어지면 그 길에 반폭 밖 0.6m에서 끝나는 좁은 둑(`banks`)을 쌓는다. 둑이 가로지르는 차도나 옆 차도를 1.5m 넘게 막는 자리는 둑의 폭을 2m까지 줄이고, 그래도 막으면 쌓지 않는다. 60cm 안에서 바닥이 25cm 넘게 꺾이는 둑과 접속교의 옆면에는 경계석과 길바닥 표시를 놓지 않는다. 둑의 비탈은 1.5m 격자보다 좁아 땅 메시에 톱니로 남는다(133곳 가운데 130곳, 2026-12-28). 외곽이 기록된 접속교는 둑 대신 외곽을 따라 올린다.
- OpenStreetMap에 다리 길로 이어지는데 두 상판 사이가 비었거나 높이가 어긋난 곳은 짧은 상판으로 잇는다. 끊긴 자리부터 다리 길로 50m 안에 다른 상판(또는 다리가 끝나는 땅)이 있고, 두 높이를 잇는 경사가 8% 아래일 때만 잇는다. 선은 OpenStreetMap, 높이는 양 끝 상판, 폭은 OpenStreetMap `width` 또는 차로 수 × 3.5m + 길어깨 3m다. [목록](../game-map/tools/geography/deck-links.json)에 있는 곳만 잇는다. 50m 안에 근거가 없는 자리는 잇지 않는다. 양화대교가 선유도를 지나는 자리는 두 방향(길 931397914, 931397913)을 모두 잇는다. 이음이 닿는 상판 끝이 비스듬히 잘렸으면 작전 길의 상판 가운데 선은 뾰족한 모서리까지 가지 않고 폭이 보통 단면의 절반이 되는 곳에서 끝난다. 상판 폭의 두 배보다 길게 좁은 쪽은 모서리가 아니라 갈라진 상판이므로 끝까지 잇는다(월드컵대교 북쪽). 상판 한쪽 끝에 이음이 둘 이상 나란히 붙으면 이음마다 상판 안쪽 22m의 가운데 선에서 갈라져 들어간다. 선 하나만 두면 다른 이음으로 가는 전차가 두 이음 사이의 빈 틈을 건넌다. 상판 도중에 끝나는 차도는 향하던 쪽 22m 앞에서 같은 높이의 가운데 선에 잇는다. 잇지 않으면 전차가 상판의 먼 끝까지 갔다가 되돌아온다. 두 점 사이에 바닥이 4m 넘게 비면 잇지 않는다. 이으면 거리가 바뀌는 성동교(길 392606190)는 뺐다. [만드는 도구](../game-map/tools/geography/deck-links.mjs) · [끊긴 끝 세기](../verification/bridge-truth/ends.mjs) · [목록 만들기](../verification/bridge-truth/links.py) · [시험](../game-map/src/deck-links.test.js)
- **50m가 넘는 이음.** 오르내리는 접속교가 한 높이의 면으로 적혔거나 면이 빠진 곳은 양 끝의 높이, 다리 길, 밑을 지나는 도로를 하나씩 대조해 긴 이음 다섯으로 잇는다. 점마다 높이를 적고 경사는 8% 아래다. 양 끝 10m와 연결로가 갈라지는 자리 말고는 난간을 세우고, 교각은 차도를 피해 32m 간격으로 세운다. 같은 자리를 한 높이로 적은 면은 그리지 않는다. [긴 이음](../verification/bridge-truth/long-links.py) · [대조해 고친 상판](../game-map/tools/geography/deck-fixes.mjs)
  - 양화대교 남쪽: 서울시 상판 180(23.15m)이 노들로 앞에서 끝나고, 그다음 접속교 522는 땅과 같은 15.08m로 적혀 있었다. 두 방향의 다리 길(270338459, 270344239) 가운데로 폭 34m, 길이 323m를 잇는다. 노들로 두 줄을 지나 100m까지 23.15m를 지키고 4.4%로 내려와 땅(13.95m)에 닿는다. 노들로는 상판 밑 10m가 되게 13.15m로 낮춘다. 이름이 같은 한강 다리라 부서지지 않는다.
  - 올림픽대교 남쪽: 상판 59(20.08m)와 강동대로 고가(22.92m) 사이를 두 방향으로 잇는다(길 85983767, 85983771, 각 174m). 위로 지나는 연결 고가(26.2m)를 지난 뒤에 오른다.
  - 복정 나들목: 40.66m와 42.13m의 고가에서 땅(25.1m)까지 내려오는 두 길(908687237, 1313783494)을 잇는다. 한 높이(29.7m)로 적힌 면 A0070000-1545는 그리지 않는다.
  - 두 번 적힌 다리: 양평교와 이화교는 이웃한 두 조각에 번호를 달리해 한 번씩 적혀, 조각 경계에서 바닥이 4.2m와 1.7m 어긋났다. 넓게 적힌 쪽만 그린다. 양평교의 A0070000-221(9.39m)은 둑(12.3m)보다 낮아 서울시 상판 329의 13.62m로 맞춘다.
  - 양평교의 서쪽 끝: A0070000-221은 본교(10,421㎡)에 땅까지 내려가는 두 접속교(1,967㎡)를 붙여 한 높이로 적었다. 본교에 맞춰 13.62m로 올리자 접속교가 땅(10.0m) 위에 떠서, 밑의 유턴 길에서 상판 밑면까지 1.8m만 남았다. 서울시 상판 329와 국가기본도 교량 면(TRN0600000008SJ1X)은 둘 다 본교에서 끝난다. [도구](../game-map/tools/geography/cut_approaches.py)로 서울시 상판의 끝 변에서 잘라 본교만 남기고, 목동서로(길 219812223)와 양평로(길 1432508676, 276211453)는 상판 끝에서 땅까지 내려간다. 조각 -22_2를 새로 만들었으면 `cut_approaches.py <TL_SPOT_BRIDGE.zip> <N3A_A0070000.zip>`을 다시 돌린 다음 다리 목록을 만든다.
  - 양평교 서쪽 접속교의 옆: 떼어 낸 접속교의 [외곽](../game-map/tools/geography/approach-faces.json)을 연속수치지도 교량 면에서 그대로 꺼내, 외곽 전체를 길의 높이로 올린다(`arms`). 차로 폭(반폭 5.75m, 4.1m)의 좁은 둑으로 놓았을 때는 그보다 넓은 차도의 가장자리가 땅으로 꺼졌다. 두 갈래 사이의 홈(36㎡)은 도로면 A0010000이 이어진 차도라 함께 올린다. 옆은 비탈이 아니라 옹벽이다. 외곽을 서쪽으로 이은 두 선에 수치지도의 옹벽 30094와 30095(높이 2.5m)가 0.3m와 0.5m 안에서 겹친다. 땅 메시는 1.5m 격자라 급한 비탈을 톱니로 그리므로 [외곽에서 잘라](../game-map/src/world-real/terrain-rims.js) 위와 아래를 따로 만들고, 그 사이를 [옹벽](../game-map/src/world-real/bridge-supports.js)으로 막는다. [시험](../game-map/src/approach-sides.test.js)
  - 높이만 고친 것: 탄천1교 A0070000-703은 14.83m로 적혔으나 양쪽 상판 184와 다리 끝의 땅에 맞춰 17.86m다. 월드컵대교 북쪽 연결로, 고덕토평대교 남쪽, 올림픽대교 남쪽 연결로의 고가 끝은 상판까지 몇 m를 남기고 끝나 상판 높이로 올린다.
- 30m가 넘고 땅에서 떠 있는데 교각 자료가 없는 다리는 22m 간격으로 교각을 세운다. 차도와 보행로를 피해 9m까지 자리를 옮기고, 자리가 없으면 그 줄은 세우지 않는다. [교각](../game-map/src/world-real/bridge-supports.js)
- 물을 건너는 폭 8m, 길이 260m가 넘는 상판은 외곽을 여러 점으로 적어 한 변이 다리의 한 토막이다. 난간은 30도 안에서 이어지는 변을 한 줄로 보고 줄마다 세운다. 상판 폭의 1.5배보다 짧은 줄과, 같은 높이의 상판·고가·차선이 이어지는 자리에는 세우지 않는다. 교각은 가장 긴 변의 55m 간격 줄에 더해, 상판으로 이어진 기둥이 40m 안에 없는 자리에 이어지는 옆선을 따라 55m마다 세운다. 땅과 상판 사이가 1.6m보다 낮은 자리, 가로지르는 차도, 보행로, 아래층 상판 위에는 세우지 않는다. 땅의 높이와 전투의 칸은 가장 긴 변의 18%가 넘는 변만 읽는 이전 규칙(`bridgeRails`)을 그대로 쓴다. 2026-12-26에 조각에 적힌 한강 다리 상판 52개에서 난간이 59.5km → 90.0km(둘레 95.0km), 교각 줄이 589개 → 774개가 됐다. [난간](../game-map/src/mapped/bridge-details.js) · [교각](../game-map/src/world-real/bridge-supports.js) · [시험](../game-map/src/han-bridges.test.js)
- 다리의 보도와 중앙분리대는 상판보다 0.17m 높다. 상판은 길바닥과 겹쳐 깜박이지 않게 깊이를 카메라 쪽으로 당겨 그리므로, 보도와 중앙분리대도 같은 만큼 당긴다. 당기지 않던 판은 카메라에서 300m쯤 떨어진 다리의 보도가 상판에 덮여 보이지 않았다. [재질](../game-map/src/world-real/materials.js)
- **월드컵대교.** 주탑, 케이블, 중앙분리대, 차도와 교각의 자리를 [한강 다리 목록](../game-map/src/world-real/han-bridges.json)에 적는다. 주탑과 케이블은 상판의 옆면과 한 묶음으로 그리고, 먼 상판에도 같은 도형을 세운다. 상판 높이는 바꾸지 않는다. 전차의 길과 적의 길은 주탑과 케이블이 선 상판 가운데를 피해 북행 차도의 가운데로 지난다. 가운데 선은 주탑의 자리를 뚫고, 옮긴 선은 7.7m 떨어진다. [도형과 길](../game-map/src/world-real/han-bridges.js)
  - 공표한 값: 주탑 100m, 남쪽으로 78도, 케이블 남북 11개씩, 주경간 225m([서울시](https://mediahub.seoul.go.kr/archives/2002709), [서울시](https://mediahub.seoul.go.kr/archives/2002128)), 케이블이 상판 가운데 한 줄로 닿는 사장교 540m와 강상판교 315m([건설 기사](https://m.pmnews.co.kr/43319), [건설 기사](http://www.pmnews.co.kr/8650)), 왕복 6차로([위키백과](https://ko.wikipedia.org/wiki/월드컵대교)).
  - 항공 사진(브이월드 18단계)에서 잰 값: 케이블이 상판에 닿는 자리(주탑 북쪽은 14m, 남쪽은 5.5m 간격), 주탑의 앞뒤 폭 11.5m(상판)와 5m(꼭대기), 중앙분리대 4.6m, 차도의 양옆, 물 위 그림자로 잰 상판 위 주탑 높이 77.4m. 게임의 상판은 수면 위 15.9m로 실제(22.6m)보다 낮아 주탑 꼭대기는 수면 위 93.3m다.
  - 교각: 1:1000 수치지형도 도엽 376081888·376081897의 콘크리트 구조물 면 네 곳(사장교 양 끝과 강상판교 끝, 남쪽 접속교), 항공 사진에 보이는 남쪽 물가의 교각, 주탑, 주탑에서 225m인 북쪽 교각. 강상판교 315m 안과 양 끝 접속교의 교각은 자료가 없어 55m 간격이다.
  - 표현값: 케이블 굵기 0.3m, 케이블이 주탑에 닿는 높이(상판 위 35~68m, 3.3m 간격), 주탑의 좌우 폭 3.3m, 상판 아래 주탑의 모양. 남쪽 방음터널은 그리지 않는다.
  - 차선은 방향마다 따로 세 차로를 긋는다(남쪽 접속교의 북행은 두 차로). 도로망의 북행 길이 두 상판 사이의 틈에 적힌 188m는 측량한 차도의 가운데로 옮겨 싣는다.
- 다리로 이어지는 차도가 난간을 지나는 자리는 도로 폭만큼 난간·연석·보도를 비운다. 상판을 가로질러 다리 밑을 지나는 길 위의 난간은 둔다. 상판 끝에서 3m 안에서 끊겨 적힌 차도도 그 끝 난간을 연다. 다리의 길이 방향을 따라 달리는 차도는 비스듬히 놓인 끝 난간도 열고, 지도 조각 경계에서 잘린 차도는 20m 이어 본다. 고가 끝이 상판과 1m 안의 높이로 붙는 자리는 고가의 폭만큼 옆 난간도 연다. 고가 끝이 상판 밖이면 3m 안의 상판까지 보고, 옆 난간과 나란히 스치는 고가는 열지 않는다(2026-12-25, 한남대교 북쪽 등 상판 30개, 416m). (`openRails`, `game-map/src/mapped/bridge-details.js`)
- 상판의 차선은 도로망의 길과 상판 폭으로 어림한 줄기(`middles`)로 그린다. 방향이 다른 차도 두 줄이 한 상판에 있으면 같은 폭을 두 번 재어 차선이 겹치고, 밑을 가로지르는 길도 상판을 가로지르는 차선이 된다. 가장 넓은 줄기의 절반이 안 되는 옆 갈래는 뒤로 미루고, 긴 줄기부터 남긴다. 남긴 줄기의 폭 안에 다시 놓이거나 30도 넘게 어긋난 부분과 폭 2.5m보다 좁은 줄기는 그리지 않는다. 휘어 가는 줄기가 가운데만 어긋나 보이면 그 사이는 이어 그린다. 2026-12-25에 그리는 상판의 줄기 58.2km 가운데 상판 45개의 12.1km가 없어졌다. [줄기 고르기](../game-map/src/mapped/deck-marks.js) · [시험](../game-map/src/road-paint.test.js)
- 다리 위 길의 차선, 가로등, 표지판은 상판 높이에 놓는다. 상판 위의 길은 OpenStreetMap의 `bridge`와 `layer`로 가르고, 가로등은 서울시 자료의 이름(`가양대교남단_상-28`은 가양대교, `강_`은 강변북로, `올_`은 올림픽대로)을 함께 본다. 높이가 가까운 것만으로는 가르지 않는다. 상판 밑을 지나는 길의 차선과 가로등은 땅에 둔다. [만드는 도구](../game-map/tools/geography/deck-roads.mjs)가 [조각별 목록](../game-map/src/world-real/deck-roads.json)을 쓰고 조각을 열 때 적용한다. 다리 목록(`bridge-decks.mjs`), 들어 올린 상판(`lift-decks.mjs`), 고가도로 목록, 도로망 가운데 하나라도 다시 만들면 맨 마지막에 `node --max-old-space-size=700 game-map/tools/geography/deck-roads.mjs game-map/.terrain-cache/seoul/osm/seoul-261211.osm.pbf`를 저장소 뿌리에서 돌린다. 이 맥에서 약 1분, 메모리는 최대 710MB를 쓴다. 지도 원본은 작업 사본에 없으므로 사본에서는 기본 저장소에 있는 파일의 절대 경로를 준다. 끝에 `--report <파일>`을 붙이면 상판마다 만든 차선을 적는다. [적용](../game-map/src/mapped/deck-roads.js) · [시험](../game-map/src/deck-roads.test.js)
  - 상판의 차선은 도로망의 차로 수로 만든다. 도로망에 그 상판을 지나는 길이 없거나, 만든 것이 `middles`로 그린 것보다 넓지 않으면 `middles`를 쓴다. 폭이 바뀌거나 연결로가 붙는 자리에서도 같은 길의 차선은 이어 그린다. 한 방향 차도는 왼쪽 끝을 노란 선, 오른쪽 끝을 흰 선으로 그린다. 두 방향이 함께 지나는 상판의 중앙선은 상판 폭을 두 방향의 차로 수로 나눈 자리에 긋는다. 도로망의 선은 상판과 몇 m 어긋나 있어 그 위치로 정하지 않는다. 상판 폭은 앞뒤 90m에서 흔한 폭으로 센다. 연결로가 붙어 더 넓은 자리에서는 앞뒤의 중앙선을 본선과 나란히 이어 긋는다. 그 중앙선이 상판 가운데에서 3m 넘게, 또는 180m 넘는 구간에서 1m 넘게 비끼면 두 방향의 차선을 따로 긋는다. 차로 수가 없는 본선은 곁의 본선과 같다고 보고, 연결로는 한 차로로 센다. 두 방향에 모두 본선이 있으면 곁에 붙는 연결로는 세지 않는다. 연결로의 차로는 바깥에 붙어 중앙선을 옮기지 않는다. 조각 경계에 걸친 상판은 두 조각에 다 적혀 있으므로, 두 조각이 함께 긋는 차선은 그 자리가 속한 조각만 그린다.
  - 상판 테두리 밖 3m 안에 적힌 가로등은 난간 안쪽 0.6m로 옮긴다. 이름이 그 다리이고 곁 6m 안에 땅 위 길이 없으면 8m까지 옮긴다. 차선 안에 적힌 가로등은 난간이 8m 안이면 난간 안쪽으로, 더 멀면 5m 안의 중앙선으로 옮긴다. 물 위에 있고 상판, 고가, 길 가운데 받치는 것이 없는 가로등과 표지판은 그리지 않는다.
  - 다리 위의 전차는 상판에 선 시설만, 다리 밑의 전차는 땅에 선 시설만 쓰러뜨린다. 상판 칸이 끊기면 그 위의 시설과 불빛도 없어진다.
- 측량한 차선과 방지턱은 인도 도형 안에서 그리지 않는다. 두 측량이 1m까지 어긋나 차선이 경계석 안쪽 인도를 지난다. 인도와 겹친 차도와 횡단보도 위에서는 그린다. (`footwayPaint`, `game-map/src/world-real/roads.js`)
- 길바닥 글자는 화살표, 다른 글자, 보도와 겹치지 않게 놓는다. 겹치면 같은 차로에서 앞뒤로 12m 안의 빈자리로 옮기고, 차로에 앞뒤로 적힌 순서는 지킨다. 차도 끝을 넘으면 옆으로 1m까지 옮기고, 그래도 폭이 모자라면 글자 간격을 0.5m까지 줄인다. 앞뒤 글자 사이가 좁으면 2.6m인 글자 길이를 1.6m까지 줄인다. 그래도 들어가지 않으면 앞뒤 글자를 밀어내고 셋을 함께 다시 놓는다. 셋 가운데 하나라도 자리가 없으면 그 글자를 빼고 화살표만 둔다. 1.5m 안에 같은 글자가 두 번 적혔으면 하나만 그린다. 조각마다 작업 스레드가 자리를 정한다. 2026-12-25에 서울 글자 132,166개 가운데 화살표나 다른 글자와 겹친 40,293개가 0개가 됐고, 차도 밖에 걸친 것은 22,642개에서 225개로 줄었다. 자리가 없어 뺀 글자는 563개, 두 번 적혀 하나로 줄인 글자는 751개다. [자리 정하기](../game-map/src/mapped/road-words.js) · [시험](../game-map/src/road-words.test.js)
- 장부에는 자료에 있는 다리가 모두 `세움`, `이미 있음`, `철로 층`, `다리 아님`, `지도 밖`, `빠짐` 가운데 하나로 적힌다. `빠짐`이 하나라도 있으면 끝나는 코드가 1이고 제작기의 D1이 실패한다.
- 서울로 7017 본선은 서울역 조각 `-14_0`의 `osm/way/550625236`이다. [고가 자료](../game-map/src/world-real/viaducts/-14_0.json)에 든 중심선과 상판 고도 46.22m를 쓴다. 이 값은 차도에서 잰 통행 높이와 다르다. 밑을 지나는 전차가 닿는지는 [육교와 보행교](BATTLE-CANON.md#육교와-보행교)를 따른다. 거리 층의 육교는 조각마다 메쉬 하나에 담는다. 상판·난간·기둥·계단을 그릴 때 쓴 자리로 충돌과 무너질 범위를 정한다. [두 도시의 육교와 보행교를 세는 도구](../verification/battle-decks/footbridges.mjs)는 보행용 고가와 교량 면도 함께 센다.

- 원자료로 확인되지 않아 세우지 않는 것은 [목록](../game-map/tools/geography/invented-bridges.json)에 번호로 적는다. 2026-12-26에 서울 육교 147개(83개 조각)와 도로면이 물에 걸친 자리마다 세운 다리 38개(14개 조각)를 뺐다. 육교는 국토지리정보원 교량·육교 면, 국가기본도, OpenStreetMap 다리 어느 것도 3m 안에 없는 것이다. `road/132724-0`은 철교 면이 3분의 1을 덮어 남겼다. 빼고 만든 도로망으로 142개 길을 자동 주행해 새로 1.5m 넘게 떨어지는 자리 0, 60초 막힘 0, 못 닿는 짝 0, 거리 합계 변화 0을 확인했다. 옹벽 진입로는 묶음이 빌린 진입로가 모두 목록에 있고 상판 높이가 `layer` 기준값뿐일 때 땅 높이로 둔다. 상판 가운데 하나라도 밑을 지나는 것이 있으면 그 묶음은 그대로 둔다. 밑을 지나는 것은 상판 폭 안의 도로·보행로·철길·자전거길·물·지하차도 입구이고, 상판 스스로의 길과 이어지는 길은 뺀다. 2026-12-26에 센 결과, 진입로를 지어낸 것으로 진단한 33개 묶음의 상판 46개는 모든 묶음에 밑을 지나는 것이 있어 내리지 않았다. 목록은 비어 있다. [세는 도구](../verification/bridge-truth/under.py)
- 지도에 없던 1:5,000 육교 면 122개 가운데 중심선·폭·통행 높이가 자료로 확인된 11개를 [목록](../game-map/tools/geography/recorded-footbridges.json)에 적어 세운다. 상판 윗면은 중심선 아래 지면의 최고점에 통행 높이와 상판 두께를 더한 값이다. 높이는 1:5,000 `HEIG`, 1:1,000 `높이`, 서울시 `통행제한높이`다. 면이 곧지 않거나, 자료의 폭·연장이 면과 다르거나, 높이가 없거나 서로 다르거나, 건너는 방향을 정하지 못하거나, 지도의 건물·육교와 겹치는 111개는 세우지 않는다. [조건](../verification/bridge-truth/footbridges.py)

### 고가 선로

[만드는 도구](../game-map/tools/geography/rail_decks.py)가 지상 고가 전철의 상판, 교각, 빠진 선로와 승강장을 [조각별 파일](../game-map/src/world-real/rail-decks/)로 쓴다. 서울 지도는 도로 고가의 목록 뒤에 이어 붙여 같은 함수로 세운다. 도로 고가의 순서 번호를 쓰는 기록은 바뀌지 않는다. 도로 고가나 한강 다리의 높이가 바뀌면 이 도구도 다시 돌린다.

| 항목 | 자료의 차례 |
| --- | --- |
| 선 | OpenStreetMap 철도의 `bridge` → 국토지리정보원 교량 면 A0070000의 철도 다리(BRK003) 위를 지나는 지상 선로 |
| 폭 | 바깥 선로의 가운데에서 3.6m. 역에서는 승강장(A0191221)과 지붕(A0201222)의 바깥까지 |
| 높이 | 상판 위 표고점 → 같은 고가의 앞뒤 표고점을 이은 값 → 맞닿은 고가나 다리 → OpenStreetMap `layer`의 기준값(도로 고가와 같은 1은 7.5m, 2는 14m, 3은 16m) |

- 종단경사는 3.5% 아래다. 차도를 건너는 자리의 밑면은 길에서 4.7m 넘게 띄운다. 땅 위 선로로 이어지는 끝은 땅까지 내리고, 그만큼 둑을 잇는다.
- 지도에 상판이 있는 한강 다리에는 선로 상판을 따로 만들지 않는다. 그 자리는 다리 상판의 높이를 따르고, 이어지는 고가의 끝도 그 높이에 맞춘다. 한강 다리의 상판이 실제보다 낮으면 강가의 고가도 낮아진다.
- 지도에 상판이 없는 철교(당산철교, 마곡철교)는 양쪽 고가에서 강 위까지 한 상판으로 잇는다. 높이는 양쪽 둑의 꼭대기를 이은 선에서 잰다. 마곡철교는 이 방법으로 25.3~25.8m이고, 옆에서 잰 표고점은 25.3m와 25.9m다. 강을 건너는 상판의 번호는 `node game-map/tools/battle-starts.mjs`가 부서지지 않는 다리 목록(han.json)에 적는다.
- 땅 높이에 깔려 있던 수치지도의 철도 상판 30개는 새 상판으로 바꾼다. 표고점도 역도 없이 200m보다 짧은 다리는 둑 사이의 굴다리로 보고 세우지 않는다.
- 상판을 만든 다음 `node game-map/tools/geography/pier-spots.mjs --rail`로 교각을 차도 밖으로 옮긴다. 도로 고가와 같은 규칙을 쓰고, 그래도 자리가 없으면 차도 양옆에 기둥 둘을 세워 머리보를 걸친다. 기둥은 상판 가운데에서 22m까지 나간다.
- 상판 토막은 가운데가 든 조각 하나에만 그린다. 옆 조각은 가장자리 24m 안에 드는 이웃 토막을 `beyond`에 적어 두고 선로의 높이를 잴 때만 쓴다. 상판 파일을 바꾸면 `rail_decks.py --edges`로 다시 적는다. 칸이 끊기면 옆 조각이 그린 선로도 함께 지운다.
- 상판의 자리와 선로의 기록은 다른 자료라 폭과 방향이 어긋난다. 상판과 나란하지 않거나 거의 다 땅에 놓인 선로는 고가 밑의 땅에 두고, 상판을 따라가다 폭 밖으로 벗어난 150m보다 짧은 토막과 상판 끝에 35m 못 미치게 걸친 토막은 그리지 않는다. 2026-12-26에 75조각에서 상판과 땅 사이를 1.5m 넘게 뛰던 선로가 122개에서 30개로 줄었다. 남은 30개는 상판이 끝나는 자리다. [고르기](../game-map/src/world-real/rail-under.js)
- 고가 밑의 역사는 상판 밑면 0.1m 아래까지만 세운다. 건물 자료의 높이는 승강장 지붕까지 잰 값이다. [적용](../game-map/src/mapped/viaducts.js) · [시험](../game-map/src/rail-decks.test.js)

### 포장이 빠진 도로

도로의 가운데 선이 절반 넘게 포장 기록 위에 있으면 그 도로에는 `recorded`가 붙고, 바닥은 포장 기록으로만 칠한다. 나머지 구간에는 차선만 풀밭에 그려졌다. 자동차전용도로 면(`TL_SPRD_MTRWY`)도 자료에만 있고 바닥에 쓰지 않았다. 2026-12-23에 서울 조각 762개를 대조해 222개 조각의 1,255곳, 250,928m²를 차도로 채웠다. 한강철교 밑 올림픽대로가 있는 조각 `-16_4`는 7,726m²다.

- **채우는 곳.** 자동차전용도로 면 안에서 차로 끝부터 4m까지, 그리고 가운데 선이 포장을 8m 넘게 벗어나고 그 구간의 절반 넘게 빈 도로다. 차선을 그리는 등급(자동차전용도로부터 `unclassified`까지와 그 연결로)만 다룬다.
- **덮인 상판.** 땅이 서울시 상판보다 높아 상판을 덮은 자리는 상판 외곽 안에서 차도로 칠한다. 구룡교와 개화교처럼 한쪽 끝의 땅이 상판보다 높으면 길이 상판에서 땅으로 이어 올라간다. 2026-12-25에 20,522m²를 더해 모두 233개 조각의 1,319곳, 269,338m²다.
- **빼는 곳.** 이미 포장된 곳, 보도, 물, 산속의 터널, 건물, 길이 따라 올라간 상판의 밑이다. 철교처럼 상판이 길을 가로지르면(겹친 길이 40m 이하) 그 밑은 잇는다. 단지 안 길과 골목은 그대로 둔다.
- **다시 만들기.** 조각 자료, 고가, 다리 목록, 터널 포장을 바꾼 뒤 [road_paving.py](../game-map/tools/geography/road_paving.py)를 돌린다. 결과는 `game-map/src/world-real/road-paving.json`이고 [road-paving.js](../game-map/src/mapped/road-paving.js)가 조각에 더한다. 지도 조각 원본은 바뀌지 않는다.

### 이면도로의 선

주택가 길·생활도로·진입로·미분류 길의 OpenStreetMap 선은 실제 길에서 몇 m씩 벗어나 있다. 그 선을 폭만큼 부풀린 띠가 집을 덮는다. [lane_lines.py](../game-map/tools/geography/lane_lines.py)가 수치지형도 1:5,000의 도로면(`A0010000`)과 도로중심선(`A0020000`)으로 조각의 `mobility` 층을 고친다.

- **선.** 도로면 위에서 건물을 지나지 않는 점은 그대로 둔다. 벗어났거나 건물을 지나는 토막은 12m 안의 같은 방향 중심선으로 토막째 옮긴다. 새로 건물을 지나는 자리와 8m 넘게 벌어지는 자리는 고르지 않는다. 실측 길이 없으면 원래 선이다.
- **갈림점과 조각 경계.** 갈림점은 한 번만 옮겨 함께 쓴다. 큰길·블록 골목·다리와 만나는 점은 움직이지 않는다. 조각 가장자리의 점은 가장자리를 따라서만 옮기고 두 조각이 같은 자료로 같은 자리를 고른다.
- **칠.** 화면의 포장이 8m 넘게 받치지 않는 토막만 건물 윤곽을 뺀 띠로 `ring`에 남긴다. 같은 길의 띠 사이가 24m보다 짧고 그 사이의 포장이 띠 너비의 90%를 받치지 못하면 이어 칠한다. 굽은 자리와 갈림점의 틈은 1.5m까지 메운다. 길의 선이 지나지 않는 20㎡ 아래 자투리는 칠하지 않는다. 띠가 없는 길에는 `recorded`를 붙인다. `widthM`은 바꾸지 않는다. 기록된 차선과 바닥 글자는 좌표를 옮기지 않고 새 차도 밖의 부분만 뺀다.
- **다시 만들기.** 조각 자료를 다시 만든 뒤 `lane_lines.py all`을 한 번 돌린다. 처리한 줄에는 `surveyedLine`이 적혀 두 번째 실행은 아무것도 바꾸지 않는다. 그다음 `road_paving.py`, `battle-navigation.mjs`, `battle-starts.mjs`, `battle-argos-legs.mjs`, `deck-roads.mjs`를 돌린다. 이어서 건물과 길에서 뽑아 쓰는 결과물을 다시 만든다: 관광코스의 걷는 길 `courses/build.mjs`와 `courses/links.mjs`, 남산 안내도 `namsan-park-maps.mjs`, 광고 자리 `ads/ground-sites.mjs`, 먼 상자 `build-seoul-boxes.mjs`, 벽 물건 자리 수 `facade-capacity.mjs`. `--dry`는 세기만 하고 `--out`은 바뀐 층만 따로 쓴다. 시험은 [test_lane_lines.py](../game-map/tools/geography/test_lane_lines.py)다.

## 어떤 자료를 우선하는가

| 지물 | 우선 출처와 확인 |
| --- | --- |
| 교량·자전거도로·가로수·공원 시설 | 경기도 광주시가 공개한 공간정보와 현장 확인을 쓴다. 교량 위치가 확인돼도 상판 높이·형식·보행 허용은 별도 확인한다. 자전거도로 데이터에서 보행 가능 여부를 추정하지 않는다. 광주시의 [공간시설 목록](https://www.data.go.kr/data/15123012/fileData.do)은 위치 형상이 없어 폴리곤으로 변환하지 않는다. |
| 하천구역 | 법적 범위와 교차 확인에 쓴다. 실제 수면은 관측된 수체 폴리곤을 별도로 받는다. 하천구역 전체를 물로 칠하지 않는다. [국토교통부 경안천 고시](https://www.molit.go.kr/srocm/USR/BORD0201/m_13077/DTL.jsp?id=scmo0401&idx=15538&mode=view) |
| 고도 | 구역의 지면은 광주시 등고선으로 만든다. Copernicus GLO-30은 건물·수목 높이가 섞인 표면 모형이라 수면 기준 높이와 조각 밖의 [먼 땅](#먼-땅)에만 쓴다. 제방·물높이·상판 측량값으로 취급하지 않는다. [Copernicus 자료 범위](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) |
| 건물·도로·수체 | 재사용 가능한 공공 벡터 원본을 우선한다. 건물은 GIS건물통합정보이고 OpenStreetMap은 대장에 없는 최근 건물을 보충하며 그 자리의 이전 건물은 뺀다. 공공 자료가 비면 공개 지도의 수체·길·건물 형상을 쓰고 출처를 구분한다. |
| 위치 대조와 길 찾기 | 카카오맵·네이버맵은 공급사가 제공하는 화면과 허용된 공식 SDK·링크로 위치를 대조한다. 재가공하는 지형의 원본은 가공·재사용 조건이 확인된 공개 파일이나 API를 쓴다. [카카오맵 API 이용 범위](https://devtalk.kakao.com/t/faq-api/125610) · [네이버 클라우드 Maps 안내](https://guide.ncloud-docs.com/docs/application-maps-start-vpc) |

## 구역 둘레

구역 자료는 촬영 지점을 담은 범위(`regions.json`의 `bbox`)와 그 둘레 800m(수집 목록의 `reachM`)를 담는다. 둘레의 지면, 건물, 도로면·보도·횡단보도·주차장, 호안과 보, 하천, 가로수와 숲은 구역 안과 같은 자료와 같은 코드로 만든다. 가로등·표지·신호등·전봇대·상호처럼 카메라 224m 안에서만 그리는 시설은 범위 둘레 330m까지만 넣는다. 매니페스트의 `bounds`는 둘레까지의 범위, `focus`는 촬영 지점을 담은 범위다. 카메라가 보는 지점은 `focus` 안에 머문다. [구역 수집](../game-map/tools/geography/collect_region.py) · [렌더링 전략](RENDERING-STRATEGY-CANON.md#구역)

- **물.** 너비 18m가 넘더라도 `focus` 둘레 150m에 닿지 않는 저수지와 강은 좁은 하천처럼 땅을 따라 그린다. 수면 기준 높이는 구역 자신의 강에서만 잰다. 둘레에 높이가 다른 물이 여럿 있어도 한 평면으로 묶지 않는다. 구역의 강은 둘레에서도 한 평면이라 상류와 하류 끝에서 실제 수면과 높이가 어긋난다(어림 1~2m, 재지 않음).
- **강과 하천구역의 대조.** 공식 하천구역과 맞는지는 `focus` 안의 물로만 본다. 둘레의 못과 저수지는 하천구역 밖에 있다.
- **건물 번호.** GIS건물통합정보의 번호는 시군구마다 다시 시작한다. 광주시(필지 코드 41610) 밖 건물은 시군구 코드, 원래 번호, 같은 번호가 앞에 나온 횟수를 이어 붙인다.
- **이름.** 집(단독주택·공동주택)이 아닌 건물은 대장의 건물 이름을 남긴다.

ESA WorldCover의 10m 토지 피복은 구역 전체의 숲 위치와 잔디·포장 구분에 쓴다. 2021년 자료라 그 뒤에 바뀐 땅은 반영되지 않았다. 도로·건물·물의 경계는 정밀 자료가 우선한다. [수집](../game-map/tools/geography/collect_cover.py) · [조립](../game-map/tools/geography/land_cover.py)

## 숲의 수종

지면을 그리기 전에 이웃 조각에서 가로수만 더한다. 수종 격자(`vegetation.forest`)는 현재 조각의 원점에 맞춰 그대로 넘긴다. 남산 조각 `-12_0`에서 활엽수림 안의 나무에 이 격자가 적용되는지 검사한다.

숲의 나무는 조각의 10m 피복 격자와 같은 칸에 숲의 종류 한 글자를 받는다. 서울 조각을 만들 때 [숲 종류 격자](../game-map/tools/geography/forest_types.py)가 `vegetation` 레이어의 `forest`에 넣는다(`origin`·`pitch`·`cols`·`rows`·`cells`, 피복 격자와 같은 칸). 원천은 도시 설정(`geodata/cities.json`의 `collect.forest`)이 정하고, 원천이 없는 도시(광주)는 격자가 없다. 이미 만든 조각은 `LQ_CITY=seoul python3 game-map/tools/geography/forest_types.py --cache <원자료 폴더>`로 `vegetation` 레이어만 다시 쓰고 조각 목록의 해시와 [제작 기록](../game-map/geodata/cities/seoul/tiles.json)을 고친다. 2026-12-13 서울 156조각 가운데 154조각이 바뀌었고 조각당 압축 크기가 약 0.6KB 늘었다.

| 글자 | 자료값 | 침엽수 비율(표현값) |
| --- | --- | --- |
| `n` · `b` · `m` | OpenStreetMap `leaf_type` 침엽·활엽·혼효 | 0.85 · 0.10 · 0.45 |
| `A`~`L` | 비오톱유형 H1~H12 | 0.14~0.52 |
| `1`~`9` | 비오톱유형 E1~E9 | 0~0.50 |
| `.` | 둘 다 없음 | 0.25 |

OpenStreetMap 글자가 비오톱 글자보다 앞선다. 비오톱 코드의 뜻(자연림·인공림, 활엽·침엽)은 받은 파일과 열린데이터광장 설명에 없어, 코드마다 그 안에 든 OpenStreetMap `leaf_type` 면의 넓이 비율(혼효는 반으로 셈)을 서울 전체에서 재어 침엽수 비율로 쓴다. 표의 값은 [나무 배치](../game-map/src/mapped/woodland.js)의 `needles`에 있다. 활엽수는 참나무 52%, 아까시나무 24%, 벚나무 10%, 단풍나무 14%로 나누고, 아파트 둘레와 정원의 나무는 소나무·참나무·벚나무·단풍나무·은행나무를 섞는다. 이 나눔은 표현값이다. 가로수는 서울시 가로수 목록의 수종 이름으로 여섯 모형(소나무·참나무·아까시나무·벚나무·은행나무·단풍나무) 가운데 하나를 고르고, 수종 코드만 있는 광주 가로수는 지물 ID로 고른다. 비오톱 숲 면(`vegetation.stands`)은 위성 피복이 풀밭이나 포장인 곳에서도 숲으로 심고, 숲 격자가 비어 있으면 면의 `비오톱유형`으로 수종을 고른다. `층위구조`가 3인 면에는 키 0.42~0.61배인 어린나무를 14m 격자로 더한다. 7m 격자에 걸리지 않는 작은 면에는 한 그루를 심는다. [비오톱 숲](../game-map/src/mapped/stand-woods.js) 숲의 나무는 7m 격자에 서로 ±2.7m 흔들어 심어 수관이 닿게 한다. OpenStreetMap 보행로(`footway`·`path`·`steps`·`pedestrian`·`cycleway`) 둘레 8m에는 심지 않아 수관 사이로 길이 보이고, 숲 안의 보행로 바닥은 다진 흙색으로 칠한다. 숲 밖에서 피복이 풀밭인 칸과 아파트 둘레는 같은 넓이에 10.5m 격자 때와 같은 수만 심는다.

## 땅 조각

2D와 3D는 서울과 경기 광주의 지형·수면·교통·건물·식생·거리 자료를 같은 960m 땅 조각에서 읽는다. 장소는 구역별 목록에서 읽는다. 조각 목록을 받지 못하면 2D는 처음 고른 구역의 자료를 연다. [조각 만들기](../game-map/tools/geography/build_tiles.py) · [격자](../game-map/tools/geography/tiles.py) · [이어진 지도](RENDERING-STRATEGY-CANON.md#이어진-지도)

- **격자.** EPSG:5186 동향 210,240m, 북향 551,040m를 북서쪽 모서리로 하고, 동쪽으로 몇째·남쪽으로 몇째인지를 조각 ID(`<동쪽 번호>_<남쪽 번호>`)로 쓴다. 조각 안의 좌표는 조각 가운데에서 동쪽 x, 남쪽 z, 위쪽 y 미터다. 고도 격자 12m가 조각 하나에 80칸 들어간다. [격자 정의](../game-map/geodata/tiles.json)
- **범위.** 조각은 둘레 160m까지 함께 조립해 가장자리를 지나는 건물과 다리가 잘리지 않게 한다. 땅에 깔리는 물·녹지·하천구역·도로·자전거길·도로면은 조각 가장자리에서 정확히 자른다. 이웃 조각의 것과 같은 선에서 만난다. 건물·다리·가로수·시설·주차장·횡단보도·과속방지턱은 대표점이 든 조각 하나에 통째로 둔다. 동쪽과 남쪽 가장자리 위의 점은 이웃 조각의 것이다.
- **가장자리 레이어.** 이웃 조각의 건물·가로수·다리·주차장·횡단보도 가운데 가장자리에서 32m 안에 드는 것은 `edge` 레이어에 따로 담는다. 지면 평면도의 마당 포장, 접촉 그늘, 숲 배치와 다리로 오르는 길의 높이만 이것을 읽는다. 렌더러는 이것으로 모양을 만들지 않는다.
- **높이.** 조각의 지면은 해발 높이(등고선과 같은 기준)다. 구역처럼 강마다 0m를 따로 두지 않는다. 고도 격자는 조각 둘레 48m까지 남기고, 모든 격자점은 그 점을 가진 조각의 값을 쓴다. 이웃 조각은 맞닿은 선에서 같은 높이를 가진다. 서울은 묶음마다 잘라 만든 등고선이 묶음 가장자리에서 끊겨 이웃과 달랐다. 2026-12-27에 0.05m 넘게 다른 변 214곳(0.3m 넘는 곳 52곳, 최대 143.4m)을 [맞추는 도구](../game-map/tools/geography/level_seams.py)로 조각 302개에서 고쳐 0곳이 됐다. 등고선 25m 안의 땅과 위성 높이에 맞는 땅은 붙들고, 나머지 땅이 차이를 나눠 갖는다. 땅이 움직이면 그 자리의 건물·나무·가로등·신호·정류장·상판도 함께 옮기고, 이어서 고가·다리·교각·포장·운행망·광고 자리·호수 높이를 다시 만든다. [시험](../game-map/src/tile-seams.test.js)
- **넓은 물의 높이.** 너비 18m가 넘는 물은 조각마다 그 위의 Copernicus 표면 모형 중앙값을 수면으로 잰다(물 위 표본 8개 이상). 지도의 수면 높이는 이 값을 조각 가운데 사이에서 섞은 값이라 강이 조각을 지나며 끊기지 않고 흘러내린다. 등고선으로 지면을 만들 때 물가도 같은 값에 맞춘다. 고가도로가 하천을 덮은 조각에서는 표면 모형이 상판을 재므로 [고가도로에 덮인 하천](#고가도로에-덮인-하천)의 높이를 쓴다. 넓은 물이 없는 조각의 `waterY`는 가장 낮은 지면보다 1m 아래다. [Python](../game-map/tools/geography/tiles.py) · [지도](../game-map/src/mapped/tile-index.js)
- **하천 기록의 넓은 물.** 팔당호·한강·경안천 하류는 OpenStreetMap 조각 추출본에 수면이 없어 광주시 하천 기록(`role: stream`)으로만 들어온다. 수면 높이가 있는 조각은 556개 가운데 95개뿐이라 이 물에 개울 수위를 주면 조각마다 높이가 달라진다. 지도는 조각을 읽을 때 하천 기록의 물 가운데 너비(넓이 × 2 ÷ 조각이 자른 변을 뺀 물가 길이)가 18m 넘고 넓이 1,000㎡ 이상인 것을 넓은 물로 표시한다. 넓은 물은 물가를 8m마다 재어 각 점에서 300m 안의 가장 낮은 물가 땅을 고르고, 그 값들을 거리 제곱의 역수로 섞은 높이보다 0.2m 낮게 눕는다. 호수는 평평하고 강은 둑을 따라 내려가며 물가보다 높이 뜨지 않는다. 조각 가장자리 120m 안에서는 물이 그 가장자리를 지나는 구간의 가장 낮은 땅으로 옮겨 가, 이웃 조각과 같은 높이에서 만난다. 시 경계에 걸린 조각은 하천 기록이 경계에서 끝나 물 자리가 모래색 땅으로 보였다. 조각 안에 하천 기록이 담지 않은 위성 물 칸이 2ha 넘으면 그 조각의 넓은 물을 하천 기록과 위성 물 칸을 합친 6m 격자의 외곽으로 다시 긋는다(556조각 가운데 20개). 위성 물 칸은 강과 개울 18m 안에서는 쓰지 않는다. 페이지와 작업 스레드가 같은 식으로 계산해 지면의 물 가림과 물이 맞는다. [수면 높이와 넓은 물](../game-map/src/mapped/water-level.js)
- **팔당호 조각 경계.** 16_5와 16_6에서 광주시 하천 기록 `streams/water/21`의 잘린 조각을 팔당호 수면에 넣는다. 이 두 조각은 하천 기록에 없는 위성 물 칸이 2ha보다 작아도 기존 물과 함께 외곽을 다시 긋는다. 16_6에서 빠진 위성 물 칸은 1.42ha였다. 16_5에서는 65㎡ 조각을 개울로 읽어 이웃 수면과 높이가 달랐다. [수면 외곽 계산](../game-map/src/mapped/water-level.js)
- **호수의 높이.** 흐르지 않는 호수와 못은 여러 조각에 걸쳐도 수면이 하나다. 조각 변에서 맞닿거나 두 자료가 같은 자리에 그린 물을 한 호수로 묶고, 물가 선의 땅을 6m마다 재어 낮은 쪽 5% 값보다 0.2m 낮게 눕힌다. 둑에 담긴 못은 물가 밖이 더 낮으므로 밖의 땅으로 재지 않는다. 서울 67개 호수(조각 55개)의 높이를 표에 적어 두고 조각을 읽을 때 쓴다. 강과 내는 이 표에 넣지 않는다. 표를 쓰기 전에는 석촌호수가 조각 경계에서 1.2m 어긋났고, 호수 물가 33.6km 가운데 24.9km가 0.3m 넘게 잠겼다. 지금은 0.3m 넘게 잠긴 물가가 없다. 1m 넘게 드러난 물가 둑은 0.1km에서 2.1km로 늘었고, 2m 넘는 둑은 136m다. 표에 높이가 있는 서울의 호수는 조각 자료의 종류(`surface`, `stream`)와 관계없이 제 수면의 거울을 읽는 잔잔한 물로 그린다. 종류가 다른 두 조각에 걸친 호수가 조각 변에서 곧은 선으로 갈라지지 않는다. [만들기](../game-map/tools/geography/lake-levels.mjs) · [높이 표](../game-map/src/mapped/lake-levels.json) · [시험](../game-map/src/brook-level.test.js)
- **못의 높이는 강에 섞지 않는다.** 조각의 수면 높이가 산 위 저수지나 못에서 나온 조각은 목록에 `blend: false`를 적고 이웃 강의 수면을 섞을 때 뺀다. 둘레 160m까지 이 높이를 쓰는 강이 없는 조각이고, 서울에서 높이가 있는 조각 100개 가운데 64개다. 산 위 저수지(조각 -3_-2, 99.41m)가 중랑천에 섞여 조각 -4_-3의 강이 땅보다 24.5m 높이 떠 있었다. 저수지를 빼면 중랑천의 수면과 바닥의 차가 땅을 지을 때의 0.55m로 돌아온다. [만들기](../game-map/tools/geography/lake-levels.mjs) · [지도](../game-map/src/mapped/tile-index.js) · [시험](../game-map/src/river-field.test.js)
- **건물 번호.** 광주시 밖 건물의 번호에 붙이는 "같은 번호가 앞에 나온 횟수"는 넓힌 건물 파일 전체의 순서로 센다. 어느 조각에서 만들어도 같은 건물은 같은 ID다.
- **상호.** 상가정보는 광주시 전체 파일(`shops.json`, 21,989,073바이트)을 읽는다. 구역은 경안천 둘레만 추린 파일을 읽어 다른 구역에는 간판이 없었다.
- **파일.** 조각마다 `game-map/public/tiles/<조각 ID>/<레이어>-<SHA-256 앞 12자리>.json`과 빌드가 옆에 만드는 `.gz`를 둔다. 레이어는 `elevation`, `surface`, `mobility`, `structures`, `vegetation`, `street`, `edge`다. [조각 목록](../game-map/public/tiles/index.json) 하나에 조각마다 가운데의 경위도, 넓은 물의 높이, 레이어의 해시와 바이트를 적고 구역마다 그 좌표계 원점의 EPSG:5186 좌표를 적는다. 구역에 둔 장소와 그림이 조각 위의 같은 자리에 놓인다. [전달과 캐시](../INFRASTRUCTURE-MIGRATION-CANON.md#지도-조각-전달)
- **한 자리에 두 번 선 건물.** 세 자료(건물통합정보, 수치지도, OpenStreetMap)가 같은 자리에 적은 도형은 [겹친 도형 목록](../game-map/tools/factory/run/overlapped.json)에 적어 하나만 남긴다. 다른 건물에 다 묻힌 도형, 같은 자료에 두 번 적힌 도형, 새 건물이 선 자리의 옛 도형, 층수 자료가 없어 1층으로 선 도형을 뺀다. 수치지도와 OpenStreetMap의 층수가 비슷하면 지붕 모양에 가까운 수치지도 도형을 남기고, 뺀 쪽에만 있던 준공 연도, 이름과 1층 상가를 옮긴다. 자료로 가려지지 않는 겹침은 둘 다 둔다. 이름으로 부르는 건물, 전용 모형, 광고 건물, 코스와 코드에 번호가 적힌 건물, 편집기에서 고친 건물은 빼지 않는다. 뺄 도형을 가리키는 번호가 남아 있으면 [new-buildings.mjs](../game-map/tools/factory/run/new-buildings.mjs)가 아무것도 바꾸지 않고 멈춘다.
- **지도에 없던 새 건물.** 수치지도와 OpenStreetMap의 윤곽을 지도에 선 건물과 견줘 빠진 건물을 고른다. 층수와 높이는 건축물대장, OpenStreetMap, 수치지도 순서로 쓴다. 근거가 수치지도 하나뿐이거나, 대장 연면적이 윤곽 넓이 × 층수의 45%보다 작거나, 이웃 건물이 그 자리에 서 있거나, 차도를 1m 넘게 막으면 세우지 않는다. 새 고층과 같은 필지에 있고 수치지도에 같은 단지 이름이 적힌 낮은 건물은 수치지도만으로 세운다. 선 건물의 층수와 높이만 올릴 때는 연면적이 윤곽 넓이 × 층수의 80~120%여야 한다. [고르기](../game-map/tools/factory/run/new_buildings.py) · 근거와 채 수: [새 건물 기록](../records/SEOUL-NEW-BUILDINGS-20261225.md)
- **큰길 위에 적힌 건물.** 건물통합정보에는 층수, 용도, 연도와 대장이 모두 없는 작은 윤곽이 있고 지도는 이것을 1층으로 세운다. 이런 윤곽 가운데 절반 넘게 큰길(간선부터 3차 도로까지)에 든 588개를 항공 사진에서 한 채씩 보고, 차선이나 횡단보도만 보이는 344개를 뺐다. 정류장 지붕, 시장 지붕, 부스처럼 시설이 보이거나 나무와 그늘에 가린 244개는 남기고, 그 가운데 정류장 지붕 10개는 아래 규칙으로 뺐다. 자료 값만으로 거르는 규칙은 실제 시설까지 빼서 쓰지 않는다. [뺀 도형과 남긴 도형](../game-map/tools/factory/run/on-road.json)
- **지하철 출입구.** 지도에는 출입구 모형이 따로 있다. 이름이 역의 출입구인 160㎡ 이하 1층 건물은 20m 안에 짝이 되는 모형이 있으면 집으로 세우지 않는다. 모형 하나는 건물 하나와만 짝짓는다. 모형이 없거나 2층 이상이거나 160㎡를 넘는 역사 건물은 그대로 두고 같은 목록의 `left`에 적는다.
- **정류장 지붕을 적은 건물.** 지도는 정류장마다 지붕이나 표지판을 그린다. 정류장 이름이 붙은 건물과 큰길에 남긴 도형은 30㎡ 이하 1층이고 10m 안에 지도가 지붕을 그리는 정류장이 있으며 항공 사진에서 같은 자리일 때만 뺀다(55채). 정류장의 지붕은 이런 건물을 뺀 뒤의 자리로 다시 셈한다. 10m보다 멀면 차로 건너편의 다른 정류장과 짝지어질 때가 많아 빼지 않는다. 넓은 환승 승차장의 지붕도 남긴다.
- **헐린 건물.** 건물통합정보에는 헐린 집의 윤곽이 남아 있다. 건축물대장에 주건축물이 없고 폐쇄말소대장에 말소 기록이 있으며 수치지도에도 없는 12,211채를 항공 사진에서 [판정](../game-map/tools/factory/sources/README.md)했다. 지붕이 있을 확률이 0.15보다 낮고, 2024 수치지도와 OpenStreetMap에 윤곽이 없고, 사진이 빈 땅이나 공사장인 2,007채만 뺀다. 이 구간에서 200채를 뽑아 사진을 직접 보니 서 있는 집은 없었다. 사진이 보안 처리로 가려졌거나 짙은 그늘에 들어 바닥이 안 보이는 자리, 이름이나 전용 모형이 있는 건물, 코스와 코드에 번호가 적힌 건물, 새 사용승인이 있는 필지는 빼지 않는다. 광고 자리가 가리키던 10채는 사진에서 빈터를 확인하고 뺀다. 지도를 구운 뒤 광고 자리를 다시 뽑는다. 뺀 자리에는 조각에 있는 땅과 골목이 그대로 보인다. 공사장 그림을 새로 놓지 않는다. 철거 명단의 윤곽은 본체와 자기·이웃 조각의 가장자리에서 뺀다. 어느 층에도 윤곽이 없으면 외벽 설정도 뺀다. [뺀 도형](../game-map/tools/factory/run/demolished.json) · [만들기](../game-map/tools/factory/run/demolished_rows.py)
- **외벽 설정이 빠진 건물.** [new-buildings.mjs](../game-map/tools/factory/run/new-buildings.mjs)는 자료를 쓰기 전에 조각마다 설 건물과 설정의 번호를 맞댄다. 설정 없이 서게 될 건물이 하나라도 있으면 번호를 모두 적고 멈춘다. `--check`를 주면 이 검사까지만 한다. 설정은 지금 지도를 구운 대조표로 만든다. [맞대기](../game-map/tools/factory/run/unset.mjs)
- **길 둑에 묻힌 건물.** 지도는 다리로 오르는 길의 둑을 땅 격자보다 높게 그린다. 저장된 바닥이 둘레의 그려지는 땅에서 1m 넘게 벗어난 건물은 바닥을 그 땅으로 옮긴다. 비탈에 걸친 건물은 그대로 둔다. [바닥 옮기기](../game-map/tools/factory/run/bases.mjs)
- **두 브랜치의 자료 합치기.** 조각 파일과 건물 설정(`buildings/current.json`, `tiles`, `models`)은 충돌을 손으로 고르지 않는다. 한쪽 폴더를 통째로 받고 다른 쪽의 변경은 그것을 만든 도구를 다시 돌려 건다. 새 건물은 [new-buildings.mjs](../game-map/tools/factory/run/new-buildings.mjs)를 두 번 돌려 두 번째에 바뀐 것이 0인지 본다. [파일 시험](../game-map/src/published-files.test.js)은 광주와 서울의 목록이 가리키는 모든 파일이 있는지, 내용의 해시가 이름과 같은지, 목록에 없는 파일이 남았는지 본다.
- **동네 이름.** 빌드는 목록 옆에 `areas.json`을 둔다. 조각을 8×8칸(120m)으로 나눠 칸 가운데가 코스 구역의 틀(`geodata/regions.json`, 앞의 것이 먼저) 안이면 그 구역 이름, 광주시 행정동 16개의 경계 안이면 그 행정동, 어느 행정동에도 들지 않으면 빈 이름을 적는다. 경계는 원자료 폴더의 `admin/HangJeongDong_ver20261001.geojson`(통계청 SGIS 행정동 경계를 vuski/admdongkor가 가공한 2026-10-01 판)에서 시군구 코드 41610의 행을 읽는다. 광주시 경계(OpenStreetMap 관계 2409170, 430.12㎢)와 행정동 16개의 합(428.53㎢)은 2.93㎢와 1.34㎢씩 어긋나고 대부분 팔당호와 강가다. 칸마다 이름 번호 한 글자(0-9a-z)이고 광주시 전체 41.9KB다. 조각을 다시 만들지 않고 `--areas`로 다시 쓰며, 그때 경계 파일의 SHA-256을 [기록](../game-map/geodata/tiles.json)의 원자료에 더한다. 3D 지도의 위쪽 이름이 이것을 읽는다. [Python](../game-map/tools/geography/tile_areas.py) · [지도](../game-map/src/mapped/tile-index.js)
- **만들기.** `build_tiles.py <원자료 폴더> --day <날짜> --output <새 폴더>`는 `regions.json`의 코스 구역과 그 둘레 800m에 닿는 조각을, `--all`은 광주시 경계에 닿는 모든 조각과 코스 조각을 만든다. 경계는 원자료 폴더의 `city-boundary.osm`(OpenStreetMap 관계 2409170을 길과 점까지 받은 것)에서 읽는다. 원자료 폴더의 `osm/<조각 ID>.osm.gz`가 조각의 OpenStreetMap 추출본이고 `--fetch`가 없는 것을 받는다. 옆의 `.url`에 받은 주소와 날짜를 적는다. 원자료 폴더는 팀 보관 도구가 지우는 리포트 폴더(`log-*`, `runs`) 밖에 둔다. 결과를 `game-map/public/tiles`로 옮긴 뒤 [기록](../game-map/geodata/tiles.json)에 원자료와 추출본의 해시를 남긴다.
- **메모리.** 빌드는 다른 세션과 함께 쓰는 맥에서 합계 8GB를 넘지 않는다. 작업자는 기본 2개이고 조각 8개마다 새 프로세스로 바뀐다. 건물과 상가는 끝나는 자식 프로세스 하나가 조각별 파일로 나누고, 작업자는 자기 조각 파일만 읽는다. 조각을 끝내면 바로 디스크에 쓰고 부모는 고도 격자만 들고 있다. 작업자마다 1초마다 물리 메모리(phys_footprint)를 재서 3,000MB(`--limit`)를 넘으면 빌드를 멈춘다. 최근 1분 사이 스왑이 1GB 넘게 늘었거나 memory_pressure의 여유가 20% 밑이면 새 조각을 주지 않고 기다린다(시작 때와 비교하던 판은 2026-12-06 03:56에 스왑이 시작보다 2.7GB 늘어 있는 동안 새 조각을 주지 않고 멈춰 있었다). 대기를 시작하고 끝낼 때 이유와 기다린 시간을 로그에 쓴다. `LQ_PAUSE_WHILE=<파일>=<글자>`를 주면 그 파일이 그 글자를 담는 동안(팀 배포 잠금이 이 역할을 가리키는 동안)도 기다린다. 멈춘 빌드는 `--resume`으로 같은 출력 폴더에서 이어 간다. 조각마다 끝나면 고도 격자를 옆에 두었다가 빌드가 끝날 때 지운다. 압축 파일 안의 shapefile은 파일마다 Reader를 프로세스당 하나만 만든다. [압축 shapefile](../game-map/tools/geography/zipped.py) · [기록](../evidence/verification.md#조각-빌드의-메모리--2026-12-06)

### 고가도로에 덮인 하천

내부순환로는 홍제천을, 청계천로와 내부순환로 연결로는 청계천을 덮는다. Copernicus 표면 모형은 이 자리에서 수면 대신 상판을 쟀다. 성산동 조각 `-20_-1`의 수면이 22.74m로 적혔고, 등고선으로 만든 둘레 땅도 그 높이로 끌려 올라가 있었다. 2026-12-25에 홍제천 조각 7개와 청계천 조각 1개의 수면을 다시 정했다.

| 조각 | 하천 | 전(m) | 후(m) |
| --- | --- | --- | --- |
| `-17_-3` | 홍제천 | 35.67 | 19.76 |
| `-17_-2` | 홍제천 | 32.24 | 24.80 |
| `-18_-3` | 홍제천 | 31.90 | 19.07 |
| `-18_-2` | 홍제천 | 29.05 | 16.53 |
| `-19_-2` | 홍제천 | 25.52 | 12.66 |
| `-19_-1` | 홍제천 | 25.22 | 12.09 |
| `-20_-1` | 홍제천 | 22.74 | 6.91 |
| `-8_-2` | 청계천 | 17.83 | 10.51 |

- **수면.** 서울시 등고선(OA-22241)이 OpenStreetMap 물길을 가로지르는 점의 높이를 이은 선이 수면이다. 조각의 값은 지도가 섞은 수면이 이 선에 가장 가깝도록 정한다. 선과의 차이는 홍제천이 최대 0.88m, 청계천이 최대 1.13m다.
- **땅.** 지을 때의 계산을 옛 수면과 새 수면으로 한 번씩 돌려 그 차이만 더한다. 물에서 60m 안에는 국토지리정보원 표고점(F0020000)을 함께 넣는다. 등고선으로 만든 땅보다 3m 넘게 높은 표고점은 상판이나 둑 위 도로를 잰 것이라 뺀다. 고친 조각의 가장자리는 이웃 조각의 높이에 맞춘다.
- **땅에 선 것.** 건물, 길, 시설의 바닥은 그 자리 땅이 바뀐 만큼 옮긴다.
- **다리 상판.** 상판은 양 끝에서 잇는 길의 높이에 놓는다. 상판 둘레는 대부분 물 위라 둘레 땅을 따라가면 강바닥과 함께 내려가고, 성산교는 북쪽 길보다 3.6m 낮아졌다. [stream_decks.py](../game-map/tools/geography/stream_decks.py)가 상판을 지나는 길의 두 끝 4~12m 밖 땅을 읽어 두 끝의 가운데 높이에 놓고, 높은 쪽 길보다 1.5m 넘게 낮추지 않는다. 2026-12-26에 상판 33개를 고쳤다.
- **다시 만들기.** 조각을 새로 지은 뒤 [stream_levels.py](../game-map/tools/geography/stream_levels.py)와 [stream_decks.py](../game-map/tools/geography/stream_decks.py)를 차례로 돌리고, 이어서 [다리 정리 도구](../game-map/tools/geography/bridge-decks.mjs)와 [고가 교각](../game-map/tools/geography/pier-spots.mjs)을 돌린다. 건물 바닥이 바뀌므로 [광고판 자리](../game-map/tools/ads/ground-sites.mjs)의 높이도 다시 잡는다. [시험](../game-map/src/stream-levels.test.js)

### 두 도시를 잇는 2D 지도

서울 762칸과 경기 광주 556칸은 같은 EPSG:5186 좌표계, 북서 기준점과 960m 격자를 쓴다. 겹치는 `4_7`을 한 자리로 세면 1,317칸이고, 모든 칸은 변을 따라 이어진다. 2D는 화면과 둘레에 필요한 조각을 각 도시의 주소에서 읽는다. 이웃 도시의 목록이 늦게 도착하면 보고 있던 자리와 확대율을 유지한 채 이동 범위를 넓힌다. [조각 목록 연결](../game-map/src/mapped/city-join.js) · [조각 읽기](../game-map/src/pixel-real/city-tiles.js) · [연결 검사](../game-map/src/pixel-joined.test.js)

`4_7`에서는 두 도시의 파일을 모두 읽고 서울의 지면 높이와 건물·다리 설정을 기준으로 삼는다. 두 자료가 같은 자리에 놓은 지물은 하나만 남긴다. 광주에만 있는 지물은 지면 높이 차를 반영해 더하고, 서로 다른 지물이 같은 번호를 쓰면 도시 이름을 붙여 구분한다. 맞닿은 조각에서는 `edge`의 위치로 지물 원본을 가진 조각을 찾아 한 번 그린다. 도시 경계에서는 그 표에 없는 이웃 지물도 찾아야 하므로 120m 안의 다른 도시 조각을 함께 읽는다. [겹친 자료 합치기](../game-map/src/mapped/tile-merge.js) · [경계 그리기](../game-map/src/pixel-real/city-world.js)

## 도시

광주시와 서울시를 같은 코드로 만든다. 도시마다 다른 값은 [도시 설정](../game-map/geodata/cities.json) 한 파일에 있고, 빌드 도구는 `LQ_CITY=<gwangju|seoul>`(없으면 광주)로, 지도는 주소의 `city=`로 도시를 고른다. [Python](../game-map/tools/geography/city.py) · [지도](../game-map/src/mapped/city.js)

- **격자.** 두 도시가 같은 전국 격자(위의 원점, 960m)를 쓴다. 서울 조각 번호는 음수가 된다(N서울타워 조각 `-12_0`). 같은 자리는 어느 도시에서 만들어도 같은 번호다. 조각 번호는 `^-?\d+_-?\d+$`이다.
- **파일 자리.** 광주는 `game-map/public/tiles`·`game-map/public/far`·`game-map/public/data` 그대로이고 서울은 `game-map/public/cities/seoul/` 아래 같은 이름의 폴더다. 구역 목록·제작 기록도 서울은 `geodata/cities/seoul/`에 둔다. 서울 조각 레이어는 저장소에 `.json.gz`로만 둔다(압축이 더 큰 작은 레이어는 `.json`). [원본 압축](../game-map/tools/geography/pack_tiles.py)
- **서울 좌표 전송.** [빌드](../game-map/tools/pack-tile-coordinates.mjs)는 소수 한두 자리인 좌표 쌍을 센티미터 정수로 바꿔 앞 점과의 차이를 저장한다. 원본의 정수·음의 영·추가 소수 자릿수는 글자 그대로 둔다. 고도와 8,000바이트 미만 파일은 건너뛴다. gzip 기준 512바이트를 초과해 절약한 파일만 `.bin.gz`로 추가한다. 빌드한 목록의 레이어 배열 세 번째 값은 이진 파일 SHA-256 앞 12자리다. 앞의 원본 해시와 길이는 바꾸지 않는다.
- **복원 검사.** [지도 로더](../game-map/src/mapped/load-tiles.js)는 세 번째 값이 있으면 [좌표를 복원](../game-map/src/mapped/coordinate-stream.js)하고 원본 길이와 SHA-256을 검사한다. 기존 목록은 JSON 경로를 그대로 읽는다. 서울의 단일 구역 모드에서 둘레 목록이 비면 주변 건물 생성을 생략한다.

- **건물 번호.** `homeSigungu`가 없는 도시(서울, 25개 구가 번호를 다시 시작한다)는 모든 건물 번호 앞에 시군구 코드를 붙인다. 광주는 광주 밖 건물에만 붙인다.
- **수치지도의 행 번호.** 서울 건물 596채는 수치지도에 고유번호(UFID)가 비어 있어 원본 파일의 행 번호를 `ngii/row<번호>`로 쓴다. 수치지도의 판을 바꾸면 행이 밀려 같은 번호가 다른 건물을 가리킨다. 판을 바꿀 때 운영 DB와 배포 파일에서 이 번호로 저장한 건물 설정과 명소 연결을 새 번호로 옮긴다. [번호 식](../src/shared/buildings/contract.mjs)
- **동네 이름.** `areaDigits`가 2인 도시(서울 행정동 427개)는 칸마다 이름 번호 두 글자를 쓰고 `areas.json`에 `"digits": 2`를 적는다. 광주는 한 글자 그대로다.
- **빌드 입력.** 건물(`buildings.ndjson.gz`)과 상가(`shops.ndjson`)는 한 줄에 하나(NDJSON)다. 나누기 단계는 한 줄씩 읽어 조각별 파일에 256줄씩 덧붙인다. 광주의 전체 파일은 [변환 도구](../game-map/tools/geography/ndjson.py)로 같은 순서의 줄 파일로 바꾼다. 서울처럼 큰 원천은 [도시 원천 자르기](../game-map/tools/geography/collect_city.py)가 빌드 범위만 한 번 읽어 건물·상가·등고선·거리 시설 줄 파일을 만들고, 조각은 자기 범위만 읽는다. OpenStreetMap 조각 추출본은 [국가 추출본에서 자르기](../game-map/tools/geography/osm_tiles.py)로 만든다. 편집 API의 `map?bbox=`와 같은 내용(상자에 점이 든 길, 그 길의 모든 점, 그 길을 담은 관계, 지도가 쓰는 태그)이다.
- **서울 랜드마크.** 숭례문·광화문(2층 성문, 광화문은 홍예 3개)·보신각(2층 누각)·N서울타워·남산팔각정·남산 봉수대·남산 케이블카(두 정류장 사이 비탈 위 12m 이상)·명동대성당·문화역서울284·청계광장 스프링·세종대왕상·이순신장군상·백범 김구 동상·안중근 유묵비 두 기·남대문시장 1번 출입구·남인사마당 표석·북인사마당 붓 조형물과 공원 시설(운동기구·정자·놀이터·바닥분수) 415곳을 [랜드마크 목록](../game-map/geodata/cities/seoul/landmarks.json)에 둔다. 광주 코스의 촬영 지점 목록과 같은 줄 형식이고 지도는 두 목록을 함께 읽어 같은 모형을 세운다. 위치는 OpenStreetMap 외곽 중심·기록점·보행로와 경계의 교차점 또는 출처가 있는 좌표를 쓴다. 사진에서 정한 크기는 표현값으로 기록한다. OpenStreetMap 전통 건물 중 1,500㎡가 넘는 것(궁·고택 전체를 한 채로 그린 운현궁 9,343㎡ 등)과 건축물대장 기와 건물 중 600㎡가 넘는 것은 한옥 지붕을 얹지 않는다(가장 큰 전각인 근정전이 약 1,200㎡, 광주 한옥 지붕 최대 413㎡). 광화문광장·서울광장처럼 OpenStreetMap이 `place=square`로 그린 광장은 보도 포장을 깐다. 흥인지문은 OpenStreetMap 성문 외곽(w320783808)과 옹성 외곽(w765957003), 국가유산청 기록의 2층 문루·정면 5칸·측면 2칸·우진각지붕을 따르며, 사진 비례로 잡은 홍예 너비 4.2m·높이 4.8m와 옹성 석벽 높이 4.2m·여장 높이 1.05m·두께 0.65m는 표현값이다. 동대문디자인플라자는 조각 건물층의 OpenStreetMap 관계 r10647068 외곽과 서울시 건축물대장 표제부(OA-22424, 을지로7가 143·을지로 281)의 높이 29m(지상 4층·지하 3층, 연면적 82,464.1㎡)를 쓰며(OpenStreetMap 높이 20m보다 높다), 기념관 쪽 낮은 지붕·잔디언덕·아래 열린 통로·알루미늄 패널은 사진과 배치도를 바탕으로 그린 표현값이다. [OpenStreetMap](https://www.openstreetmap.org/relation/10647068) · [서울시 대관 안내서](https://culture.seoul.go.kr/culture/bbs/B0000000/view.do?menuNo=200050&nttId=3339&pageIndex=) · [버트랑 준공 사진](https://www.virgilebertrand.com/work/dongdaemun-design-plaza) 봉은사 대웅전(w338284135)·법왕루(w338284128) 등 전각 11동은 OpenStreetMap 외곽에 한옥 기와지붕을 얹는다. [전용 모형](landmarks/FAITH-CANON.md#봉은사)이 이어진 전각은 그 모형만 서고, 받지 못하면 이 모형이 선다. 대웅전·법왕루·선불당·미륵전과 진여문에는 팔작지붕을 그린다. 진여문은 OpenStreetMap 외곽(w382059900, 약 17.0m × 15.8m)과 통로(w382059901)를 따라 봉은사로 쪽을 향한다. 미륵대불은 OpenStreetMap 기록점(n3453489899)과 방위각 130°에 세우고, 서울시가 소개한 23m를 광장 바닥부터 보개 꼭대기까지 적용한다. 진여문의 처마 높이 5.35m와 지붕 높이 약 9.3m, 전각의 벽·지붕 높이와 대불의 연꽃대좌·법의·보개 비례는 사진을 바탕으로 잡은 표현값이다. [OpenStreetMap 진여문](https://www.openstreetmap.org/way/382059900) · [OpenStreetMap 미륵대불](https://www.openstreetmap.org/node/3453489899) · [서울시 진여문·대웅전·미륵대불 사진](https://mediahub.seoul.go.kr/archives/2015919) [만들기](../game-map/tools/geography/seoul_landmarks.py) · [모형](../game-map/src/world-real/seoul-landmarks.js) 삼성 조각 랜드마크의 부위별 치수·색·재질과 근거 사진은 [삼성 랜드마크 부위 표](landmarks/SAMSEONG-LANDMARKS-CANON.md)에 있다. 삼성 조각은 코엑스 컨벤션센터 39.02m(5층)·기존 컨벤션센터 28.5m(4층), 트레이드타워 227m(54층), 아셈타워 171.28m(41층), 그랜드 인터컨티넨탈 서울 파르나스 111.63m(33층), 파르나스타워 183.48m(38층), 코엑스 신한카드 아티움 39.9m(6층)를 그린다. GIS건물통합정보 외곽과 삼성동 159·159-8의 표제부 높이를 쓴다. [서울시 건축물대장 표제부 OA-22424](https://data.seoul.go.kr/dataList/OA-22424/S/1/datasetView.do) 트레이드타워는 OpenStreetMap w74056379의 55층·228m와 대장의 층수·높이가 다르다. 파르나스는 GIS 28014로 두 동의 공통 저층부를 그리고 OpenStreetMap w74056390·w837196098로 두 상부를 나눈다. 저층부 22m, 트레이드타워 정상부의 18m 후퇴와 유리 외벽 격자는 사진을 따른 표현값이다. 강남스타일 말춤 조형물은 코엑스 동쪽 광장 n5889967085에 가로·세로 8.3m, 높이 5.3m로 놓는다. 현대 GBC는 공사 구역 w503541776에 가림막 3m, 크레인 2대, 터파기 비탈을 그린다. 터파기 단차 3.47m는 지형 위 모형의 표현값이다. 삼성역 5·6번 출구 앞 밀레니엄 광장(w74056399)은 w838309249를 따라 계단과 난간을 그린다. 영동대로는 OpenStreetMap 양방향 차도(w218790194·w218877834)의 기존 도로면을 쓰고 코엑스사거리 n7375539681에 목록 항목을 둔다. 국가무형유산전수교육관(민속극장 풍류)·강남구민회관·송파어린이도서관·백암아트홀·개포하늘꿈도서관·한국문화의집·송파문화원·뚝섬 자벌레도 삼성 조각에서 그린다. 개포하늘꿈도서관(w1457457511)과 자벌레(w275617366)는 GIS에서 해당 외곽이 없어 OpenStreetMap 외곽과 대장 높이 19.4m·27m를 쓴다. 높이가 비어 있는 백암아트홀과 송파문화원은 대장 층수 6층·2층을 바탕으로 19.8m·7m로 그린다. [무역센터 전경](https://data.si.re.kr/photo/06a03303db72000) · [파르나스타워 사진](https://www.aurum.re.kr/Bits/BuildingDoc.aspx?mm=4&num=7011&ss=1) · [말춤 조형물 사진](https://v.daum.net/v/20250717070207307) · [GBC 현장 전경](https://gbc-monitoring.co.kr/fieldInfo) · [밀레니엄 광장 사진](https://business.coex.co.kr/square/introduction/millennium/) · [삼성 모형](../game-map/src/world-real/samseong-landmarks.js)
  서울 건물 [설정 목록](../game-map/public/cities/seoul/buildings/current.json)에 762조각이 있다. 먼저 있던 146조각에는 설정과 명소만 더했다. [제작기](../game-map/tools/factory/README.md)의 설정 목록, 구역별 공개 기록, [건물 원천 대조](#자료값과-표현값), 실제 화면 검사를 구분한다.
- **운영자가 고친 건물.** 관리자 건물 편집기에서 올린 설정은 배포 파일을 바꾸지 않는다. 지도는 첫 로딩에 `/api/map/buildings/seoul/edits`를 한 번 읽어 고친 조각의 목록을 받고, 그 조각만 고친 건물 파일을 받아 배포 파일의 값에 [항목별로 겹친다](../game-map/src/mapped/building-settings.js). 목록이나 파일이 3초 안에 오지 않으면 배포 파일로 그린다. 편집기의 초안도 같은 함수로 배포 파일의 값에 겹친다. [발행](../src/shared/buildings/publish.mjs) · [발행한 값이 지도에 나오는지 보는 검사](../verification/check_buildings.py)

### 서울 조각 검사

- [구역 장면 검사](../game-map/src/seoul-scene.test.js)는 2D 지도가 여는 모든 서울 구역의 해시와 지물 경계를 확인한다. [도로 기록 변환](../game-map/tools/factory/layers/records.py)이 `hump_area`에 저장한 과속방지턱의 중심·방향·길이·폭은 [장면 로더](../game-map/src/mapped/contract.js)가 닫힌 직사각형으로 복원한다. 원래 경계가 있으면 그대로 검사한다. 방향과 길이가 잘못됐거나 경계의 일부만 있으면 구역 검사를 실패로 기록한다.
- 법정동과 조각은 일대일로 대응하지 않는다. 신길동은 50m 법정동 격자에서 영등포·동작 제작 구역의 10개 조각에 걸친다. 첫 화면의 행정동 이름만으로 구역을 고르지 않는다.
- [조각별 제작 기록과 게임 대조](../verification/check-seoul-inventory.mjs)에서 동별 건물은 전투 지도가 건물 기준점에 붙인 법정동 번호로 센다. 동별로 조각 전체의 건물 수를 더하지 않는다. 지명이 같은 동은 번호로 나눈다. 50m 격자에 걸친 조각과 동 경계 안에 건물이 선 조각을 구분한다.
- 사진을 보고 적은 외관, 개별 모형이 대신하는 건물, 제작기가 만든 부품, 한옥과 측량 교정을 구분한다. 사진 목록에 있는 키, 실제 적용된 외관, 실물과 대조한 결과를 따로 센다. 제작 기록과 공개 기록이 빠진 곳도 따로 남긴다. 화면 한 장으로 이웃 조각까지 판정하지 않는다.
- 원천 파일의 판본과 해시, 건물 번호별로 채택한 외곽·높이·층수와 근거를 확인한다. 충돌하면 브이월드의 유효한 값을 우선한다. 어림값과 외벽 표현은 실측과 구분한다.
- 조각의 건물·차도·보도·나무를 셀 때 도로망과 차도 면을 따로 센다. 원천에 도로가 없는 물과 산지를 시가지의 차도 누락과 구별한다.
- 기존 서울 조각의 도로를 보완할 때는 국토지리정보원 도로면 A0010000과 교통섬 A0160024의 해시를 자료 등록부와 대조한다. 길 그림이 그리는 기존 차도와 횡단보도, 보도·자전거길, 교량·물, 주차장과 건물 자리는 보존한다. [도로면 대조](../game-map/tools/factory/layers/road_gaps.py)에서 남은 면적과 추가한 면적을 따로 기록한다. 좌표를 복원해 대조하고 같은 카메라에서 전후 화면과 길 그림의 차도·보도·자전거길을 각각 확인한다.
- 화면을 새로 열 때와 같은 탭에서 이동할 때를 각각 검사한다. 출발 위치와 실제 이동 위치, 시각, 조각 번호, 받은 파일, 보이는 건물·도로·나무, 렌더링 오류와 화면을 기록한다. 먼 땅이 가까운 조각을 대신한 채 남거나 프레임이 멈추면 실패다. [이어진 지도](RENDERING-STRATEGY-CANON.md#이어진-지도) · [제작과 검증 순서](../.agents/skills/build-locationquest-region/SKILL.md)

### 서울의 명소별 모델
  잠실(조각 27개, 건물 21,008채)은 [건물 자동 제작기](../game-map/tools/factory/README.md)로 만들고 모형이 있는 명소의 자리는 [잠실 명소 목록](../game-map/geodata/cities/seoul/landmarks/jamsil.json)에 둔다. 롯데월드타워와 롯데월드몰이 선 땅의 작은 기록(출입구, 타워 밑 판, 한 필지에 적힌 192m 상자)은 모형이 대신한다. 올림픽 주경기장은 수치지도 외곽(B0010000000RQOL57)의 관중석 안팎을 따르고, 서쪽 조각의 같은 건물(r20348235)은 그리지 않는다. 세계평화의문 날개 지붕의 폭 62m·깊이 37m·높이 24m는 올림픽공원 자료다. 사진에서 정한 표현값은 롯데월드 실내 어드벤처의 초록 지붕·유리 둥근 천장·붉은 세로 띠, 잠실체육관의 처마 16m·꼭대기 27m(GIS의 41m는 같은 필지의 두 체육관이 함께 쓰는 값이다), 한성백제박물관의 벽돌색이다. 올림픽대교 주탑(높이 88m, 케이블 24개)은 강물 위 상판의 가운데에 세운다. 잠실철교는 상판 기록이 북쪽 끝에만 있어 옆 도로 상판의 높이로 선로와 교각을 잇고, 강을 건너는 긴 상판에 경간 기록이 없으면 교각을 약 55m마다 세운다. 호수나 못이 이미 OpenStreetMap 외곽으로 절반 넘게 그려져 있으면 수치지도의 같은 못은 더하지 않는다. 이름·용도·층수·거리가 맞는 건물이 없는 명소는 [잇지 않고](landmarks/CHEONGNYANGNI-CANON.md#명소-잇기) 그 자리의 건물은 자기 외벽으로 선다. [올림픽공원](https://www.ksponco.or.kr/olympicpark/menu.es?mid=a20501030000) · [잠실 모형](../game-map/src/world-real/jamsil-landmarks.js)

  | 잠실 지물 | 자료값과 표현값 |
  | --- | --- |
  | 롯데월드 실내 어드벤처·판매시설 | w26281660 안의 A/D 50.25m와 판매시설 2동 각 34m를 GIS 외곽과 대장 높이로 그린다. 어드벤처의 유리 지붕 단차는 표현값이다. |
  | 잠실체육관·한성백제박물관 | GIS 11710-17514·11710-25024 외곽을 쓴다. 체육관의 대장 높이 41m는 같은 터의 두 체육관이 함께 쓰는 값이어서 사진에서 잰 27m로 그린다. 박물관은 대장 높이 15.2m를 쓴다. |
  | 서울아산병원 | GIS의 동관 80.2m·서관 57.4m·신관 72.08m·별관동 19.18m를 각각 그린다. |
  | 매직캐슬과 놀이기구 | 성은 w714737958에 둔다. 자이로드롭은 롯데 자료의 70m를 쓰고 자이로스핀은 기록점 n13686835405에 둔다. 나머지 크기는 표현값이다. [롯데 자료](https://www.lotte.co.kr/upload/post/magazine/190212105847790.pdf#page=20) |
  | 서울올림픽기념관·석촌호수 아뜰리에·소마미술관 | 기념관은 파크텔 옆 저층 GIS 외곽 11710-23175에 세운다. 아뜰리에는 GIS 11710-18258과 대장 높이 8.27m를 쓴다. 소마미술관은 r6185424에 둔다. [서울올림픽기념관 사진](https://www.much.go.kr/cooperation/net/oly.do) |
- **경기장 다섯 곳.** 서울월드컵경기장, 목동종합운동장 주경기장, 목동야구장, 효창운동장, 잠실야구장은 [경기장 목록](../game-map/geodata/cities/seoul/landmarks/stadiums.json)의 자리에 관중석이 있는 모형으로 세운다. 관중석의 안팎은 건물 기록의 외곽과 구멍을 따른다. 관중석은 깊은 쪽일수록 높다. 같은 경기장을 나눠 적은 기록은 모형이 대신한다. 잠실야구장은 지도 기록에 없어 수치지도 외곽(B0010000000RQOKTU)으로 [새 건물 목록](../game-map/tools/factory/run/new-buildings.json)에 넣는다. [경기장 모형](../game-map/src/world-real/stadiums.js)

  | 경기장 | 자료값 | 표현값 |
  | --- | --- | --- |
  | 서울월드컵경기장 | 최고 높이 49.4m, 지상 6층([서울시설공단](https://sisul.or.kr/open_content/worldcup/introduce/history.jsp)). 막 지붕([국가기록원](https://theme.archives.go.kr/next/worldCup2009/openStadium.do)) | 기단 9m, 두 단 관중석, 지붕 안쪽 테의 높이, 돛대 16개 |
  | 목동종합운동장 주경기장 | 3층, 본부석 지붕의 외곽(GIS 11470-30470) | 바깥벽 6.5~14.9m, 본부석 지붕 19m, 조명탑 4개 |
  | 목동야구장 | 3층, 관중석 지붕의 외곽(GIS 11470-117770) | 바깥벽 3.9~16.2m, 관중석 지붕 18m, 조명탑 4개 |
  | 효창운동장 | 외곽(OSM r4147859) | 바깥벽 8.9~9.6m, 본부석 지붕 11m, 조명탑 4개 |
  | 잠실야구장 | 외곽, 3층 | 바깥벽 6.7~27.6m, 띠 지붕, 조명탑 6개 |

  월드컵경기장을 뺀 네 곳은 높이를 적은 자료가 없다. 높이, 좌석 색, 조명탑의 자리와 높이(39m)는 사진을 보고 정한 표현값이다.
- **종로·광화문.** 이름 있는 건물 24동(OSM 외곽과 대장·OSM 높이)과 광화문 월대·해치·12·23분수·세종대왕상 앞 과학기구·거북선은 [종로·광화문 랜드마크](JONGNO-LANDMARKS-CANON.md)가 부위·치수·색과 자료값·표현값을 정한다. 외곽 안의 옛 GIS 필지 조각(D타워 자리 37개 등)은 모형이 대신한다.

  홍대 구역은 홍익대학교 정문 홍문관, KT&G 상상마당 홍대, 마포평생학습관, 레드로드 광장 피크닉 탁자, 경의선숲길의 선형 벤치 7곳과 자전거 거치대 1곳을 목록에 둔다. 2026-12-11 OpenStreetMap 추출본과 남산·강남·동대문·홍대 장소 목록으로 다시 만든 서울 목록은 405행이다. 기존 생성 규칙으로 고른 공원 시설 351곳을 포함한다. 건물은 GIS건물통합정보(AL_D010_11)와 서울시 건축물대장 표제부(OA-22424)를 대조한다. [홍대 모형](../game-map/src/world-real/hongdae-landmarks.js) 2026-12-13부터 홍대 건물 26곳과 거리 지물의 자리·외관은 [홍대 건물 외관](landmarks/HONGDAE-CANON.md)의 부위 표를 따르고, 구역 행은 `geodata/cities/seoul/landmarks/hongdae.json`에 있다.

  | 홍대 지물 | 자료값과 표현값 |
  | --- | --- |
  | 홍익대학교 정문(홍문관) | GIS 24814와 [OSM 건물 w1441620363](https://www.openstreetmap.org/way/1441620363). 표제부 상수동 72-1의 16층·64.75m를 쓴다. [연결부 w1252834302](https://www.openstreetmap.org/way/1252834302)의 바닥 20m·지붕 45m, 좌우 동 w1252834300·w1252834301, 타워 w168370555를 따라 통로를 연다. 밝은 석재와 녹청색 띠창은 사진에서 읽었다. [홍익대 사진](https://photo.hongik.ac.kr/photo/index.do?articleNo=281&mode=view) |
  | KT&G 상상마당 홍대 | GIS 28241, [OSM w299797614](https://www.openstreetmap.org/way/299797614), 표제부 서교동 367-5의 7층·28.1m를 쓴다. 어울마당로와 잔다리로에 면한 벽에 회색 노출 콘크리트, 깊이 0.52m의 곡선 개구부, 유리와 가로 살을 그린다. [외관 사진](https://weekly.cnbnews.com/news/article_print.html?no=143600) |
  | 마포평생학습관 | 홍대 장소 목록의 구역 상자 안 랜드마크 한 곳이다. GIS 2402, [OSM w298530917](https://www.openstreetmap.org/way/298530917), 표제부 서교동 341-1의 5층·26.9m를 쓴다. 회색 석재 외벽과 출입구 유리 면을 그린다. [서울시 외관 사진](https://mediahub.seoul.go.kr/archives/2012241) |
  | 어울마당로·홍대입구역 앞 광장 | 보행 광장 면은 [OSM w1275790934](https://www.openstreetmap.org/way/1275790934)·w1275296586·w1275296596, 벤치는 n6411666356을 기존 지물 층에서 읽는다. 7번 출구 쪽 피크닉 탁자는 [OSM n6411666804](https://www.openstreetmap.org/node/6411666804)에 놓는다. 탁자 너비 1.68m·상판 높이 0.73m는 표현값이며 긴 쪽을 광장 가장자리와 나란히 둔다. |
  | 경의선숲길 연남동 구간 | [OSM w477482749](https://www.openstreetmap.org/way/477482749)의 `leisure=park` 면을 기존 녹지 층에서 읽는다. `-18_0`, `-18_-1`, `-19_-1`에서 녹지 면으로 잘린다. 선형 벤치는 OSM w605263231·w605263234·w605263257~w605263260·w605545319, 거치대는 w605545321을 쓴다. 벤치 깊이 0.48m와 좌판 중심 높이 0.42m, 거치대 높이 0.71m는 표현값이다. [서울시 공원 안내](https://parks.seoul.go.kr/park/detailView.do?pIdx=1383) |
  | 광장무대·여행무대·출구 앞 조형물 | 구의회 지도에서 무대 구역을 확인했다. OpenStreetMap 추출본에는 두 무대와 출구 앞 조형물의 위치를 특정할 점이나 외곽이 없다. [마포구의회 위치도](https://council.mapo.seoul.kr/attach/record/MAPO/appendix/a09/A0008548.pdf#page=5) · [마포구 여행무대 사진](https://www.fnnews.com/news/202404251444208097) |
  | 경의선숲길 옛 철길 | 서울시 사진에서 남은 선로를 확인했다. 연남동 공원 면과 교차하는 OpenStreetMap 철도선은 지하 현행 노선이다. 지상에 남은 레일의 선형은 추출본에 없다. [서울시 현장 사진](https://mediahub.seoul.go.kr/archives/2017162) |

  강남의 대표 건물 네 곳, 도산공원 입상과 묘소도 같은 목록에 둔다. 공원 시설은 남산과 강남 장소 목록을 읽고 기존 212곳에 66곳을 더한다. 건물은 GIS 외곽을 따라 벽을 세우고 지붕의 최고점을 건축물 높이에 맞춘다. 외벽·유리·지붕은 조각마다 한 메시로 그린다. [강남 모형](../game-map/src/world-real/gangnam-landmarks.js)

  | 지물 | 위치·외곽·방향 근거 | 높이와 표현값 |
  | --- | --- | --- |
  | 도산안창호기념관 | [OSM 기념관 점 368635852](https://www.openstreetmap.org/node/368635852), [건물 외곽 608019614](https://www.openstreetmap.org/way/608019614), GIS건물통합정보 11680000053690. 서울시 보행자 출입구 OA-21699 B0348_001 쪽으로 정면을 둔다. | 높이 7.35m. 금속 외벽 패널과 스테인리스 지붕을 그린다. 지붕 앞뒤 높이 차 1.35m와 유리 입구 폭은 표현값이다. [강남구의회 현황 사진](https://www.gncouncil.go.kr/attach/council_text/319/319_2_5.pdf#page=12) · [설계자 도면과 마감표](https://masilwide.smilecast.co.kr/Image/backissues/V34-359.compressed.pdf#page=45) |
  | 도산 안창호 선생상 | [OSM 입상 점 5761152203](https://www.openstreetmap.org/node/5761152203). [중앙 원형 광장으로 들어가는 길 608019617](https://www.openstreetmap.org/way/608019617) 쪽을 향한다. | 2003년 재건립 기록의 본상 너비 1.3m·높이 4m, 좌대 너비 2.2m·높이 1.8m를 쓴다. 좌대 깊이 1.85m와 뒷짐을 진 자세, 엉덩이까지 오는 양복 상의는 서울시 사진을 바탕으로 잡은 표현값이다. 둘레는 사진대로 반지름 10m의 돌 포장 원형 광장과 그 가장자리 경계석, 앞쪽의 길이 7.6m 낮은 단을 깐다. 광장 가장자리(반지름 8.7m)에는 앞 단 쪽을 비우고 벤치 다섯 개와 화단 다섯 개를 번갈아 둔다. 좌대는 낮은 받침 위의 밝은 화강암 한 덩어리(`#c9c4b9`)로, 재건립 기록의 2.2×1.8m 대신 서울시 사진에서 잰 비례(폭 = 상 높이의 0.75, 높이 = 0.4)에 따라 폭 3.0m·깊이 2.5m·높이 1.6m로 그린다(조정자 판정 2026-12-13), 본상의 어깨 폭은 사진에서 잰 좌대 폭의 0.52배(약 1.15m), 상의 여밈·깃·단추를 얕게 새긴다. 청동색은 `#9d9883`, 금속성 .18이다(한낮 역광에서도 정면이 읽히게). 광장 반지름과 단의 길이는 사진을 바탕으로 잡은 표현값이다. 몸은 돌린 단면(외투·머리)과 굽은 관(다리·팔)으로 짓는다. [입상·묘소 모형](../game-map/src/world-real/gangnam/dosan.js) [서울시 입상 사진](https://mediahub.seoul.go.kr/uploads/mediahub/2024/01/hhJmIVIBUhjCvitlrCcxFEflaDJbIJbz.png) · [재건립 규격](https://www.seoul.co.kr/news/2003/05/13/20030513020008) |
  | 안창호와 이혜련 묘소 | [OSM 기념비 점 5761152204](https://www.openstreetmap.org/node/5761152204)(묘소 앞 비석)에 세우고 [진입로 608019615](https://www.openstreetmap.org/way/608019615)를 바라보게 둔다. 국토지리정보원 수치지도는 읽지 않는다. | 봉분 약 5×3.45m, 봉분 높이 1.52m, 상석 너비 2.4m, 묘비 높이 1.57m는 사진 비례로 정한 표현값이다. [서울시 봉분 사진](https://mediahub.seoul.go.kr/uploads/mediahub/2024/01/BgSDrQvFVUqmhUaDucAUglnTEvhZMDQN.png) |
  | 국립중앙도서관 본관 | [OSM 본관 점 5735953082](https://www.openstreetmap.org/node/5735953082), [여러 동이 이어진 외곽 256787242](https://www.openstreetmap.org/way/256787242). 점을 포함하는 GIS 11650000135360 외곽에 본관을 세우고, 전면은 OA-21699 B0506_001이 있는 반포대로 쪽이다. | GIS 11650000143390의 본관 지상 7층을 층수 환산 규칙으로 23m에 놓고, 낮은 연결부에는 GIS 11650000135360의 12.6m를 쓴다. 사진대로 전면은 1.6m 깊이의 돌기둥(약 6.8m 간격)과 그 사이 유리벽, 층마다 가는 금속 가로대를 두고, 높이 80%부터 꼭대기까지 몸체보다 4.5% 넓게 내민 다락층에 가는 띠창 한 줄을 둔다. 기둥 깊이·간격과 다락층의 내밂은 사진을 바탕으로 잡은 표현값이다. [도서관 본관 전경](https://nl.go.kr/resource/templete/nl/img/sub/1f01.jpg) · [본관 시설 현황](https://www.nl.go.kr/NL/contents/N50106012000.do) |
  | 서초문화예술회관 | [OSM 외곽 175353456](https://www.openstreetmap.org/way/175353456), GIS 11650000068870. 정면은 강남대로의 북동쪽 광장을 향한다. | 4층·22.8m 외곽에 평지붕을 얹는다. 높이 5.15m의 ㄱ자 전광판과 폭 3.1m의 유리 승강기를 표현한다. [서초구 2025년 외관 사진](https://mbook.newstool.co.kr/daumeditor/images/2025/04/30/10/59/08_img1.jpg) · [서초구 개보수 기록](https://seocho.newstool.co.kr/view.php?aid=15951&eid=8939) |
  | 한전아트센터·전기박물관 | [OSM 공연장 점 13805209954](https://www.openstreetmap.org/node/13805209954), [박물관 점 368734562](https://www.openstreetmap.org/node/368734562), [복합 건물 외곽 379417019](https://www.openstreetmap.org/way/379417019). GIS 11650000024840·061840·198990·221910 외곽을 쓰고 OA-21699 B0514의 북쪽 입구 쪽으로 유리 전면을 둔다. | 대장은 미술관 외곽 셋(11650000061840·198990·221910)에 17층·92.43m, 전력문화회관 외곽(11650000024840)에 17층·55m를 준다. 사진에서 한전아트센터 간판을 단 탑은 앞의 곡면 유리 홀 높이의 약 다섯 배라 92.43m 탑과 16.6m 홀에 맞으므로, 탑은 미술관 외곽 서쪽 위 38×28m 들인 동(92.43m), 미술관 외곽은 16.6m 홀, 55m 외곽은 층마다 띠창을 낸 사무동으로 그린다. 홀의 북서쪽 정면은 최대 6m(정면 길이의 8%) 바깥으로 휜 유리와 2.2m 간격 가로대, 탑은 3m 간격 세로 지느러미와 꼭대기의 빛나는 간판 띠다. 휨 깊이·지느러미 간격·간판 띠 높이 3.2m는 표현값이다. [한국전력 외관 사진](https://www.kepco.co.kr/assets/images/pages/media/artcenter_img_02.webp) · [GS건설 전경](https://gsenc.com/FileUpload/Bbs_New/2025%20GS%EA%B1%B4%EC%84%A4%EB%B8%8C%EB%A1%9C%EC%96%B4_2.pdf#page=47) |
  | 강남대로 미디어폴 | 강남구 자료는 강남역에서 신논현역까지 760m 구간에 18기를 기록한다. OpenStreetMap 서울 추출본과 서울시 시설물·지주 자료에서 미디어폴 개별 위치를 찾지 못했다. | 서울시의회 자료의 규격은 1.6×1.5×10.9m다. 지도에 추가한 기둥은 0기다. [강남구 보도자료와 사진](https://www.gangnam.go.kr/board/B_000031/1072536/view.do?mid=ID01_0313&pgno=281) · [서울시의회 운영 현황](https://ms.smc.seoul.kr/attach/record/SEOUL/appendix/a11/A0067596.pdf#page=9) |

  동대문 장소 목록(`dongdaemun-places.geojson`)의 랜드마크 72곳 중 외관을 식별할 수 있는 건물 10곳을 골랐다. 목록 밖의 평화시장·동대문종합시장·광장시장과 체험관이 속한 서울풍물시장을 별도로 추가한다. 위치는 서울 OpenStreetMap 2026-12-11 추출본과 GIS건물통합정보(AL_D010_11)를 대조했다. 동대문종합시장과 평화시장은 동·서 지도 조각이 각각 자기 건물을 그린다. 공공건물 모형은 GIS 외곽과 높이를 가져온다. 시장의 정면 방향·색·간판 띠와 아케이드 입구 치수는 사진에서 정한 표현값이다. [서울 공공건물 모형](../game-map/src/world-real/gangnam-landmarks.js)

  | 새 지물 | OpenStreetMap과 GIS건물통합정보 번호 | 높이와 표현값 |
  | --- | --- | --- |
  | 평화시장 | 동·서동 [OSM 628936822](https://www.openstreetmap.org/way/628936822)·[759409643](https://www.openstreetmap.org/way/759409643), GIS 11140000139290·11140000061990 | GIS 높이 누락. OSM 3층을 9.9m로 환산했다. 청계천 쪽에 수평 띠창과 청회색 간판 띠를 둔다. [서울연구원 외관 사진](https://data.si.re.kr/photo/05x10205cd7000) · [서울미래유산](https://futureheritage.seoul.go.kr/futureHeritageMeet/futureHeritage/view.do?htNo=458) |
  | 동대문종합시장 | 시장 [OSM 358098018](https://www.openstreetmap.org/way/358098018), GIS 11110000090280·11110000053990·11110000061690. 서쪽 D동 조각은 GIS 외곽 안 좌표를 쓴다. | GIS 본동 27.7m, D동 저층 외곽 10.2m. 하천 쪽 창과 간판 띠를 그린다. [서울미래유산 A·B·C동 사진](https://futureheritage.seoul.go.kr/futureHeritageMeet/futureHeritage/view.do?htNo=479) · [D동 사진](https://futureheritage.seoul.go.kr/futureHeritageMeet/futureHeritage/view.do?htNo=483) |
  | 광장시장 | 시장 [OSM 607083156](https://www.openstreetmap.org/way/607083156), 창경궁로 입구 [OSM 8299072710](https://www.openstreetmap.org/node/8299072710), GIS 11110000209130 | GIS 2층 환산 높이 7m. 황갈색 벽과 창경궁로 쪽 아치를 그린다. 아치는 벽면에 표시하며 최대 폭 8m, 전체 높이 4.35m다. [서쪽 정문 사진](https://commons.wikimedia.org/wiki/File:Gwangjangmarket_mainentrance.jpg) · [서울역사아카이브 지붕 아케이드](https://museum.seoul.go.kr/archive/archiveNew/NR_archiveList.do?ctgryId=CTGRY617&subCtgryId=CTGRY620&type=A) |
  | 서울풍물시장 | 시장 [OSM 416556412](https://www.openstreetmap.org/way/416556412), GIS 11230000367180 | GIS 외곽은 옛 숭인중학교 이름으로 남아 있다. 서울시가 기록한 시장 2층에 맞춰 높이 6.8m를 쓴다. 시장 입구 쪽에 색을 나눈 간판 띠를 둔다. [동대문구 입구 사진](https://memory.ddm.go.kr/items/show/61) · [서울시 시설 자료](https://www.kbiz.or.kr/download.do?fleDwnDs=bbsAttachFile&orgalFle=eab3b5eab3a0ebacb828ed928debacbcec8b9cec9ea5292e706466&saveFle=177061200133892223.pdf&seq=89964#page=2) |
  | 드라마센터 | 공연장 [OSM 13805210307](https://www.openstreetmap.org/node/13805210307), GIS 11140000156470. 출입구 점과 극장 본체가 지도 조각 경계 양쪽에 있어 극장 외곽 안 좌표를 쓴다. | GIS 16m. 갈색 벽과 낮은 띠창을 그린다. [서울문화재단 외관 사진](https://magazine.sfac.or.kr/html/content_view.asp?CateMasterCd=200&CateSubCd=2102&PubDate=201909) |
  | 삼일로창고극장 | 극장 [OSM 13805210289](https://www.openstreetmap.org/node/13805210289), GIS 11140000002110·11140000055190 | GIS 8.17m·7.13m. 창고와 연결 건물의 붉은 벽과 어두운 지붕을 그린다. [서울기록원 외관 사진](https://archives.seoul.go.kr/upload/contents/2023/1218/104438988.pdf#page=12) |
  | 소월아트홀 | 공연장 [OSM 468973437](https://www.openstreetmap.org/way/468973437), GIS 11200000260800 | GIS 29.94m. 따뜻한 색 벽과 유리 전면을 그린다. [리모델링 전경](https://m.go.seoul.co.kr/news/localnews/local_seoul/2022/03/18/20220318012005?cp=seoul) |
  | 전태일기념관 | 기념관 [OSM 355937418](https://www.openstreetmap.org/way/355937418), GIS 11110000184030 | GIS 23.5m. 붉은 벽과 저층 유리 입구를 그린다. [서울시 기념관 사진](https://mediahub.seoul.go.kr/archives/2018589) |
  | 충무아트센터 | 공연장 [OSM 400847810](https://www.openstreetmap.org/way/400847810), GIS 11140000189640 | GIS 43.15m. 길에서 보이는 넓은 유리 정면을 그린다. [중구문화재단 전경](https://www.caci.or.kr/Down/Board/202501/%5B%EB%B3%B4%EB%8F%84%EC%9E%90%EB%A3%8C%5D%EC%B6%A9%EB%AC%B4%EC%95%84%ED%8A%B8%EC%84%BC%ED%84%B0_%EA%B0%9C%EA%B4%80_20%EC%A3%BC%EB%85%84%2C_%EC%83%88%EB%A1%9C%EC%9A%B4_%EB%8F%84%EC%95%BD_%EC%9C%84%ED%95%9C_%EB%9D%BC%EC%9D%B8%EC%97%85_%EA%B3%B5%EA%B0%9C.pdf#page=1) |
  | 청계천박물관 | 박물관 [OSM 487580779](https://www.openstreetmap.org/way/487580779), GIS 11200000301970 | GIS 20.2m. 청계천 쪽 긴 유리 전면을 띠 모양으로 그린다. [서울역사박물관 건물 소개](https://museum.seoul.go.kr/www/intro/annexIntro/annex_19/annex_19_02.jsp?sso=ok) · [서울시 사진](https://mediahub.seoul.go.kr/archives/1504481) |
  | 아라리오뮤지엄 인 스페이스 | 미술관 [OSM 4243951690](https://www.openstreetmap.org/node/4243951690), GIS 11110000155580 | 옛 공간사옥 GIS 15.4m. 검은 벽돌의 어두운 외벽을 그린다. [한국문화원 사진](https://www.korean-culture.org/koreanet/view.do?seq=2977) |
  | 아르코예술극장 | 극장 [OSM 416291717](https://www.openstreetmap.org/way/416291717), GIS 11110000103110 | GIS 28.5m. 붉은 벽돌 벽과 저층 창을 그린다. [서울미래유산 외관 사진](https://futureheritage.seoul.go.kr/futureHeritageMeet/futureHeritage/view.do?htNo=297) |
  | 아르코미술관 | 미술관 [OSM 750371348](https://www.openstreetmap.org/way/750371348), GIS 11110000028520 | GIS 12m. 마로니에공원 쪽 붉은 벽돌 벽을 그린다. [한국문화예술위원회 외관 사진](https://arko.or.kr/artcenter/content/516) |
  | 대학로예술극장 | 극장 [OSM 357951927](https://www.openstreetmap.org/way/357951927), GIS 11110000099600 | GIS 31.93m. 어두운 벽과 저층 유리 면을 그린다. [한국문화예술위원회 외관 사진](https://www.arko.or.kr/theater/content/623) |

  | 이번에 외관 모형을 추가하지 않은 후보 | 이유 |
  | --- | --- |
  | 서울풍물시장 전통문화체험관 | 체험 시설은 시장 안에 있다. 서울풍물시장 건물 외관을 표시한다. |
  | 남산골한옥마을·운현궁·창덕궁 낙선재·북촌한옥청·창경궁·이화장 | 한옥 마을·궁·고택의 전각은 기존 지도 건물 자료로 그린다. |
  | 서울남산국악당·서울돈화문국악당 | 한옥 지붕과 낮은 벽이 외관의 특징이다. 평지붕 공공건물 모형을 적용하면 그 형태가 사라진다. |
  | 한양도성박물관·서울약령시한의약박물관·선농단역사문화관 | 서울디자인지원센터·서울한방진흥센터 내부 또는 선농단 아래 전시 공간이다. [한양도성박물관](https://museum.seoul.go.kr/www/intro/annexIntro/annex_11.jsp?sso=ok) · [한의약박물관](https://museum.ddm.go.kr/guide/guide2.php) · [선농단역사문화관](https://www.ddm.go.kr/sun/contents.do?key=1508) |
  | 떡박물관·종이나라박물관·두산아트센터 연강홀·우리소리도서관·탑골미술관(서울노인복지센터)·한국의집 민속극장·대학로극장 쿼드·홍익대 대학로 아트센터·푸르지오 아트홀·성동청소년문화의집·쇳대박물관 | 복합·공용 건물 안 시설이다. 쇳대박물관과 NC문화재단은 같은 건물로 매칭된다. |
  | 씨어터쿰·열린극장·올웨이즈씨어터·마루아트홀·북촌창우극장·스카이씨어터·대학로자유극장·단막극장·공간아울·해바라기 소극장·링크아트센터·링크아트센터드림·성균소극장·예스24아트원·예그린씨어터·엠스테이지·미마지아트센터 물빛극장·아르코꿈밭극장·드림시어터 소극장·NOL 유니플렉스·대학로티오엠·예스24스테이지 | 극장·공연장 호별 입구 또는 상가 외벽 간판이 식별점이다. |
  | 예화랑·선화랑·뮤지엄멋 (museum mut)·써드베란다·뮤지엄헤드 | 골목 전시공간과 갤러리다. 지도에서 주변 건물과 구분되는 외관 모형은 추가하지 않는다. |
  | 성동구립도서관·명보아트홀·동국대학교 박물관·NC문화재단 | 외벽에서 확인할 수 있는 기존 건물이다. 이번에는 시장과 사진으로 외관의 특징을 확인한 문화 건물을 우선했다. |
  | LG상남도서관 | 별도 도서관 건물이다. 후보 점과 GIS 외곽을 확인했고 외관 사진은 연결하지 못했다. |
  | 서울특별시교육청 동대문도서관 | 후보 좌표가 우산각공원 공중화장실 외곽에 걸린다. |
  | 국립극장 | 국립극장 후보 외곽은 단지 경계다. 현재 타일의 큰 GIS 외곽은 별관동으로 기록돼 해오름극장 높이와 외곽을 연결하지 못했다. [국립극장 배치](https://www.ntok.go.kr/ntok-en/cm/cntnts/cntntsView.do?cntntsId=2655&mi=21359) |
  | 동대문운동장기념관·동대문역사관 | 공원에 노출된 외관이 있다. 지도에는 OpenStreetMap 건물 외곽이 있고 GIS 대장 높이가 없어 기존 지도를 쓴다. [서울시 외관 사진](https://mediahub.seoul.go.kr/archives/2011680) |
  | 창신소담도서관·성동구립매봉산숲속도서관 | 창신소담도서관은 후보 점과 GIS 외곽이 어긋나고 매봉산숲속도서관은 현재 타일에 OpenStreetMap 외곽만 있다. |
  | 남산서울타워 | 기존 N서울타워 모형이 그 위치에 선다. |

  후보 72곳에 동상·비석 항목은 없다. 후보 밖의 버들다리 전태일동상은 [OSM 4800325462](https://www.openstreetmap.org/node/4800325462)에 기록된 반신상이다. 기존 동상 모형은 큰 좌상과 입상을 그려 이번 목록에는 이 반신상을 넣지 않는다. [서울시 동상 사진](https://mediahub.seoul.go.kr/archives/2018589)

  | 입구 | 위치와 방향 | 모형 |
  | --- | --- | --- |
  | 남대문시장 1번 출입구 | 37.559946, 126.976045. [중구 감성가로 사업](https://www.junggu.seoul.kr/news/content.do?cid=1429589621&cmsid=16207&mode=view)과 [시장 안내](https://namdaemunmarket.net/board/b03/10934)가 가리키는 숭례문 맞은편 진입로다. [OSM 남대문시장길 78503333](https://www.openstreetmap.org/way/78503333)과 [시장 외곽 78503350](https://www.openstreetmap.org/way/78503350)의 교차점에 길을 가로질러 놓는다. | 기존 출입구 사진을 기준으로 기둥 두 개와 상부 간판, ‘남대문시장’과 ‘1 GATE’ 글씨를 그린다. 너비 8m와 높이 5.2m는 표현값이다. 중구는 2026년 7월 게이트 정비를 발표했다. 1번의 정비 후 간판과 기둥 배치는 확인하지 못했다. [중구 제공 정비 사진](https://img4.yna.co.kr/etc/inner/KR/2026/07/07/AKR20260707023100004_05_i_P4.jpg) [1번 출입구 사진](https://jprime.ismcdn.jp/mwimgs/f/7/620mw/img_f79beceaf1efbbfe5d226611e0b5781b1946684.png) · [서울미래유산 사진 목록](https://futureheritage.seoul.go.kr/futureHeritageMeet/futureHeritage/view.do?fetchStart=1&htNo=471&searchTitle=%EB%82%A8%EB%8C%80%EB%AC%B8&srchType=title) |
  | 인사동 남쪽 남인사마당 | 37.571347, 126.987464. 인사동길 6의 ‘박자혜 산파 터’ 표석 좌표를 쓴다. 표석은 [OSM 인사동길 26658460](https://www.openstreetmap.org/way/26658460) 남단의 보행로 쪽을 향한다. [종로구시설관리공단](https://www.ijongno.co.kr/www/124) · [역사지리정보 표석 기록](https://www.hisgeo.info/wiki/index.php?title=표석_박자혜&oldid=6917) | 무릎 높이의 돌 표석과 새긴 제목. 너비 0.55m, 높이 0.6m, 깊이 0.4m는 표현값이다. [민족문제연구소 설치 사진](https://www.minjok.or.kr/archives/118106) · [2026년 현장 사진](https://www.mt.co.kr/amp/society/2026/08/15/2026081412563811872) |
  | 인사동 북쪽 북인사마당 | 37.575279, 126.983164. [OSM ‘일획을 긋다’ 외곽 1118577997](https://www.openstreetmap.org/way/1118577997)의 기록 점을 평균한다. 인사동길 26658460의 안국역 쪽 끝을 바라보는 구도를 쓴다. | 검은 붓대와 휜 붓끝, 바닥의 검은 원형 획. 높이와 획 지름은 서울시 자료대로 각각 7m, 붓대 지름 0.36m는 표현값이다. [서울시 조형물 자료와 사진](https://mediahub.seoul.go.kr/archives/169610) · [서울신문 사진](https://img.seoul.co.kr/img/upload/2008/01/09/SSI_20080109022946.jpg) |

  서울시 보행자 출입구 자료(OA-21699)와 장소 캐시에는 세 시설의 이름으로 등록된 출입구 좌표가 없다. 시장 외곽의 OSM 점에도 출입구 태그가 없다. 8번 출입구 이름이 붙은 OSM 점은 버스 정류장이다. 시장문은 위치와 사진을 연결한 1번 한 곳을 추가한다.

- **서울 원천.** 건물은 국토교통부 GIS건물통합정보 서울(AL_D010_11, 기준일 2026-12-09), 등고선은 서울 열린데이터광장 등고선(OA-22241, 1:5,000, EPSG:5174를 EPSG:5186으로 바꿔 읽음), 거리 시설은 가로등(OA-22205)·신호등 부착대(OA-15546)·도로표지(OA-15017)·전국 버스정류장의 서울 줄(15067528, 정류장 이름과 번호)이다. 도로 면(도시계획시설)·횡단보도 면·가로수·교량·지상식 소화전·보행등을 읽고, 지하철 출입구·벤치·나무는 OpenStreetMap 점으로 채운다. 하천은 기후에너지환경부 하천 면(15165046)과 OpenStreetMap 물을 함께 그린다. 터널 안 도로(`tunnel=yes`)는 서울에서 그리지 않는다(`skipTunnels`, 광주 조각은 만든 그대로). 원천의 판본과 이용 조건은 cms의 서울 원천 기록에 있다.
- **광주 층과 서울 원천.** 광주 공간정보 23종에 맞춘 서울 자료(cms 서울 원천 기록의 대조표)를 이렇게 쓴다. 등고선·도로면(도시계획 도로 면과 차선·안전지대·방향표시·노면 문자)·하천(15165046)·횡단보도·정류장·가로등·보행등·신호등·안전표지·도로표지·소화전·교량 면·가로수·과속방지턱·건축물대장은 서울 원천에서, 지하철 출입구·담장·울타리·가드레일·옹벽·지상 주차장·자전거길·공원 면은 OpenStreetMap에서 읽는다. 서초구 보안등(15128039)·동대문구 보안등(15012186)·서대문구 보안등(15128090)·안심귀갓길 보안등(OA-21696)은 광주 골목 보안등 모형을 쓴다. 서대문구 도로상 조명시설(15109206)·광진구 가로등(15070592)·송파구 조명 시설(15097746)은 광주 가로등 모형을 쓴다. 서초구 가로등 분전함(15164090)은 광주 배전함 모형을 쓴다. 중구와 마포구는 안심귀갓길 보안등을 쓴다. 추가 점은 기존 점이나 앞서 추가한 점과 2m 이내면 제외한다. 동대문구 가로등 표(15166254)는 도로명별 집계라 가로등 점은 서울시 위치 자료(OA-22205)와 OpenStreetMap에서 읽는다. 안심벨·CCTV 등 모형이 없는 안심귀갓길 시설은 제외한다. 강남구 벤치 표(15127620)는 좌표가 없어 벤치는 OpenStreetMap 점을 쓴다. 광진구 과속방지턱 점(15086272)은 서울 험프 면(A067)에서 5m보다 먼 곳만 골라 가장 가까운 차도를 가로지르는 험프 면으로 그린다. 지주(A062)는 안전표지와 신호등이 이미 기둥을 세우므로 따로 세우지 않는다. 녹지대(OA-1321)는 점과 면적만 있어 외곽을 그릴 수 없고, 중앙분리대(OA-15765)와 육교 위치현황(OA-22353)은 주소만 있는 표다. 서울 육교 공간정보(OA-21210)의 도보 링크를 0.0002° 완충 범위로 묶는다. CSV의 유형 코드로 상판·계단·승강기를 구분할 근거를 확인하지 못해 링크의 위치와 연결만 쓴다. 기존 다리와 대조할 때는 좌표 차이를 반영해 0.0001° 여유를 더한다. 서울 90개 조각 범위에서 기존 OpenStreetMap 다리나 교량 면과 겹치는 90곳을 제외한 39곳에 3D 상판과 계단을 그린다. 광주 육교 파일(15120721)은 읽지 않는다.

## 먼 땅

먼 땅과 한강, 먼 명소는 하나를 받지 못해도 나머지를 그린다. 받지 못한 것은 바로 한 번 더 받고, 그래도 안 되면 5초부터 두 배씩 늘려 60초까지 쉬었다가 다시 받는다. 첫 화면은 셋이 모두 있어야 열린다. [받는 차례](../game-map/src/world-real/far-loading.js)

서울의 먼 땅은 서울 전체의 고도, 그림, 건물 상자를 첫 로딩에서 한 번에 받는다. 첫 화면, 지도 주소, 전투로 들어오는 길이 모두 같은 파일을 받는다. 지도가 열린 뒤에는 어느 동네로 옮겨도 먼 땅 파일을 새로 받지 않는다. 투입을 기다리는 2D 지도도 같은 파일을 받아 둔다. 건물 상자는 726,105개이고 압축한 파일은 4.16MB다(2026-12-25 빌드). 남산 디오라마는 원거리 지면을 요청하지 않는다. [받는 파일](../game-map/src/world-real/far-ground.js)

[빌드 도구](../game-map/tools/pack-seoul-distance.mjs)는 건물 상자와 고도를 gzip으로 압축한다. 고도는 앞 점과의 차이를 낮은 바이트와 높은 바이트로 나눠 압축하고, 받은 뒤 원래 데시미터 단위로 복원한다. 압축본이 없는 개발 서버는 원래 파일을 받는다.

남산 조각의 지면 생성 작업자는 초기의 연속 요청 동안 같은 스크립트를 다시 받지 않게 마지막 작업 후 10초까지 유지하고 지도를 닫을 때 종료한다.

남산·종로의 확대 지도는 조각을 처음 받았을 때의 gzip 자료를 같은 조각이 화면에 남아 있는 동안만 보관한다. 확대할 때 원래 바이트 수와 해시를 다시 대조한다. 서버가 압축을 풀어 보냈으면 새로 요청한다. 확대 지면을 만들지 않는 남산 디오라마에서는 보관하지 않는다.

위에서 본 지도는 다 지은 조각을 1,600m까지 그리고, 그 너머와 아직 짓지 않은 조각의 자리에 먼 땅을 그린다. 땅에서 볼 때는 [카메라 둘레의 원](RENDERING-STRATEGY-CANON.md#벽과-땅을-넘겨주는-원) 밖과 지은 조각이 서지 않은 자리를 그린다. 조각이 없는 도시 밖도 여기에 든다. 2026-12-25까지는 도시 밖을 비워 두어, 서울 가장자리에서 800m 안의 땅과 건물이 경계선에서 끊겼다. 75m 격자에서 지은 조각에 다 덮인 칸과 그리는 끝 밖의 칸은 GPU에 보내지 않는다. 남은 칸은 네 칸씩(300m) 묶어, 화면 밖이거나 건물에 다 가린 묶음을 뺀다. 땅에서 볼 때는 눈에서 그리는 끝보다 먼 묶음도 뺀다. 묶음의 상자는 높이 자료에서 구한 그 자리의 가장 낮은 곳과 높은 곳까지다. [칸 고르기](../game-map/src/world-real/far-ground-grid.js) 지은 조각과 먼 땅이 만나는 [테두리의 벽](../game-map/src/world-real/far-ground-edge.js)(아래로 30m)도 같은 300m 묶음마다 끊어 똑같이 고른다. 조각마다 다 지었는지는 보는 지점의 조각을 가운데로 한 5×5 조각을 한 칸에 1비트로 셰이더에 넘긴다. 광주시 조각 범위의 가운데를 중심으로 한 변 38.4km(조각 범위 둘레로 동서 3.84km, 남북 4.8km)를 덮는 높이 격자 하나, 그림 하나, 건물 상자 목록 하나다. [만들기](../game-map/tools/geography/build_far_ground.py) · [그리기](../game-map/src/world-real/far-ground.js) · [안개와 그리는 끝](RENDERING-STRATEGY-CANON.md#안개와-그리는-끝)

- **높이.** 75m 간격 512×512점이다. 조각이 있는 곳은 조각의 고도 격자, 없는 곳은 Copernicus GLO-30을 쌍선형으로 읽는다. Copernicus는 건물과 숲의 높이가 섞인 표면 모형이라 광주시 밖의 먼 산과 도시에만 쓴다. 점의 34.8%가 조각에서 왔다. 파일은 데시미터 단위 uint16(512KB)이다.
- **그림.** 2048×2048(한 칸 18.75m)이다. 4096×4096으로 칠해 2×2를 평균한다. ESA WorldCover 2021 N36E126 타일에서 이 범위의 창을 잘라 쓴다(원자료 폴더 `far/`에 받은 주소, 창, SHA-256). 피복 위에 조각의 물, 잔디밭(`park`·`pitch`·`garden`·`green`, 피복이 나무인 곳은 빼고), 도로면, 주차장, 지붕을 칠한다. 숲(`wood`)은 조각이 나무를 심는 피복의 나무 칸을 그대로 둔다. 높은 건물 둘레의 땅은 높이를 18m 폭으로 흐린 만큼 최대 32% 어둡게 한다. 숲은 30%, 그 밖은 10% 폭의 덩어리 무늬를 고정 씨앗으로 곱한다. WebP 품질 82, 약 1MB다. 물 화소는 파랑이 빨강보다 큰 정도로 가려내고, 휴대폰 그림의 물가처럼 땅과 섞인 화소는 섞인 만큼만 물로 본다. 물에는 칠한 색 대신 가까운 물을 위에서 볼 때와 같은 셰이더로 그 시각의 물색을 그린다. 호수가 조각 경계에서 어두운 띠로 끊기지 않게 한다. 해 질 무렵 자유모드에서 눈이 300m보다 높아지면 산의 그늘이 검은 구멍으로 보이지 않게 옅은 하늘빛을 더한다. 700m 높이부터 다 더한다. 첫 화면과 전투에는 더하지 않는다.
- **건물 상자.** 조각의 건물 67,307채마다 외곽을 감싸는 가장 작은 직사각형의 가운데, 폭, 깊이, 방향과 건물 높이, 경사 지붕 여부를 9바이트로 담는다(605KB).
- **서울의 건물 상자.** 상자는 상세 조각이 그리는 건물마다 하나다. 지도가 조각을 열 때와 같은 차례로 남산 자료와 건물 설정을 건 뒤의 윤곽, 높이, 벽색, 지붕색을 쓴다. 벽색은 상세 벽을 멀리서 볼 때 셰이더가 내는 색, 곧 흰 벽의 밝기 한계와 창의 어두움을 셈한 색이다. [색 셈](../game-map/src/world-real/far-tones.js) 색은 벽 16가지와 지붕 16가지로 묶고, 상자마다 색 번호 1바이트를 둔다. 짙은 유리, 붉은 벽돌, 초록 지붕처럼 흔한 색에서 먼 색에도 자리를 준다. 상자는 이웃한 것끼리 차례로 놓고 자리는 앞 상자와의 차이로 적는다. 127.5m보다 높은 건물의 높이는 목록에 따로 적는다. 그리는 법은 [먼 건물 상자](#먼-건물-상자)에 있다. [파일 형식](../game-map/src/world-real/far-box-file.js) · [만들기](../game-map/tools/build-seoul-boxes.mjs)
- **파일.** `game-map/public/far/`에 `heights-<해시>.bin`, `ground-<해시>.webp`, `boxes-<해시>.bin`, `ground.json`을 둔다. 해시는 SHA-256 앞 12자리다. 지도는 처음 위에서 볼 때, 또는 땅에서 보는 지도를 처음 열 때 받는다. 높이와 그림은 GPU에 올린 뒤 페이지의 사본을 지운다.
- **한강.** 서울 조각의 강 윤곽과 수위를 먼 수면에도 쓴다. 강가의 마스크는 6m 간격으로 굽고, 상판은 조각과 같은 윤곽과 높이로 잇는다. 다 지은 조각 자리만 먼 수면과 상판에서 뺀다. 자유모드에서 눈이 300m보다 높으면 먼 수면을 지은 구역의 바깥 변 안쪽으로 한 화소 더 깐다. 빼는 판정이 화소마다 한 번이라, 변에 걸친 화소가 비어 흰 점선이 되는 것을 막는다. [만들기](../game-map/tools/build-han-distance.mjs)
- **만들기.** `build_far_ground.py <WorldCover 창 GeoTIFF> <copernicus.tif>`는 도시의 조각을 읽는다. 서울의 건물 상자는 조각이나 건물 설정을 다시 구울 때마다 `node game-map/tools/build-seoul-boxes.mjs`로 다시 만든다. 고도와 그림은 그대로 둔다. `--check`를 붙이면 상자가 지금 조각과 맞는지만 본다. 한 채라도 다르면 [시험](../game-map/src/far-tones.test.js)이 실패한다. 조각의 물 면이 줄었으면 `--dry-only`로 물색이던 자리 가운데 이제 땅인 화소만 다시 칠한다. 나머지 화소와 고도, 건물 상자는 그대로 둔다. 첫 화면을 열 때 전체 건물 자료를 먼저 받는다. 위에서 볼 때는 카메라 옆과 바라보는 곳에서 가까운 건물을 촘촘히 그린다. 먼 곳일수록 그리는 수를 줄이되 도심이 끊겨 보이지 않게 한다.

### 먼 건물 상자

조각이 맡지 않은 자리의 건물은 한 채가 상자 하나(윗면과 옆면 넷, 삼각형 10개)다. 땅에서 볼 때 벽과 상자가 바뀌는 자리는 [벽과 땅을 넘겨주는 원](RENDERING-STRATEGY-CANON.md#벽과-땅을-넘겨주는-원)이다.

- **칸.** 도시를 240m 정사각 칸으로 나누고 칸마다 상자를 이어 둔다. 보는 곳 둘레의 칸만 GPU에 올린다. 땅에서는 60m, 위에서는 240m를 움직이거나 3° 넘게 돌면 올릴 칸을 다시 고른다. 상자를 하나씩 보지 않고 칸째 옮겨 적어 한 프레임에 끝난다.
- **그릴 때 거르기.** 칸마다 그리는 끝, 조각이 선 자리, 화면 밖, 오클루전의 차례로 본다. 남은 칸은 이어진 것끼리 묶어 보낸다. 원이나 서지 않은 조각에 걸친 칸은 화소를 버리는 재질로 따로 보낸다. 2026-12-28까지는 올린 상자를 모두 한 번에 보내 삼각형이 22만 개였다.
- **상자 하나는 12바이트다.** 자리 4바이트, 폭·깊이·방향·색 4바이트, 높이와 땅의 높이와 숨김 표시 4바이트다.
- **벽.** [벽의 임포스터](RENDERING-STRATEGY-CANON.md#벽과-지붕의-세-단계)와 같은 창 그림을 읽고 같은 빛으로 칠한다. 창의 줄은 건물의 높이와 폭에 드는 층과 칸의 수로 맞춰 모서리에서 잘리지 않는다. 커튼과 저녁 불빛의 비율도 같다.
- **숨기는 상자.** 조각이 제 모형으로 그리는 건물은 그 조각이 서 있는 동안, 무너진 건물은 전투를 처음으로 되돌릴 때까지 숨긴다. 한옥과 온실은 원에서 상자로 넘어가므로 숨기지 않는다.

[칸과 거르기](../game-map/src/world-real/far-boxes.js) · [재질](../game-map/src/world-real/far-box-paint.js) · [시험](../game-map/src/far-shown.test.js)

## 수집부터 장면까지

1. **범위를 저장한다.** 위치는 WGS84 경도·위도 순서로 적는다. 자료별 파일 또는 쿼리 결과를 다운로드한다. 타일 이미지나 화면을 추출해 지형으로 바꾸지 않는다.
2. **원본을 검사한다.** 공급자 파일의 좌표계, 파일 해시, 기준일과 이용 조건을 확인한다. 기준을 모르는 좌표, 빈 응답, 중복 ID, 손상 지형은 확인 없이 채택하지 않는다. 채택된 출력은 공급자 응답이 바뀌어도 자동으로 덮어쓰지 않는다.
3. **같은 지역 미터 좌표로 바꾼다.** 지역 원점과 투영 좌표계를 고정한다. 지도 x는 동쪽, z는 남쪽, y는 위쪽이다. 원본 경위도와 높이 기준을 보존하고 범위를 자른다. 폴리곤의 여러 부품과 홀은 유지한다. 수체·길·교량을 교차해 물 위에 도로를 임의로 잇지 않는다.
4. **지물을 배정한다.** 원본에서 구조·재질 등의 값을 확인하거나 표시용 추정을 구분한다. 지면, 수체, 녹지, 길, 건물, 교량, 식생과 장소 표시를 각각 분리한다. 제작자가 교체할 대표 모델·정면·표지 위치는 원본 지물 ID와 묶는다.
5. **인계본을 발행한다.** 지역 식별자·좌표계·원점·범위·고도 기준·출처 표는 매니페스트에 둔다. 표고 격자, 지표면, 도로·교량, 건물, 식생과 표시점은 레이어 파일에 둔다. 각 레이어의 버전과 해시를 검사하며 모든 파일을 검증한 뒤 한 판본으로 넘긴다.
6. **각 렌더러를 검수한다.** 2D는 아틀라스·픽셀 축척·발밑 깊이·가림·그림자를 적용한다. 3D는 지면 메시·수면·실루엣·PBR·조명·가동부를 연결한다. 같은 지물 ID가 두 출력에서 같은 실제 위치를 가리키는지 확인한다. 게임 속 이동은 관람 경로다. 실제 참가자 길 안내·입구·촬영 반경에는 장소 정본에 따라 검수한 경위도와 별도 보행 경로를 쓴다. [장소 데이터](../PLACE-DATA-CANON.md) · [그래픽 렌더링](GRAPHICS-RENDERING-CANON.md)

건물의 추가·철거·모양·마감과 도로·지면·명소·소품 등 지도 오브젝트의 디자인이 바뀌면 공통 자료와 2D 도트 그림을 같은 변경에서 갱신한다. 영향받는 조각·레이어와 파생 자료를 다시 만들고, 두 렌더러가 같은 판본을 읽는지 확인한다. 지물 ID와 위치로 같은 장소를 찾아 새 지물과 바뀐 모양·마감이 두 보기 모두에 있고 철거한 것은 두 보기에서 빠졌는지 확인한다. [2D와 3D 동시 개발](GRAPHICS-RENDERING-CANON.md#2d와-3d-동시-개발)

입력 취득, 좌표 변환, 레이어 분리, 인계 검증, 2D 표현, 3D 장면 조립은 독립 모듈로 둔다. 렌더러는 판본이 확인된 장면 데이터만 읽는다. 원본 공급자 형식이나 DB에는 직접 접근하지 않는다. 지도 렌더·카메라 이동·광원 변화로 DB에 쓰지 않는다.

수집할 때 공공 원자료의 담당자 이름과 전화번호, OpenStreetMap의 작성자·연락처·주소를 뺀다. 집에는 이름을 남기지 않고, 사람 이름일 수 있는 상호는 간판에 쓰지 않는다. 2026-12-05 현재 경안천의 추출본 두 개는 이 규칙 이전에 만들어 OSM 기여자 이름과 사람 이름일 수 있는 상호 한 곳이 남아 있다. 경안천을 [구역 수집](../game-map/tools/geography/collect_region.py)으로 다시 모으면 둘 다 빠진다.

## 경안천 자료와 배포 단위

[경안천 수집 목록](../game-map/geodata/gyeongan.json)은 다른 구역과 달리 단계마다 따로 만든 추출본을 쓴다. 광주대로 도로경계선(`road_edges`)은 경안천에만 있다. 건물 높이 값에는 대장 높이, 대장 층수와 표시용 추정을 구분해 남긴다. 상호와 입점 층은 상가정보의 건물관리번호에서 지번을 얻어 연결한다. 각 추출본을 만든 도구와 다시 만든 결과는 [제작 기록](../game-map/geodata/builds.json)의 경안천 항목에 있다.

3D 지면은 같은 수면 폴리곤으로 가림 마스크를 굽는다. 수면 위로 튀어나온 DSM 격자 조각을 렌더링에서 제거한다. 2D는 같은 외곽과 홀을 픽셀 수면으로 자른다. 고도와 벡터 레이어는 따로 유지한다. 2D와 3D를 전환해도 검증한 인계본을 다시 받지 않는다.

후보 검사는 레이어의 바이트·SHA-256·원본 출처, 경계, 송정교 원본 좌표와 표시점 격리를 비교한다. 자료를 갱신할 때는 원본을 다시 검토하고 새로운 출력 디렉터리에 만든다. 기존 판본을 자동 덮어쓰지 않는다. [지도 실행·재생성](../game-map/README.md) · [후보 판정](../LUBYANKA-ORACLE.md)

지도는 Next.js 웹과 같은 주소의 정적 자원으로 제공한다. 웹 빌드에서는 기존 원본을 다시 수집하지 않고 검증된 인계본만 패키징한다. [웹 구성](../WEB-ARCHITECTURE-CANON.md#탐색-지도)

광주시 수변 사진을 참고해 갈대와 자갈을 장식 레이어에 배치한다. 두 렌더러는 실제 수면 경계와 도로·교량을 읽어 같은 위치에 장식 레이어를 만든다. 수면 경계나 지물 원본을 바꾸지 않고, 도로·교량이나 수집 범위의 절단선 위에 장식을 놓지 않는다. [광주시 사진](https://www.gjcity.go.kr/portal/bbs/view.do?bIdx=319612&mId=0206010000&ptIdx=26)

수체의 원본 식별자는 나눠 보존한다. 두 수체가 맞닿은 내부 경계와 수집 범위의 절단선은 제방·물거품·장식 배치에서 제외한다.

건물 외곽의 원본 ID와 공개 자료에서 확인한 높이를 3D 모델 ID에 연결한다. 외장에는 [실제 건물 외관 제작 투두](ASSET-BUILD-CANON.md#실제-건물-외관-제작-투두)를 적용한다. 출입구 위치와 용도는 외관 작업과 별도로 확인한다.

## 구역을 더할 때 정한 것

- **범위.** 코스의 촬영 지점을 모두 담는다. 장면 자료의 크기 상한은 [렌더링 전략](RENDERING-STRATEGY-CANON.md#구역)을 따른다.
- **물.** 너비 18m가 넘는 강은 경안천처럼 수평으로 그린다. 좁은 하천은 광주시 하천 자료의 외곽을 쓰고 지면을 따라 흐르게 한다. 도로가 덮은 구간에는 물을 그리지 않는다. 수면 높이는 [자료값과 표현값](#자료값과-표현값)을 따른다.
- **높이 기준.** 수평으로 그리는 강이 없으면 가장 낮은 지면 바로 아래를 0m로 둔다.
- **둘레.** 범위 둘레 800m를 같은 방식으로 담는다. [구역 둘레](#구역-둘레)
- **건물 자료에 없는 촬영 지점.** 외곽을 [따로 적은 건물](../game-map/src/mapped/halls.json)에 두고 그 자리의 이전 건물을 뺀다. 인계본의 해시는 그대로다.
- **옛 건물.** OpenStreetMap에서 문화유산으로 표시한 건물과 산성 마을의 나무 구조 건물, 침괘정에 기와지붕을 그린다. 성벽은 OpenStreetMap의 선을 따른다.
- **땅 조각에서 자른 구역.** 범위는 코스 장소와 둘레 200m를 담는 상자, 원점은 그 가운데다. 범위 둘레 800m(레이어 하나가 1.9MB를 넘으면 600m, 400m) 안에 통째로 든 조각의 지물을 담고, 가로등·신호는 범위 둘레 330m까지만 담는다. 구역 장소는 범위 안의 이름 있는 공원·다리·건물이고, 다리 자료의 `무명교`는 쓰지 않는다. 서울은 [대표 장소](#서울의-대표-장소) 목록을 쓴다. 수집 목록의 원천 가운데 조각을 거친 것은 조각 빌드의 원자료 해시를 적는다. [도구](../game-map/tools/geography/regions_from_tiles.mjs)

## 서울의 대표 장소

서울의 장소 목록에는 사람들이 찾아가는 명소와 공원을 넣는다. 구역마다 [구역 목록](../game-map/geodata/cities/seoul/regions.json)의 `featured`에 기록 번호와 화면에 쓸 이름을 보여 줄 차례로 적는다. 33개 구역에 3~7곳씩 174곳이 있다.

- **고르는 기준.** 궁궐·왕릉·박물관·공연장·큰 공원·강변·산을 앞에 적는다. 네일숍, 음식점, 의원, 관공서, 호텔, 아파트 상가는 넣지 않는다. 이태원 추모 시설은 넣지 않는다. 청와대 이름에는 `구`나 `former`를 붙이지 않는다.
- **범위.** 구역 네모 밖이라도 그 구에 속하거나 가까운 명소를 넣는다. 성동구에는 네모에서 2km 떨어진 서울숲이 들어간다. 구역마다 네모 안의 공원이나 시설을 한 곳 이상 함께 적는다.
- **자리.** 땅 조각에 있는 기록은 그 지물의 중심에 놓는다. 조각 경계에서 나뉜 공원은 가장 넓은 부분의 중심에 놓는다. 조각에 없는 기록은 [관광코스](../game-map/geodata/cities/seoul/courses.json)에 적힌 경위도에 놓는다. 높이는 그 자리의 조각에서 읽는다.
- **보이는 곳.** 3D는 대표 장소 목록 전체를 보여 준다. 2D는 고른 구역의 장소를 먼저 놓고, 화면 둘레에 닿는 다른 구역의 목록을 받아 핀을 더한다. 여러 구역에 실린 같은 장소는 한 번만 놓고 이름만 같은 다른 장소는 구역 이름으로 가른다. 코스를 열면 코스 순서의 핀과 길을 표시한다. 구역 하나로 연 지도는 그 구역의 장소만 표시한다. [구역별 핀](../game-map/src/mapped/region-pins.js) · [코스 핀](../game-map/src/pixel-real/markers.js)

이름이나 차례를 바꾸면 [장소 도구](../game-map/tools/geography/featured_places.mjs)를 돌린다. 도구는 장소 레이어와 매니페스트, 둘레의 판본, 제작 기록을 함께 고친다. 다른 레이어는 그대로 둔다.

## 광주대로 차도와 보도

기존 터미널 앞 광주대로의 렌더 폭은 9m였다. OSM 원본 `278682543`, `981895225`에는 각각 `lanes=6`이 있고 폭 값은 비어 있다. 광주시 도로경계선 `RDL_RBLN_LS`의 좌표계는 EPSG:5186이며 원본 SHP의 SHA-256은 `c451794ab053099744c6ecbc0492eb313902b123f70967b7ff162c1017cad774`다. 지도 좌표 `z=240m`에서 0부터 센 행 `988`과 `2806`은 각각 `x=12.17m`, `41.89m`에 있다. 두 선 사이에는 약 29.72m가 있다. 서쪽의 `2149`와 동쪽의 `4452`에서 도로 사진의 양쪽 보도 폭을 대조했다. 원본의 선에는 차도·보도 구분 필드가 없어서 용도 배정은 로드뷰에 근거한 해석으로 기록한다. [광주시 도로경계선](https://www.data.go.kr/data/15121076/fileData.do?recommendDataYn=Y) · [광주대로 남쪽 거리 사진](https://map.kakao.com/?panoid=1203107817&pan=305&tilt=-25&zoom=0&map_type=TYPE_MAP&map_attribute=ROADVIEW&urlX=557723.0&urlY=1086127.0)

터미널과 지에이타워 사이 `z=179.4–304m`에 차도, 양쪽 보도, 터미널 전면 포장 면을 생성한다. 본선 양끝 12m에서 기존 OSM 폭과 정점을 맞추고 그 사이에서는 공공 경계선을 따른다. 차선 수는 OSM의 여섯 차로를 쓰고 차선별 폭과 중앙선 간격은 표시용으로 나눈다. 남쪽 사진에서 보이는 중앙 난간은 확인한 구간에 배치한다. 양끝 교차로의 실제 횡단보도와 회전 차로는 범위를 따로 조사한다. 2D와 3D는 같은 차도·보도 외곽을 읽는다. 3D에서는 차선, 연석과 포장 높이도 그린다. 정면과 양쪽 사선으로 도로 폭, 두 건물의 접점, 가로수 가림을 비교한다.

## 시내 도로와 보도

광주시 도로면 자료는 한 길을 차도와 보도로 나눠 기록한다. 지형지물 코드 `AD004`를 차도, `AE002`를 보도로 읽는다. 코드 설명서를 구하지 못해 폭과 위치, 횡단보도의 빈자리, 포장 자료의 보도와 맞춰 정했다. 차선은 OpenStreetMap 중심선을 양쪽 경계석의 가운데로 옮겨 만든다. 교통표지 367개, 도로표지 34개, 소화전 52개, 배전함 30개, 중앙분리대 9곳, 보 2곳도 같은 공개 자료에서 읽는다. 점용시설 자료의 종류 `JYP005` 485곳은 골목을 따라 25~35m마다 서 있어 전봇대로 읽는다. 차로 수와 선 종류는 [자료값과 표현값](#자료값과-표현값)을 따른다. [수집](../game-map/tools/geography/collect_street.py) · [조립](../game-map/tools/geography/street_layer.py) · [도로면](https://www.data.go.kr/data/15120688/fileData.do)

## 서울 장소 그림 연결

서울은 같은 이름의 정류장도 각각의 원천 번호로 만든 그림을 쓴다. 코스 기록과 사진첩은 미션을 발급한 당시의 장소 이름과 출입구 위도·경도를 함께 전달한다. 남산에서 이름만으로는 523곳 중 86곳을 구분할 수 없고 좌표만으로도 네 곳이 겹친다. 두 값이 모두 같은 서로 다른 원천이 있으면 생성기가 중단한다. 장소 그림은 구역별로 파일이 모두 있는지 검사해 연결하고, 다른 구역에서 빠진 그림은 전체 검사에서 계속 보고한다. 기존 광주 그림과 참여자가 찍은 사진은 유지한다.

## 블록 골목

차선이 없는 블록 포장 골목은 [길 덮어쓰기 자료](../game-map/src/mapped/lane-paving.json)에 조각 번호와 길 번호로 적는다. 조각을 다시 만들지 않는다. 적힌 길은 노면 표시를 지우고, 아스팔트 면 위에 보도 블록 색으로 칠한다. `ringWidthM`을 적은 길은 중심선에서 그 폭으로 면을 다시 잡는다. 길 종류, 중심선, `widthM`은 바꾸지 않는다. 대상과 근거는 [이태원 구역 건물과 길](landmarks/ITAEWON-CANON.md#서쪽-골목과-세계음식거리)에 있다.


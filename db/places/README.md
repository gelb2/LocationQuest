# 장소·코스 자료와 만든 과정

[안내](../../CANONICAL.md#문서-등급) · [LocationQuest PRD](../../PRD.md) · 정본: [코스 작성](../../QUEST-COURSE-CANON.md#코스-정책) · [장소 데이터](../../PLACE-DATA-CANON.md#공개-자료로-만든-장소의-출처)

이 폴더는 코스 17개의 장소 파일과, 그 파일·성공 화면의 이야기·코스 지도 그림을 공개 자료에서 만드는 명령을 담는다. 원천 자료 65개는 기준 폴더의 `game-map/.terrain-cache/public-data/world2/`에 두고 이름·출처·해시를 [sources.csv](sources.csv)에 적는다. 규칙(15m 확인, 뺄 시설, 거리, 제한 시간)은 [코스 정책](../../QUEST-COURSE-CANON.md#코스-정책)에, 작업 순서는 [코스 만들기 스킬](../../.agents/skills/build-locationquest-course/SKILL.md)과 [코스 등록 스킬](../../.agents/skills/register-locationquest-course/SKILL.md)에 있다.

| 파일 | 내용 |
| --- | --- |
| `*.json` | 코스 하나의 프로그램·코스 ID와 순서대로 놓은 장소. 운영 등록 명령이 읽는다. |
| [landmarks.csv](landmarks.csv) | 정류장이 아닌 장소의 이름·종류·찍을 것·촬영 지점·원본 번호와 확인한 자료 |
| [stories.csv](stories.csv) | 성공 화면에 보이는 장소의 사실 한 줄, 출처, 원천에서 찾을 핵심 낱말(근거 열) |
| [sources.csv](sources.csv) | 원천 자료의 파일 이름, 제목, 제공처, 받는 곳, 받는 방법, 이용 조건, 판본, 크기, SHA-256 |
| [records.py](records.py) | 원천 자료를 읽는 공통 코드. 표준 라이브러리만 쓴다. |
| [find_places.py](find_places.py) | 상자 안의 공원·다리·공공건물·정류장 후보와 그것을 확인하는 두 번째 자료 |
| [check_places.py](check_places.py) | 원천 파일 해시, 장소마다 원본 기록까지 거리, 이야기의 숫자·하천 이름·근거 낱말 대조 |
| [build_walks.py](build_walks.py) | 정류장 고르기, 걷는 순서·거리·제한 시간 |
| [build_notes.py](build_notes.py) | 코스 카드 값, 장소 그림 목록, 장소 이야기(`src/entities/quest/`의 생성 파일) |
| [build_boards.mjs](build_boards.mjs) | 시 지도, 코스 지도, 촬영 지점 지도 그림(`public/maps/`) |
| [build_city.py](build_city.py) · [build_streets.py](build_streets.py) · [build_share.mjs](build_share.mjs) | 시 지도 틀과 동네 위치, 제보 화면의 거리 지도, 공유 그림(사이트 하나와 코스마다 하나)과 아이콘 |
| [get_standard.py](get_standard.py) | 공공데이터포털 표준데이터의 광주시 행 내려받기 |

## 원천 자료

모든 파일은 2026-12-05에 SHA-256을 쟀다. 데이터 포털 자료의 판본은 각 페이지의 수정일이다. 공공데이터포털의 파일 자료는 `.agents/team/tools/get_public_data.py <폴더> <번호>`로 로그인 없이 받는다. 같은 번호라도 기관이 새 파일을 올리면 해시가 달라지므로 `check_places.py`가 `다름`을 표시한다.

| 파일 | 자료(판본) | 제공처 | 받는 곳 | 이용 조건 | SHA-256 앞 12자리 | 쓰는 곳 |
| --- | --- | --- | --- | --- | --- | --- |
| `15067528.bin` | 전국 버스정류장 위치정보(2026-11-09) | 국토교통부 | [15067528](https://www.data.go.kr/data/15067528/fileData.do) | 이용허락범위 제한 없음 | `ed0d652469aa` | 정류장 후보와 이름·표지 번호 |
| `15120724.bin` | 광주시 정류장 공간정보(2025-11-24) | 경기도 광주시 | [15120724](https://www.data.go.kr/data/15120724/fileData.do) | 이용허락범위 제한 없음 | `37f3fa54c0b8` | 정류장 촬영 지점(측량 좌표) |
| `15120688.bin` | 광주시 도로면 현황(2025-11-20) | 경기도 광주시 | [15120688](https://www.data.go.kr/data/15120688/fileData.do) | 이용허락범위 제한 없음 | `68ed2c9713bb` | 걷는 거리, 지도 그림의 도로, 제보 지도 |
| `15120746.bin` | 광주시 횡단보도(2025-11-25) | 경기도 광주시 | [15120746](https://www.data.go.kr/data/15120746/fileData.do) | 이용허락범위 제한 없음 | `ac077caddfa8` | 지도 그림의 횡단보도, 새 코스 5개에서 큰길을 건너는 자리 |
| `15121070.bin` | 광주시 자전거도로(2025-11-24) | 경기도 광주시 | [15121070](https://www.data.go.kr/data/15121070/fileData.do) | 이용허락범위 제한 없음 | `b59e02d91568` | 퇴촌·남종·도척·탄벌·쌍령 코스의 걷는 길 |
| `15120675.bin` | 광주시 교량(2025-11-20) | 경기도 광주시 | [15120675](https://www.data.go.kr/data/15120675/fileData.do) | 이용허락범위 제한 없음 | `09ad16bdbd3d` | 다리 후보·촬영 지점·놓은 해·길이 |
| `15120882.bin` | 광주시 공원(2025-11-20) | 경기도 광주시 | [15120882](https://www.data.go.kr/data/15120882/fileData.do) | 이용허락범위 제한 없음 | `18bcf87a064b` | 공원 후보·촬영 지점·시설·넓이 |
| `15120682.bin` | 광주시 기호건물(2025-11-20) | 경기도 광주시 | [15120682](https://www.data.go.kr/data/15120682/fileData.do) | 이용허락범위 제한 없음 | `b20a9a1a4095` | 공공건물 이름과 위치 |
| `15120865.bin` | 광주시 하천(2025-11-25) | 경기도 광주시 | [15120865](https://www.data.go.kr/data/15120865/fileData.do) | 이용허락범위 제한 없음 | `aad0206350e3` | 다리 아래 하천 이름 |
| `15120877.bin` | 광주시 체육시설(2025-11-24) | 경기도 광주시 | [15120877](https://www.data.go.kr/data/15120877/fileData.do) | 이용허락범위 제한 없음 | `86c16184826f` | 체육관 위치·문을 연 해·시설 |
| `15112903.bin` | 광주시 공공건축물 현황(2026-07-02) | 경기도 광주시 | [15112903](https://www.data.go.kr/data/15112903/fileData.do) | 이용허락범위 제한 없음 | `cbc27e2cd9c3` | 공공건물 지번 확인 |
| `15122657.bin` | 광주시 건축물주제도 층수별(2026-05-29). 안의 법정동 코드표만 쓴다 | 경기도 광주시 | [15122657](https://www.data.go.kr/data/15122657/fileData.do) | 이용허락범위 제한 없음 | `2698fed9e427` | 지번을 건축물대장과 잇기 |
| `15122660.bin` | 광주시 건축물대장 목록(2026-05-29) | 경기도 광주시 | [15122660](https://www.data.go.kr/data/15122660/fileData.do) | 이용허락범위 제한 없음 | `0e288affa610` | 건물 이름과 지번 |
| `15122760.bin` | 광주시 건축물대장 표제부(2026-06-12) | 경기도 광주시 | [15122760](https://www.data.go.kr/data/15122760/fileData.do) | 이용허락범위 제한 없음 | `e11e5af343ed` | 건물 용도·사용승인일 |
| `buildings.json.gz` | GIS건물통합정보 경기도 `AL_D010_41_20261109` 가운데 경도 127.12~127.48, 위도 37.29~37.53의 건물 | 국토교통부 · V-World | [V-World](https://www.vworld.kr/dtmk/dtmk_ntads_s002.do?svcCde=NA&dsId=18) (로그인 필요) | V-World 표시 CC BY | `4facc6827a9c` | 건물 외곽선·지번·이름·사용승인일·층수 |
| `std-15012890.json` | 전국도시공원정보표준데이터의 광주시 행(2026-06-22) | 지방자치단체 | [15012890](https://www.data.go.kr/data/15012890/standard.do) | 이용허락범위 제한 없음 | `34c8860b6d5f` | 공원 좌표 확인·시설 |
| `std-15028196.json` | 전국교량표준데이터의 광주시 행(2025-06-12) | 국토교통부 | [15028196](https://www.data.go.kr/data/15028196/standard.do) | 이용허락범위 제한 없음 | `23637dcfbf95` | 다리 놓은 해 |
| `std-15021145.json` | 전국가로수길정보표준데이터의 광주시 행(2026-11-11) | 지방자치단체 | [15021145](https://www.data.go.kr/data/15021145/standard.do) | 이용허락범위 제한 없음 | `efd462ceadcf` | 가로수 길이·나무 |
| `std-15017323.json` | 전국박물관미술관정보표준데이터의 광주시 행(2026-09-03) | 지방자치단체 | [15017323](https://www.data.go.kr/data/15017323/standard.do) | 이용허락범위 제한 없음 | `0f609949c253` | 박물관 위치·소개 |
| `std-15013109.json` | 전국도서관표준데이터의 광주시 행(2026-05-11) | 지방자치단체·교육청 | [15013109](https://www.data.go.kr/data/15013109/standard.do) | 이용허락범위 제한 없음 | `d6127c72d79e` | 도서관 위치 |
| `dem.tif` | Copernicus DEM GLO-30 N37 E127(2021 공개판) | Copernicus · ESA | [AWS 공개 자료](https://registry.opendata.aws/copernicus-dem/) | Copernicus DEM GLO-30 Public | `4f8fef79da8c` | 지도 그림의 언덕과 음영 |
| `cover.tif` | ESA WorldCover 10m 2021 v200 N36E126 | ESA | [WorldCover](https://esa-worldcover.org/en) | CC BY 4.0 | `85e6cfa1b0b0` | 지도 그림의 숲·밭·시가지 |
| `water.json` | OSM 물과 하천(Overpass, 2026-12-04 19:58 UTC 기준) | OpenStreetMap 기여자 | [OSM](https://www.openstreetmap.org/copyright) | ODbL 1.0 | `c09ef5c170b9` | 지도 그림의 강·호수 |
| `wall.json` | OSM 남한산성 성벽(Overpass, 2026-12-04 20:40 UTC 기준) | OpenStreetMap 기여자 | [OSM](https://www.openstreetmap.org/copyright) | ODbL 1.0 | `683569194364` | 지도 그림의 성벽 |
| `path.json` | OSM 산길·보행로(Overpass, 2026-12-04 20:42 UTC 기준) | OpenStreetMap 기여자 | [OSM](https://www.openstreetmap.org/copyright) | ODbL 1.0 | `0266670b7a81` | 지도 그림의 산길 |
| `walkways.json` | OSM 광주시의 모든 길(Overpass, 2026-12-05 받음) | OpenStreetMap 기여자 | [OSM](https://www.openstreetmap.org/copyright) | ODbL 1.0 | `bf07c21eb57b` | 보행로·자전거길과 큰길 갓길 |
| `osm/<구역>.osm` 18개 | OSM 구역 전체(API `map?bbox=`, 2026-12-05 받음) | OpenStreetMap 기여자 | [OSM API](https://api.openstreetmap.org/api/0.6/map?bbox=127.2920,37.4520,127.3220,37.4810) (구역마다 상자가 다름) | ODbL 1.0 | 파일마다 [sources.csv](sources.csv) | 장소 이름·도형 확인 |
| `osm/rel-*.osm` 13개 | OSM 광주시와 읍면동 경계 relation | OpenStreetMap 기여자 | [광주시 2409170](https://www.openstreetmap.org/relation/2409170) | ODbL 1.0 | 파일마다 [sources.csv](sources.csv) | 광주시 안인지 확인 |
| `web/names.html` | 광주시 읍,면,동의 유래 | 경기도 광주시 | [광주시 누리집](https://www.gjcity.go.kr/portal/contents.do?mId=0101090000) | 공공누리 유형 표시 없음 | `e2dc7df7d867` | 동네 이름의 유래 |
| `web/fort.html` | 광주시 남한산성 안내 | 경기도 광주시 | [광주시 문화관광](https://www.gjcity.go.kr/tour/contents.do?mId=0101010100) | 공공누리 유형 표시 없음 | `482a981d360f` | 남한산성 성문·행궁 |
| `web/rock.html` · `shrine.html` · `arsenal.html` | 국가유산포털 곤지암 바위·청량당·침괘정 | 국가유산청 | [곤지암 바위](https://www.heritage.go.kr/heri/cul/culSelectDetail.do?VdkVgwKey=66,00010000,31) | 확인 못함 | 파일마다 [sources.csv](sources.csv) | 문화유산 이야기 |
| `web/rock-text.html` · `shrine-text.html` · `arsenal-text.html` | 위 세 페이지의 설명 본문(2026-12-05 저장) | 국가유산청 | [곤지암 바위 본문](https://www.heritage.go.kr/DATA1/heritage/hub_img/html/cul_2663100010000.html) | 확인 못함 | 파일마다 [sources.csv](sources.csv) | 문화유산 이야기 |

받는 방법은 [sources.csv](sources.csv)의 `get` 열에 있다. 표준데이터는 `python3 db/places/get_standard.py <폴더> <번호>`, OSM 구역은 `get` 열의 API 주소, 건물 파일은 V-World에서 받은 경기도 파일을 `game-map/tools/geography/collect_gis_buildings.py <폴더> buildings.json.gz --bbox 127.12 37.29 127.48 37.53`으로 줄인다. 이 명령의 출력은 기존 파일과 SHA-256이 같았다. Overpass의 네 파일은 질의문이 남아 있지 않다. 태그 조건은 위 표와 `build_boards.mjs`·`build_walks.py`의 첫 주석에 있다. 국가유산포털 상세 페이지의 설명 본문은 페이지의 스크립트가 `/DATA1/heritage/hub_img/html/cul_<번호>.html`에서 불러온다. 그 파일을 `web/<이름>-text.html`로 따로 받았다.

## 만드는 과정

```mermaid
flowchart TD
  Raw["원천 자료 65개 · world2"] --> Find["find_places.py · 후보와 두 번째 자료"]
  Find --> Pick["사람이 장소·찍을 것·촬영 지점을 고름"]
  Pick --> Marks["landmarks.csv · stories.csv"]
  Raw --> Walks["build_walks.py · 정류장, 순서, 거리, 제한 시간"]
  Marks --> Walks
  Walks --> Files["코스 파일 *.json"]
  Files --> Notes["build_notes.py · 카드 값, 장소 그림 목록, 이야기"]
  Files --> Boards["build_boards.mjs · 시·코스·촬영 지점 지도"]
  Raw --> Boards
  Files --> Check["check_places.py · 원본까지 거리와 이야기 대조"]
  Raw --> Check
  Check --> Register["register-area-course.mjs · 미리 보기와 저장"]
```

| 단계 | 입력 | 명령 | 출력 | 검사 |
| --- | --- | --- | --- | --- |
| 1. 원천 받기 | 데이터 포털 번호, OSM 상자, V-World 파일 | 위 `get` 열의 명령 | `world2/`의 파일 | `check_places.py`가 [sources.csv](sources.csv)의 해시와 대조 |
| 2. 후보 | 코스를 놓을 상자 | `python3 db/places/find_places.py <서> <남> <동> <북> [폴더]` | 공원·다리·건물·정류장 후보와 확인한 자료 | 두 자료가 15m 안이거나 도형이 있는지, 뺄 시설, 광주시 경계 |
| 3. 장소와 촬영 지점 | 후보 목록 | 사람이 [촬영 지점 규칙](../../QUEST-COURSE-CANON.md#코스-정책)대로 좌표를 골라 `landmarks.csv`에 한 줄씩 적는다 | `landmarks.csv` | 4단계 뒤 `check_places.py` |
| 4. 순서·거리·제한 시간·걷는 길 | `landmarks.csv`, 정류장 두 자료, 도로면, 횡단보도, 새 코스의 보행로 | `python3 db/places/build_walks.py <폴더>` | 남한산성을 뺀 코스 파일 16개와 장소마다의 `path`([모양](../../QUEST-COURSE-CANON.md#코스-파일의-걷는-길)). 장소가 같으면 순서는 그대로 두고, 새 코스 5개는 거리·시간을 다시 재고 나머지 11개는 그대로 둔다 | 정류장이 절반 이하, 큰길 갓길 40m 초과 시 멈춤, 바뀐 파일은 `git diff` |
| 5. 미션 문구와 이야기 | 입구 이름(`…보이게`), `stories.csv` | `python3 db/places/build_notes.py` | `src/entities/quest/course-notes.ts` · `place-maps.ts` · `place-stories.ts` | 이야기의 장소가 코스에 없으면 멈춤, `check_places.py`의 숫자·하천 이름·근거 낱말 대조 |
| 6. 지도 그림 | 코스 파일(걷는 길 `path`를 그대로 노란 점으로 찍는다), 높이·덮개·물·성벽·산길·도로면·횡단보도 | `node db/places/build_boards.mjs <폴더> [코스 파일 이름]` | `public/maps/*.webp`, `src/entities/quest/course-boards.ts` | 그림을 직접 보고, 바꾸지 않은 코스의 그림이 바이트 단위로 같은지 |
| 7. 근거 대조 | 코스 파일, 원천 자료 | `python3 db/places/check_places.py [폴더]` | 장소·이야기마다 한 줄 | 장소가 원본에서 허용 거리 안이고 이야기의 사실을 모두 찾으면 0으로 끝남 |
| 8. 운영 등록 | 코스 파일 | [코스 등록 스킬](../../.agents/skills/register-locationquest-course/SKILL.md) | 운영 DB의 장소·코스 | `바뀐 내용이 없습니다` |

3D 지도의 촬영 지점 목록은 `node game-map/tools/shots.mjs`가 코스 파일에서 만든다. 제보 화면의 거리 지도는 `python3 db/places/build_streets.py <폴더>`, 공유 그림은 `node db/places/build_share.mjs`로 만든다.

## 코스 17개

모든 코스의 지역 코드는 `gyeongan`이다. 장소 수의 괄호는 정류장 수, 원본 종류는 장소의 `record`·`osm` 앞부분이다.

| 코스 | 파일 | 동네 도장 | 장소(정류장) | 걷는 길 | 원본 종류 | 만든 명령과 입력 |
| --- | --- | --- | --- | --- | --- | --- |
| 경안천 한 바퀴 | `gyeongan.json` | 시내 | 8(0) | 2,080m | OSM 길·건물 8 | 장소는 2026-12-04에 OSM에서 고른 그대로. 파발교·송정교 좌표는 광주시 교량 도형. `build_walks.py`가 터미널에서 시작하는 순서로 거리·시간만 다시 잰다 |
| 남한산성 성문 걷기 | `namhansanseong.json` | 남한산성 | 7(0) | 5,740m | OSM 7 | 장소·거리를 손으로 적었다. 거리는 직선거리×1.5와 같다. 2026-12-05 사용자 결정으로 제한 시간이 없다(`"timeLimit": false`). 다시 만드는 명령은 없다 |
| 경안동 걷기 | `gyeongan-stops.json` | 시내 | 10(5) | 2,880m | 공원 3, 건물 2 | `build_walks.py` · 중심 37.4115, 127.2575 · 반경 620m |
| 송정동 걷기 | `walk-songjeong.json` | 시내 | 8(4) | 2,550m | 공원 2, 다리 1, 건물 1 | `build_walks.py` · 37.4165, 127.2575 · 700m |
| 태전동 걷기 | `walk-taejeon.json` | 태전·오포 | 8(4) | 2,360m | 다리 2, 건물 2 | `build_walks.py` · 37.3931, 127.2321 · 700m |
| 태전 힐스테이트 걷기 | `walk-taejeon-south.json` | 태전·오포 | 6(3) | 1,420m | OSM 3 | `build_walks.py` · 37.3789, 127.2309 · 800m |
| 오포1동 걷기 | `walk-opo.json` | 태전·오포 | 8(4) | 3,580m | 다리 2, 건물 2 | `build_walks.py` · 37.3670, 127.2285 · 900m |
| 신현동 걷기 | `walk-sinhyeon.json` | 신현 | 6(4) | 2,250m | OSM 1, 건물 1 | `build_walks.py` · 37.3625, 127.1615 · 800m |
| 초월읍 걷기 | `walk-chowol.json` | 초월 | 8(4) | 3,390m | 다리 2, 공원 1, 건물 1 | `build_walks.py` · 37.3907, 127.2906 · 800m |
| 곤지암읍 걷기 | `walk-gonjiam.json` | 곤지암 | 8(4) | 2,000m | 문화유산 1, OSM 1, 다리 1, 건물 1 | `build_walks.py` · 37.3492, 127.3444 · 800m |
| 지월리 걷기 | `walk-jiwol.json` | 초월 | 8(4) | 2,180m | 다리 2, 건물 2 | `build_walks.py` · 37.4185, 127.2929 · 900m |
| 목현동 걷기 | `walk-mokhyeon.json` | 시내 | 8(4) | 2,760m | 다리 2, 공원 1, 건물 1 | `build_walks.py` · 37.4288, 127.2389 · 900m |
| 퇴촌면 걷기 | `walk-toechon.json` | 퇴촌 | 8(2) | 3,010m | 건물 5, 다리 1 | `build_walks.py` · 37.4715, 127.3070 · 700m · 보행로 포함 |
| 남종 팔당호 걷기 | `walk-paldang.json` | 남종 | 8(1) | 4,040m | 건물 3, OSM 2, 다리 1, 공원 1 | `build_walks.py` · 37.5020, 127.3100 · 900m · 보행로 포함 |
| 도척면 걷기 | `walk-docheok.json` | 도척 | 8(0) | 3,050m | 건물 4, 다리 2, OSM 2 | `build_walks.py` · 37.2995, 127.3310 · 800m · 보행로 포함 |
| 탄벌동 걷기 | `walk-tanbeol.json` | 시내 | 9(3) | 2,790m | 건물 4, 다리 2 | `build_walks.py` · 37.4185, 127.2470 · 800m · 보행로 포함 |
| 쌍령동 경안천 걷기 | `walk-ssangnyeong.json` | 시내 | 6(3) | 2,610m | 다리 2, 건물 1 | `build_walks.py` · 37.4080, 127.2670 · 900m · 보행로 포함 |

모두 132자리, 정류장 49곳이다. 퇴촌면 걷기부터 다섯 코스는 2026-12-05에 운영 DB에 등록했다. 같은 날 큰길을 횡단보도·육교에서만 건너게 걷는 길을 다시 재서 거리와 제한 시간이 바뀌었고, 운영에 넣으면 새 판본이 된다. 경안천 한 바퀴와 경안동 걷기부터 목현동 걷기까지 11개 코스도 같은 날 길 없는 칸을 1.5배로 세는 정본대로 거리를 다시 재서 6개 코스의 제한 시간이 바뀌었다. [다시 잰 결과](../../AUDIT-FOLLOWUP.md#기존-11개-코스의-거리-다시-재기) 경안동 걷기부터 목현동 걷기까지 10개 코스의 ID는 `uuid5(NAMESPACE_URL, "locationquest/<파일 이름>.json/program")`와 `…/run`이다. 경안천 한 바퀴·남한산성과 퇴촌면 걷기부터 다섯 코스의 ID는 이 식과 다르고 만든 방법이 남아 있지 않다. 파일에 적힌 ID를 그대로 쓰고, 새 코스는 위 식으로 만든다.

## 근거 추적 결과

2026-12-05 `check_places.py`의 결과다. 원천 파일 65개의 해시가 모두 [sources.csv](sources.csv)와 같았다. 코스 17개의 132자리가 모두 원본 기록의 허용 거리 안에 있었다.

| 원본 종류 | 자리 | 원본까지 거리 | 확인한 방법 |
| --- | --- | --- | --- |
| 정류장 `bus/<표지 번호>` | 49 | 0.1m 이하 | 전국 목록의 같은 번호와 광주시 측량 점이 8m 안이고, 촬영 지점이 측량 점 |
| 공원 `park/<지번>` | 8 | 0m | 광주시 공원 점 |
| 다리 `bridge/<시설 번호>` | 20 | 0m | 광주시 교량 도형 안 |
| 건물 `building/<지번>` | 30 | 29곳 0~2.5m, 1곳 13.2m | 국토교통부 건물 도형까지. 송정동 소규모체육관은 그 지번의 도형이 없고, 광주시 체육시설 점에서 13.2m 떨어진 도로 위다 |
| OSM `way`·`node`·`relation` | 24 | 0~1.1m | 같은 번호의 OSM 도형. 경안천 한 바퀴의 파발교·송정교는 OSM 길이 아니라 같은 이름의 광주시 교량 도형 안이다 |
| 문화유산 `heritage/…` | 1 | 2.1m | 곤지암 바위. OSM 필지 도형의 가운데. 국가유산청 좌표는 저장본이 없다 |

근거가 비어 있거나 저장본으로 확인하지 못한 곳은 다음과 같다. 지어서 채우지 않았다.

- `landmarks.csv`에 근거 열이 빈 행은 없다.
- 경안천 한 바퀴 8곳과 남한산성 성문 걷기 7곳은 `landmarks.csv`에 행이 없다. 근거는 코스 파일의 공개 사유 한 줄(`공개 지도 좌표로 등록`, `건물 외곽이 중심에서 11m 안`)뿐이다. OSM 도형까지 거리는 위 표대로 잴 수 있다.
- 50곳은 장소 이야기가 없다. 정본대로 자료에서 확인하지 못한 장소는 비워 두었다.
- 이야기 82줄이 모두 `확인`이다. 숫자·하천 이름과 근거 열의 핵심 낱말을 출처로 적은 원천에서 찾았다. 근거 낱말은 이야기에도 같은 글자로 있어야 한다. 표준데이터는 장소에서 300m 안이거나, 다리·공원·시설·가로수길 이름이 장소 이름이나 이야기에 나오는 행만 본다. 전국교량 표준데이터의 회덕교·금호교·파발교 행은 좌표가 0이라 이름으로 찾는다.
- 침괘정의 `1751년에 고쳤습니다`와 `무기고나 무기 제작소`, 청량당의 `누명을 쓰고`, 곤지암 바위의 `벼락` 이야기는 국가유산포털 상세 페이지가 따로 불러오는 설명 본문(`web/*-text.html`)에서 찾았다. 이 세 파일이 `world2/web/`에 없으면 `check_places.py`가 `파일 없음`과 세 이야기의 `실패`를 표시한다.
- 숫자·하천 이름이 없던 유래·소개 34줄을 원천의 말투대로 나눴다. 원천이 `~다고 한다`, `~는 것이다`, `전해진다`로 쓰거나 지난 일을 `~었다고 해서`로 전한 20줄은 `~라고 합니다`·`전합니다`로 끝낸다. 원천이 단정한 14줄은 단정한다. 청량당(사당은 기록, 누명은 전하는 말), 고산교(두 마을을 합친 것은 기록, 고잠의 뜻은 전하는 말), 남종면(1914년 편입은 기록, 이름의 뜻은 전하는 말)은 두 문장으로 나눴다. 경안동은 `일제강점기에 바뀐 것으로 봅니다`를 같은 페이지의 기록(1932년 慶安里를 京安里로 고침)으로 바꿨다.
- 송정문화센터의 `2021년에 사용 승인을 받은 2층 건물`은 광주시 건축물대장이 아니라 국토교통부 GIS건물통합정보에 있었다. 출처를 고쳤다.

## 다시 만들기 확인

2026-12-05에 저장소를 새 폴더로 복제하고 `walk-toechon.json`의 장소를 비운 뒤 퇴촌면 걷기의 지도 그림 10개를 지웠다. `world2`의 원천 파일로 4·5·6단계를 이 문서의 명령대로 실행했다.

| 명령 | 시간 | 결과 |
| --- | --- | --- |
| `python3 db/places/build_walks.py <폴더>` | 86초 | 코스 파일 16개가 저장소와 바이트 단위로 같음. 퇴촌면 걷기 8곳(정류장 2), 2,900m |
| `python3 db/places/build_notes.py` | 1초 미만 | 생성 파일 3개가 같음 |
| `node db/places/build_boards.mjs <폴더>` | 42초 | 이 명령이 그리는 167장(시 지도 1, 코스 지도 17과 작은 그림 17, 촬영 지점 지도 132)과 `course-boards.ts`가 같음. 지운 10장도 같은 바이트로 다시 생김 |

`landmarks.csv`의 행은 사람이 후보에서 고른 결과라 이 확인에 포함하지 않았다. `find_places.py`를 퇴촌 상자(127.299, 37.465, 127.315, 37.478)로 실행하면 코스의 8곳이 모두 `통과` 후보로 나온다. 다리와 OSM 도형의 촬영 지점은 접근하는 쪽을 사람이 정했고 그 점은 기록하지 않았다. `check_places.py`가 결과 좌표가 원본 도형의 허용 거리 안인지 확인한다.

## 기록이 없거나 어긋난 것

- 2026-12-05까지 정류장이 아닌 장소의 출처 주소도 전국 정류장 목록(15067528)이었다. 코스 파일의 `source`가 코스 전체에 하나뿐이어서다. 이제 `build_walks.py`가 다리 20, 건물 29, 송정동 소규모체육관, 공원 8, 곤지암 바위 59자리에 자료별 주소를 장소의 `source.url`로 적고, 이미 등록한 출처는 [마이그레이션 033](../migrations/033_place_source_urls.sql)이 고친다. 제공처 이름은 그대로 두어 같은 장소로 남는다. [장소의 출처](../../PLACE-DATA-CANON.md#공개-자료로-만든-장소의-출처)
- 남한산성 성문 걷기 7곳 가운데 6곳의 제한 시간이 규칙(걷는 시간 + 5분, 10분 이상, 첫 장소는 500m)보다 길었다(한남루 13분→파일 18분, 북문 14→16, 서문 26→32, 청량당 18→22, 남문 25→32, 동문 33→41분). 2026-12-05 사용자가 남한산성의 제한 시간을 해지해 이 코스는 제한 시간이 없다. [코스 정책](../../QUEST-COURSE-CANON.md#코스-정책)
- 송정동 소규모체육관의 원본 번호 `building/4161010300101010088`은 체육시설 자료의 지번이고 건물 도형이 없다.

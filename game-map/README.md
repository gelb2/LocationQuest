# 게임 지도

[안내](../CANONICAL.md#문서-등급) · [LocationQuest PRD LQ-05](../PRD.md#첫-시험-범위) · [지형 데이터와 렌더러 인계](../design/TERRAIN-DATA-CANON.md)

서울과 경기도 광주시의 지도를 연다. 왼쪽 위의 구역 이름을 눌러 장소를 고르면 카메라가 옮겨 간다. 2D와 3D를 전환해도 장소와 시각은 유지된다. 광주시는 30개 코스가 지나는 29곳을 실물 자료로 그렸고 3D에서는 시 전체를 땅 조각으로 잇는다.

Node.js 22를 준비하고 저장소 최상위에서 실행한다.

```sh
npm ci
npm run build
npm run start -- --port 43944
```

[웹 홈](http://127.0.0.1:43944/) · [경안천 2D](http://127.0.0.1:43944/game-map/index.html?view=2d) · [경안천 3D](http://127.0.0.1:43944/game-map/index.html?view=3d)

## 구역

[구역 목록](geodata/regions.json)에 이름, 범위와 지도에 표시할 장소를 적는다. 주소에 구역 이름이나 촬영 지점의 좌표를 넣으면 그 구역이 열린다. 둘 다 없으면 하던 미션의 구역을, 미션도 없으면 경안천 수변을 연다.

- `/game-map/index.html?view=3d&region=taejeon`
- `/game-map/index.html?view=3d&spot=37.390445,127.229677&name=장소이름`
- `/game-map/index.html?city=seoul&view=3d`는 서울 남산 구역을 연다. `city`가 없거나 `gwangju`면 광주다. 도시마다 다른 값은 [도시 설정](geodata/cities.json)에 있다. [도시](../design/TERRAIN-DATA-CANON.md#도시)
- `&light=dawn|day|dusk|night`를 붙이면 그 시각의 빛으로 연다. 장소 그림을 찍을 때는 `&still=1`로 내려오는 움직임을 끈다. `&clock=13:51`과 `&date=12-13`은 그 분과 날로 연다.
- 3D 지도 아래의 시계를 돌려 시각을 고르고 위쪽 꼭지로 시간을 흐르게 한다. 전투에서도 같다. [타임랩스](../design/LIGHTING-EFFECTS-CANON.md#타임랩스) 시간을 흐르게 하는 코드는 [fifteenmania(Magpie Labs)의 lqm-viewer](https://lqm.magpielabs.co.kr/)(MIT)를 본떴다.

구역을 새로 만들거나 다시 만드는 순서와 통과 조건은 [구역 만들기 스킬](../.agents/skills/build-locationquest-region/SKILL.md)에 있다. 원천 자료의 출처·판본·해시·보관 위치와 가공 단계는 [지형 데이터 정본](../design/TERRAIN-DATA-CANON.md#원천-자료)에, 구역마다 읽은 원천 파일과 만든 명령, 산출물 해시는 [제작 기록](geodata/builds.json)에 있다.

```sh
cd game-map
python3.13 -m venv .terrain-cache/venv
.terrain-cache/venv/bin/pip install -r tools/geography/requirements.txt
P=.terrain-cache/venv/bin/python
$P tools/geography/get_public_data.py <원자료 폴더> 15120692 15120688 15120865 …
$P tools/geography/collect_gis_buildings.py <AL_D010 폴더> <원자료 폴더>/buildings.json.gz --bbox 127.145 37.335 127.362 37.495
$P tools/geography/collect_shops.py <15083033 ZIP> <원자료 폴더>/shops.json
$P tools/geography/collect_region.py <원자료 폴더> <구역> --day <오늘 날짜>
$P tools/geography/build_scene.py --fetch --catalog geodata/<구역>.json --output <새 폴더>/<구역>
```

촬영 지점의 이름과 정류장 번호, 공원에서 찍을 물건은 [장소 목록](src/mapped/shots.json)에 있다. `db/places`를 바꾸면 `node game-map/tools/shots.mjs`로 다시 만든다. 다르면 지도 검사가 실패한다. 건물 자료에 없는 촬영 지점의 외곽은 [따로 적은 건물](src/mapped/halls.json)에 더한다. [촬영 지점의 모습](../design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습)

지도 화면, 장소 그림, 휴대폰 조건의 계측은 `npm run -s build:map` 뒤 [capture.mjs](tools/capture.mjs)로 만든다. 헤드리스 Chrome이 저장소의 `public/`을 직접 읽는다.

## 지도 전투

[첫 화면에서 전투에 들어가는 법과 조작](../game-mode/README.md#지도-전투) · [전투 규칙](../design/BATTLE-CANON.md) · [첫 화면으로 돌아가는 법](../design/UI-CANON.md#화면-배치)

## 경안천 자료

경안천 수변의 건물은 국토교통부 GIS건물통합정보의 외곽·용도·구조·층수·높이를 쓴다. 대장에 없는 최근 건물은 OpenStreetMap에서 보충한다. 수면·길·녹지는 OpenStreetMap, 교량·자전거도로·가로수·하천구역·거리 시설·등고선은 광주시 공간정보, 광주대로 차도·보도는 광주시 도로경계선, 원경 건물과 강은 Overture에서 왔다. 출처와 판본은 [원천 자료](../design/TERRAIN-DATA-CANON.md#원천-자료), 자료값과 표현값의 구분은 [같은 정본](../design/TERRAIN-DATA-CANON.md#자료값과-표현값)에 있다.

[판본 매니페스트](public/data/gyeongan/manifest.json)의 지물은 4,402건이다. 건물 1,065, 도로·보행로 213, 도로면 640, 횡단보도 168, 과속방지턱 54, 주차장 30, 가로등 561, 정류장 31, 신호등 1,050, 울타리 220, 가로수 291, 교량 14, 자전거도로 45, 녹지 11, 하천구역 3, 수체 2, 장소 표시 4건이다. 지면은 광주시 등고선을 12m 격자로 읽고, 장면 높이의 기준은 Copernicus 수면 부근 표본의 중간값 32.9m다. 장소 표시와 현장 인증점은 서로 다른 데이터다.

## 인계본 생성과 코드

```sh
cd game-map
staging=$(mktemp -d)
.terrain-cache/venv/bin/python tools/geography/build_scene.py --fetch --catalog geodata/gyeongan.json --output "$staging/gyeongan"
diff -qr public/data/gyeongan "$staging/gyeongan"
cd ..
npm run check:map
npm test --workspace game-map
```

[수집 목록](geodata/gyeongan.json)의 원본과 SHA-256이 맞아야 생성한다. 공공 파일이 개정되어 해시가 달라지면 판본과 내용을 검토해 수집 목록을 수정한다. OSM과 Overture는 [고정 입력](geodata/source/)을 사용한다. 출력은 기존 경로를 덮어쓰지 않는 새 디렉터리에 만든다. 렌더러는 인계본의 매니페스트와 레이어 7개를 한 번 읽는다. 카메라·물결·광원·지도 전환 중 DB 쓰기는 0회다.

광주대로 경계의 [고정 입력](geodata/source/gwangjudaero-20251120.json)은 광주시 SHP의 네 행에서 좌표를 읽은 자료다. 공식 ZIP의 압축을 푼 뒤 `python tools/geography/gwangjudaero.py <폴더>/RDL_RBLN_LS.shp <새 출력>.json`으로 행 좌표를 다시 추출한다. 이 명령은 SHP 해시와 PRJ 좌표계를 검사한다. [경계 행과 표현 범위](../design/TERRAIN-DATA-CANON.md#광주대로-차도와-보도)

| 모듈 | 역할 |
| --- | --- |
| [내려받기](tools/geography/get_public_data.py) · [건물 추리기](tools/geography/collect_gis_buildings.py) · [상가 추리기](tools/geography/collect_shops.py) · [구역 수집](tools/geography/collect_region.py) | 원천 파일에서 구역의 수집 목록과 추출본 |
| [취득](tools/geography/acquire.py) · [투영](tools/geography/projection.py) · [DSM](tools/geography/elevation.py) | 원본 해시, 좌표계와 표고 샘플 확인 |
| [벡터 처리](tools/geography/layers.py) · [국토교통부 건물](tools/geography/official_buildings.py) | 범위 자르기, 하천·교량 교차 확인, 중복 건물 제거, 지물 출처와 표시값 분리 |
| [장면 생성](tools/geography/build_scene.py) · [제작 기록](tools/geography/record_build.py) · [브라우저 인계](src/mapped/) | 레이어·판본 해시 발행과 검사, 구역별 제작 기록. 화면의 버튼·핀과 장면 상태 연결 |
| [2D](src/pixel-real/) · [3D](src/world-real/) | 2D는 픽셀 바닥·가림·그림자·물결, 3D는 지면 메시·수면 마스크·PBR·광원·반사를 조립 |
| [후보 검사](../verification/check-map-data.mjs) · [웹 검사](../verification/check-web.py) · [기록 검사](src/builds.test.js) | Git 후보와 Next.js 응답의 파일 검사, 송정교 위치 대조, 제작 기록과 산출물의 해시 대조 |

정규화 레이어에는 원본 ID, 공급원과 판본이 포함된다. OpenStreetMap 및 Overture 자료의 ODbL 레이어와 CC BY 출처는 지도에서 확인할 수 있다. 공공 시설과 표고의 출처도 함께 표시한다. [Overture 출처·이용 조건](https://docs.overturemaps.org/attribution/)

## 제작 실험 장면

시장 쪽 가상 입구에서 보행교를 건너 공원 산책로까지 이동하는 창작 장면에는 교량 경사와 조립, 물·빛·캐릭터를 시험한 기록이 남아 있다. [제작 실험 2D](http://127.0.0.1:43944/game-map/index.html?scene=illustration&view=2d) · [제작 실험 3D](http://127.0.0.1:43944/game-map/index.html?scene=illustration&view=3d)

## 제작 파일

| 파일 | 역할 |
| --- | --- |
| [layout.js](src/layout.js) · [river-source.json](src/river-source.json) | OSM 물길, 게임 좌표 변환, 보행교 높이와 공통 경로. 시장·공원 지점과 건물은 게임용 배치다. |
| [pixel-map.js](src/pixel-map.js) · [pixel-land.js](src/pixel-land.js) | 2D 지면·수면·보도·난간·지붕·나무·인물의 픽셀 레이어. 낮과 저녁 배경을 따로 그린다. |
| [world-3d.js](src/world-3d.js) · [terrain.js](src/terrain.js) | 지형 메시, 보행교와 상점, 낮·저녁 조명, 경로와 입체 카메라. 수면은 고정 크기 반사 타깃과 방향이 다른 파형으로 그린다. |
| [footbridge.blend](atlas/footbridge.blend) · [footbridge.glb](public/assets/footbridge.glb) | 교량 아치·난간·바닥과 깃발. GLB에 깃발 뼈대 2개와 `River breeze` 클립이 들어 있다. |
| [build_bridge.py](tools/build_bridge.py) · [surfaces.js](src/surfaces.js) | Blender 원본을 재생성하는 스크립트, 실제 색·노멀·거칠기 재질과 간판 연결. |
| [layout.test.js](src/layout.test.js) | 경로 끝점, 물길과 교량의 연결, 부두 지형의 면 방향, GLB의 재질·깃발 관절·웨이트를 확인한다. |

경안천 중심선은 [OpenStreetMap 원천](https://api.openstreetmap.org/api/0.6/map?bbox=127.2545,37.4068,127.2695,37.4153)의 way 160461741을 변환했다. 데이터의 [라이선스와 기여자 표기](https://www.openstreetmap.org/copyright)를 적용한다. 하천 밖 지형의 높이와 건물·보행로·상점은 게임용으로 제작했다. 좌표와 현장 통행을 아직 검증하지 않았다. 청석공원은 지역 맥락에 참고했다. [광주시 청석공원 자료](https://www.gjcity.go.kr/gjvision/apps/webzine/view/2010)

3D 재질은 Poly Haven의 CC0 자료를 축소한 로컬 파일을 사용한다. 지도는 GPU 압축판(ETC2·BC1 KTX)을 먼저 읽고, 둘 다 못 읽는 브라우저는 WebP를 읽는다. [메모리와 끊김](../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김) 콘크리트는 Charlotte Baglioni, Dario Barresi, Rico Cilliers의 자료를 썼다. 지형과 금속은 Amal Kumar의 자료를 썼다. [Concrete Wall 007](https://polyhaven.com/a/concrete_wall_007) · [Rocky Terrain 02](https://polyhaven.com/a/rocky_terrain_02) · [Rusty Metal Sheet](https://polyhaven.com/a/rusty_metal_sheet)

## 제작 파일 다시 만들기

Blender 5.2.0 LTS, cwebp·dwebp, Basis Universal v2.50(`basisu`, [공식 원본](https://github.com/BinomialLLC/basis_universal)에서 빌드)을 썼다. 아래 명령은 새 출력 폴더를 만든다. 내보낸 교량이나 재질을 현재 실행 경로에 넣기 전에 해시와 검사 결과를 대조한다.

```sh
cd game-map
staging=$(mktemp -d)
blender --background --factory-startup --python-exit-code 1 \
  --python tools/build_bridge.py -- --output-dir "$staging/bridge"
python3 tools/build_surfaces.py --output-dir "$staging/surfaces" --basisu <Basis Universal v2.50의 basisu>
cmp "$staging/bridge/public/assets/footbridge.glb" public/assets/footbridge.glb
cmp "$staging/surfaces/surface-sources.json" atlas/surface-sources.json
npm test
```

교량 출력의 `atlas/footbridge.blend`와 `public/assets/footbridge.glb`는 같은 생성 실행에서 나왔다. 스크립트는 이미 열려 있는 Blender 파일이나 기존 출력 덮어쓰기를 거부한다. 웹은 GLB 상판에서 중심선 높이를 한 번 샘플링한 뒤 경로와 인물을 그린다. 2D는 같은 루트에 경사 시작·끝 점을 넣고 물체의 투영된 발밑을 기준으로 그린다.

재질 생성은 [원본·변환 영수증](atlas/surface-sources.json)의 입력 SHA-256과 바이트를 비교한다. 색 맵은 sRGB, 노멀·거칠기는 데이터 맵으로 써서 검사한다. 같은 콘크리트를 GLB와 코드 생성 메시에서 쓸 때 UV 방향을 각각 적용한다. 기존 WebP 8개의 바이트 일치를 확인한 뒤 콘크리트 AO를 추가했다. 실제 지형판의 잔디 색·노멀·거칠기 맵 3개를 더해 출처 기록에 12개를 둔다. 2026-12-05부터 같은 품질 값에서 cwebp의 가장 느린 압축(`-m 6`)을 써서 12개가 245,908바이트에서 224,762바이트가 됐다. 경안천 수변에서 받는 7개를 원본과 비교한 PSNR은 전과 0.11dB 안에서 다르다. Khronos 검사에서 교량 GLB의 오류와 경고는 0건이었다. GLB에 내장하지 않고 실행 시 연결하는 UV에 대한 정보 10건은 남는다. [Blender 생성](tools/build_bridge.py) · [재질 생성](tools/build_surfaces.py) · [경로·상판·재질 검사](src/layout.test.js)

## 광원·효과 검토

낮과 저녁의 광원 설정을 바꾸면 2D 바닥 그림자와 면 밝기, 3D 방향광·반사·창 발광이 같은 판본을 읽는다. 비교 주소의 3D 계산 반사는 하늘·둔치색을 수식으로 계산한다. [광원과 환경 효과 정본](../design/LIGHTING-EFFECTS-CANON.md) · [반사 성능 표본](../research/RENDERING-LIGHT-AND-FX-20261203.md#경안천-실행에서-확인한-차이) · [제작 실험의 3D 계산 반사](http://127.0.0.1:43944/game-map/index.html?scene=illustration&view=3d&reflection=sky)

## 제작 실험 검사

macOS Chrome 세로 창에서 2D와 3D를 열었다. 시장에서 교량과 공원으로 이동하고, 지도 전환으로 목적지와 조명이 유지되는 것을 확인했다. 3D 근접 시점에서 교량 메시와 수면 반사를 확인했다. 지도 조작·물결·이동은 브라우저에서 처리한다. 지도에는 DB·LLM 연결이나 타이머 쓰기가 없다.

2D는 헤비멕 시리즈 원본, 3D는 OPEN CRAB 원본을 제품 채택의 품질 하한으로 적용한다. 참조 화면과 직접 비교했을 때 2D의 지형과 오브젝트 미술, 3D의 표면 마모와 자연물·물결에는 차이가 있다. 수정한 압축 빌드에서 두 모드를 열고 보행교까지 이동했다. Chrome에서 2D 경사 구간과 3D 상판 위 인물, 물결과 제방 표시를 가까운 시점에서 확인했다. iOS와 Android 실기기 처리 비용과 현장 동선은 별도 검증 범위다. [그래픽 렌더링 정본](../design/GRAPHICS-RENDERING-CANON.md) · [OPEN CRAB 원본](https://open-crab-canyon.vercel.app/) · [헤비멕 시리즈 조사](../records/PROJECT-REVIEW-20261202.md)


## 실제 지형의 표면층

2D는 땅의 종류마다 픽셀 무늬를 코드로 그리고 지도 좌표에 고정한다. 3D는 표면 마스크의 R에 물, G에 제방 습윤, B에 녹지, A에 물체 접촉 음영을 담아 한 지면 재질에서 합성한다. 길도 같은 접촉 채널을 받는다. 3D 잔디는 Charlotte Baglioni의 색·GL 노멀·거칠기 자료를 사용한다. 물은 하상에 자갈 무늬를 비추고 중간 물색, 잔물결, 평면 반사와 포말을 순서대로 합성한다. [Grass Ground · CC0](https://polyhaven.com/hi/a/grass_ground) · [표면 데이터](src/mapped/surface-detail.js) · [3D 지면](src/world-real/terrain-shader.js) · [3D 수면](src/world-real/water-shader.js)

## 실제 지형판 검사

원본에서 레이어와 매니페스트를 별도 경로에 재생성해 7개 파일의 바이트가 모두 일치하는 것을 확인했다. [장면 검사](src/mapped.test.js)는 잘못된 해시·파일 크기, 폴리곤 홀과 면 방향, 교량 위치, 제방 경계, 근접 시점과 장소 전환을 포함한다. 루비얀카는 변경된 수면 파일을 후보에서 차단했다. Next.js의 로컬 서비스에서 지도 HTML과 판본 레이어의 응답 바이트를 검사했다.

맥미니 Safari에서 웹 홈을 통해 지도를 열었다. 두 모드에서 청석공원과 송정교로 이동하고, 낮·저녁·시점 복귀와 근접 원근 시점을 확인했다. 좌상단 광원을 적용한 경안천 2D 판본은 PRD에 따라 1차 완성본으로 기록했다. 3D는 같은 Safari에서 OPEN CRAB과 비교했으며 대표 구조물의 표면 세부, 수면의 반사와 원경의 깊이가 하한에 미달했다. 3D 채택은 보류한다. [2D 검사 기록](../evidence/verification.md#좌상단-햇빛-및-2d-1차-완성본) · [3D 비교](../evidence/verification.md#open-crab-원본과-대표-구도-비교)

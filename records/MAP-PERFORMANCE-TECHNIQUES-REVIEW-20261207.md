# 지도 성능 기법 검토: 타일 스트리밍·오브젝트 풀링·LOD·절두체 컬링·빌드 스트리밍

[기록](../CANONICAL.md#문서-등급) · 2026-12-07 · [LocationQuest PRD](../PRD.md) · [렌더링 전략](../design/RENDERING-STRATEGY-CANON.md) · [지형 데이터](../design/TERRAIN-DATA-CANON.md)

다섯 가지 가운데 타일 스트리밍은 이미 하고 있다. 오브젝트 풀링·LOD·절두체 컬링은 일부만 하고, 빌드 스크립트의 스트리밍 처리는 하지 않는다. 지금 더할 가치가 큰 것은 두 가지다. 하나는 빌드 스크립트가 건물 100MB JSON을 한 번에 읽는 곳 세 군데를 줄 단위로 읽게 바꾸는 일이다. 다른 하나는 조각마다 새로 만들고 버리는 메시 버퍼를 칸에 다시 쓰는 풀링이다. 2026-12-07 develop(`c0328249`) 코드를 읽고, 빌드 입력의 크기와 메모리를 이 맥(M4 Pro, 24GB)에서 쟀다.

## 결론 표

| 항목 | LocationQuest 현황 | 더할 것 | 우선순위 |
| --- | --- | --- | --- |
| 타일 스트리밍 | 이미 함. 3D는 광주시 556조각(960m)을 카메라 둘레 820m만 받고 1,500m 넘게 멀어지면 내린다. 2D는 192px 그림 조각을 작업 스레드가 그린다. | 없음. 받는 범위·순서는 재서 정한 값이다. | 낮음 |
| 오브젝트 풀링 | 일부. 조각 칸 16개(평면도 텍스처·지면 버퍼), 고운 평면도 칸 4개, 강 거울 1장, 공용 재질, 벽 부품 인스턴스는 다시 쓴다. 건물·도로·물·나무 메시는 조각마다 만들고 버린다. | 지면 밖 메시의 GPU 버퍼도 칸에 미리 잡아 다시 쓴다(렌더링 전략의 "다음에 시험할 것" 1번에 있음). | 중간 |
| LOD(거리별 단순화) | 일부. 나무는 82m 밖에서 그림 한 장, 작은 부품은 320m 안에서만, 차는 110m 밖에서 단순 모형, 전봇대는 120~400m에서 단순 모형, 지은 조각 밖은 먼 땅(75m 격자와 건물 상자)이다. 건물·도로·물 자체는 거리와 관계없이 같은 모양이다. | 화면에서 작게 보이는 먼 조각의 건물·지면 단순화. PRD가 "정밀도는 화면에서 차지하는 크기로"라고 정해 그 범위 안에서만 한다. 효과는 재 보지 않았다. | 낮음~중간 |
| 절두체 컬링(화면 밖 제외) | 일부. Three.js가 메시마다 경계 구로 화면 밖을 뺀다. 조각의 메시는 재질별로 합쳐 커서 거칠게 빠진다. 직접 만든 것은 세부 짓기 순서, 강 거울, 작은 부품 칸이다. 인스턴스 하나하나는 빼지 않는다. | 인스턴스 단위 컬링(BatchedMesh 등). 2026-12-05에 메시를 150m 칸으로 나누자 그리기 명령이 늘어 오히려 느려졌으므로 재고 정한다. | 낮음 |
| 빌드 스크립트 스트리밍(NDJSON) | 없음. 건물 245,412채(압축 18.6MB, 풀면 100.2MB)와 상가 22.0MB를 `json.loads`로 한 번에 읽는다. 둘을 함께 읽으면 최대 RSS 1,152MB였다. | 건물 파일을 줄마다 지물 하나(NDJSON)로 바꾸고 읽는 세 곳을 한 줄씩 읽게 한다. | 중간 |

## 개념

- **타일 스트리밍.** 넓은 세계를 바둑판 조각으로 나눈다. 카메라 둘레의 조각만 받아 그리고, 가는 쪽은 미리 받고, 멀어진 조각은 메모리에서 내린다. 받는 양과 메모리가 세계 크기가 아니라 둘레 조각 수로 정해진다. [Cesium 3D Tiles 명세](https://github.com/CesiumGS/3d-tiles) · [Unreal World Partition](https://dev.epicgames.com/documentation/en-us/unreal-engine/world-partition-in-unreal-engine)
- **오브젝트 풀링.** 자주 만들고 버리는 객체(메시, 버퍼, 텍스처)를 미리 만들어 두고 다 쓰면 돌려받아 다시 쓴다. 새로 할당하고 가비지 수집하는 시간과 GPU에 다시 올리는 비용이 줄고, 메모리 상한이 풀 크기로 정해진다. 같은 모양을 여러 번 그리는 인스턴싱도 같은 목적으로 쓴다. [Game Programming Patterns: Object Pool](https://gameprogrammingpatterns.com/object-pool.html) · [Three.js 정리(dispose)](https://threejs.org/manual/#en/cleanup) · [Three.js InstancedMesh](https://threejs.org/docs/#api/en/objects/InstancedMesh)
- **LOD(Level of Detail).** 멀리 있어 화면에 작게 보이는 물체를 단순한 모양이나 그림으로 바꿔 그린다. 거리로 정하거나, 화면에서 생기는 오차(픽셀)로 정한다. [Three.js LOD](https://threejs.org/docs/#api/en/objects/LOD) · [3D Tiles의 기하 오차](https://github.com/CesiumGS/3d-tiles/tree/main/specification#geometric-error)
- **절두체 컬링.** 카메라가 보는 공간(앞이 잘린 피라미드, 절두체) 밖에 있는 물체를 그리지 않는다. Three.js는 메시마다 경계 구가 절두체와 겹치는지 보고 겹치지 않으면 뺀다(`frustumCulled`, 기본 켜짐). 가려진 물체까지 빼는 것은 가림 컬링이다. [Three.js Object3D.frustumCulled](https://threejs.org/docs/#api/en/core/Object3D.frustumCulled) · [Three.js BatchedMesh](https://threejs.org/docs/#api/en/objects/BatchedMesh) · [LearnOpenGL Frustum Culling](https://learnopengl.com/Guest-Articles/2021/Scene/Frustum-Culling)
- **NDJSON·스트리밍 처리.** 큰 JSON 하나를 통째로 읽으면 파일보다 몇 배 큰 객체가 한꺼번에 메모리에 생긴다. NDJSON(JSON Lines)은 줄마다 JSON 객체 하나를 둔다. 한 줄씩 읽어 처리하고 버리므로 메모리가 파일 크기가 아니라 한 줄 크기로 정해진다. 지리 자료에는 같은 생각의 GeoJSON Text Sequences가 있다. [NDJSON 명세](https://github.com/ndjson/ndjson-spec) · [JSON Lines](https://jsonlines.org/) · [RFC 8142 GeoJSON Text Sequences](https://www.rfc-editor.org/rfc/rfc8142) · [Node.js readline](https://nodejs.org/api/readline.html) · [Python ijson](https://pypi.org/project/ijson/)

## LocationQuest 현황 (코드 근거)

### 타일 스트리밍: 이미 함

- 3D 지도는 광주시를 960m 조각 556개로 나눈다. 보는 지점 820m 안의 조각과 1.6초 뒤 갈 곳 820m 안의 조각을 받고, 한 번에 세 조각까지 받고, 1,500m 넘게 멀어진 조각은 내린다. [tile-world.js:67](../game-map/src/world-real/tile-world.js) `needed = 820, heading = 1.6, kept = 1500, fetching = 3` · 받기 [tile-world.js:756](../game-map/src/world-real/tile-world.js) `stream()` · 열기·내리기 `open()`(238행)·`close()`(264행)
- 조각 레이어는 하나씩 받아 해시를 대조한다(레이어 하나 최대 587KB, 상한 3MB). [load-tiles.js:25](../game-map/src/mapped/load-tiles.js) · [tile-index.js:25](../game-map/src/mapped/tile-index.js)
- 조각을 다 짓기 전과 1,600m 밖은 먼 땅이 메운다(75m 격자 높이, 그림 한 장, 건물 상자). [far-ground.js](../game-map/src/world-real/far-ground.js)
- 무거운 계산(평면도, 지면, 벽)은 작업 스레드가 조각 바이트로 하고, 1.5초 할 일이 없으면 스레드를 끝낸다. [plan-worker.js](../game-map/src/world-real/plan-worker.js)
- 2D 지도는 192px 그림 조각을 작업 스레드가 가운데부터 그리고 일정 수만 남긴다. [pixel-real/tiles.js:1](../game-map/src/pixel-real/tiles.js)
- 잰 값: 운영 Chromium 390에서 지도 열림 0.83~1.85초, 첫 열기 전송 3.5~4.5MB(2026-12-06 전체 점검).

### 오브젝트 풀링: 일부

- 다시 쓰는 것
  - 조각 칸 16개. 칸마다 평면도 텍스처 세 장을 지도를 열 때 만들고 조각이 바뀌어도 다시 쓴다. [tile-world.js:65](../game-map/src/world-real/tile-world.js) `tileSlots = 16`
  - 지면 메시 버퍼. 칸마다 하나를 두고, 다음 조각이 더 크면 1.25배로 다시 잡는다. [tile-world.js:188](../game-map/src/world-real/tile-world.js) `groundIn()`
  - 가까운 조각의 고운 평면도 칸 4개. [tile-world.js:70](../game-map/src/world-real/tile-world.js)
  - 강 거울 한 장을 모든 조각이 함께 쓴다. [water.js](../game-map/src/world-real/water.js) `sharedMirror()`
  - 재질은 모든 조각이 함께 쓰고 조각을 내릴 때 남긴다. [tile-world.js:123](../game-map/src/world-real/tile-world.js)
  - 실외기·창틀 같은 벽 부품은 종류마다 인스턴스 메시 하나에 모든 조각의 것을 담고, 모자라면 키운다. [facade-props.js:219](../game-map/src/world-real/facade-props.js) · 나무 모형과 먼 나무 그림 [vegetation.js:110](../game-map/src/world-real/vegetation.js)
- 다시 쓰지 않는 것: 건물 벽·지붕, 도로 칠, 물, 다리, 나무 배치, 시설은 조각마다 새 지오메트리로 만들고, 조각을 내릴 때 모두 dispose한다. [tile-world.js:264](../game-map/src/world-real/tile-world.js) `close()`
- 잰 값: 2026-12-06 쓰지 않는 GPU 몫을 놓자 경안시장 지상의 GPU 프로세스 phys_footprint 최고 중앙값이 846 → 794.5MB가 됐다. 구역 다섯 곳을 두 바퀴 돌 때 GPU 프로세스는 이전 판 796 → 917MB, 고친 판 558~623MB였다. 이 맥의 WebKit은 전체 수집을 미뤄, 구역을 옮길 때마다 탭이 약 90MB씩 늘었다. [렌더링 전략: 메모리와 끊김](../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김) · [다음에 시험할 것](../design/RENDERING-STRATEGY-CANON.md#다음에-시험할-것)

### LOD: 일부

- 나무: 82m 안은 줄기·가지·잎 모형, 밖은 세 높이에서 찍은 그림 한 장(인스턴스). [vegetation.js:115](../game-map/src/world-real/vegetation.js) `reach = 82`
- 작은 부품: 건물 장식, 1층 상가, 간판, 가로등, 표지 등은 120m 칸으로 잘라 눈 320m 안의 칸만 보인다. [detail-range.js:4](../game-map/src/world-real/detail-range.js) `cell = 120` · [detail-range.js:64](../game-map/src/world-real/detail-range.js)
- 가까운 세부는 눈 330m 안의 240m 사각형만 짓는다. [tile-world.js:591](../game-map/src/world-real/tile-world.js)
- 차는 110m 밖에서 바퀴·등·거울 없는 모형이다. [car-model.js:54](../game-map/src/world-real/car-model.js) 전봇대는 120~400m에서 단순 모형이다. [street-fixtures.js:161](../game-map/src/world-real/street-fixtures.js)
- 평면도는 눈 200m 안 조각에서 두 배 고운 판을 쓴다. [tile-world.js:70](../game-map/src/world-real/tile-world.js)
- 지은 조각 밖은 먼 땅(75m 격자, 건물을 감싸는 상자)이다. 그리는 끝은 800~1,600m이고 안개가 가린다. [far-ground.js](../game-map/src/world-real/far-ground.js) · [draw-reach.js:6](../game-map/src/world-real/draw-reach.js)
- 느린 기기는 측정에 따라 그리는 해상도부터 낮춘다. [frame-budget.js](../game-map/src/world-real/frame-budget.js)
- 2D는 여덟 확대 단계마다 그 크기에 맞는 창문·간판·지붕을 다시 그린다. 픽셀 하나가 2.4m 이상이면 집을 조금 크게 그리고 자리가 없는 집은 뺀다. [그래픽 렌더링: 2D 지도와 핀](../design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀)
- 하지 않는 것: 건물·도로·물·지형의 모양은 지은 조각 안에서 거리와 관계없이 같다. PRD LQ-05는 "화면에 보이는 건물·땅·길·물·나무는 위치와 관계없이 실제 외곽선과 층수 높이…로 그린다. 정밀도는 화면에서 차지하는 크기로 정하며, 자동차·사람·간판·가로등 같은 작은 세부만 카메라와의 거리에 따라 그린다"고 정한다.
- 잰 값(2026-12-05): 지도 전체를 합쳐 그리면 삼각형 59.7만·그리기 명령 76회·2.7~3.6ms였다. 세부만 가까이에서 보이게 하자 36.1만·112회·2.7~3.3ms였다. [지도 렌더링 경과 기록](MAP-RENDERING-HISTORY-20261207.md#2026-12-05-이전-실험)

### 절두체 컬링: 일부

- Three.js 기본 컬링이 메시마다 경계 구로 화면 밖을 뺀다. 조각의 건물·도로는 재질별로 합친 큰 메시라, 조각의 일부만 보여도 그 메시 전체를 그린다.
- 일부러 끈 것: 먼 땅과 먼 건물 상자, 먼 나무 그림, 잔디, 걷는 사람, 새, 벽 부품, 길 안내 선. 셰이더가 정점을 옮기거나 인스턴스가 조각 전체에 퍼져 경계 구가 맞지 않기 때문이다. [far-ground.js:116](../game-map/src/world-real/far-ground.js) · [vegetation.js:131](../game-map/src/world-real/vegetation.js) · [ground-cover.js:57](../game-map/src/world-real/ground-cover.js) · [walkers.js:50](../game-map/src/world-real/walkers.js) · [birds.js:40](../game-map/src/world-real/birds.js) · [facade-props.js:227](../game-map/src/world-real/facade-props.js) · [route-line.js:12](../game-map/src/world-real/route-line.js)
- 직접 만든 것
  - 카메라가 멈춘 뒤 시야(사방 30m 넓힌 상자)에 든 조각과 사각형의 세부만 짓는다. [tile-world.js:607](../game-map/src/world-real/tile-world.js) `inView()`
  - 강 거울은 거울을 읽는 강의 120m 칸이 시야에 들 때만 그린다. 광주종합터미널 지상에서 그리기 명령이 441 → 332회, 삼각형이 109만 → 77만 개가 됐다. [tile-world.js:921](../game-map/src/world-real/tile-world.js) · [water-cells.js](../game-map/src/world-real/water-cells.js)
  - 작은 부품은 120m 칸으로 잘라 칸마다 경계 상자를 가지므로 기본 컬링이 칸 단위로 뺀다. [detail-range.js](../game-map/src/world-real/detail-range.js)
- 하지 않는 것: 인스턴스 하나하나의 컬링, 건물에 가려진 물체를 빼는 가림 컬링.
- 잰 값(2026-12-05): 모든 메시를 150m 칸으로 나누자 삼각형은 40.8만으로 줄었지만 그리기 명령이 223회로 늘어 3.4~4.1ms로 느려졌다. [지도 렌더링 경과 기록](MAP-RENDERING-HISTORY-20261207.md#2026-12-05-이전-실험)

### 빌드 스크립트 스트리밍: 없음

| 읽는 곳 | 파일 | 크기 | 방식 |
| --- | --- | --- | --- |
| 조각 빌드의 입력 나누기 [build_tiles.py:98](../game-map/tools/geography/build_tiles.py) | 건물(`gwangju-buildings-wide.json.gz`, 245,412채) | 압축 18.6MB, 풀면 100.2MB | `json.loads(gzip…read())` 한 번에 |
| 같은 곳 [build_tiles.py:99](../game-map/tools/geography/build_tiles.py) | 상가(`shops.json`, 16,662행) | 22.0MB | `json.loads(read_text())` 한 번에 |
| 구역 수집 [collect_region.py:62](../game-map/tools/geography/collect_region.py) · [90행](../game-map/tools/geography/collect_region.py) | 같은 건물·상가 | 위와 같음 | 구역마다 한 번에 읽고 범위로 거른다 |
| 장소 후보 [db/places/records.py:108](../db/places/records.py) | 건물(`world2/buildings.json.gz`) | 압축 15.0MB | `json.load(gzip…)` 한 번에 |
| 코스 지도 그림 [db/places/build_boards.mjs:18](../db/places/build_boards.mjs) · 걷는 길 [build_walks.py:360](../db/places/build_walks.py) | 물·성벽·길·보행로 Overpass 추출 | 1.6~1.9MB | 한 번에 |
| 그 밖의 도구, `scripts/`, `verification/` | 조각·구역 레이어, 코스 파일 | 조각 레이어 최대 587KB, 코스 파일 10KB 안 | 한 번에(작아서 문제없음) |

- 잰 값(2026-12-07, 이 맥): 건물과 상가를 지금 방식으로 함께 읽으면 3.15초, 최대 RSS 1,152MB였다. 조각 빌드는 이 둘을 끝나는 자식 프로세스 하나에서 읽어 조각별 파일로 나누고, 작업자는 자기 조각 파일만 읽는다. [build_tiles.py:95](../game-map/tools/geography/build_tiles.py) `split_inputs()`
- 지난 빌드 메모리 사고는 JSON 때문이 아니었다. 2026-12-05 조각 빌드에서 작업자 하나가 15~24GB가 되어 맥미니가 스왑 75GB까지 몰려 재시작됐다. pyshp 3.1이 압축 shapefile Reader와 그 바이트를 캐시로 붙들었고, 조각마다 Reader를 새로 만든 것이 원인이었다. Reader를 프로세스마다 하나만 만들게 고친 뒤 556조각 빌드의 작업자 최고는 1,196MB, 부모 최고는 321MB였다. [지도 렌더링 경과 기록](MAP-RENDERING-HISTORY-20261207.md#지형-데이터에서-옮긴-것)
- 지금 있는 안전장치: 빌드 합계 8GB, 작업자 기본 2개, 작업자마다 phys_footprint 3,000MB를 넘으면 멈춤, 스왑이 1분에 1GB 넘게 늘거나 메모리 여유가 20% 밑이면 새 조각을 주지 않는다. [지형 데이터: 땅 조각의 메모리](../design/TERRAIN-DATA-CANON.md#땅-조각)

## 더할 것과 우선순위

1. **빌드 스크립트의 건물 파일을 NDJSON으로(중간).**
   - 할 일: `collect_gis_buildings.py`가 건물을 줄마다 지물 하나로 쓰게 바꾼다. 읽는 세 곳(`build_tiles.py`의 입력 나누기, `collect_region.py`, `db/places/records.py`)이 한 줄씩 읽어 범위 밖 건물을 바로 버리게 한다. 상가 22MB도 같은 방식으로 바꿀 수 있다.
   - 효과: 입력 나누기와 구역 수집의 최대 메모리가 1,152MB(지금 측정)에서 남기는 건물만큼으로 준다. 구역 수집은 범위 안 몇천 채, 입력 나누기는 조각별로 쓰고 버리는 양만큼이다. 바꾼 뒤 같은 명령으로 다시 재서 적는다.
   - 들 일: 파일 형식이 바뀌므로 원천 해시를 다시 기록하고, 구역 하나와 조각 몇 개를 다시 만들어 산출물이 바이트 단위로 같은지 대조한다.
   - 지금 위험하지 않은 이유: 둘을 한 번에 읽는 곳은 작업자가 아닌 자식 프로세스 하나이고 3,000MB 상한 안이다. 다른 세션과 맥을 함께 쓸 때 스왑이 빠듯하면(2026-12-07 측정 때 스왑 12GB 가운데 11.4GB 사용) 1GB도 부담이 된다.
2. **조각 메시 버퍼의 풀링(중간).**
   - 할 일: 지면처럼 건물 벽·도로 칠·물의 GPU 버퍼도 칸마다 크게 잡아 두고, 조각이 바뀔 때 새로 만들지 않고 채워 쓴다.
   - 효과: 구역을 옮기거나 멀리 끌 때 WebKit 탭이 늘던 양(이 맥에서 구역마다 약 90MB, 전체 수집 전)과 GPU 업로드 끊김이 준다.
   - 먼저 할 일: 실제 아이폰에서 구역을 여러 번 옮긴 뒤의 탭 메모리를 잰다(렌더링 전략 "다음에 시험할 것" 3·4번). 늘지 않으면 하지 않는다.
3. **먼 조각의 화면 크기 기준 단순화(낮음~중간).**
   - 할 일: 위에서 볼 때 화면에서 몇 픽셀로 보이는 먼 조각은 건물을 상자로, 지면을 성긴 격자로 그린다.
   - 효과와 비용: 재 보지 않았다. 위에서 본 기본 시점의 프레임은 지금 기준 안(프레임 간격 p95 16.7~16.8ms)이다. 휴대폰에서 기준을 넘는 구도가 나오면 그 구도에서 재고 시작한다.
4. **인스턴스 단위 컬링(낮음).**
   - 할 일: 조각 전체에 퍼진 인스턴스 메시(나무, 벽 부품)를 칸으로 나누거나 BatchedMesh로 바꿔, 화면 밖 인스턴스를 뺀다.
   - 효과와 비용: 2026-12-05 실험에서 나누면 그리기 명령이 늘어 느려졌다. 삼각형이 병목인 구도가 확인될 때만 한다.
5. **타일 스트리밍(할 것 없음).** 이미 쓰고 있고 받는 범위와 순서는 재서 정했다. 실제 휴대폰에서 끌 때 빈 조각이 오래 보이면 받는 범위(820m)와 미리 받는 시간(1.6초)을 그 기기에서 다시 잰다.

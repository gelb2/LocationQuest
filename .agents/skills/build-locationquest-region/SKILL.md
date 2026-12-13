---
name: build-locationquest-region
description: LocationQuest 지도 자료를 만들 때 쓴다. 새 코스의 지도 구역(땅 조각에서 자르거나 원천에서 수집), 2D·3D 검사, 촬영 지점의 주인공, 성공 화면 장소 그림, 성능 측정, 배포를 순서대로 하고 단계마다 통과 조건을 확인한다. 코스·장소 자료는 build-locationquest-course, 화면 품질은 render-locationquest-environments가 맡는다.
---

# LocationQuest 지도 자료 만들기

[안내](../../../CANONICAL.md#문서-등급) · [PRD LQ-05](../../../PRD.md#첫-시험-범위) · [지형 데이터와 렌더러 인계](../../../design/TERRAIN-DATA-CANON.md) · [그래픽 렌더링](../../../design/GRAPHICS-RENDERING-CANON.md) · [렌더링 전략](../../../design/RENDERING-STRATEGY-CANON.md)

순서는 [코스 만들기](../build-locationquest-course/SKILL.md)(코스·장소 자료) → 이 스킬(지도 자료) → [환경 그래픽](../render-locationquest-environments/SKILL.md)(화면 품질)이다. 규칙과 자료값·표현값의 구분은 정본에 있다. 이 스킬은 순서와 명령, 통과 조건만 적는다. 파이썬은 [requirements](../../../game-map/tools/geography/requirements.txt)를 설치한 Python 3.13으로 `game-map/`에서 실행한다. 환경은 [README](../../../game-map/README.md#구역)의 두 줄로 만든다. 원천 파일은 기준 checkout의 `game-map/.terrain-cache/`에 보관하고 새로 받은 파일은 그 옆의 새 폴더에 둔다.

구역 하나는 촬영 지점을 담은 범위(`bbox`)와 그 둘레 800m를 같은 방식으로 그린다. 둘레의 크기는 수집 목록의 `reachM`, 범위 둘레 330m까지만 넣는 시설은 [구역 수집](../../../game-map/tools/geography/collect_region.py)의 `NEAR`다. 구역과 함께 여는 범위 둘레 60m는 [장면 만들기](../../../game-map/tools/geography/build_scene.py)의 `KEEP`과 [구역 범위](../../../game-map/src/mapped/region-box.js)의 `keep`이며 두 값은 같아야 한다.

> **사용자 지시(2026-12-13):** 1~7단계를 하나라도 건너뛰거나 "해당 없음"으로 넘기면 그 구역은 실패다. 3D 작업은 시작 전에 `.agents/skills/threejs-*` 가운데 해당 스킬을 읽고 따른다. 6단계 성능 측정은 2026-12-15 00:50까지 사용자 지시로 일괄 측정 대기이며, 기한 뒤 그동안 만든 구역을 모두 잰다.

> **그래픽 하한(2026-12-13 사용자 지시, 절대 규칙):** 서울 구역은 남산 3D 웹 지도 https://namsan-summit.bouncydell16.chatgpt.site/ (소스와 판 이미지는 `.git/team/reference/astra-namsan/site/`) 수준에 못 미치면 완료가 아니다. 숲은 개별 나무와 계절 색, 도시는 빽빽한 작은 건물 블록, 광장은 계단·난간·벤치·화단·바닥 무늬, 사람 무리, 부드러운 그림자·접촉 음영, 시각별 빛 변화까지 기준과 같은 구도 대조 시트로 확인한다. 세부 근거는 [AGENTS](../../../AGENTS.md).

## 1. 경계 정하기

`game-map/geodata/regions.json`에 `id`, `title`, `bbox`(서·남·동·북 경위도), 지도에 표시할 장소(`featured`)를 더한다. 코스 파일이 [픽셀 지도 대기 목록](../../../game-map/src/pixel-courses.js)에 있으면 그 줄을 지운다.

- 통과: 그 코스의 촬영 지점이 모두 `bbox` 안에 있다. `npm test --workspace game-map`의 구역 검사가 확인한다.
- 통과: 다른 구역의 `bbox`와 겹치지 않는다. 지도는 촬영 지점을 담은 첫 구역을 열므로, 겹친 곳의 지점은 목록에서 앞선 구역으로 간다. 둘레 800m끼리는 겹쳐도 된다.

## 2. 구역 자료

구역 자료는 두 방법으로 만든다. 코스의 장소가 광주시 땅 조각 위에 있으면 조각에서 자른다(2-A). 조각에 없는 원천을 넣거나 기존 구역을 원천에서 다시 만들 때만 원천에서 수집한다(2-B). 땅 조각 자체를 다시 만드는 일은 [땅 조각](../../../design/TERRAIN-DATA-CANON.md#땅-조각)의 만들기·메모리 규칙을 따른다.

### 2-A. 땅 조각에서 자르기

```sh
node game-map/tools/geography/regions_from_tiles.mjs <코스 id>...
python3 game-map/tools/geography/build_courses.py
npm run check:map
```

`<코스 id>`는 `db/places/walk-<코스 id>.json`의 이름이다. 도구는 코스 장소와 둘레 200m를 담는 상자를 범위(`bbox`)로, 그 가운데를 원점으로 잡는다. 범위 둘레 800m 안에 통째로 든 조각의 지물을 구역 좌표로 옮겨 담는다. 레이어 하나가 1.9MB를 넘으면 둘레를 600m, 400m로 줄인다. 가로등·신호는 범위 둘레 330m까지만 담는다. 구역 장소는 범위 안의 이름 있는 공원·다리·건물 네 곳까지다. 구역이 둘레를 스스로 담으므로 둘레 파일은 레이어 없는 매니페스트만 둔다. `geodata/regions.json`, 조각 목록의 구역 원점, 조각 칸의 동네 이름(`areas.json`)을 함께 고치고, [제작 기록](../../../game-map/geodata/builds.json)에 구역의 명령과 장면 해시를 적는다(`cut: "tiles"`, 원천 파일 없음). 2026-12-07에 새 코스 13개의 구역을 이 방법으로 만들었다. [도구](../../../game-map/tools/geography/regions_from_tiles.mjs)

- 통과: `check:map`이 모든 구역을 통과한다. 도구 출력의 `largest`가 1.9MB 안이다.
- 통과: 4단계에서 새 구역이 3D와 2D 모두 오류 없이 열린다.

### 2-B. 원천에서 수집

#### 원천 확보

```sh
P=.terrain-cache/venv/bin/python
$P tools/geography/get_public_data.py <원자료 폴더> 15120692 15120688 15120865 15120746 15120737 15120728 15101144 15120724 15036910 15120742 15036928 15120686 15120858 15120863 15101132 15120850 15120729 15120739 15120690 15120708 15121143 15120820 15091505
$P tools/geography/collect_gis_buildings.py <AL_D010 압축을 푼 폴더> <원자료 폴더>/buildings.json.gz --bbox 127.11 37.26 127.49 37.53
$P tools/geography/collect_shops.py <15083033 ZIP> <원자료 폴더>/shops.json
```

GIS건물통합정보(AL_D010)는 V-World 로그인이 필요하다. 보관본이 없거나 판이 바뀌었으면 사용자에게 받아 달라고 요청한다. 구역 수집은 원자료 폴더의 `buildings.json.gz`라는 이름만 읽는다. 범위를 넓혀 새로 추린 파일은 그 이름으로 원자료 폴더에 두거나 링크한다.

- 통과: 출력된 SHA-256이 [제작 기록](../../../game-map/geodata/builds.json)의 `files`와 같다. 다르면 판본을 확인하고 `files`의 항목을 새 파일로 고친다.
- 통과: `bbox`에 사방 800m(경도 약 0.0091°, 위도 약 0.0072°)를 더한 사각형이 `buildings.json.gz`의 범위 안에 있다. 지금 보관본은 경도 127.11~127.49, 위도 37.26~37.53이다. 벗어나면 넓힌 범위로 다시 추리고 새 파일로 기록한다.

#### 장면 자료

```sh
$P tools/geography/collect_region.py <원자료 폴더> <구역> --day <오늘 날짜>
$P tools/geography/build_scene.py --fetch --catalog geodata/<구역>.json --output <새 폴더>/<구역>
cp -R <새 폴더>/<구역> public/data/<구역> && cp -R <새 폴더>/<구역>-ring public/rings/<구역>
$P tools/geography/record_build.py <구역> --raw <원자료 폴더> --day <오늘 날짜>
cd .. && npm run check:map && node verification/audit-map-features.mjs <구역> && npm test --workspace game-map
```

`build_scene.py`는 구역 파일(`<구역>`)과 둘레 파일(`<구역>-ring`)을 함께 만든다. 구역을 다시 만들면 두 폴더를 모두 바꾼다. 수집하는 동안 작업 폴더에서 `git stash`나 브랜치 전환을 하지 않는다. 그 사이에 쓰인 수집 목록과 추출본이 다른 판의 코드로 만들어진다.

기존 구역을 다시 만들 때는 저장소 밖의 새 폴더에서 수집해 결과를 `cmp`·`diff -r`로 비교한다. 경안천을 [구역 수집](../../../game-map/tools/geography/collect_region.py)으로 다시 모으면 처음 수집과 아래가 다르다. 광주대로 도로경계선과 원점, 표시할 장소는 이전 수집 목록의 값을 이어받는다.

- OpenStreetMap 기여자 이름, 집의 이름, 사람 이름일 수 있는 상호 한 곳이 빠진다.
- 하천 자료(`streams`)가 들어가 좁은 하천이 땅을 따라 흐른다.
- 간선도로(`trunk` 등)가 길 목록에 들어간다.

- 통과: 세 검사가 모두 통과한다. 구역 검사는 구역과 둘레를 압축한 합이 상한 안인지, 하천이 둑보다 낮은지, 간판과 집에 사람 이름일 수 있는 이름이 없는지 본다. 제작 기록 검사는 둘레 매니페스트의 해시도 대조한다.
- 통과: 다시 만든 경우 수집 목록, 추출본, 장면 파일이 저장소와 같다. 다르면 OSM 갱신, 원천 판 변경, 도구 변경 가운데 무엇인지 찾아 [제작 기록](../../../game-map/geodata/builds.json)과 [검사 기록](../../../evidence/verification.md)에 적는다.

### 2-C. 서울 광고 자리(ads)

서울 구역 목록이나 서울 조각이 바뀌면 저장소 루트에서 `node game-map/tools/ads/ground-sites.mjs`를 돌려 [지상 광고판 자리](../../../SKY-ADS-CANON.md#지상-광고판-자리) 파일을 다시 쓰고 `npm test --workspace game-map`의 광고 시험을 통과시킨다.

## 3. 2D·3D 검사

```sh
npm run -s build:map
node game-map/tools/capture.mjs look <시트.jpg> '[["view=3d&region=<구역>"],["view=2d&region=<구역>"],["view=3d&region=<구역>&light=dusk"],["view=2d&region=<구역>&light=night"]]'
```

- 통과: 시트를 직접 본다. 지면에 빈틈이 없고, 물이 둑 아래에 있고, 건물·다리·길이 2D와 3D에서 같은 자리에 있다. 둘레의 건물에 외벽과 지붕이 있고 길에 도로면과 보도가 보인다. 그리는 끝이 안개에 가려 보이지 않는다. 3D 줄에 p95, 드로콜, 삼각형, 텍스처 수가 찍힌다.

## 4. 촬영 지점의 주인공

`db/places`가 바뀌었으면 `node game-map/tools/shots.mjs`로 [장소 목록](../../../game-map/src/mapped/shots.json)을 다시 만든다. 건물 자료에 없는 촬영 지점은 [따로 적은 건물](../../../game-map/src/mapped/halls.json)에 외곽을 더한다. 주인공의 모양과 자리는 [촬영 지점의 모습](../../../design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습)을 따른다. 정류장, 공공건물 정문, 마을회관, 다리, 공원 시설, 성문과 옛 건물, 곤지암 바위와 역은 틀이 있다. 보건지소, 복지회관, 보훈회관, 섬, 물가 공원, 보행교는 틀이 없어 먼저 만든다. 찍을 물건이 장소 파일에 없으면 product 담당에게 요청한다.

```sh
node game-map/tools/capture.mjs look <시트.jpg> '[["view=3d&spot=<위도>,<경도>&name=x&still=1"]]'
```

- 통과: 도착한 자리에서 미션이 찍으라고 한 물건이 화면 가운데에 보이고 그 이름이 읽힌다. 확인한 값과 표현값이 [자료값과 표현값](../../../design/TERRAIN-DATA-CANON.md#자료값과-표현값)에 맞는다.

## 5. 장소 그림

```sh
node game-map/tools/capture.mjs stills <새 폴더> '<그림 이름 정규식>'
python3 game-map/tools/geography/build_courses.py
```

빛을 주지 않으면 [제작 기록](../../../game-map/geodata/builds.json)의 `stills.day`에 있는 그림은 한낮, 나머지는 아침으로 찍는다. `build_courses.py`는 웹의 `src/entities/quest/map-regions.ts`(구역 범위)와 `place-stills.ts`(장소 그림)를 다시 쓴다. 병렬 작업에서 두 파일은 product 담당의 영역이므로 바뀐 내용을 최종 보고에 적는다.

- 통과: 접촉 시트에서 주인공이 그늘에 들거나 벽에 가리지 않는다. 그런 그림은 정규식 뒤에 `day`를 붙여 다시 찍고 이름을 `stills.day`에 더한다. 고른 그림만 `public/places`에 옮긴다.
- 통과: `db/places`의 모든 장소에 그림이 있다. 없으면 `build_courses.py`가 이름을 말하고 멈춘다.

## 6. 성능 측정

```sh
node game-map/tools/capture.mjs phone 'region=<구역>' 'spot=<위도>,<경도>' 'desk:region=<구역>'
```

같은 구도를 이전 판본과 번갈아 두 번씩 잰다. 이전 판본은 저장소 밖의 새 폴더에 `public`과 `game-map/tools/capture.mjs`를 복사해 같은 명령으로 잰다.

- 통과: 휴대폰 조건(390×844, 배율 3, CPU 4분의 1)에서 열리는 시간 3.5초, 내려받는 양 2.9MB 안이다. 처음 3.4초(시점이 내려오는 동안)와 9.5초 뒤의 프레임 간격 p95가 16.7ms에 가깝다. 이 맥의 그래픽 칩은 휴대폰이 아니므로 결과를 그렇게 적는다.

## 7. 배포

측정값, 다시 만든 결과, 확인하지 못한 것을 [검사 기록](../../../evidence/verification.md)에 적는다. 병렬 작업이면 [병렬 작업 지침](../../team/BRIEF.md)의 배포 명령을, 아니면 [브랜치 관리](../../../BRANCH-MANAGEMENT.md)를 따른다.

- 통과: 배포 스크립트의 지도·문서·웹 검사가 모두 통과한다.
- server(서울 구역): `regions.json`에 구역이 더해지면 `python3 scripts/build-seoul-places.py game-map/.terrain-cache/seoul db/places/seoul`로 그 구역 장소 파일을 만들어 배포하고, 운영에는 조정자가 `vercel env run -e production -- node scripts/register-area-course.mjs db/places/seoul auto --publish`로 넣는다. [장소만 등록](../../../QUEST-COURSE-CANON.md#여러-지역-한-번에-등록)

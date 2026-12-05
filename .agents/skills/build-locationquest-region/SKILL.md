---
name: build-locationquest-region
description: LocationQuest 게임 지도에 새 구역을 더하거나 기존 구역을 원천 자료에서 다시 만들 때 쓴다. 경계, 원천 확보, 장면 자료, 2D·3D 검사, 촬영 지점, 장소 그림, 성능 측정, 배포를 순서대로 하고 단계마다 통과 조건을 확인한다.
---

# LocationQuest 구역 만들기

[PRD LQ-05](../../../PRD.md#첫-시험-범위) · [지형 데이터와 렌더러 인계](../../../design/TERRAIN-DATA-CANON.md) · [그래픽 렌더링](../../../design/GRAPHICS-RENDERING-CANON.md) · [렌더링 전략](../../../design/RENDERING-STRATEGY-CANON.md)

규칙과 자료값·표현값의 구분은 정본에 있다. 이 스킬은 순서와 명령, 통과 조건만 적는다. 파이썬 명령은 `game-map/`에서 `.terrain-cache/venv/bin/python`으로 실행한다. 환경은 [README](../../../game-map/README.md#구역)의 두 줄로 만든다. 원천 파일은 기준 checkout의 `game-map/.terrain-cache/`에 보관하고 새로 받은 파일은 그 옆의 새 폴더에 둔다.

## 1. 경계 정하기

`game-map/geodata/regions.json`에 `id`, `title`, `bbox`(서·남·동·북 경위도), 지도에 표시할 장소(`featured`)를 더한다. 코스 파일이 [픽셀 지도 대기 목록](../../../game-map/src/pixel-courses.js)에 있으면 그 줄을 지운다.

- 통과: 그 코스의 촬영 지점이 모두 범위 안에 있다. `npm test --workspace game-map`의 구역 검사가 확인한다.

## 2. 원천 확보

```sh
P=.terrain-cache/venv/bin/python
$P tools/geography/get_public_data.py <원자료 폴더> 15120692 15120688 15120865 15120746 15120737 15120728 15101144 15120724 15036910 15120742 15036928 15120686 15120858 15120863 15101132 15120850 15120729 15120739 15120690 15120708 15121143 15120820 15091505
$P tools/geography/collect_gis_buildings.py <AL_D010 압축을 푼 폴더> <원자료 폴더>/buildings.json.gz --bbox <서> <남> <동> <북>
$P tools/geography/collect_shops.py <15083033 ZIP> <원자료 폴더>/shops.json
```

GIS건물통합정보(AL_D010)는 V-World 로그인이 필요하다. 보관본이 없거나 판이 바뀌었으면 사용자에게 받아 달라고 요청한다.

- 통과: 출력된 SHA-256이 [제작 기록](../../../game-map/geodata/builds.json)의 `files`와 같다. 다르면 판본을 확인하고 `files`에 새 항목을 더한다.
- 통과: 구역 `bbox`에 사방 0.03°를 더한 사각형이 `buildings.json.gz`의 범위 안에 있다. 현재 보관본은 경도 127.145~127.362, 위도 37.335~37.495다. 벗어나면 넓힌 범위로 다시 추리고 새 파일로 기록한다.

## 3. 장면 자료

```sh
$P tools/geography/collect_region.py <원자료 폴더> <구역> --day <오늘 날짜>
$P tools/geography/build_scene.py --fetch --catalog geodata/<구역>.json --output <새 폴더>/<구역>
cp -R <새 폴더>/<구역> public/data/<구역>
$P tools/geography/record_build.py <구역> --raw <원자료 폴더> --day <오늘 날짜>
cd .. && npm run check:map && node verification/audit-map-features.mjs <구역> && npm test --workspace game-map
```

기존 구역을 다시 만들 때는 저장소 밖의 새 폴더에 `game-map/tools`와 `geodata/regions.json`, `geodata/gyeongan.json`을 복사해 수집하고, 결과를 저장소와 `cmp`·`diff -r`로 비교한다.

- 통과: 세 검사가 모두 통과한다. 구역 검사는 장면 자료가 경안천 수변보다 크지 않은지, 하천이 둑보다 낮은지, 간판에 사람 이름일 수 있는 상호가 없는지 본다.
- 통과: 다시 만든 경우 수집 목록, 추출본, 장면 파일이 저장소와 같다. 다르면 OSM 갱신, 원천 판 변경, 도구 변경 가운데 무엇인지 찾아 [제작 기록](../../../game-map/geodata/builds.json)과 [검사 기록](../../../evidence/verification.md)에 적는다.

## 4. 2D·3D 검사

```sh
npm run -s build:map
node game-map/tools/capture.mjs look <시트.jpg> '[["view=3d&region=<구역>"],["view=2d&region=<구역>"],["view=3d&region=<구역>&light=dusk"],["view=2d&region=<구역>&light=night"]]'
```

- 통과: 시트를 직접 본다. 지면에 빈틈이 없고, 물이 둑 아래에 있고, 건물·다리·길이 2D와 3D에서 같은 자리에 있다. 3D 줄에 p95, 드로콜, 삼각형, 텍스처 수가 찍힌다.

## 5. 촬영 지점의 주인공

`db/places`가 바뀌었으면 `node game-map/tools/shots.mjs`로 [장소 목록](../../../game-map/src/mapped/shots.json)을 다시 만든다. 건물 자료에 없는 촬영 지점은 [따로 적은 건물](../../../game-map/src/mapped/halls.json)에 외곽을 더한다. 주인공의 모양과 자리는 [촬영 지점의 모습](../../../design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습)을 따른다.

```sh
node game-map/tools/capture.mjs look <시트.jpg> '[["view=3d&spot=<위도>,<경도>&name=x&still=1"]]'
```

- 통과: 도착한 자리에서 미션이 찍으라고 한 물건이 화면 가운데에 보이고 그 이름이 읽힌다. 확인한 값과 표현값이 [자료값과 표현값](../../../design/TERRAIN-DATA-CANON.md#자료값과-표현값)에 맞는다.

## 6. 장소 그림

```sh
node game-map/tools/capture.mjs stills <새 폴더> '<그림 이름 정규식>'
```

빛을 주지 않으면 [제작 기록](../../../game-map/geodata/builds.json)의 `stills.day`에 있는 그림은 한낮, 나머지는 아침으로 찍는다.

- 통과: 접촉 시트에서 주인공이 그늘에 들거나 벽에 가리지 않는다. 그런 그림은 정규식 뒤에 `day`를 붙여 다시 찍고 이름을 `stills.day`에 더한다. 고른 그림만 `public/places`에 옮긴다.
- 통과: `db/places`의 모든 장소에 그림이 있다.

## 7. 성능 측정

```sh
node game-map/tools/capture.mjs phone 'region=<구역>' 'region=gyeongan'
```

- 통과: 같은 조건에서 경안천 수변과 비교해 열리는 시간과 내려받는 양이 크게 늘지 않는다. 드로콜은 [렌더링 전략](../../../design/RENDERING-STRATEGY-CANON.md#조사한-근거)의 저사양 목표 안에 둔다. 120프레임 p95는 지도가 정한 그리기 간격이 들어간 값이라 기기 여유로 읽지 않는다.

## 8. 배포

측정값, 다시 만든 결과, 확인하지 못한 것을 [검사 기록](../../../evidence/verification.md)에 적는다. 병렬 작업이면 [병렬 작업 지침](../../team/BRIEF.md)의 배포 명령을, 아니면 [브랜치 관리](../../../BRANCH-MANAGEMENT.md)를 따른다.

- 통과: 배포 스크립트의 지도·문서·웹 검사가 모두 통과한다.

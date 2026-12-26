# 지도·전투 큰 함수 나누기: 변수의 주인과 옮기는 순서

[기록](../CANONICAL.md#문서-등급) · 2026-12-24 · [LocationQuest PRD](../PRD.md#서비스-방향) · [지도·게임 코드의 층](../WEB-ARCHITECTURE-CANON.md#지도게임-코드의-층)

`tile-world.js`의 `buildTileWorld`는 1,972줄이고, 만든 뒤에 내용이 바뀌는 변수 73개를 안쪽 함수 여러 개가 함께 고친다. 이 변수를 주인 하나씩으로 나눠 열두 모듈로 옮긴다. 옮기기 전의 동작은 [일곱 장면의 기록](../verification/tile-world/golden.txt)으로 남겼다. 표는 커밋 `ba1a774a3`을 [변수 도구](../verification/map-structure/state.mjs)로 읽은 값이다.

## 끝난 것

| 파일 | 전 | 후 |
| --- | --- | --- |
| `battle/crumble.js` | 416줄, 가장 긴 함수 398줄 | 조립 18줄과 밀기·무너짐·갈기·먼지·윤곽 다섯 파일 |
| `battle/ruins.js` | 757줄, 가장 긴 함수 672줄 | 조립 195줄(163줄)과 떼어 내기·무너질 차례·기록·잔해 등 열두 파일 |
| `game-mode/src/frame.js` | 한 걸음을 도는 함수 하나 946줄 | 78줄과 몰기·시점·적·주포·부포·자세·궤도·조준 고리 |
| `effects/update.js` | 효과를 움직이는 함수 하나 | 입자, 탄의 비행과 명중, 화염, 무너짐, 잔해 |
| `battle/streets.js` | 514줄 | 넘어지는 것·나무·시설·눌린 차·잘린 난간·기억·비켜서기 등 열 파일 |
| `battle/drivers.js` | 378줄 | 길 선·차체·시야·움직임·부서진 차·우회·상태 |
| `battle/decks.js` | 368줄 | 칸·그림·낙하·기둥·밀기 |
| `battle/argos/state.js` | 579줄 | 70줄과 무전·기록·장·길 등 열 파일 |
| `escort/mesh.js`, `escort/move.js` | 372줄, 374줄 | 모형은 부위 다섯, 이동은 54줄과 땅·발자국·자리·판단 등 여덟 파일 |
| `world-real/far-ground.js` | 355줄 | 125줄과 재질·건물 상자·능선 |
| `factory/models/peace-hall.js` | 456줄 | 13줄과 탑·문·날개·무대 등 열네 파일 |
| `world-real/scene.js` | 344줄 | 155줄과 땅·건물·거리·생물·둘레 등 여덟 파일 |
| `battle/operation.js` | 312줄 | 104줄과 고른 길·도로의 답·지도·손짓·장소 단추·길 단추·초읽기·뼈대 여덟 파일 |
| `battle/command.js` | 348줄, 가장 긴 함수 282줄 | 조립 79줄과 단계·뼈대·무기 줄·그리기·네 갈래·글쇠·손가락 일곱 파일 |
| `tank/modules-added.js` | LOSAT 발사기 모형 268줄 | `tank/losat.js` 40줄과 받침·틀·발사관·조준경·탄 다섯 파일 |
| `battle/gun-camera.js` | 327줄, 가장 긴 함수 263줄 | 조립 74줄과 칸·촬영 장면·렌더러 상태·찍을 것·표적 고르기·데우기·검사 기록 일곱 파일 |
| `battle/navigation-maps.js` | 406줄, 가장 긴 함수 261줄 | 작은 지도와 조각 그림, 큰 지도의 창 102줄과 보는 곳·고치는 차례·길 단추·핀·손짓·그리기 |
| `battle/roads.js` | 636줄, 가장 긴 함수 595줄 | 조립 75줄과 도로망·가는 길·나올 자리·내보내기·거두기·쏘는 적·주행·비행·앉히기·층 열 파일. 가장 긴 함수 132줄 |
| `game-mode/src/ui/music-player.js` | 662줄, 가장 긴 함수 620줄 | 조립 76줄과 곡 목록·시각·이어 듣기 방식·이어 들을 자리·액자·소리 장치·재생·글·자리·펴고 접기·곡 더하기 등 열네 파일. 재생을 맡은 함수가 155줄로 가장 길다 |
| `world-real/detail-range.js` | 384줄, 가장 긴 함수 258줄 | 조립 98줄과 칸·묶음·채우기·모형 만들기·미리 만들기·시선·화면 안 판정·이름 여덟 파일 |
| `world-real/camera.js` | 270줄, 가장 긴 함수 259줄 | 171줄과 두 손가락·붙들기·지붕 가림·비행 네 파일 |
| `world-3d.js` | 281줄, 가장 긴 함수 259줄 | 182줄과 하늘과 빛·길과 둑·핀·치우기 네 파일 |
| `world-real/map.js` | 1,149줄, 가장 긴 함수 1,076줄 | 조립 211줄과 빛·비행·프레임·그리기·장소·표시·광고판·편집기·측정 등 열여섯 파일. 전투는 `battle/on-map/`의 아홉 파일로 떼고 지도의 `mode` 자리에 넣는다 |
| `mapped/explorer.js` | 985줄, 가장 긴 함수 917줄 | 조립 272줄과 모드 바꾸기 `change-mode.js` 197줄, 지도 열기 `opening/` 세 파일, 자료·시각·안내·출처 네 파일. 일반모드는 `explore/`의 일곱 파일, 게임모드는 `battle/on-page/`의 다섯 파일로 뗐다 |
| `cheat/gate.js` | 372줄, 가장 긴 함수 343줄 | 켜고 끄기 81줄과 지켜보기·무장·적·타격·시작 조건·재기·나눠 보기 일곱 파일 |
| `cheat/sweep.js` | 가장 긴 함수 266줄 | 무거운 까닭을 나눠 재는 일을 `breakdown.js`로 뗐다 |
| `battle/index.js`의 효과 | `createBattle` 518줄 | 먼지·불꽃·신의 지팡이·도섭 물결을 `smoke.js`로 뗐다. `createBattle`은 아직 250줄을 넘는다 |
| `battle/armory.js` | 334줄, 가장 긴 함수 308줄 | 조립 94줄과 무기 판·시점·전차 관절 세 파일. 쓰는 차례는 [다섯 장면의 기록](../verification/armory/golden.txt)이 지킨다 |
| `tile-world.js`의 시야·숨김·엮기·고운 평면도·셰이더 준비·편집기 미리보기 | `buildTileWorld` 1,972줄 | `tile-sight.js`, `tile-shown.js`, `tile-weave.js`, `tile-fine.js`, `tile-warm.js`, `tile-drafts.js`. 묶음을 숨기고 보이는 일은 `tile-shown.js`만 한다. `buildTileWorld`는 아직 250줄을 넘는다 |
| `world-real/buildings.js`, `mapped/woodland.js` | 서로 부르는 파일 묶음 두 곳 | 지붕 판정과 나무 종류를 지도 자료 층으로 옮겨 없앴다 |

## 조각의 상태

상태는 `tile.state` 하나에 적는다. 바꾸는 자리는 여섯 곳이다.

| 상태 | 뜻 | 적는 자리 |
| --- | --- | --- |
| `fetching` | 칸을 얻고 파일을 받는다 | `fetchTileInputs` |
| `failed` | 두 번 끊겨 쉰다. 0.5초부터 두 배씩 8초까지 | `fetchTileInputs` |
| `reading` | 받은 파일을 풀어 읽는다 | `requestTile` |
| `building` | 땅·건물·길을 단계로 만든다 | `prepare`의 끝 |
| `built` | 먼 카메라가 볼 단계를 다 만들었다 | `settleTile` |
| `gone` | 닫았다. 돌아오지 않는다 | `close` |

화면에 보이는지는 상태가 아니라 표식 여럿이 정한다: 평면도를 만들었는지(`planned`), GPU에 올렸는지(`planUploaded`), 붙기를 기다리는 수(`arriving`), 도로 표면이 모두 섰는지(`pendingSurface`, `surfaceShown`), 비행용 셰이더를 준비했는지(`flightWarmed`). 상태를 나누면서 이 표식도 적는 모듈을 하나로 정한다.

## 모듈과 주인

옛 함수가 지금 어느 파일에 있는지는 [지도 코드의 자리](../WEB-ARCHITECTURE-CANON.md#지도-코드의-자리)에 있다.

| 모듈 | 주인인 변수 | 하는 일 | 받는 것 |
| --- | --- | --- | --- |
| `tile-sight.js` | `eye`, `sightFrustum`, `movedAt`, `lastEye`, `lastTurn`, `inBattle` | 눈의 자리와 시야. 조각과 네모 칸이 가깝고 보이는지 답한다 | 카메라 |
| `tile-inputs.js` | `firstLoads`, `launchLoads` | 파일을 받고, 미리 받고, 취소하고, 다시 받는다 | 통신, 건물 설정 |
| `tile-fine.js`(끝남) | `fines`, `refining`, `preparing` | 가까운 네 조각의 고운 평면도 칸을 빌려주고 돌려받는다 | 시야, 조각 자료 |
| `tile-slots.js` | `slots` | 조각마다 쓰는 평면도 텍스처 칸을 빌려주고 돌려받는다 | 시야 |
| `tile-set.js` | `tiles`, `openedScene` | 조각을 열고 닫는다. 닫을 때 부를 일을 정해진 차례로 부른다 | 받기, 칸 |
| `tile-queue.js` | `building`, `growing`, `lastStep`, `timings` | 만들 단계를 고르고 프레임의 남은 시간만큼 돌린다 | 시야, 조각 목록 |
| `tile-uploads.js` | `arriving`, `uploaded`, `warming`, `settled` | 만든 묶음을 프레임마다 3MB까지 GPU에 올리고 장면에 붙인다 | 조각 목록 |
| `tile-recipe.js`와 단계별 파일 | 조각마다 새로 만드는 값 | 조각 하나를 땅·건물·다리·물·나무·거리로 만든다. 475줄이던 `prepare`를 12월 25일에 단계별 파일 아홉으로 나눠 202줄이 남았다. 파일은 [지도 코드의 자리](../WEB-ARCHITECTURE-CANON.md#지도-코드의-자리) 표에 있다 | 재질, 조각 자료 |
| `tile-far.js` | `far`, `han`, `landmarksFar`, `hanLoading`, `landmarkLoading`, `farLoading`, `expanding`, `startsClose`, `farSeen`, `cellView` | 조각 너머의 땅·한강·명소. 다 지은 칸은 먼 모습에서 뺀다 | 조각 목록 |
| `tile-wanted.js` | `last`, `velocity`, `lastTime`, `here`, `route`, `opened`, `preparing`, `landingTile`, `battleTiles`, `launchTiles` | 지금 필요한 조각을 차례대로 정하고 필요 없는 조각을 닫는다 | 조각 목록, 전투의 앞길 |
| `tile-flight.js` | `flightPlan`, `flightNext`, `flightLap`, `flightView`, `flightFocus`, `flightLanding`, `flightCellsDirty`, `arrivedFromFlight`, `entryTiles`, `fromFlight` | 첫 화면의 비행과 내려앉기 | 필요한 조각, 만들기, 올리기, 먼 모습 |
| `tile-warm.js`(끝남) | `shapes`, `battleDrawn`, `lamp` | 물체를 한 번씩 그려 셰이더를 미리 준비한다 | 렌더러, 장면 |
| `tile-drafts.js`(끝남) | `drafts`, `redrawn`, `ghosts`, `listener` | 편집기가 건물 하나를 바꿔 그려 보는 일 | 조각 목록 |

조립 파일 `tile-world.js`에는 빛과 시선(`profile`, `cameraTarget`, `sight`), 닫힘(`closed`), 코스의 명소(`landmarks`)와 바깥에 내주는 함수가 남는다. 화살표는 표의 `받는 것` 방향으로만 간다. 닫기는 열 모듈에 걸치므로 `tile-set.js`가 각 모듈을 부르지 않고, 조립 파일이 닫을 때 할 일의 목록을 차례대로 건넨다.

## 함께 고치던 변수

나눌 때 가장 걸리는 것은 두 모듈이 함께 쓰는 변수다. 아래처럼 바꾼다.

| 변수 | 지금 | 나눈 뒤 |
| --- | --- | --- |
| `flightFocus`, `arrivedFromFlight` | 열기, 붙이기, 올리기가 비행 중인지 직접 본다 | 비행 모듈이 `streaming()` 하나로 답하고 조립 파일이 건넨다 |
| `flightCellsDirty` | 다섯 함수가 켠다 | 조각이 서거나 닫힌 것을 알리면 비행 모듈이 스스로 켠다 |
| `eye`, `sightFrustum`, `inBattle` | 전투 준비가 잠시 바꿨다가 되돌린다 | 시야 모듈의 `during(카메라, 일)`이 바꾸고 되돌린다 |
| `building` | 닫기가 남의 변수를 비운다 | 닫을 때 할 일로 `queue.leave(tile)`을 부른다 |
| `preparing`, `landingTile` | 전투 준비와 착지가 적고 일곱 함수가 읽는다 | `wanted`가 갖고 `first()`로 답한다 |

## 옮기는 순서

한 커밋에 한 줄씩 옮긴다. 앞쪽은 다른 것을 부르지 않는 모듈이다.

1. `tile-sight.js`, `tile-warm.js`, `tile-drafts.js`
2. `tile-far.js`
3. `tile-inputs.js`, `tile-slots.js`
4. `tile-uploads.js`, `tile-queue.js`
5. `tile-set.js`와 닫을 때 할 일의 목록
6. `tile-recipe.js`: 자료 고치기, 자리 정하기, 먼 단계, 가까운 단계, 네모 칸 단계의 차례로 뗀다
7. `tile-wanted.js`, `tile-flight.js`

커밋마다 [조각을 여닫는 시험](../game-map/src/tile-world-order.test.js)과 전체 시험을 돌린다. 시험이 정말 잡는지는 여섯 군데를 일부러 고장 내 확인했다.

| 고장 | 달라진 줄 |
| --- | ---: |
| 닫을 때 건물 설정을 놓지 않음 | 61 |
| 한 프레임에 아홉 배까지 올림 | 100 |
| 전투에서 여러 조각을 한꺼번에 닫음 | 87 |
| 한 번에 세 개 대신 네 개를 요청 | 236 |
| 닫을 때 형상을 놓지 않음 | 288 |
| 전투가 붙든 조각을 무시 | 302 |

`prepare`는 [조각 하나를 짓는 시험](../game-map/src/tile-recipe.test.js)이 지킨다. 제작기 131가지를 부르는 차례와 건넨 값, 건넨 함수를 세 자리로 불러 본 답, 한 장에 한 걸음씩 멈추는 자리, 빛과 시점을 바꿨을 때 부르는 것, 조각에 남긴 값을 적는다. 장면은 열다섯 가지다: 전투·탐색·다른 도시, 작업자의 배열이 있을 때와 없을 때, 평면도가 늦거나 실패할 때, 기다리는 동안 조각을 닫을 때.

`prepare`를 한 줄씩 빼거나 조건을 뒤집어 353번 고장 내 341번을 잡았다. 못 잡은 열두 번은 세 갈래다.

- 다른 시험이 지키는 두 줄: 평면도를 그렸다고 알리는 줄과 편집기에 알리는 줄. [조각을 여닫는 시험](../game-map/src/tile-world-order.test.js)이 잡는다.
- 빼도 결과가 같은 네 줄: 이미 멈춘 단계에서 조각이 닫혔는지 다시 보는 세 줄과 심은 숲의 목록을 비우는 줄.
- 장면에 없는 여섯 줄: 모형 묶음을 받지 못했을 때 일반 건물로 그리는 세 줄, 건물 256채마다 쉬는 줄, 모형을 8ms 넘게 풀면 쉬는 줄, 남산 정상에 내릴 때 먼저 짓는 줄. 옮길 때 이 여섯 줄은 글자까지 맞댄다.

## 원본과 맞댄 결과

나누지 않은 코드(커밋 `ec1b98007`)와 나눈 코드를 같은 기록기로 돌려 줄마다 맞댔다(2026-12-25).

| 기록 | 줄 | 다른 줄 |
| --- | ---: | ---: |
| 조각 지도 `tile-world` | 3,768 | 0 |
| 조각 하나를 짓는 `tile-world/recipe.txt` | 7,079 | 0 |
| 지도 화면 `map-page` | 1,108 | 1 |
| 전투의 도로 `battle-roads` | 733 | 0 |
| 전투의 한 걸음 `battle-frame` | 580 | 0 |
| 무너지는 차례 `cut-alloc/ways` | 460 | 0 |
| 먼 땅 `far-ground` | 118 | 0 |
| 거리, 운전, 카메라, 음악, 구역 장면 | 전부 | 0 |
| 탐색 화면 `explore-page` | 127장면 | 6장면 |

`map-page`의 한 줄은 Node 경고에 찍힌 프로세스 번호다. 기록기가 경고를 적지 않게 했다. 탐색 화면의 다섯 장면은 원본에 아직 없는 관광코스를 누른 것이다. 나머지 한 장면은 전투의 막이 걷히는 16ms 안에 구역 옮기기가 함께 끝난 경우다. 부른 함수와 인자, 화면은 같고 출발지 미리보기를 지우는 일과 지도를 옮기는 일의 앞뒤가 바뀐다. 미리보기를 지우는 일은 출발지 조각의 예약만 풀고 지도를 옮기는 일은 핀·길·카메라만 고쳐, 어느 쪽이 먼저여도 끝난 상태가 같다. 이 차례는 [탐색 화면 시험](../game-map/src/explore-page-order.test.js)이 고정한다.

조각 지도 기록에는 셰이더를 미리 준비하는 장면과 편집기가 건물을 바꿔 보는 장면을 더했다. 셰이더 장면은 엮고 그린 물체의 차례, 그때의 상태, 되돌린 값을 적는다. `tile-warm.js`를 스물한 군데 고장 내면 모두 줄이 달라진다.

맞대면서 나눈 탓에 생긴 결함 하나를 찾아 고쳤다. 탐색 주소로 열 때 작전 화면까지 미리 그리던 것을 원본처럼 자료만 받게 했다.

## 찾은 결함

- `modelError`는 여섯 함수가 읽지만 값을 넣는 곳이 없다. 이 값으로 지도를 멈추는 줄은 실행되지 않는다. 2026-12-15 커밋 `2672bf465`는 서울 중심부에서 모형을 못 만들면 이 값에 오류를 넣고 지도 열기를 멈췄다. 2026-12-19 커밋 `264c4a489`는 모든 도시에서 일반 건물을 그리고 까닭을 적기로 바꾸면서 값을 넣는 줄을 지웠다. 읽는 줄은 그때 남은 것이고 뒤의 네 커밋이 같은 줄을 더 베꼈다. 다시 이으면 모형 하나가 실패할 때 지도 전체가 열리지 않으므로 읽는 줄을 지웠다.
- `c24efd3aa`는 `battle/index.js`의 쉬는 화면을 `battle/idle.js` 대신 `shared/idle.js`에서 가져오게 바꿨다. 전투의 단추 규칙이 비어 첫 화면이 준비를 끝내지 못했다. `2cefb91f6`에서 되돌렸다. [전투를 여는 시험](../game-map/src/battle-open.test.js)이 같은 고장에서 실패한다.
- develop은 만들던 중에 닫은 조각의 벽, 기초, 다리, 고가 형상 네 개를 놓지 않는다. `fix/keep-files-1224`에서 고쳤고 이 브랜치에 합쳤다.
- 편집기가 건물을 바꿔 그리면 새 조각이 설 때까지 옛 벽을 남긴다. 목록을 돌면서 옮겨 벽·지붕·기와·기초가 하나씩 걸러 바로 사라졌다. 새 벽이 서기 전에 또 바꾸면 처음 남긴 벽은 지도를 닫을 때까지 남았다. `tile-drafts.js`에서 고쳤고 [시험](../game-map/src/tile-drafts.test.js)이 두 경우를 지킨다. 조각 지도 기록의 편집기 장면은 이 고침만큼 원본과 다르다. 12월 25일에는 옛 벽만 남기는 방식을 버리고, 옛 조각 전체를 세워 둔 채 새 조각을 화면 밖에서 지어 한 장에서 바꾸게 했다. 규칙은 [지도 코드의 자리](../WEB-ARCHITECTURE-CANON.md#지도-코드의-자리)에 있다.

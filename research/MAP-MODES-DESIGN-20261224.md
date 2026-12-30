# 공용 지도와 두 모드 나누기

[기록](../CANONICAL.md#문서-등급) · 2026-12-24 · [PRD 서비스 방향](../PRD.md#서비스-방향) · [공용 지도와 두 모드](../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)

지도 하나 위에 일반모드와 게임모드를 따로 얹는다. 지금은 `map.js`, `tile-world.js`, `explorer.js` 세 파일이 지도와 두 모드의 일을 함께 한다. 지도가 자리를 내주고 모드가 그 자리에 자기 것을 끼우게 바꾼다. 화면, 동작, 준비 순서와 성능은 그대로다.

## 맥락과 범위

줄 번호와 수는 커밋 `c24efd3aa`에서 센 값이다. `공용 → 모드` 가져오기는 [구조 검사](../verification/map-structure/check.mjs)가 세고, 파일 두 개 사이의 가져오기를 한 곳으로 친다.

| 파일 | 줄 | 섞인 일 |
| --- | --- | --- |
| [`world-real/map.js`](../game-map/src/world-real/map.js) | 1,149 | 지도 그리기, 서울 비행, 전투 준비와 투입, 무장고, 탐색으로 돌아가기 |
| [`world-real/tile-world.js`](../game-map/src/world-real/tile-world.js) | 2,144 | 조각 짓기와 불러오기, 무너진 건물 빼기, 전투 앞길 받기 |
| [`mapped/explorer.js`](https://github.com/gelb2/LocationQuest/blob/40cd8990d/game-map/src/mapped/explorer.js) | 978 | 모드 바꾸기, 구역 목록, 장소, 걷는 길, 작전 화면, 전투 이어 하기 |
| [`boot.js`](../game-map/src/boot.js) | 158 | 첫 화면. 두 모드의 단추만 있고 모드의 일은 없다 |

`공용 → 모드` 가져오기는 10곳에서 7곳으로 줄었고, 남아 있던 `map.js`의 여섯 곳과 `tile-world.js`의 한 곳도 `battle/on-map/`을 떼면서 없앴다. `일반 ↔ 게임`도 0곳이다. 일반모드 파일이 아직 `mapped/`에 있어 공용으로 세므로, `explore/`로 옮긴 뒤에도 0곳이어야 한다.

## 목표와 비목표

- **목표.** `공용 → 모드` 0곳, `일반 ↔ 게임` 0곳. 250줄이 넘는 함수 0개. `explorer.js`에는 두 모드를 지도에 얹는 일만 남고, 모드를 고르고 바꾸는 일은 `change-mode.js` 하나가 맡는다.
- **비목표.** 화면과 조작, 준비하는 자료와 차례, 해상도와 품질은 바꾸지 않는다. 옮기다 찾은 결함은 [작업 기록](../records/MAP-MODULES-20261224.md)에 적고 다른 커밋으로 고친다.

## 제안하는 설계

```mermaid
flowchart LR
  subgraph app[시작 파일]
    E[explorer.js]
  end
  subgraph map[공용 지도]
    M[world-real/map.js]
    T[world-real/tile-world.js]
    S[shared/]
  end
  subgraph explore[일반모드 explore/]
    P[places]
    C[courses]
    W[walk]
  end
  subgraph game[게임모드 battle/]
    O[on-map]
    G[on-page]
  end
  E --> M
  E --> P & C & W
  E --> O & G
  M --> T
  P & C & W --> S
  O & G --> S
```

가져오기는 시작 파일에서 모드와 지도로만 간다. 지도가 전투를 부르는 화살표가 없다.

### 연결 창구

지도는 창구 두 개를 내준다. `explorer.js`가 게임모드의 모듈을 넣고, 넣지 않으면 지도는 전투 없이 돈다.

| 창구 | 넣는 곳 | 지도가 건네는 것 | 모드가 돌려주는 것 |
| --- | --- | --- | --- |
| 장면에 서는 것 `mode` | `makeMappedWorld(…, { mode })` | 장면과 렌더러, 땅의 높이, 준비 차례표, 가림막, 카메라 넘겨주기 | 카메라와 바라보는 곳, 한 걸음 `step(now)`, 빛 `light(profile)`, 크기 `resize(w, h)`, 비행 중에 준비할 일 |
| 조각이 서고 닫힐 때 `guest` | `buildTileWorld(…, { guest })` | 연 조각, 닫은 조각, 새로 선 건물과 나무 | 다시 짓지 않을 건물, 붙들어 둘 조각, 앞으로 갈 길, 사람과 차가 비킬 자리 |

- 지도는 창구에 무엇이 들어왔는지 묻지 않는다. 들어왔는지만 본다.
- 지금 있는 [`battle/hooks.js`](../game-map/src/battle/hooks.js)가 `guest`의 모양이다. `battle/on-map/index.js`가 받아서 지도에 인자로 건넨다.
- 프레임마다 부르는 함수는 만들어 둔 객체를 돌려준다.

### `map.js`가 가는 곳

| 줄 | 하는 일 | 갈 모듈 |
| --- | --- | --- |
| 44–72 | 첫 그림, 조명 모으기 | `world-real/map/first-picture.js` |
| 74–137, 296–312 | 렌더러와 장면 만들기, 길과 장소 표시 | `world-real/map.js`에 남는 조립, `world-real/map/marks.js` |
| 97–106, 138–145, 223–234 | 전투 모형, 시작 자리, 전투 만들기 | `battle/on-map/models.js`, `battle/on-map/spots.js`, `battle/on-map/session.js` |
| 163–199, 1068–1130 | 장소를 보는 구도, 장소와 동네로 카메라 옮기기 | `world-real/map/places.js`, `world-real/map/view.js` |
| 238–256 | 광고판 열기 | `world-real/map/billboards.js` |
| 313–425 | 건물 편집기, 측정 도구, 시선 재기 | `world-real/map/editor.js`, `world-real/map/bench.js`, `world-real/map/sight-line.js` |
| 200–221, 436–565 | 크기, 프레임 돌리기와 그리기, 다음 그림을 그릴지 정하기 | `world-real/map/frames.js`, `world-real/map/picture.js`, `world-real/map/gate.js` |
| 566–598 | 시각에 따른 빛 | `world-real/map/light.js` |
| 126–132, 599–675, 774–842, 898–943 | 서울 비행과 하강, 비행 중 준비 | `world-real/map/flight.js`, `world-real/map/flight-tiles.js`, `world-real/map/flight-entry.js`. 비행 준비에 함께 싣는 전투는 `battle/on-map/entry.js` |
| 676–773, 945–1013 | 전투 데우기, 투입, 돌아갈 시점 | `battle/on-map/warm.js`, `battle/on-map/stage.js`, `battle/on-map/leave.js` |
| 843–897 | 작전 화면의 미리 보기, 무장고 | `battle/on-map/index.js`, `battle/on-map/armory.js` |

### `explorer.js`가 가는 곳

| 줄 | 하는 일 | 갈 모듈 |
| --- | --- | --- |
| 26–60, 411–434 | 자료 출처, 안내 화면 | `mapped/credits.js`, `mapped/overlay.js` |
| 89–101, 734–776 | 작전 화면을 준비하고 열기 | `battle/on-page/plan.js`, `battle/on-page/prefetch.js` |
| 114–139 | 투입 단추, 재출격 | `mapped/change-mode.js` |
| 148–170 | 전투 자리 남기기 | `battle/on-page/keeper.js`. `mapped/kept-battle.js`는 `battle/on-page/kept.js`가 됐다 |
| 197–211 | 다음 장소와 코스 단추 | `explore/walk/next.js` |
| 215–299, 326–349 | 구역 목록, 동네 이름, 구역 옮기기 | `explore/places/regions.js`, `explore/places/area.js` |
| 300–325, 350–354 | 구역 자료 받기 | `mapped/region-files.js` |
| 355–387 | 장소 단추와 고르기 | `explore/places/stops.js`, `explore/index.js` |
| 388–410 | 걷는 길 | `explore/walk/guide.js`, `explore/walk/locate.js` |
| 435–702 | 2D와 3D 지도 열기, 끊긴 그래픽 복구 | `mapped/opening/index.js`, `mapped/opening/places.js`, `mapped/opening/lost.js` |
| 777–868 | 모드 바꾸기 | `mapped/change-mode.js`. 전투를 세우는 일은 `battle/on-page/stage.js` |
| 885–904 | 시각 단추 | `mapped/day-clock.js` |
| 905–978 | 첫 화면의 선택, 뒤로 가기 | `mapped/change-mode.js` |

관광코스는 `explore/courses/`에 새로 만든다. 코스 모듈은 지도 객체 대신 땅의 높이, 물체를 세우고 치우는 함수, 카메라를 보내는 함수를 받는다.

`tile-world.js`를 나눌 열두 모듈과 변수의 주인은 [작업 기록](../records/MAP-MODULES-20261224.md)에 있다.

## 검토한 대안

| 대안 | 고르지 않은 이유 |
| --- | --- |
| 지도 파일을 모드마다 따로 둔다 | 조각, 카메라, 빛의 코드가 두 벌이 된다. 탐색에서 투입할 때 지도를 다시 열어야 한다 |
| 지도 객체를 통째로 모드에 넘긴다 | 가져오기는 사라지지만 두 모드가 지도의 상태를 함께 고친다. [상태의 주인](../WEB-ARCHITECTURE-CANON.md#지도게임-코드의-층) 규칙에 어긋난다 |
| 이벤트로만 알린다 | 준비가 끝나기를 기다리는 차례와 프레임마다 받는 값을 이벤트로는 돌려받지 못한다 |

## 옮기는 순서

1. `shared/`를 만들고 구조 검사에 모드 규칙을 넣는다. 끝났다.
2. `map.js`를 여는 순서, 투입, 돌아오기, 재출격, 무장고의 호출 기록을 나누기 전 코드로 만든다. 끝났다. [기록](../verification/map-page/record.mjs)
3. `tile-world.js`와 `map.js`에 창구를 내고 게임모드를 `battle/on-map/`으로 뗀다. 끝났다. `공용 → 모드`는 0곳이다.
4. `explorer.js`의 동작 기록을 만들고 게임모드를 `battle/on-page/`로, 일반모드를 `explore/`로 뗀다. 끝났다. [기록](../verification/explore-page/record.mjs)
5. 남은 지도 코드를 위 표대로 나눠 긴 함수를 없앤다.

순서마다 기록이 같은지, 전체 시험, 처음 받는 묶음의 크기를 본다. 지도와 탐색 화면의 기록은 전투를 대역으로 연다. 진짜 `openBattle`로 투입, 탐색, 재투입, 치우기를 부르는 일은 [전투를 여는 시험](../game-map/src/battle-open.test.js)이 맡고, 첫 화면은 브라우저에서 연다. 3번과 5번 뒤에는 나누기 전후 빌드로 첫 로딩, 투입, 전투 프레임, 메모리를 번갈아 잰다.

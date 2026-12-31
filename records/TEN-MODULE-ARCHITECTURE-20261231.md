# LocationQuest 10개 모듈과 의존성 검사

[기록](../CANONICAL.md#문서-등급) · 2026-12-31 · [LocationQuest PRD](../PRD.md) · [공용 지도와 두 모드](../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드) · [서울 관광 앱과 전투 앱 분리 설계 초안](APP-SPLIT-PORTS-DRAFT-20261230.md)

Step 1은 기존 금지 의존성 389개를 파일 경로, 연결 종류, 등장 횟수로 고정한다. Step 2에서 통합 진입과 공용 연결 56개를 제거하고, Step 3에서 전투 내부 연결 333개를 제거한다. 제품 동작과 통과 조건을 유지하는 정적 검사 추가이므로 PRD와 웹 구조 정본의 현행 요구를 유지한다. [문서 변경 순서](../PRD.md#문서-권한과-변경-순서) · [모듈 경계 검사](../verification/check-app-isolation.mjs)

## 모듈 소유권과 허용 방향

같은 모듈 안에서는 파일 순환 없이 가져올 수 있다. 모듈 사이에서는 아래 방향만 허용한다. 각 앱의 진입점이 자기 모드와 공용 지도, 플랫폼 연결부를 조립하고 광고를 선택해 주입한다. 임시 `entry-shell`의 기존 모드 참조는 Step 2 목록에 있다. [파일 분류와 허용 방향](../verification/map-structure/layers.mjs)

| 모듈 | 책임 | 가져올 수 있는 다른 모듈 | 제품 파일 |
| --- | --- | --- | ---: |
| `map-core` | 공용 지형·타일·도로·건물, 투영, 카메라 기반과 렌더링 | `platform-ports` | 1,378 |
| `ads` | 광고판, 비행선·비행기·차량 광고, 2D 광고 표현 | `map-core`, `platform-ports` | 34 |
| `platform-ports` | 저장, 화면 방향과 입력 좌표, 오디오 장치, 언어 처리, 웹·Tauri 어댑터 | 없음 | 25 |
| `explore-core` | 2D·3D 탐색, 행사, 명소와 관광코스, 위치와 링크 복원 | `map-core`, `platform-ports` | 99 |
| `explore-ui` | 장소 목록, 탐색 패널, 지도 전환, 시계와 언어 화면 | `explore-core`, `map-core`, `platform-ports` | 27 |
| `battle-core` | 작전·전투 세션, 충돌, 파괴와 잔해, 승패와 진행 저장 | `enemy-rules`, `enemy-assets`, `player-kit`, `map-core`, `platform-ports` | 222 |
| `battle-ui` | HUD, 작전 선택, 무장고, 결산, 건카메라, 전투 입력과 문구 | `battle-core`, `enemy-rules`, `enemy-assets`, `player-kit`, `map-core`, `platform-ports` | 266 |
| `enemy-rules` | 적의 이동, 판단, 공격, 체력, 편성, 생성과 퇴장 | 없음 | 17 |
| `enemy-assets` | 적 모델, 재질, 부품 애니메이션, 잔해와 원거리 표현 | `map-core`, `platform-ports` | 80 |
| `player-kit` | 플레이어 전차, 조종, 장비, 기술과 호위대 | `map-core`, `platform-ports` | 85 |
| `entry-shell` (임시) | 통합 첫 화면과 모드 선택·전환 | `map-core`, `platform-ports` | 10 |
| **합계** | | | **2,243** |

`enemy-rules`는 수치, 좌표, 상태와 사건으로 전투 세션과 연결한다. 외부 패키지와 브라우저 장치는 이 경계 밖에 둔다. 검사기는 `Image`, `DOMParser`, 저장소 같은 브라우저 API의 직접 참조와 `globalThis`, `window`, `self`에서 속성을 읽거나 구조 분해하는 구문을 찾는다. 적 자산과 플레이어 자산은 서로 가져올 수 없으며 전투 세션이 두 모듈을 연결한다.

## 앱이 주입하는 네 포트

| 포트 | 소유자 | 계약 |
| --- | --- | --- |
| `MapWorldPort` | `map-core` | `project(lon, lat)`, `heightAt(x, z)`, `readTile(tileId, { signal })`로 좌표, 높이, 읽기 전용 타일을 제공한다. |
| `AppStoragePort` | `platform-ports` | `getItem(key)`, `setItem(key, value)`, `removeItem(key)`를 각 앱이 지정한 저장 키에 적용한다. |
| `DisplayViewportPort` | `platform-ports` | `read()`, `toViewportPoint(clientX, clientY)`, `subscribe(listener)`로 방향과 안전 여백을 반영한 화면과 입력 좌표를 제공한다. |
| `AudioHostPort` | `platform-ports` | `unlock()`, `play(cue, { bus, loop })`, `setGain(bus, gain)`, `dispose()`로 앱별 음원과 오디오 장치를 연결한다. |

두 앱은 같은 판본의 지도 원본을 읽는다. 파괴와 작전 진행은 전투 세션이 보관한다. 각 앱은 자기 캔버스, 렌더러, 화면 구독, 오디오 수명과 저장 키를 관리한다. [포트의 입력·반환과 오류 처리](APP-SPLIT-PORTS-DRAFT-20261230.md#앱이-주입하는-네-포트)

## 파일 분류 규칙

파일마다 소유 모듈 하나를 정한다. 경로 예외를 먼저 적용하고 나머지는 디렉터리 기본값을 적용한다. `game-map/src/`와 `game-mode/src/`의 등록되지 않은 폴더나 파일 형식은 오류다. `.test.*`, `.fixture.*`와 시험·fixture 디렉터리는 제품 파일 집계에서 뺀다. 제품 코드에서 그 파일을 가져오면 오류다. 범위 밖의 공유 계약과 자료에 대한 파일 참조도 경로가 실제로 열리는지 검사한다. [전체 경로 예외와 파일 형식](../verification/map-structure/layers.mjs)

| 범위 | 디렉터리 기본값과 우선 적용할 예외 |
| --- | --- |
| `game-map/src/` | `cards/`, `pictures/`, `mapped/`, `world-real/`과 나머지 최상위 파일은 공용 지도다. `shared/`는 플랫폼, `ads/`는 광고다. `explore/`, `illustration/`, `sound/`, `pixel-real/`은 탐색 코어다. `cheat/`는 전투 UI다. |
| 지도·공용·탐색 예외 | `main.js`, `boot.js`, `boot-city.js`, `boot.css`, `boot.inc`와 `mapped/`의 통합 화면·모드 전환 파일은 임시 시작 모듈에 둔다. `file-fetch`, `pick-list`, `landscape.css`는 플랫폼이다. `shared/`의 그리기·가림 계산은 지도에 두고 모드별 그리기와 번역은 각 모드에 둔다. `pixel-real/`의 광고 코드와 `world-real/map/billboards.js`는 광고다. 위치·코스·명소 및 탐색 카메라는 탐색 코어에, 관련 화면과 CSS는 탐색 UI에 둔다. `world-real/gate-ruin.js`와 `world-real/launch-files.js`는 전투 코어다. |
| `game-map/src/battle/` | 기본값은 전투 코어다. 웨이브와 적 이동·도로 전투 규칙은 적 규칙이다. `unit-*.js`와 `wreck-track-view.js`는 적 자산이다. `as03-*`, `player-*`, `precision-*`, `salvo*`, `rod-*`, `escort*`와 플레이어 기술 파일은 플레이어 모듈이다. 모델 자료인 `escort-slim.json`과 `player-shape.json`도 플레이어 모듈에 둔다. `index.js`와 `on-map/index.js`는 전투 UI에서 조립한다. 작전·입력·무장고 및 `argos/` 화면도 전투 UI다. `argos/`의 상태·저장·표·일지·구역 JS와 `districts.json`, `rules.json`은 전투 코어다. |
| `game-mode/src/` | `arrivals.js`, `fetch-again.js`, `landscape.js`, `audio/context.js`, `audio/mix.js`는 플랫폼이다. `reuse-pool.js`는 공용 지도, `main.js`, `frame.js`, `input/`, `ui/`는 전투 UI다. `enemies/`의 `combat`, `crush`, `gunfire`, `jet-path`, `jets`, `step`은 적 규칙이다. 나머지 `enemies/`와 `effects/falling-wrecks.js`는 적 자산이다. `tank/`, `weapons/`, `textures/`, `escort/`는 플레이어 모듈이다. `field/frame-step.js`와 `view-step.js`의 계산, 장면·호환·필드·월드와 나머지 오디오·효과 파일은 명시한 경로에 따라 전투 코어에 둔다. |
| `public/source-reader/` | `history.mjs`와 `reader.mjs`는 탐색 코어에 포함한다. |

## 기준 수치와 실패 조건

기준 커밋 `82e400ada`에서 Node.js v22.19.0으로 두 제품 소스 폴더의 파일 2,241개와 공개 원문 보기 파일 2개의 소유권을 확인했다. Acorn으로 JS·MJS 1,515개를 읽어 정적 import와 재내보내기 6,145곳, 동적 import 90곳, glob으로 연결된 파일 629개, 워커 URL 11곳을 집계했다. PostCSS로 CSS 19개를 읽었고 `@import`는 0곳이었다.

| 기준 | Step 2 | Step 3 | 전체 |
| --- | ---: | ---: | ---: |
| 정적 의존성 | 43 | 326 | 369 |
| 동적 의존성 | 13 | 7 | 20 |
| **유예 의존성** | **56** | **333** | **389** |
| 의존성이 나타난 구문 수 | 56 | 334 | 390 |

#1115~#1117에서 바뀐 제품 소스 중 새로 금지 경계를 넘은 연결은 한 건이다. #1117의 `precision-pass.js` 3행에서 `jet-path.js`를 가져오는 정적 import(`player-kit` → `enemy-rules`)를 Step 3에 1곳 추가했다. #1115의 행사 화면 수정과 #1116의 광고 변경에서는 새 금지 연결이 없었다. [정밀공습 통과 코드](../game-map/src/battle/precision-pass.js) · [유예 목록](../verification/check-app-isolation.mjs)

Step 1에서는 `game-mode/src/frame.js`가 `game-mode/src/ui/panel.js`를 두 번 가져오는 연결을 목록 1건, 허용 구문 2곳으로 셌다. `battleModules()`로 해석되는 Three.js 호환 파일과 장면 파일은 지도 빌드의 도착 경로로 기록했다. `cheat/gate/acts.js`의 `far-light.js` 선택 glob은 현재 일치하는 파일이 없으므로 그 호출의 빈 결과를 허용한다. `roads/spawns.js`의 기존 DOM 호출 한 곳도 별도로 고정했다. 이 호출은 import 집계에 포함하지 않는다. [Vite 경로 연결](../game-map/vite.config.js) · [유예 목록과 예외](../verification/check-app-isolation.mjs)

`node verification/check-app-isolation.mjs --modules`는 새로운 금지 연결, 유예 횟수 초과, 사라진 유예 항목, 소유권 누락, 제품의 시험 파일 참조, 해석 실패, 순환 의존 중 하나라도 찾으면 실패한다. 워크스페이스 패키지 이름과 CSS `@import`가 가리키는 저장소 파일도 같은 경계 검사에 넣는다. 유예 횟수는 양의 정수다. 파일 순환은 유예 의존성을 포함해 검사한다. 모듈 순환 검사에서는 목록에 명시한 기존 연결만 뺀다. 위반을 제거한 변경에서 해당 목록 항목이나 횟수도 함께 줄인다. [경계 검사 시험](../verification/app-isolation.test.mjs)

## Step 2A 경계 정리

기준 커밋은 `f076550bf`다. PRD의 지도·전투 동작과 통과 조건은 유지한다. 공용 코드 추출과 앱 조립부의 인자 전달만으로 모듈 경계를 정리한다. [PRD의 문서 권한과 변경 순서](../PRD.md#문서-권한과-변경-순서)

| Step 2 유예 | 작업 전 | 작업 후 |
| --- | ---: | ---: |
| 공용 지도 역방향 의존 | 16 | 0 |
| 언어 처리에서 앱별 사전 참조 | 6 | 0 |
| 광고와 탐색·전투의 직접 의존 | 8 | 0 |
| 전투에서 탐색 배경음 참조 | 2 | 0 |
| 통합 진입점 | 24 | 24 |
| **합계** | **56** | **24** |

통합 진입점 유예는 정적 19건, 동적 5건이다. Step 3 유예는 의존성 333건과 직접 브라우저 API 호출 1곳이다. [경계 검사](../verification/app-isolation.test.mjs)

## Step 2B 진입 문서 분리

Step 2A 커밋 `40cd8990d`의 유예 24건을 홈·둘러보기·전투의 진입점 분리로 없앤다. `entry-shell`, `explore-app`, `battle-app`은 조립 전용 소유자다. 제품 모듈 10개의 수와 허용 방향은 유지한다. Step 3 기준은 의존성 333건과 직접 브라우저 API 호출 1곳이다.

홈은 서울 비행만 준비한다. 새 문서는 통행증을 소비한 뒤 자기 지도, 언어, 광고를 열고 전투 입장 뒤에만 작전과 전투 자료를 준비한다. 정적 검사에서 HTML부터의 도달 경로를 확인하고, 빌드에서 두 앱의 청크·스타일·워커와 전투 사전 수신 목록을 검사한다. [웹 진입과 공용 지도](../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)

소스 검사에서 Step 2 유예는 24건에서 0건으로 줄었다. Step 3 의존성 유예 333건과 직접 브라우저 API 유예 1곳은 유지했다. 탐색 3D는 건물별 거리·가림 구간을 공용 작업자에서 받는다. 전투 모듈을 연결하지 않고도 휴대폰·데스크톱의 탐색 장면이 기존 그리기 조건을 통과했다. [모듈 검사](../verification/check-app-isolation.mjs) · [장면 검사](../verification/check-draw-scene.mjs)

빌드 목록에서 탐색 파일 177개와 전투 파일 297개를 검사했다. 두 목록의 금지 경로는 0건이다. 로컬 샌드박스는 서버 시험의 TCP·Unix 소켓 열기를 `EPERM`으로 거부했다. 브라우저의 실제 요청 기록과 누수 검사는 Neon이 별도 환경에서 확인한다. [빌드 검사](../game-map/tools/app-bundles.mjs)

2차 수정에서는 브라우저가 보관했던 탐색·전투 문서로 돌아오면 첫 화면을 열기 전에 페이지 자원을 정리한다. 워커 파일이 에셋으로도 나오면 워커 청크의 구성 모듈을 검사한다. 뒤로·앞으로 가기와 정상 종료를 다시 기록하고, 탐색 준비 뒤 5초간의 추가 요청과 전투 출발지 조각의 재요청 검사를 복원했다. 진입 조건과 앱 경계는 기존 PRD와 웹 구조 정본에 따른다. [진입 시험](../game-map/src/entry-pass.test.js) · [탐색 회귀 기록](../verification/explore-page/golden.txt) · [투입 검사](../verification/check-launch-ready.mjs)

| Three.js 스킬 | 진입점 분리에 적용한 기준 |
| --- | --- |
| geometry | 탐색과 전투의 조각을 건물별 범위와 지면 구간으로 묶는다. |
| materials | 문서를 떠나면 장면 수명이 맡은 재질을 해제한다. |
| textures | 장면 수명이 렌더 대상과 그림의 GPU 자원을 거둔다. |
| lighting | 탐색에서 2D·3D를 바꾸면 같은 시각을 새 지도에 건넨다. |
| shaders | 공용 재질과 기존 셰이더를 두 문서에서 쓴다. |
| postprocessing | 문서마다 전용 렌더러와 합성 대상을 만든다. |
| animation | 문서를 닫을 때 렌더 루프와 입력 등록을 함께 닫는다. |
| performance | 화면 밖 컬링과 휴대폰·데스크톱의 그리기 예산을 기존 조건표로 검사한다. |

## Step 3A 전투 계산과 화면 조립 분리

기준 커밋은 `a0e5ced42`다. 프레임과 세션에서 화면을 부르는 함수만 조립부가 건넨다. 작전 좌표 변환과 아르고스 진행 저장은 전투 코어에 둔다. 작전 안내와 아르고스 문구는 전투 UI가 고른다. 호출 순서와 제품에서 쓰는 저장 형식, 치트 진입 조건이 같으므로 PRD의 요구와 웹 구조 정본의 경계를 유지한다. [PRD의 문서 권한과 변경 순서](../PRD.md#문서-권한과-변경-순서) · [웹 구조](../WEB-ARCHITECTURE-CANON.md#지도게임-코드의-층)

Node.js v22.19.0의 작업 트리 검사에서 전투 코어가 전투 UI를 가져오는 연결은 45건에서 0건, Step 3 유예는 333건에서 288건으로 줄었다. Step 2 유예, 신규 위반, 미정리 유예와 순환 의존은 각각 0건이다. 적 규칙의 직접 브라우저 API 유예는 1곳이다. [모듈 검사](../verification/check-app-isolation.mjs) · [경계 회귀 시험](../verification/app-isolation.test.mjs)

휴대폰과 데스크톱의 전투·일반모드 장면 네 가지가 그리기 조건을 통과했다. 핫패스 정적 검사는 작업 전 인덱스와 작업 트리에서 각각 `pageLifetime()`의 `cleanups.add(close)` 1곳을 위반으로 집계했다. 페이지 종료 콜백을 등록하는 `Set.add()` 호출이다. [장면 검사](../verification/check-draw-scene.mjs) · [페이지 종료 처리](../game-map/src/shared/page-entry.js#L85)

| Three.js 스킬 | 적용한 기준 |
| --- | --- |
| animation | 전차를 옮긴 뒤 카메라와 월드 행렬을 갱신하고 조준한다. |
| geometry | 기존 유닛 묶음의 갱신 순서와 거리별 모델 선택을 유지한다. |
| lighting | 조종판에서 바꾼 태양 오프셋 벡터를 카메라 계산에 그대로 쓴다. |
| materials | 기존 재질과 환경 맵 연결을 그대로 쓴다. |
| performance | 표적 수 버퍼를 조립할 때 한 번 만들고 프레임마다 비워 쓴다. |
| postprocessing | 건카메라 준비와 그리기 순서를 유지한다. |
| shaders | 기존 셰이더 초기화 순서를 유지한다. |
| textures | 기존 텍스처 준비와 재사용 경로를 유지한다. |

## Step 3B 적 자산과 공용 렌더링 분리

기준 커밋 `d55804a4a`에서 Step 3 유예를 288건에서 186건으로 줄였다. 적 자산은 전투 조립부에서 등장·잔해·재고 콜백을 받고 재고를 닫을 때 연결을 해제한다. 공용 렌더링 파일 10개는 `game-map/src/render/`에 둔다. 전투 진입점에서만 점광 감쇠와 색에 전투 값을 적용한다. 플레이 동작과 모듈 간 허용 방향을 유지하므로 PRD와 웹 구조 정본의 요구를 유지한다. [전투 조립](../game-mode/src/field/enemy-session.js) · [PRD](../PRD.md#문서-권한과-변경-순서) · [웹 구조](../WEB-ARCHITECTURE-CANON.md#지도게임-코드의-층)

| 모듈 | 기존 유예 | 남은 유예 |
| --- | ---: | ---: |
| `battle-core` | 0 | 0 |
| `enemy-assets` | 38 | 0 |
| `player-kit` | 162 | 98 |
| `enemy-rules` | 88 | 88 |
| 전체 | 288 | 186 |

Node.js v22.19.0에서 Step 2 유예, 신규 위반, 미정리 유예, 소유권 누락, 순환 의존, 진입 경계 위반은 각각 0건이다. 직접 브라우저 API 호출 유예는 1곳이다. `createBattle`은 419줄이다. 핫패스 검사는 착수 전후 모두 위반 0건이며 골든 파일 변경은 0건이다. [모듈 경계 검사](../verification/check-app-isolation.mjs) · [경계 회귀 시험](../verification/app-isolation.test.mjs) · [함수 길이 상한](../verification/map-structure/known.json)

경계 회귀 시험 26개, 전투 회귀 시험 257개, 렌더링·셰이더 시험 143개를 통과했다. 파일 구조, 화면 밖 컬링, 그리기 조건표, 핫패스, 문서 링크 검사도 통과했다. 지도 번들은 관광 파일 177개와 전투 파일 302개에서 금지 경로가 각각 0건이다. 관광 청크에서 전투 점광 패치 문자열도 0건이다. [번들 검사](../game-map/tools/app-bundles.mjs) · [전투 순서 시험](../game-map/src/battle-order.test.js)

휴대폰과 데스크톱의 전투·일반모드 네 화면은 그리기 조건을 통과했다. 광고 시험 33개도 통과했다. 지도와 독립 게임을 빌드하고 두 산출물 폴더를 지웠다. 지도 빌드의 기본 설정 로더는 `node_modules/.vite-temp` 쓰기 권한 오류(`EPERM`)가 나서 Vite의 `native` 로더로 실행했다. 겹쳐 실행한 빌드에서 서울 건물 자료가 출력 폴더에서 사라져 `ENOENT`가 발생했다. 빌드 하나를 실행하고 앞선 빌드의 임시 건물 캐시를 비운 뒤 전체 생성과 번들 검사를 마쳤다. [장면 검사](../verification/check-draw-scene.mjs) · [광고 시험](../game-map/src/ads.test.js)

그림자 부분 갱신 검사 6벌 중 5벌이 실패했다. 을지로에서는 건물 한 채를 부순 뒤 4회 모두 비교할 갱신 영역이 0개였다. 한강공원은 교량 상판을 연결할 때 `normal.array`가 `null`이어서 중단됐다. 기준 커밋 `d55804a4a`의 소스로 을지로 낮과 한강공원 낮에서 각각 같은 오류를 재현했다. [그림자 비교](../verification/shadow-patch/compare.mjs) · [교량 상판 연결](../game-map/src/battle/deck-fold.js#L15)

지도 전체 시험은 4,349개 중 4,348개, 저장소 전체 시험은 4,839개 중 4,835개를 통과했다. 지도 시험 1개와 저장소 시험 3개는 샌드박스가 `127.0.0.1` 서버 개설을 `listen EPERM`으로 차단했다. 저장소 시험에서 추가로 실패한 도로 세션 시험은 앞 시험의 로딩 알림이 남아, 1초가 지난 뒤 지워진 `self`를 읽었다. 단독 실행은 3개 모두 통과했고 기준 커밋에서 같은 시간 조건으로 오류를 재현했다. [도로 세션 시험](../game-map/src/road-session.test.js) · [도로 작업자 알림](../game-map/src/battle/navigation-worker.js#L10)

| Three.js 스킬 | 적용한 기준 |
| --- | --- |
| geometry | 메시 병합 순서, 인덱스, 그룹, 부위 속성과 경계구 계산을 유지했다. |
| materials | 환경 맵 재질 목록을 한 벌로 쓰고 복제·폐기 등록을 유지했다. |
| textures | 잔해 재질 원본 4개와 사본 4개에 같은 법선 맵을 연결했다. 공장 재질의 법선 맵 적용 범위와 ASTC 경로를 유지했다. |
| lighting | 전투 진입점에서만 기존 점광 패치를 적용한다. 공용 프레임 광원 등록은 그대로 쓴다. |
| shaders | GLSL, uniform, 컴파일 훅과 셰이더 캐시 키를 유지했다. |
| postprocessing | 기존 렌더 패스와 렌더 타깃을 유지했다. |
| animation | 자세 표, 행렬, 바퀴와 회전날개 갱신 순서, 거리 단계 전환 시간을 유지했다. |
| performance | 재사용 풀 용량, 버퍼, LOD, 임포스터와 화면 밖·오클루전 컬링 조건을 유지했다. |

## Step 3C 적 규칙 분리

기준 커밋 `f4cf04d17`에서 Step 3 유예를 186건에서 98건으로 줄였다. 적 규칙 파일 18개는 다른 적 규칙만 불러온다. 전투 조립부가 운영 편성표, 좌표, 지형, 표적과 사격 결과를 연결한다. 시험실의 열림 상태는 지도 쪽에서 매번 읽어 전달한다. 투하물 풀은 적 세션과 별도로 준비한다. 적 세션을 닫을 때는 등록한 연결을 역순으로 해제한다. [도로 조립](../game-map/src/battle/roads.js) · [적 세션](../game-mode/src/field/enemy-session.js) · [적 규칙 연결](../game-mode/src/field/enemy-ports.js)

| 항목 | Step 3B | Step 3C |
| --- | ---: | ---: |
| `enemy-rules` | 88 | 0 |
| `enemy-assets` | 0 | 0 |
| `battle-core` | 0 | 0 |
| `player-kit` | 98 | 98 |
| Step 3 합계 | 186 | 98 |
| 직접 브라우저 API 호출 유예 | 1 | 0 |

Step 2 유예, 신규 위반, 미정리 유예, 순환 참조, 소유권 누락, 해석 실패, 제품의 시험 파일 참조, 진입 경계 위반은 각각 0건이다. `createBattle`은 419줄이며 핫패스 위반과 기존 골든 파일 변경은 각각 0건이다. [경계 검사](../verification/check-app-isolation.mjs) · [함수 길이 상한](../verification/map-structure/known.json)

PRD는 제품 범위와 전투 동작을 유지하므로 수정할 요구가 없다. 웹 구조 정본의 허용 방향과 모듈 소유권을 유지했다. 지도 전투 정본의 웨이브 간격, 배치 상한, 위치 탐색, 모형·재고 대기, 남은 적 복구 조건을 유지했다. [PRD](../PRD.md#문서-권한과-변경-순서) · [웹 구조](../WEB-ARCHITECTURE-CANON.md#지도게임-코드의-층) · [웨이브](../design/BATTLE-CANON.md#웨이브)

Node.js v22.19.0에서 모듈 경계 회귀 시험 30개, 파일 구조·플랫폼·앱 이름 시험 27개, 핫패스 시험 11개, 렌더링·셰이더 시험 143개, 전투·광고·경로 회귀 시험 409개를 통과했다. 광고 시험 33개와 도로·웨이브 재확인 19개도 통과했다. 화면 밖 컬링, 그리기 조건표, 정본 수치 검사에서 위반이 없었다. [적 규칙 Node 시험](../game-map/src/battle-enemy-rules.test.js) · [전투 프레임 골든](../game-map/src/battle-frame-order.test.js) · [광고 시험](../game-map/src/ads.test.js)

지도 전체 시험을 동시 실행 4개로 다시 돌려 4,357개 중 4,356개를 통과했다. 나머지 한 시험은 샌드박스가 `127.0.0.1`에서 검사 서버를 여는 요청을 `listen EPERM`으로 막았다. 장면 검사는 휴대폰과 데스크톱의 전투·일반모드 네 화면에서 위반 0건이었다. [서버 시험](../game-map/src/late-requests.test.js) · [장면 검사](../verification/check-draw-scene.mjs)

그림자 부분 갱신 검사 6벌 중 5벌이 실패했다. 을지로 낮과 저녁에서는 건물을 부순 뒤 비교할 부분 갱신 영역이 0개였다. 한강공원 낮과 저녁에서는 상판 연결의 `normal.array`가 `null`이라 `slice`에서 중단됐다. 을지로 낮과 한강공원 낮은 같은 작업 사본에서 기준 커밋 `f4cf04d17`의 모듈을 불러 같은 오류를 재현했다. [그림자 비교](../verification/shadow-patch/compare.mjs) · [상판 연결](../game-map/src/battle/deck-fold.js#L15)

지도와 독립 게임 빌드가 완료됐다. 지도 빌드의 기본 Vite 설정 로더는 공유 `node_modules/.vite-temp` 쓰기에서 `EPERM`을 받았다. `--configLoader native`로 지도를 다시 빌드했다. 관광 번들 177개 파일과 전투 번들 307개 파일에서 금지 경로가 각각 0건이었다. 샌드박스가 빌드 정리 도구의 `ps` 실행을 막았다. 이번에 생성한 `public/game-map`, `public/game-mode`, `game-map/.bake`, `.local-data/draw-scene`을 직접 지웠다. 코드와 기록은 커밋 없이 작업 사본에 남겼다. [번들 검사](../game-map/tools/app-bundles.mjs)

| Three.js 스킬 | 적용한 기준 |
| --- | --- |
| geometry | 전투기와 폭탄의 지오메트리, 치수, 부품 순서를 유지했다. |
| materials | 전투기와 폭탄의 재질 5개를 원형과 함께 옮겼다. |
| textures | 기존 지도 공용 렌더링의 텍스처와 초기화 경로를 유지했다. |
| lighting | 적 총구의 공용 조명과 점등·감쇠 순서를 유지했다. |
| shaders | 셰이더, 컴파일 훅, 렌더링 골든을 유지했다. |
| postprocessing | 전투와 건카메라의 그리기 순서를 유지했다. |
| animation | 강하 경로, 기체 자세, 포탑과 반동의 갱신 순서를 유지했다. |
| performance | 기존 풀과 LOD를 사용한다. 등장 시야 검사에는 준비 때 만든 프러스텀과 벡터를 다시 쓴다. |

## Step 3D 플레이어 장비 분리

기준 커밋 `5fd3eea7f`에서 `player-kit`의 금지 의존성 98건을 모두 제거했다. 기본 검사와 유예를 빈 목록으로 지정한 검사에서 10개 모듈의 금지 의존성이 모두 0건이다. 진입 경계 위반, 순환, 소유권 누락, 해석 실패, 제품의 시험 파일 참조가 각각 0건이다. `step2Baseline`, `step3Baseline`, `legacyHostAccess`는 각각 0건이다. [모듈 경계 검사](../verification/check-app-isolation.mjs) · [회귀 시험](../verification/app-isolation.test.mjs)

| 모듈 | 제품 파일 | 금지 의존성 |
| --- | ---: | ---: |
| `map-core` | 1,413 | 0 |
| `ads` | 36 | 0 |
| `platform-ports` | 38 | 0 |
| `explore-core` | 97 | 0 |
| `explore-ui` | 24 | 0 |
| `battle-core` | 227 | 0 |
| `battle-ui` | 279 | 0 |
| `enemy-rules` | 18 | 0 |
| `enemy-assets` | 79 | 0 |
| `player-kit` | 94 | 0 |
| **10개 모듈 합계** | **2,305** | **0** |

전차 모형을 만들기 전에 장면과 발사 예약을 연결한다. 적 자산과 효과를 준비한 뒤 조준과 조종판을 연결한다. 지도 전투는 기존 도하·도로 함수와 AS-03 비행 경로를 전달한다. 문구의 언어 선택과 표적 안내는 전투 UI에서 연결한다. 저장소의 모듈 밖 공용 입력은 검사 결과에 `external`로 표시한다. 금지 판정식과 허용 방향은 그대로 쓴다. [플레이어 초기화](../game-mode/src/frame.js) · [도로 연결](../game-map/src/battle/march-links.js) · [비행 경로](../game-map/src/battle/flight-profile.js) · [문구 연결](../game-map/src/battle/copy/player.js)

PRD의 전차 조종·표적 변경·광고 분리 동작이 같아 제품 요구를 유지했다. 웹 구조 정본의 10개 모듈과 허용 방향을 유지했다. 지도 전투 정본의 자동 조종, 도하, 호위전차 이동, 발사 간격, 무장고 저장 계약을 유지했다. [PRD](../PRD.md#문서-권한과-변경-순서) · [웹 구조](../WEB-ARCHITECTURE-CANON.md#지도게임-코드의-층) · [지도 전투 정본](../design/BATTLE-CANON.md)

Node.js v22.19.0에서 `createBattle`은 419줄, 핫패스 위반과 기존 골든 파일 변경은 각각 0건이다. 경계 회귀 시험 34개, 구조·플랫폼·앱 이름 시험 27개, 핫패스 시험 11개, 렌더링·셰이더 시험 143개, 지정 전투·광고 회귀 시험 362개를 통과했다. 화면 밖 컬링, 그리기 조건표와 정본 수치 검사도 통과했다. [모듈 경계 시험](../verification/app-isolation.test.mjs) · [전투 시작 골든](../game-map/src/battle-open.test.js) · [광고 시험](../game-map/src/ads.test.js)

휴대폰과 데스크톱의 전투·일반모드 네 화면에서 그리기 조건 위반이 0건이었다. [장면 검사](../verification/check-draw-scene.mjs)

지도 전체 시험은 4,357개 중 4,356개를 통과했다. 캐시 응답 시험 1개는 샌드박스가 `127.0.0.1`의 서버 개설을 `listen EPERM`으로 막았다. 서버 개설이 실패해도 시험에 만든 임시 폴더를 정리한다. [서버 시험](../game-map/src/late-requests.test.js)

지도와 독립 게임 빌드가 통과했다. 관광 번들 177개 파일과 전투 번들 310개 파일에서 각각 금지 경로 0건을 확인했다. 지도 빌드의 기본 Vite 설정 로더는 공유 `node_modules/.vite-temp` 쓰기에서 `EPERM`을 받았다. `--configLoader runner`로 재실행했다. 빌드가 겹친 회차는 서울 거리 자료를 쓰는 중 `ENOENT`가 발생했다. 지도 빌드가 종료된 뒤 산출물에서 두 번들을 다시 검사했다. [앱 번들 검사](../game-map/tools/app-bundles.mjs)

그림자 부분 갱신 검사는 6벌 중 5벌이 실패했다. 을지로에서는 건물을 부순 뒤 비교할 부분 갱신 영역이 0개였다. 한강공원에서는 보행교의 `normal.array`가 `null`이어서 `slice`에서 중단됐다. 기준 커밋 `5fd3eea7f`의 소스에서 을지로 낮과 한강공원 낮의 같은 실패를 재현했다. [그림자 비교](../verification/shadow-patch/compare.mjs) · [보행교 상판 연결](../game-map/src/battle/deck-fold.js#L15)

빌드와 시험을 종료한 뒤 `public/game-map`(1.0GB), `public/game-mode`(50MB), `game-map/.bake`(51MB), `.local-data/draw-scene`(128KB)을 지웠다. 정리 도구의 프로세스 조회가 샌드박스의 `ps EPERM`에서 중단되어 지정한 네 경로를 직접 정리했다. 변경은 `feat/arch-step3d-player-kit` 작업 사본에 미커밋 상태로 남겼다. 스태시는 0건이다.

| Three.js 스킬 | 적용한 기준 |
| --- | --- |
| geometry | 전차와 호위전차의 메시, 부품 순서, 경계구와 공유 지오메트리를 유지했다. |
| materials | 재질 참조, 컴파일 훅과 프로그램 캐시 키를 유지했다. |
| textures | 구름 아틀라스와 자세 텍스처의 크기, UV와 생성 순서를 유지했다. |
| lighting | 지도 전투에서만 기존 점광 패치를 적용한다. |
| shaders | 먼지, 대공포와 신의 지팡이가 쓰는 공용 GLSL의 본문을 그대로 옮겼다. |
| postprocessing | 신의 지팡이 섬광의 합성 설정과 그리기 순서를 유지했다. |
| animation | AS-03 비행 계산, 발사 예약 함수의 동일성, 난수 호출 순서를 유지했다. |
| performance | 재사용 풀 용량, LOD, 임포스터와 화면 밖·오클루전 컬링을 유지했다. 포트는 시작할 때 한 번 연결한다. |

## Step 2와 Step 3 종료 기준

| 확인 항목 | Step 1 기준 | Step 2 종료 | Step 3 종료 |
| --- | ---: | ---: | ---: |
| 신규 위반과 미정리 유예 | 0건 | 0건 | 0건 |
| 통합 진입·공용 지도·광고·언어·사전 로딩 유예 | 56건 | 0건 | 0건 |
| 전투 내부 의존성 유예 | 333건 | 333건 이하 | 0건 |
| 적 규칙 직접 브라우저 API 호출 유예 | 1곳 | 1곳 이하 | 0곳 |
| 웹 진입 | 통합 진입 | 관광·전투 2개 | 관광·전투 2개 |

- **Step 2.** `explore.html`과 `battle.html`에서 각각 시작한다. 통합 모드 전환과 상대 앱의 사전 로딩을 제거하고, 공용 지도 정책·광고·번역을 앱 시작 단계에서 주입한다. 뒤로 가기와 공유된 전투 URL에서 새 전투가 시작되지 않는 조건을 유지한다. 앱별 청크의 구성 모듈, 워커와 실제 파일 요청을 대조해 관광 앱에서 전투 코드·자료가 0건, 전투 앱에서 관광 코드·자료가 0건인지 확인한다. [앱별 산출물과 스테이징](APP-SPLIT-PORTS-DRAFT-20261230.md#ios-안정화-뒤-tauri-스테이징)
- **Step 3.** 전투 세션이 적 규칙에 입력 상태를 전달하고, 규칙의 결과를 받아 자산·장면·UI에 적용한다. 적 규칙의 Three.js 직접 참조, 호환 파일과 장면 의존, DOM 호출을 모두 없앤다. 적 자산과 플레이어 자산을 각각 교체할 수 있는 경계를 확인하고 전투 내부 유예 항목을 모두 지운다.

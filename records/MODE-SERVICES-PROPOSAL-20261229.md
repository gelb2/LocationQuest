# 자유모드와 게임모드의 앱·웹 서비스 분리 제안

[기록](../CANONICAL.md#문서-등급) · 2026-12-29 · [PRD 서비스 방향](../PRD.md#서비스-방향) · [첫 화면과 모드 진입](../design/UI-CANON.md#서비스-화면) · [전투 정본](../design/BATTLE-CANON.md) · [네 포트·번들 분리 초안](APP-SPLIT-PORTS-DRAFT-20261230.md)

두 앱을 출시한다면 저장소 하나에서 LocationQuest 둘러보기와 ARGOS: Seoul Breach를 별도 배포물로 만드는 안을 권한다. 먼저 현 웹 주소에서 두 배포물과 첫 화면을 검증한다. 이후 사용자가 Cloudflare에서 산 도메인의 루트에는 LocationQuest를, `argos` 하위 도메인에는 Seoul Breach를 둔다. 지도 원본, 계정, 운영 화면과 DB의 관리 주체는 한 곳으로 둔다. 현재 단계는 제안 검토다. 출시를 결정하면 PRD에서 제품 이름·출시 범위·주소를 정하고 담당 정본과 검사를 같은 순서로 갱신한다.

## 출시 선택지

| 선택지 | 제품과 운영 | 택할 조건 |
| --- | --- | --- |
| 단일 앱과 단일 웹 | 지금의 두 단추, 같은 탭과 설치의 설정, 기존 주소와 저장을 그대로 쓴다. 스토어·서명·배포·복구 흐름이 한 벌이다. 둘러보기만 쓰는 사람도 전투 자산이 들어간 배포물을 받으며, 장애나 판 교체가 두 모드에 함께 영향을 준다. | 두 서비스를 별도로 소개하거나 판을 따로 올릴 필요가 없으면 유지한다. 모드별 지연 로딩만 도입해 첫 진입 비용을 줄이는 선택도 있다. |
| **한 저장소·두 앱·공용 백엔드** | 두 스토어 항목과 웹 진입점으로 설치·공유·릴리스를 구분한다. 별도 패키지와 청크를 만들되 지도 제작과 운영은 한 벌이다. 웹 주소, 앱 서명, 저장 이관과 두 배포물 호환성 관리가 추가된다. | 관광 서비스와 전투 게임의 이름·배포 주기가 갈라질 때 권한다. 배포 경계를 현 주소에서 먼저 확인한 뒤 도메인을 나눈다. |
| 두 저장소·두 백엔드·두 DB | 관리 주체와 장애 범위까지 나뉜다. 공용 지도·인증·공개 자료의 계약과 게시 동기화, 계정 연결 또는 이전, 양쪽 데이터 복구를 따로 운영한다. | 소유권, 접근 정책 또는 운영 조직까지 달라져 각 서비스가 독립 관리돼야 할 때 검토한다. 현재 제품 분리만으로 DB 분리를 시작할 근거는 없다. |

두 앱을 선택하는 비용은 두 스토어의 서명·심사·호환성 점검, 새 도메인, 저장 이관 시험이다. 웹의 정적 파일·Worker 호출, R2 읽기·보존량, 앱 설치 크기는 후보별로 센다. 공개·비공개 API와 배포 권한을 공유하면 계정·지도 운영 비용을 두 벌로 만들지 않는다. 분리 크기와 출시 일정은 실제 배포물 및 두 스토어 후보가 생긴 뒤 산정한다. [현행 배포 흐름](../INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커) · [Cloudflare 정적 파일 과금과 한도](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)

## 소스와 배포물

저장소 기준판 `5128a5272`의 웹은 [Vite 지도 빌드](../game-map/vite.config.js)가 만든 `home.html`과 `index.html`에서 [첫 화면](../game-map/src/boot.js)과 [지도 진입](../game-map/src/main.js)을 열고, [모드 전환](https://github.com/gelb2/LocationQuest/blob/40cd8990d/game-map/src/mapped/change-mode.js)이 한 탭의 지도와 전투를 제어한다. [별도 `/game-mode` 시안](../game-mode/index.html)은 전투 서비스의 진입점과 다르다. 현재 전투는 [지도 전투](../game-map/src/battle/)가 `game-mode/src`의 전차·무기 코드를 지도용 Three.js와 장면 연결로 불러오는 구조다. 먼저 이 연결을 전투 진입점에서만 읽게 한다.

| 배포 경계 | 소유할 기능 | 현재 연결 |
| --- | --- | --- |
| 첫 화면 | 도시 선택, 두 모드 진입, 같은 모드 복구, 설정과 라이선스. 모드 초기화는 누른 단추의 연결 함수에 한정한다. 각 배포물이 쓰는 원본과 이용 조건은 `설정 → 오픈소스라이선스`에서 확인한다. | [첫 화면](../game-map/src/boot.js) · [통행증](../game-map/src/shared/entry-pass.js) · [주소와 방문 기록](../game-map/src/mapped/mode-history.js) |
| 공용 플랫폼 | 터치·키 입력과 가로 화면, 언어·소리·진동 설정, 웹 요청·저장 인터페이스, 데스크톱·iOS·Android 연결의 공용 계약. 실제 어댑터는 플랫폼 입구에서 준다. | [저장 인터페이스](../game-map/src/shared/storage.js) · [공용 Tauri](../tauri/src-tauri/src/lib.rs) · [플랫폼 폴더 검사](../verification/check-platform-folders.mjs) |
| 공용 지도 | 좌표와 지물 ID, 도로·지형·건물 원본, 지도 판본, 조각과 카메라, 기초 2D·3D 그리기, 광고 위치와 공개 소재의 계약. 지도 원본을 바꿀 때 같은 좌표의 2D와 3D를 한 번에 갱신한다. 배포물에는 모드가 읽는 형식과 자료만 넣는다. | [조각 목록](../game-map/src/mapped/tile-index.js) · [조각 묶음](../game-map/src/mapped/tile-bundles.js) · [3D 장면](../game-map/src/world-real/) · [2D 지도](../game-map/src/pixel-real/) · [지도 광고](../SKY-ADS-CANON.md) |
| LocationQuest 둘러보기 | 2D·3D 탐색, 서울 25개 구 행사와 명소, 공개 관광코스, 개인 코스·AI 연결·내 정보. 현재 중단한 수락·촬영·보상·회원가입 경로는 현행 종료 응답을 지킨다. | [둘러보기](../game-map/src/explore/) · [지도 조작](https://github.com/gelb2/LocationQuest/blob/40cd8990d/game-map/src/mapped/explorer.js) · [내 정보와 연결](../src/app/account/) · [자치구 화면](../WEB-ARCHITECTURE-CANON.md#자치구-화면) · [중단 API](../WEB-ARCHITECTURE-CANON.md#게임을-멈춘-동안의-api) |
| ARGOS: Seoul Breach | 작전 지도·오프닝, 탱크와 적, 무장고, 웨이브, 무전·기억, 전투 기록·파괴·복구. 공용 지도에서 값을 읽고 전투 공간에서 상태를 만든다. | [작전](../game-map/src/battle/operation.js) · [오프닝](../game-map/src/battle/opening/) · [전차와 무기](../game-mode/src/weapons/) · [전투 수명](../game-map/src/battle/on-map/session.js) |

Vite 입력에 통합판, 둘러보기판, 전투판을 둔다. 통합판의 첫 화면은 두 진입 함수를, 각 모드판은 자기 모드 함수와 다른 앱의 첫 화면을 여는 연결만 갖는다. 계획상의 공개 모듈은 지도, 플랫폼, 둘러보기, 전투의 `exports`에 각각 한정한다. 실제 디렉터리 이동은 각 진입점의 import와 배포 명세를 검사한 뒤 한다. 기존 `build:map`·`build:game-mode`의 출력은 호환 기간에 유지한다. 모드 배포물은 각각 전용 출력 폴더에 뽑는다. 같은 `--emptyOutDir` 출력에 둘을 겹쳐 굽지 않는다. [현재 빌드 명령](../package.json) · [Vite 입력과 전투 이식](../game-map/vite.config.js)

- 첫 화면은 진입 함수와 공개 설정 계약을 읽는다. 각 모드는 공용 지도와 플랫폼의 공개 진입점만 읽는다. 공용 코드는 두 모드를 import하지 않고 모드 연결은 사용처에서 넘긴다. 탐색과 전투 사이의 직접 import, 서로의 저장 키 조회, 모드에서 DB·Next 서버·네이티브 내부 파일로 가는 import를 차단한다. 전투에서 가져오는 전차 코드와 공용 그래픽 코드는 실제 사용 경로에 따라 소속을 정한다.
- import 검사에는 동적 import, 워커 스크립트, CSS와 에셋 경로를 넣는다. 배포 명세와 첫 진입 네트워크를 함께 확인한다. 둘러보기판의 전차·무기·오프닝·치트와 전투판의 관광 화면·개인 코스·AI 연결 청크가 한 건이라도 나오면 해당 판 배포를 중단한다. 공용 지도 파일은 같은 식별자와 내용 해시로 대조한다. [폴더·의존 검사 명령](../package.json) · [공개 빌드 치트 검사](../verification/cheat/cheat-free.mjs)

### 파일을 옮기는 순서와 진입 계약

먼저 통합판에서 새 진입점으로 기존 동작을 부른다. 경로의 `entries/`와 `platform/`은 신설 후보이며 현행 파일은 표의 왼쪽에 있다. 경로 이동과 기능 수정은 별도 PR로 나눈다.

| 현행 파일과 함수 | 제안 파일과 옮길 책임 | 호출과 반환 |
| --- | --- | --- |
| [main.js](../game-map/src/main.js)의 `open()`, [boot.js](../game-map/src/boot.js)의 `mountBoot()`·`spareBoot()`·`coverLoading()`, [entry-pass.js](../game-map/src/shared/entry-pass.js)의 `admitEntry()`·`watchReturn()`·`allowReopen()` | `game-map/src/entries/home.js`가 첫 화면을 띄운다. `game-map/src/entries/combined.js`가 지금 Vite 진입을 대신해 두 모드를 연결한다. 통행증 저장과 방문 기록 처리는 기존 모듈에 둔다. | `mountHome({ platform, entries, pendingPlace })`가 도시와 사용자 선택을 받아 해당 모드의 `enter({ city, target, signal })`을 부른다. 선택받은 로컬 진입점은 실행 후 `leave`와 `dispose`를 반환한다. 다른 서비스가 맡은 선택은 고정된 공개 첫 화면 주소로 연결한다. |
| [explorer.js](https://github.com/gelb2/LocationQuest/blob/40cd8990d/game-map/src/mapped/explorer.js)의 `startMappedExplorer()` 중 지도 설정, [load-tiles.js](../game-map/src/mapped/load-tiles.js)의 `loadTileIndex()`·`loadTile()`, [tile-bundles.js](../game-map/src/mapped/tile-bundles.js)의 `tileBundles()` | `game-map/src/mapped/index.js`에서 도시·좌표·조각·카메라의 공용 진입을 내보낸다. 두 진입점이 직접 필요로 하는 부분부터 옮긴다. 전투·탐색 상태를 초기화하던 부분은 각 모드 진입점으로 넘긴다. | `openMap({ city, mapEdition, data, signal })`이 조각·좌표·카메라와 지도 해제 함수를 준다. `data.readTile`과 지도 목록은 공개 읽기 계약이다. 전투가 넘기는 파괴 상태는 그 전투가 소유한 장면에만 적용한다. |
| [change-mode.js](https://github.com/gelb2/LocationQuest/blob/40cd8990d/game-map/src/mapped/change-mode.js)의 `explore()`, [explorer.js](https://github.com/gelb2/LocationQuest/blob/40cd8990d/game-map/src/mapped/explorer.js)의 `openFlat()`, [explore-chrome.js](../game-map/src/mapped/explore-chrome.js)의 `mountExploreChrome()`, [코스 진입](../game-map/src/explore/courses/index.js)의 `mountCourses()` | `game-map/src/entries/explore.js`가 둘러보기와 2D·3D 전환을 연다. 행사와 코스는 현행 탐색 기능에서 연결한다. `openEvents()`를 통합 `main.js`에서 탐색이 있는 배포물의 준비 단계로 옮긴다. | `enterExplore({ map, target, platform, signal })`가 탐색 UI와 공개 자료 조회를 설치한다. 개인 코스 링크는 소유권을 확인하는 LocationQuest 서버 경로를 쓴다. |
| [change-mode.js](https://github.com/gelb2/LocationQuest/blob/40cd8990d/game-map/src/mapped/change-mode.js)의 `deploy()`·`turn()`·`beginBattle()`·`endBattle()`, [작전 지도](../game-map/src/battle/operation.js)의 `openOperation()`, [오프닝](../game-map/src/battle/opening/index.js)의 `battleOpening()`, [전투 수명](../game-map/src/battle/on-map/session.js)의 `battleSession()` | `game-map/src/entries/battle.js`가 작전 선택과 전투 열기·닫기를 연결한다. 준비, 전투 중 상태, 복구 기록과 무장고는 현행 전투 모듈에 둔다. 취소 시 기존 `giveUp()` 경로를 쓴다. | `enterBattle({ map, city, platform, signal })`이 전투 준비와 작전 선택을 연다. 복구는 게임 어댑터의 `readCheckpoint(city)`만 읽는다. `leave()`가 파괴와 전투 입력을 거두면 첫 화면이 다시 두 단추를 활성화한다. |
| [main.js](../game-map/src/main.js)의 가로 화면·오디오·재열기 연결, [Tauri WebView 저장](../tauri/web/records.js) | `game-map/src/platform/index.js`가 공용 계약을 내보낸다. 웹은 브라우저 어댑터, Tauri는 기존 WebView 어댑터, Android TWA는 해당 웹 어댑터를 공급한다. | `platform`은 `navigation`, `settings`, `data`, `telemetry`의 정해진 함수만 준다. 탐색 설정과 게임 진행은 별도 저장 객체를 쓴다. `telemetry.send`는 웹에서만 연결하고 Tauri에서는 승인 전 요청을 만들지 않는다. |

통합판에서 `modeChanger()`의 공용 첫 화면·방문 기록과 모드별 시작·종료를 먼저 좁힌다. 탐색의 UI가 전투를 import하지 않아도 빌드된다는 것을 확인한 다음 파일을 옮긴다. `main.js`가 아직 `game-mode/src`에서 가져오는 가로 화면·음악은 실제 공용 사용 여부를 대조한다. 공용인 함수와 파일만 공용 진입으로 옮긴다. 독립 시안과 전투 전용 음원은 게임 진입점에서 유지한다. [현재 조립 코드](../game-map/src/main.js) · [모드 전환](https://github.com/gelb2/LocationQuest/blob/40cd8990d/game-map/src/mapped/change-mode.js)

## 입장과 주소

통합 웹의 첫 화면에는 도시와 `둘러보기`, `아르고스 투입`을 둔다. 한 단추를 누르면 같은 호스트에서 그 모드로 입장한다. 별도 호스트와 앱에서는 두 단추가 있는 같은 첫 화면을 쓰고, 해당 모드 단추는 그 자리에서 시작한다. 다른 모드 단추는 공개 HTTPS로 해당 서비스 또는 설치 앱의 **첫 화면**을 연다. 그 첫 화면에서 사용자가 모드 단추를 눌러야 입장한다. 링크 없이 한 번에 전환해야 하는 요구가 생기면 두 웹 배포물을 같은 출처의 경로에 유지하는 안을 택한다. [첫 화면과 도시](../design/UI-CANON.md#서비스-화면) · [통행증의 같은 출처 검사](../game-map/src/shared/entry-pass.js)

전투나 탐색 중에는 `메인화면으로 나가기`로 나와야 다른 모드 단추가 다시 보인다. 뒤로·앞으로, 외부 링크, 브라우저 복원과 앱 링크는 첫 화면까지만 연결한다. 이미 실행 중인 설치 앱에 같은 모드 링크가 들어오면 진행 중인 화면을 유지하고, 첫 화면에서만 링크의 목적지를 반영한다. 다른 모드의 링크는 OS가 해당 앱이나 브라우저로 보내며 실행 중인 앱에 모드 전환 명령을 전달하지 않는다. 같은 탭에서 이미 고른 모드의 그래픽 복구만 현재 통행증을 쓴다. [입장 조건](../game-map/src/shared/entry-pass.js) · [방문 기록](../game-map/src/mapped/mode-history.js)

| 들어온 주소 | 이관 때의 동작 |
| --- | --- |
| `locationquest.rainmaker8492.workers.dev`의 `/`, `/game-map`, `/game-map/home.html`, `/game-map/index.html`과 일반 지도 질의 | 1단계에서 기존 주소를 같은 출처의 호환 경로로 보낸다. 새 도메인 이관 때 질의가 없는 첫 화면은 새 루트로, 허용된 장소·코스 질의는 새 둘러보기 첫 화면으로 보낸다. 원래 가진 탭의 같은 모드 복구는 구판 주소에서 일단 끝낸다. |
| `spot`·`run`과 서울 3D의 `region`·`event`·`course`·`at` | 허용 목록과 실제 도시·구역·ID·좌표를 확인한다. 공개 장소·코스는 입장 전 목적지로만 잠시 보관하고 `둘러보기`를 누르면 연다. 이전 개인 코스는 같은 서버 계정·소유권으로 확인하고 공개 색인과 미리보기에서는 제외한다. 지원하지 않는 ID는 해당 서비스 첫 화면에서 새로 고르게 한다. |
| 전투 `battle=1`, `operation`, 복구 링크 | 게임 서비스 공개 첫 화면을 연다. 유효한 도시 값만 첫 화면 선택에 쓸 수 있다. 작전, 전투 좌표, 저장이나 전투 시작은 전달하지 않는다. 공유용 주소는 공개 첫 화면이나 게임 소개만 내보낸다. |
| 기존 `/game-mode` | 독립 전차 시안 주소로 보존한다. 두 서비스의 설치 링크와 작전 링크는 새 게임 첫 화면을 쓴다. |
| `/{언어}/seoul/{구}`, 라이선스, `/mcp`, 인증 콜백, 기존 API | 자치구와 라이선스의 공개 화면만 주소 이관 대상이다. 구·언어와 검색·공유 정보를 유지한다. MCP·콜백·API는 기존 호스트와 경로를 운용하며 신규 호스트는 계약을 검증한 뒤 추가한다. POST나 인증 주소는 일반 링크로 돌리지 않는다. |

기존 워커는 `GET`·`HEAD`의 `/`와 지도 질의를 Vite HTML에 연결한다. 이관은 고정된 호스트·경로만 선택하고 전달할 질의를 항목별로 정한다. 자의적인 `returnTo`, 중복·잘못된 인코딩, 내부 디버그·편집·작전 값은 전달하지 않는다. `GET`·`HEAD`만 전환하며 처음에는 되돌릴 수 있는 302를 쓴다. 정규 주소, 네 언어 대응, 사이트맵, 공개 Open Graph와 이전 주소 조회가 맞으면 공개 문서와 영구 이동을 갱신한다. 운영 중인 인증·MCP와 구판 자산 요청은 변환 대상에서 제외한다. [워커 주소 분기](../cloudflare/worker.mjs) · [지도 질의 목록](../src/shared/server/map-entry.mjs) · [공유 주소 판정](../game-map/src/shared/entry-pass.js) · [검색과 공유](../WEB-ARCHITECTURE-CANON.md#검색과-공유-미리보기)

앱 링크는 공개 허용 경로의 `https` 주소로 발행한다. iOS는 서비스별 `applinks`와 `/.well-known/apple-app-site-association`, Android는 서비스별 호스트·경로와 배포 인증서 지문을 담은 `/.well-known/assetlinks.json`을 200으로 제공한다. 공유 루트는 웹이 열리게 하고 동일 링크를 두 앱에 매칭하지 않는다. 숨은 저장 경로와 OAuth 콜백은 앱 연결 범위에서 뺀다. 설치하지 않은 기기는 웹 첫 화면을 연다. 데스크톱의 앱 링크 등록은 별도 필요가 생길 때 하며, 초기에는 기본 브라우저로 연다. [Apple Associated Domains](https://developer.apple.com/documentation/xcode/supporting-associated-domains) · [Android App Links](https://developer.android.com/training/app-links/verify-applinks) · [Android 저장소 검사 명령](../ANDROID-DELIVERY-CANON.md#로컬-후보-빌드)

공개 전 주소의 `locationquest.example`은 예시 도메인이다. 같은 출처 후보에서는 호스트를 바꾸지 않고 아래 경로만 추가해 기존 `sessionStorage` 통행증을 확인한다.

| 기능 | 같은 출처의 후보 경로 | 두 호스트의 후보 주소 |
| --- | --- | --- |
| 두 단추가 있는 웹 첫 화면 | `https://locationquest.example/` | `https://locationquest.example/` |
| 서울 자치구 둘러보기 공유 | `https://locationquest.example/explore/open?city=seoul&view=3d&region=jongno` | `https://locationquest.example/explore/open?city=seoul&view=3d&region=jongno` |
| 서울 게임 소개·앱 링크 | `https://locationquest.example/play/open?city=seoul` | `https://argos.locationquest.example/play/open?city=seoul` |
| 첫 화면에서 단추를 누른 같은 모드 주소 | `/explore/map`, `/play/map` | 대응 호스트의 동일 경로 |
| 공개 행사·개인 계정·인증 | `/en/seoul/jongno`, `/account`, `/api/oauth` 아래의 기존 경로, `/mcp` | LocationQuest 루트 호스트와 호환 기간의 기존 운영 호스트 |

`/explore/open`·`/play/open`은 입장 전에 여는 공개 주소다. 앱 연결 선언도 이 경로에만 건다. 지도 경로를 직접 열거나 새 탭에서 붙여 넣으면 대응 첫 화면으로 정리한다. 앱과 웹의 정규 주소는 공개 경로를 가리키고, 작전 좌표나 복구 상태가 든 지도 경로는 공유하지 않는다. 이전 지도 주소를 새 도메인으로 보내는 규칙은 이 공개 경로를 대상으로 한다.

## 서버·계정·데이터 경계

첫 단계에서는 현재 Worker·Next.js·Neon을 유지하면서 배포물 앞에서 호스트와 경로를 분기한다. 주소 분리가 필요해지면 루트의 Worker는 기존 웹과 공용 백엔드를 맡고, 게임 호스트는 정적 배포와 그 서비스의 허용 요청만 맡긴다. 같은 출처 `/api`로 요청을 받아 백엔드 Worker의 서비스 바인딩으로 전달하는 안을 우선한다. 복수 Worker가 같은 DB나 큐를 직접 운용하는 경우는 서비스 부하나 장애 분리 요구가 생겼을 때 비교한다. Cloudflare 도메인은 사용자가 구매한 뒤 연결한다. [현재 Worker 설정](../wrangler.jsonc) · [Cloudflare Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) · [Service Bindings](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/)

| 영역 | 저장 및 권한 |
| --- | --- |
| 공개 지도와 배포 자료 | 운영 도구만 지도·행사·명소·코스·광고·전투 문구를 게시한다. 두 호스트의 공개 자료는 GET·HEAD로 제공한다. 게임 호스트의 허용 API는 `GET /api/map/argos-copy`, `GET /api/map/argos-course`, 두 도시의 `GET /api/map/buildings/{city}/edits`, 승인한 경우 `POST /api/visits`로 시작한다. 그 밖의 경로는 404, 허용 경로의 다른 메서드는 405로 답한다. 게임 Worker는 공개 전투 자료에 필요한 서비스 바인딩만 갖는다. [지도 API](../src/app/api/map/) · [공개 자료와 사진 저장](../INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커) |
| 공용 계정과 운영 | 계정 식별자는 현재 데이터베이스 ID 하나다. MCP 연결·권한 철회·개인 코스·사용자 정보와 운영자 로그인은 LocationQuest 백엔드가 담당한다. 게임의 익명 실행에는 로그인이 필요 없다. 운영자 세션·역할은 사용자 세션과 분리하고 게임 호스트에서 `/admin`, 개인 API, MCP, 중단한 쓰기 경로는 열지 않는다. [인증](../src/shared/server/auth.ts) · [웹 세션](../src/shared/server/web-session/) · [MCP 권한 모델](../db/migrations/042_mcp_authorization.sql) · [개인 코스](../db/migrations/048_personal_courses.sql) |
| 공용 DB | Neon PostgreSQL과 마이그레이션 원장 하나를 유지한다. 현재 데이터는 기존 테이블과 역할에 둔다. 각 도메인 서비스가 가진 DB 역할에 필요한 테이블·뷰·함수만 부여한다. 서버가 ID·역할·리소스 소유권을 확인한다. 미래에 게임 계정 진행을 동기화할 경우 먼저 게임 전용 테이블과 쓰기 역할을 더하고 계정 ID만 참조한다. 독립 DB는 실제 장애·조직 경계가 필요할 때 공용 ID와 이벤트 계약을 기준으로 검토한다. [DB 역할 마이그레이션](../db/migrations/017_runtime_db_roles.sql) · [서버 DB 연결](../src/shared/server/postgres.ts) · [마이그레이션 순서](../INFRASTRUCTURE-MIGRATION-CANON.md#운영-db-마이그레이션) |
| 전투·저장 | 브라우저의 작전·방문·소지품·무장고와 복구 상태, Tauri의 로컬 진행 파일을 게임 소유로 둔다. 건물·다리 파괴, 남은 적과 잔해는 전투 세션에 귀속시키며 지도 원본·관광 캐시·계정 기록에는 쓰지 않는다. [전투의 복구](../game-map/src/battle/on-map/session.js) · [전투 저장](../game-map/src/battle/on-page/kept.js) · [Tauri 진행 파일](../tauri/src-tauri/src/progress.rs) |
| 방문 지표 | 기존 `POST /api/visits` → Worker의 `visits` Durable Object와 SQLite → `/admin/visits` 흐름을 공용으로 쓴다. 같은 서비스의 같은 브라우저 식별자 안에서 중복을 제거한다. 모드별 고유 수와 합집합은 같은 기간·식별 범위 안에서 제공한다. 다른 출처의 브라우저 저장, 다른 브라우저, 웹·설치 앱을 같은 사람으로 합치지 않는다. 입장·초기 이탈·활동·잔존과 그 이전은 통계 담당이 정의한다. Tauri는 정식 목적지와 수집 설정이 확정될 때까지 어댑터에서 발신을 막는다. [통계 수신](../src/shared/server/visits/intake.mjs) · [SQLite 저장](../src/shared/server/visits/store.mjs) · [운영 조회](../src/app/admin/) · [Tauri의 로컬 응답](../tauri/src-tauri/src/web.rs) |

두 호스트와 앱의 일일 순 브라우저 수를 합하면 같은 브라우저가 서비스마다 한 번씩 집계되어 수가 부풀 수 있다. 예를 들어 같은 출처에서 둘러보기 100, 게임 60, 양쪽 방문 40이면 일일 합집합은 120이다. 출처나 앱이 갈라져 40을 식별할 수 없는 상태에서 160을 보여 준다면 `서비스별 순 브라우저 수의 합`으로 표시한다. 같은 Chrome 저장 공간을 쓰는 웹과 Android TWA는 수집기와 식별자가 같을 때만 같은 범위에서 센다. 서비스 간 중복을 줄이려고 계정·기기 정보로 사람을 추적하는 기능은 이 제안에 포함하지 않는다. [현재 브라우저 식별자](../game-map/src/visits.js) · [방문 통계 계약](../OPERATOR-SECURITY-CANON.md#방문-통계)

브라우저 세션은 발급 호스트의 `Secure`, `HttpOnly`, `SameSite=Lax` 쿠키에 둔다. 새 호스트는 도메인 전체에 쿠키를 뿌리지 않고 쓰기 요청의 정확한 Origin과 역할을 검사한다. 게임 앞단은 동일 출처 요청을 받고 내부 연결에는 권한 확인에 필요한 값만 전달한다. 클라이언트가 넣은 전달 헤더나 API 경로를 그대로 신뢰하지 않는다. 웹·게임에서 공용 계정이 필요해지면 공용 인증 호스트의 표준 OAuth 흐름에 호스트별 콜백과 PKCE를 등록하고 발급 호스트에서 세션을 만든다. 로그인·운영 쿠키와 비공개 파일·API는 공유 캐시의 대상에서 뺀다. [현행 세션 발급](../src/shared/server/web-session/store.ts) · [요청 검증](../src/shared/server/auth.ts) · [MDN 쿠키](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie) · [OAuth 보안 권고](https://www.rfc-editor.org/rfc/rfc9700)

## 전투 복구와 저장 이관

- 정상 종료, 새 작전, 취소, 재출격, 갑작스러운 종료를 구분한다. 정상 종료는 공용 지도에서 파괴를 거두고 현재 전투 복구 기록을 지운다. `이어서`는 종료 후 작전과 방문·열람의 진행을 잇는다. 탭이 갑자기 사라졌다면 먼저 같은 도시의 투입 단추를 눌러 해당 전투 복구 기록을 연다. `재출격`은 같은 전투의 파괴를 잇는다. 새 작전·작전 취소·무장고 전환은 파괴를 적용한 공용 지도를 원상 복구한다. 배포가 갈라진 뒤엔 탐색이 자기 지도 상태를 처음부터 만들고, 전투만 별도 파괴 상태를 붙인다. [파괴와 종료 계약](../design/BATTLE-CANON.md) · [회복 저장](../game-map/src/battle/on-page/kept.js) · [같은 페이지의 복구](../game-map/src/battle/on-map/session.js)
- 같은 웹 출처에 두 배포물을 두는 기간에는 현재 게임 저장 키와 내 코스 계정이 이어진다. 새 출처로 가면 도메인마다 저장소와 세션이 갈라진다. 기존 웹은 세션 전환을 완료할 때까지 유지한다. 개인 코스는 같은 계정으로 다시 연결한다. 게임 저장은 기존 출처에서 버전·도시·자료 판본이 명시된 허용 키만 로컬 파일로 내보내고 새 게임 호스트에서 사용자가 가져오는 안을 권한다. 파일에 쿠키·계정·통계 식별자·진행 중 전투의 일회용 통행증을 넣지 않는다. 새 호스트로 옮기기 전까지 실행 중 복구는 기존 경로에서 끝낸다. 소리·언어 등 설정은 허용된 키만 옮긴다. 처음 방문한 사용자는 각 서비스 기본값으로 시작한다. [웹의 저장](../game-map/src/shared/storage.js) · [무장고 저장](../game-map/src/battle/armory-storage.js) · [방문 통계 계약](../OPERATOR-SECURITY-CANON.md#방문-통계)
- 가져오기는 크기와 스키마를 대조해 현재 지도에 있는 ID만 적용한다. 가져오기 전 기록을 보존하고 진행이 이미 있으면 이용자가 기존과 가져올 기록을 구분해 선택한다. 전체 저장을 임시 위치에 쓴 뒤 한 번에 적용하고 같은 파일 재처리는 같은 결과를 내게 한다. 구판 브라우저·앱과 새 판의 상대방 저장 파일을 직접 열지 않는다. 기존 앱 ID를 쓰는 전투 앱은 자체 설치 기록을 이어 쓰며 새 탐색 앱으로는 설정만 위 방식으로 옮긴다. 데스크톱의 옛 ID에서 가져오는 기존 동작은 그대로 쓴다. [앱 설정과 저장 어댑터](../tauri/web/records.js) · [이전 앱 기록 가져오기](../tauri/src-tauri/src/progress.rs)

## 캐시와 오프라인

지도 제작에서 두 출력이 읽는 원본과 판본 목록 한 벌을 게시하고 HTML·청크·도시 목록이 같은 지도 판본을 읽게 한다. 새 HTML을 내보내기 전에 새 자산을 준비하고, 예전 탭과 앱이 요구하는 내용 해시 파일은 복귀 시험이 끝날 때까지 유지한다. HTML·진입 선언과 지도 목록은 기존 재검증 헤더를 따르고 해시가 붙은 정적 자료는 오래 저장한다. R2의 조회는 판본, 호스트별 정책을 더한 캐시 키와 `GET`·`HEAD`·조건부 요청·Range 동작을 맞춘다. HTML의 COOP 헤더와 이전 도시 파일로 돌아가는 경로도 보존한다. [워커와 정적 파일](../cloudflare/worker.mjs) · [캐시 헤더](../cloudflare/keep.mjs) · [지도 판본](../src/shared/server/map-store/) · [Cloudflare 캐시 키](https://developers.cloudflare.com/workers/cache/cache-keys/)

Tauri 번들은 서비스별 HTML·초기 지도·허용 자료만 묶고 오프라인 상태에서 묶인 도시와 기능을 연다. 현재 Tauri의 공개 자료 응답은 로컬 파일이며, 설치판에 운영자·개인 코스 API를 추가로 연결하려면 별도 제품 결정을 거친다. 웹과 Android TWA는 처음 설치가 웹 접속을 필요로 한다. 오프라인 저장이 필요하면 모드별 공개 자료만 서비스 워커의 해당 출처·범위에 저장한다. 저장된 지역과 판본을 표시하고, 없는 타일은 온라인 연결을 요청한다. 쿠키·개인 정보·사진·복구 토큰·쓰기 응답을 오프라인 캐시에 담지 않는다. 두 모드 캐시 키를 구분하고 구판 복귀 전 새 캐시 삭제·갱신을 검증한다. [Tauri 로컬 요청](../tauri/src-tauri/src/web.rs) · [TWA와 브라우저](https://developer.chrome.com/docs/android/trusted-web-activity) · [서비스 워커 등록 범위](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register)

## 설치판 ID와 판 번호

| 대상 | 현재와 제안 |
| --- | --- |
| 게임 앱 | 현재 `studio.sass.argos.seoulbreach`와 스토어 명칭을 보존한다. 검증판의 `.validation`은 운영판과 다른 서명·저장 공간을 유지한다. |
| 탐색 앱 | 이름은 LocationQuest를 권한다. 새 ID 후보는 `studio.sass.locationquest.explore`다. 출시 결정에서 ID·스토어 항목·서명·앱 링크 설정을 확정한다. 이전 게임 설치를 덮어쓰지 않으므로 두 앱을 함께 설치하고 예상한 앱에서만 해당 데이터와 권한을 사용한다. |
| iOS·iPadOS·macOS·Windows | 공용 Tauri를 한 벌 두고, 앱별 빌드 명세가 진입점·대상 파일·아이콘·ID·지원할 링크를 고른다. iOS는 현재 Xcode 연결 빌드를, 데스크톱은 기존 Tauri 패키징을 사용한다. |
| Android | 현재 Gradle의 `locationQuestOrigin`·`locationQuestApplicationId`를 앱별로 공급하는 TWA 안을 우선한다. 필요한 앱에서 묶음 오프라인 사용이 필수라면 TWA와 별도 Android 연결의 규모를 비교한다. |

현행은 [앱 이름](../scripts/app-name.mjs), [플랫폼 구조](../AGENTS.md#플랫폼-폴더), [iOS 패키징](../ios/README.md), [Tauri 사이트 패키징](../tauri/scripts/site.mjs), [Android Gradle](../android/app/build.gradle)에서 확인한다. 웹은 지금처럼 Git 릴리스 태그와 커밋·지도 판본을 배포 기록에 묶는다. 각 앱의 표시 버전과 iOS 빌드 번호·Android `versionCode`는 앱별로 관리하고 다음 제출 때 증가시킨다. 현행 [Tauri 버전 계산](../tauri/scripts/version.mjs)은 같은 웹 태그를 쓰므로, 둘로 나눌 때 앱 빌드 명세에 제품·플랫폼·표시 버전·빌드 번호·소스 커밋·지도 판본·지원 API 버전을 기록한다. 서버는 지원하는 가장 오래된 설치판과 새 판을 함께 시험한다. [Apple 앱 정보](https://developer.apple.com/help/app-store-connect/reference/app-information/app-information/) · [iOS 빌드 번호](https://developer.apple.com/documentation/bundleresources/information-property-list/cfbundleversion) · [Android 버전](https://developer.android.com/studio/publish/versioning)

### 배포물에 포함할 파일

아래 산출물 경로는 빌드 타입을 분리하기 위한 제안이다. 현행 `tauri/scripts/site.mjs`는 같은 지도 빌드와 시안을 함께 묶고, `game-map/vite.config.js`는 공개 폴더를 출력에 복사한다. 진입점을 나눈 다음 공개 폴더와 빌드 명세에서 모드에 배정한 파일만 복사하도록 바꾼다. 파일을 사후 삭제하는 대신 Vite 청크·워커·지도 자료의 허용 목록을 빌드 입력에 쓴다.

| 배포물 후보 | 포함 | 제외 |
| --- | --- | --- |
| `out/combined-web/` | 호환 기간에 쓰는 기존 HTML, 두 진입점, 공용 지도, 기존 주소가 쓰는 해시 파일 | 치트, 측정·편집 원본, 시크릿과 비공개 자료 |
| `out/explore-web/` | 첫 화면·둘러보기, 2D와 3D 지도, 공개 행사·관광코스·라이선스. 계정과 개인 코스는 기존 Next.js 경로로 연결 | 전투 오프닝·무기·적·음원·잔해, 워커의 서버 시크릿 |
| `out/battle-web/` | 첫 화면·작전 지도·전투 3D, 전투 오프닝과 전용 음원, 공용 지도 중 쓰는 자료 | 관광 2D·행사 HTML·개인 코스·계정·운영 도구, 독립 `/game-mode` 시안의 HTML |
| `out/explore-app/`, `out/battle-app/` | 서비스별 웹 파일과 앱의 고정 판본 지도, 라이선스, 아이콘, 허용된 로컬 응답. Tauri 패키저는 앱 ID·제품·지도 판본이 일치하는 폴더를 iOS와 데스크톱 서명 단계에 넘긴다. Android는 각 웹 호스트를 연 APK·AAB와 해당 서명 연결 파일을 낸다. | 서버 전용 Next.js 파일, 다른 모드의 전용 자료, 운영자·치트·시험 API. 현행처럼 Android TWA APK에 지도 타일을 묶지 않는다. |

배포마다 첫 화면 HTML, 청크·워커 실제 요청, 자료 판본 목록, 설치 크기와 해시 명세를 기록한다. 출력 위치와 `--built`의 재사용 키에 제품·플랫폼·지도 판본·체크아웃을 넣어 다른 앱의 빌드를 발견하면 중단한다. 치트와 정식 판의 파일 목록과 ID는 지금처럼 분리한다. [현재 Vite 꾸리기](../game-map/vite.config.js) · [Tauri 산출물 재사용 조건](../tauri/scripts/site.mjs) · [Android 후보](../ANDROID-DELIVERY-CANON.md#로컬-후보-빌드)

### 설치 상태별 링크와 저장

| 상태 | 여는 화면과 저장 결과 |
| --- | --- |
| 같은 ID를 업데이트 | 게임 앱은 기존 진행 폴더를 한 번 읽어 지원하는 스키마로 연다. 업데이트 중 중단되면 구판 저장을 유지하고 다음 시작에서 다시 시도한다. 앱 링크는 같은 첫 화면으로 열며, 업그레이드로 게임이 자동 시작하지 않는다. |
| 새 탐색 앱 첫 설치·두 앱 동시 설치 | 탐색 앱은 새 저장 공간에서 시작한다. 계정 기능을 제공하는 웹에서 같은 계정을 쓰면 개인 코스가 열린다. 두 앱 모두 설치되어도 `/explore/open`과 `/play/open`을 각각 한 앱만 처리한다. 설치하지 않은 쪽은 브라우저 첫 화면으로 간다. |
| 제거 후 재설치 | OS가 이전 파일을 내려준 경우만 스키마와 제품을 대조해 읽는다. 로컬 파일이 없으면 새 상태로 열고 앞서 내보낸 파일이 있으면 해당 제품에서 가져온다. 서버 개인 코스는 계정 소유권 확인 뒤 보인다. 미완료 쓰기나 전투 입장 통행증은 재설치에 이어지지 않는다. |
| 오프라인에 링크를 받음 | OS가 링크를 설치 앱으로 열면 묶음에 있는 첫 화면을 보여 준다. 목적지가 저장돼 있으면 첫 단추 뒤에 열고, 없는 자료는 접속 뒤 다시 받을 수 있게 목적지만 보관한다. Android TWA와 웹은 캐시에 있는 첫 화면·목적지만 같은 방식으로 연다. 첫 화면 자체가 캐시에 없으면 브라우저의 연결 오류가 나온다. 네트워크가 돌아와도 자동 투입하지 않는다. |

현행 설치판의 로컬 주소와 게임 진행 키는 [Tauri 진행 처리](../tauri/src-tauri/src/progress.rs), [앱용 요청](../tauri/src-tauri/src/web.rs)에서 확인한다. [Apple 연결 시험](https://developer.apple.com/documentation/technotes/tn3155-debugging-universal-links) · [Android 연결 시험](https://developer.android.com/training/app-links/verify-applinks)

## 이관·검증·복귀 순서

| 단계 | 후보를 내기 전에 확인할 결과 | 중단하거나 되돌릴 방법 |
| --- | --- | --- |
| 1. 모드 진입점과 파일 나누기 | 기존 주소와 단추를 둔 채 둘러보기·전투·통합판을 굽는다. import 그래프와 파일·요청 명세로 상대 모드 청크 0건을 확인한다. 공용 판본과 동작을 대조한다. | 결과가 다르면 통합판을 배포 대상으로 둔다. DB·도메인 변경이 없는 단계다. |
| 2. 같은 주소에서 후보 실행 | 서울·광주에서 직접 주소, 공유·뒤로·앞으로, 첫 단추, 나가기, 취소, 무장고, 새 작전과 이어서, 강제 종료 후 복구를 돈다. 같은 좌표의 보존·파괴, 같은 판본의 2D·3D, 오프라인·구판 갱신을 본다. | 자동 입장이나 타 모드 파괴·저장 노출을 한 번이라도 재현하면 후보를 중단한다. 통합판 파일과 헤더로 복귀한다. |
| 3. 새 호스트와 설치판을 별도 후보로 연결 | 기존·신규 호스트의 GET·HEAD·POST 계약, 정상·만료 세션과 Origin, 캐시 격리, 표준 앱 링크, 설치·업그레이드·웹 대체, 저장 복사와 재가져오기, 지표 식별 범위를 대조한다. 두 앱 설치·각 앱만 설치·미설치 상태를 실제 기기에서 시험한다. | 403·404 계약 이탈, 자산 누락, 앱 링크 충돌, 기록 손실·중복 쓰기, 지원 구판 장애가 발생하면 해당 호스트 또는 스토어 후보를 중단한다. 기존 운영 호스트와 앱 엔드포인트를 유지한다. |
| 4. 웹 주소 공개와 스토어 출시 | 후보를 먼저 올린 뒤 지도 판본·경로·API·복귀를 확인한다. 새 주소는 302부터 적용하고 기존 브라우저 저장 내보내기와 외부 MCP 연결을 계속 제공한다. 새 앱을 내려받은 경우에도 구판 호환 서버 계약을 제공한다. | 공개 주소·캐시 키를 기존 배포로 되돌리고 해당 Worker를 앞 버전으로 복귀한다. 스토어 배포를 멈추며 이미 설치된 판은 서버에서 지원하고 새 빌드 번호의 수정판으로 교체한다. |

### 구현 PR과 합격 조건

각 PR은 앞선 PR을 develop에 반영한 뒤 그 동작을 기준으로 만든다. 주소 전환과 스토어 공개는 구현 PR에서 분리한다.

| 순서 | 작업 파일과 범위 | 합격 조건 |
| --- | --- | --- |
| 1. 첫 화면과 두 모드 연결 | `main.js`, `boot.js`, `mapped/change-mode.js`, `shared/entry-pass.js`를 새 `entries/` 진입점에 연결한다. 통합판의 URL과 기존 빌드 명령은 유지한다. | 두 도시와 두 모드의 시작·종료·뒤로·앞으로 결과가 이전과 같다. 전투 중 오프닝·취소·이어하기와 일반 모드 복귀 검사가 통과한다. |
| 2. 공용 입구와 모드 배포물 | `mapped/index.js`와 플랫폼 계약을 만들고 Vite의 앱별 출력·청크·자산 명세를 낸다. | 각 산출물의 금지 import와 제외 자산이 0건이다. 같은 공용 지도 파일의 해시가 일치하며 기존 지도·치트 방어 검사와 첫 진입 성능 기준을 통과한다. |
| 3. 같은 출처의 공개 경로와 저장 이관 | `cloudflare/worker.mjs`, `src/shared/server/map-entry.mjs`, 사이트맵, 입장·공유와 게임 저장 가져오기를 연결한다. | 두 새 주소와 옛 주소에서 직접 입장 0건이다. 승인된 장소는 단추 뒤에 열리고 개인 코스는 소유자만 본다. 파일을 두 번 가져와도 결과가 같으며 통합판으로 되돌려 저장과 링크를 다시 연다. |
| 4. 앱별 패키징 | `scripts/app-name.mjs`, `tauri/scripts/site.mjs`, iOS·데스크톱 패키징과 Android Gradle에 제품 값을 넘긴다. | 모드별 산출물과 ID를 대조한다. 두 앱 설치, 같은 ID 업데이트, 제거 후 재설치, 오프라인과 구판 서버 지원을 대표 기기에서 통과한다. 앱 링크는 해당 제품에만 연결된다. |
| 5. 새 호스트와 서버 정책 | Cloudflare 후보에 호스트별 경로, 공개·비공개 API 허용과 캐시, 앱 연결 파일을 적용한다. 지표는 통계 전담의 식별 범위를 따른다. | 기존과 신규의 GET·HEAD·POST, 응답 헤더·캐시·OAuth·MCP, 식별 범위와 복귀를 시험한다. 공개 호스트나 스토어로 전환하려면 이 판의 구버전 호환 결과가 필요하다. |

현재 검증 명령을 후보에 사용한다. 이 문서 단계의 검사는 문서·링크·문장으로 한정한다.

| 대상 | 기존 명령과 대조 자료 |
| --- | --- |
| 문서 PR | `npm run check:docs`, `python3 verification/check_writing.py records/MODE-SERVICES-PROPOSAL-20261229.md`. [문서 검사](../verification/README.md#문서-변경-확인) |
| 웹과 지도 빌드 | `npm run check:fsd`, `npm run build:map`, `npm run build:game-mode`, `npm run build:cloudflare`. 로컬 후보에서 `npm run check:worker-routes -- http://127.0.0.1:43910`. [빌드와 검사 명령](../package.json) · [워커 로컬 확인](../INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커) |
| 기능 회귀와 실측 | 기존 [모드 진입 동작](../verification/mode-entry.mjs), [앱 복구](../verification/check-app-return.mjs), [입장 통제](../verification/check-entry-owner.mjs), [전투 복구 단위 검사](../game-map/src/battle-ruin-restore-session.test.js)를 두 주소와 통합판에 적용한다. iPhone·iPad·Galaxy는 40fps, macOS·Windows는 60fps 현행 하한과 지도 품질·성능 예산을 지킨다. [프레임 방어선](../design/RENDERING-STRATEGY-CANON.md#프레임-절대-방어선) |
| 패키징과 링크 | `node ios/scripts/build.mjs --app --for=simulator`, `node desktop/tauri/scripts/app.mjs cheat`, `gradle -p android :app:assembleDebug`는 현재 후보 생성 명령이다. 정식 빌드는 서비스별 서명과 ID로 패키징한 뒤 설치 링크와 로컬 데이터를 확인한다. [iOS 실행 절차](../ios/README.md) · [데스크톱 앱 대본](../desktop/tauri/scripts/app.mjs) · [Android 서명·링크 검사](../ANDROID-DELIVERY-CANON.md#서명과-도메인-대조) |

DB 변경이 필요한 단계에서는 구판과 신판이 함께 쓰는 추가형 스키마를 먼저 적용한다. 자료 복사는 재시도 가능한 작업으로 수행하고 읽기 전환 전 건수·소유권·대상 키를 대조한다. 구판이 읽는 필드 제거는 구판과 복구 기간이 끝난 뒤에만 한다. 전환 기록에는 각 호스트의 Worker 버전, 앱 빌드·커밋, 지도 판본, DB 마이그레이션 번호를 남긴다. 코드·주소·캐시 장애는 기존 라우팅 규칙과 `wrangler rollback`의 직전 버전 ID로 복귀한다. 이 경로를 유지하려면 같은 배포에서 Durable Object 클래스 마이그레이션이나 기존 R2 바인딩 삭제를 피한다. 두 버전이 요청할 정적 파일을 모두 유지해야 배포 중과 복귀 뒤에 이미 열린 페이지가 동작한다. Worker 복귀와 DB 복구는 별도 작업이다. DB 손상은 쓰기를 멈추고 Neon 복원 분기에서 영향과 전환 이후 쓰기를 대조한 뒤 대상만 복구한다. [현행 릴리스 대본](../.agents/team/release.sh) · [Cloudflare 버전 복귀](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/) · [Neon 복원](https://neon.com/docs/postgres/backup-restore/branch-restore)

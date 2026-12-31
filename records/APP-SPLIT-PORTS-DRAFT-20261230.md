# 서울 관광 앱과 전투 앱 분리 설계 초안

[기록](../CANONICAL.md#문서-등급) · 2026-12-30 · [LocationQuest PRD](../PRD.md) · [공용 지도와 두 모드](../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드) · [앱·웹 서비스 분리 제안](MODE-SERVICES-PROPOSAL-20261229.md)

iOS 안정화 뒤 서울 관광 앱은 2D·3D 둘러보기를, 전투 앱은 3D 작전과 전투를 연다. 두 앱은 같은 판본의 서울 지형·도로·건물 원본을 쓴다. 이번 준비는 정적 검사와 설계 초안에 한정한다. 현행 진입·제품 요구와 지도 경계를 다루는 PRD 및 웹 구조 정본은 그대로 적용한다.

## 앱이 주입하는 네 포트

각 앱의 시작 파일이 포트를 만들어 필요한 쪽에 전달한다. 지도와 모드는 전달받은 함수만 호출한다. 브라우저와 Tauri의 장치 연결은 각 앱의 어댑터가 맡는다.

| 포트 | 호출 계약 | 소유권과 실패 처리 |
| --- | --- | --- |
| `MapWorldPort` | `project(lon, lat) → [x, z]`, `heightAt(x, z) → number \| null`, `readTile(tileId, { signal }) → Promise<Tile \| null>` | 도시·구역·지도 판본이 정해진 포트 한 개를 지도가 내준다. 입력은 WGS84 경도·위도(도), 출력은 구역 좌표와 높이(미터)다. 타일은 읽기 전용 자료다. 미수록 자료는 `null`, 통신 실패나 취소는 오류로 돌려준다. 파괴와 전투 상태는 전투 세션이 보관한다. [좌표와 조각](../game-map/src/mapped/tile-index.js) |
| `AppStoragePort` | `getItem(key) → string \| null`, `setItem(key, value)`, `removeItem(key)` | 앱마다 허용 키를 고정한다. 관광 앱에는 지도 보기·언어·음량 등 설정을, 전투 앱에는 자체 설정과 진행 기록을 둔다. 저장과 삭제는 성공 응답을 받은 뒤 반환한다. 오류를 받은 전투 쪽은 다음 저장 시점에 재시도할 변경을 보관한다. [전투 저장 시점](../game-map/src/shared/storage.js) · [Tauri 파일 연결](../tauri/web/files.js) |
| `DisplayViewportPort` | `read() → { width, height, pixelRatio, safeInsets, turn }`, `toViewportPoint(clientX, clientY) → [x, y]`, `subscribe(listener) → unsubscribe` | 너비와 높이, 안전 여백, 입력 좌표는 화면 방향을 적용한 CSS 픽셀이다. `turn`은 0 또는 ±90도다. 연결부는 회전·크기 변경과 포인터 좌표 변환을 맡고 화면 종료 시 구독을 해제한다. 렌더러와 캔버스는 각 앱 화면이 소유한다. [현재 가로 화면과 입력 변환](../game-mode/src/landscape.js) |
| `AudioHostPort` | `unlock() → Promise<boolean>`, `play(cue, { bus, loop }) → { stop() }`, `setGain(bus, gain)`, `dispose()` | 열린 화면의 연결부가 첫 사용자 입력에서 오디오를 연다. 거부되면 `false`를 돌려주고 다음 입력에서 다시 시도한다. 앱은 자기 음원 목록의 ID와 버스만 전달한다. 음량은 0~1이다. 종료 시 재생과 구독을 정리한다. 탐색은 환경음, 전투는 효과음과 OST를 자기 목록에 등록한다. [오디오 수명](../game-mode/src/audio/context.js) · [음량](../game-mode/src/audio/mix.js) |

`mapped/explorer.js`와 `mapped/change-mode.js`가 가진 진입·복구·종료 동작을 앱별 시작 파일에 옮긴다. `battle/host.js`의 전역 `canvas`는 전투 화면 안에서만 쓰는 연결로 바꾼다. 전투 초기화 함수가 장면을 만드는 쪽에 캔버스를 넘기고, 화면이 닫힐 때 그 연결을 거둔다. 화면 크기 계산과 오디오 장치 관리는 두 앱이 쓰는 어댑터로 옮긴다. [모드 시작](https://github.com/gelb2/LocationQuest/blob/40cd8990d/game-map/src/mapped/explorer.js) · [모드 전환](https://github.com/gelb2/LocationQuest/blob/40cd8990d/game-map/src/mapped/change-mode.js) · [전투 캔버스](../game-map/src/battle/host.js) · [장면 연결](../game-map/src/battle/scene.js)

## iOS 안정화 뒤 Tauri 스테이징

1. Vite의 통합 진입점에서 관광용과 전투용 진입점을 나눈다. 각 진입점에서 닿는 청크·CSS·워커와 각 앱이 읽는 공개 자료만 Vite에 넣는다. `siteDirectory(root, kind, cheat)`는 `.local-data/tauri/site/<kind>/<release|validation>`을 돌려준다. `--built` 키에 `kind`, 치트 여부, 소스 커밋과 지도 판본을 넣는다. 제품 종류와 지도 판본이 맞는 스테이지를 플랫폼 패키저에 넘긴다. [현행 Vite 입력과 사전 로딩](../game-map/vite.config.js) · [웹 빌드 재사용](../tauri/scripts/site.mjs)
2. `files.mjs`의 `sources`와 `chosen`이 `kind`를 받게 한다. `assets`와 `cities/seoul` 폴더 전체 대신 아래 목록과 빌드 명세에 있는 개별 파일을 고른다. `stage.mjs`가 앱별 `answers`를 만들고 관광에서만 `seoulDirectory()`를 부른다. `place` 전에 `checkBundleManifest(kind, [...files.keys(), ...texts.keys()])`를 부른다. 위반이나 필수 파일 누락이 있으면 스테이징을 중단한다. 복사 뒤 `walk`로 실제 파일 이름을 다시 검사하고 `differences`로 누락과 내용 차이를 확인한다. 해시 이름의 청크에 들어간 모듈은 Vite의 청크별 모듈 목록으로 검사한다. [파일 선택과 복사](../tauri/scripts/files.mjs) · [스테이징](../tauri/scripts/stage.mjs) · [자치구 파일 생성](../scripts/seoul-directory.mjs) · [파일 목록 검사](../verification/check-app-isolation.mjs)

| 앱 | 스테이지에 넣을 파일 |
| --- | --- |
| 공용 | 앱별 `home.html`, `index.html`, `manifest.webmanifest`, `source.json`, 아이콘과 라이선스. 같은 판본의 서울 타일 폴더(`cities/seoul/`)에서 각 앱의 서울 타일 목록이 가리키는 자료와 3D 표면·광고를 복사한다. `api/building-edits.json`과 `api/unpublished.json`은 각 앱이 허용한 지도 API에 연결한다. |
| `tourism` | 서울 2D·3D 시작 청크와 워커, 2D 타일, 관광코스·장소·행사 자료, 환경음. `seoulDirectory()`가 내주는 `ko`, `en`, `ja`, `de`의 서울·자치구 HTML과 `seoul-events/` 파일, `source-reader/`, `api/visitor.json`을 넣는다. |
| `battle` | 3D 작전·전투 청크와 워커, `battle-prefetch.json`, 전투 자산, 전투 오디오(`audio/`)의 효과음·OST, `api/argos-copy.json`. 기존 광주 작전을 위해 지도 출력 루트의 `data`, `far`, `navigation`, `rings`, `tiles` 3D 작전 자료와 `api/building-edits-gwangju.json`을 고른다. `cheat-wall.js`는 전투 검증판에만 넣는다. 독립 전투 시안의 `game-mode/index.html`은 후보 목록에서 뺀다. |

3. Tauri 시작 코드가 빌드에서 확정한 제품 종류로 저장과 로컬 API를 연결한다. 전투 앱은 `studio.sass.argos.seoulbreach`와 기존 앱 데이터의 `progress/`를 계속 쓴다. `progress.rs`는 전투에서만 등록하고 `/__desktop/progress/{name}`의 `argos`, `armory`, `operation`, `story`, `journal`, `gauge`를 그대로 받는다. 원자적 교체, `.previous` 복구, 삭제 표식과 빈 데스크톱 폴더로의 기존 이관을 보존한다. 관광 앱은 별도 앱 ID의 WebView 저장에 자기 설정만 쓰고 진행 기록 주소는 404를 돌려준다. OS에서 넘겨준 앱 데이터 경로에만 접근한다. `web.rs`는 종류별 API 파일만 연결하며 자치구 원문 읽기는 관광에서만 등록한다. [Tauri 시작](../tauri/src-tauri/src/lib.rs) · [진행 기록과 복구](../tauri/src-tauri/src/progress.rs) · [로컬 주소](../tauri/src-tauri/src/web.rs) · [데스크톱 이관](../desktop/tauri/src/mod.rs)

소스 검사는 정적·동적 import, 재내보내기, 워커, 파일 패턴과 CSS `@import`를 읽는다. 워크스페이스 패키지 이름으로 가져오는 제품 파일도 모듈 경계와 순환 의존을 검사한다. 두 앱의 첫 실행에서는 실제 파일 요청을 대조한다. iOS에서는 기존 전투 앱 위에 업데이트해 `이어서`를 열고, 관광 앱을 같이 설치해 설정과 진행 기록이 분리됐는지 확인한다. [10개 모듈의 소유권과 기존 의존성 기록](TEN-MODULE-ARCHITECTURE-20261231.md) · [분리·복귀 절차](MODE-SERVICES-PROPOSAL-20261229.md#이관검증복귀-순서)

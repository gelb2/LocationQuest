# LocationQuest 할 일 목록
[안내](CANONICAL.md#문서-등급) · [PRD](PRD.md) · [작업 규칙](AGENTS.md)

2027년 1월 1일 `Seoul Atlas` · `Seoul Breach` iOS 1.0.72 심사 제출 및 웹 도메인 분리(`atlas.sass.studio` · `breach.sass.studio`) 이후 이어갈 후속 과제 목록이다. 기존 1,100개 실행 과제는 [실행 과제](AUDIT-BACKLOG.md)와 [추가 과제](AUDIT-EXPANSION.md)에 그대로 둔다.

> **브랜치·머지 원칙 (1항목 = 1브랜치 = 1PR)**: 아래 과제는 한 브랜치에 여러 항목을 몰아넣지 않는다. 반드시 `develop`에서 **기능·항목별로 독립 브랜치를 하나씩** 따서 단독 검증한 뒤 `develop`에 머지한다. 문제 발생 시 해당 항목만 즉시 되돌리기(롤백) 위함이다.

## 그래픽·3D 지도 수정

- [ ] **메인화면 건물 창문 불빛 깜박임(Z-fighting) 수정**
  - 현상: 메인화면 서울시청·덕수궁 3D 쿼터뷰 비행 중 일부 건물의 불 켜진 창문 영역이 깜박거린다.
  - 원인 후보: ① 맞붙은 건물 외벽의 공면 겹침, ② `game-map/src/world-real/factory/material-library.js`의 창 유리(`glassMaterial`)에 `polygonOffset` 없음 + `game-map/src/world-real/flyover.js` 카메라 깊이 범위(`near: 2`, `far: 24000`), ③ 원거리 1픽셀 미만 밝은 창문의 앨리어싱.
  - 할 일: `glassMaterial` `polygonOffset` 및 미세 법선 오프셋 적용, 메인화면 `flyover.js` `near`/`far` 범위 축소, 겹친 외벽·원거리 창문 반짝임 완화 후 실기기 확인.
- [ ] **붕괴 건물 잔존 메쉬 뼈대 및 돌연 소실 버그 수정**
  - 현상: 전투 중 붕괴된 건물이 메쉬 뼈대만 남아 있다가 사라지거나 갑자기 화면에서 사라진다.
  - 할 일: 건물 절단·잔해 전환과 `cut-batch`·`ruin` 수명 정리 경계를 추적해 뼈대 잔존과 갑작스러운 소실을 고친다.
- [ ] **정밀공습(AS-03) 전투기 비행 경로와 탄약 궤적 불일치 버그 수정**
  - 현상: 정밀공습 발동 시 등장하는 전투기(AS-03)의 비행 경로와 기총·로켓 탄약 이동·탄착 경로가 따로 논다.
  - 원인 확인: ① `game-map/src/battle/precision-flight.js`가 적 전투기의 높은 진입·급강하·상승 이탈 경로(`jetPath`·`jetPose`·`pulloutOver`)를 그대로 공용 주입받아 기본 카메라 밖으로 벗어나자, `game-map/src/battle/precision-pass.js`의 `flyby`가 전투기 본체와 발사 시작점(`muzzle`)만 카메라 앞 허공으로 축소·회전(`scale < 1`, `yaw`) 투영했다. 반면 `game-map/src/battle/precision-strike.js`의 탄착점(`spot`)과 피해 직선은 원래 지면 `line` 그대로 남아 기체 진행 방향과 탄약 궤적이 엇갈린다. ② `precision-strike.js`의 `track(item)`이 `open()` 이후 첫 발 전까지 `line.x`/`line.z`를 옮기고, `shoot()`에서 `from()` 계산 뒤에 `spot` 횡분산(`wide`)을 더해 예광탄 방향과 착탄 위치도 미세하게 어긋난다.
  - 설계 방향 (할 일): 적 전투기 공용 비행 경로 의존(`precision-flight.js` 외부 주입)과 `precision-pass.js`의 가짜 축소·회전 투영(`flyby`)을 걷어내고, **정밀공습(AS-03) 전용 저고도 직선 소사(CAS) 진입·강하·사격·급상승 이탈 경로**를 새로 작성한다. 기체가 실제 타격선(`line`) 바로 위를 진짜 3D 좌표로 저고도 통과하게 해 기체 비행 경로 = 기총·로켓 궤적 = 지면 탄착선을 100% 일치시키고, `shoot()`의 `wide` 적용 순서도 `from()` 앞으로 고친다.

## 서울·광주 3D 지도 정밀화 (명소 · 건물 · 도로/대교)

- [ ] **[P0] 미발행 전용 명소 모형 72개 발행 (전용 모형 135 → 207개)**
  - 현상: `game-map/src/world-real/factory/models/sights`와 `game-map/tools/factory/models/links`(`palace-next.json`·`large-next.json`·`modern-next.json`·`hotel4-next.json`, `sky-l65-mall`)에 이미 제작된 전용 명소 모형 72개가 `game-map/public/cities/seoul/buildings/models`로 발행되지 않아 일반 상자로 나온다(경복궁 6채, 덕수궁 5채, 국립한글박물관, 국립서울현충원 문·탑, 대법원·대검찰청, 대한민국역사박물관, 서울역사박물관, 이화여대 ECC, 서울대 정문·미술관, 서대문형무소 정문, 낙원상가, 세운전자상가, 환기미술관, 원각사지십층석탑 등).
  - 할 일: 72개 모형을 타일·퍼블릭 번들로 빌드·발행하고 누락된 랜드마크 링크를 검증한다.
- [ ] **[P0] 고가·램프 자기교차 꼬임 53곳 · 2m+ 폭 점프 143건 · 차로 내 교각 242개 수정**
  - 현상: 발행된 고가 517개 전수 점검 결과 ① `game-map/tools/geography/viaducts.py`의 비가중 접선과 마이터 클램프로 29개 구간 53개 사각형이 나비넥타이처럼 자기교차 꼬임을 일으키고(`game-map/src/world-real/viaducts.js`는 상판만 뒤집어 난간·거더가 상판을 관통), ② `join_sides()` 스냅 오류로 한 구간에서 폭이 2m 이상 급변하는 곳이 143건(5m 초과 25건, 최대 9m), ③ 도로 안에 서 있는 교각이 242개다.
  - 할 일: `viaducts.py`의 법선·마이터 계산과 `join_sides()` 폭 보간을 고쳐 자기교차 0건·급격한 폭 점프를 없애고, 교각 배치가 도로 침범을 피하도록 조정한다.
- [ ] **[P0] 지면 도로 2D 블러 뭉개짐 완화 및 차선·연석 코너 이음새 보강**
  - 현상: `game-map/src/world-real/street-plan.js`가 도로를 `1024px` 2D 캔버스(모바일 절반 해상도)에 그린 뒤 4방향 `±0.75px` 블러를 얹고 `game-map/src/world-real/terrain-shader.js`가 `smoothstep(0.5)`로 자르면서 모서리와 골목이 물결처럼 뭉개진다. 미등록 OSM 리본 98,437개가 측량 폴리곤 위에 `lighter`로 겹치고, `game-map/src/world-real/roads.js`(`paintLine`)와 `game-map/src/world-real/road-edges.js`(`kerbRing`)에는 마이터·베벨 코너 이음새가 없어 곡선마다 V자 틈과 뾰족한 돌기가 생긴다.
  - 할 일: 도로 마스크 블러·겹침 합성 기준을 정리하고 `roads.js`·`road-edges.js`에 코너 마이터·베벨 이음새를 넣는다.
- [ ] **[P1] 한강 주요 대교 ~26개 상부구조(아치·트러스·사장교·복층) 추가**
  - 현상: 이름 붙은 한강 교량 44개 중 실제 상부구조가 있는 다리는 월드컵대교(`game-map/src/world-real/han-bridges.json` 유일 항목)와 올림픽대교(`game-map/src/world-real/jamsil-landmarks.js`)뿐이며, 반포/잠수교(복층)·성수대교·성산대교·한강대교·서강대교·방화대교·동호대교·청담대교·한강철교 등 ~26개 이상이 0.82m 두께 평판 슬래브다.
  - 할 일: `han-bridges.json`과 교량 생성기에 대표 한강 대교의 아치·트러스·주탑·케이블·복층 상부구조를 단계적으로 추가한다.
- [ ] **[P1] 교량 접속부 톱니 성토 130곳 · 1.2m+ 단차 77곳 · 매몰 상판 · 보도육교 보완**
  - 현상: 좁은 성토(`banks`) 133곳 중 130곳이 1.5m 지형 격자에서 검은 톱니 삼각형을 만든다(`game-map/src/world-real/terrain-rims.js` 옹벽 사용은 1곳뿐). 교량 끝단 1.2m+ 단차 77곳, 지형에 묻힌 상판 35~42곳, 철도 상판 끝단 1.5m+ 단차 30곳, 건너뛴 보도육교 111/122곳이 남아 있다.
  - 할 일: `terrain-rims.js` 옹벽을 좁은 성토 전반으로 넓히고, 교량·철도 끝단 높이와 매몰 상판·주요 보도육교를 바로잡는다.
- [ ] **[P1] 원경 랜드마크 실루엣 보강**
  - 현상: `game-map/src/world-real/far-landmarks.js`에 3개(N서울타워, 롯데월드타워, 평지붕 박스형 63빌딩)만 들어 있다.
  - 할 일: 63빌딩의 상단 경사 실루엣을 고치고 파크원, IFC, 트레이드타워, 종로타워, 청량리 L65를 원경 목록에 추가한다.
- [ ] **[P1] 서울 건물 3D 정밀화 (발코니 · 검증 실패 25,839건 · 지붕·셋백)**
  - 현상: 팩토리 외벽은 713,044/729,029채(97.81%) 채워졌지만 ① 단일 돌출 박스만 써 셋백·포디움+타워 분할이 없고, ② `balcony: true` 아파트 64,728채가 `game-map/src/world-real/factory/facade-skin.js` 2D 평면 페인트에 그치며, ③ 평지붕이 84.8%이고 `game-map/src/world-real/factory/roof-shapes.js`의 `vault`·`mansard`·`sawtooth`는 서울 사용 0건, ④ 762타일에 `verify/` 실패 25,839건(`V0` 15,436 · `V8` 4,240 · `V5` 3,979 · `V3` 623)과 영등포(12.16%)·동작(9.40%) 흰 벽 날림이 남아 있다.
  - 할 일: `verify/` 상위 실패 타일과 흰 벽 날림을 먼저 정리하고, 주요 아파트 3D 발코니 슬래브·난간과 비평면 지붕·셋백 옵션을 단계적으로 도입한다.
- [ ] **[P2] 미탐색 34개 구역 명소 사진·외관 대조(Step 11) 및 광주 팩토리 건물 설정 확대**
  - 현상: 서울 명소 마스터 12,166건 중 링크된 5,038건의 4,897건이 범용 `landmark` 박스(4,866건 사진 미검증)이며, 40개 구역 중 34개 구역에 사진 폴더가 없고 `game-map/tools/factory/looks/run.mjs`(Step 11) 실행은 0/32건이다. `game-map/src/world-real/jongno/buildings.js`의 10/24채는 범용 `office()` 박스이고 이태원(`game-map/src/world-real/factory/models/hamilton-hotel.js` 1채)·삼각지/용산(전쟁기념관·용산역·리움 0채)·강남 미디어폴(0개)·KBS 본관 등 미링크 1,888건이 비어 있다. 경기도 광주(556타일, 67,307채)는 팩토리 건물 설정 0건(구 12색 팔레트 + 전용 모형 3채)이다.
  - 할 일: 주요 거점(용산·종로·여의도·강남·이태원) 명소 사진·전용 모형과 Step 11 외관 대조를 채우고, 경기도 광주 타일에 팩토리 건물 외벽 파이프라인을 확장한다.

## 화질 0% 개악 프레임 최적화 (Step 4 후속)

> 이미 머지 완료된 항목(`unit-draw-wrecks.js` `WEBGL_multi_draw`, `terrainSolid` no-discard 쌍, `flak.js` 군집 축약, `wall-far.js` 3단계 LOD, Step 4a~4h `idle.lists`·`row-uploads`)은 제외하고, `HEAD`에 아직 남고 **시각적 개악 0%**인 과제만 효과 순으로 정리한다.

- [ ] **[선행] Step 4g+4h 머지 후 실기기·시뮬레이터 기준 프레임 재측정**
  - 할 일: 1~8번 작업 착수 전 `ios/scripts/round.mjs`로 iPhone Air·시뮬레이터 기준 FPS와 패스별 GPU/CPU 시간표를 먼저 남긴다.
- [ ] **[TOP 1] `#2 film` 하늘 픽셀 SSAO 16탭 스킵 (`game-map/src/world-real/film.js`)**
  - 근거: `film` 패스 실측 `3.22~4.50ms`(예산 `1.9ms`). 저각 시점에서 화면의 30~50%가 하늘인데도 모든 하늘 픽셀에서 12탭 SSAO + 4탭 법선(깊이 16회 읽기 + `mat4` 곱셈)을 돈다.
  - 할 일: `depth >= 1.` 하늘 픽셀에서 SSAO·법선 샘플을 건너뛰고, 캐시된 조감 화면의 4탭 `air` 읽기도 건너뛴다.
- [ ] **[TOP 2] `#9 walls` 셰이더 3종 정리 (`game-map/src/world-real/factory/facade-skin.js`)**
  - 근거: 단일 패스 최대 GPU 비용(`6.73ms`, 예산 `3.2ms`).
  - 할 일: ① 0-diff 검증이 끝난 `game-map/src/cheat/gate/wall-pow.js`(`wall.pow`)를 정점 셰이더로 승격, ② 중복 `dFdx/dFdy` 7쌍 통합, ③ 유리·원거리·내부 픽셀에서 불필요한 `wallDetail` 5회 읽기를 `textureGrad` 가드로 차단한다.
- [ ] **[TOP 3] `#2 film` 블룸 `glow.mips` 3패스 + 1/4 해상도 사전 합성 (`game-map/src/world-real/film.js`)**
  - 근거: 매 프레임 1×1까지 전체 `generateMipmaps`를 돌고 풀해상도 16탭으로 합쳐 프레임당 1,150만~1,730만 텍스처 읽기를 소비한다.
  - 할 일: 명시적 3단계 다운샘플(`glow.mips`)과 1/4 해상도 사전 합성으로 풀해상도 샘플을 16탭 → 4탭으로 줄인다.
- [ ] **[TOP 4] 전투·오클루전 CPU 핫스팟 3종 절감 (`ruin-lay.js` · `occlusion-houses.js` · `unit-draw.js`)**
  - 근거: Mac M4 Pro CPU `16.6~21.8ms`, iPhone 메인 스레드 `20ms` 병목.
  - 할 일: ① `game-map/src/battle/ruin-lay.js`의 3틱마다 전체 타일·건물 전수 스캔(80만 회)을 활성 `laid` 집합(96개 이하) 순회 + 전차 이동 2m 미만 스킵으로 교체, ② `game-map/src/world-real/occlusion-houses.js`에 카메라 행렬·폐허 버전 캐시 추가, ③ `game-map/src/battle/unit-draw.js`에서 비어 있는 적 종류 루프를 건너뛴다.
- [ ] **[TOP 5] `#6 effects` 불투명 코어 깊이 선패스 및 스프라이트 무변경 업로드 스킵**
  - 근거: 예산 대비 최대 초과 패스(`5.11~6.50ms`, 예산 `2.2ms`).
  - 할 일: `game-map/src/cheat/gate/cloud-core.js`의 `cloud.core` 불투명 코어 깊이 선패스를 `game-map/src/battle/rods.js`로 승격하고, `game-map/src/battle/sprites.js`에 `game-map/src/battle/row-uploads.js`의 무변경 추적 업로드를 붙인다.
- [ ] **[TOP 6] `#1 shadow` 변경 시 갱신(`shadow.dirty`) 및 모달·일시정지 3D 재렌더 중단**
  - 근거: `shadow` `2.21ms`(예산 `0.6ms`), 메뉴 `44ms`·일시정지 `25.7ms` 동안 정적 팝업 뒤에서 3D 장면을 60Hz로 계속 그려 발열 쓰로틀링을 키운다.
  - 할 일: `game-map/src/battle/shadow.js`에 `shadow.dirty` 스킵을 승격하고, `game-map/src/world-real/map/frames.js`·`game-map/src/battle/index.js`에서 정적 일시정지·결과·지도 모달이 떠 있는 동안 3D 프레임 재렌더를 멈춘다.
- [ ] **[TOP 7] `#12 props` 조기 디더 폐기 및 박스 버퍼 더티 슬라이스 업로드**
  - 근거: 예산 대비 2위 초과 패스(`4.31ms`, 예산 `0.7ms`).
  - 할 일: `game-map/src/world-real/vegetation.js`에서 `handDither` 폐기(`discard`)를 4탭 `farPixel` 텍스처 조회보다 앞으로 옮기고, `game-map/src/world-real/detail-range/boxes.js`의 400KB 전체 복사 업로드를 변경 구간(더티 슬라이스)만 올리도록 바꾼다.
- [ ] **[TOP 8] 조감 정적 캐시 `Infinity` NaN 버그 1줄 수정 (`game-map/src/world-real/static-cache.js`)**
  - 근거: `game-map/src/world-real/sky.js` `SphereGeometry`의 `drawRange.count`가 `Infinity`여서 정적 캐시 적중률이 `0/11`로 떨어진다.
  - 할 일: `static-cache.js`에 `Number.isFinite` 가드 1줄을 추가해 조감 정적 캐시 적중을 `9/11` 수준으로 되돌린다.
- [ ] **[별도 검토] 미세 트레이드오프 최적화 3종 개별 검증**
  - 대상: `game-map/src/cheat/gate/edges-flat.js`(`edges.flat`), `game-map/src/cheat/gate/draw-first.js`(`draw.first` — `prepareForDisplay` 8.4ms 대기 은폐, 입력 지연 1프레임 증가), `game-map/src/cheat/gate/desk-span.js`(`desk.span` — Mac 1픽셀 미만 컬링).
  - 할 일: 0-diff TOP 8 완료 뒤 실기기·Mac에서 체감 화질·입력 지연을 따로 대조해 채택 여부를 정한다.

## 웹 도메인·보안 격리

- [ ] **`atlas.sass.studio` · `breach.sass.studio` 백오피스 경로 차단**
  - 현상: 두 공개 도메인에서 `/admin` 요청 시 `307` 로그인 리다이렉트가 응답한다.
  - 할 일: `cloudflare/worker.mjs`에서 두 단독 호스트의 `/admin`, `/api/admin/*`, `/login`, `/account` 경로를 `404`로 막고, 관리자 진입은 기존 통합 주소에서만 연다.
- [ ] **(선택) 별도 루트 도메인 분리**
  - 배경: `sass.studio` 본체(스튜디오 관리자)와 브라우저 `Same-Site` 경계(`eTLD+1`)를 완전히 떼려면 게임·지도 전용 루트 도메인을 따로 연결한다.
  - 할 일: 새 도메인 확보 시 `wrangler.jsonc`의 `routes`를 교체하고 재배포한다.

## 다국어·콘텐츠 보완 (v1.0.73+)

- [ ] **Seoul Atlas 미번역 공공 행사·명소 보완**
  - 현상: 번들 데이터 내 `events` 60/208건(예약 행사 등)과 `places` 약 275/1,129건이 `en`/`ja`/`de`에서 한국어 원문으로 남는다.
  - 할 일: 누락된 영·일·독 번역을 채우고 일본어·영어·독일어 전환 화면을 다시 확인한다.

## App Store 심사·출시 후속

- [ ] **`Seoul Atlas` (`6854855493`) · `Seoul Breach` (`6854855507`) 심사 결과 대응**
  - 현재 상태: 두 앱 모두 App Store `1.0.72` 및 TestFlight 외부 베타(`hiphopxy@naver.com`) `WAITING_FOR_REVIEW`, 수동 출시(`MANUAL`).
  - 할 일: Guideline 2.1 실기기 영상 요청이 오면 TestFlight 정식 빌드(이름에 `Dev` 없음)로 30~60초 녹화해 Resolution Center에 첨부한다. 승인 후 출시 시점·가격 확정, 필요 시 마케팅 URL을 `atlas.sass.studio` · `breach.sass.studio`로 연결한다. `Seoul Breach` 한국(`KOR`) 배포를 원하면 게임물관리위원회(GRAC) 등급 분류 여부를 검토한다.

## 엔진·WebGPU 후속 검토 (보류)

- [ ] **WebGPU 0단계 — 실기기 `tauri://localhost` 가용성 확인**
  - 근거: [WebGPU 추가·모듈화·폴백 심층진단](records/WEBGPU-MIGRATION-DIAGNOSIS-20270101.md) 기준 전면 이관(예상 122시간+)은 현재 보류.
  - 할 일: 실기기 iPhone Air·iPad의 `Seoul Breach Dev`에서 `isSecureContext`, `navigator.gpu`, `requestAdapter()`가 `true`인지 먼저 확인한다. `false`면 iOS 앱 WebGPU 논의는 종료하고, `true`일 때만 단일 장면 스파이크를 검토한다.
- [ ] **WebGL2/WebGPU 공용 셰이더 안전성 정화 (선행 저비용 작업)**
  - 할 일: 10파일 18곳의 역방향 `smoothstep(a > b)` 정리, `game-map/src/world-real/water-shader.js`의 0-길이 거품 슬롯 가드, `game-map/src/battle/scene.js`의 `scene.fog` 객체 정리.

## 온라인·운영 확장 (v2 이후 선택)

- [ ] **관리자 서버·FCM 푸시 연동 여부 결정**
  - 현재 v1.0은 계정·광고·추적 없는 완전 오프라인 단독 앱으로 심사 제출됨. v2에서 공지·푸시·원격 데이터 갱신이 필요하면 `DuskSortie` 패턴을 참고해 별도 설계한다.

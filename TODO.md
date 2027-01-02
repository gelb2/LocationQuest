# LocationQuest 할 일 목록
[안내](CANONICAL.md#문서-등급) · [PRD](PRD.md) · [작업 규칙](AGENTS.md)

2027년 1월 1일 `Seoul Atlas` · `Seoul Breach` iOS 1.0.72 심사 제출 및 웹 도메인 분리(`atlas.sass.studio` · `breach.sass.studio`) 이후 이어갈 후속 과제 목록이다. 기존 1,100개 실행 과제는 [실행 과제](AUDIT-BACKLOG.md)와 [추가 과제](AUDIT-EXPANSION.md)에 그대로 둔다.

> **브랜치·머지 원칙 (1항목 = 1브랜치 = 1PR)**: 아래 과제는 한 브랜치에 여러 항목을 몰아넣지 않는다. 반드시 `develop`에서 **기능·항목별로 독립 브랜치를 하나씩** 따서 단독 검증한 뒤 `develop`에 머지한다. 문제 발생 시 해당 항목만 즉시 되돌리기(롤백) 위함이다.

## 그래픽·3D 지도 수정

- [x] **메인화면 건물 창문 불빛 깜박임(Z-fighting) 수정**
  - 현상: 메인화면 서울시청·덕수궁 3D 쿼터뷰 비행 중 일부 건물의 불 켜진 창문 영역이 깜박거린다.
  - 원인 후보: ① 맞붙은 건물 외벽의 공면 겹침, ② `game-map/src/world-real/factory/material-library.js`의 창 유리(`glassMaterial`)에 `polygonOffset` 없음 + `game-map/src/world-real/flyover.js` 카메라 깊이 범위(`near: 2`, `far: 24000`), ③ 원거리 1픽셀 미만 밝은 창문의 앨리어싱.
  - 할 일: `glassMaterial` `polygonOffset` 및 미세 법선 오프셋 적용, 메인화면 `flyover.js` `near`/`far` 범위 축소, 겹친 외벽·원거리 창문 반짝임 완화 후 실기기 확인.
  - 처리(2027-01-03): `flyover.js` 카메라 깊이 범위를 고도 연동 `near: 2~40m`·`far: 9500m`로 축소해 850m 거리 깊이 한 칸을 `21.5mm → 1.3mm`(커튼월 유리 간격 20mm 미만)로 개선하고, `wall-far.js` 원거리 창문 불빛에 `fwidth` 평균 감쇠를 적용했으며 `glassMaterial`에 `polygonOffset`을 추가했다(`design/RENDERING-STRATEGY-CANON.md`·`mode-entry.test.js`·`scene-tour.test.js`·`wall-cards.test.js`·`verification/glsl/night-windows.test.mjs` 반영, Opus 5.6 승인, `check:hotpaths`·`check:fsd`·`check:draw-rules`·`check:frustum`·`check:docs` 통과; 실기기 iPhone/Mac GPU 첫 화면 육안·벽 2.7ms 예산 확인은 다음 실기기 검증 시 확인).
- [x] **붕괴 건물 잔존 메쉬 뼈대 및 돌연 소실 버그 수정**
  - 현상: 전투 중 붕괴된 건물이 메쉬 뼈대만 남아 있다가 사라지거나 갑자기 화면에서 사라진다.
  - 할 일: 건물 절단·잔해 전환과 `cut-batch`·`ruin` 수명 정리 경계를 추적해 뼈대 잔존과 갑작스러운 소실을 고친다.
  - 처리(2027-01-02): 절단 칸 부분 회수(`evict`) 시 건물 단위 통째 치우기, 터치 외벽/잔해 벽 칸 확충(외벽 300×42·900×6·4,200×8 / 잔해 벽 터치 144→288·데스크톱 384→448), 단면 무한 점유 상한, 붕괴 후 늦게 도착하는 창틀·실외기(`putProps`) 즉시 제거, `ruin-lay.js` 벽+뼈대 원자적 배치·회수(`regrow(b, false)` 제거 및 `reclaim` 깜박임 차단), `b.special` 대형 모형 누락 방지까지 일괄 수정했다(Opus 5.6 35시나리오×100채 연속 붕괴 실측 뼈대 단독 0건·깜박임 0건·1,803/1,804 통과·`check:hotpaths`·`check:fsd`·`check:draw-rules`·`check:frustum`·`check:docs` 통과).
- [x] **정밀공습(AS-03) 전투기 비행 경로와 탄약 궤적 불일치 버그 수정**
  - 현상: 정밀공습 발동 시 등장하는 전투기(AS-03)의 비행 경로와 기총·로켓 탄약 이동·탄착 경로가 따로 논다.
  - 원인 확인: ① `game-map/src/battle/precision-flight.js`가 적 전투기의 높은 진입·급강하·상승 이탈 경로(`jetPath`·`jetPose`·`pulloutOver`)를 그대로 공용 주입받아 기본 카메라 밖으로 벗어나자, 구 `precision-pass.js`의 `flyby`가 전투기 본체와 발사 시작점(`muzzle`)만 카메라 앞 허공으로 축소·회전(`scale < 1`, `yaw`) 투영했다. 반면 `game-map/src/battle/precision-strike.js`의 탄착점(`spot`)과 피해 직선은 원래 지면 `line` 그대로 남아 기체 진행 방향과 탄약 궤적이 엇갈린다. ② `precision-strike.js`의 `track(item)`이 `open()` 이후 첫 발 전까지 `line.x`/`line.z`를 옮기고, `shoot()`에서 `from()` 계산 뒤에 `spot` 횡분산(`wide`)을 더해 예광탄 방향과 착탄 위치도 미세하게 어긋난다.
  - 설계 방향 (할 일): 적 전투기 공용 비행 경로 의존(`precision-flight.js` 외부 주입)과 구 `precision-pass.js`의 가짜 축소·회전 투영(`flyby`)을 걷어내고, **정밀공습(AS-03) 전용 저고도 직선 소사(CAS) 진입·강하·사격·급상승 이탈 경로**를 새로 작성한다. 기체가 실제 타격선(`line`) 바로 위를 진짜 3D 좌표로 저고도 통과하게 해 기체 비행 경로 = 기총·로켓 궤적 = 지면 탄착선을 100% 일치시키고, `shoot()`의 `wide` 적용 순서도 `from()` 앞으로 고친다.
  - 처리(2027-01-03): 적 전투기 경로 공용 주입(`flight-profile.js`)과 가짜 축소·회전 투영(`precision-pass.js`)을 삭제하고, `precision-flight.js`에 전용 저고도 직선 소사(CAS) 경로(강하→14m 저공 통과→급상승)를 구현해 실제 3D 좌표로 타격선 바로 위를 비행하도록 교체했다. `precision-strike.js`의 `wide` 적용 순서를 `from()` 앞으로 고치고 첫 발 후 부동소수점 선 이동 오차를 제거했다(`battle-precision-flight.test.js` 8방향 1e-6m 일치 검증·`BATTLE-CANON.md`·Opus 5.6 비행 검증 통과·`check:hotpaths`·`check:fsd`·`check:draw-rules`·`check:frustum`·`check:docs` 통과).

## 전투·게임모드 버그 및 미완성 수정

- [x] **[P0] 운영 빌드 `L` 키 개발자 시험실 차단 및 `E`/`K` 파밍·rAF 누수 제거**
  - 현상: `game-map/src/battle/index.js`가 `game-mode/src/ui/lab.js`를 운영 빌드에 무조건 불러와, 전투 중 `L` → `E`/`K`(`game-mode/src/enemies/combat.js` `clearAllEnemies()`가 `damageEnemy(e, 9999)` 호출)로 영구 무장고 잔해와 전략 타격 게이지를 무한 획득할 수 있다. `lab.js`의 `requestAnimationFrame` 루프도 전투 종료 뒤 영구 잔존한다.
  - 할 일: `lab.js` 로딩을 치트 빌드 전용(`__LQ_CHEAT__`)으로 격리하고, `clearAllEnemies()`에서 잔해·게이지 적립을 빼며 종료 시 rAF를 취소한다.
  - 처리(2027-01-02): 지도 전투의 시험실은 치트 빌드에만 넣었고, 지운 적은 적립에서 뺐으며, 창을 닫거나 전투를 나가면 프레임 반복이 멈춘다. `/game-mode/` 페이지의 시험실은 남겼다(세션 판단: 그 페이지에는 잔해와 게이지가 없다). PRD에는 시험실 항목이 없어 고치지 않았다.
- [x] **[P0] 운영 빌드 `?debug` → `window.__battle` 노출 차단 및 검사 보강**
  - 현상: `game-map/src/battle/index.js`가 `__LQ_CHEAT__` 가드 없이 `?debug`로 `window.__battle`(내부 객체 30+개·시간배속·카메라 조작)을 운영판에 열며, `verification/cheat/cheat-free.mjs` 정규식에 `__battle`이 빠져 검사가 0건 통과한다.
  - 할 일: `debug`/`window.__battle` 분기를 `__LQ_CHEAT__` 전용으로 옮기고 `cheat-free.mjs` 탐지 정규식에 `__battle`을 추가한다.
  - 처리(2027-01-02): 손잡이는 치트 빌드의 `cheat/inspect.js` 에서만 걸고, 산출물 검사에 `__battle` 표식을 넣었다. `__battle` 을 읽는 node 조립과 도구는 치트 빌드를 쓴다. PRD에는 `__battle` 항목이 없어 고치지 않았다.
- [x] **[P1] 데스크톱 샌드박스 대본을 `__battle` 없이 다시 작성**
  - 현상: `desktop/tauri/probe/common.js`, `sandbox.js` 가 `__battle` 을 읽는데 샌드박스 대본은 측정판에서만 돌고 측정판에는 `__battle` 이 없다. 치트판은 웹 저장소를 써서 `/__desktop/progress` 저장 검사를 대신하지 못한다.
  - 할 일: 두 대본의 전투 판정을 화면과 저장 결과로 바꾼다.
  - 처리(2027-01-03): `desktop/tauri/probe/common.js`·`sandbox.js`에서 `__battle` 참조를 전면 제거하고, `투입` 후 새 `battle.html` 웹뷰 창 전환을 따라가 `#battle-hud`·`#battle-destination` 변화·`#gl` WebGL2 프레임·`probe.errors` 및 일시정지 후 `/__desktop/progress/`(`operation`·`argos`·`story`, `driven > from`) 저장 결과로 판정하도록 재작성했다(`play.mjs`·`entry.mjs`·`sandbox.mjs`·`frames.js`·`sandbox-probe.test.mjs` 등 36/36·`check:hotpaths`·`check:fsd`·`check:docs` 통과, Opus 5.6 승인; 실측정판 `app.mjs measure --sandbox` → `play.mjs app sandbox` 실실행은 앱 창 띄움 검증 시 확인).
- [x] **[P0] 고속 투사체·폭탄 단일 점 판정 터널링 수정**
  - 현상: `game-mode/src/effects/shot-hit.js`와 `game-mode/src/enemies/jets.js`가 이전 위치→새 위치 선분 대신 단일 점만 검사해, 120~200 m/s 신규 부포(`losat`, `cram`, `kashtan`, `flak20`, `autocannon30`)와 폭탄이 프레임 드랍 시 최대 10m를 건너뛰며 벽·유닛을 관통한다.
  - 할 일: `shot-hit.js`와 `jets.js`에 이전 위치→새 위치 선분(swept segment) 충돌 판정을 넣는다.
  - 처리(2027-01-02): 탄과 폭탄이 한 걸음의 선분에서 가장 먼저 닿은 것(적·아군·벽·지면·독립 광고판)에 맞게 했다. [전투 정본](design/BATTLE-CANON.md#전투-효과음과-불길)에 규칙을 적었고 PRD 변경은 없다. [관통 검사](game-map/src/battle-swept-hit.test.js) 19건 통과. 적의 판정 여유 안에 붙은 벽·광고판 너머와 1.35m보다 얇은 지형 턱은 여전히 지나칠 수 있다.
- [x] **[P0] 무장고 신규 유료 부포 5종 건카메라 PIP 누락 수정 및 복수 장착 덮어쓰기 분리**
  - 현상: 같은 부포의 복수 슬롯 장착(예: 카쉬탄 2문) 사격 자체는 정상이나, `game-map/src/battle/gun-director.js`와 `game-map/src/battle/gun-camera/watch.js` 목록에 신규 부포 5종(`losat`, `mlrs`, `autocannon30`, `mortar120`, `flak20`)이 빠져 건카메라 중계가 0회다. 또한 `groundFire`가 무기 이름당 1칸만 써 같은 부포 2문이 동시에 쏠 때 중계 기록을 덮어쓴다.
  - 할 일: 신규 부포 5종을 `gun-director.js`·`gun-camera/watch.js`에 추가하고, 중계 키를 무기 종류가 아닌 슬롯·포탑 인스턴스 단위로 분리한다.
  - 처리(2027-01-02): `gun-director.js`에 5종 라벨·`airGuns`(`flak20`)를 추가하고, `watch.js`의 무기 ID별 `groundFire`/`tracking`을 포탑 인스턴스별 `mod.userData.filmed` 추적으로 분리했다(`secondary.js`·`assets.js`·`BATTLE-CANON.md`·`gun-camera/golden.txt`·`battle-gun-watch.test.js` 반영). PRD에는 건카메라 항목이 없어 고치지 않았다.
- [x] **[P0] 광주 전투 체크포인트·복구 단절 수정 및 서울 ARGOS 상태 오염 격리**
  - 현상: `game-map/src/battle/navigation-hud.js`가 서울(`argos`)에서만 `checkpoint`를 만들어 광주 전투는 15초 저장·백그라운드 복구가 전면 무작동한다. 반면 `game-map/src/battle/index.js`가 광주에서도 서울 ARGOS 뉴스·기억을 재생하고 서울 `localStorage`(`lq:argos`)를 덮어쓴다.
  - 할 일: 광주 전투에도 체크포인트 저장·복구를 연결하고, 광주 전투에서 서울 ARGOS 뉴스·기억 재생과 `lq:argos` 기록을 분리한다.
  - 처리(2027-01-02): `cityStorage`로 도시별 저장 키(`:gwangju` 및 Tauri 네이티브 파일 4종)를 분리하고, `navigation-hud.js`·`on-page/*`에 광주 체크포인트 저장·복구를 연결했으며, `argos/*`에서 서울 외 도시의 뉴스·단계 해설·이동 기억 재생을 차단했다(`battle-gwangju-recovery.test.js`·`edition.test.mjs`·`BATTLE-CANON.md` 반영).
- [x] **[P0] 무장고 3단계 순항미사일 3종(`tomahawk`, `locaas`, `harop`) 및 공통 비행 엔진 작성**
  - 현상: 전략 타격 `game-map/src/battle/salvo.js`만 들어 있고, `game-mode/src/weapons/catalog.js` 및 전투 코드에 순항미사일 공통 비행 엔진과 파생 3종(`tomahawk`, `locaas`, `harop`), 미디어룸 3단계 효과음 연동이 비어 있다.
  - 할 일: 공통 순항미사일 비행 엔진과 3종 파생 무기를 추가하고 무장고·효과음에 연결한다.
  - 처리(2027-01-02): 공통 비행 엔진(`game-mode/src/effects/cruise-flight.js`)·발사/파편(`weapons/cruise-fire.js`·`launch-parts.js`)·발사대/탄 모형(`tank/modules-cruise.js`·`modules-cruise-rounds.js`)·미디어룸 3단계 효과음 44파일(`sounds.json`·`audio/*`)·건카메라 사전 셰이더 워밍업(`gun-camera/warm.js`)·무장고 3종 카탈로그(`tomahawk`·`locaas`·`harop`, HAROP `falloffM: 9m`·위협 재조준/선회 복귀)를 구현·연동했다(`battle-cruise.test.js` 22/22·전체 관련 655/656·`check:blast`·`check:slots`·`check:cheat-free` 0/333·`arsenal` 3종 최장 프레임 **16.8ms**/33ms 초과 0장·`check:hotpaths`·`check:fsd`·`check:draw-rules`·`check:frustum`·`check:docs` 통과; `check:draw-scene`은 순항미사일 그림자 삼각형 0개·UUID 난수 이동과 바이트 동일 실증).
- [x] **[P1] 신의 지팡이(`game-map/src/battle/rods.js`) 2D 오격추 수정 및 육교 파괴 복원**
  - 현상: `rods.js`가 Y 고도·`visible` 없이 2D 수평 거리만 비교해 상공 항공기·이탈 대기(`visible=false`) 전투기까지 즉사시키며, 이미 한강 교량 보호용 `!b.lasting`이 있는데도 `!b.isDeck`을 함께 적어 육교·보행교까지 파괴되지 않게 막았다.
  - 할 일: 적 판정에 Y 고도·`visible` 조건을 넣고, 건물 목록에서 `!b.isDeck`만 제거해 한강 교량(`lasting: true`)은 그대로 보호하면서 육교·보행교만 정상 파괴되게 고친다.
  - 처리(2027-01-02): `rods.js`에 `!e.root.visible` 제외 및 공중 적 고도 상한(`rods.ceiling = 26m`, 세션 판단)을 넣고, 건물 필터에서 `!b.isDeck`만 제거해 한강 다리(`lasting: true`)는 보호하면서 육교·보행교 파괴를 복원했다(`battle-rods.test.js` 13/13·`BATTLE-CANON.md`·`check:hotpaths`·`check:fsd`·`check:docs` 통과).
- [x] **[P1] 정밀공습(AS-03) 기총 피해 0 · 로켓 강제 즉사 · 건물 파괴 누락 수정**
  - 현상: `game-map/src/battle/precision-strike.js`의 22발 기총은 파티클만 뿌리고 피해가 0이며, 8발 로켓은 고도·엄폐 검사 없이 `e.hp`로 지상 적을 강제 즉사시키고 건물 파괴 호출은 0건이다.
  - 할 일: 기총 탄착 피해와 로켓 고정 화력·고도/엄폐·건물 파괴 판정을 넣는다(위 AS-03 전용 비행 경로 수정과 연계).
  - 처리(2027-01-03): `precision-hit.js`를 도입해 22발 기총은 총구→탄착 스윕 레이(건물·상판·지면 차단) 기준 같은 층 적 12·차단 건물 18 고정 피해를 주고, 8발 로켓은 `e.hp` 강제 즉사를 제거해 고정 화력(적 최대 125/반경 8m, 건물 최대 160/반경 6m)·3D 거리 감쇠·`apartFloors` 층 분리·폭발 엄폐 검사·`damageBuilding` 파괴(`lasting` 한강 다리는 탄 차단·무피해)를 적용했으며, 고가 위 적의 탄착선 고도도 보정했다(`BATTLE-CANON.md`·114/114 테스트·Opus 5.6 승인·`check:hotpaths`·`check:fsd`·`check:draw-rules`·`check:frustum`·`check:docs` 통과; PRD 변경 없음).
- [x] **[P1] 순항미사일 살보(`game-map/src/battle/salvo.js`) `e.hp` 등분 조작 및 빌딩 관통 수정**
  - 현상: `salvo.js`가 고정 화력 대신 `e.hp / 남은 발수`로 피해를 조작하고, 표적 130m 앞 고도 `end.y + 18~28.5m` 빌딩 내부 허공에서 생성돼 건물을 관통한다.
  - 할 일: 고정 화력·사거리·건물 충돌 판정과 도심 밖 고고도 진입 경로로 바꾼다.
  - 처리(2027-01-02): `e.hp` 등분 피해 조작을 제거하고 발당 고정 피해 260·건물 피해 320·사거리 280m·표적 상공 150m/220m 개활지 진입(12방향 탐색) 및 1m 이하 스윕 건물/지형 충돌 판정(`field.obstacle`)과 화염/연기 접촉점 절단·재발사 시 화염 꽃잎 초기화로 고쳤다(`battle-salvo.test.js`·`glsl`·`draw-rules` 188/188·`check:hotpaths`·`check:fsd`·`check:draw-rules`·`check:frustum`·`check:docs` 통과; PRD 변경 없음).
- [x] **[P1] 미사일 포드 자동 사격의 주포 표적 종속 해제 (`game-map/src/battle/tally.js`)**
  - 현상: `tally.js`가 `late.mainTarget`이 있을 때만 포드를 자동 발사해, 주포 `지상` + 포드 `공중` ROE 조합이나 주포 사거리(148m) 밖 표적에서 포드가 발사되지 않는다.
  - 할 일: 포드가 자기 ROE·사거리·가림 판정으로 독립 표적을 골라 발사하도록 분리한다.
  - 처리(2027-01-02): `tally.js`의 `late.mainTarget` 조건을 제거하고, `guns.js`·`shot-flight.js`·`gun-camera/watch.js`에서 주포의 사거리/고각 해제(`suppressed`)에 묶여 있던 포드 표적 선택·유도·건카메라 제약을 모두 분리했다(`battle-helm`·`battle-rear-auto-fire`·`battle-gun-watch`·`BATTLE-CANON.md`·`check:hotpaths`·`check:fsd`·`check:docs` 통과).
- [x] **[P1] 다층 고가·교량 수직(`y`) 판정 분리**
  - 현상: `game-mode/src/world/buildings.js`(탱크-건물 충돌), `game-mode/src/enemies/crush.js`·`game-map/src/battle/drivers.js`(적·민간차 압사), `game-mode/src/effects/flames.js`(다리 아래 화염방사기 불발), `game-mode/src/enemies/jets.js`(옥상 폭탄 지상 타격)에서 Y 고도 비교가 빠져 층간 유령 충돌·압사·폭발이 생긴다.
  - 할 일: 5곳 모두 수직(`y`) 겹침 범위를 검사해 다른 층 간섭을 막는다.
  - 처리(2027-01-02): 공용 `game-mode/src/enemies/floors.js`(2.4m 층 분리·8.9m 전차 높이)를 추가해 5곳(`buildings.js`·`crush.js`·`drivers.js` 계열·`flames.js` `flameGroundY` 바닥 추적·`jets.js` 옥상/고층 벽면 수직 거리) 모두 수직 `y` 겹침 판정을 적용했다(`battle-floors.test.js`·`battle-swept-hit.test.js`·`battle-escort.test.js`·`battle-frame-order` 기존 골든 115/115·`check:hotpaths`·`check:fsd`·`check:draw-rules`·`check:docs` 통과; PRD 변경 없음).
- [x] **[P1] 터치 주포 홀드 연사력 ~40% 손실 수정 (`game-mode/src/input/touch.js`)**
  - 현상: `touch.js`가 760ms 고정 간격으로 폴링하는 반면 주포 재장전 주기는 916ms여서 매번 1틱이 씹히고 1,520ms마다 발사된다.
  - 할 일: 고정 `setInterval(760)` 대신 키보드 `Space` 홀드와 같은 매 프레임 재장전 완료 즉시 발사 방식으로 바꾼다.
  - 처리(2027-01-02): `touch.js`의 주포 `setInterval(760)` 폴링을 `heldTrigger(fireSalvo)` 매 프레임 재장전 확인(`stepMainTrigger`)으로 교체해 자동 사격과 동일한 ~916ms 연사 주기를 맞추고, `pointerup`/`pointercancel`/`lostpointercapture`/`blur`/일시정지·결산·전투 종료 시 `releaseMain()`으로 해제되게 했다(`battle-open/golden.txt`·`BATTLE-CANON.md`·테스트 75/75 및 `battle-order` 통과).
- [x] **[P1] 호위전차 추격 속도 2배 폭주(90.7 km/h) 및 초회 전투기 표적 데드코드 수정**
  - 현상: `game-mode/src/escort/move.js`의 `Math.max(3, 1.5 * top / own)` 호출로 추격 속도가 2배 폭주하고, `game-mode/src/escort/squad.js`가 신규 전투기의 `{ spawnPosition }`을 거부해 1회차 표적 분산이 돌지 않는다.
  - 할 일: `chasePace` 배율을 명세(1.5배)대로 고치고 `squad.target`이 `spawnPosition`을 읽도록 보완한다.
  - 처리(2027-01-02): `move.js`의 `chasePace(top, top)`(3배 폭주 90.7km/h)을 제거하고 `march.chase = 1.5`(12.6m/s, 45.4km/h)로 고쳤다. `squad.target` 초회 전투기 경로는 `game-mode/src/field/enemy-ports.js`가 이미 `{ spawnPosition }`을 `{ root: { position } }`으로 변환해 전달함을 확인해 회귀 테스트를 추가했다(`battle-escort.test.js` 68/68·`battle-escort/golden.txt`·`BATTLE-CANON.md`·`check:hotpaths`·`check:fsd`·`check:docs` 통과).
- [x] **[P2] 수명 만료 포탄 허공 폭발 차단 및 쿨다운 전투기 유령 표식 제거**
  - 현상: `game-mode/src/effects/shot-hit.js`·`game-mode/src/effects/update.js`가 `maxLife` 만료 탄약에도 `strikeWith`를 불러 허공 폭발·스플래시를 일으키고, `game-map/src/battle/contacts.js`가 이탈 대기(`visible=false`) 전투기를 14~18.5초간 미니맵·화살표에 계속 띄운다.
  - 할 일: 공중 시한신관 외 수명 만료 탄약은 폭발 없이 소멸시키고, `contacts.js`에서 `!enemy.root.visible`을 제외한다.
  - 처리(2027-01-03): `shot-hit.js`에서 비충돌 수명 만료 탄약은 `airburst` 태그 무기(`flak20`·`mlrs`)만 정상 공중폭발시키고 나머지 탄종은 피해·폭발·효과음 없이 풀로 반환하도록 수정했다(근접신관·마지막 걸음 직격은 유지). `contacts.js`에서 `!enemy.root.visible` 쿨다운 전투기를 화면 테두리 화살촉과 미니맵·큰 지도 표식에서 제외했다(`BATTLE-CANON.md`·관련 256/256 테스트·Opus 5.6 승인·`check:hotpaths`·`check:fsd`·`check:draw-rules`·`check:docs` 통과; PRD 변경 없음).
- [x] **[P2] 전투 오디오·연출 자잘한 버그 정리**
  - 현상: ① `game-mode/src/audio/polyphony.js`에서 전투 폭주 시 무전 시작음 45% 유실 및 호위전차 C-RAM/카쉬탄 시작음 누락, ② `game-mode/src/audio/library.js`에서 `MlrsShot` `voices` 미전달로 3발마다 끊김 + 미사용 `MlrsShot_v1~v4` 8파일 강제 프리로드, ③ `game-mode/src/effects/falling-wrecks.js` 격추 잔해 빌딩 상층부 충돌 시 지면 1프레임 텔레포트, ④ `game-map/src/battle/tally.js` 최초 교전 국가 코드 `enemy.country` 오타, ⑤ `game-mode/src/world/buildings.js` 시안 원형 붕괴 먼지 잔존.
  - 할 일: `signal` 예약 슬롯 분리, `_makeRoom` `voices` 전달 및 미사용 8파일 정리, 잔해 충돌 고도 유지, `owner?.country` 오타·원형 먼지를 고친다.
  - 처리(2027-01-03): ① `polyphony.js`·`library.js`에 무전(`radio` 2칸)·호위전차 시작/종료음(`allyCue` 4칸) 전용 예약 슬롯 6칸(`KEPT_SOURCES`)을 분리하고 `_weakest`에서 예약 슬롯 침범을 차단, ② `MlrsShot` 6보이스 전달 및 미사용 `MlrsShot_v1~v4` 8파일·`sounds.json` 항목 삭제, ③ `falling-wrecks.js`·`wrecks.js`에서 건물 상층부 충돌 시 충돌 고도 폭발·1채 붕괴 후 자연 낙하 유지(`battle-frame/golden.txt` 재기록), ④ `tally.js` `owner?.country` 수정, ⑤ 원형 붕괴 먼지는 `f98d37f31`에서 이미 제거됨을 확인하고 회귀 테스트를 추가했다(`BATTLE-CANON.md`·`game-mode/README.md`·589/589 테스트·Opus 5.6 승인·`check:hotpaths`·`check:fsd`·`check:draw-rules`·`check:frustum`·`check:docs`·`check:slots`·`check:blast` 통과).

## 서울·광주 3D 지도 정밀화 (명소 · 건물 · 도로/대교)

- [x] **[P0] 미발행 전용 명소 모형 72개 발행 (전용 모형 135 → 207개)**
  - 현상: `game-map/src/world-real/factory/models/sights`와 `game-map/tools/factory/models/links`(`palace-next.json`·`large-next.json`·`modern-next.json`·`hotel4-next.json`, `sky-l65-mall`)에 이미 제작된 전용 명소 모형 72개가 `game-map/public/cities/seoul/buildings/models`로 발행되지 않아 일반 상자로 나온다(경복궁 6채, 덕수궁 5채, 국립한글박물관, 국립서울현충원 문·탑, 대법원·대검찰청, 대한민국역사박물관, 서울역사박물관, 이화여대 ECC, 서울대 정문·미술관, 서대문형무소 정문, 낙원상가, 세운전자상가, 환기미술관, 원각사지십층석탑 등).
  - 할 일: 72개 모형을 타일·퍼블릭 번들로 빌드·발행하고 누락된 랜드마크 링크를 검증한다.
  - 처리(2027-01-02): 대기 목록 72개(`palace-next`·`large-next`·`modern-next`·`hotel4-next`)와 `sky-l65-mall`(총 73개)을 연결·발행해 실측 전용 모형을 141 → 214개로 갱신했다(`current.json` 판 127, 24개 타일, 원경 상자·벽 칸 수·광고 자리 재생성). 762타일·5,097모형 무결성, 24타일 2D/3D 자료 대조(`errors: {}`), 테스트 711/711·`check:fsd`·`check:draw-rules`·`check:docs` 통과(실화면 2D/3D 대조 및 사진 대조 합불 판정은 후속 확인 대상).
- [x] **[P0] 고가·램프 자기교차 꼬임 53곳 · 2m+ 폭 점프 143건 · 차로 내 교각 242개 수정**
  - 현상: 발행된 고가 517개 전수 점검 결과 ① `game-map/tools/geography/viaducts.py`의 비가중 접선과 마이터 클램프로 29개 구간 53개 사각형이 나비넥타이처럼 자기교차 꼬임을 일으키고(`game-map/src/world-real/viaducts.js`는 상판만 뒤집어 난간·거더가 상판을 관통), ② `join_sides()` 스냅 오류로 한 구간에서 폭이 2m 이상 급변하는 곳이 143건(5m 초과 25건, 최대 9m), ③ 도로 안에 서 있는 교각이 242개다.
  - 할 일: `viaducts.py`의 법선·마이터 계산과 `join_sides()` 폭 보간을 고쳐 자기교차 0건·급격한 폭 점프를 없애고, 교각 배치가 도로 침범을 피하도록 조정한다.
  - 처리(2027-01-02): `viaducts.py` 접선·마이터·급곡선 라운딩·`unfold()`·`taper()` 폭 보간으로 18,910개 사각형 전수 감사 기준 자기교차 **53 → 0건**, 2m+ 폭 점프 **143 → 0건**(최대 17.95m → 1.91m) 달성. `pier-spots.mjs`·`bridge-grade.js`·`viaduct-audit.mjs`에 3×3 인접 타일 차도 검사 및 문형 교각(187개) 배치를 적용해 주행 차로 내 교각 **137~139 → 1건**(차도 면 안 260 → 58건)으로 감축. 517개 고가 타일·파생 자료 재생성 및 테스트 4,452/4,453(기존 무관 실패 `battle-escort-shape` 1건 제외)·`check:fsd`·`check:draw-rules`·`check:hotpaths`·`check:docs` 통과.
- [x] **[P0] 지면 도로 2D 블러 뭉개짐 완화 및 차선·연석 코너 이음새 보강**
  - 현상: `game-map/src/world-real/street-plan.js`가 도로를 `1024px` 2D 캔버스(모바일 절반 해상도)에 그린 뒤 4방향 `±0.75px` 블러를 얹고 `game-map/src/world-real/terrain-shader.js`가 `smoothstep(0.5)`로 자르면서 모서리와 골목이 물결처럼 뭉개진다. 미등록 OSM 리본 98,437개가 측량 폴리곤 위에 `lighter`로 겹치고, `game-map/src/world-real/roads.js`(`paintLine`)와 `game-map/src/world-real/road-edges.js`(`kerbRing`)에는 마이터·베벨 코너 이음새가 없어 곡선마다 V자 틈과 뾰족한 돌기가 생긴다.
  - 할 일: 도로 마스크 블러·겹침 합성 기준을 정리하고 `roads.js`·`road-edges.js`에 코너 마이터·베벨 이음새를 넣는다.
  - 처리(2027-01-02): `street-plan.js`에서 미등록 OSM 리본을 측량 공백에만 합성하고 블러 폭을 `±0.5px`로 줄였으며(`terrain-shader.js` 경계 계수 `.45`), `corner-join.js`·`roads.js`·`road-edges.js`에 마이터·베벨 코너 이음새를 넣었다. 테스트 321건(`road-corners`·`street-plan-mask`·`glsl`·도로/타일) 및 `check:fsd`·`check:draw-rules`·`check:hotpaths`·`check:docs` 통과.
- [x] **[P1] 한강 주요 대교 ~26개 상부구조(아치·트러스·사장교·복층) 추가**
  - 현상: 이름 붙은 한강 교량 44개 중 실제 상부구조가 있는 다리는 월드컵대교(`game-map/src/world-real/han-bridges.json` 유일 항목)와 올림픽대교(`game-map/src/world-real/jamsil-landmarks.js`)뿐이며, 반포/잠수교(복층)·성수대교·성산대교·한강대교·서강대교·방화대교·동호대교·청담대교·한강철교 등 ~26개 이상이 0.82m 두께 평판 슬래브다.
  - 할 일: `han-bridges.json`과 교량 생성기에 대표 한강 대교의 아치·트러스·주탑·케이블·복층 상부구조를 단계적으로 추가한다.
  - 처리(2027-01-03): 실제 서울 타일 `withBridges` 좌표 기준으로 한강 주요 교량 25건(행주·방화·가양·성산·양화·서강·마포·한강대교 5련 아치·한강철교·반포/잠수교 복층·한남·동호·성수·영동·청담 복층·잠실·천호·구리암사·강동·고덕토평 등, 마곡철교·원효·광진은 상판 고도 선행 필요로 보류)의 아치·트러스·주탑·케이블·복층·거더 상부구조를 추가했다. 근경은 타일당 단일 병합 메시(`frustumCulled: true`, 최대 8,136삼각형)·전차 높이(8.9m) 고려 10m+ 여유·고덕토평 케이블 차로 이격 1.66m+, 원경(`far-han.js`)은 4km 12칸 컬링 분리 및 경량 LOD(32,344→6,044삼각형, 칸당 최대 1,440개), 2D(`furniture.js`)는 직각 실폭·교량 고유 색상을 적용했다(`verification/tile-world/recipe.txt` 갱신·`han-structures.test.js`·1,714+110 테스트·Opus 5.6 2차 승인·`check:hotpaths`·`check:fsd`·`check:draw-rules`·`check:frustum`·`check:docs` 통과; 2D/3D 실화면 대조·한강변 프레임 측정은 일괄 시각 검수 시 확인).
- [x] **[P1] 교량 접속부 톱니 성토 130곳 · 1.2m+ 단차 77곳 · 매몰 상판 · 보도육교 보완**
  - 현상: 좁은 성토(`banks`) 133곳 중 130곳이 1.5m 지형 격자에서 검은 톱니 삼각형을 만든다(`game-map/src/world-real/terrain-rims.js` 옹벽 사용은 1곳뿐). 교량 끝단 1.2m+ 단차 77곳, 지형에 묻힌 상판 35~42곳, 철도 상판 끝단 1.5m+ 단차 30곳, 건너뛴 보도육교 111/122곳이 남아 있다.
  - 할 일: `terrain-rims.js` 옹벽을 좁은 성토 전반으로 넓히고, 교량·철도 끝단 높이와 매몰 상판·주요 보도육교를 바로잡는다.
  - 처리(2027-01-03): 좁은 성토 전반에 `terrain-rims.js` 옹벽을 적용해 가파른 톱니 성토 삼각형을 `-94%`(`183,757 → 10,963`, 전체 지면 삼각형 `-58만`, 추가 드로우콜 `0`) 감축하고, 매몰 상판 파내기·보도육교(`11 → 20곳`)·선로 끝단 3곳(지축 `-19_-10` 4.6m·별내 `-2_-7` 3.8m·성수지선 `-6_0` 6.4m → 모두 1.5m 이하, 전체 5→2곳)·도로 끝단 단차 9곳(140→131곳, 마곡→신림 3.9m 턱 제거 포함, 신규 단차 0곳)을 바로잡았다(`TERRAIN-DATA-CANON`·`BATTLE-CANON` 국/영문 갱신, 관련 1,037/1,037·`wired-tests`·`check:hotpaths`·`check:fsd`·`check:draw-rules`·`check:frustum`·`check:docs` 통과, Opus 5.6 2차 승인; 잔여 강 위 철도 끝단 2곳 `-2_2`/`-2_3`·선로 미검출 2곳·도로 끝단 130곳 및 실화면 2D/3D 대조는 후속 보정/일괄 검수 대상).
- [x] **[P1] 원경 랜드마크 실루엣 보강**
  - 현상: `game-map/src/world-real/far-landmarks.js`에 3개(N서울타워, 롯데월드타워, 평지붕 박스형 63빌딩)만 들어 있다.
  - 할 일: 63빌딩의 상단 경사 실루엣을 고치고 파크원, IFC, 트레이드타워, 종로타워, 청량리 L65를 원경 목록에 추가한다.
  - 처리(2027-01-02): `game-map/src/world-real/far-towers.js`·`far-towers.json`·`build-far-towers.mjs`를 추가해 63빌딩(실제 건물·근경 모형·`LARGE-SIGHTS-CANON.md` 일치 하부 플레어+평지붕 실루엣)·파크원 2동·IFC 3동·트레이드타워·종로타워·청량리 SKY-L65 5동(총 13개 타워)을 단일 병합 메시(1,064삼각형·`frustumCulled: true`·`kinds.js` `farHouses` 등록)로 구현하고, 구 `han-63.json` 및 겹치는 원경 상자를 제거했다(`far-towers`+`far-shown` 45/45·`build-far-towers --check`·`check:draw-rules`·`check:frustum`·`check:hotpaths`·`check:fsd`·`check:docs` 통과; `check:draw-scene`은 Three.js UUID 16회 난수 차이로 기존 `HEAD` seed 변동과 동일하게 폰 전투 `68/65`·`82/80` 노출 — 타워 자체 드로우콜 0회 실증).
- [ ] **[P1] 서울 건물 3D 정밀화 (발코니 · 검증 실패 25,839건 · 지붕·셋백)**
  - 현상: 팩토리 외벽은 713,044/729,029채(97.81%) 채워졌지만 ① 단일 돌출 박스만 써 셋백·포디움+타워 분할이 없고, ② `balcony: true` 아파트 64,728채가 `game-map/src/world-real/factory/facade-skin.js` 2D 평면 페인트에 그치며, ③ 평지붕이 84.8%이고 `game-map/src/world-real/factory/roof-shapes.js`의 `vault`·`mansard`·`sawtooth`는 서울 사용 0건, ④ 762타일에 `verify/` 실패 25,839건(`V0` 15,436 · `V8` 4,240 · `V5` 3,979 · `V3` 623)과 영등포(12.16%)·동작(9.40%) 흰 벽 날림이 남아 있다.
  - 할 일: `verify/` 상위 실패 타일과 흰 벽 날림을 먼저 정리하고, 주요 아파트 3D 발코니 슬래브·난간과 비평면 지붕·셋백 옵션을 단계적으로 도입한다.
- [ ] **[P2] 미탐색 34개 구역 명소 사진·외관 대조(Step 11) 및 광주 팩토리 건물 설정 확대**
  - 현상: 서울 명소 마스터 12,166건 중 링크된 5,038건의 4,897건이 범용 `landmark` 박스(4,866건 사진 미검증)이며, 40개 구역 중 34개 구역에 사진 폴더가 없고 `game-map/tools/factory/looks/run.mjs`(Step 11) 실행은 0/32건이다. `game-map/src/world-real/jongno/buildings.js`의 10/24채는 범용 `office()` 박스이고 이태원(`game-map/src/world-real/factory/models/hamilton-hotel.js` 1채)·삼각지/용산(전쟁기념관·용산역·리움 0채)·강남 미디어폴(0개)·KBS 본관 등 미링크 1,888건이 비어 있다. 경기도 광주(556타일, 67,307채)는 팩토리 건물 설정 0건(구 12색 팔레트 + 전용 모형 3채)이다.
  - 할 일: 주요 거점(용산·종로·여의도·강남·이태원) 명소 사진·전용 모형과 Step 11 외관 대조를 채우고, 경기도 광주 타일에 팩토리 건물 외벽 파이프라인을 확장한다.
- [x] **[P0] 확보된 공공 데이터 오기·미반영 긴급 수정 (납작 고층 아파트 13채 · 골목 유령 건물 640채 · 성수 철거 스텁 5채)**
  - 현상: ① [납작 고층 건물 기록](records/SEOUL-FLAT-TOWERS-20261225.md)과 달리 17~28층 고층 아파트 13채(`사당남성역 두산위브 트레지움` 101~104동 2.8m, `남서울힐스테이트` 9개 동 2.9m — 4동은 새 타워와 중복 중첩)와 성수 철거 스텁 5채가 타일에 그대로 구워져 있다. ② [골목 폭 조사](records/RESEARCH-TARGET-ALLEY-WIDTH-20261226.md) 4단계(골목길 위 유령 건물 640채 제거)가 `game-map/tools/factory/run/on-road.json`에 반영되지 않았다.
  - 할 일: 납작 고층 아파트 13채(중복 제거 포함)·성수 스텁 5채를 바로잡고, 골목길 위 유령 건물 640채를 `on-road.json`으로 정리해 타일을 다시 굽는다.
  - 처리(2027-01-02): 납작 고층 아파트 0.08㎡ 잔존 마커 13채(`13→0`, 기존 타워에 이름 8건·준공연도 2건 이관)와 성수 철거 스텁 5채(`5→0`)를 제거했고, 602개 골목 유령 후보 전수 항공사진·1:5000 측량 대조 끝에 도로·횡단보도 유령 **504채를 제거**(실건물·시설물 98채 보존)해 163개 타일 및 파생 자료(원경 상자 705,435개·전투 길·코스·남산 안내도·광고 자리·벽 칸 수·`battle-open`)를 재생성했다(`map2d-parity --models` 163타일 오류 0건·전용 명소 링크 5,097개 무손실·`namsan-parks`/`facade-capacity` 13/13·`check:fsd`·`check:draw-rules`·`check:docs` 통과; 2D/3D 실화면 대조는 `[P0]` 일괄 스크린샷 검수에서 진행).
- [x] **[P1] 데이터·윤곽·사진 확보 완료 명소 추가 발행 및 오매칭 교정**
  - 현상: 일반 건물 자동 생성은 의도대로 동작 중이나, 이미 데이터가 모인 명소 중 ① `game-map/tools/factory/models/links/faith.json` 135채 중 79채가 전용 모형 없이 일반 상자로 발행, ② `game-map/tools/factory/models/foot` 209채 중 전쟁기념관(`war-memorial`)·봉은사·성공회 등 미발행 건 잔존, ③ `game-map/tools/factory/landmarks/photo-sources.jsonl`(310곳 2,677장)·`game-map/tools/factory/landmarks/photo-annotations.json`(103건) 대비 실제 사진 대조 통과는 38채뿐, ④ [명소 재연결 기록](records/LANDMARK-RELINK-20261220.md)에 `향군타워`→`행복한수약국`, `성신대경빌딩`→`롯데리아` 등 오매칭이 남았다.
  - 할 일: 확보된 윤곽·사진·종교 명소 모형을 우선 발행하고 오매칭된 명소 링크를 제자리로 고친다.
  - 처리(2027-01-03): 전수 대조 결과 기존 `models/json` 214개·`models/foot` 209개(전쟁기념관·봉은사·성공회 포함)는 이미 발행돼 있고 `faith.json` 79건은 교정된 공용 모형이며 `향군타워`·`성신대경빌딩`도 실제 면적·중심 일치 정매칭임을 확인했다. 미등록 호텔 전용 모형 7건(힐튼가든인 강남·머큐어 동대문·신라스테이 삼성/서초·오라카이 청계산·스카이파크 킹스타운·보코 강남)을 추가 발행해 전용 모형 `214 → 221개`·전체 발행 모형 `5,097 → 5,098개`로 갱신하고, 실제 오매칭 9건 이동·4건 연결 해제·오간판 정리를 반영했으며, 원경 상자·`facade-capacity.json`·광고 자리 및 `verification/map2d/compare.mjs` 미도색 횡단보도 대조를 정비했다(18개 변경 타일 2D/3D 패리티 오류 0건·공장 161/161·지도 1,119/1,119·`check:hotpaths`·`check:fsd`·`check:draw-rules`·`check:frustum`·`check:docs` 통과, Opus 5.6 문서 2건 보완 반영 완료).
- [ ] **[P2] 확보된 서울 4~14층 누락 신축 건물 ~7,200채 반영**
  - 현상: [신축 건물 조사](records/SEOUL-NEW-BUILDINGS-20261225.md)에서 확인한 4~14층 신축·증축 ~7,200채 중 15층 이상과 부속 동만 `game-map/tools/factory/run/new-buildings.json`에 들어가고 나머지가 빠졌다.
  - 할 일: 7~14층(~1,400채)부터 우선순위로 `new-buildings.json`에 넣고 타일을 갱신한다.

## 화질 0% 개악 프레임 최적화 (Step 4 후속)

> 이미 머지 완료된 항목(`unit-draw-wrecks.js` `WEBGL_multi_draw`, `terrainSolid` no-discard 쌍, `flak.js` 군집 축약, `wall-far.js` 3단계 LOD, Step 4a~4h `idle.lists`·`row-uploads`)은 제외하고, `HEAD`에 아직 남고 **시각적 개악 0%**인 과제만 효과 순으로 정리한다.

- [ ] **[선행] Step 4g+4h 머지 후 실기기·시뮬레이터 기준 프레임 재측정**
  - 할 일: 1~8번 작업 착수 전 `ios/scripts/round.mjs`로 iPhone Air·시뮬레이터 기준 FPS와 패스별 GPU/CPU 시간표를 먼저 남긴다.
- [x] **[P0] 200ms마다 미소비 배열에 쌓는 광고 GPU ID 패스 중단**
  - 근거: `game-map/src/world-real/map/picture.js`가 탐색·전투 내내 200ms마다 `game-map/src/ads/id-pass.js`의 반해상도 WebGL 오프스크린 렌더링·픽셀 읽기·최대 400회 DOM 히트 테스트를 돌려 `game-map/src/ads/exposure.js` 배열에 기록하지만, 저장소 어디에서도 이 배열을 읽지 않는다.
  - 할 일: 광고 노출 집계를 실제로 쓰기 전까지 `boards.measure()` 호출을 꺼 불필요한 GPU/CPU·DOM 부하를 즉시 없앤다.
  - 처리(2027-01-02): `game-map/src/world-real/map/picture.js`의 `boards.measure()` 호출을 제거하고 `map-page-order.test.js` 회귀 단언·`golden.txt`·`SKY-ADS-CANON.md`·`billboard-ad-poc/README.md`(영문 포함)를 갱신했다.
- [ ] **[TOP 1] `#2 film` 하늘 픽셀 SSAO 16탭 스킵 (`game-map/src/world-real/film.js`)**
  - 근거: `film` 패스 실측 `3.22~4.50ms`(예산 `1.9ms`). 저각 시점에서 화면의 30~50%가 하늘인데도 모든 하늘 픽셀에서 12탭 SSAO + 4탭 법선(깊이 16회 읽기 + `mat4` 곱셈)을 돈다.
  - 할 일: `depth >= 1.` 하늘 픽셀에서 SSAO·법선 샘플을 건너뛰고, 캐시된 조감 화면의 4탭 `air` 읽기도 건너뛴다.
- [ ] **[TOP 2] `#9 walls` 셰이더 3종 정리 (`game-map/src/world-real/factory/facade-skin.js`)**
  - 근거: 단일 패스 최대 GPU 비용(`6.73ms`, 예산 `3.2ms`).
  - 할 일: ① 0-diff 검증이 끝난 `game-map/src/cheat/gate/wall-pow.js`(`wall.pow`)를 정점 셰이더로 승격, ② 중복 `dFdx/dFdy` 7쌍 통합, ③ 유리·원거리·내부 픽셀에서 불필요한 `wallDetail` 5회 읽기를 `textureGrad` 가드로 차단한다.
- [ ] **[TOP 3] `#2 film` 블룸 `glow.mips` 3패스 + 1/4 해상도 사전 합성 (`game-map/src/world-real/film.js`)**
  - 근거: 매 프레임 1×1까지 전체 `generateMipmaps`를 돌고 풀해상도 16탭으로 합쳐 프레임당 1,150만~1,730만 텍스처 읽기를 소비한다.
  - 할 일: 명시적 3단계 다운샘플(`glow.mips`)과 1/4 해상도 사전 합성으로 풀해상도 샘플을 16탭 → 4탭으로 줄인다.
- [x] **[TOP 4] 전투·오클루전 CPU 핫스팟 3종 절감 (`ruin-lay.js` · `occlusion-houses.js` · `unit-draw.js`)**
  - 근거: Mac M4 Pro CPU `16.6~21.8ms`, iPhone 메인 스레드 `20ms` 병목.
  - 할 일: ① `game-map/src/battle/ruin-lay.js`의 3틱마다 전체 타일·건물 전수 스캔(80만 회)을 활성 `laid` 집합(96개 이하) 순회 + 전차 이동 2m 미만 스킵으로 교체, ② `game-map/src/world-real/occlusion-houses.js`에 카메라 행렬·폐허 버전 캐시 추가, ③ `game-map/src/battle/unit-draw.js`에서 비어 있는 적 종류 루프를 건너뛴다.
  - 처리(2027-01-03): ① `ruin-lay.js`를 활성 `laid` 집합 순회 + 회수 불가 증명 시에만 2m 스킵으로 교체해 실패 탐색 `88.3→0.39µs`(226배)·붕괴 폭주 건물당 `308→12.2µs`(25배) 단축(8시드 전수 스캔 대조 0불일치, 벽+뼈대 원자적 배치 유지), ② `occlusion-houses.js`에 카메라·폐허·타일 상태 캐시 추가(정지 카메라 `15.0→1.5µs`, 2타일 6,000프레임 퍼즈 0불일치), ③ `unit-draw.js`의 빈 적 종류 N→0 1회 초기화 후 스킵 적용(0종 `15.0→8.0µs`, 5종 `40.7→16.0µs`) 및 `verification/battle-cpu/hotspots.mjs`·한/영 정본 갱신(1,740/1,740·`wired-tests`·`check:hotpaths`·`check:fsd`·`check:draw-rules`·`check:frustum`·`check:docs` 통과, Opus 5.6 승인; 실기기 Instruments 표는 다음 기기 측정 시 확인).
- [ ] **[TOP 5] `#6 effects` 불투명 코어 깊이 선패스 및 스프라이트 무변경 업로드 스킵**
  - 근거: 예산 대비 최대 초과 패스(`5.11~6.50ms`, 예산 `2.2ms`).
  - 할 일: `game-map/src/cheat/gate/cloud-core.js`의 `cloud.core` 불투명 코어 깊이 선패스를 `game-map/src/battle/rods.js`로 승격하고, `game-map/src/battle/sprites.js`에 `game-map/src/battle/row-uploads.js`의 무변경 추적 업로드를 붙인다.
- [ ] **[TOP 6] `#1 shadow` 변경 시 갱신(`shadow.dirty`) 및 모달·일시정지 3D 재렌더 중단**
  - 근거: `shadow` `2.21ms`(예산 `0.6ms`), 메뉴 `44ms`·일시정지 `25.7ms` 동안 정적 팝업 뒤에서 3D 장면을 60Hz로 계속 그려 발열 쓰로틀링을 키운다.
  - 할 일: `game-map/src/battle/shadow.js`에 `shadow.dirty` 스킵을 승격하고, `game-map/src/world-real/map/frames.js`·`game-map/src/battle/index.js`에서 정적 일시정지·결과·지도 모달이 떠 있는 동안 3D 프레임 재렌더를 멈춘다.
- [ ] **[TOP 7] `#12 props` 조기 디더 폐기 및 박스 버퍼 더티 슬라이스 업로드**
  - 근거: 예산 대비 2위 초과 패스(`4.31ms`, 예산 `0.7ms`).
  - 할 일: `game-map/src/world-real/vegetation.js`에서 `handDither` 폐기(`discard`)를 4탭 `farPixel` 텍스처 조회보다 앞으로 옮기고, `game-map/src/world-real/detail-range/boxes.js`의 400KB 전체 복사 업로드를 변경 구간(더티 슬라이스)만 올리도록 바꾼다.
- [x] **[TOP 8] 조감 정적 캐시 `Infinity` NaN 버그 1줄 수정 (`game-map/src/world-real/static-cache.js`)**
  - 근거: `game-map/src/world-real/sky.js` `SphereGeometry`의 `drawRange.count`가 `Infinity`여서 정적 캐시 적중률이 `0/11`로 떨어진다.
  - 할 일: `static-cache.js`에 `Number.isFinite` 가드 1줄을 추가해 조감 정적 캐시 적중을 `9/11` 수준으로 되돌린다.
  - 처리(2027-01-03): `static-cache.js`에서 `drawRange.count`가 유한하지 않을 때 실제 인덱스/꼭짓점 수(`geometry.index?.count ?? geometry.attributes.position?.count ?? 0`)로 대체해 `Infinity % n → NaN` 오염과 `setDrawRange(0, 0)` 누락을 함께 막았고, 캐시 활성화 시 선택 장소 표지가 4초마다 끊기지 않도록 `beacon.js`에 `markMoving`을 추가했다(한·영 `RENDERING-STRATEGY-CANON`·`static-cache.test.js` 13/13·관련 102/102·`world-real` 2,520/2,520·Opus 5.6 승인·`check:hotpaths`·`check:fsd`·`check:draw-rules`·`check:frustum`·`check:docs` 통과; 실브라우저 적중률/프레임 측정은 별도 확인).
- [ ] **[별도 검토] 미세 트레이드오프 최적화 3종 개별 검증**
  - 대상: `game-map/src/cheat/gate/edges-flat.js`(`edges.flat`), `game-map/src/cheat/gate/draw-first.js`(`draw.first` — `prepareForDisplay` 8.4ms 대기 은폐, 입력 지연 1프레임 증가), `game-map/src/cheat/gate/desk-span.js`(`desk.span` — Mac 1픽셀 미만 컬링).
  - 할 일: 0-diff TOP 8 완료 뒤 실기기·Mac에서 체감 화질·입력 지연을 따로 대조해 채택 여부를 정한다.

## 웹 도메인·보안·법적 고지

- [x] **[P0] 개인정보처리방침(`src/app/privacy/page.tsx`) `Vercel Inc.` 법적 오기 교체**
  - 현상: 운영 인프라를 Cloudflare Workers·R2·Neon으로 옮겼는데도 `src/app/privacy/page.tsx`가 여전히 `Vercel Inc.`·`privacy@vercel.com`으로 표기한다(Cloudflare 언급 0건).
  - 할 일: `src/app/privacy/page.tsx`의 수탁자·국외 이전·보관 문구를 `Cloudflare, Inc.` 기준으로 바로잡는다.
  - 처리(2027-01-02): 화면·초안·정본 로그 행과 영문본의 업체를 Cloudflare, Inc.로, 접속 기록 보관을 최대 7일로 바꾸고 `verification/check-legal-pages.mjs`에 본문 확인을 더했다. PRD LQ-09에는 업체 이름이 없어 고치지 않았다.
- [x] **[P0] `atlas.sass.studio` · `breach.sass.studio` 백오피스 차단 및 단독 모드 우회 봉쇄**
  - 현상: 두 공개 도메인에서 `/admin` 요청 시 `307` 로그인 리다이렉트가 응답하며, `cloudflare/worker.mjs`가 `/game-map/battle.html`·`explore.html`만 막아 `/game-map/index.html?city=seoul&view=3d&battle=1`이나 `/game-mode`로 반대 모드가 열린다.
  - 할 일: `cloudflare/worker.mjs`에서 두 단독 호스트의 `/admin`, `/api/admin/*`, `/login`, `/account`를 `404`로 막고, `index.html?battle=1`·`/game-mode` 우회 경로도 차단한 뒤 실제 라우트 격리 테스트를 넣는다.
  - 처리(2027-01-02): 두 단독 도메인에서 관리·로그인·게임 모드 경로를 404로 닫고 반대 모드 화면과 atlas의 전투 질의는 `/`로 돌린다. `/game-mode/index.html`은 정적 파일이 워커보다 먼저 답해 `run_worker_first`에 넣었다. `cloudflare/standalone.test.mjs`를 더했고 정본 두 곳과 영문본에 적었다. PRD 검토 결과 고칠 내용은 없다. 운영 주소에는 다음 배포부터 적용된다.
- [x] **[P1] MCP 위치 키 필터(`src/features/quest-mcp/server/ai-usage.ts`) 우회 차단 및 자동 검사 추가**
  - 현상: `ai-usage.ts` 정규식이 완전 일치(`^...$`)만 걸러 `openai/userLocation`, `userLocation`, `geo`, `gps`가 DB에 그대로 저장되며 `/admin/ai-usage` 자동 검사가 0건이다.
  - 할 일: `openai/userLocation` 등 위치 관련 키를 전부 걸러내고 `/admin/ai-usage` 자동 검사를 추가한다.
  - 처리(2027-01-02): `ai-usage.ts`의 위치 키 필터를 NFKC 정규화·카멜/구분자 낱말 분리 기반으로 강화해 `openai/userLocation`·`userLocation`·`geo`·`gps`·`userLong`·`longlat` 등 우회 표기를 차단하고, `verification/web-instruments/admin-routes.test.mjs`에 위치 필터·`/admin/ai-usage` 권한/표시 자동 검사 5건을 추가했다(`USER-LLM-CANON.md` 영문 포함 반영).
- [x] **[P1] 폐기 TOTP 잔재 정리 및 `/api/failures`·레이트리밋 구멍 보강**
  - 현상: 폐기된 운영자 TOTP 라우트와 `db/runtime-grants.sql` 실행 권한이 살아 있고, `src/app/api/failures/route.ts`에 레이트리밋이 없으며 `src/shared/server/request-limit.ts`는 `x-forwarded-for` 부재 시 제한을 건너뛴다.
  - 할 일: 폐기 TOTP 라우트·권한을 정리하고 `/api/failures` 레이트리밋 및 XFF 누락 폴백 키를 넣는다.
  - 처리(2027-01-02): 폐기된 운영자 TOTP API 라우트 2개·`operator-code.ts`·서버 함수 2개·`db/runtime-grants.sql`의 4개 TOTP 실행 권한을 제거했고, `/api/failures`에 메모리 기반 시간당 3,000회 레이트리밋(`limitFailures`)과 `request-limit.ts`의 XFF 누락 시 공유 `unknown` 폴백 키(`callerNetwork`)를 추가했다(테스트 52/52·`check-private-build`·`check_runtime_roles`·`tsc`·`check:fsd`·`check:docs` 통과).
- [x] **[P1] iOS·Tauri 앱 아이콘 기반 파비콘 통일 및 영문 기본·4개 언어(`en`/`ko`/`ja`/`de`) OG 카드 적용**
  - 처리(2027-01-02): `Seoul Atlas`(iOS `AppIconAtlas`)·`Seoul Breach`/본 웹(`design/app-icon/master.png`) 공식 앱 아이콘 그대로 웹 파비콘(`/favicon.ico`·`/apple-touch-icon.png`·`/icons/atlas/*`·구역 안내 페이지 `districts/pages.mjs`)을 통일하고, 1200×630 OG 카드 12장(`{main,atlas,breach}-{en,ko,ja,de}.png`)을 생성해 Cloudflare Worker(`worker.mjs`·`wrangler.jsonc`)·Next.js(`layout.tsx`·`page.tsx`·`proxy.ts`)에 영문 기본 + `?lang=` + `Accept-Language` 폴백을 연결했다(`cloudflare/*.test.mjs` 28/28·`share-card.test.mjs` 5/5·`districts/pages.test.mjs` 5/5·`explore-page-order.test.js`·`app-icon`·`boot`·`late-requests`·`tsc`·`check:fsd`·`check:docs` 통과).
- [ ] **[P2] 2026-12-10 사진 기록·사진 검증 완전 제거 여부 확정 및 정리**
  - 현상: `LOCATIONQUEST_FULL_GAME=on` 토글 뒤로만 숨겨져 `PRD.md`·`DELIVERY-CHECKLIST-CMS.md`·`@vercel/blob`·`sharp`·`src/features/*-evidence`가 그대로 남아 있다.
  - 할 일: 완전 삭제 vs 보전 방침을 확정한 뒤 삭제 시 정본·코드·의존성을 일괄 정리한다.
- [ ] **(선택) 별도 루트 도메인 분리**
  - 배경: `sass.studio` 본체(스튜디오 관리자)와 브라우저 `Same-Site` 경계(`eTLD+1`)를 완전히 떼려면 게임·지도 전용 루트 도메인을 따로 연결한다.
  - 할 일: 새 도메인 확보 시 `wrangler.jsonc`의 `routes`를 교체하고 재배포한다.

## 탐색·동적 월드·다국어 보완 (v1.0.73+)

- [x] **[P0] Explore 지역 전환 시 도보 길안내 고장 수정 및 웹 `reader-directory.json` 404 해소**
  - 현상: `game-map/src/explore/walk/guide.js`의 `if (data.lite && !home) return;` 때문에 다른 구역으로 바꾸면 길안내가 침묵 중단된다. 또 `cloudflare/districts.mjs` 공개 허용 목록에 `/seoul-events/reader-directory.json`이 빠져 웹 Explore에서 404가 난다.
  - 할 일: 타일 전환 후에도 도보 길안내를 그리게 고치고(`63 m/min` 기준 통일), `cloudflare/districts.mjs`에 `reader-directory.json`·`reader-index.json`을 허용한다.
  - 처리(2027-01-02): 구역 전환 시 원점 오프셋(`shift`)을 보정해 lite 모드에서도 도보 길안내가 이어지도록 고치고 `63 m/min` 기준으로 통일했다(`guide.js`·`walking-route.js`·`explore/index.js`). `cloudflare/districts.mjs` 공개 허용 및 일일 발행(`reader-files.mjs`)에 `reader-directory.json`·`reader-index.json`을 추가하고 `walk-guide.test.js`·`districts.test.mjs`·정본 문서를 갱신했다(운영 반영은 다음 워커 배포 및 일일 발행 이후).
- [x] **[P1] Seoul Atlas 미번역 공공 행사·명소 및 Explore `"Seoul Bak"` 오역·UI 다국어 보완**
  - 현상: 번들 내 `events` 60/208건과 `places` 약 275/1,129건이 `en`/`ja`/`de`에서 한국어로 남고, `game-map/src/explore/index.js`의 `'서울 밖'`이 `"Seoul Bak"`/`"ソウル パク"`로 오역된다. `explore.html`·`course-editor.js` 등 `game-map` 일부 화면과 Next.js 비관리자 페이지, `en/` 문서 32편 누락·30편 구버전도 남아 있다.
  - 할 일: `"Seoul Bak"` 오역과 누락된 행사·명소·UI 번역을 채우고 영·일·독 전환 화면과 `en/` 핵심 문서를 맞춘다.
  - 처리(2027-01-03): `"Seoul Bak"`/`"ソウル パク"` 오역을 제거하고 회귀 테스트를 추가했다. `pull-seoul-directory.mjs`·`seoul-directory.mjs`·`guide-words.json`·`name-words.json`을 통해 208개 행사·1,129개 명소 및 목록 전용 항목의 `en`/`ja`/`de` 5개 필드(행사명·장소·명소명·영업시간·휴무일) 한국어 누출 **0건** 달성 및 번들 게이트(30종 차단 검증)를 강화했다. Next.js 서비스 화면 다국어와 영문 핵심 문서 8편 신규·22편 동기화·링크 44건 정비를 완료했다(`tsc --noEmit`·208+415 테스트·Opus 5.6 2차 승인·`check:fsd`·`check:hotpaths`·`check:docs` 통과; `/privacy`·`/location-terms`·관리자 `course-editor.js`·비핵심 `en/` 문서와 최신 `BATTLE-CANON.en.md` 증분 반영은 별도 후속).
- [x] **[P1] 동적 서울 월드 보강 (신호등 · 차량 겹침 · 환경음/태양 고도 · 계절/날씨 UI)**
  - 현상: ① `game-map/src/world-real/street-objects.js`가 신호등 적·녹색을 동시에 구워놓고 `game-map/src/world-real/traffic.js`가 신호를 무시하며 겹치면 `scale(0)`으로 증발한다. ② `game-map/src/sound/ambience-synth.js`·`game-map/src/mapped/day-time.js`가 경기 광주 좌표·구역에 고정돼 서울 한강변 물소리가 0이다. ③ 계절·날씨 UI 조작과 비·구름 효과가 없다.
  - 할 일: 신호등 상태 순환·차량 정지, 서울 위경도·한강 수변 환경음 분리, 계절·날씨 전환 UI를 단계적으로 붙인다.
  - 처리(2027-01-03): ① 공용 60초 신호 시계(`signal-clock.js`, 2D/3D 일치)·황색 렌즈·공유 `signalOn` 유니폼을 추가하고, `traffic-flow.js`에 동방향 타노선 추종·교차/자체교차 전용 구간(1.5m 정지 여유)·적신호 정지·50초 교착 해소를 적용해 `scale(0)` 증발을 제거했다(서울 차량 존재 496타일·14,737대 대상 3개 시작시각 12분 전수 시뮬레이션 겹침 0·신호위반 0·2분 정체 0·적신호 정지선 오제거 0, `drivers.js` `car.off` 제외). ② 서울·경기 광주 도시별 태양 고도와 한강/개울 수변 환경음을 분리했다. ③ 3D 탐색 장소 판에 4개 국어 계절·날씨 UI 버튼과 흐림/비 조명·안개·구름·젖은 길·빗소리를 연동했다(`PRD.md`·설계 정본 4종·1,194+399 테스트·Opus 5.6 3차 승인·`check:hotpaths`·`check:fsd`·`check:draw-rules`·`check:frustum`·`check:docs` 통과; 실기기 비 프레임 비용·화면 육안은 별도 확인).
- [x] **[P2] Explore 기능·콘텐츠 확장 (서울 21개 미개설 자치구 코스 · 광주 Explore · 지하철/유람선/분수)**
  - 현상: 서울 걷기 코스가 4개 구(11코스)뿐이고 광주 Explore는 코스·행사·버스·광고판이 0건이며 검색·즐겨찾기·오디오 가이드가 없다. 지상철 전동차·한강 유람선·광화문 `12·23분수`(`game-map/src/world-real/jongno/plaza.js`) 물줄기도 0이다.
  - 할 일: 우선순위가 높은 자치구 코스·검색·광주 Explore 연동과 동적 교통·수변 연출을 순차적으로 더한다.
  - 처리(2027-01-03): 서울 걷기 코스 3건(강서·강남·송파, 2출처 200m 이내 교차검증, `11→14코스`·7개 자치구)과 광주 코스 8건(`db/places` 연동)·4개 국어 검색·즐겨찾기(`explore-tongues` 통과)·동적 수변/교통 연출(광화문 12·23분수 버텍스 셰이더 물줄기 265줄·겨울 정지, 여의도~반포 한강 유람선 2척·교각 2m+ 이격, 지상철 15구간 전동차, 2D/3D 시계 동기화·움직임 줄이기 대응, 핫루프 할당 `0 B/프레임`·2~3µs·`markMoving` 200m+ 정적 캐시 대응·`detailLayer` 수면 반사 제외·전투 드로우콜 `+0`)을 구현했다(`PRD`·정본 6종 국/영문·`explore-page/golden.txt`·342/342·`tile-recipe`·`wired-tests`·`check:fsd`·`check:hotpaths`·`check:draw-rules`·`check:frustum`·`check:docs` 통과, Opus 5.6 3차 승인; 데이터 원천 부재로 남은 18개 자치구·광주 행사/버스/광고판·오디오 가이드 및 `check:draw-scene`/실화면 대조는 후속).

## 검증 게이트·저장소 위생·플랫폼 정비

- [x] **[P0] `.git/config` 가짜 `hooksPath` 복구 · `check:fsd` 및 `test-git-workflow.py` 실패 수정 · 잔여 워크트리 정리**
  - 현상: ① `.git/config`에 존재하지 않는 `hooksPath`가 남아 새 워크트리에서 Git 훅이 무력화된다. ② `npm run check:fsd`가 `game-map/src/world-real/tile-world.js` `buildTileWorld` 1,288줄(상한 1,286줄) 초과로 실패해 뒤따르는 5개 검사를 중단시킨다. ③ `verification/test-git-workflow.py`의 `FILES_TO_COPY`에 `src/shared/server/map-entry.mjs`가 빠져 `workflow:test`가 실패한다. ④ `release/v1.0.73-light` 잔여 워크트리(`lq-light`)가 로컬에 남아 있다.
  - 할 일: `.git/config` 훅 경로와 잔여 워크트리를 정리하고 `tile-world.js` 줄 수·`test-git-workflow.py` 복사 목록을 고쳐 두 검사를 통과시킨다.
- [x] **[P1] 미연결 테스트 94개·CI 워크플로 정비 및 감시 크론 404 수정**
  - 현상: `cloudflare/*.test.mjs` 6개, `desktop/tauri/tests` 8개 등 94개 테스트가 `package.json`·CI에 미연결이고 PR/푸시 CI 워크플로가 없다. `verification/test-gate/gate.mjs`·`verification/test-gate/rules.mjs`에 `daeheung` 면제와 `not-run` 통과가 남았고, `.github/workflows/seoul-districts-watch.yml`은 공개 목록에 없는 `/seoul-events/status.json`(404)을 조회한다.
  - 할 일: 미연결 테스트를 실행 스크립트·CI에 묶고, `test-gate` 임시 면제와 감시 워크플로 404 호출을 고친다.
  - 처리(2027-01-02): 미연결 테스트(실측 98개)를 `package.json`의 `test:server`·`test:factory`·`test:tools`·`test:all` 및 `verification/wired-tests.test.mjs`로 묶고, 2026-12-29 사용자 지시(`PRD.md:166`)에 맞춰 수동 실행 전용 `.github/workflows/checks.yml`(`workflow_dispatch`, `cargo fetch` + `variant-host.test.mjs` `Cargo.lock` 복사 포함)을 추가했다. `verification/test-gate/`에서 `daeheung` 면제와 `ios-device` `not-run` 통과를 제거(`words.mjs` 불일치 9줄 노출)하고, `seoul-districts-watch.yml`이 404 `status.json` 대신 공개 `health.json`을 읽도록 고쳤다(`test:server` 256+2·`test:factory` 157·`test:tools` 207·`test-gate/districts` 96·`check:fsd`·`check:names`·`check:hotpaths`·`check:docs` 통과).
- [x] **[P1] CMS 점검표(`DELIVERY-CHECKLIST-CMS.md`) 13개 경로 보강 및 건물 관리 구역 한글명 동적 로드**
  - 현상: 최근 추가된 CMS 13개 경로가 `DELIVERY-CHECKLIST-CMS.md`에 빠졌고, `src/features/manage-buildings/ui/api-adapt.mjs`가 서울 40개 구역 중 5개만 한글로 매핑해 35개 구역이 영문 슬러그로 보인다.
  - 할 일: 점검표에 누락 13개 경로를 채우고 `api-adapt.mjs`가 `regions.json`에서 전체 구역 한글명을 읽게 바꾼다.
  - 처리(2027-01-02): 한·영 `DELIVERY-CHECKLIST-CMS.md`를 `src/app/admin`·`src/app/api/admin` 실경로 96개와 대조해 누락 45개(화면 14·API 28·축약 3)를 모두 채우고 폐기 TOTP 없음(누락 0·잔존 0)을 확인했다. `regions.json`만으로는 40개 명소 구역 중 10개만 일치하므로 `zones.py` 40개 한글명을 공용 `game-map/geodata/cities/seoul/landmark-zones.json`으로 분리해 `api-adapt.mjs`가 `regions.json`+`landmark-zones.json`에서 40개 구역 한글명을 동적 로드하도록 고쳤다(`api-adapt.test.mjs` 8/8·`tsc`·`check:fsd`·`check:docs` 통과).
- [x] **[P2] Android · Desktop(Tauri) 2앱 분할 및 배포 기본 골격 정비**
  - 현상: `android/app/build.gradle`이 `0.1.0`·예약 도메인·아이콘 부재·단일 패키지·`assetlinks.json` 미배치 상태이며, `desktop/tauri/src/mod.rs`는 `standalone_mode()`가 `None` 고정이라 2앱 분할이 되지 않았다.
  - 할 일: iOS 출시 안정화 이후 Android·Desktop도 `Seoul Atlas` / `Seoul Breach` 2앱 분할·서명·아이콘·버전 체계를 맞춘다.
  - 처리(2027-01-03): Desktop(Tauri)에 iOS와 공용 `EntryMode` 기반 `standalone_mode()`(`--product=atlas|breach --channel=dev|prod`) 및 Windows `http://tauri.localhost` 허용·아이콘·패키징 스크립트를 연결하고, Android에 `atlas`/`breach` `productFlavors`(`studio.sass.argos.seoulatlas`·`seoulbreach`·`atlas.sass.studio`·`breach.sass.studio`·`1.0.74` code `1000074`·앱 아이콘·환경변수 기반 릴리스 서명)와 도메인별 Cloudflare `assetlinks.json` 라우트(실서명 SHA-256 등록 전 404 유지)·`clean-builds` 분리를 정비했다(`cargo check` 4종·`cargo test --lib` 22건·Android APK 4종·Mac 패키징·`desktop/tauri` 42/42·`tauri` 63/63·`android` 7/7·`ios` 99/99·`cloudflare` 31/31·`check:fsd`·`check:hotpaths`·`check:docs` 통과, Opus 5.6 지적 `INFRASTRUCTURE-MIGRATION-CANON` 한·영 744행 반영 완료).

## App Store 심사·출시 후속

- [ ] **`Seoul Atlas` (`6854855493`) · `Seoul Breach` (`6854855507`) 심사 결과 대응**
  - 현재 상태: 두 앱 모두 App Store `1.0.72` 및 TestFlight 외부 베타(`hiphopxy@naver.com`) `WAITING_FOR_REVIEW`, 수동 출시(`MANUAL`).
  - 할 일: Guideline 2.1 실기기 영상 요청이 오면 TestFlight 정식 빌드(이름에 `Dev` 없음)로 30~60초 녹화해 Resolution Center에 첨부한다. 승인 후 출시 시점·가격 확정, 필요 시 마케팅 URL을 `atlas.sass.studio` · `breach.sass.studio`로 연결한다. `Seoul Breach` 한국(`KOR`) 배포를 원하면 게임물관리위원회(GRAC) 등급 분류 여부를 검토한다.

## 엔진·WebGPU 후속 검토 (보류)

- [ ] **WebGPU 0단계 — 실기기 `tauri://localhost` 가용성 확인**
  - 근거: [WebGPU 추가·모듈화·폴백 심층진단](records/WEBGPU-MIGRATION-DIAGNOSIS-20270101.md) 기준 전면 이관(예상 122시간+)은 현재 보류.
  - 할 일: 실기기 iPhone Air·iPad의 `Seoul Breach Dev`에서 `isSecureContext`, `navigator.gpu`, `requestAdapter()`가 `true`인지 먼저 확인한다. `false`면 iOS 앱 WebGPU 논의는 종료하고, `true`일 때만 단일 장면 스파이크를 검토한다.
- [x] **WebGL2/WebGPU 공용 셰이더 안전성 정화 (선행 저비용 작업)**
  - 할 일: 10파일 18곳의 역방향 `smoothstep(a > b)` 정리, `game-map/src/world-real/water-shader.js`의 0-길이 거품 슬롯 가드, `game-map/src/battle/scene.js`의 `scene.fog` 객체 정리.
  - 처리(2027-01-03): 저장소 전체 410개 `smoothstep` 전수 점검으로 실제 역방향 14파일 24곳을 모두 수학적으로 동치인 `1. - smoothstep(lo, hi, x)`(최대 오차 `4.4e-16`)로 정리하고 정적 검사(`verification/glsl/edges.test.mjs`)를 추가했다. `water-shader.js:237`의 0-길이 거품 슬롯 가드(`if (span == 0.) break;`)는 이미 존재함을 확인해 NaN 회귀 테스트를 추가했고, `battle/scene.js`의 `scene.fog`를 전투 선형 색을 유지하는 실제 `THREE.Fog`로 교체했다(`battle-scene-fog.test.js`·130/130 GLSL/안개/물 테스트·Opus 5.6 승인·`check:hotpaths`·`check:fsd`·`check:draw-rules`·`check:frustum`·`check:docs` 통과; PRD 변경 없음).

## 온라인·운영 확장 (v2 이후 선택)

- [ ] **관리자 서버·FCM 푸시 연동 여부 결정**
  - 현재 v1.0은 계정·광고·추적 없는 완전 오프라인 단독 앱으로 심사 제출됨. v2에서 공지·푸시·원격 데이터 갱신이 필요하면 `DuskSortie` 패턴을 참고해 별도 설계한다.

# 지도 전투 문서와 코드 대조

[기록](../CANONICAL.md#문서-등급) · 2026-12-21 · [LocationQuest PRD](../PRD.md#서비스-방향) · [지도 전투 정본](../design/BATTLE-CANON.md)

지도 전투의 수치와 내부 규칙을 분야 정본 한 곳에 모았다. 을지로3가 이후 경로를 고르는 시점과 조준을 잃은 뒤 건카메라가 남는 동작은 사용자 결정과 다르다. 아래 표의 문서 줄은 대조를 시작한 커밋 `7492fc5c` 기준이다. 과거 기획의 편성·사거리·비명은 당시 제안이고, 도하 기록의 구간은 네 번째 커밋의 실제 주행이다. [게임 모드 계획](GAME-MODE-PLAN-20261219.md) · [도하와 내비게이션 기록](BATTLE-NAVIGATION-20261221.md)

| 문서·줄 | 적힌 것 | 코드와 관측 근거 | 판정 | 고친 커밋 |
| --- | --- | --- | --- | --- |
| `PRD.md:85–88`, `game-mode/README.md:224–347`, `CANONICAL.md:75` | PRD와 안내가 웨이브, 해상도, 지도, 거리 문턱의 규칙을 각각 설명했다. 관계도는 안내를 담당 정본으로 가리켰다. | [전투 진입](../game-map/src/battle/index.js#L1) · [웨이브 수치](../game-map/src/battle/waves.js#L2) · [해상도](../game-map/src/battle/pace.js#L2) | 중복 | `18e0d3a5` |
| `game-mode/README.md:322–347,475` | 가까운 적만 3기 이하면 다음 웨이브라고도 적었다. | 웨이브는 살아 있는 적 전체를 센다. 둘째 무리는 첫 무리의 절반 미만 또는 20초, 다음 웨이브는 두 무리를 마치고 4초 및 3기 이하 조건을 쓴다. 난이도는 6에서 고정하고 체력은 `기본 × (1 + (난이도 - 1) / 12)`다. 동시 생존 24기. [편성·산식·예약](../game-map/src/battle/waves.js#L2) · [등장·회수](../game-map/src/battle/roads.js#L143) | 문서 틀림 | `18e0d3a5` |
| `game-mode/README.md:191,314–318`, `GLOSSARY.md:103–106` | 240·80화소를 고정 문턱으로 읽을 수 있었고 해상도 준비 구간 설명이 빠졌다. | 거리 단계의 진입·이탈은 107.5%·92.5%, 겹침은 0.25초, 유지 시간은 1.25초다. 첫 배율은 4,665,600화소 기준으로 계산하며 저장값은 1.2배까지 회복한다. 처음 180장 뒤 60장 중 4장 이상이 20ms를 넘으면 0.9배, 조정 간격은 최소 8초다. [거리 문턱](../game-map/src/world-real/lod.js#L2) · [모형 유지](../game-map/src/battle/units.js#L166) · [배율](../game-map/src/battle/pace.js#L2) | 문서 틀림·중복 | `18e0d3a5`, `95ce0bf8` |
| `game-mode/README.md:197–207,296–310` | 도구의 정본 줄이 깜박임 검사 절을 직접 가리키지 않았다. | 측정 도구는 60초 기본, 128×72 표본, 이웃 색 차이 3 미만과 가운데 차이 6·2.5배 초과, 거리 변화 초당 5% 초과를 센다. [검사 옵션](../game-map/tools/battle-flicker.mjs#L9) · [거리와 색 검사](../game-map/tools/battle-flicker.mjs#L207) | 참조 틀림 | `18e0d3a5` |
| `VISUAL-DESIGN-CANON.md:18`, `DEMO-SCRIPT.md:29`, `game-mode/README.md:267`, `design/TERRAIN-DATA-CANON.md:191` | 광주의 현재 시각과 19:10 노을을 각각 첫 시각으로 적었다. | 지도 시계는 연중 225일째 19:10으로 시작한다. 탐색과 전투는 이 값을 공유하고 주소가 지정한 시각을 우선한다. [시계](../game-map/src/mapped/flight-clock.js#L6) · [지도 연결](../game-map/src/mapped/explorer.js#L90) | 문서 틀림·중복 | `455d43cb`, `95ce0bf8` |
| `PRD.md:69–71`, `design/UI-CANON.md:61,91` | 첫 비행과 탐색·전투 전환을 두 곳에서 설명했다. | 첫 비행은 90초 주기, 높이 350~900m, 첫 그림 겹침은 0.6초다. 일반 전환은 350ms + 700ms, 합계 1.05초로 약 1.1초다. 움직임 줄이기는 300ms다. 150ms는 전환 검사에서 밝아진 뒤 걷기 시작하기까지의 상한이다. [비행](../game-map/src/world-real/flyover.js#L6) · [첫 그림](../game-map/src/boot.css#L8) · [전환](../game-map/src/mapped/mode-fade.js#L10) · [전환 검사](../verification/check-entry-modes.mjs#L81) | 중복·참조 틀림 | `455d43cb`, `95ce0bf8` |
| `game-mode/README.md:214–218,271–276` | R과 무기 설정은 설명했지만 처음 열 때의 무기별 값이 빠졌다. | R은 거리순으로 사거리 안의 다음 후보를 고른다. 주포는 14~148m, 자동 전방 좌우 100°다. 사거리 바깥에서 교체 후보가 없을 때 최대 거리의 115% 초과 또는 최소 거리 미만이 1.5초 이어지면 놓는다. 포각 −4°~26° 밖은 4초 뒤 놓고 3초 동안 다시 잡지 않는다. 주포·포드·카쉬탄·C-RAM·중기관총은 양용, 유탄발사기·화염방사기는 지상으로 시작한다. [R](../game-mode/src/input/keyboard.js#L24) · [락온](../game-map/src/battle/target-lock.js#L39) · [사거리](../game-mode/src/enemies/assets.js#L205) · [무기 기본값](../game-mode/src/weapons/guns.js#L12) | 문서 틀림 | `18e0d3a5`, `4785b569` |
| `game-mode/README.md:88` | 음악 재생 중 포성 30%, 다른 효과음 20%라고 적었다. | 유튜브 플레이어가 보낸 재생 상태에서만 포성을 30%로 줄인다. 시험실의 파일·합성 BGM 재생은 그 재생 상태를 보내지 않는다. [포성 음량](../game-mode/src/audio/index.js#L8) · [파일·합성 BGM](../game-mode/src/audio/index.js#L223) · [플레이어 신호](../game-mode/src/ui/music-player.js#L52) | 코드가 틀림. 사용자 결정은 음악 재생 중 포성 30%다. | — |
| `game-mode/README.md:278–279` | 조준된 적이 있을 때 열고 놓친 뒤 0.3초, 격파 뒤 폭발 0.8초와 OFFLINE 2초를 표시했다. | 조준 대상이 사라져도 이전 창을 계속 그린다. 사거리·포각 해제로 억제된 표적은 즉시 버린다. [중계 상태](../game-map/src/battle/gun-director.js#L52) · [창을 그리는 조건](../game-map/src/battle/gun-camera.js#L236) | 코드가 틀림. 사용자 결정은 조준된 적이 있을 때만 중계하는 것이다. | 규칙 `4785b569` |
| `game-mode/README.md:247,282–286` | 작은 지도의 범위를 탱크 둘레 600m로 적고 화살촉을 16px·13px로만 설명했다. | 작은 지도는 폭 600m다. 두 지도에 모든 생존 적을 그린다. 전투 화면 밖 화살촉은 28px 안쪽, 12px 간격, 한 변에 6개까지다. 락온 화살촉은 22px다. [지도 폭](../game-map/src/battle/navigation-maps.js#L9) · [방위 표시](../game-map/src/battle/contacts.js#L6) · [모든 생존 적 순회](../game-map/src/battle/contacts.js#L228) | 문서 틀림 | `18e0d3a5` |
| `game-mode/README.md:243–251`, `PRD.md:87` | 신림동에서 바퀴가 끝나자마자 다음 길을 고른다고 적었다. | 신림동에서 방문 수를 저장하고 바로 세 길의 미방문 수를 비교한다. 경로의 첫 목적지는 을지로3가다. 이미 모든 곳에 갔으면 이전 길 다음 순서를 고른다. [경로 선택](../game-map/src/battle/argos-plans.js#L48) · [바퀴 종료](../game-map/src/battle/argos-run.js#L66) · [선택 연결](../game-map/src/battle/navigation-hud.js#L38) | 코드가 틀림. 사용자 결정은 을지로3가 뒤 결정이다. | 규칙 `4785b569` |
| `game-mode/README.md:238–253` | 정류장마다 다음 거리만 표시하는 조건과 경로별 곳 수가 흩어져 있었다. | 을지로3가 출발, 끊긴 다리와 회피 구간 없이 도로망과 방문 반경으로 합산했다. 짧은 길 3곳 21.6km, 중간 길 5곳 28.3km, 긴 길 12곳 71.4km다. 실제 큰 지도는 현재 탱크 위치부터 다시 계산한다. 현재 동은 500ms마다 확인하며 다른 동에 40m 들어가면 바뀐다. 이름은 300ms 동안 겹치고 다음 정류장 거리만 0.1km로 표시한다. 경로가 없으면 직선거리다. [길 순서](../game-map/src/battle/argos-plans.js#L8) · [경로 구간](../game-map/src/battle/navigation-worker.js#L42) · [동 경계](../game-map/src/battle/navigation-dongs.js#L79) · [다음 거리](../game-map/src/battle/navigation.js#L90) | 문서 틀림·중복 | `18e0d3a5` |
| `game-mode/README.md:263–269` | 도하 거품을 3~5초로 적었다. | 물속 3.5m, 입수·출수 1.5초, 속도 절반이다. 포말 수명은 속도에 따라 3~4.55초, 젖은 궤도 자국은 20초다. 다리 우회 허용 차이는 1.5km다. [깊이와 흔적](../game-map/src/battle/ford.js#L2) · [물살](../game-map/src/battle/ford-effects.js#L195) · [도하 경로](../game-map/src/battle/navigation-graph.js#L83) | 문서 틀림 | `18e0d3a5` |
| `game-mode/README.md:387,421–426` | 시안과 지도에서 원형 효과를 모두 지웠다고 적었고 포연을 검붉다고도 설명했다. | 지도 포구는 식는 색을 옅게 처리하고 지도 붕괴 먼지는 방향이 흩어진다. 별도 시안의 케이크 붕괴는 둘레에서 바깥으로 먼지를 뿌린다. 소리 파일의 실제 청감은 이번 음소거 시험에서 판정하지 않았다. [지도 포구](../game-map/src/battle/flames.js#L25) · [지도 먼지](../game-map/src/battle/crumble.js#L118) · [시안의 원형 먼지](../game-mode/src/world/buildings.js#L915) | 문서 틀림·코드가 틀림. 시안의 원형 붕괴 효과가 남았다. | 규칙 `18e0d3a5` |
| `game-mode/README.md:124,167–175`, `THREEJS-ART-PRODUCTION-CANON.md:22` | 공중 기종 부품 수를 공통 기준에 나열했고 정면 부위별 목표와 시제기 판정 조건을 빠뜨렸다. | 외곽선 공중 기종은 부품 수 하한을 건너뛰고 치수와 삼각형을 검사한다. 양산 기준 도면과 캐노피 기준점 여섯 개가 전장 1% 이내이면 기준점 통과다. 정면 동체·캐노피·꼬리의 면적 오차 목표 5%·10%·5%는 별도다. J-20과 Su-57 자료는 시제기다. [등록 검사](../game-mode/tools/unit-factory/run.py#L141) · [3면도 판정](../game-mode/tools/unit-factory/plan.py#L245) | 문서 틀림·참조 틀림 | `76799191` |
| `game-mode/README.md:191,337–339` | 제작 목록과 전투 편성 목록의 역할이 섞였다. | 전투 편성 32개 ID의 등록 JSON에서 국가 코드와 화면 이름을 읽었다. 전차·장갑차·헬기·전투기 각각 8종이다. [실제 쓰는 편성](../game-mode/src/enemies/units/index.js#L6) | 중복·참조 틀림 | `18e0d3a5`, `76799191` |
| `INFRASTRUCTURE-MIGRATION-CANON.md:48,71,162,668`, `.agents/team/BRIEF.md:39` | 현재 운영 표는 옛 호스트가 넘겨 주는 주소라고 적고, 하위 절은 옛 호스트를 상태 확인 주소 또는 현재 전달 체계로 읽히게 한다. | 옛 Vercel 설정은 `/(.*)`를 새 워커의 같은 경로로 보내며 끝의 슬래시도 잡는다. 영구 전환 설정은 꺼져 있다. 현재 표의 설정 링크는 맞는다. [옛 주소 설정](../cloudflare/old-address/vercel.json#L7) · [현재 운영 후보](../INFRASTRUCTURE-MIGRATION-CANON.md#현재-운영-후보) | 문서 틀림. 배포 담당 범위의 설명은 표에 남겼다. | 관계도 `95ce0bf8` |
| `SOURCE-INDEX.md:7–11`, `design/TERRAIN-DATA-CANON.md:71`, `records/LANDMARK-PHOTO-SOURCES-20261221.md:5` | 보관 기준과 40장 복구 기록이 있었고 출처 색인에서 목록으로 가는 길이 없었다. | 복구기의 실제 목록 읽기를 실행했다. 84개 출처, 2,677행, 5,787,470,585바이트가 기록과 맞았다. 복구기는 새 파일의 SHA-256과 크기를 대조한다. 주소 미확인 4장은 기존 기록에 있다. [목록 검사](../game-map/tools/factory/landmarks/restore_photos.py#L18) · [저장 전 해시](../game-map/tools/factory/landmarks/restore_photos.py#L54) | 참조 틀림 | `13ac95aa` |
| `game-mode/README.md:211,215–218,222,261` | 로그 너비는 항상 440px로 읽힌다. TAB 목적지는 등록된 때에만 표시한다고 적고 아르고스 이벤트는 별도 절에서 설명한다. | 데스크톱 너비는 `min(440px, 42vw)`다. 현재 지도 명령은 두 도시 모두 목적지 항목을 등록한다. HUD에 로그와 티커 자리, 내비게이션에 이벤트 발행이 있다. [로그 폭](../game-map/src/battle/battle.css#L18) · [명령 등록](../game-map/src/battle/command.js#L142) · [로그 자리](../game-map/src/battle/hud.js#L13) · [이벤트](../game-map/src/battle/navigation-hud.js#L28) | 문서 틀림. 다른 담당의 TAB·로그·무전 절이다. | — |
| `CANONICAL.md:142` | 위계와 링크, 코드 경로 통과로 수치 불일치를 잡을 수 없었다. | 새 검사는 문서에 적힌 수치와 코드의 실행값을 비교한다. 동시 적 수, 난이도 6 편성, 첫 배율, 경유지 수, 음량을 각각 바꾼 문서는 해당 항목에서 실패했다. [지도 문서 값 검사](../verification/check-map-doc-values.mjs) | 참조 검사에 값 대조 추가 | `4785b569` |

## 정본 지도

- 제품 요구 → [PRD 서비스 방향](../PRD.md#서비스-방향) → [지도와 전투 진입](../game-map/src/mapped/explorer.js).
- 첫 화면과 90초 비행 → [UI 서비스 화면](../design/UI-CANON.md#서비스-화면) → [첫 그림](../game-map/src/boot.js) · [비행 경로](../game-map/src/world-real/flyover.js).
- 탐색·전투 전환 → [UI 화면 배치](../design/UI-CANON.md#화면-배치) → [전환](../game-map/src/mapped/mode-fade.js) · [화면 준비](../game-map/src/mapped/explorer.js).
- 노을 → [타임랩스](../design/LIGHTING-EFFECTS-CANON.md#타임랩스) → [시계](../game-map/src/mapped/flight-clock.js). 시각 디자인과 지형 정본에서 이 절로 연결한다.
- 자동 조종과 웨이브 → [스스로 싸우는 탱크](../design/BATTLE-CANON.md#스스로-싸우는-탱크) · [웨이브](../design/BATTLE-CANON.md#웨이브) → [조종](../game-map/src/battle/tally.js) · [웨이브](../game-map/src/battle/waves.js).
- 락온·건카메라·적 방위 → [표적과 건카메라](../design/BATTLE-CANON.md#표적과-건카메라) · [적 표시](../design/BATTLE-CANON.md#적-표시) → [표적 선택](../game-map/src/battle/target-lock.js) · [중계](../game-map/src/battle/gun-director.js) · [두 지도와 방위](../game-map/src/battle/contacts.js).
- 경로·법정동·도하 → [목적지와 경유지](../design/BATTLE-CANON.md#목적지와-경유지) · [도하](../design/BATTLE-CANON.md#도하) → [길 순서](../game-map/src/battle/argos-plans.js) · [동 경계](../game-map/src/battle/navigation-dongs.js) · [물 깊이와 포말](../game-map/src/battle/ford.js).
- 거리 단계·깜박임·해상도 → [카메라와 화면](../design/BATTLE-CANON.md#카메라와-화면) · [60프레임](../design/BATTLE-CANON.md#60프레임) → [거리 기준](../game-map/src/world-real/lod.js) · [해상도 예산](../game-map/src/battle/pace.js) · [깜박임 검사](../game-map/tools/battle-flicker.mjs).
- 포성·포구·원형 효과 → [전투 효과음과 불길](../design/BATTLE-CANON.md#전투-효과음과-불길) → [음량](../game-mode/src/audio/index.js) · [포구와 착탄](../game-map/src/battle/flames.js).
- 적 32종과 3면도 → [적 기종과 3면도](../design/BATTLE-CANON.md#적-기종과-3면도) → [편성](../game-mode/src/enemies/units/index.js) · [도면 판정](../game-mode/tools/unit-factory/plan.py). Three.js 제작 정본과 게임 모드 안내에서 이 절로 연결한다.
- 옛 Vercel 주소 → [현재 운영 후보](../INFRASTRUCTURE-MIGRATION-CANON.md#현재-운영-후보) → [경로 설정](../cloudflare/old-address/vercel.json).
- 명소 사진 → [사진과 이미지 보관](../design/TERRAIN-DATA-CANON.md#사진과-이미지-보관) → [출처 목록](../game-map/tools/factory/landmarks/photo-sources.jsonl) · [복구 코드](../game-map/tools/factory/landmarks/restore_photos.py). [자료 색인](../SOURCE-INDEX.md#서울-명소-사진)과 [복구 기록](LANDMARK-PHOTO-SOURCES-20261221.md)은 출처와 실측을 잇는다.

## 대조한 적 기종 이름

- 전차 8종. M1A2 SEPv3, Type 99A, Leclerc, Challenger 2, Leopard 2A7, Type 10, K2 Black Panther, T-90M.
- 장갑차 8종. Stryker, VBCI, Boxer, BTR-82A, K21, Warrior, Type 96, ZBL-08.
- 헬기 8종. AH-64E Apache(USA), AH-64E Apache(GBR), Kamov Ka-52, KAI LAH, AH-1S Cobra, CAIC Z-10, Tiger HAD, Tiger UHT.
- 전투기 8종. KAI KF-21 Boramae, F-22 Raptor, Mitsubishi F-2, Chengdu J-20, Sukhoi Su-57, Eurofighter Typhoon, Dassault Rafale, Tornado IDS.


## 브라우저에서 확인한 화면

Chrome 1280×720에서 광주 낮 전투는 13:51, 기본 탐색과 기본 전투는 19:10이었다. 세 화면의 자바스크립트 오류는 0건이다. 낮과 노을 캡처에서 시안 기록대로 오른쪽 작은 지도와 건카메라, 바깥쪽 적 화살촉을 확인했다. 가운데 아래에는 조종 상태와 경안동이 차례로 나타났다. 적 표시의 위치와 모양은 화면 배치 문서 및 #783 검수 기록과 대조했다. [화면 배치](../design/UI-CANON.md#화면-배치) · [이전 검수](BATTLE-NAVIGATION-20261221.md#화면-재검수)

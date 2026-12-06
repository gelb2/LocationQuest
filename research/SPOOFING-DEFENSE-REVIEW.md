# 위치 조작 방어 검토

[기록](../CANONICAL.md#문서-등급) · 2026-12-06 · [PRD LQ-03](../PRD.md#첫-시험-범위) · [위치·사진의 판정](../QUEST-SYSTEM-CANON.md#촬영-반경과-메타데이터) · [시간 제한·사진 접수](../TIMED-QUEST-EVIDENCE-CANON.md) · [사진 인증 조사](PHOTO-EVIDENCE-REVIEW-20261203.md)

**지금 웹은 위치 조작을 막지 못한다.** 서버가 받는 위치와 사진은 브라우저가 보낸 값이다. 2026-12-06 로컬 일회용 앱에서 개발자 도구의 위치 덮어쓰기, 제출 API에 직접 넣은 좌표, 갤러리 사진, 가상 카메라가 모두 자동 승인됐다. 웹이 잡는 것은 같은 파일 재사용, 기준보다 빠른 이동, 가린 렌즈, 공개 좌표 그대로 보내기 네 가지이고, 이것도 거절하지 않고 운영자 심사로 돌린다. 사용자가 견적에 넣은 iOS·Android 앱의 위치 조작 방어는 개발하지 않았고 진행 여부는 사용자가 정한다.

## 1. 웹만으로 충분한 경우와 앱이 필요한 경우

**웹만으로 충분한 경우**

- 점수가 게임 기록에 그치고 돈이나 상품으로 바뀌지 않을 때. 지금 정책이 그렇다([PRD LQ-04](../PRD.md#첫-시험-범위)). 위치를 속여 얻는 것은 순위·등급·동네 도장이다.
- 자동 승인을 끄고 운영자가 모든 사진을 볼 때. 최고관리자가 [운영 스위치](../OPERATOR-SECURITY-CANON.md#운영-스위치)에서 끈다. 운영자는 사진이 미션 조건에 맞는지 본다. 운영자 미리보기는 메타데이터를 빼므로 그 사진을 언제 찍었는지는 사진으로 확인하지 못한다.
- 같은 사진을 돌려 쓰거나, 순간 이동하거나, 렌즈를 가리거나, 공개 좌표를 그대로 넣는 정도의 조작만 걸러도 될 때. 이 네 가지는 지금 운영자 심사로 간다.

**앱이 필요한 경우**

- 상금·경품처럼 위치 조작에 돈이 걸릴 때. 실제 상금·지급은 PRD에서 별도 공개 운영 결정으로 남아 있다.
- 자동 승인을 유지하면서 집에서 하는 참가를 막아야 할 때. 지금은 위치를 덮어쓴 계정 하나가 오포 코스 8곳을 구간마다 이동 기준보다 3초만 더 기다리며 4.5분 만에 제출해 8곳 모두 자동 승인받았다. 그 코스의 미션 제한 시간을 더하면 110분이다.
- 저장해 둔 사진이나 갤러리 사진을 받지 않아야 할 때. 웹 서버는 파일이 화면 카메라에서 왔는지 알 수 없고, 가상 카메라는 화면 카메라 경로까지 그대로 통과했다.

**앱이 더하는 것**

- Android 앱은 `Location.isMock()`으로 모의 위치 앱이 넣은 위치를 알아보고, Play Integrity로 요청이 Play가 아는 변조되지 않은 앱과 인증된 기기에서 왔는지 서버가 확인한다. 기본 한도는 앱 전체 하루 1만 건이다. 참가자 1,000명이 하루에 8곳 코스 하나씩 끝내면 사진 제출만 8,000건으로 한도의 80%이고, 수락까지 확인하거나 참가자가 더 많으면 증액을 신청해야 한다.
- iOS 앱은 `CLLocationSourceInformation.isSimulatedBySoftware`(iOS 15 이상)로 소프트웨어가 만든 위치를, App Attest로 요청이 변조되지 않은 앱에서 왔는지를 확인한다. Apple은 모든 기기가 App Attest를 쓸 수 있지 않으니 호환 검사 뒤 건너뛰라고 적는다. 건너뛴 기기는 지금 웹과 같은 검사를 받는다.
- 앱 안 카메라로만 찍게 하면 갤러리 선택이 사라진다.

**앱으로도 남는 것**

- 루팅·탈옥으로 OS를 바꾼 기기. Apple은 OS를 바꾼 공격자가 제한을 우회할 수 있다고, Google은 Play Integrity를 유일한 방어로 쓰지 말라고 적는다.
- 다른 사람이 현장에서 대신 찍어 주기와 계정 공유. 위치와 기기 신호로는 구별되지 않는다.
- 같은 사진 재사용과 이동 속도 같은 서버 규칙은 앱에서도 그대로 필요하다.

지금 Android 배포 후보는 Trusted Web Activity로 웹을 연다. 저장소의 셸에는 매니페스트와 `androidbrowserhelper` 의존성만 있고 위치·무결성 코드는 없어, 위치는 Chrome의 웹 위치 API로 받는다. 위의 Android 기능은 네이티브 코드를 새로 넣어야 쓴다. [Android 배포 후보](../ANDROID-DELIVERY-CANON.md)

## 2. 지금 웹이 하는 위치·사진 검사

사진 제출의 자동 승인은 촬영 지점 15m·보고 오차 30m 안이고 아래 보류가 없을 때다. 보류는 실패가 아니라 운영자 심사다. [자동 승인 기준](../QUEST-SYSTEM-CANON.md#촬영-반경과-메타데이터)

| 단계 | 검사 | 기준 | 어긋나면 | 근거 코드 |
| --- | --- | --- | --- | --- |
| 미션 수락 | 지금 위치 | 서버는 위치를 받지 않는다. 화면이 촬영 지점 15m 안이면 `미션 수락하고 카메라 열기`를, 제한 시간 안에 걸어갈 수 없으면 `길 찾기`를 먼저 보여 준다. | 화면 안내만. 수락 API는 위치 없이 받는다. | [수락 API](../src/app/api/runs/[runId]/quests/route.ts) · [제안 화면](../src/features/start-quest/ui/QuestOfferPanel.tsx) |
| 사진 제출 | 촬영 세션 | 카메라를 열 때 서버가 2분짜리 세션을 만든다. 업로드와 접수가 그 안에 끝나야 한다. | 409 `CAPTURE_EXPIRED` 거절 | [접수 함수](../db/migrations/003_evidence_receipts.sql) |
| | 마감 | 잠금을 얻은 뒤 읽은 DB 시각이 마감 이하 | 409 `DEADLINE_PASSED` 거절 | 같은 함수 |
| | 거리 15m·오차 30m | 브라우저가 보낸 위도·경도로 서버가 촬영 지점까지 거리를 계산하고 거리와 오차만 저장한다. | 운영자 심사 | [거리 계산](../db/migrations/029_own_data.sql) · [자동 승인](../db/migrations/039_operations_settings.sql) |
| | 위치 시각 30초 | 화면이 30초 안에 잰 위치만 보낸다. 서버는 위치를 잰 시각을 받지 않고 받은 시각만 기록한다. | 위치 없이 제출되어 운영자 심사 | [화면의 위치](../src/entities/quest/position.ts) |
| | 위치 동의 | 동의하지 않은 참가자의 위치는 서버가 버린다. | 운영자 심사 | [제출 서버](../src/features/submit-evidence/server/submit-evidence.ts) |
| | 카메라 직접 촬영 | 화면에는 파일 선택이 없고 카메라 영상의 한 프레임을 JPEG로 만든다. 서버는 JPEG·PNG·WebP 4MiB 이하면 받고 출처를 묻지 않는다. EXIF 상태는 운영자에게 보이지만 판정에 쓰지 않는다. | 없음 | [카메라](../src/entities/evidence/camera.ts) · [파일 검사](../src/features/inspect-evidence/server/evidence-image.mjs) |
| | 같은 사진 재사용 | 먼저 접수한 사진과 SHA-256이 같다. 프로그램·참가자를 가리지 않고 지운 사진의 해시도 남는다. | 보류 `reused` | [보류 함수](../db/migrations/026_photo_holds.sql) |
| | 연속 제출 속도 | 앞 촬영 지점에서 카메라를 연 때부터 이번 접수까지, 두 촬영 지점의 직선거리로 약 1km까지 시속 36km, 그 뒤 시속 288km보다 빠르다. | 보류 `too_fast` | 같은 함수 · [지운 사진도 세기](../db/migrations/031_audit_fixes.sql) |
| | 공개 좌표 그대로 | 공개 좌표 10cm 안의 사진이 두 장째다. | 보류 `exact_point` | 같은 함수 |
| | 가린 렌즈 | 16×16으로 줄인 사진의 세 색 표준편차가 모두 2보다 작다. | 보류 `blank` | [파일 검사](../src/features/inspect-evidence/server/evidence-image.mjs) |
| | 파일 검사 | 형식, 1,600만 픽셀, 손상 여부 | `bad_file`로 운영자 심사 | 같은 파일 |
| | 미리보기 | 참가자는 제출 전에 찍은 사진을 본다. 운영자는 방향을 맞추고 메타데이터를 뺀 미리보기로 심사한다. | 위치 판정에 쓰지 않는다. | [미리보기](../src/entities/evidence/web.server.ts) |
| | 요청 상한 | 계정마다 한 시간에 촬영 세션과 업로드를 합쳐 600건, 수락 200건 | 429 | [요청 상한](../src/shared/server/request-limit.ts) |
| | 자동 승인 스위치 | 최고관리자가 끄면 모든 사진을 운영자가 본다. | 운영자 심사 | [자동 승인](../db/migrations/039_operations_settings.sql) |
| 현장 확인(장소 관리자) | 거리 15m·오차 30m | 브라우저가 보낸 좌표로 서버가 거리를 다시 잰다. | 409 `TOO_FAR`·`LOCATION_INACCURATE` 거절 | [현장 확인 서버](../src/features/manage-places/field-checks.server.ts) · [기록 함수](../db/migrations/052_feature_field_checks.sql) |
| | 가린 렌즈·형식 | 참가자 사진과 같은 파일 검사 | 422 `BLANK_PHOTO`·415 거절 | 같은 서버 |

서버는 좌표를 저장하지 않는다([개인정보와 위치정보](../PRIVACY-CANON.md)). 그래서 이동 속도는 참가자가 보낸 좌표가 아니라 촬영 지점 좌표 사이로 잰다. 현장 확인의 좌표도 브라우저가 보낸 값이며, [현장 확인 시험](../verification/check_feature_field_checks.py)이 스크립트에서 만든 좌표로 저장과 `TOO_FAR` 거절을 확인한다.

## 3. 로컬에서 해 본 조작

2026-12-06 맥미니에서 [팀 일회용 앱](../.agents/team/tools/server.py)(`next start`, 일회용 PostgreSQL 18, 등록 코스 17개, 사진 검사기 1초마다 실행)을 띄우고 [조작 시험](../verification/probe-spoofing.mjs)을 실행했다. 기기의 실제 위치는 쓰지 않았고 모든 좌표는 시험이 만든 값이다. 자동 승인 스위치는 켜져 있다. 운영 주소와 운영 DB에는 요청하지 않았다.

```sh
LQ_PORT=<포트> LQ_SOCK=<일회용 DB 소켓 폴더> node verification/probe-spoofing.mjs
```

| 조작 | 결과 | 서버가 본 것 | 근거 코드 |
| --- | --- | --- | --- |
| (가) Chrome 개발자 도구 프로토콜의 위치 덮어쓰기(`Emulation.setGeolocationOverride`)로 촬영 지점 3m 옆·오차 6m를 주고 참가자 화면에서 참가·수락·촬영·제출. 개발자 도구의 Sensors 패널도 위도·경도를 덮어쓴다. | 통과(자동 승인) | 거리 3.0m. 화면은 `미션 수락하고 카메라 열기`를 띄우고 카메라를 바로 열었다. | [거리 계산](../db/migrations/029_own_data.sql) · [자동 승인](../db/migrations/039_operations_settings.sql) |
| (가) Playwright의 위치 덮어쓰기(`setGeolocation`)로 같은 흐름 | 통과(자동 승인) | 거리 3.0m | 같은 함수 |
| (나) 위치 API 없이 제출 API 본문에 좌표 직접 입력(4m 옆, 오차 5m) | 통과(자동 승인) | 거리 4.0m | [제출 API](../src/app/api/quests/[issueId]/submissions/route.ts) · [위치 읽기](../src/features/submit-evidence/server/submit-evidence.ts) |
| (다) 제조사·모델·촬영 시각 EXIF가 든 JPEG를 업로드 경로에 직접 보내기 | 통과(자동 승인) | EXIF 상태 `present`를 기록했고 판정에는 쓰지 않았다. | [파일 검사](../src/features/inspect-evidence/server/evidence-image.mjs) |
| (다) PNG 보내기. 화면 카메라는 JPEG만 만든다. | 통과(자동 승인) | | 같은 파일 |
| (다) 다른 계정이 이미 낸 사진을 그대로 보내기 | 보류 `reused` | SHA-256이 같다. | [보류 함수](../db/migrations/026_photo_holds.sql) |
| (다) 같은 사진을 JPEG 품질 87로 다시 압축해 보내기 | 통과(자동 승인) | 해시가 달라 새 사진으로 봤다. | 같은 함수 |
| (라) 330m 떨어진 다음 장소를 곧바로 제출 | 보류 `too_fast` | 기준은 33초 | 같은 함수 |
| (라) 8.0km 떨어진 다른 코스의 장소를 1초 뒤 제출 | 보류 `too_fast` | 기준은 약 200초 | 같은 함수 |
| (라) 같은 8.0km를 205초 기다린 뒤 제출 | 통과(자동 승인) | | 같은 함수 |
| (라) 오포 코스 8곳을 구간마다 기준보다 3초만 더 기다리며 제출 | 8곳 모두 통과(자동 승인) | 4.5분 걸렸다. 코스의 미션 제한 시간을 더하면 110분이다. | 같은 함수 |
| (마) 저장한 사진(1280×720 JPEG)을 Chrome의 `--use-file-for-fake-video-capture`로 카메라에 내보내고 참가자 화면에서 촬영 | 통과(자동 승인) | 운영자 미리보기와 저장한 사진의 픽셀 평균 차이 6.9/255. 페이지가 읽은 카메라 이름은 파일 이름이었고, 이 이름은 서버로 가지 않는다. | [카메라](../src/entities/evidence/camera.ts) |

위 표는 세 번째 실행이다. 두 번째 실행에서는 Chrome 시험 카메라의 (가) 사진 두 장이 `reused`로 보류됐다. 시험 카메라가 연 뒤 같은 시점에 같은 화면을 내서 첫 실행의 사진과 파일이 같았기 때문이다. 셔터 시점을 무작위로 바꾼 세 번째 실행에서 둘 다 자동 승인됐다. 나머지 행은 두 실행에서 같았다.

## 4. 정본과 다르게 동작한 것

- **화면이 30~60초 전 위치를 보냈다.** 정본은 자동 승인에 촬영 전 30초 안에 잰 위치를 쓴다. 화면의 `positionNow`는 30초 안의 위치가 없고 새 위치가 6초 안에 오지 않으면 60초 안의 위치를 보냈다. 45초 전 위치를 넣은 시험에서 그 좌표가 그대로 나왔다. 30초 안의 위치만 보내도록 고쳤고, 그런 사진은 위치 없이 접수되어 운영자가 본다. [화면의 위치](../src/entities/quest/position.ts) · [시험](../verification/check-far-offer.mjs)
- **정본의 안·경계·밖 분류는 구현되지 않았다.** [촬영 반경](../QUEST-SYSTEM-CANON.md#촬영-반경과-메타데이터)의 신호 표가 거리와 오차를 더하고 빼서 세 구간으로 기록한다고 적었지만 서버는 거리 15m 이하·오차 30m 이하만 본다. 사용자 지시(2026-12-04)와 PRD가 정한 기준은 후자라 정본 표를 실제 동작으로 고쳤다.
- 이번 시험에서 같은 파일 재사용과 이동 속도 보류는 정본대로 동작했다. 가린 렌즈·공개 좌표 그대로·마감·촬영 세션은 기존 [보류 시험](../verification/check_photo_holds.py)과 [웹 통합 시험](../verification/check-web.py)이 보고, 이번에는 따로 공격하지 않았다.

## 5. 앱이 쓸 수 있는 수단

| 수단 | 확인하는 것 | 하지 못하는 것 | 출처 |
| --- | --- | --- | --- |
| Android `Location.isMock()` (API 31부터, 전에는 `isFromMockProvider()`) | 그 위치가 테스트 위치 제공자, 곧 다른 앱이나 사용자가 넣은 모의 위치인지 | 앱 안에서 읽는 값이라 서버는 앱이 보낸 값을 믿어야 한다. 변조한 앱이나 OS는 이 값을 바꿔 보낸다. Google은 모의 위치를 쓸 정당한 이유가 있으니 실제 위치만 받아야 할 때만 거절하라고 적는다. | [Location](https://developer.android.com/reference/android/location/Location#isMock()) |
| Android Play Integrity | 요청이 Play가 아는 변조되지 않은 앱(`PLAY_RECOGNIZED`), Play에서 받은 사용자(`LICENSED`), 인증된 실제 기기(`MEETS_DEVICE_INTEGRITY`)에서 왔는지. 루팅·API 후킹 흔적이나 무결성 검사를 통과하지 못한 에뮬레이터면 기기 라벨이 비고, 화면 캡처·제어 앱이 도는지도 선택해 받는다. `requestHash`에 제출 내용을 묶으면 다른 요청에 다시 쓰지 못한다. | 위치에 관한 필드가 없다. 판정은 서버가 복호화·검증해야 한다. 기본 한도는 앱 전체 하루 1만 건이고 늘릴 수 있다. Google은 이것을 유일한 방어로 쓰지 말고 다른 신호와 함께 쓰라고 적는다. | [개요](https://developer.android.com/google/play/integrity/overview) · [판정](https://developer.android.com/google/play/integrity/verdicts) |
| iOS `CLLocationSourceInformation.isSimulatedBySoftware` (iOS 15부터) | 위치를 기기 안의 소프트웨어 시뮬레이션이 만들었는지. `isProducedByAccessory`는 외부 액세서리에서 받은 위치인지 | Apple 문서는 이 값을 디버깅·시험이 아닐 때 거절에 쓸 수 있다고만 적는다. 서버로 가는 값은 앱이 보낸 것이다. | [CLLocationSourceInformation](https://developer.apple.com/documentation/corelocation/cllocationsourceinformation) |
| iOS App Attest | Apple 서버가 인증한 하드웨어 키로, 요청이 변조되지 않은 앱 인스턴스에서 왔는지. 변조한 앱은 정상 기기에서 유효한 assertion을 만들지 못한다. 한 기기의 최근 30일 인증 키 수를 위험 지표로 받는다. | Apple은 OS를 바꾼 공격자가 제한을 우회할 수 있고, App Attest가 OS가 손상된 기기를 확정하지 못한다고 적는다. 모든 기기가 쓰지 못하므로 호환 검사 뒤 건너뛰어야 한다. 키는 앱 재설치·기기 이전에서 남지 않는다. | [앱 무결성](https://developer.apple.com/documentation/devicecheck/establishing-your-app-s-integrity) · [위험 평가](https://developer.apple.com/documentation/devicecheck/assessing-fraud-risk) · [DeviceCheck](https://developer.apple.com/documentation/devicecheck) |
| iOS DeviceCheck (`DCDevice`) | 기기마다 서버가 두 비트를 읽고 쓴다. 이미 부정으로 판정한 기기를 다시 알아보는 데 쓴다. 토큰이 Apple 기기의 그 앱에서 왔는지 확인한다. | 위치와 무결성은 판정하지 않는다. | [DeviceCheck](https://developer.apple.com/documentation/devicecheck) |
| 웹 위치 API(지금) | 좌표·미터 단위 오차·시각 | 위치 출처를 알리는 속성이 없다. W3C 명세는 기기의 실제 위치를 돌려준다고 보장하지 않으며 자동화·시험용 위치 흉내를 정의한다. | [W3C Geolocation](https://www.w3.org/TR/geolocation/#position_interface) |

## 6. 조작별 비교

| 조작 | 지금 웹(측정) | Android 앱(문서 기준) | iOS 앱(문서 기준) |
| --- | --- | --- | --- |
| 브라우저 위치 덮어쓰기(개발자 도구·자동화 도구) | 통과 | 위치를 브라우저가 아니라 OS에서 받는다. 스크립트나 변조한 앱의 요청은 앱 판정(`PLAY_RECOGNIZED`)을 받지 못한다. | 스크립트나 변조한 앱은 유효한 App Attest assertion을 만들지 못한다. |
| 제출 API에 좌표 직접 입력 | 통과 | 제출마다 무결성 토큰을 요구하면 앱 밖 요청은 거절된다. | 제출마다 assertion을 요구하면 거절된다. |
| 모의 위치 앱(정상 OS) | 웹 API에 출처 속성이 없어 구별하지 못한다. | `isMock()`이 참이다. | `isSimulatedBySoftware`가 참이다. |
| 갤러리·이전 사진 | 같은 파일만 보류, 다시 압축하거나 처음 내는 파일은 통과 | 앱 안 카메라만 열면 선택할 길이 없다. 같은 파일 보류는 계속 쓴다. | 같다. |
| 짧은 시간에 먼 장소 | 기준보다 빠르면 보류, 기준만큼 기다리면 통과 | 서버 규칙이 같으므로 결과도 같다. | 같다. |
| 가상 카메라 | 통과 | 정상 OS에서는 앱 카메라 경로에 끼어들려면 앱이나 OS를 바꿔야 하고, 루팅·후킹 흔적은 기기 라벨을 비운다. | OS를 바꾼 기기에서는 우회할 수 있다고 Apple이 적는다. |
| 루팅·탈옥 기기에서 위치·카메라 후킹 | 통과 | 기기 라벨이 비면 걸러지지만 Google은 단독 방어로 쓰지 말라고 적는다. | App Attest가 OS 손상을 확정하지 못한다. |
| 다른 사람이 현장에서 대신 찍기·계정 공유 | 통과 | 통과 | 통과 |

## 출처

- W3C, [Geolocation](https://www.w3.org/TR/geolocation/) — 위치 객체의 속성, 실제 위치를 보장하지 않는다는 문장, 자동화용 흉내
- Chrome for Developers, [Sensors: Emulate device sensors](https://developer.chrome.com/docs/devtools/sensors) — 개발자 도구의 위치 덮어쓰기
- Android Developers, [Location](https://developer.android.com/reference/android/location/Location) — `isMock()`, `isFromMockProvider()`
- Android Developers, [Play Integrity API overview](https://developer.android.com/google/play/integrity/overview) · [Integrity verdicts](https://developer.android.com/google/play/integrity/verdicts)
- Apple Developer, [CLLocationSourceInformation](https://developer.apple.com/documentation/corelocation/cllocationsourceinformation) · [DeviceCheck](https://developer.apple.com/documentation/devicecheck) · [Establishing your app's integrity](https://developer.apple.com/documentation/devicecheck/establishing-your-app-s-integrity) · [Assessing fraud risk](https://developer.apple.com/documentation/devicecheck/assessing-fraud-risk)

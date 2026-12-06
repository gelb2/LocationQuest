# 사진 인증과 메타데이터 조사

[기록](../CANONICAL.md#문서-등급) · 2026-12-03 · [PRD LQ-03·LQ-04](../PRD.md#첫-시험-범위) · [시간 제한과 접수 정본](../TIMED-QUEST-EVIDENCE-CANON.md) · [위치와 판정 정본](../QUEST-SYSTEM-CANON.md#4-사진위치마감-판정)

PRD의 직접 촬영, 서버 마감과 운영자 심사 조건을 유지한다. 로컬 합성 사진으로 파일 선택과 JPEG 재인코딩을 비교하고 실제 제품 흐름의 카메라·접수·검사를 실행한다.

## 첫 시험에서 적용할 판정

웹 카메라로 직접 찍은 제출 JPEG에 EXIF가 없어도 정상 동선으로 취급한다. 서버는 접수 트랜잭션의 `accepted_at`으로 마감 준수 여부를 판정한다. 촬영 세션은 계정·퀘스트·파일과 제출 가능 구간을 연결한다. 운영자는 시도에 고정한 장소·입구·대상·행동 조건을 사진에서 확인한다. [시간 제한과 사진 접수](../TIMED-QUEST-EVIDENCE-CANON.md) · [PostgreSQL 시각 함수](https://www.postgresql.org/docs/16/functions-datetime.html#FUNCTIONS-DATETIME-CURRENT)

| 신호 | 해석과 판정 |
| --- | --- |
| EXIF 태그나 파일 위치 없음 | 기기 설정, 공유나 변환, 페이지의 JPEG 인코딩 중 어디서든 빠질 수 있다. 누락으로 표시하고 사진·다른 근거의 심사는 계속한다. [Apple 사진 위치 메타데이터](https://support.apple.com/guide/personal-safety/manage-location-metadata-in-photos-ips0d7a5df82/1.0/web/1.0) · [WHATWG 캔버스 저장](https://html.spec.whatwg.org/multipage/canvas.html#serializing-bitmaps-to-a-file) |
| EXIF 시간·위치가 있음 | EXIF 촬영 시각과 시간대 오프셋, GPS 날짜·시각을 구분한다. 촬영 기기의 시계가 틀리면 촬영 시각도 틀리고, 편집이나 변환이 태그 값을 바꾸기도 한다. 오프셋이 없는 촬영 시각을 임의로 UTC로 바꾸지 않는다. 파일 선택의 `lastModified`는 파일 수정 시각이다. 파일 기록은 서버 시각, 위치 보고, 사진 내용과 대조한다. [CIPA Exif 표준](https://www.cipa.jp/e/std/std-sec.html) · [W3C File API](https://www.w3.org/TR/FileAPI/#file-section) |
| 위치 권한 거부·시간 초과·높은 오차·사진과 다른 좌표 | 각각 기록한다. 다시 측정하거나 사진과 장소 단서로 심사한다. 다른 출입구, 실내 오차, 변환된 사진의 과거 위치를 확인한다. 의심이 남으면 마감 안에 재촬영을 요청한다. [W3C Geolocation](https://www.w3.org/TR/geolocation/) · [위치 판정 정본](../QUEST-SYSTEM-CANON.md#촬영-반경과-메타데이터) |
| 바이트 해시가 같음·다름 | 같은 해시는 같은 바이트의 재사용 여부를 확인하는 단서다. 다른 해시의 사진도 같은 픽셀을 담을 수 있다. 원본과 미리보기의 해시는 용도가 다르다. [합성 사진 검사 결과](../evidence/photo-evidence-probe-20261203.json) |
| 불변 객체의 해시·크기 불일치 또는 디코딩 실패 | 현재 검사 작업의 파일 무결성 오류로 기록한다. 파일을 복구하거나 재촬영을 요청할 사유다. 미션 내용이나 AI 사용에 대한 판정은 운영 심사에서 근거를 남긴다. [검사 작업](../scripts/process-evidence-jobs.mjs) |
| 장소·행동 불일치, 증빙을 바꾼 AI 생성·편집 확인 | 운영자가 해당 미션 조건과 관측 근거를 남기고 실패 처리한다. 의심과 확인을 분리한다. 유효한 C2PA 서명은 파일과 서명된 출처 기록의 연결을 확인하는 데 쓸 수 있다. 서명만으로 장면의 사실 여부나 현장 방문 여부를 결정할 수 없다. [C2PA Content Credentials](https://spec.c2pa.org/specifications/specifications/2.4/explainer/Explainer.html) |

## 촬영·파일 입력·압축 경로

| 경로 | 브라우저가 받는 값과 한계 | LocationQuest |
| --- | --- | --- |
| 웹 직접 촬영 `getUserMedia → video → canvas → JPEG` | 영상 프레임의 픽셀을 새 JPEG로 인코딩한다. 후면 카메라 옵션은 선호값이다. 카메라 권한과 보안 컨텍스트가 필요하다. [W3C Media Capture and Streams](https://www.w3.org/TR/mediacapture-streams/#dom-mediadevices-getusermedia) · [WHATWG 캔버스 저장](https://html.spec.whatwg.org/multipage/canvas.html#serializing-bitmaps-to-a-file) | 현재 사용한다. 긴 변을 최대 1,920픽셀로 맞추고 JPEG 품질 인수 0.88을 지정한다. [촬영 코드](../src/features/submit-evidence/ui/CaptureAndSubmit.tsx) |
| 파일 선택 또는 `<input type="file" capture="environment">` | 브라우저가 선택기에서 받은 파일을 전달한다. `capture`는 카메라와 방향에 대한 힌트다. 브라우저가 제공하는 선택지, 받은 형식, 메타데이터는 기기·공유·변환 경로에 따라 확인한다. [W3C HTML Media Capture](https://www.w3.org/TR/html-media-capture/#the-capture-attribute) · [W3C File API](https://www.w3.org/TR/FileAPI/) | 첫 웹판에는 파일 선택 UI가 없다. 선택을 허용하는 예외를 도입하면 일반 직접 촬영과 같은 출처로 표시하지 않는다. 운영자가 원본 또는 보조 증빙으로 받는 조건을 정한다. |
| 편집·공유·재압축 또는 검수용 미리보기 | 다시 인코딩하면 EXIF를 빼거나 일부 필드만 이어갈 수 있다. Apple 사진 공유에는 위치를 끄는 옵션이 있다. 위치 태그 제외와 EXIF 전체 제거도 구분한다. [Apple 사진 위치 메타데이터](https://support.apple.com/guide/personal-safety/manage-location-metadata-in-photos-ips0d7a5df82/1.0/web/1.0) · [Sharp 출력 문서](https://sharp.pixelplumbing.com/api-output/) | 서버에 먼저 도착한 파일은 그대로 비공개 저장하고, 검수용 미리보기는 회전·축소한 별도 JPEG로 저장한다. 현재 접수 형식은 JPEG·PNG·WebP이고 파일 상한은 5 MiB다. 파일 예외 도입 시 HEIC 원본 처리 또는 검증 가능한 변환을 따로 결정한다. [객체 저장소](../src/shared/server/object-storage.ts) · [검사 작업](../scripts/process-evidence-jobs.mjs) |

## iOS Safari와 Android Chrome

- **iOS Safari.** 사용자는 Safari에서 사이트 카메라와 위치를 각각 요청·허용·거부할 수 있다. iOS 위치 서비스와 정밀 위치 설정도 영향을 준다. 카메라로 찍은 파일의 위치 태그는 촬영 앱 권한과 공유 설정에 따라 달라진다. Safari 안에서 카메라, 사진 보관함, 파일 선택기를 거쳐 받은 자료의 형식과 태그는 실제 iPhone에서 비교한다. [Safari 사이트 설정](https://support.apple.com/en-eg/guide/iphone/-iphb01fc3c85/ios) · [iOS 위치 서비스](https://support.apple.com/en-us/102647) · [Apple 사진 위치 메타데이터](https://support.apple.com/guide/personal-safety/manage-location-metadata-in-photos-ips0d7a5df82/1.0/web/1.0)
- **Android Chrome.** 사이트 카메라·위치 권한과 OS에서 Chrome에 부여한 권한을 각각 확인한다. 사용자는 대략적 위치를 선택할 수 있다. 기기에서 카메라 접근을 끈 상태, 위치만 거부한 상태, 허용 후 앱 복귀를 테스트한다. 여러 제조사의 카메라·사진 선택기가 돌려주는 파일과 메타데이터는 실제 기기에서 비교한다. [Chrome 사이트 권한](https://support.google.com/chrome/answer/114662?co=GENIE.Platform%3DAndroid&hl=en-GB%3B) · [Android 12 권한과 기기 토글](https://developer.android.com/about/versions/12/behavior-changes-all#mic-camera-toggles)
- **공통.** 웹 위치는 WGS84 좌표, 미터 단위의 보고 정확도, 취득 시각을 준다. GPS 외에 Wi-Fi·이동통신 등 여러 신호를 쓸 수 있다. 높은 정확도 요청은 힌트다. 위치 취득 시각에는 브라우저·기기 시계와 캐시의 영향이 있고 셔터 시각과 별개다. 권한 대화·페이지 비가시 상태의 대기까지 위치 취득 `timeout`이 제한하는 것은 아니므로 앱의 남은 시간을 따로 표시한다. 실제 마감은 계속 DB 시각으로 판정한다. [W3C Geolocation의 정확도와 옵션](https://www.w3.org/TR/geolocation/#positionoptions)

## 서버에서 확보할 수 있는 근거

**현재 구현.** 카메라 권한을 요청하기 전에 계정과 발급에 묶인 촬영 세션을 만든다. 세션은 최초 생성 후 최대 120초이며 퀘스트 마감을 넘지 않는다. 업로드는 그 세션의 객체 키로 제한된다. 서버는 바이트·형식·크기를 확인하고 접수 시 발급·세션의 소유권, 상태, 기한을 다시 확인한다. 이미 저장한 요청 키로 접수하면 마감 뒤에도 같은 영수증을 돌려준다. 사진 한 장과 검수용 미리보기·심사 이력이 남는다. [촬영 세션과 접수 SQL](../db/migrations/003_evidence_receipts.sql) · [접수 서버](../src/features/submit-evidence/server/submit-evidence.ts) · [심사 서버](../src/features/review-evidence/server/review-submission.ts)

현재 제출 본문은 `sessionId`만 받는다. 위치 채집, 원본 EXIF 필드 추출, 출처 서명 검사와 AI 자동 판정은 후속 범위다. 서버가 저장하는 원본 해시는 파일 무결성과 객체 버전 확인에 사용한다. 12월 4일 후속 구현에서 운영 심사 화면에 같은 프로그램의 이전 검사 완료 파일과 해시가 일치하는지 추가했다. 운영자는 이 표시를 사진 미리보기와 미션 문구와 함께 확인한다. [제출 API](../src/app/api/quests/%5BissueId%5D/submissions/route.ts) · [파일 스키마](../db/migrations/003_evidence_receipts.sql) · [운영 심사 조회](../src/features/review-evidence/server/review-submission.ts)

**보완 범위.** 촬영 전후에 전경에서 위치를 요청하고, 접수에 사용할 보고값만 세션과 묶는다. 좌표·정확도·취득 시각을 입력으로 검증하고 서버 수신 시각과 함께 비교한다. 조회만 하는 타이머 틱과 위치 요청에 DB 쓰기를 붙이지 않는다. 위치 값이 필요하면 최초 접수 트랜잭션에서 한 번 저장하고 재전송은 같은 영수증을 조회한다. 운영자에게는 정책 버전·거리 구간·정확도·누락 사유·재촬영 가능 여부를 먼저 표시한다. 원시 좌표·원본 파일은 권한을 제한하고 정해진 기한에 삭제한다. 현재 야외 시험값인 반경 30m·정확도 20m·최근 30초는 실측 후 조정한다. [위치 정책](../QUEST-SYSTEM-CANON.md#촬영-반경과-메타데이터) · [Geolocation 개인정보 고려 사항](https://www.w3.org/TR/geolocation/#privacy)

## 재현 결과와 실기기 시험

| 실행 | 관측 |
| --- | --- |
| 합성 JPEG, 데스크톱 Chrome 158.0.8127.89 헤드리스, Sharp 0.35.6 | EXIF 촬영 시각·GPS 날짜가 들어간 JPEG를 Playwright 파일 입력으로 전달하자 바이트와 EXIF가 보존됐다. 같은 파일을 브라우저 캔버스에서 재인코딩하거나 서버와 같은 미리보기 변환을 하면 EXIF가 사라졌다. 시험 카메라 프레임의 새 JPEG에도 EXIF가 없었다. EXIF 유무만 다른 합성 JPEG 두 장은 디코딩한 픽셀이 같았고 파일 SHA-256은 달랐다. [재현 도구](../verification/check-photo-evidence.mjs) · [실행값](../evidence/photo-evidence-probe-20261203.json) |
| 모의 위치 및 권한 정책 | 브라우저 시험 도구에서 주입한 좌표·정확도 12m와 취득 시각을 확인했다. 차단 정책을 준 문서에서는 위치 오류 코드 1과 카메라 `NotAllowedError`를 관측했다. 네이티브 권한 대화, 하드웨어 위치, 실외 정확도는 실기기 항목이다. [실행값](../evidence/photo-evidence-probe-20261203.json) |
| 제품 통합, Next.js 운영 빌드와 일회용 PostgreSQL | 시험 카메라의 EXIF 없는 JPEG 업로드·접수, 새로고침 후 영수증, 비공개 미리보기와 운영 심사를 실행했다. 파일 저장소 오류 중 재전송도 기존 접수 시각과 영수증을 돌려줬다. [제품 통합 검사](../verification/check-web.py) · [브라우저 자동 검사](../verification/check-browser.mjs) |

**iPhone Safari·Android Chrome 실기기 시험은 미실행이다.** 먼저 기기가 신뢰하는 HTTPS 시험 주소와 합성 계정용 인증을 준비한다. 현재 로컬 인증은 루프백 주소만 허용하므로 휴대폰에서 맥의 사설 IP로 접속하는 동선에는 별도 시험 인증이 필요하다. 각 기기에서 직접 카메라, 새 사진·보관함·파일 선택, 공유 시 위치 끄기, 기본 HEIC/JPEG와 변환본을 비교한다. 권한 허용·거부·대략적 위치, 백그라운드 복귀, 마감 부근의 느린 업로드도 포함한다. 기기·OS·브라우저 판본, 받은 형식과 크기, EXIF·GPS 태그의 유무, 위치 정확도·취득 시각, 접수와 심사 결과를 기록한다. [시험 환경 정본](../INFRASTRUCTURE-MIGRATION-CANON.md) · [현재 로컬 인증](../src/shared/server/auth.ts)

## 웹과 네이티브의 선택 조건과 비용

| 선택 | 적용 조건 | 추가 비용과 남는 일 |
| --- | --- | --- |
| 웹 직접 촬영과 운영자 심사 | 시험 포인트와 제한된 인원. 참여자가 현재 시도에서 사진을 찍고, 표지처럼 제3자가 판정할 단서가 있는 미션. 위치나 EXIF가 빠져도 판단이 가능한 곳. | 웹·서버 유지, 카메라·위치 권한 안내, 기기별 재현, 심사와 재촬영 처리. 비용은 건수 × 평균 검수 시간 × 인건비 단가에 저장·전송을 더해 산정한다. 자동 판별 호출비는 첫 시험에 들지 않는다. |
| 웹 직접 촬영에 보조 확인 추가 | 현장 사진만으로 구별하기 어려운 곳은 운영자 대면 확인, 행사 현장 코드 또는 당일 지시를 사용할 수 있다. 파일 선택은 운영자가 허용한 예외로 남긴다. | 현장 표식·운영 인력과 예외 심사가 추가된다. 행사 코드나 사진 단서의 공유 가능성을 검증한다. 설치 없이 검수 오차와 처리 시간을 먼저 측정할 수 있다. |
| iOS·Android 네이티브 직접 촬영 | 서비스가 통제하는 앱 안에서만 카메라를 열고 보관함 선택을 제공하지 않아야 하거나, 기기별 웹 실패율·미지원 형식·전송 중단이 첫 운영 목표를 넘는 경우. 유상 보상에서 앱 무결성 확인이 운영 요건이 되면 별도로 시험한다. | iOS AVFoundation과 Android CameraX 촬영 경로, 권한·수명 처리, 재시도·배경 전송, 앱 서명·배포·실기기 회귀, 서버 검증과 장애 대응이 추가된다. App Attest와 Play Integrity는 앱·요청·기기 상태를 평가하는 신호다. 현장에서 무엇을 촬영했는지는 계속 사진·위치·운영 근거로 판단한다. [AVFoundation](https://developer.apple.com/documentation/avfoundation/avcapturephotooutput) · [CameraX](https://developer.android.com/media/camera/camerax/take-photo) · [Apple App Attest](https://developer.apple.com/documentation/DeviceCheck/establishing-your-app-s-integrity) · [Play Integrity](https://developer.android.com/google/play/integrity/overview) |

스토어 배포용 개발자 계정의 공식 비용은 Apple Developer Program 연 US$99와 Google Play Console 최초 US$25다. 개발·심사 인력, 기기, 배포 뒤 유지비는 별도다. 제품의 네이티브 견적은 실기기 실패·재촬영 비율, 제출당 심사 시간, 판정 오류율과 이미 보유한 개발 계정을 확인한 뒤 산정한다. EXIF 누락만으로 플랫폼 전환 조건을 충족했다고 판단하지 않는다. [Apple 멤버십](https://developer.apple.com/programs/whats-included/) · [Google Play 등록](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en)

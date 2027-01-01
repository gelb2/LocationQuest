# LocationQuest 할 일 목록
[안내](CANONICAL.md#문서-등급) · [PRD](PRD.md) · [작업 규칙](AGENTS.md)

2027년 1월 1일 `Seoul Atlas` · `Seoul Breach` iOS 1.0.72 심사 제출 및 웹 도메인 분리(`atlas.sass.studio` · `breach.sass.studio`) 이후 이어갈 후속 과제 목록이다. 기존 1,100개 실행 과제는 [실행 과제](AUDIT-BACKLOG.md)와 [추가 과제](AUDIT-EXPANSION.md)에 그대로 둔다.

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

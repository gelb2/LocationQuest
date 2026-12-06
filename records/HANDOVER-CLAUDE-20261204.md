# LocationQuest 인계

[기록](../CANONICAL.md#문서-등급) · 2026-12-04 · [최상위 기획 정본](../PRD.md) · [작업 규칙](../AGENTS.md)

**2026-12-04의 인계 기록이다.** 그때의 판본과 검증 상태를 남긴다. 작업 위치, `main` 판본, Safari 직접 확인과 남은 과제 수는 현행이 아니다. 현행 작업은 [작업 진입](../AGENTS.md)과 [병렬 작업 지침](../.agents/team/BRIEF.md)을, 요구별 정본은 [문서 관계도](../CANONICAL.md)를 따른다.

## 저장소와 판본

작업 위치는 `/Users/sokol/Git/ProjectGameDev-Hub/LocationQuest`다. 프로그램과 참가자 등록, 운영 로그인 폼, 미션 제안 서명과 재촬영 수정까지 `develop`에 통합돼 있다. 새 작업은 `develop`에서 분기한다. `main`은 `e16796a`다. 원격은 비공개 저장소 `gelb2/LocationQuest`다. 작업 브랜치를 올려 `develop` 대상 PR로 병합한다.

작업을 이어받을 때 PRD를 먼저 확인한 뒤 하위 정본, 코드, 검증 순으로 처리한다. 작업은 현재 `develop`에서 분기하고 `develop`으로 병합한다. `main`에는 `develop`만 병합한다. 맥미니의 기존 macOS·Node.js·Python 3·PostgreSQL 18 도구를 쓴다. Docker·Ubuntu·Linux 환경이나 Ruby 등 새 런타임 설치로 우회하면 ADR 위반이다. 브라우저는 맥미니의 Safari에서 직접 확인한다. [분기 정책](../BRANCH-MANAGEMENT.md) · [실행 환경 ADR](../ADR-001-MACOS-NATIVE.md)

## 구현과 검증

| 범위 | 확인한 결과 |
| --- | --- |
| 운영 CMS | `/admin`에 운영 권한·프로그램·퀘스트·사진 심사 동선이 있다. `/admin/accounts`에서 최고관리자가 권한을 부여·철회하며 마지막 최고관리자 철회는 DB에서 차단한다. `/admin/quests`에서 편집·미리보기·게시·중지를 맥미니 Safari에서 실행했다. `/admin/programs`는 HTTP 운영 빌드와 맥미니 Safari에서 등록과 재등록을 확인했다. |
| 참가자와 사진 | 서버가 발급·마감을 고정한다. 사진 접수 재전송은 같은 영수증을 읽으며 추가 쓰기는 0건이다. 합성 사진으로 EXIF 네 상태와 회전·반전, 미리보기 메타데이터 제거, 같은 사진의 심사 신호를 검증했다. 실제 사진 바이트를 올린 뒤 OIDC 연결을 바꿔 이전 발급·사진·보상 접근을 차단했다. |
| BFF와 DB | OIDC 운영 추가 인증, 권한 판본, Origin·Host 검사, Safari에서 운영 화면의 스크립트 정책 검사를 실행했다. 웹과 사진 검사기의 PostgreSQL 로그인 두 개로 금지 동작 17건을 거절했다. 사진 해시가 DB 추적 값에 남던 문제를 수정했다. `RUNTIME-DB-ACCESS`가 빠진 촬영 세션 권한과 과도한 검사기 권한을 가진 후보를 거절한다. 루비얀카 0.12.2에 연결된 후보 검사 20개를 사용한다. |
| 복원 | 이전 사진 백업에서 누락된 합성 파일 4개·1,444바이트를 찾고 보완했다. 원본 12개와 미리보기 9개가 일치했다. 최신 통합 시험에서 PostgreSQL 복원 전후 핵심 테이블 20개를 대조했다. |
| 지도·미션 수량 | 경안천 인계본의 지도 지물 1,134건과 발급 가능한 미션 수를 따로 계산한다. 격리 DB의 실제 경안천 공개 장소·발급 미션은 각각 0건이었다. 2D는 헤비멕 시리즈 기준의 1차 판본이다. 3D는 OPEN CRAB 원본을 기준으로 제작을 이어갈 대상이다. |

[운영 CMS·계정·권한 정책](../OPERATOR-SECURITY-CANON.md) · [실행 기록](../AUDIT-FOLLOWUP.md) · [SaaS 집필 자료](../sass/PROGRESS.md) · [그래픽 검수](../evidence/verification.md)

## 남은 검증

- 1,100개 중 958개 통과, 실패 0개, 142개 미확인이다. `npm run check:audit -- --complete`는 미확인 과제 때문에 실패를 반환한다. 3D 실제 건물의 거리·지붕·입면 비교와 OPEN CRAB 원본 대조가 이어져야 한다. [과제와 재현 조건](../AUDIT-EXPANSION.md)
- 광주대로의 출입구 추정보다 실제 건물의 실루엣·지붕·입면을 우선한다. 촬영일·사용 범위·확인 면을 지물 ID에 묶는다. [건물 제작 정본](../design/ASSET-BUILD-CANON.md)
- 지역의 실제 장소·입구·상품을 검수한 뒤 발급 후보를 채우고, 두 참가자가 같은 코스를 독립적으로 수행해야 한다. 실제 휴대폰의 사진·위치·EXIF, AI 생성·수정 사진의 판단 비용과 오판율도 남았다. [현장 시험](FIELD-QUEST-REVIEW-20261202.md) · [사진 조사](../research/PHOTO-EVIDENCE-REVIEW-20261203.md)
- 운영 Vercel·Neon, 실제 OIDC 다중 인증과 철회, 비공개 객체 저장, GCP 이전, 외부 AI 실계정 승인과 비용은 운영 후보에서 검증할 항목이다. 사용자 AI 연결이 없으면 서버가 만든 미션을 내려주며, 웹 클라이언트에 LLM 키 입력·보관을 두지 않는다. [인프라 정본](../INFRASTRUCTURE-MIGRATION-CANON.md) · [키 정책](../LLM-SECRET-CANON.md)
- 참가자는 익명으로 시작하고 닉네임과 비밀번호로 로그인한다. Vercel과 Neon 운영 후보는 연결했고 SNS 연동에 쓸 OIDC 클라이언트 등록이 남았다. [운영 후보](../INFRASTRUCTURE-MIGRATION-CANON.md#현재-운영-후보)

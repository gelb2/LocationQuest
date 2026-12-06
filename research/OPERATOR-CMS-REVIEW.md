# Candidate와 LocationQuest 운영 구현 비교

[기록](../CANONICAL.md#문서-등급) · [PRD LQ-07](../PRD.md#첫-시험-범위) · [적용 정본](../OPERATOR-SECURITY-CANON.md)

2026-12-06 결정: 사용자 정책(참가자는 익명, 최고관리자는 로그인, 아이디 `admin`, CMS는 별도 관리자 사이트)과 지시("cms 페이지 캔디데이트랑 똑같이 로그인페이지 콘텐츠 관리 페이지 다 따로 만들어놔")로 운영자 계정을 참가자 계정과 나눴다. 운영자는 별도 표 `operator_accounts`의 아이디·비밀번호로 별도 로그인(`/admin/login`)을 하고(같은 날 사용자 지시로 인증 앱 단계를 빼 Candidate와 같은 아이디·비밀번호 로그인이 됐다. 비밀번호가 없는 계정은 첫 로그인에서 정한다), 운영 화면은 Candidate 관리자처럼 `/admin` 셸 아래에 있다([마이그레이션 055](../db/migrations/055_separate_operator_accounts.sql)). 아래 표 `계정` 행의 '기존 인증 제공자를 계속 사용한다'는 이 결정으로 바뀌었다. 지금 규칙은 [최고관리자 계정](../OPERATOR-SECURITY-CANON.md#최고관리자-계정), 셸은 [브라우저 BFF와 응답](../OPERATOR-SECURITY-CANON.md#브라우저-bff와-응답), Candidate와 다르게 둔 것(역할, 최고관리자만 하는 계정 만들기, 인증 앱)은 [Candidate 진단 1절](CANDIDATE-CMS-PIPELINE-REVIEW.md#1-cms와-최고관리자-계정)에 있다.

2026-12-05 정정: 아래 Candidate 역할 설명은 `docs/admin-roles-release.md`와 `drizzle/0052_admin_roles.sql`의 설계다. 역할 검사 코드는 Web `8e8370a`(2026-10-14)에서 빠졌고 `05c46c7`과 현재 `76fe738`에는 없다. 현재 상태는 [Candidate CMS·원천 자료 파이프라인 진단](CANDIDATE-CMS-PIPELINE-REVIEW.md)에 있다.

Candidate Web `05c46c7`의 `docs/admin-roles-release.md`, `drizzle/0052_admin_roles.sql`, `src/app/admin/(dash)/layout.tsx`와 허브 `a865aa8`의 `docs/canon/security-audit.md`, `infrastructure-backend.md`, `admin-mobile-shell.md`를 대조했다. Candidate는 편집·게시·접속 관리·최고관리자를 나누고, 서버가 현재 계정 역할을 읽는다. 권한 판본 확인, 마지막 최고관리자 보호와 감사 쓰기는 DB 함수에서 함께 처리한다. 관리자 셸 아래에서 업무 화면을 나누며 페이지와 실행 진입점도 권한을 확인한다.

| 범위 | LocationQuest `cc2187b`에서 확인한 동작 | 반영할 차이 |
| --- | --- | --- |
| CMS | 장소 제보 검수 API와 사진 심사 페이지가 있다. 코스 작성은 승인 JSON을 읽는 명령에서 진행한다. | 운영 홈과 권한별 업무 화면. 검수 위치를 고르는 초안 편집, 미리보기, 게시와 중지. |
| 계정 | 기존 세 역할을 DB에 직접 등록한다. 최고관리자·권한 변경 이력·추가 인증이 없다. | 기존 인증 제공자를 계속 사용한다. 운영 역할의 부여·철회, 재인증, 감사와 마지막 담당자 보호를 구현한다. |
| DB | Next.js와 검사기가 같은 이름의 `DATABASE_URL`을 사용한다. 운영에서 실행 역할을 분리해 검사한 근거가 없다. | 역할별 연결과 함수 권한을 문서화하고, 실제 역할로 허용·거절과 복구를 검증한다. |
| 웹 요청 | 서버에서 Origin·세션·업무별 권한을 확인한다. 운영 별도 정책과 공개 전 프리뷰 권한 시험이 없다. | 브라우저는 같은 출처의 Next.js 경로만 호출한다. SSR·API·트랜잭션 경계에서 권한을 확인하고, 운영·프리뷰와 과거 빌드의 접근 범위를 시험한다. |

Candidate의 과거 운영 계정 일괄 승격은 기존 사이트 권한을 유지하기 위한 마이그레이션이었다. LocationQuest는 새 운영 CMS에서 등록된 기존 계정을 명시적으로 선택한다. Candidate의 자체 비밀번호 저장과 Vercel 환경 설정 값은 복사하지 않는다. 합성 인가 서버와 기존 macOS·PostgreSQL로 검증하고 실서비스의 값은 운영 배포 단계에서 확인한다. [OWASP 접근 제어](https://devguide.owasp.org/en/04-design/02-web-app-checklist/07-access-controls/) · [Next.js 인증](https://nextjs.org/docs/app/guides/authentication)

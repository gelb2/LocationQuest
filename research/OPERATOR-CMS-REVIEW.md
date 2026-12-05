# Candidate와 LocationQuest 운영 구현 비교

[PRD LQ-07](../PRD.md#첫-시험-범위) · [적용 정본](../OPERATOR-SECURITY-CANON.md)

2026-12-05 정정: 아래 Candidate 역할 설명은 `docs/admin-roles-release.md`와 `drizzle/0052_admin_roles.sql`의 설계다. 역할 검사 코드는 Web `8e8370a`(2026-10-14)에서 빠졌고 `05c46c7`과 현재 `76fe738`에는 없다. 현재 상태는 [Candidate CMS·원천 자료 파이프라인 진단](CANDIDATE-CMS-PIPELINE-REVIEW.md)에 있다.

Candidate Web `05c46c7`의 `docs/admin-roles-release.md`, `drizzle/0052_admin_roles.sql`, `src/app/admin/(dash)/layout.tsx`와 허브 `a865aa8`의 `docs/canon/security-audit.md`, `infrastructure-backend.md`, `admin-mobile-shell.md`를 대조했다. Candidate는 편집·게시·접속 관리·최고관리자를 나누고, 서버가 현재 계정 역할을 읽는다. 권한 판본 확인, 마지막 최고관리자 보호와 감사 쓰기는 DB 함수에서 함께 처리한다. 관리자 셸 아래에서 업무 화면을 나누며 페이지와 실행 진입점도 권한을 확인한다.

| 범위 | LocationQuest `cc2187b`에서 확인한 동작 | 반영할 차이 |
| --- | --- | --- |
| CMS | 장소 제보 검수 API와 사진 심사 페이지가 있다. 코스 작성은 승인 JSON을 읽는 명령에서 진행한다. | 운영 홈과 권한별 업무 화면. 검수 위치를 고르는 초안 편집, 미리보기, 게시와 중지. |
| 계정 | 기존 세 역할을 DB에 직접 등록한다. 최고관리자·권한 변경 이력·추가 인증이 없다. | 기존 인증 제공자를 계속 사용한다. 운영 역할의 부여·철회, 재인증, 감사와 마지막 담당자 보호를 구현한다. |
| DB | Next.js와 검사기가 같은 이름의 `DATABASE_URL`을 사용한다. 운영에서 실행 역할을 분리해 검사한 근거가 없다. | 역할별 연결과 함수 권한을 문서화하고, 실제 역할로 허용·거절과 복구를 검증한다. |
| 웹 요청 | 서버에서 Origin·세션·업무별 권한을 확인한다. 운영 별도 정책과 공개 전 프리뷰 권한 시험이 없다. | 브라우저는 같은 출처의 Next.js 경로만 호출한다. SSR·API·트랜잭션 경계에서 권한을 확인하고, 운영·프리뷰와 과거 빌드의 접근 범위를 시험한다. |

Candidate의 과거 운영 계정 일괄 승격은 기존 사이트 권한을 유지하기 위한 마이그레이션이었다. LocationQuest는 새 운영 CMS에서 등록된 기존 계정을 명시적으로 선택한다. Candidate의 자체 비밀번호 저장과 Vercel 환경 설정 값은 복사하지 않는다. 합성 인가 서버와 기존 macOS·PostgreSQL로 검증하고 실서비스의 값은 운영 배포 단계에서 확인한다. [OWASP 접근 제어](https://devguide.owasp.org/en/04-design/02-web-app-checklist/07-access-controls/) · [Next.js 인증](https://nextjs.org/docs/app/guides/authentication)

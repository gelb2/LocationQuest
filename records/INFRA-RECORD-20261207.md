# 인프라 기록: 운영 DB 구성 경위와 이전 경로

[기록](../CANONICAL.md#문서-등급) · 2026-12-07 위생 작업에서 정본에서 옮김 · [LocationQuest PRD](../PRD.md) · 현행 규칙: [인프라·마이그레이션 정본](../INFRASTRUCTURE-MIGRATION-CANON.md)

## Vercel이 관리하는 Neon 구성 (2026-12-06 조정자가 한 일)

- `vercel integration add neon`으로 DB `locationquest-db`를 만들었다. 지역 `sin1`, production 환경에만 연결, 변수 접두사 `LQ_NEON`. 통합이 DB 소유자 연결을 Vercel production 변수 `LQ_NEON_*`(직접 연결 `LQ_NEON_DATABASE_URL_UNPOOLED` 포함)로 넣었다. 이 변수들은 읽을 수 있는 설정이다.
- `vercel env run -e production -- sh -c 'env -u VERCEL DATABASE_URL="$LQ_NEON_DATABASE_URL_UNPOOLED" node scripts/apply-migrations.mjs --apply lq_web lq_inspector'`로 47개 마이그레이션과 실행 권한을 적용했다. 이제는 `vercel env run -e production -- node scripts/apply-migrations.mjs --apply lq_web lq_inspector <지금 판본>`만으로 같다.
- `lq_web`·`lq_inspector`를 임의 비밀번호로 만들고 풀 연결 주소를 `DATABASE_URL`·`LOCATIONQUEST_EVIDENCE_DATABASE_URL`(민감 변수)에 넣은 뒤 다시 배포했다. `/api/health`가 200이었다.
- 코스 17개와 장소 132곳을 등록 전용 익명 계정으로 다시 등록했다. 이전 DB의 시험 데이터는 옮기지 않았다. 같은 날 055가 이 계정의 역할(장소 관리·게시)을 운영자 계정 `op-e0ec472a`로 옮겼다(조정자의 운영 읽기 조회). 코스 등록은 이제 이 계정으로 한다. [코스 운영 등록](../.agents/skills/register-locationquest-course/SKILL.md)

GitHub 비밀값(`NEON_OWNER_DATABASE_URL`)과 Actions 작업(`migrate.yml`), Neon 콘솔 SQL 편집기 경로는 2026-12-06에 쓰지 않게 됐다. 작업 파일은 지웠다.

## 이전 경로 (2026-12-06까지)

이전 Neon 프로젝트에서 쓴 방법이다. 지금 운영에는 쓰지 않는다.

- **GitHub 비밀값과 Actions.** 릴리스 스크립트가 `gh workflow run migrate.yml`로 develop에서 작업을 불렀고, 비밀값 `NEON_OWNER_DATABASE_URL`이 없으면 `HELD`로 멈췄다. 사용자가 비밀값을 등록하지 않아 한 번도 운영에 적용하지 않았다. 작업 파일은 지웠다.
- **드리즐 기준선.** 이전 DB는 이전 도구로 036까지 적용돼 있어, 조정자가 `node scripts/apply-migrations.mjs --baseline 36`의 SQL을 편집기에서 한 번 실행해 001~036의 해시와 저널 시각만 기록했다. 새 DB는 빈 DB에 드리즐로 처음부터 적용해 기준선이 필요 없다. [시험](../verification/check_migration_tool.py)은 빈 DB에 드리즐로 적용한 DB, 이전 도구(`07a07cb`)로 036까지 적용하고 기준선을 넣은 뒤 037부터 적용한 DB, SQL 편집기 단계로 적용한 DB가 테이블·열·제약·인덱스·트리거·함수 본문·SECURITY DEFINER·권한·역할 설정·`schema_migrations`·드리즐 기록까지 같은지 계속 본다.
- **SQL 편집기.** `node scripts/apply-migrations.mjs --sql lq_web lq_inspector <지금 판본>`이 만든 단계(파일마다 트랜잭션 하나, 끝에 `-- lq:check` 확인 조회)를 [편집기 도구](../.agents/team/tools/neon_sql.py)로 Neon 콘솔에서 실행했다. 편집기는 문장 여러 개를 실행하면 마지막 SELECT의 행을 보여 주지 않았고, 2026-12-05·06에 커밋된 단계가 실패로 판정된 일이 있었다. 도구는 Run 뒤 새로 나온 줄과 행으로만 판정하고, 같은 창에 행이 없으면 새 창에서 확인 조회를 다시 실행하게 고쳤다(실제 편집기에서는 다시 돌리지 않았다). 결과 패널을 읽는 코드는 AppleScript 문자열 안의 `\n`이 줄바꿈으로 바뀌어 Safari에서 문법 오류였다. [Safari 도구](../.agents/team/tools/safari.py)가 이제 따옴표와 역슬래시를 그대로 넘긴다.

## 같은 통신망의 상한 조정 (2026-12-06 조정자 요청)

참가자 1,000명 측정 때는 같은 통신망에서 닉네임 로그인·복구가 시간당 1,000번, 휴대폰 점검의 사진 시험이 시간당 20번(전체 60번)이었다. 아래처럼 바꿨다. 지금 값은 [요청 상한](../WEB-ARCHITECTURE-CANON.md#요청-상한)에 있다.

| 상한 | 전 | 바꾼 값(시간당) |
| --- | --- | --- |
| 새 참가(`join`, 익명 계정을 만들 때만) | 3,000 | 3,000 |
| 닉네임 로그인·복구(`password`) | 1,000 | 5,000 |
| 같은 닉네임의 로그인·복구(`password_name`, 새로) | — | 20 |
| 휴대폰 점검 사진 시험(`check`) | 20 | 2,000 |
| 휴대폰 점검 전체(`checks`) | 60 | 3,000 |
| MCP 토큰 요청(`mcp_token`) | 120 | 3,000 |
| MCP 경로의 401(`mcp_unauthorized`) | 300 | 3,000 |
| 클라이언트 등록(`mcp_client`) | 300 | 300 |
| 수락 200, 사진 요청 600, 장소 제보 200, 닉네임 등록 60, MCP 도구 1분에 20번, 계획 60 | 같음 | 같음 |

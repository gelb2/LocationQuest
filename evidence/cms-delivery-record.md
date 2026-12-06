# CMS 납품 기능 작업 기록

[기록](../CANONICAL.md#문서-등급) · [PRD LQ-07](../PRD.md#첫-시험-범위) · [운영 CMS 정본](../OPERATOR-SECURITY-CANON.md) · [원천 자료 파이프라인](../SOURCE-PIPELINE-CANON.md) · [운영자 안내서](../OPERATOR-GUIDE.md)

2026-12-05부터 Candidate CMS 조사의 구현 권장 3·4·5·6·10번(예약 작업 기록, 운영 스위치, 운영 보고서, 초대 코드, 원천 판본 영향과 일괄 중지)과 운영 MCP 계획([참가자·운영자 AI 기획안](../research/USER-LLM-QUEST-REVIEW.md#9-담당별-개발-방향))의 C1·C3(장소 특징·행동 양식 표, 코스 조합기)을 만든 기록이다. 기능마다 바꾼 것, 시험한 조건과 결과, 운영 DB에 적용할 순서를 적는다.

## 운영 스위치 (마이그레이션 039)

- 바꾼 것: `/admin/settings`와 `PATCH /api/admin/settings`. 새 미션 발급 중지, 장소 제보 접수 중지, 사진 자동 승인 세 값을 최고관리자가 사유와 함께 바꾼다. 규칙은 [운영 스위치](../OPERATOR-SECURITY-CANON.md#운영-스위치).
- DB: 표 `operations_settings`(한 행, 기본값 발급·제보 받음, 자동 승인 켬)와 `operations_settings_audit`, 함수 `change_operations_settings`. `issue_next_quest`·`submit_place`에 스위치 조회를 넣고 `approve_located_evidence`를 다시 정의했다. 기존 행을 지우거나 고치는 문장은 없다. 기본값이 지금 동작과 같아 이전 코드와 함께 돈다.
- 시험(맥미니 일회용 PostgreSQL 16과 로컬 Next.js, [검사](../verification/check_operations_settings.py)): 같은 판본으로 동시에 두 번 저장하면 200 한 건·409 한 건, 사유 공백 400, 다른 출처 403, 발급 중지 중 수락 409 `ISSUANCE_PAUSED`와 발급 행 0건, 재개 뒤 같은 요청 키로 수락 201, 다시 멈춘 뒤 받은 미션 조회·재전송 200·촬영 세션 201, 공유 발급 잠금을 쥔 연결이 있는 동안 저장이 `lock_timeout`으로 기다림, 제보 중지 중 새 제보 409 `REPORTS_PAUSED`·이전 제보 재전송 200·장소 관리자 직접 공개 201, 자동 승인 끔에서 15m 안 사진 승인 0건·다시 켠 뒤 승인, 웹 실행 역할의 설정·기록 직접 변경 거절.
- 화면: 390px·1280px 캡처 4장 가로 넘침 0px. 참가자 화면에서 발급 중지 중 `미션 수락`을 누르면 `지금은 새 미션을 받을 수 없습니다. 잠시 뒤 다시 누르세요.`가 나왔다.

운영 DB 적용 전 조회:

```sql
SELECT (SELECT max(version) FROM schema_migrations) AS version, to_regclass('operations_settings') IS NULL AS not_yet;
```

적용은 [운영 DB 변경 스킬](../.agents/skills/apply-locationquest-migration/SKILL.md)의 4단계(`node scripts/apply-migrations.mjs --sql lq_web lq_inspector <판본>`)로 039와 `db/runtime-grants.sql`을 함께 실행한다. 적용 뒤 조회:

```sql
SELECT s.issuance_paused, s.reports_paused, s.auto_approve, s.revision,
  strpos(pg_get_functiondef('issue_next_quest(uuid,uuid,text,bytea)'::regprocedure), 'issuance_paused') > 0 AS issue_reads,
  strpos(pg_get_functiondef('submit_place(uuid,text,uuid,uuid,jsonb,text)'::regprocedure), 'reports_paused') > 0 AS report_reads,
  strpos(pg_get_functiondef('approve_located_evidence(integer)'::regprocedure), 'auto_approve') > 0 AS approval_reads,
  has_function_privilege('lq_web', 'change_operations_settings(uuid,integer,boolean,boolean,boolean,text)', 'EXECUTE') AS web_may_change,
  has_table_privilege('lq_web', 'operations_settings', 'UPDATE') AS web_may_write,
  (SELECT max(version) FROM schema_migrations) AS version
FROM operations_settings s;
```

기대값은 `f | f | t | 1 | t | t | t | t | f | 39`이다.

## 예약 작업 기록과 사진 다시 검사 (마이그레이션 044)

- 바꾼 것: 매시 작업(`/api/jobs/evidence`)이 실행마다 `job_runs`에 시작·끝·결과·건수·오류 코드·배포 판본을 남기고, 5분 임대로 한 번에 하나만 돈다. `/admin/jobs`(최고관리자·사진 심사자)와 `POST /api/admin/submissions/<사진>/inspection`(사진 심사자, `Idempotency-Key`). 규칙은 [예약 작업 기록](../OPERATOR-SECURITY-CANON.md#예약-작업-기록).
- DB: 표 `job_runs`, `evidence_job_retries`, 함수 `begin_job_run`·`finish_job_run`(사진 검사기 역할만), `retry_evidence_inspection`(웹 역할). 기존 행을 바꾸는 문장은 없다.
- 시험([검사](../verification/check_job_runs.py)): 실행 기록과 배포 판본 12자, 읽지 못한 사진이 있는 실행의 `partial`, 할 일 없는 실행의 `succeeded`, 임대 중 두 번째 실행 `{"skipped": true}`·실행 중 행 1개, 임대가 지난 실행의 `failed`/`lease_expired`, 검사기 권한을 뺐을 때 `failed`/`42501`. 재시도 한도를 넘긴 사진에 다른 키 두 요청을 동시에 보내 200 한 건·409 한 건, 이긴 키를 다시 보내 `replay`, 역할 없음·최고관리자 403, 웹 역할의 `job_runs` 쓰기 거절.

운영 DB 적용 전 조회:

```sql
SELECT (SELECT max(version) FROM schema_migrations) AS version, to_regclass('job_runs') IS NULL AS not_yet,
  (SELECT count(*) FROM evidence_jobs WHERE state = 'failed') AS failed_jobs;
```

적용 뒤 조회(기대값 `t | t | t | f | 0 | 45`, 마지막 값은 045까지 적용했을 때):

```sql
SELECT has_function_privilege('lq_inspector', 'begin_job_run(text,text,integer)', 'EXECUTE') AS worker_may_begin,
  has_function_privilege('lq_web', 'retry_evidence_inspection(uuid,uuid,text)', 'EXECUTE') AS web_may_retry,
  has_table_privilege('lq_web', 'job_runs', 'SELECT') AS web_may_read,
  has_table_privilege('lq_web', 'job_runs', 'INSERT') AS web_may_write,
  (SELECT count(*) FROM job_runs) AS runs, (SELECT max(version) FROM schema_migrations) AS version;
```

배포 뒤 다음 매시 17분 실행이 끝나면 `SELECT status, processed, failed, deployment FROM job_runs ORDER BY started_at DESC LIMIT 1;`로 행 하나가 생겼는지 본다.

## 원천 판본 영향과 일괄 새 발급 중지 (마이그레이션 045)

- 바꾼 것: 판본 화면의 `공개 장소에 미치는 영향`과 `POST /api/admin/places/availability-batch`(장소 관리자, 50곳까지). 장소 하나의 중지(`PATCH /api/admin/places/<장소>/availability`)도 중지와 진행 중 미션 취소를 한 함수에서 한다. 규칙은 [새 판본의 영향](../SOURCE-PIPELINE-CANON.md#새-판본의-영향과-일괄-새-발급-중지).
- DB: 함수 `set_place_availability`, `pause_places`. 기존 함수 `change_place_availability`·`cancel_place_missions`는 그대로 두어 이전 코드도 돈다.
- 시험([검사](../verification/check_place_batches.py)): 장소 둘 가운데 하나의 판본이 다르면 409와 그 장소 ID, 두 곳 모두 그대로; 세 곳 함께 멈춤과 기록 3행; 다시 보내면 `unchanged`; `quest_events` 쓰기를 막은 상태에서 미션까지 멈추면 503이고 장소는 `active`, 미션은 `issued` 그대로; 일괄 중지에서 진행 중 미션 취소 1건 이상(되돌린 트랜잭션).

적용 뒤 조회(기대값 `t | t | f`):

```sql
SELECT has_function_privilege('lq_web', 'set_place_availability(uuid,uuid,boolean,text,boolean)', 'EXECUTE'),
  has_function_privilege('lq_web', 'pause_places(uuid,uuid[],uuid[],text,boolean)', 'EXECUTE'),
  has_function_privilege('lq_inspector', 'pause_places(uuid,uuid[],uuid[],text,boolean)', 'EXECUTE');
```

## 프로그램 운영 보고서와 CSV (DB 변경 없음)

- 바꾼 것: `/admin/reports`와 `GET /api/admin/reports/program?programId&from&to[&format=csv]`(게시자·최고관리자). 규칙은 [프로그램 운영 보고서](../OPERATOR-SECURITY-CANON.md#프로그램-운영-보고서). 웹 실행 역할이 이미 읽는 표만 읽는다.
- 시험([검사](../verification/check_program_reports.py)): 참가자 넷 가운데 셋이 기간에 받은 미션 3·승인 1·건너뜀 1·시간 초과 1을 같은 조건의 직접 SQL 집계와 대조했다. 다음 날 0시(한국 시간)에 받은 미션은 빠지고 다음 날까지 넓히면 4가 됐다. 다른 프로그램의 미션은 섞이지 않았다. JSON과 CSV에 참가자 계정 ID 4개와 닉네임이 없었다. 프로그램 이름 `=HYPERLINK(...)`는 CSV에서 `'=HYPERLINK`로 바뀌고 `=`·`+`·`-`·`@`로 시작하는 칸이 없었다. CSV는 BOM과 CRLF, `private, no-store`, 내려받기 1건이 `operator_access`에 남았다. 사진 심사자 403, 최고관리자 200.

## 프로그램 초대 코드 (마이그레이션 046)

- 바꾼 것: `/admin/programs`의 초대 코드 목록·만들기·취소(최고관리자), `POST /api/admin/programs/<프로그램>/invites`, `DELETE …/invites/<코드>`, 참가자의 `/account/join`과 `POST /api/programs/join`. 규칙은 [초대 코드](../OPERATOR-SECURITY-CANON.md#초대-코드).
- DB: 표 `program_invites`(코드는 HMAC-SHA256만), `program_invite_redemptions`, `program_invite_failures`, 함수 `create_program_invite`·`revoke_program_invite`·`redeem_program_invite`·`program_invite_state`. 웹 실행 역할은 `program_invites`의 해시 열을 읽지 못한다.
- 시험([검사](../verification/check_program_invites.py)): DB 어디에도 코드 평문이 없고 저장값이 평문 SHA-256과도 다름, 같은 요청 번호 재사용 409, 세션 없는 방문자의 틀린 코드에 계정 0개, 맞는 코드로 익명 계정 참가와 코스 주소, 같은 계정 재사용 200·사용 수 그대로, 남은 1자리에 동시 2명 → 201 한 건·409 한 건, 사용 수 2/2, 만료·취소 코드 410, 틀린 코드 10번 뒤 429, 참가 화면 응답의 스크립트 nonce.

운영 DB 적용 뒤 조회(기대값 `t | f | t | 0 | 46`):

```sql
SELECT has_function_privilege('lq_web', 'redeem_program_invite(uuid,bytea)', 'EXECUTE'),
  has_column_privilege('lq_web', 'program_invites', 'code_digest', 'SELECT'),
  has_column_privilege('lq_web', 'program_invites', 'used_count', 'SELECT'),
  (SELECT count(*) FROM program_invites), (SELECT max(version) FROM schema_migrations);
```

## 장소 특징·행동 양식(마이그레이션 047)과 코스 조합기

- 바꾼 것: 조정자가 맡긴 운영 MCP 계획 C1·C3. 표 `place_features`·`action_templates`(양식 6개, 4개 사용), 후보 승인 때 시설 특징을 만드는 트리거와 기존 승인 후보의 채우기, 장소 화면의 특징 목록·현장 확인·추가(장소 관리자), `/admin/quests/compose`와 `POST /api/admin/sources/compose`(미리보기)·`…/compose/draft`(초안 저장, 퀘스트 편집자). 규칙은 [장소 특징과 행동 양식](../SOURCE-PIPELINE-CANON.md#장소-특징과-행동-양식)과 [코스 조합기](../SOURCE-PIPELINE-CANON.md#코스-조합기).
- 기존 행: 바꾸지 않는다. 마이그레이션이 이미 공개한 후보의 시설을 새 표에 넣는다(`SELECT candidate_features(...)`).
- 시험([검사](../verification/check_features_composer.py)): 원천 시험이 승인한 공원의 시설 특징이 `자료만`과 원본 번호로 생김, 다른 장소 경로 404, 동시 현장 확인 2건 중 1건 반영과 판본 +1, 현장 특징 추가·중복, 웹 역할의 직접 변경 거절. 등록 코스 17개의 `gyeongan` 132곳에서 60분 예산 조합이 같은 요청에 같은 해시, 정류장 절반 이하·첫 장소는 정류장 아님·장소 중복 없음, 정류장 0%와 한 종류 거르기, 미리보기 뒤 초안 수 그대로, 다른 해시로 저장 409, 저장 201·재전송 200, 초안 미션의 장소·제한 시간이 미리보기와 같음. 로컬 앱에서 미리보기 응답까지 117~187ms.

운영 DB 적용 뒤 조회(기대값 `4 | t | f | <승인 후보에서 만든 시설 수> | 47`):

```sql
SELECT (SELECT count(*) FROM action_templates WHERE active), has_function_privilege('lq_web', 'check_place_feature(uuid,uuid,integer,text)', 'EXECUTE'),
  has_table_privilege('lq_web', 'place_features', 'INSERT'), (SELECT count(*) FROM place_features), (SELECT max(version) FROM schema_migrations);
```

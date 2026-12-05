# CMS 납품 기능 작업 기록

[PRD LQ-07](../PRD.md#첫-시험-범위) · [운영 CMS 정본](../OPERATOR-SECURITY-CANON.md) · [원천 자료 파이프라인](../SOURCE-PIPELINE-CANON.md) · [운영자 안내서](../OPERATOR-GUIDE.md)

2026-12-05부터 Candidate CMS 조사의 구현 권장 3·4·5·6·10번(예약 작업 기록, 운영 스위치, 운영 보고서, 초대 코드, 원천 판본 영향과 일괄 중지)을 만든 기록이다. 기능마다 바꾼 것, 시험한 조건과 결과, 운영 DB에 적용할 순서를 적는다.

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

# 시간 제한 퀘스트·사진 인증 구현 정본

2026-12-02 · LocationQuest 첫 웹판의 API·상태·DB 기준

**참가자가 시작을 누르면 서버에서 발급과 마감을 기록한다. 사진은 비공개 저장소에 올리고, 서버가 마감 안에 접수 영수증을 저장하면 제출이 성립한다.** 파일 검사와 운영자 심사는 마감 뒤에도 가능하다. 장소·상품 버전, 중복 규칙, 위치 정책과 보상 원칙은 [퀘스트 발급·사진 인증 정본](QUEST-SYSTEM-CANON.md)에 따른다. 소스 구조는 [Next.js·React 웹 구조 정본](WEB-ARCHITECTURE-CANON.md)에 있다.

## 1. 사용자 흐름과 마감

1. **시작 전.** 코스 안내, 제한 시간, 촬영·위치 권한이 필요할 수 있다는 점을 보여 준다. 페이지 열람이나 새로고침으로 시간을 시작하지 않는다.
2. **시작.** 사용자가 시작 버튼을 누르면 서버가 중복 검사를 마친 후 DB 시각을 읽는다. 발급 시각과 제한 시간으로 마감을 정하고 장소·촬영점·증빙 정책·표시 문구를 저장한다. 같은 발급을 다시 조회하거나 요청을 재전송해도 마감은 그대로다.
3. **촬영.** 발급이 열려 있을 때 서버가 사용자·발급에 속한 촬영 세션을 만든다. 브라우저는 카메라와 위치 권한을 각각 처리한다. 위치가 없거나 정확도가 낮으면 재측정 또는 수동 심사로 안내한다. 위치 분류와 EXIF는 현장 방문과 사진의 의미를 확인하는 보조 신호다.
4. **파일 전송과 접수.** 브라우저가 사진 한 장을 지정된 비공개 객체 키에 직접 올린다. 서버가 완료된 객체를 확인하고 마감 안에 제출 확정을 기록한다. 업로드가 끝나도 접수 영수증을 받기 전에는 화면에 제출 완료를 표시하지 않는다. 접수 뒤 연결이 끊기면 같은 요청 키로 재시도하거나 현재 상태를 다시 읽는다.
5. **검사와 심사.** 비동기 작업이 원본 파일의 형식·크기·치수, SHA-256, EXIF와 위치 근거를 검사하고 메타데이터를 제거한 검수용 미리보기를 만든다. 동일 해시는 재사용 검토 신호로 남긴다. 운영자가 해당 미션의 위치·행동·사진 조건을 확인해 성공, 실패 또는 보류를 기록한다. 마감 전에만 재촬영을 허용한다. 조건 불일치 또는 증빙을 바꾼 AI 편집이 확인되면 실패를 기록한다.

화면은 서버 응답의 `serverNow`와 `deadlineAt`에 맞춰 남은 시간을 표시한다. 응답을 받았을 때의 `performance.now()`를 기준으로 경과분을 빼고, 화면 복귀·네트워크 재연결·타이머 0에서 상태를 다시 읽는다. 네트워크 지연으로 화면과 서버 판단이 다를 수 있다. 0이면 상태를 확인하고, 이미 접수한 요청의 영수증은 마감 뒤에도 복구할 수 있다. 브라우저 시각·화면 상태는 DB 상태를 바꾸지 않는다.

### 타이머와 만료 처리의 부하 기준

**초 표시 갱신은 브라우저 메모리에서 끝난다. 최초 조회가 끝난 뒤 카운트다운만 표시하는 동안 추가 API 호출·DB 조회·DB 쓰기는 각각 0건이다.** DB에는 발급 시각과 마감 시각을 저장한다. 초마다 갱신하는 남은 시간 컬럼, 퀘스트별 예약 작업, 타이머 신호용 HTTP 폴링을 만들지 않는다. 화면 복귀·재연결·마감 도달처럼 상태 변화가 있을 때만 현재 상태를 조회한다. 같은 순간의 조회는 합치고, 재연결이 몰리면 간격을 분산한다. 마감 도달 조회는 읽기 전용이며 화면을 닫아 둔 발급도 제출 시각 검사에서 만료로 처리된다.

제출 확정과 다음 발급은 대상 발급 행만 확인한다. 만료 상태의 일괄 기록이 필요하면 공유 작업에서 마감 인덱스를 따라 제한된 행만 가져온다. 마감 시각은 배치마다 DB에서 한 번 읽어 `$1`로 전달한다. `$2`는 한 트랜잭션에서 처리할 최대 행 수다.

```sql
CREATE INDEX quest_issues_expiry_queue
ON quest_issues (deadline_at, issue_id)
WHERE state IN ('issued', 'needs_resubmission');

SELECT issue_id
FROM quest_issues
WHERE state IN ('issued', 'needs_resubmission')
  AND deadline_at < $1
ORDER BY deadline_at, issue_id
LIMIT $2
FOR UPDATE SKIP LOCKED;
```

같은 트랜잭션에서 현재 상태를 확인한 뒤 미접수 발급은 만료시킨다. 재촬영이 필요하지만 기한이 끝난 발급은 기존 영수증과 실패 사유를 보존한다. 정상 접수된 심사 대기 건은 이 배치의 대상에서 제외한다. 제출이 잠근 행은 다음 배치에서 다시 본다. 사용자 접수 경로는 잠긴 행을 건너뛰지 않고, 잠금 시간 제한과 재요청 키를 적용한다. 일괄 작업 당 처리 시간과 행 수를 제한해 접수 트래픽과 연결을 나누고, 작업이 밀려도 마감 판정은 정상 요청 경로에서 유지한다. [PostgreSQL 부분 인덱스](https://www.postgresql.org/docs/16/indexes-partial.html) · [PostgreSQL 행 잠금과 SKIP LOCKED](https://www.postgresql.org/docs/16/sql-select.html)

## 2. API 계약

요청·응답 시각은 UTC ISO 8601로 표시한다. DB에서만 받은 값으로 마감을 비교하며 SQL의 시각 정밀도를 유지한다. HTTP 본문에서 계정·역할·가격·마감 값을 받지 않는다. 모든 발급·접수·심사 쓰기는 세션과 소유권 또는 운영자 역할을 확인한다.

| 메서드와 경로 | 요청과 응답 |
| --- | --- |
| `POST /api/runs/[runId]/quests` | 명시적 시작 또는 다음 퀘스트 요청. `Idempotency-Key` 헤더를 보낸다. 첫 발급은 `201`, 재전송은 `200`과 기존 퀘스트다. 열린 퀘스트를 안내한 요청도 그 발급에 연결해, 나중에 같은 요청을 재전송하면 같은 발급을 반환한다. |
| `GET /api/quests/[issueId]` | 본인 퀘스트의 `issueId`, 상태·버전, `serverNow`, `deadlineAt`, 행동·촬영 조건, 최근 접수 영수증과 공개 사유를 반환한다. 만료 작업이 늦어도 현재 DB 시각을 반영해 새 제출 가능 여부를 알려 준다. |
| `POST /api/quests/[issueId]/capture-sessions` | 촬영 세션을 요청한다. 재시도에는 같은 요청 키를 쓴다. 서버는 세션 ID·만료 시각과 지정 파일에만 쓸 수 있는 짧은 업로드 권한을 돌려준다. 필요 시 아직 유효한 동일 세션의 권한만 다시 발급한다. 위치·사진 파일은 이 요청의 본문에 넣지 않는다. |
| `POST /api/quests/[issueId]/submissions` | `Idempotency-Key`, 촬영 세션 ID, 필요한 경우 기기 위치·정확도·측정 시각을 보낸다. 서버는 촬영 세션에 등록된 객체를 확인한다. 첫 접수는 `201`, 같은 내용의 재전송은 `200`과 같은 `submissionId`·`acceptedAt`을 반환한다. |
| `POST /api/admin/submissions/[id]/review` | 운영자 인증, 심사 대상 ID, 기대하는 발급 상태 버전, 판정·사유와 요청 키를 확인한다. 새 판정과 변경 이력을 한 트랜잭션에 저장한다. |
| `GET /api/evidence/[fileId]/preview` | 본인의 증빙 또는 심사 권한이 있는 항목으로 제한한다. 파일 원본이나 저장소 전역 읽기 권한은 내려주지 않는다. |

권한이 없으면 `401` 또는 자원 노출을 피하는 `404`를 적용한다. 운영 기능 자체에 역할이 없으면 `403`을 적용한다. `409`는 `DEADLINE_PASSED`, `UPLOAD_NOT_READY`, `CAPTURE_EXPIRED`, `STATE_CHANGED`, `IDEMPOTENCY_CONFLICT`처럼 화면이 처리할 수 있는 사유를 반환한다. 요청 형식 오류는 `400`, 파일·본문 용량 초과는 `413`, 지원하지 않는 형식은 `415`로 처리한다. 저장소의 일시 오류는 재시도 가능한 오류로 전달한다. 새 상태 응답마다 서버 시각을 다시 보내며 이미 확정된 마감과 영수증 시각은 유지한다.

## 3. 저장 데이터와 상태 전이

| 테이블 | 첫 구현 필드와 제약 |
| --- | --- |
| `quest_issues` | `issue_id`, `participation_id`, `run_id`, `quest_identity_id`, 버전 고정 참조·표시 문구, `started_at timestamptz`, `deadline_at timestamptz`, `state`, `state_version`. `deadline_at > started_at`. 프로그램 범위의 참여자와 의미 ID를 유일하게 관리한다. |
| `quest_start_requests` | `participation_id`, `request_key`, `request_digest`, 반환할 `issue_id`. `UNIQUE(participation_id, request_key)`. 참여 행을 잠근 발급 트랜잭션에서 저장한다. |
| `capture_sessions` | `capture_session_id`, `issue_id`, `created_at`, `expires_at`, 예상 객체 키, `state`, 요청 키·해시. 외부 경로는 서버가 결정하고 세션 만료는 퀘스트 마감 이내로 제한한다. 한 발급에 현재 사용 가능한 촬영 세션은 하나다. |
| `quest_submissions` | `submission_id`, `issue_id`, `capture_session_id`, `attempt_no`, `request_key`, `request_digest`, `accepted_at timestamptz`, `status`. `UNIQUE(issue_id, request_key)`, `UNIQUE(issue_id, attempt_no)`, `UNIQUE(capture_session_id)`. 제출의 세션이 같은 발급에 속하도록 복합 외래 키를 둔다. |
| `evidence_files` | `file_id`, `submission_id`, 비공개 객체 키와 불변 버전, 실제 형식·크기·해시, 검수용 미리보기 참조, 삭제 기한과 검사 상태. MVP는 접수마다 사진 하나를 연결한다. 객체 키·버전의 재연결을 유일 제약으로 막는다. |
| `evidence_observations` | `observation_id`, `submission_id`, 기기 보고 위치·정확도·보고 시각 또는 제한된 EXIF, 거리 구간, 정책 버전, 검사 시각. 원본 좌표·EXIF 접근을 통제하고 보존 기한과 파생 결과를 구분한다. |
| `evidence_jobs` | `job_id`, `submission_id`, `job_type`, `state`, 시도 횟수·예약/임대 시각, 오류 종류. `UNIQUE(submission_id, job_type)`로 같은 검사 작업을 중복 등록하지 않는다. |
| `quest_reviews`, `quest_events` | 담당자와 대상 제출, 요청 키·해시, 판정 사유·정책·시각, 상태 변경 전후와 버전. 새 심사·재심은 행을 추가해 이력을 보존한다. |

발급 상태는 `issued → in_review → approved | failed | needs_resubmission`으로 관리한다. 센서 신호가 불확실하지만 사진을 더 볼 필요가 있으면 `in_review`에서 공개 사유를 표시한다. `needs_resubmission → in_review`는 기한 안에 새 촬영 세션으로 다시 접수했을 때만 허용한다. 기존 영수증과 파일은 남기고 최신 접수만 심사 대상으로 삼는다. 제출이 없는 발급은 `expired`, 진행 불가 장소 등 운영자 중지는 `cancelled`를 기록한다. 이미 받은 파일이 명확히 부적합하고 재촬영 기한이 지났다면 기존 접수 이력을 남기고 `failed`로 기록한다. 재시도 가능한 작업 오류는 파일 오류와 구분해 처리 중으로 남긴다.

```sql
CREATE UNIQUE INDEX quest_issues_one_open_per_participation
ON quest_issues (participation_id)
WHERE state IN ('issued', 'in_review', 'needs_resubmission');
```

첫 MVP에서 심사 대기는 열린 발급에 포함된다. 같은 참여에서 다른 퀘스트를 동시에 시작하면 서버가 기존 발급을 안내한다. 심사가 끝나야 다음 발급을 진행한다. 기존 만료가 저장되지 않은 경우 다음 발급이 참여 행→발급 행 순으로 잠근 뒤 만료를 기록할 수 있다. 저장과 조회 모두 이 규칙을 적용한다.

## 4. 제출 확정 트랜잭션

`finalize-submission.ts`가 조합하고 저장소가 같은 PostgreSQL 연결에서 실행한다. 업로드 검증과 DB 권한·마감 검사를 모두 통과해야 접수한다.

1. 권한과 입력을 확인한다. 이미 그 요청 키로 접수했다면 요청 본문을 정규화해 저장한 해시와 비교하고 기존 영수증 또는 충돌을 반환한다. 새 접수라면 서버가 정한 키의 실제 객체 완료·크기·형식 힌트와 불변 버전을 조회한다. 파일 또는 객체 저장소 네트워크 호출은 DB 잠금 전에 한다.
2. 트랜잭션에서 **발급 행 → 촬영 세션 행** 순서로 잠근다. 권한과 요청 키를 다시 확인한다. 잠금을 얻고 기존 결과를 확인한 뒤 `clock_timestamp()` 값을 하나 읽는다. 발급과 세션이 유효하고 이 시각이 두 기한 이하면 허용한다. 같은 시각은 포함한다. 만료 작업도 발급 행을 잠그고 배치 기준 시각이 `deadline_at`을 지난 뒤 정책에 맞게 상태를 정리한다. [PostgreSQL 현재 시각](https://www.postgresql.org/docs/16/functions-datetime.html#FUNCTIONS-DATETIME-CURRENT) · [PostgreSQL 행 잠금](https://www.postgresql.org/docs/16/explicit-locking.html#LOCKING-ROWS)
3. 영수증과 객체 참조, 필요한 위치 관측, 검사 작업, 상태 변경·이력을 한 트랜잭션에서 기록한다. 촬영 세션을 사용 완료 처리한다. 커밋된 영수증의 `accepted_at`은 2단계에서 읽은 시각이다. 한 기록이라도 실패하면 모두 롤백한다. 실패 응답에서 아무 변화가 없었다고 단정하기 전에 같은 요청 키로 결과를 조회한다.
4. 작업은 커밋 뒤 처리한다. 작업 임대가 끝나 재실행되더라도 같은 접수 ID의 검사 결과와 파일을 중복 등록하지 않는다. 파일 불변성을 공급사가 보장할 수 없으면 확정 전 서버가 전용 불변 키로 옮기고 그 객체를 등록한다. 파일 정리 작업은 세션과 접수 참조를 확인한다. 사용 가능한 세션과 접수된 객체는 보존한다. 미접수 세션이 만료되고 업로드 권한도 끝난 뒤 미접수 객체를 정리한다.

DB 안에서는 잠금과 재전송 확인 뒤 아래처럼 시각을 한 번 읽고 두 기한과 비교한다. 발급 상태와 세션 소유권은 같은 트랜잭션에서 별도로 확인한다.

```sql
WITH decision AS MATERIALIZED (SELECT clock_timestamp() AS checked_at)
SELECT checked_at,
       checked_at <= q.deadline_at AND checked_at <= s.expires_at AS on_time
FROM decision
JOIN quest_issues q ON q.issue_id = $1
JOIN capture_sessions s ON s.issue_id = q.issue_id AND s.capture_session_id = $2;
```

시각 비교를 앱의 `Date` 변환으로 수행하면 DB보다 낮은 정밀도로 비교할 수 있다. 결정 시각과 기한 비교는 DB 안에서 한 번 수행한다. 파일 검사 전 접수 영수증은 수신 확인을 의미하며 성공 판정은 운영자가 남긴다.

## 5. 첫 구현에서 확인할 결과

| 경계 | 확인 결과 |
| --- | --- |
| 시작과 타이머 | 새로고침·화면 복귀·두 기기 요청에도 한 발급에 같은 마감을 표시한다. 마감 직전·동일 시각·직후와 잠금 대기 중 마감 경과를 각각 검사한다. |
| 타이머 부하 | 처음 화면을 연 뒤 타이머만 표시하는 구간의 API·DB 조회·쓰기가 각각 0건인지 확인한다. 만료 정리와 마감 직전 제출을 겹쳐 쿼리·변경 행 수와 제출 지연을 기록한다. |
| 업로드와 재시도 | 저장 완료 전 확정, 통신 중단, 확정 응답 유실, 다른 사용자의 촬영 세션이나 사진 읽기, 파일 형식·크기 오류를 확인한다. 마감 뒤 재전송은 기존 영수증을 돌려준다. |
| 위치와 심사 | 권한 거부·오래된 위치·실내 오차·좌표 불일치에서 올바른 화면을 제공한다. 첫 시험의 30m 기준 보정과 카메라 재진입은 iOS·Android에서 확인한다. |
| DB 적재와 동시성 | 발급·제출·만료·심사를 두 연결에서 겹쳐 본다. 발급 유일 제약, 같은 촬영 세션 재사용 차단, 접수·작업·이력의 동시 커밋과 오류 롤백을 확인한다. |
| 구조와 화면 | Next 빌드에서 DB 모듈이 브라우저에 포함되지 않는지 확인한다. 시작→촬영→접수→심사→재조회 동선을 로컬에서 실행한다. |

2026-12-02에 문서의 부분 유일 인덱스와 마감 비교 SQL을 로컬 PostgreSQL 16.13의 임시 DB에 실행했다. 심사 중에는 다음 발급이 차단됐고 승인 뒤에는 허용됐다. 고정 시각으로 마감 직전과 정확한 마감은 허용, 1마이크로초 초과와 촬영 세션 만료는 차단되는 결과를 확인했다. 잠금을 확보한 뒤의 실제 DB 시각으로 이미 지난 마감도 차단했다. 임시 DB는 정리했다.

같은 로컬 PostgreSQL에서 발급 합성 행 121,200건으로 만료 배치 조회를 검사했다. 실행 계획은 마감 부분 인덱스를 사용했다. 조회 한도 100건을 지켰고 다른 연결이 잠근 첫 행을 건너뛰어 다음 100건을 반환했다. 임시 DB는 정리했다. 이 검사는 배치 조회에 한정되며 실제 서비스의 처리량은 측정하지 않았다.

[기존 동시 발급·수령 검사](evidence/quest-concurrency-probe-20261202.json)는 별도 합성 실험이다. 실제 Next.js 코드, 잠금 대기 중 마감 경과, 파일 전송·심사, 휴대폰 시험은 검증 전이다.

# 서버 작업 기록

[LocationQuest PRD](../PRD.md)

## 순위와 완료 기록 조회

2026-12-05. 화면은 아래 함수를 서버 컴포넌트에서 바로 부르거나 API로 읽는다. 함수는 `@/entities/quest/web.server`에서 가져온다.

| 함수 | API | 반환 |
| --- | --- | --- |
| `questRanking(accountId \| null, runId?)` | `GET /api/rankings`, `GET /api/rankings?course=<코스 ID>` | `{ rank, name, done, me }[]`. 앞의 20명과 본인이다. 볼 수 없는 코스는 함수가 `undefined`, API가 404를 준다. API는 `{ entries }`로 감싼다. |
| `participantRecord(accountId)` | `GET /api/me/record` | `{ done, courses, averageSeconds, currentStreak, bestStreak, days: { date, done }[] }`. `courses`는 모두 완료한 코스 수, `averageSeconds`는 수락부터 사진 접수까지의 평균, `days`는 최근 84일 가운데 완료한 날이다. 세션이 없으면 API가 401을 준다. |

익명 참가자의 이름은 `참가자 3F9A` 형식이다. DB 변경 없이 기존 웹 권한으로 조회한다. [순위 시험](../verification/check_ranking.py)

참가자 5천 명, 발급 10만 건, 사진 9만 건을 넣은 일회용 PostgreSQL 16에서 전체 순위 응답의 중앙값은 27ms, 코스 순위는 21ms, 본인 기록은 1.5ms였다. 맥미니에서 15번씩 잰 값이다. [규모 측정](../verification/measure-scale.py)

## 여러 지역의 장소와 코스 등록

2026-12-05. 등록 명령이 폴더를 받아 여러 지역을 한 번에 등록·갱신·중지한다. 앞 판은 파일 하나만 받았고 장소 좌표를 고쳐 다시 실행하면 `idempotency_conflict`로 멈췄다. 다른 운영자가 실행하면 같은 장소가 새로 생겼다. 이제 자료 제공처와 원본 번호로 같은 장소를 찾는다. 맥미니의 일회용 PostgreSQL에서 20개 지역 1,000곳을 1.2초에 등록했고, 다시 실행한 0.9초 동안 장소와 코스가 늘지 않았다. Neon에 원격으로 연결한 시간은 재지 않았다. [등록 명령](../scripts/register-area-course.mjs) · [등록 시험](../verification/check_area_course.py) · [사용법](../QUEST-COURSE-CANON.md#여러-지역-한-번에-등록)

## 유휴 DB 연결 종료

DB가 유휴 연결을 끊으면 연결 풀의 오류를 받는 코드가 없어 Node의 처리되지 않은 예외가 됐다. 끊긴 연결마다 DB 주소와 계정 이름이 든 객체를 약 240줄씩 로그에 남겼다. 오류 코드 한 줄만 남기도록 바꿨다. 연결 네 개를 끊은 뒤 보낸 요청 6건이 모두 성공했다. Neon에서 유휴 복귀 시간을 재지는 않았다. [연결 풀](../src/shared/server/postgres.ts) · [시험](../verification/check_service_health.py)

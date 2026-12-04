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

## 사진 승인 조회와 운영 점검

2026-12-05. 참가자 5천 명, 발급 10만 건, 사진 9만 건을 넣은 일회용 PostgreSQL 16에서 15번씩 잰 중앙값이다. 앞의 값은 마이그레이션 024, 뒤의 값은 025다.

| 조회 | 024 | 025 |
| --- | --- | --- |
| 사진 자동 승인 | 80ms | 8ms |
| 운영 심사 목록 | 7.6ms | 0.4ms 미만 |
| 모은 점수 | 3.5ms | 0.3ms 미만 |
| 미접수 사진 찾기 | 5.7ms | 0.04ms |

대기 사진 인덱스만 추가하면 자동 승인이 3.2초로 늘었다. 같은 사진을 찾는 인덱스를 함께 넣어 해결했다. 순위 조회용 인덱스 두 개는 27ms에서 줄어들지 않아 넣지 않았다. 10만 건의 DB 크기는 176MB였다. [마이그레이션 025](../db/migrations/025_operations.sql) · [규모 측정](../verification/measure-scale.py)

사진 저장소가 잠깐 실패하면 다음 사진이 접수되거나 매시 예약 작업이 돌 때까지 판정이 멈췄다. 이제 같은 요청이 11초와 21초 뒤 다시 검사한다. 미리보기 폴더 쓰기를 4초 동안 막은 시험에서 접수 11초 뒤 자동 승인됐다.

장소를 고쳐 코스가 새 판본이 되어도 이미 완료한 장소 수와 코스 순위가 유지된다. 빈 DB와 024까지 적용한 DB에서 [적용 명령](../scripts/apply-migrations.mjs)을 실행해 둘 다 025가 됐다. Neon에는 적용하지 않았다.

## 장소별 결과와 참가자 화면 보안

2026-12-05. `placeOutcomes(days = 30)`와 `GET /api/admin/place-outcomes`가 장소마다 발급·승인·시간 초과·심사 대기 수, 접수한 사진 수, 반경 15m 밖에서 찍은 수, 촬영 거리와 걸린 시간의 중앙값을 준다. 장소 관리자만 볼 수 있다. 반경 밖 사진이 많은 장소가 앞에 온다. 공개 지도에서 가져온 촬영 지점 가운데 실제 입구와 어긋난 곳을 고를 때 쓴다. 발급 10만 건에서 약 220ms가 걸렸다.

| 반환 항목 | 뜻 |
| --- | --- |
| `id`, `name`, `areaCode` | 장소 |
| `issued`, `approved`, `expired`, `waiting` | 발급, 승인, 시간 초과, 심사 대기 |
| `photos`, `outsideRadius`, `distanceMeters`, `seconds` | 접수한 사진, 반경 밖 사진, 거리 중앙값(m), 수락부터 접수까지 중앙값(초) |

참가자 화면도 운영 화면처럼 응답마다 지정한 스크립트만 실행한다. Chrome 시험 카메라로 참가·촬영·제출·승인·보상까지 실행했고 차단된 자원은 없었다. 미리 만든 정적 페이지는 응답별 값을 넣을 수 없어 대상에서 뺐다. 처음에 모든 화면에 적용했을 때 404 화면의 스크립트가 막혀 범위를 줄였다. 새 화면을 요청마다 그린다면 [대상 목록](../src/proxy.ts)에 추가한다.

서버 오류 로그에 오류 종류만 남아 원인을 찾을 수 없었다. 입력값이 들어갈 수 있는 메시지는 빼고 DB 오류 코드와 처리 함수 이름을 함께 남긴다.

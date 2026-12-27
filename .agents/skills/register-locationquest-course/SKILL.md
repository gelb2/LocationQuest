---
name: register-locationquest-course
description: develop이나 main에 들어간 LocationQuest 코스 파일(db/places/*.json)을 운영 DB(Vercel이 관리하는 Neon)에 넣을 때 쓴다. 조정자의 맥에서 vercel env run으로 등록 명령을 직접 연결로 실행해 미리 보고, 저장하고, 모든 장소가 kept이고 코스가 existing으로 나올 때까지 반복한다.
---

# 코스 운영 등록

[안내](../../../CANONICAL.md#문서-등급) · [LocationQuest PRD LQ-02](../../../PRD.md#첫-시험-범위) · 규칙: [여러 지역 한 번에 등록](../../../QUEST-COURSE-CANON.md#여러-지역-한-번에-등록) · [장소의 출처](../../../PLACE-DATA-CANON.md#공개-자료로-만든-장소의-출처) · [DB 연결 권한](../../../OPERATOR-SECURITY-CANON.md#db-연결과-운영-출시) · [Vercel이 관리하는 Neon](../../../INFRASTRUCTURE-MIGRATION-CANON.md#vercel이-관리하는-neon) · [조정자 안내](../../team/COORDINATOR.md)

조정자가 사용자의 확인을 받은 뒤, 등록할 판본(보통 main)을 받은 기준 폴더에서 한다. 작업 에이전트는 운영 DB를 건드리지 않는다. 소유자 주소는 `vercel env run`이 자식 명령에만 넘기고, 등록 명령은 주소 대신 변수 이름과 오류 코드만 출력한다. 2026-12-06까지 쓴 SQL 편집기 방식(`--sql`·`--state`)은 운영에 쓰지 않는다.

`<등록 계정 ID>`는 장소 관리(`place_admin`)와 게시(`quest_publisher`) 역할을 함께 가진 운영자 계정의 ID다. 2026-12-06 운영 DB는 등록 전용 익명 계정으로 코스 17개와 장소 132곳을 등록했고, 같은 날 055가 그 역할을 운영자 계정 `op-e0ec472a`로 옮겼다. 055 뒤 참가자 계정에는 운영 역할이 없다. 등록 계정 ID는 읽기 전용 세션으로 찾는다.

```sh
vercel env run -e production -- sh -c 'PGOPTIONS="-c default_transaction_read_only=on" psql "$LQ_NEON_DATABASE_URL_UNPOOLED" -XAt -c "SELECT o.account_id, o.username FROM operator_accounts o JOIN account_roles r USING (account_id) WHERE r.role IN ('\''place_admin'\'', '\''quest_publisher'\'') GROUP BY o.account_id, o.username HAVING count(*) = 2 ORDER BY o.username"'
```

`<계정 ID>|op-e0ec472a`처럼 한 줄에 하나씩 나온다. 여러 줄이면 코스를 등록할 담당의 계정을 고른다. 한 줄도 없으면 사용자 승인을 받아 최고관리자가 `op-e0ec472a`에 두 역할을 주고, 등록이 끝나면 거둔다. [옮긴 뒤 운영자 계정](../../../INFRASTRUCTURE-MIGRATION-CANON.md#옮긴-뒤-운영자-계정)

## 1. 등록할 파일을 확인한다

```sh
git fetch -q && git diff --stat origin/main -- db/places
python3 db/places/check_places.py
```

- 등록할 코스 파일이 main에 있는지 본다. develop에만 있는 코스는 main 배포 뒤에 등록한다. 화면의 지도 그림과 이야기가 함께 배포되어야 한다.
- `check_places.py`가 0으로 끝나야 한다. 해시가 `다름`이거나 `확인 못함`이 있으면 멈추고 코스를 만든 담당에게 돌려보낸다.

## 2. 미리 본다

```sh
vercel env run -e production -- node scripts/register-area-course.mjs db/places <등록 계정 ID>
```

`--publish` 없이 돌리면 장소 차례를 실행하고 되돌린다. 코스마다 한 줄이 나온다. `places`에 새로 만들 장소(`created`), 바뀔 장소(`updated`), 그대로인 장소(`kept`), 운영 화면에서 고쳐 파일로 덮어쓰지 않을 장소(`operatorEdited`), 폐점이라 뺀 장소(`closed`), 파일의 `paused`로 멈추거나 다시 열 장소(`paused`·`resumed`)가 있고 `outcome`은 `preview`다. 등록하려는 변경과 대조하고 예상과 다르면 멈춘다. 장소가 모두 `kept`이고 이미 등록한 코스면 5로 간다.

## 3. 저장한다

```sh
vercel env run -e production -- node scripts/register-area-course.mjs db/places <등록 계정 ID> --publish
```

장소를 저장한 뒤 새 트랜잭션에서 코스를 저장한다. 코스마다 `outcome`(새 코스 `published`, 새 판본 `updated`, 그대로 `existing`)과 `runPath`, 미션 수가 나온다. `조회한 뒤 장소나 코스가 바뀌었습니다`가 나오면 그 차례는 저장되지 않았다. 2부터 다시 한다.

## 4. 다시 돌린다

3을 다시 실행해 모든 장소가 `kept`이고 코스의 `outcome`이 `existing`(이미 같은 판본)으로 나올 때까지 반복한다. `바뀐 내용이 없습니다`는 2026-12-06까지 쓴 SQL 편집기 방식(`--state`)에서만 나온다.

새 장소가 생겼으면 정류장 표지 번호와 다리 아래 하천 특징을 넣는 함수를 한 번 실행한다. 이미 있는 특징은 그대로 둔다. [장소 특징](../../../SOURCE-PIPELINE-CANON.md#장소-특징과-행동-양식)

```sh
vercel env run -e production -- sh -c 'psql "$LQ_NEON_DATABASE_URL_UNPOOLED" -XAt -c "SELECT public_source_features()"'
```

## 5. 확인하고 기록한다

1. `runPath`로 운영 주소의 코스 화면이 열리는지 본다. 로그인하지 않은 첫 화면은 만든 지 30분이 지난 뒤 첫 방문에서 다시 만들어지고 그다음 방문부터 바뀐다. 다시 배포하면 바로 바뀐다. [방문자 첫 화면](../../../INFRASTRUCTURE-MIGRATION-CANON.md#방문자-첫-화면)
2. 새 장소 수, 새 코스 수, 바뀐 장소 수와 저장한 횟수를 [서버 작업 기록](../../../evidence/server-record.md)과 [후속 기록](../../../AUDIT-FOLLOWUP.md)에 남긴다.

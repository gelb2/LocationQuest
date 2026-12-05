---
name: register-locationquest-course
description: develop이나 main에 들어간 LocationQuest 코스 파일(db/places/*.json)을 운영 DB에 넣을 때 쓴다. 사용자가 로그인해 둔 Neon SQL 편집기로 현재 상태를 조회하고, --state로 미리 본 뒤 저장하고, 다시 조회해 "바뀐 내용이 없습니다"가 나올 때까지 반복한다.
---

# 코스 운영 등록

[LocationQuest PRD LQ-02](../../../PRD.md#첫-시험-범위) · 규칙: [여러 지역 한 번에 등록](../../../QUEST-COURSE-CANON.md#여러-지역-한-번에-등록) · [장소의 출처](../../../PLACE-DATA-CANON.md#공개-자료로-만든-장소의-출처) · [DB 연결 권한](../../../OPERATOR-SECURITY-CANON.md#db-연결과-운영-출시) · [조정자 안내](../../team/COORDINATOR.md)

조정자가 사용자의 확인을 받은 뒤 한다. 작업 에이전트는 운영 DB와 Neon 콘솔을 건드리지 않는다. 접속 주소의 비밀번호와 토큰을 꺼내거나 저장하지 않는다. 명령은 등록할 판본(보통 main)을 받은 기준 폴더에서 실행하고, SQL과 결과 파일은 저장소 밖 한 폴더(`<작업 폴더>`)에 둔다.

## 1. 등록할 파일을 확인한다

```sh
git fetch -q && git diff --stat origin/main -- db/places
python3 db/places/check_places.py
```

- 등록할 코스 파일이 main에 있는지 본다. develop에만 있는 코스는 main 배포 뒤에 등록한다. 화면의 지도 그림과 이야기가 함께 배포되어야 한다.
- `check_places.py`가 0으로 끝나야 한다. 해시가 `다름`이거나 `확인 못함`이 있으면 멈추고 코스를 만든 담당에게 돌려보낸다.

## 2. 현재 상태를 조회한다

```sh
node scripts/register-area-course.mjs db/places --sql > <작업 폴더>/state.sql
LQ_NEON_EDITOR=<SQL 편집기 주소> python3 .agents/team/tools/neon_sql.py <작업 폴더>/state.sql --run --full > <작업 폴더>/result.txt
```

조회문은 읽기만 한다. 결과에 `{"actor"`로 시작하는 한 줄이 있어야 한다. 편집기 화면 전체를 복사해 저장해도 된다.

## 3. 미리 본다

```sh
node scripts/register-area-course.mjs db/places --state <작업 폴더>/result.txt > <작업 폴더>/preview.sql
```

표준 오류에 코스마다 한 줄이 나온다. 장소가 바뀌는 차례에는 `places`에 새로 만들 장소(`created`), 바뀔 장소(`updated`), 그대로인 장소(`kept`), 운영 화면에서 고쳐 파일로 덮어쓰지 않을 장소(`operatorEdited`), 폐점이라 뺀 장소(`closed`)가 나온다. 장소가 모두 같으면 코스 차례로 넘어가 `outcome`(새 코스 `published`, 새 판본 `updated`)과 `runPath`, 미션 수가 나온다. 등록하려는 변경과 대조하고 예상과 다르면 멈춘다. `바뀐 내용이 없습니다`가 나오면 6으로 간다.

```sh
LQ_NEON_EDITOR=<SQL 편집기 주소> python3 .agents/team/tools/neon_sql.py <작업 폴더>/preview.sql --run
```

`미리 보기를 마치고 되돌렸습니다. 코스 N개, 장소와 상태 M건`이 나와야 한다. 저장한 것은 없다. 다른 오류가 나오면 그 문구를 기록하고 멈춘다.

## 4. 저장한다

```sh
node scripts/register-area-course.mjs db/places --state <작업 폴더>/result.txt --publish > <작업 폴더>/publish.sql
LQ_NEON_EDITOR=<SQL 편집기 주소> python3 .agents/team/tools/neon_sql.py <작업 폴더>/publish.sql --run
```

`조회한 뒤 장소나 코스가 바뀌었습니다`가 나오면 아무것도 저장되지 않았다. 2부터 다시 한다.

## 5. 다시 조회한다

2와 3을 다시 실행한다. 장소와 코스는 따로 저장하므로 새 지역은 보통 두 번 저장한다. 3에서 `바뀐 내용이 없습니다`가 나올 때까지 반복한다.

## 6. 확인하고 기록한다

1. 마지막 미리 보기의 코스별 줄에서 `runPath`를 읽어 운영 주소의 코스 화면이 열리는지 본다. 로그인하지 않은 첫 화면은 만든 지 30분이 지난 뒤 첫 방문에서 다시 만들어지고 그다음 방문부터 바뀐다. 다시 배포하면 바로 바뀐다. [방문자 첫 화면](../../../INFRASTRUCTURE-MIGRATION-CANON.md#방문자-첫-화면)
2. 새 장소 수, 새 코스 수, 바뀐 장소 수와 저장한 횟수를 [서버 작업 기록](../../../evidence/server-record.md)과 [후속 기록](../../../AUDIT-FOLLOWUP.md)에 남긴다.
3. 만든 SQL과 결과 파일을 지운다.

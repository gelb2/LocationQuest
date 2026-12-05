# 조정자 안내

[LocationQuest PRD](../../PRD.md) · [병렬 작업 지침](BRIEF.md) · [문서 관계도](../../CANONICAL.md#스킬에이전트병렬-작업)

에이전트를 띄우고 운영 DB 변경과 배포를 맡는 세션이 읽는다.

## 시작
1. 기준 폴더에서 `bash .agents/team/setup.sh`를 실행한다. 역할별 작업 폴더와 포트가 나온다.
2. `lq-server`, `lq-product`, `lq-graphics` 에이전트를 띄운다. 각자 할 일, 이미 끝난 일, 건드리지 않을 파일을 적는다.
3. 한 번에 세 개까지만 띄운다. 맥미니의 메모리는 24GB다.
4. 끝난 에이전트의 결과는 화면을 직접 찍어 확인한 뒤 다음 일을 맡긴다.

## 배포 보류
- 운영 DB 판본이 모자라면 [릴리스 스크립트](release.sh)가 develop 병합 뒤 `HELD`를 표시하고 main 배포를 멈춘다. [apply-locationquest-migration](../skills/apply-locationquest-migration/SKILL.md)의 순서로 읽고, 영향 행을 조회하고, 적용하고, 확인한 뒤 `bash .agents/team/release.sh "<제목>" <적용한 판본>`으로 배포한다.
- 새 코스처럼 DB 판본으로 드러나지 않는 운영 작업을 기다릴 때는 `<git 공통 폴더>/team/hold-release`에 사유를 한 줄 적는다. 그동안 릴리스 스크립트는 develop 병합까지만 한다. 일이 끝나면 파일을 지우고 릴리스 스크립트를 실행한다.

## 운영 DB에 보내는 SQL
- 사용자가 로그인해 둔 Neon 콘솔의 SQL 편집기에서 실행한다. 접속 주소와 비밀번호를 꺼내지 않는다. 편집기 주소를 `LQ_NEON_EDITOR`에 넣고 `python3 .agents/team/tools/neon_sql.py <파일> --run`을 쓴다. 결과는 끝 2,500자만 출력하고 `--full`을 붙이면 전부 출력한다.
- 새 장소와 코스는 [코스 등록](../../QUEST-COURSE-CANON.md#여러-지역-한-번에-등록)의 SQL 출력으로 등록한다. 저장하지 않는 미리 보기를 먼저 실행하고, `--state` 파일에 넣을 조회 결과는 `--full`로 받는다.

## Safari
[Safari 도구](tools/safari.py)는 새 창을 열고 그 창만 닫는다. 사용자의 창과 탭은 닫지 않는다.

## 루비얀카 갱신
작업 폴더의 훅은 기준 폴더의 훅도 부른다. 에이전트가 모두 멈췄을 때 기준 폴더에서 갱신하고, 작업 폴더마다 `npm install`과 `npm run workflow:install`을 먼저 실행한 뒤 `develop`을 합친다.

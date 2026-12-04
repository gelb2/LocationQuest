# 조정자 안내

[LocationQuest PRD](../../PRD.md) · [병렬 작업 지침](BRIEF.md)

에이전트를 띄우고 운영 DB 변경과 배포를 맡는 세션이 읽는다.

## 시작
1. 기준 폴더에서 `bash .agents/team/setup.sh`를 실행한다. 역할별 작업 폴더와 포트가 나온다.
2. `lq-server`, `lq-product`, `lq-graphics` 에이전트를 띄운다. 각자 할 일, 이미 끝난 일, 건드리지 않을 파일을 적는다.
3. 한 번에 세 개까지만 띄운다. 맥미니의 메모리는 24GB다.
4. 끝난 에이전트의 결과는 화면을 직접 찍어 확인한 뒤 다음 일을 맡긴다.

## 운영 DB 변경
배포가 HELD로 멈추면 다음 순서로 푼다.
1. 마이그레이션과 `db/runtime-grants.sql`의 차이를 직접 읽는다. 기존 행을 지우거나 고치면 사용자에게 먼저 묻는다.
2. 적용 전 판본과 영향받는 행을 읽기 전용으로 조회한다.
3. `node scripts/apply-migrations.mjs --sql lq_web lq_inspector <적용된 판본>`의 출력을 파일로 저장한다.
4. 사용자가 로그인해 둔 Neon 콘솔의 SQL 편집기에서 실행한다. 접속 주소와 비밀번호를 꺼내지 않는다. 편집기 주소를 `LQ_NEON_EDITOR`에 넣고 `python3 .agents/team/tools/neon_sql.py <파일> --run`을 쓴다.
5. 판본과 권한을 조회해 확인한다.
6. `bash .agents/team/release.sh "<제목>" <적용한 판본>`으로 배포하고 `/api/health`가 200인지 본다.

새 장소와 코스는 [코스 등록](../../QUEST-COURSE-CANON.md)의 SQL 출력으로 등록한다. 저장하지 않는 미리 보기를 먼저 실행한다.

## Safari
`tools/safari.py`는 새 창을 열고 그 창만 닫는다. 사용자의 창과 탭은 닫지 않는다.

## 루비얀카 갱신
작업 폴더의 훅은 기준 폴더의 훅도 부른다. 에이전트가 모두 멈췄을 때 기준 폴더에서 갱신하고, 작업 폴더마다 `npm install`과 `npm run workflow:install`을 먼저 실행한 뒤 `develop`을 합친다.

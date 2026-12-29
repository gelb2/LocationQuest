# LocationQuest 루비얀카 실행 절차

[안내](CANONICAL.md#문서-등급) · [PRD 작업과 릴리스](PRD.md#작업과-릴리스) · [브랜치 관리](BRANCH-MANAGEMENT.md)

> 2026-12-29 · 이전 자동화 절차는 이력으로만 남긴다. 사용자가 요청한 경우에만 [수동 통합 검사](verification/regression/README.md)를 실행한다. 자동 검사 훅을 설치하지 않는다.

새 복제본에서는 [Git 연결](#git에-연결)부터 진행한다. 요구와 담당 정본을 읽고 실행 정답지에서 통과 조건을 확인한다. 검사 도구는 잠금 파일의 0.14.7을 쓴다. [PRD](PRD.md) · [문서 관계도](CANONICAL.md) · [이전에 놓친 조건](LUBYANKA-SELF-CRITIQUE.md) · [실행 정답지](lubyanka-oracle.json) · [루비얀카 0.14.7](https://github.com/gelb2/ProjectLubyanka/releases/tag/v0.14.7)

## 지시를 받으면

1. 최신 지시에서 [PRD](PRD.md), [하위 정본](CANONICAL.md) 순으로 수정 필요를 확인하고 필요한 문서를 고친다. 코드를 수정하기 전에 작업과 검사 범위를 적는다. 이전 결함, 재현 입력, 기대값, 진행을 멈출 관측을 연결한다.
2. `npm run check:docs`로 모든 프로젝트 문서가 PRD를 직접 참조하는지 검사한다. `npm run workflow:oracle`로 정답지 기입을 검사한다. `node verification/workflow-observations.mjs`의 관측을 파일에 기록하고 `npm exec -- lubyanka judge lubyanka-oracle.json plan <관측 파일>`으로 계획의 정본과 브랜치 구성을 검사한다.
3. 관련 정본·코드·검사를 같은 후보에서 수정한다. 브라우저·현장·그래픽처럼 실행 정답지 밖의 판정은 담당 정본의 재현 방법으로 별도로 기록한다.

## Git에 연결

`npm ci`로 잠금 파일의 패키지를 설치한다. 맥미니에 이미 설치한 Node.js, Python 3, PostgreSQL 18(`/opt/homebrew/opt/postgresql@18`)을 확인하고 `npm run workflow:install`을 실행한다. 검사는 [로컬 실행 환경 ADR](ADR-001-MACOS-NATIVE.md)을 따른다.

```sh
pg_config --version
npm run workflow:install
```

설치기는 기존 브랜치·LFS 훅을 이어 호출하고 검증 코드와 정답지의 사본을 Git 관리 영역에 둔다. 커밋 후보에서 검증 코드를 바꿔 같은 커밋의 판정을 바꿀 수 없다. 검증 기준을 고칠 때는 동작을 확인하고 명시적으로 재설치한다.

작업 브랜치가 이동하면 Git이 넘긴 후보를 `feature`로 판정한다. `develop` 통합과 `main` 릴리스는 실제 병합 후보를 `merge`로 판정한다. 보호 브랜치 규칙을 먼저 검사한다. 후보의 문서 링크와 최상위 계약을 확인한다. 경안천 인계본은 파일 바이트와 해시, 자료 출처, 좌표 범위, 송정교 표시점을 검사한다. macOS 제한 환경의 일회용 PostgreSQL을 Unix 소켓에서 실행하고 공식 패키지의 `judge`에 관측을 넣는다. 실행 실패, 필수 관측 누락, 기대값 불일치가 있으면 참조 갱신을 중단한다. [브랜치 관리 정본](BRANCH-MANAGEMENT.md)

`npm run workflow:test`는 임시 Git과 일회용 PostgreSQL에서 정상 후보와 결함 후보를 각각 검사한다. 마감 결함 후보는 마이그레이션을 모두 적용한 뒤 활성 발급 함수의 저장 시간을 1초 늘린다. 판정은 `QUEST-DEADLINE-STORED`에서 이 후보를 거절해야 한다.

후보의 `db/runtime-grants.sql`을 일회용 PostgreSQL에 적용한다. 웹과 검사기의 별도 로그인으로 촬영 세션 조회, 검사 실행, 직접 변경·계정 조회 차단과 매개변수 로그 설정을 검사한다. 검증기를 설치한 판본과 후보의 권한 SQL을 대조해 `RUNTIME-DB-ACCESS`를 판정한다. 웹 촬영 세션 읽기 권한 제거와 검사기 계정 조회 추가를 결함 후보로 실행한다. [실행 역할 정본](OPERATOR-SECURITY-CANON.md#db-연결과-운영-출시)

## 0.13.1 호환 범위

임시 복제본에 패키지의 기본 `install-hooks`를 설치하면 `begin`으로 시작하지 않은 일반 작업 커밋이 거절된다(2026-12-04 확인). 이 저장소에는 기본 훅을 설치하지 않는다. 0.12.2에서는 일반적인 `develop → main` 릴리스도 막혔으며 0.13.1의 `releaseBranch`로는 다시 시험하지 않았다. LocationQuest의 Git 훅은 기존 브랜치 정책과 패키지의 `judge`를 이어 호출한다. Codex 세션 자동 차단과 자동 배차·감찰·원장 반영은 이 연결의 범위 밖이다.

Git의 기능·통합 판정은 과제를 실행할 후보를 확인한다. 1,100개 목표의 종료 판정은 `npm run check:audit -- --complete`로 과제 ID별 원본 결과를 확인한다. Safari·실기기·현장·운영 결과가 남아 있으면 통합 통과 뒤에도 진행 상태를 유지한다. [추가 과제와 실행 기록](AUDIT-EXPANSION.md)

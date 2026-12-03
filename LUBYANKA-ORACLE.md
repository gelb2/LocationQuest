# LocationQuest 루비얀카 실행 절차

[`lubyanka-oracle-scaffold` 0.13.0](https://www.npmjs.com/package/lubyanka-oracle-scaffold/v/0.13.0)을 잠금 파일에 고정한다. [최상위 기획 정본](PRD.md), [문서 관계도](CANONICAL.md), [자아비판문](LUBYANKA-SELF-CRITIQUE.md), [실행 정답지](lubyanka-oracle.json)를 함께 읽는다.

## 지시를 받으면

1. 최신 지시에서 [PRD](PRD.md), [하위 정본](CANONICAL.md) 순으로 수정 필요를 확인하고 필요한 문서를 고친다. 코드를 수정하기 전에 작업과 검사 범위를 적는다. 이전 결함, 재현 입력, 기대값, 진행을 멈출 관측을 연결한다.
2. `npm run check:docs`로 모든 프로젝트 문서가 PRD를 직접 참조하는지 검사한다. `npm run workflow:oracle`로 정답지 기입을 검사한다. `node verification/workflow-observations.mjs`의 관측을 파일에 기록하고 `npm exec -- lubyanka judge lubyanka-oracle.json plan <관측 파일>`으로 계획의 정본과 브랜치 구성을 검사한다.
3. 관련 정본·코드·검사를 같은 후보에서 수정한다. 브라우저·현장·그래픽처럼 실행 정답지 밖의 판정은 담당 정본의 재현 방법으로 별도로 기록한다.

## Git에 연결

`npm ci`로 잠금 파일의 패키지를 설치한다. Docker에서 PostgreSQL 검사 이미지를 준비하고 `npm run workflow:install`을 실행한다.

```sh
docker build -t locationquest-postgres-check:16 -f verification/postgres.Dockerfile verification
npm run workflow:install
```

설치기는 기존 브랜치·LFS 훅을 이어 호출하고 검증 코드와 정답지의 사본을 Git 관리 영역에 둔다. 커밋 후보에서 검증 코드를 바꿔 같은 커밋의 판정을 바꿀 수 없다. 검증 기준을 고칠 때는 동작을 확인하고 명시적으로 재설치한다.

작업 브랜치가 이동하면 Git이 넘긴 후보를 `feature`로 판정한다. `develop` 통합과 `main` 릴리스는 실제 병합 후보를 `merge`로 판정한다. 보호 브랜치 규칙을 먼저 검사한다. 후보의 문서 링크와 최상위 계약을 확인한다. 경안천 인계본은 파일 바이트와 해시, 자료 출처, 좌표 범위, 송정교 표시점을 검사한다. PostgreSQL 마이그레이션은 네트워크 없는 일회용 컨테이너에서 실행하고 공식 패키지의 `judge`에 관측을 넣는다. 실행 실패, 필수 관측 누락, 기대값 불일치가 있으면 참조 갱신을 중단한다. [브랜치 관리 정본](BRANCH-MANAGEMENT.md)

## Git 훅 연결 범위

0.12.2의 임시 저장소 시험에서 패키지 기본 `install-hooks`가 서명 없는 작업 커밋과 일반적인 `develop → main` 릴리스를 모두 막았다. LocationQuest의 Git 훅은 기존 브랜치 정책과 패키지의 `judge`를 이어 호출한다. Codex 세션 자동 차단, 자동 배차·감찰과 원장 반영은 별도 실행으로 검증한다.

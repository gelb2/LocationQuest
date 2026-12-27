# ADR-001 맥미니에서 개발과 검증 실행

[정본](CANONICAL.md#문서-등급) · 채택 2026-12-04 · [PRD 작업과 릴리스](PRD.md#작업과-릴리스) · [인프라 정본](INFRASTRUCTURE-MIGRATION-CANON.md)

LocationQuest의 로컬 개발, 빌드, Git 후보 검사, 루비얀카와 Safari 시각 검수는 맥미니의 macOS에서 직접 실행한다. 잠금 파일에 있는 Node.js 패키지와 맥미니에 설치된 Node.js, Python 3, PostgreSQL(운영 Neon과 같은 주 판본 18, Homebrew `postgresql@18`) 및 macOS 도구를 사용한다. [로컬 PostgreSQL 판본](INFRASTRUCTURE-MIGRATION-CANON.md#로컬-postgresql-판본)

Docker, Ubuntu, Linux 호스트·가상 머신·컨테이너에 로컬 검증을 옮기거나 Ruby 등 별도 런타임을 설치해 실행하는 것은 ADR 위반이다. 기존 도구가 없거나 맞는 버전이 없으면 실행 이유와 필요한 항목을 밝혀 실패를 기록한다. 같은 검사를 금지된 환경에 넘기면 통과로 처리할 수 없다.

Git 후보 SQL은 후보의 일회용 검사 디렉터리에서 네이티브 PostgreSQL로 실행한다. DB는 해당 디렉터리의 Unix 소켓만 듣는다. 파일 쓰기는 일회용 디렉터리로 제한하며 개인정보·운영 설정·외부 네트워크에 접근하지 못하는지 검사한다. 저장소의 데이터 디렉터리와 서비스 DB는 이 경로에 사용하지 않는다. [루비얀카 실행 절차](LUBYANKA-ORACLE.md)

Cloudflare·Neon과 GCP는 PRD에서 지정한 관리형 운영 대상이다. 로컬 후보 판정과 Safari 시각 검수는 맥미니에서 한다. 관리형 서비스에 연결하는 실제 검증은 운영 대상과 판본을 기록한다.

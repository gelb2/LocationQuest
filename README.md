# LocationQuest

[최상위 기획 정본 PRD](PRD.md) · [문서 관계도](CANONICAL.md) · [후속 실행 기록](AUDIT-FOLLOWUP.md)

실제 장소에서 정해진 시간 안에 퀘스트를 수행하고 사진을 제출하는 모바일 웹이다. 기존 GameDev 프로젝트와 연구 자료에서 지도 제작 근거를 비교했다. 2026-12-02에 받은 스크린샷과 영상으로 현실 장소 미션의 제작 방식을 검토했다. 2D 지도·환경은 헤비멕 시리즈 원본, 3D는 OPEN CRAB 원본을 기준으로 각각 제작하고 검수한다.

서버가 제안한 미션을 읽고 수락하면 시간이 시작된다. 서버 접수 시각과 사진 판정을 각각 확인한다. 승인된 미션은 시험 보상을 수령할 수 있다. [PRD의 첫 시험 범위](PRD.md#첫-시험-범위)

2026-12-02 조사 시작 시 작업 파일은 0개였으며 `.git`만 있었다. 기존 초기 커밋은 `e16796aa`, 브랜치는 develop이었다. 자료 작업은 `research/feasibility-inventory-20261202`에서 진행했다.

- [정본 안내](CANONICAL.md) — 각 규칙을 정의하는 문서와 조사·실행 기록.
- [광원·반사·그림자·입자 연구](research/RENDERING-LIGHT-AND-FX-20261203.md) — 원본 처리와 경안천의 두 수면 반사 비교.
- [디자인 검토 사이트](design-review/index.html) — 화면 시안, 제작 산출물, 참고 자료와 2D·3D 채택 기준.
- [경안천 게임 지도](game-map/README.md) — 두 환경의 실행 주소, 지리·그래픽 제작 원본과 검사 범위.
- [시각 디자인 정본](VISUAL-DESIGN-CANON.md) — UI, 그래픽 렌더링, 3D 에셋 조립, 리깅, 컬러의 다섯 기준.
- [LocationQuest 글쓰기 스킬](.agents/skills/write-locationquest-text/SKILL.md) — UI·퀘스트·보고서·제안서의 문장과 근거 기준.
- [브랜치 관리 정본](BRANCH-MANAGEMENT.md) — develop에서 분기·통합, develop에서 main으로만 릴리스.
- [Three.js 3D 제작·검수 정본](THREEJS-ART-PRODUCTION-CANON.md) — OPEN CRAB 기준, 지형·모델·PBR·리깅과 모바일 채택 검증.
- [모바일 웹과 게임 지도 제작 검토](research/WEB-GAME-SCREEN-REVIEW.md) — 코스·촬영·결과 화면과 2D·Three.js 비교 범위.
- [Next.js·React 웹 구조 정본](WEB-ARCHITECTURE-CANON.md) — 약식 FSD, 라우트, 서버 저장소와 React 화면 구성.
- [시간 제한 퀘스트·사진 인증 구현 정본](TIMED-QUEST-EVIDENCE-CANON.md) — 시작·마감·업로드·심사 API와 DB 적재.
- [검수 코스 작성](QUEST-COURSE-CANON.md) — 공개 장소·촬영점·상품으로 미리 본 고정 코스를 등록한다.
- [LLM 키 관리](LLM-SECRET-CANON.md) · [참가자 AI 안내](USER-LLM-CANON.md) — 사용자 승인, 읽기 전용 MCP 실험과 비밀 보관 규칙.
- [인프라·마이그레이션 정본](INFRASTRUCTURE-MIGRATION-CANON.md) — 로컬 MVP 검증, Vercel·Neon 첫 운영, GCP 이전·복구 기준.
- [운영 CMS·계정·웹 보안 정본](OPERATOR-SECURITY-CANON.md) · 로컬 운영 홈 `/admin`
- [퀘스트 발급·사진 인증 정본](QUEST-SYSTEM-CANON.md) — 발급·중복·문구 저장, 사진과 마감, DB·인프라, 공공데이터 수집 기준.
- [장소 데이터·등록 정본](PLACE-DATA-CANON.md) — 장소 스키마, 관리자 등록, 사용자 제보와 공개 기준.
- [PRD 전 기술 진단](PRE-PRD-TECHNICAL-REVIEW-20261202.md) — 퀘스트 중복, 지역 데이터, 서버 보상, 지도 제작과 착수 조건.
- [개발 가능성 검토](FEASIBILITY-PLAN-20261202.md) — 사진·시간 제한, 저비용 시험, 첫 웹판 제안.
- [SaaS 집필 자료](sass/README.md) — 기획·개발 진척, 사용자 원문과 보고 근거.
- [예비 고객사 요구사항](CUSTOMER-REQUIREMENTS-20261202.md) — 전달받은 발언에서 중복과 오타를 정리한 기록.
- [제공 화면 검토](FIELD-QUEST-REVIEW.md) — 실제 확인한 미션 흐름, 구현 후보, 첫 시험 범위.
- [제작 방식 비교](IMPLEMENTATION-OPTIONS.md): 2D·3D·도트·Three.js·Unity·C++ 기반을 비교한다.
- [프로젝트별 조사](PROJECT-REVIEW.md): 모든 하위 게임 저장소와 연구 저장소의 역할, 실제 근거, 한계를 구분한다.
- [다음 요청을 검토하는 방법](ASSESSMENT-GUIDE.md): 요구가 들어왔을 때 어떤 자료를 근거로 판단할지 정리했다.
- [원문 자료 색인](SOURCE-INDEX.md): 기존 GameDev 자료 66개와 Zenith 거지맵 자료를 연결했다.
- [조사 및 검사 결과](evidence/verification.md): 이번 직접 검사와 과거 실행 기록을 구분한다.

`references/`는 비교용 사본이다. 실행 가능한 게임 프로젝트나 LocationQuest의 구현이 아니다. 파일별 원래 저장소·커밋·경로·SHA-256은 [출처 목록](evidence/source-manifest.json)에 있다. 코드·에셋을 실제 채택할 때는 원래 저장소에서 해당 의존성과 사용 조건을 다시 확인한다.

기존 게임·연구 원본·저장 데이터는 변경하지 않았다. IPA, 게임 에셋 묶음, 설치 패키지와 Candidate 비공개 원문은 복사하지 않았다. 연구 자료의 공개나 외부 게시도 수행하지 않았다.

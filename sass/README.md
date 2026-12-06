# LocationQuest SaaS 집필 자료

[안내](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · [근거와 원문](SOURCES.md)

예비 고객사에 보고하거나 제안서를 작성할 때 [PRD](../PRD.md)에서 현행 범위를 먼저 확인한다. 이어서 발언과 실제 구현 근거를 대조한다.

1. [고객 요구사항](../records/CUSTOMER-REQUIREMENTS-20261202.md)에서 상품화 의향과 최신 사진·시간 조건을 확인한다. 원문이 끊긴 표현과 사용자 추정도 함께 표시돼 있다.
2. [개발 가능성 검토](../records/FEASIBILITY-PLAN-20261202.md)에서 2026-12-02의 개발 가능성 검토와 비용·상품 가설을 확인한다.
3. [PRD 전 기술 진단](../records/PRE-PRD-TECHNICAL-REVIEW-20261202.md)에서 퀘스트 발급과 보상의 서버 책임, 첫 지역 데이터와 지도 제작의 선택지를 확인한다.
   [퀘스트 발급·사진 인증 정본](../QUEST-SYSTEM-CANON.md)에서 LLM 없이 운영하는 첫 시험판, 사진 반경 가설, DB·공공자료 수집 설계를 확인한다. [장소 데이터·등록 정본](../PLACE-DATA-CANON.md)은 관리자·사용자 등록과 공개 권한을 설명한다.
4. [인프라·마이그레이션 정본](../INFRASTRUCTURE-MIGRATION-CANON.md)에서 로컬 검증, Vercel·Neon 첫 운영과 GCP 이전의 근거·한계를 확인한다.
5. [웹 구조 정본](../WEB-ARCHITECTURE-CANON.md)과 [시간 제한 퀘스트·사진 인증 구현 정본](../TIMED-QUEST-EVIDENCE-CANON.md)에서 첫 웹의 파일 구조와 실제 구현할 동선을 확인한다.
6. [Three.js 3D 제작·검수 정본](../THREEJS-ART-PRODUCTION-CANON.md)에서 원본 참고작의 품질 기준, 자산 제작 방식과 실제 확인 범위를 읽는다.
7. [시각 디자인 정본](../VISUAL-DESIGN-CANON.md)과 [LocationQuest 글쓰기 스킬](../.agents/skills/write-locationquest-text/SKILL.md)에서 제품의 화면과 문장 기준을 확인한다.
8. [근거와 원문](SOURCES.md)에서 제공 발언·영상과 보고서에 쓸 수 있는 범위를 대조한다.
9. [기획·개발 진척](PROGRESS.md)에서 완료된 작업, 제안, 미검증 항목을 확인한다. 새 구현이나 현장 실험이 생기면 증거를 연결한다.

이 자료에는 실제 완료한 조사와 제안할 시험 범위가 함께 있다. 보고서에는 개발 가능성 판단의 근거와 미검증 범위를 적는다. 제안서에는 PRD의 첫 시험과 실제 웹·현장·지도 검증 결과를 연결한다. 원가·납기·성과 수치는 실측이나 합의 자료가 생긴 뒤 쓴다.

자료 구성은 HeavyMach의 집필용 색인과 주제별 인계 문서를 참고했다. 그 프로젝트에서 한 실행과 성과는 LocationQuest 결과에 포함하지 않는다. [HeavyMach 자료 구조 출처](SOURCES.md#heavymach-집필-자료)

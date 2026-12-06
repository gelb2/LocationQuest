# LocationQuest 출처와 원문

[기록](../CANONICAL.md#문서-등급) · [LocationQuest PRD](../PRD.md)

## 사용자 후속 발언

2026-12-02 사용자 제공 원문.

> 인증은 사진으로 ai 사진을 수정하거나 미션을 달성 어긋나게 하면 실패 / 시간제한도 있음 / 기능이 너무 크면 몇개는 빼도 된다. 우선 가능한지 여부, 기획서 형태로 만들어서 보고는 해야 할듯 함 ./ 이 클라이언트도 자기가 뭐 하고 싶어 하는지 최종 산출물이 뭐가 되어야 하는진 모르는 걸로 추정 / sass 담당하는 세션이 나중에 보고서나 제안서 만들 수 있도록 개발 진척 사항이나 기획 사항은 sass 참고 자료로 따로 만들어 둬야 함 -- 헤비멕 쪽 레포 참고

앞선 발언은 사용자의 지시에 따라 중복과 오타를 정리했다. ‘고객이 최종 산출물을 아직 모른다’는 사용자 추정이다. 이를 고객 발언으로 인용하지 않는다. ‘사용자 토큰’의 구체적 뜻과 마지막에 끊긴 대안은 미확인이다. [요구사항 정리](../records/CUSTOMER-REQUIREMENTS-20261202.md)

사용자는 후속 지시에서 서버의 퀘스트 발급·중복 판별, 지역 장소·상품 자료 수집, 외부 LLM 최소화, 사진 위치와 허용 반경, 문구 캐시, DB·인프라 정본을 요청했다. 타이핑 중복을 걷어낸 요구 요약이다. [퀘스트 발급·사진 인증 정본](../QUEST-SYSTEM-CANON.md)

## 제공 화면과 내부 조사

| 자료 | 사용할 수 있는 범위 |
| --- | --- |
| [화면별 검토](../records/FIELD-QUEST-REVIEW-20261202.md) · [원본 파일과 해시](../evidence/field-quest-media-20261202.json) | ChatGPT에서 실제 장소 미션, 지도, 예상 예산이 표시된 사례. 원본은 Downloads에 보존돼 있다. |
| [제작 방식 비교](../records/IMPLEMENTATION-OPTIONS-20261202.md) · [하위 저장소 조사](../records/PROJECT-REVIEW-20261202.md) | 기존 2D·3D·웹 제작과 검증 경험. LocationQuest의 구현 실적과 구분한다. |
| [개발 가능성 기획서](../records/FEASIBILITY-PLAN-20261202.md) | 제안한 프로토타입 범위와 사진·시간·중복 규칙. 실제 승인·구현·현장 재현·상금 지급은 진척 문서에서 확인한다. |

공식 기술 근거는 기획서에 연결돼 있다. W3C는 브라우저 카메라 연동, C2PA는 사진 출처 정보가 증명할 수 있는 범위, OpenAI는 구독 사용량 연동 자격과 API 키 관리에 사용했다. 세 출처 모두 LocationQuest에서 실행한 결과는 아니다.

## 무작위 퀘스트와 인프라

사용자는 LLM 연동 전에 규칙과 무작위 선택으로 챌린지 다양성을 시험하고, 로컬 검증 뒤 Vercel·Neon으로 첫 운영을 하며 필요할 때 GCP로 이전하는 방향을 제시했다. 로컬에서는 HTTP 동시 요청, 브라우저 타이머, 사진·보상, DB 덤프·복원을 실행했다. 참가자 체감, Vercel·Neon 운영과 GCP 이전은 정본에서 정한 시험 항목이다. [로컬 실행 결과](../AUDIT-FOLLOWUP.md#퀘스트-서버-로컬-검증) [퀘스트 선택 기준](../QUEST-SYSTEM-CANON.md#llm-없이-퀘스트-종류를-늘리는-방법) · [인프라 정본](../INFRASTRUCTURE-MIGRATION-CANON.md)

[퀘스트 DB 부하 시험](../AUDIT-FOLLOWUP.md#퀘스트-db-부하-시험)은 PostgreSQL 16.13에서 동시 요청 1·4·16건의 쓰기 행 수와 연결 풀·SQL·잠금 대기를 측정했다. 동일 재전송의 추가 쓰기 0행과, 잠금을 보유한 조건에서 발급·심사·수령의 이전·수정 후 값을 인용할 수 있다. Safari 화면이나 행사 규모의 처리량은 이 자료에서 확인할 수 없다.

## 사진 인증과 플랫폼 선택

[사진 인증 조사](../research/PHOTO-EVIDENCE-REVIEW-20261203.md)는 Chrome 합성 카메라와 파일 입력, Canvas JPEG, Sharp 변환의 EXIF 차이를 기록한다. 제품의 서버 접수 시각·세션·수동 심사와 실기기에서 추가로 확인할 항목이 연결돼 있다. Apple·Google 공식 문서의 스토어 등록비는 인용할 수 있다. 개발비와 현장 심사 비용은 제품 실측으로 산정한다. [시험 원시값](../evidence/photo-evidence-probe-20261203.json)

## HeavyMach 집필 자료

로컬 HeavyMach main `1e220c1a14218254ef3b7d7615c2b7e6c7324ebd`에서 다음 파일을 읽었다.

- `docs/public/publication-inventory.md`는 주제별 원문·구현·검사·화면의 읽기 경로를 연결한다.
- `docs/editorial/web-tauri-sass-handoff-20261102.md`는 기획 의도, 실제 구현, 문제, 검사, 배포 상태를 함께 전달한다.
- `docs/developer-background.md`와 `docs/document-governance.md`는 사용자 원문과 작성자 해석을 구분하고 요구에서 구현·검사로 연결한다.

## Zenith와 지역 퀘스트

Zenith 원문 사본과 공식 거지맵의 메뉴·가격·최근 제보 설명은 [지역 데이터 재분석](../research/PLACE-DATA-REVIEW.md)에 있다. Zenith는 포지셔닝 비교를 했으며 거지맵을 경쟁사 상세 조사에서 제외했다. 지역별 발급과 미술 제작 방식은 이번 LocationQuest의 설계안이다. [원본과 사본 해시](../evidence/zenith-reference-20261202.json) · [지도 제작 분석](../research/MAP-RENDERING-REVIEW.md)

[DB 실험 결과](../evidence/quest-concurrency-probe-20261202.json)는 합성 DB에서 일곱 조건을 확인한 근거다. 상금 지급을 실행했다는 문장에는 사용할 수 없다. [공공 데이터 관측](../evidence/place-source-check-20261202.json)은 스키마와 다운로드 실패를 기록한다. 가게·지형 데이터 검수 완료로 인용할 수 없다.

[거지맵 웹앱 후속 관측](../research/GEOJIMAP-BROWSER-REVIEW.md)은 네이버 지도 타일과 Hobos API가 별개로 동작한다는 근거를 보강한다. 거지맵 서버가 장소를 처음 수집하는 출처는 웹 요청에서 확인하지 못했다.

[호보스 데이터 원천 후속 조사](../research/HOBOS-DATA-ORIGIN-REVIEW.md)는 초기 식당 약 50곳에 관한 개발자 인터뷰, 현재 제보 이력과 네이버 후보 검색을 연결한다. 외부 시스템 사용에 관한 문장은 등록용 검색과 호보스 데이터의 제공을 구분한다. 정부 공공 API 자동 수입이나 DB 호스팅은 확인하지 못했다.

## Candidate 공식자료 수집

2026-12-02에 로컬 `ProjectMidElection_Candidate_PR/ProjectMidElection_Candidate_PR_Web`의 HEAD `05c46c7`에서 다음 코드를 읽었다.

- `src/shared/db/council-collector.ts`는 관악구의회 공식 페이지 URL과 자료 유형별 파서를 연결한다. 페이지 수를 제한하고 응답 상태와 형식을 검사한다. 수집 행을 자료 유형·외부 ID로 찾고 내용 해시를 비교해 신규·변경·동일 상태를 기록한다.
- `src/shared/db/council-deep-collector.ts`와 `src/shared/db/council-collector-runtime.ts`는 요청 시간 초과, HTTP, 파싱, DB 오류를 구분한다. 상위 Candidate 저장소의 `docs/research/관악구의회_수집실패_원인분석_2026-08-21.md`는 이전 수집의 장애와 후속 확인을 기록한다.

LocationQuest에서 참고한 것은 공식 출처 등록, 형식별 파싱, 외부 ID·해시 비교, 장애 분류 방식이다. 공공데이터포털에서 상가 API·착한가격업소 CSV·시장·공원·관광지 표준데이터 명세를 읽었다. 이번 작업에서 수집기를 실행하거나 행·상품·입구를 확보하지 않았다. [공공데이터 수집 기준](../QUEST-SYSTEM-CANON.md#6-공공데이터-수집과-장소-공개)

## 약식 FSD와 웹 구조

2026-12-02에 로컬의 두 웹 프로젝트를 읽었다.

- `ProjectPersonalFunnelPage/ProjectPersonalFunnelPageWeb` HEAD `83fa93b1`의 `docs/architecture-fsd.md`는 `app`, `features`, `entities`, `shared` 네 계층과 명시한 공개 진입점을 쓴다. 기능끼리 직접 참조하지 않고 서버 저장소와 UI를 별도로 공개한다.
- `ProjectMidElection_Candidate_PR`의 `docs/canon/code-architecture.md`와 하위 웹 HEAD `05c46c7`의 `src/shared/db/editorial-source-bundles.repo.ts`에서 App Router와 FSD-lite, `server-only` 저장소, 서버·UI 접근 경계를 확인했다.

LocationQuest에는 의존 방향과 서버·UI 경계를 적용했다. 작동 중인 다른 제품의 기능·코드를 복사하거나 LocationQuest의 실행 증거에 포함하지 않았다. [웹 구조 정본](../WEB-ARCHITECTURE-CANON.md) · [시간 제한·사진 제출 구현 정본](../TIMED-QUEST-EVIDENCE-CANON.md)

## Three.js 원본 참고작과 제작 검증

GameDevResearch `ff3ee8a`의 어선 제작 계획은 OPEN CRAB을 원본 참고작으로 지정한다. 과거 실행 수치는 원본의 데스크톱 계측이다. harbor-scene의 현재 배 GLB는 이번에 구조를 읽었다. Blender 5.2.0 LTS의 합성 출력은 재질 슬롯·스킨·클립을 검사한 범위다. LocationQuest의 완성된 미술 또는 모바일 성능 근거로 쓰지 않는다. [원본 제작 계획](../references/GameDevResearch/docs/boat-reproduction-plan.md) · [원본 그래픽 분석](../references/GameDevResearch/research/analysis/open-crab-graphics-20261109.md) · [3D 제작 정본](../THREEJS-ART-PRODUCTION-CANON.md)

## 디자인과 글쓰기 출처

2026-12-02에 `/Users/sokol/Git`에서 의존성·Git 내부를 제외하고 `SKILL.md` 981개를 찾았다. 글쓰기·편집·화면 카피·디자인 관련 이름으로 좁혀 26개 상위 경로에서 199개를 찾았다. 파일 해시로 중복을 정리한 38개 판본의 이름과 설명을 대조하고, 다음 원문에서 LocationQuest에 필요한 규칙을 읽었다.

| 로컬 원문 | 가져온 원칙 |
| --- | --- |
| SaaS `ProjectPersonalFunnelPage` 및 Web 하위 저장소의 `funnel-applications`, `funnel-content`, `funnel-copy-audit`, `governance/COPY_REVIEW.md`. GameDev에 보존된 `sass-content`, `sass-applications`, `sass-review-publication`도 대조 | 실제 독자와 화면을 확인한다. 원문·사실·번역의 의미를 보존한다. 제안의 허위 구체성과 과정 소개를 제거하고, 문장은 노출되는 상황으로 판정한다. |
| Candidate `ProjectMidElection_Candidate_PR/.agents/skills/write-candidate-report/SKILL.md`와 `docs/canon/design-reference.md` 7.5·7.5.2 | 질문에 먼저 답한다. 독자가 결정할 내용·담당·행동을 먼저 쓴다. 메타카피·면책·자기변호를 삭제하고 실제 조건을 짧게 쓴다. |
| GameDev 허브, HeavyMach 1·2, MachDefense의 `write-project-text` | 화면의 동작·현상·검사 결과와 연결한다. 결과의 기기·판본·조건을 밝히고, 사용자가 말한 것과 도구가 실행한 일을 구분한다. |
| `WritingAuthoringKit/packages/writing-authoring/skills/write-with-voice/SKILL.md`, Lubyanka·Grimoire의 `write-project-text` | UI에 필요한 말부터 만들고, 수정 뒤 버튼·결과·캡션·화자·수치의 의미를 대조한다. 원문에 없는 중립적 결론이나 교훈을 보태지 않는다. |
| `vasariArtwork/analysis/docs/skills/public-design/anthropics/frontend-design/SKILL.md` | 디자인은 제품의 실제 소재로 시작한다. 번호·테두리·레이블은 화면의 순서와 조작을 설명하는 데 쓴다. |

2026-12-06에 GameDev 허브·HeavyMach 1·2·MachDefense·Grimoire·Lubyanka의 `write-project-text`, Lubyanka `gemini-writing`, Candidate `write-candidate-report`를 다시 비교해 금지 표현 목록·바꿔 쓰기 표·검사를 더했다. [비교와 가져온 규칙](../.agents/skills/write-locationquest-text/references/sources.md)

다른 프로젝트의 원문·업무 양식·게시 절차는 해당 저장소에서 관리한다. LocationQuest에 맞춰 쓴 기준은 [글쓰기 스킬](../.agents/skills/write-locationquest-text/SKILL.md), [보고서·제안서 스킬](../.agents/skills/write-locationquest-report/SKILL.md)과 [시각 디자인 정본](../VISUAL-DESIGN-CANON.md)에 있다.

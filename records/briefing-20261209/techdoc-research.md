# write-locationquest-techdoc 스킬 조사

[기록](../../CANONICAL.md#문서-등급) · 2026-12-09 · [LocationQuest PRD](../../PRD.md) · [기술 브리핑 한 장 요약](summary.md)

조사일 2026-12-09 · 요청 원문: "프로젝트 인프라 문서나 기술 문서 쓰는 스킬 같은걸 찾아보고, 그걸 채택하고, 테크니컬 라이팅 스킬 같은걸 만들어서 에이전트한테 쥐어주고 개선을 할 수 있는 부분을 찾아야 할거 같은데" · 첫 독자: 토스 iOS 개발자

그대로 들여올 기술 문서 스킬은 없다. 문서 종류의 뼈대는 토스 테크니컬 라이팅 가이드의 네 유형(학습·문제 해결·참조·설명, Diátaxis와 같은 축)으로 잡고, 결정 기록은 Nygard ADR에 MADR의 `검토한 대안`·`확인 방법`을 더하고, 장애 분석서는 Google SRE 예시의 절 이름, 구조 그림은 C4 검토표를 쓴다. 작성 절차에는 Anthropic `doc-coauthoring`의 독자 시험(문서만 받은 새 에이전트에게 독자 질문을 던져 답을 대조)을 넣는다. 문장 규칙은 이미 있는 `write-locationquest-text`와 `check_writing.py`를 그대로 부르고 새 스킬에 다시 쓰지 않는다.

LocationQuest 쪽에서 비어 있는 곳은 셋이다. 용어 사전이 없다. 정본 22개 가운데 그림이 있는 것은 3개다(`CANONICAL.md`, `SOURCE-PIPELINE-CANON.md`, `design/TERRAIN-DATA-CANON.md`). 581줄인 `INFRASTRUCTURE-MIGRATION-CANON.md`에는 그림이 없다. `ADR-001-MACOS-NATIVE.md`(11줄)에는 검토한 대안과 결과 절이 없다.

토스 가이드(CC BY-NC-SA 4.0)와 Diátaxis(CC BY-SA 4.0)는 원칙만 가져와 우리 말로 다시 쓰고 예문·프롬프트는 복사하지 않는다. LocationQuest는 고객 납품 작업이라 비영리 조건과 동일조건 변경허락 조건에 걸린다.

## 1. 에이전트 스킬

### 1.1 이 맥에 설치된 스킬

| 스킬 | 위치 | 범위 | 기술 문서에 쓸 부분 | 라이선스 |
| --- | --- | --- | --- | --- |
| `write-locationquest-text` | `LocationQuest/.agents/skills/` (`.claude/skills/`에 링크, `~/.claude/skills/`에도 사본) | 화면·퀘스트·오류 문구, 정본·보고 문장. 메타카피·면책·얼버무림·작성자 태도·자기합리화·AI 상투문·과장·근거 없는 수치 금지. 쉬운 말(내부 용어·경로·해시를 본문에서 일상어로). 점검 순서와 `verification/check_writing.py` | 문장 단위 규칙 전부. 새 스킬은 이 스킬을 먼저 읽게 하고 규칙을 다시 적지 않는다 | 프로젝트 자체 |
| `write-locationquest-report` | 같은 곳 | 보고서·제안서·고객 보고·작업 기록·에이전트 보고·PR 본문의 순서(결론→바꾼 것과 결과→근거→확인하지 못한 것→요청) | 장애 분석서의 `결론 먼저`, 확인하지 못한 것을 `확인할 항목 · 담당 · 확인 시점`으로 쓰는 형식 | 프로젝트 자체 |
| `write-locationquest-quote` | 같은 곳 | 견적서 | 없음 | 프로젝트 자체 |
| `write-with-voice` | `~/.claude/plugins/synced/…/write-with-voice/` | 보고서·원고·화면 문구의 목소리 보존. 유형은 `public`·`report`·`proposal`·`voice` 넷이고 기술 문서 유형은 없다. `scripts/audit.mjs` 규칙 검사기 | 없음. LocationQuest 안에서는 프로젝트 스킬이 우선한다 | 설치본에 라이선스 표기 없음 |
| `documentation-and-adrs` (addy agent-skills 0.6.12) | `~/.claude/plugins/cache/addy-agent-skills/agent-skills/0.6.12/skills/` (ProjectGameDev 등 여러 프로젝트 범위로 설치) | ADR 틀(상태·날짜·맥락·결정·검토한 대안·결과), ADR을 지우지 않고 대체하는 규칙, README·변경 기록·API 주석 | `기존 관례를 먼저 따른다`(이미 있는 ADR 번호·위치·제목을 이어 쓴다), 대안마다 장단점과 기각 이유 | MIT |
| `anthropic-skills:docs`·`docx`·`pdf` | 동기화된 Anthropic 스킬 | 파일 형식 생성 | 없음(글쓰기 지침이 아니다) | — |

`claude-plugins-official` 마켓플레이스의 `claude-md-management`는 CLAUDE.md 관리용이라 범위 밖이다.

### 1.2 Anthropic 공식 저장소

[github.com/anthropics/skills](https://github.com/anthropics/skills) `skills/` 아래 19개: academy-guide, algorithmic-art, brand-guidelines, canvas-design, claude-api, discernment-nudge, doc-coauthoring, docx, frontend-design, internal-comms, mcp-builder, pdf, pptx, skill-creator, slack-gif-creator, theme-factory, web-artifacts-builder, webapp-testing, xlsx. README는 "많은 스킬이 Apache 2.0"이라고 적고, 저장소 전체 라이선스 파일은 없다.

| 스킬 | 내용 | 채택 | 라이선스 |
| --- | --- | --- | --- |
| [`doc-coauthoring`](https://github.com/anthropics/skills/blob/main/skills/doc-coauthoring/SKILL.md) | 제안서·명세·결정 문서·RFC를 세 단계로 쓴다. ① 맥락 모으기(문서 종류·독자·바라는 효과·틀·제약을 묻고 빈칸마다 질문 5~10개) ② 절마다 질문→후보 5~20개→고르기→초안→부분 수정, 세 번 연속 큰 수정이 없으면 뺄 것을 묻는다 ③ 독자 시험: 독자 질문 5~10개를 만들고, 질문마다 문서와 질문만 받은 새 에이전트에게 답하게 해 맞고 틀린 것을 정리한 뒤, 모호함·잘못된 전제·모순을 따로 점검시킨다. 새 에이전트가 같은 답을 내고 새 빈칸이 나오지 않으면 끝 | ③ 독자 시험을 그대로 채택. ①②는 사용자와 주고받는 대화형이라 자율 에이전트용으로 줄인다 | 폴더에 LICENSE 파일 없음. 방식만 가져오고 문장은 옮기지 않는다 |
| [`internal-comms`](https://github.com/anthropics/skills/tree/main/skills/internal-comms) | 진행 보고(3P: 진척·계획·문제), 사내 소식, FAQ, 장애 보고를 `examples/` 안내 파일로 나눈다 | 문서 종류마다 참고 파일을 따로 두고 해당 파일만 읽게 하는 구성 | Apache 2.0(폴더의 LICENSE.txt) |
| `skill-creator` | 스킬 작성·평가 | 스킬을 만들 때 쓴다 | Apache 2.0 |

### 1.3 커뮤니티 스킬

| 스킬 | 내용 | 채택 | 라이선스 |
| --- | --- | --- | --- |
| [mcollina/skills `documentation`](https://github.com/mcollina/skills) | Diátaxis 네 유형 판정 → 유형별 패턴 → 유형을 섞지 않고 서로 링크 → 유형별 통과 질문(튜토리얼: 초보자가 외부 도움 없이 끝까지 가는가 / 방법 안내: 경험자의 문제를 푸는가 / 참조: 원하는 사실을 30초 안에 찾는가 / 설명: 왜를 이해하는가) | 유형별 통과 질문을 점검표에 넣는다 | MIT |
| [github/awesome-copilot `documentation-writer`](https://github.com/github/awesome-copilot/tree/main/skills/documentation-writer) | Diátaxis 전문가 역할, 문서 종류·독자·목표·범위를 정한 뒤 목차 승인을 받고 쓴다 | 쓰기 전에 정할 네 값(종류·독자·목표·범위) | MIT |
| [DaleSeo/korean-skills `style-guide`](https://github.com/DaleSeo/korean-skills) | 한국어 문서의 어조·용어·숫자와 단위·목록·인용·날짜 표기 일관성 7범주. 프로젝트 규칙 우선, 같은 개념에 표기가 여럿이면 다수 표기로 통일 제안 | 숫자·단위·날짜 표기 일관성 범주를 숫자 규칙에 참고 | MIT |
| [jnu-econovation `claude-skills-technical-writing`](https://skillsmp.com/creators/jnu-econovation/auth-econovation-fe/claude-skills-technical-writing) | 토스 가이드를 참고 자료로 두고 유형 분류→구조 검토→문장 다듬기 3단계 | 단계 구성만 참고. 토스 원문 사본을 저장소에 넣는 방식은 따르지 않는다(라이선스) | 확인하지 못함 |
| oxidecomputer/claude-plugins `diataxis`, joshuadavidthomas·pproenca `diataxis` | Diátaxis 원문을 근거로 한 분류·작성 | mcollina 판과 겹친다 | oxide는 라이선스 없음, 나머지 MIT |

## 2. 기술 문서 틀

| 틀 | 출처 | 라이선스 | 구조 | LocationQuest에 쓸 곳 |
| --- | --- | --- | --- | --- |
| Diátaxis | [diataxis.fr/compass](https://diataxis.fr/compass/), [저장소](https://github.com/evildmp/diataxis-documentation-framework) | CC BY-SA 4.0 | 두 질문: 행동을 안내하는가 지식을 주는가 / 배우는 중인가 쓰는 중인가. 행동·배움=튜토리얼, 행동·사용=방법 안내, 지식·사용=참조, 지식·배움=설명. 한 문서에 한 유형 | 문서 종류 판정. 토스 가이드의 네 유형과 같은 축이다 |
| 토스 문서 유형 | [technical-writing.dev](https://technical-writing.dev) · [toss/technical-writing](https://github.com/toss/technical-writing) | CC BY-NC-SA 4.0 | 학습 중심·문제 해결(방법 안내·트러블슈팅)·참조·설명 | 첫 독자가 토스 개발자라 같은 이름을 쓴다 |
| Nygard ADR | [cognitect.com 2011-11-15](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions) | CC0 1.0 | 제목(짧은 명사구) · 맥락(서로 당기는 힘을 사실로) · 결정(능동문 "We will…") · 상태(제안·채택·폐기·대체) · 결과(좋은 것·나쁜 것·중립 모두). 1~2쪽. 번호는 늘기만 하고 다시 쓰지 않는다. 뒤집힌 결정은 지우지 않고 대체됨으로 표시 | 결정 기록 틀의 바탕 |
| MADR 4.0.0 | [adr.github.io/madr](https://adr.github.io/madr/) · [템플릿](https://github.com/adr/madr/blob/main/template/adr-template.md) | MIT 또는 CC0 | 맥락과 문제 · 결정 동인 · 검토한 선택지 · 결정 결과(고른 이유, 기각한 이유) · 결과(좋음·나쁨) · 확인(구현이 결정을 따르는지 무엇으로 확인하는가) · 선택지별 장단점 | `검토한 대안`과 `확인 방법`. 확인 방법은 LocationQuest의 검사 스크립트 링크로 채운다 |
| Google 설계 문서 | [Design Docs at Google, Malte Ubl, 2020-07-06](https://www.industrialempathy.com/posts/design-docs-at-google/) | 표기 없음(인용만) | 맥락과 범위 · 목표와 비목표 · 설계(개요→상세, 절충 중심, 시스템 맥락 그림, API·저장 구조는 윤곽만) · 검토한 대안 · 횡단 관심사(보안·개인정보·관측). 큰 과제 10~20쪽, 작은 설계 1~3쪽. 답이 하나뿐인 문제, 절충 없는 구현 설명서에는 쓰지 않는다. 설계가 바뀌면 문서를 고친다 | 설계 문서 틀. `비목표`는 PRD 범위와 맞춘다 |
| RFC | [Rust RFC 템플릿](https://github.com/rust-lang/rfcs/blob/master/0000-template.md) | MIT/Apache-2.0 | 요약 · 동기 · 사용자 관점 설명 · 구현 관점 설명 · 단점 · 근거와 대안 · 선행 사례 · 미해결 질문 · 이후 가능성 | 설계 문서에 `미해결 질문` 절을 둔다. 별도 RFC 절차는 만들지 않는다 |
| arc42 | [arc42.org](https://arc42.org) · [저장소](https://github.com/arc42/arc42-template) | CC BY-SA 4.0 | 12절: 소개와 목표 · 제약 · 맥락과 범위 · 해법 전략 · 구성 요소 보기 · 실행 보기 · 배포 보기 · 횡단 개념 · 설계 결정 · 품질 요구 · 위험과 기술 부채 · 용어집 | 인프라 정본의 빠진 절 점검표(배포 보기, 실행 보기, 위험, 용어집). 12절 틀을 통째로 씌우지 않는다 |
| C4 모델 | [c4model.com](https://c4model.com/) · [표기](https://c4model.com/diagrams/notation) · [검토표](https://c4model.com/diagrams/checklist) | CC BY 4.0 | 시스템 맥락 · 컨테이너 · 컴포넌트 · 코드 4단계, 보조로 시스템 전경 · 동적 · 배포 그림. 표기와 도구에 묶이지 않는다 | 구조 그림 규칙(5절) |
| 장애 분석서 | [Google SRE 책 사후 분석 문화](https://sre.google/sre-book/postmortem-culture/) · [예시](https://sre.google/sre-book/example-postmortem/) | CC BY-NC-ND 4.0 | 작성 조건: 사용자에게 보인 중단·저하, 데이터 손실, 운영자 개입(되돌리기 등), 기준을 넘는 복구 시간, 감시 실패. 비난 없는 분석. 검토하지 않은 분석서는 없는 것과 같다. 예시 절: 날짜·작성자·상태 · 요약 · 영향 · 근본 원인 · 계기 · 해결 · 발견 경위 · 조치 항목(조치·종류·담당·이슈) · 배운 점(잘된 것·잘못된 것·운이 좋았던 것) · 시간순 기록 · 근거 자료 | 장애 분석서 틀. 절 이름만 쓴다(변경 금지 조건) |
| PagerDuty 사후 분석 | [incident-response-docs](https://github.com/PagerDuty/incident-response-docs) | Apache 2.0 | 개요 · 무슨 일이 있었나 · 기여 요인 · 해결 · 영향 · 대응자 · 시간순 기록 · 잘된 것/못한 것 · 조치 항목 · 내부·외부 공지문 | `대응자`, `외부 공지문`(고객에게 보낼 문안은 고객 보고 규칙으로) |
| 운영 절차서 | [SkeltonThatcher run-book-template](https://github.com/SkeltonThatcher/run-book-template) | 라이선스 없음(구조만 참고) | 서비스 개요·담당 · 운영 시간 · 데이터 흐름 · 인프라·네트워크 · 장애 내성 · 부하 · 환경 차이 · 필요 자원 · 보안·접근 · 설정·비밀 관리 · 백업·복원 절차 … | 운영 절차서 틀의 절 후보. LocationQuest의 `OPERATIONS-HANDOVER.md`와 대조할 점검표 |

## 3. 기술 글쓰기 지침

### 3.1 토스 테크니컬 라이팅 가이드

주소: [technical-writing.dev](https://technical-writing.dev)(응답 200 확인), 원본 [github.com/toss/technical-writing](https://github.com/toss/technical-writing)(별 1,168개, 마지막 갱신 2026-02-04). 라이선스 CC BY-NC-SA 4.0, 저작권 Viva Republica. 토스 Technical Writer 채용 공고가 이 가이드를 사내 문서 기준과 AI 글쓰기 지침의 바탕으로 든다.

| 절 | 규칙 | 채택 |
| --- | --- | --- |
| 문서 유형 정하기 | 독자의 목적으로 학습·문제 해결·참조·설명을 고른다. 유형별 점검표: 학습(목표 제시, 따라 해도 오류 없음, 단계별, 실행되는 예제) / 문제 해결(원인과 현상을 나눈다, 오류 메시지·로그, 바로 쓸 해결책과 원리, 운영체제·판본별 차이) / 참조(정확·완전, 일관된 구조, 찾기 쉬움, 예제) / 설명(배경과 원리, 그림, 선행 지식 안내) | 채택 |
| 한 페이지에서 하나만 | 핵심 목표 하나. 제목이 `####`(4단계)까지 내려가면 나눈다. 여러 개념은 개요 페이지에서 각 문서로 잇는다 | 채택. 현재 정본은 `INFRASTRUCTURE-MIGRATION-CANON.md`만 `####`이 2개 있다 |
| 가치를 먼저 | 기능·설정 나열보다 독자가 얻는 결과를 먼저 | 바꿔서 채택: `결과와 할 일을 먼저`. 토스 예문의 `50% 빨라집니다`처럼 근거 없는 수치는 우리 규칙에 걸린다 |
| 개요 빠트리지 않기 | 제목 바로 아래에 개요, 읽고 무엇을 할 수 있는지 | 바꿔서 채택. 토스 예문 `이 문서는 … 설명합니다`는 사용자가 금지한 메타카피다. 첫 문단에 결론·현재 규칙·할 일을 바로 쓴다 |
| 예측 가능하게 | 같은 수준의 절은 같은 위계와 형식, 단계는 번호 | 채택 |
| 자세히 설명하기 | 새 개념은 한두 문장으로 정의, 동작 조건·입력·상태·시간에 따른 차이·단위를 쓴다(예: 지속 시간 필드의 종료 조건별 의미와 밀리초 단위) | 채택. 숫자 규칙과 용어 사전의 근거 |
| 제목 | 핵심 키워드, 같은 수준은 같은 문형 | 채택 |
| 필요한 정보만 | 짧은 문장, 메타 담화(`앞에서 설명했지만`, `아시다시피`) 줄이기 | 이미 `write-locationquest-text`에 있다 |
| 구체적으로 | 명사 대신 동사(`진행`, `수행` 빼기), 누가·무엇을·어디에·어떻게, 직역 개발 은어(`던진다`) 대신 실제 동작, 수치·기준(`많을 때` 금지), 앞에서 나온 값의 출처를 다시 밝힌다 | 채택. 앞 두 개는 문장 규칙이라 텍스트 스킬에 보탤 후보 |
| 일관되게 | 공식 기술 용어, 한 개념 한 표기, 약어는 처음에 풀어 쓰기, 외래어 표기는 사용 빈도 | 채택. 용어 사전 규칙의 근거 |
| 자연스러운 한국어 | 불필요한 한자어·번역체(`처리를 수행`) 빼기 | 텍스트 스킬에 보탤 후보 |
| 주체 분명히 | 도구를 행동 주체로 쓰지 않고 능동형 | 보류. LocationQuest 정본은 `서버는 LLM을 부르지 않는다`처럼 시스템을 주체로 쓴다. 시스템 동작을 적는 정본에서는 시스템 주체가 정확하다 |
| AI와 함께 쓰기 | 유형 정하기·구조 검토·문장 다듬기 프롬프트, 입력은 문서 목표·독자 수준·프로젝트 상황·추가 고려 | 입력 네 값만 채택. 프롬프트 문장은 복사하지 않는다 |

문체 차이: 토스 가이드는 해요체, LocationQuest 정본은 한다체다. 프로젝트 문체를 유지한다.

### 3.2 그 밖의 지침

| 지침 | 출처 | 라이선스 | 채택할 규칙 |
| --- | --- | --- | --- |
| Google Technical Writing One·Two | [developers.google.com/tech-writing](https://developers.google.com/tech-writing/overview) · [독자](https://developers.google.com/tech-writing/one/audience) · [문서](https://developers.google.com/tech-writing/one/documents) | 본문 CC BY 4.0, 코드 Apache 2.0 | "좋은 문서 = 독자가 일을 하는 데 필요한 지식과 기술 − 독자가 이미 가진 지식과 기술". 독자는 역할과 근접도(이 과제·관련 도구를 얼마나 아는가)로 정한다. 지식의 저주. 범위와 비범위, 독자와 선행 지식을 밝힌다. 독자가 첫 문단에서 멈춘다고 보고 핵심을 앞에. Two 과정의 그림(illustrations)·예제 코드·큰 문서·편집 단원 |
| Google 개발자 문서 스타일 | [developers.google.com/style](https://developers.google.com/style) | CC BY 4.0 | 단어 목록 방식의 용어 정리 |
| Microsoft Writing Style Guide | [Top 10 tips](https://learn.microsoft.com/en-us/style-guide/top-10-tips-style-voice) · [한국어 현지화 스타일 가이드](https://aka.ms/korean-styleguide) | 재사용 허락 표기 없음(인용만) | 가장 중요한 것을 앞에, 훑어 읽을 수 있게 핵심어를 앞에, 다음 행동을 분명히, 군더더기 단어 빼기. 한국어 현지화 가이드는 띄어쓰기·외래어·문장부호 표기 기준으로 참조 |
| Write the Docs 문서 원칙 | [writethedocs.org/guide/writing/docs-principles](https://www.writethedocs.org/guide/writing/docs-principles/) | 표기 없음 | 훑어 읽기 쉬움, 예제는 참조와 분리, 일관성, 최신(낡은 문서는 없는 문서보다 나쁘다), 코드 가까이, 한 내용 한 곳, 절 단위로 링크 가능, 선행 개념을 먼저, 다루는 범위가 일부면 밝힌다 |
| GitHub Docs 콘텐츠 모델 | [docs.github.com 콘텐츠 모델](https://docs.github.com/en/contributing/style-guide-and-content-model/about-the-content-model) | 페이지에 표기 없음, github/docs 저장소 LICENSE는 CC BY 4.0 | 개념 → 참조 → 절차(켜기·쓰기·관리·끄기·지우기) → 문제 해결 순서. 한국어판 스타일 가이드는 일반 문체를 Microsoft 가이드에 맡긴다 |
| 한국어 자료 | 토스 가이드, Microsoft 한국어 현지화 가이드, [W3C 한글 조판 요구사항(klreq)](https://www.w3.org/TR/klreq/), DaleSeo `style-guide` | 각각 위 표기 | 공개된 한국어 기술 문체 지침 가운데 문서 구조까지 다루는 것은 토스 가이드뿐이다 |

## 4. 자동 점검 도구

### 4.1 LocationQuest에 이미 있는 것

| 검사 | 확인하는 것 |
| --- | --- |
| `verification/document-authority.mjs` | 문서 등급과 위계 줄([문서 등급](../../CANONICAL.md#문서-등급)) |
| `verification/check_writing.py` | 메타카피·면책·얼버무림·작성자 태도·자기합리화·AI 상투문·과장·근거 없는 수치·보고 형식 습관. NFKC 정규화, 예외는 `writing-exceptions.tsv`에 문장 단위 |
| `verification/check-doc-links.mjs` | 문서 링크와 코드 경로가 실제로 있는지, 제목 앵커(GitHub 방식), 모듈마다 담당 정본 링크, 관계도 수록 |
| `npm run check:docs` | 위 셋을 차례로 실행 |

외부 주소 생존 확인, 마크다운 형식, 용어 일관성, 문서 사이 숫자 불일치, 그림 문법은 아직 검사가 없다. 맥미니에 vale·markdownlint·lychee는 설치되어 있지 않다.

### 4.2 외부 도구

| 도구 | 출처 | 라이선스 · 최신판 | 쓸 수 있는 것 | LocationQuest 판단 |
| --- | --- | --- | --- | --- |
| Vale | [vale-cli/vale](https://github.com/vale-cli/vale) · [어휘 목록](https://vale.sh/docs/keys/vocab) | MIT · v3.30.0(2026-12-05) | 마크업을 이해해 코드 블록을 건너뛰는 문체 검사. `existence`·`substitution` 규칙, `accept.txt`·`reject.txt` 어휘 목록(허용 표기를 정확한 대소문자로 강제), `nonword: true`로 단어 경계 끄기. 공식 스타일 Google·Microsoft·write-good(MIT) | 한국어 전용 규칙 묶음이 없고, 조사가 붙는 한국어에서는 단어 경계 규칙이 맞지 않는다. 같은 일을 하는 `check_writing.py`가 있어 들이지 않는다. 어휘 목록의 허용/거부 두 칸 구조만 용어 사전에 가져온다 |
| markdownlint-cli2 | [DavidAnson/markdownlint-cli2](https://github.com/DavidAnson/markdownlint-cli2) | MIT | 제목 단계 건너뛰기, 표 열 수, 코드 블록 언어 표기 등 | Node 개발 의존성(ADR-001이 허용하는 잠금 파일 패키지)으로 들인다. 규칙은 제목 단계(MD001)·코드 블록 언어(MD040)·표 열 수(MD056)만 켠다 |
| lychee | [lycheeverse/lychee](https://github.com/lycheeverse/lychee) | Apache 2.0 · 0.24.2 | 외부 주소 생존 확인 | 별도 바이너리. 외부 주소 검사는 네트워크 상태에 따라 결과가 바뀌므로 `check:docs`에 넣지 않고 출처 목록을 고칠 때만 돌린다 |
| markdown-link-check | [tcort/markdown-link-check](https://github.com/tcort/markdown-link-check) | ISC | 같은 용도의 npm 도구 | lychee 대신 Node 안에서 돌릴 때 |
| textlint | [textlint/textlint](https://github.com/textlint/textlint) | MIT | 플러그인형 문장 검사. 일본어 기술 문서 규칙 묶음(`textlint-rule-preset-ja-technical-writing`, MIT)이 있다 | 한국어 규칙 묶음이 없다. 들이지 않는다 |
| mermaid-cli | [mermaid-js](https://github.com/mermaid-js/mermaid) | MIT | 그림 문법 확인과 이미지 생성 | 헤드리스 브라우저를 함께 받는다. 이미 쓰는 Playwright 브라우저로 Mermaid 파서만 돌리는 검사를 따로 짜는 편이 의존성이 적다 |

### 4.3 숫자·용어 일관성 사례

- Kubernetes 문서는 판본 번호를 설정 파일(`hugo.toml`의 `latest = "v1.37"`) 한 곳에 두고 본문에서는 `{{< skew currentVersion >}}` 단축 코드로 부른다. 설치 안내 한 쪽에 5번 쓰인다. 판본이 바뀌면 설정 한 줄만 고친다. [install-kubeadm.md](https://github.com/kubernetes/website/blob/main/content/en/docs/setup/production-environment/tools/kubeadm/install-kubeadm.md)
- Kubernetes 용어집은 용어마다 파일 하나에 `id`·`title`·`short_description`·`aka`(다른 이름)·`full_link`(담당 문서)·`tags`를 두고, 본문은 `glossary_tooltip`으로 정의를 불러온다. [pod.md](https://github.com/kubernetes/website/blob/main/content/en/docs/reference/glossary/pod.md) · CC BY 4.0
- Vale의 `accept.txt`/`reject.txt`는 허용 표기와 금지 표기를 정규식 한 줄씩 둔다.
- DaleSeo `style-guide`는 한 문서 안에서 같은 개념의 표기가 갈리면 가장 많이 쓴 표기로 통일을 제안한다.

## 5. 그림 규칙

| 근거 | 규칙 |
| --- | --- |
| [C4 표기](https://c4model.com/diagrams/notation) | 모든 그림에 그림 종류와 범위를 밝힌 제목(예: `시스템 맥락 그림: LocationQuest`), 범례(모양·색·테두리·선·화살촉의 뜻). 모든 요소에 이름·종류·한 줄 역할. 선은 한 방향, 의도를 적은 이름표(`쓴다` 한 단어 금지), 프로세스 사이 선에는 기술·프로토콜(HTTPS, PostgreSQL 연결 등) |
| [C4 검토표](https://c4model.com/diagrams/checklist) | 제목·종류·범위·범례가 있는가 / 요소마다 이름·종류·역할·기술 / 약어·색·모양·아이콘·테두리·크기의 뜻 / 화살표마다 의도 이름표, 이름표와 방향 일치, 기술, 화살촉·선 모양의 뜻 |
| C4 4단계 | 한 그림에 한 단계. 넘치면 단계를 나눈다(맥락 → 컨테이너 → 컴포넌트). 배포는 배포 그림, 시간 순서는 동적 그림 |
| 토스 설명 문서, Google Tech Writing Two 그림 단원 | 개념·흐름 설명에 그림을 쓴다 |
| Structurizr([Apache 2.0](https://github.com/structurizr/java)) | 모델을 한 번 정의하고 여러 보기를 만든다. 같은 요소를 그림마다 따로 그려 이름이 갈라지지 않게 한다 |
| Mermaid([MIT](https://github.com/mermaid-js/mermaid), GitHub가 마크다운 안에서 그린다) | LocationQuest는 이미 `CANONICAL.md` 관계도 등 5개 문서에서 쓴다. 그림의 원본은 글자로 둔다 |

무엇을 어떤 그림으로 그릴지:

| 내용 | 그림 | Mermaid 문법 |
| --- | --- | --- |
| 시스템 밖 사람·서비스와의 관계(참가자, 운영자, Vercel, Neon, 지도 자료 원천) | C4 시스템 맥락 | `flowchart` |
| 실행 단위와 연결(Next.js 앱, API, PostgreSQL, 지도 정적 파일, MCP) | C4 컨테이너 | `flowchart` + `subgraph` |
| 요청 하나의 시간 순서(사진 제출 → 접수 → 심사 → 점수) | 동적 그림 | `sequenceDiagram` |
| 상태와 전이(퀘스트 제안·수락·제출·확정·만료) | 상태도 | `stateDiagram-v2` |
| 판정 규칙(위치 15m 안/밖, 마감 전/후) | 판정 순서도 | `flowchart`의 마름모 분기 |
| 어디에 무엇이 배포되는가 | C4 배포 | `flowchart` + `subgraph` |

## 6. 채택 제안

### 6.1 스킬 사이의 경계

| 할 일 | 맡는 곳 |
| --- | --- |
| 문장: 금지 표현, 쉬운 말, `check_writing.py`, 예외 목록 | `write-locationquest-text`. 새 스킬은 "먼저 읽는다" 한 줄과 링크만 둔다 |
| 보고서·제안서·고객 보고·작업 기록·PR 본문·에이전트 보고 | `write-locationquest-report` |
| 문서 등급·위치·파일 이름·위계 줄·한 규칙 한 곳 | `CANONICAL.md`. 새 스킬은 링크만 둔다 |
| 문서 종류 판정, 종류별 틀, 독자 수준, 숫자 근거 형식, 용어 사전, 그림, 독자 시험, 기존 문서 진단, 점검표 | 새 `write-locationquest-techdoc` |

새 스킬 머리말 설명 초안:

```text
LocationQuest의 정본·안내·ADR·설계 문서·운영 절차서·장애 분석서·참조 문서·README를 새로 쓰거나 구조를 고치거나 진단할 때 적용한다. 문서 종류를 정해 틀을 고르고, 독자 수준, 숫자 근거, 용어 사전, 그림 규칙을 적용한 뒤 독자 시험을 돌린다. 문장 규칙은 write-locationquest-text, 보고서·제안서·작업 기록은 write-locationquest-report를 따른다.
```

### 6.2 문서 종류별 틀

쓰기 전에 네 값을 정한다: 종류, 독자(역할과 이미 아는 것), 독자가 읽고 할 일, 범위와 범위 밖. 출처: 토스 `AI와 함께 쓰기`의 입력 넷, awesome-copilot `documentation-writer`, Google `문서` 단원. 네 값은 작성 입력이고 본문에 `이 문서는 …` 문장으로 쓰지 않는다(사용자 금지 사항). 범위 밖은 설계 문서의 `비목표` 절로만 쓴다.

| 종류 | 토스·Diátaxis 유형 | 등급·위치(CANONICAL) | 절 | 출처 |
| --- | --- | --- | --- | --- |
| 정본(규칙) | 참조 + 설명 | 정본 `*-CANON.md` | 위계 줄 → 첫 문단에 현재 규칙의 결론 → 규칙 절(조건·결과·수치·담당 코드·검사 링크) → 그림 → 근거 링크. 경과·날짜별 사실은 기록으로 | CANONICAL, 토스 `한 페이지 하나`, Write the Docs `한 내용 한 곳` |
| 인프라 정본 점검 절 | 참조 + 설명 | 정본 | 맥락과 범위(시스템 맥락 그림) · 배포 보기(배포 그림, 운영 대상과 판본) · 실행 보기(주요 요청의 순서도) · 품질 목표(60프레임 등 수치와 측정 조건) · 위험과 대응 · 용어 링크 | arc42 3·6·7·10·11·12절, C4 |
| ADR | 설명 | 정본 `ADR-NNN-*.md`(기존 번호를 잇는다) | 제목(명사구) · 위계 줄에 상태와 날짜(`채택 2026-12-04`, `대체: ADR-00N`) · 맥락(서로 당기는 조건을 사실로) · 결정(`~한다`) · 검토한 대안(대안마다 장단점과 기각 이유) · 결과(좋은 것·나쁜 것) · 확인 방법(검사 스크립트·실행 기록 링크). 1~2쪽. 뒤집으면 새 ADR을 쓰고 옛 ADR에 `대체됨`을 단다 | Nygard, MADR 4.0.0, addy `documentation-and-adrs` |
| 설계 문서 | 설명 | 결정 전에는 `research/`, 채택 뒤 규칙은 담당 정본으로 옮긴다 | 맥락과 범위 · 목표와 비목표 · 설계(개요 → 상세, 절충) · 시스템 맥락 그림 · API·저장 구조 윤곽 · 검토한 대안 · 보안·개인정보·관측 · 미해결 질문(`확인할 항목 · 담당 · 확인 시점`) | Google 설계 문서, Rust RFC |
| 방법 안내·운영 절차서 | 문제 해결(방법 안내) | 안내 `*-GUIDE.md`, `OPERATIONS-HANDOVER.md` | 언제 쓰는가(계기·증상) · 필요한 권한과 준비 · 번호 붙인 단계(단계마다 명령과 기대 결과) · 확인 방법 · 되돌리기 · 넘길 곳 | 토스 문제 해결 유형, run-book-template, Microsoft `다음 행동을 분명히` |
| 튜토리얼(처음 받는 개발자용) | 학습 | 안내 README | 목표(끝나면 무엇이 돌아가는가) · 준비(맥미니 기준 도구와 판본, ADR-001) · 단계 · 각 단계의 기대 화면·출력 · 자주 막히는 곳 | 토스 학습 유형, Diátaxis 튜토리얼 |
| 트러블슈팅 | 문제 해결 | 안내 | 증상(오류 메시지·로그 원문) · 원인 · 해결(명령·설정) · 해결 원리 · 환경별 차이(기기·브라우저·판본) | 토스 문제 해결 유형 |
| 참조(API·DB 함수·설정값·검사 목록) | 참조 | 정본의 표 또는 안내 | 항목마다 같은 열: 이름 · 형식 · 단위 · 기본값 · 필수 여부 · 조건별 의미 · 예 · 담당 코드 링크 | 토스 참조 유형, mcollina `30초 안에 찾는가` |
| 장애 분석서 | 설명 | 기록 `records/*-YYYYMMDD.md` | 위계 줄에 날짜·상태 · 결론(요약) · 영향(누가, 얼마나, 언제부터 언제까지, 수치) · 근본 원인 · 계기 · 해결 · 발견 경위 · 조치 항목 표(조치·종류·담당·이슈 링크) · 잘된 것 / 잘못된 것 / 운이 좋았던 것 · 시간순 기록(KST) · 근거 자료. 사람 대신 조건과 장치를 원인으로 쓴다. 작성 조건: 운영 주소의 참가자 흐름 중단, 데이터 손실, 운영 DB 수동 개입, 배포 되돌리기 | Google SRE, PagerDuty, report 스킬의 결론 먼저 |

### 6.3 숫자 근거 규칙

1. 수치에는 값·단위·대상·조건(기기·브라우저·판본·데이터 양)·측정 시점·출처 링크를 붙인다. 출처: 토스 `구체적인 수치나 기준`, `자세히 설명하기`(단위와 조건별 의미), LocationQuest `과장과 근거 없는 수치`.
2. 수치의 종류를 표기로 나눈다: `측정값`(재서 얻은 값, 실행 기록 링크), `목표`(정본이 정한 통과 기준), `상한`(코드·설정이 강제하는 값, 코드 링크), `추정`(산정 근거와 함께). 측정하지 않은 기기의 값은 쓰지 않는다. 출처: 메모리 `60프레임 절대 방어선`(느린 기기인지는 재서 판단), SRE `영향` 절.
3. 같은 수치는 담당 정본 한 곳에만 쓰고 다른 문서는 그 절을 링크한다. 코드 상수와 겹치는 수치(위치 허용 15m, 요청 상한 등)는 상수 위치를 링크한다. 출처: CANONICAL `한 규칙 한 곳`, Kubernetes `skew` 단축 코드.
4. 개선 수치는 전후 값과 같은 측정 조건을 함께 쓴다. 비율만 쓰지 않는다.
5. 날짜는 `YYYY-MM-DD`, 시각은 KST를 밝힌다. 단위 표기는 문서 전체에서 하나(`ms`/`밀리초` 중 하나). 출처: DaleSeo `숫자 및 단위`·`날짜 및 시간`.
6. 금액 표기는 report·quote 스킬을 따른다.

### 6.4 용어 사전 규칙

1. 용어 사전 파일 하나를 정본으로 둔다(제안: `GLOSSARY.md`, 표 한 개). 열: `용어`(쓰는 표기) · `쓰지 않는 표기` · `한 줄 정의` · `담당 정본` · `iOS 독자 풀이`(첫 등장 때 풀어 쓸 필요가 있으면 `예`). 출처: Kubernetes 용어집(`aka`, `full_link`), Vale `accept`/`reject`, 토스 `일관되게 쓰기`.
2. 한 개념은 한 표기만 쓴다. 코드 이름(테이블·함수)과 화면 이름이 다르면 둘 다 적고 어느 글에서 어느 쪽을 쓰는지 정한다(정본·작업 기록은 코드 이름 병기, 화면 문구는 화면 이름).
3. 약어와 제품 이름은 문서마다 처음 나올 때 한 줄로 푼다. `iOS 독자 풀이: 예` 항목은 반드시 푼다.
4. 새 용어를 만들면 같은 변경에서 사전에 행을 더한다. 사전에 없는 용어로 규칙을 정하지 않는다.
5. 검사: `쓰지 않는 표기`가 본문에 나오면 걸고, `iOS 독자 풀이: 예` 용어가 문서에서 처음 나올 때 괄호 풀이가 없으면 건다. `check_writing.py`와 같은 방식(정규식으로 후보를 찾고, 예외는 문장 단위 목록)으로 `verification/check-terms` 검사를 만든다.

### 6.5 그림 규칙

1. 이럴 때 그린다: 서비스·실행 단위가 셋 이상 이어질 때(구조), 요청이 세 단계 이상 오갈 때(순서), 상태가 셋 이상일 때(상태도), 판정 분기가 둘 이상 겹칠 때(판정 순서도). 그림 종류는 5절 표를 따른다. 출처: C4, 토스 설명 유형.
2. 그림마다 종류와 범위를 밝힌 제목, 범례, 요소별 이름·종류·한 줄 역할, 한 방향 화살표와 의도 이름표, 프로세스 사이 선의 기술·프로토콜. 한 그림에 C4 한 단계. 출처: C4 표기·검토표.
3. 그림 원본은 마크다운 안의 Mermaid 글자로 둔다. 이미지만 두지 않는다. 그림 바로 아래에 그림이 말하는 결론 한 문장을 쓴다(그림을 못 보는 독자와 검색용).
4. 같은 요소가 여러 그림에 나오면 노드 이름을 용어 사전 표기로 맞춘다. 요소가 많은 구조 그림(인프라 전체, PRD 요구별 정본·코드·검사 관계)은 노드 표와 간선 표를 데이터로 두고 Mermaid 블록을 만들어 넣는다.
   - 노드 표 열: `id` · `이름`(용어 사전 표기) · `종류`(사람/시스템/컨테이너/저장소/외부) · `역할` · `기술` · `담당 정본`
   - 간선 표 열: `출발` · `도착` · `의도`(동사구) · `기술·프로토콜` · `근거`(코드 경로)
   - 만드는 스크립트가 표에서 Mermaid를 만들고, 검사가 문서 안 블록과 표에서 만든 결과가 같은지 대조한다. 출처: Structurizr `모델 하나, 보기 여럿`, `check-doc-links.mjs`의 관계도 수록 검사 방식.
5. 판정 순서도의 분기 조건에는 정본의 수치와 단위를 그대로 쓰고(`위치 오차 15m 이하`), 숫자 규칙 3번에 따라 담당 정본을 링크한다.

### 6.6 독자 수준별 쓰기

| 독자 | 이미 아는 것 | 풀어 쓸 것 | 문서 |
| --- | --- | --- | --- |
| 토스 iOS 개발자(첫 독자) | Swift·앱 수명 주기, HTTP·JSON, Git·PR, 코드 리뷰, 토스 가이드의 문서 유형 이름 | Next.js App Router와 서버 코드 위치, Vercel 배포와 미리보기 주소, Neon PostgreSQL·마이그레이션, Three.js·WebGL 지도, MCP, 프로젝트 고유어(퀘스트 제안·접수·확정, 촬영 지점, 코스, 루비얀카) | 튜토리얼 README, 시스템 맥락·컨테이너 그림, 용어 사전 |
| 프로젝트 개발 에이전트 | 저장소 구조, 정본 체계 | 없음. 링크와 코드 경로를 쓴다 | 정본, ADR, 운영 절차서 |
| 운영자·고객 | 화면과 업무 | 내부 용어 전부 | 안내·고객 보고(report 스킬) |

규칙:

1. 독자는 역할과 근접도로 정한다. 근접도가 낮은 독자에게 필요한 것 = 할 일에 필요한 지식 − 이미 아는 지식. 출처: Google `독자` 단원.
2. 독자가 모르는 개념이 처음 나오면 한두 문장으로 정의하고 조건별 동작을 쓴다. 출처: 토스 `자세히 설명하기`.
3. 웹 개념을 iOS 개념에 빗댈 때는 동작이 같은 범위만 쓰고 다른 점을 바로 붙인다.
4. 선행 개념을 먼저 둔다. 처음 받는 개발자의 읽는 순서는 README 튜토리얼 → 시스템 맥락 그림 → PRD → 담당 정본이다. 출처: Write the Docs `누적`, GitHub Docs 개념 → 참조 → 절차 순서.

### 6.7 독자 시험

`doc-coauthoring` 3단계를 자율 에이전트용으로 옮긴다.

1. 독자(기본값: 토스 iOS 개발자)가 이 문서를 열 때 물을 질문 5~10개를 만든다. 질문마다 정답과 정답이 있는 절을 적어 둔다.
2. 질문마다 문서 본문과 질문만 준 새 에이전트에게 답하게 한다. 저장소 접근과 대화 맥락은 주지 않는다.
3. 답을 정답과 대조한다. 틀린 답, 문서가 전제한 지식, 모호한 문장, 문서 안 모순을 표로 남긴다.
4. 고친 뒤 같은 질문으로 다시 돌린다. 모든 질문에 정답이 나오고 새 빈칸이 없으면 끝낸다.
5. 질문·답·대조표는 작업 기록(`evidence/`)이나 PR 본문에 두고 문서 본문에는 넣지 않는다.

### 6.8 기존 문서 진단

"개선할 부분을 찾는다"는 요청에는 이 스킬의 점검표로 문서를 하나씩 보고 `문서 · 절 · 문제 · 근거 규칙 · 고칠 내용`을 표로 낸다. 이번 조사에서 잰 첫 후보:

| 문서 | 측정 | 고칠 내용 |
| --- | --- | --- |
| 저장소 전체 | 용어 사전 파일 없음 | 6.4의 `GLOSSARY.md` |
| 정본 22개 | Mermaid 그림이 있는 정본 3개 | 인프라·웹 구조·퀘스트 판정·시간 제한 정본에 6.5 그림 |
| `INFRASTRUCTURE-MIGRATION-CANON.md` | 581줄, 그림 0개, `####` 제목 2개 | 배포 그림·실행 순서도, 4단계 제목 절을 나누거나 올린다 |
| `ADR-001-MACOS-NATIVE.md` | 11줄, 검토한 대안·결과·확인 방법 절 없음 | 6.2 ADR 틀로 대안(Docker, Linux 가상 머신)과 확인 방법(검사 링크) 보강. 결정 내용은 바꾸지 않는다 |
| `WEB-ARCHITECTURE-CANON.md` | 137줄, 그림 0개 | C4 컨테이너 그림 |

### 6.9 점검표

1. 종류·독자·독자가 할 일·범위를 정했고, 종류에 맞는 6.2의 틀을 썼다. 한 문서에 한 종류다.
2. 첫 문단이 결론·현재 규칙·할 일이다. `이 문서는 …` 예고가 없다. (`write-locationquest-text`)
3. 위계 줄과 파일 위치가 CANONICAL 등급과 맞다. `npm run check:docs` 통과.
4. 제목은 3단계(`###`)까지, 같은 수준 제목은 같은 문형, 단계는 번호.
5. 모든 수치에 단위·조건·시점·출처가 있고 측정값·목표·상한·추정이 구분된다. 같은 수치를 다른 문서에 다시 쓰지 않았다.
6. 새 용어와 약어가 사전에 있고 첫 등장 때 풀었다. 쓰지 않는 표기가 없다.
7. 그림 조건(6.5-1)에 해당하는 내용에 그림이 있고, 그림이 C4 검토표를 통과한다. 원본이 글자다.
8. 유형별 통과 질문: 튜토리얼은 맥미니에서 처음부터 끝까지 따라 해 오류가 없었다 / 방법 안내는 단계마다 기대 결과와 되돌리기가 있다 / 참조는 항목마다 열이 같다 / 설명·ADR은 왜와 대안이 있다 / 장애 분석서는 조치 항목마다 담당과 이슈가 있다.
9. 명령·경로·판본·링크를 실제로 실행하거나 열어 확인했다.
10. 독자 시험(6.7)에서 모든 질문에 정답이 나왔다.

### 6.10 스킬 파일 구성안

```text
.agents/skills/write-locationquest-techdoc/
  SKILL.md                     # 경계(6.1), 쓰기 전 네 값, 종류 고르기, 점검표(6.9), 독자 시험(6.7)
  references/templates.md      # 6.2 종류별 절 목록과 짧은 예(우리 말로 새로 씀)
  references/numbers-terms.md  # 6.3 숫자, 6.4 용어
  references/diagrams.md       # 5절 표, 6.5 규칙, 노드·간선 표 형식
  references/sources.md        # 출처 URL·라이선스·가져온 것·가져오지 않은 것
  agents/openai.yaml           # 기존 스킬과 같은 Codex 연결
```

`.claude/skills/`에는 기존 스킬처럼 링크를 건다. 검사 확장은 `verification/check-terms`(6.4-5)와 그림 데이터 대조(6.5-4) 두 개이고 `check:docs`에 붙인다. markdownlint-cli2는 제목 단계·코드 블록 언어·표 열 수 세 규칙만 켜서 붙인다.

### 6.11 가져오지 않는 것

| 대상 | 이유 |
| --- | --- |
| 토스 가이드의 예문·프롬프트 원문, Diátaxis·arc42 원문 | 비영리·동일조건 라이선스. 원칙만 우리 말로 |
| 토스 `개요` 예문(`이 문서는 … 설명합니다`), Google 범위 문장(`This document describes …`) | 사용자가 금지한 메타카피. 범위는 작성 입력과 `비목표` 절로 |
| 토스 `가치를 먼저`의 효과 문장(`50% 빨라집니다`) | 근거 없는 수치. `결과와 할 일을 먼저`로 바꿈 |
| 토스 `도구를 주체로 쓰지 않기` | 시스템 동작을 적는 정본에서는 시스템 주체가 정확하다 |
| 해요체 | 프로젝트 정본은 한다체 |
| Vale, textlint | 한국어 규칙 묶음이 없고 `check_writing.py`와 겹친다 |
| `doc-coauthoring` 1·2단계의 사용자 질의 반복 | 사용자 결정이 필요한 것만 묻는 프로젝트 원칙과 맞지 않는다. 독자 시험만 채택 |
| arc42 12절 전체 틀, 별도 RFC 절차 | 정본 체계와 겹친다. 빠진 절 점검용으로만 |
| SRE 책 본문 | CC BY-NC-ND(변경 금지). 절 이름만 |

## 출처

| 출처 | 주소 | 라이선스 |
| --- | --- | --- |
| Anthropic skills | https://github.com/anthropics/skills | README: 많은 스킬이 Apache 2.0. `doc-coauthoring` 폴더에는 LICENSE 없음, `internal-comms`는 Apache 2.0 |
| addy agent-skills `documentation-and-adrs` 0.6.12 | 로컬 `~/.claude/plugins/cache/addy-agent-skills/agent-skills/0.6.12/skills/documentation-and-adrs/SKILL.md` | MIT |
| mcollina/skills | https://github.com/mcollina/skills | MIT |
| github/awesome-copilot | https://github.com/github/awesome-copilot | MIT |
| DaleSeo/korean-skills | https://github.com/DaleSeo/korean-skills | MIT |
| 토스 테크니컬 라이팅 가이드 | https://technical-writing.dev · https://github.com/toss/technical-writing | CC BY-NC-SA 4.0 |
| Diátaxis | https://diataxis.fr | CC BY-SA 4.0 |
| Nygard ADR | https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions | CC0 1.0 |
| MADR 4.0.0 | https://adr.github.io/madr/ | MIT 또는 CC0 |
| Design Docs at Google | https://www.industrialempathy.com/posts/design-docs-at-google/ | 표기 없음 |
| Rust RFC 템플릿 | https://github.com/rust-lang/rfcs/blob/master/0000-template.md | MIT/Apache-2.0 |
| arc42 | https://github.com/arc42/arc42-template | CC BY-SA 4.0 |
| C4 모델 | https://c4model.com | CC BY 4.0 |
| Google SRE 사후 분석 | https://sre.google/sre-book/postmortem-culture/ · https://sre.google/sre-book/example-postmortem/ | CC BY-NC-ND 4.0 |
| PagerDuty 사고 대응 문서 | https://github.com/PagerDuty/incident-response-docs | Apache 2.0 |
| run-book-template | https://github.com/SkeltonThatcher/run-book-template | 없음 |
| Google Technical Writing | https://developers.google.com/tech-writing | CC BY 4.0(코드 Apache 2.0) |
| Microsoft Writing Style Guide | https://learn.microsoft.com/en-us/style-guide/ · https://aka.ms/korean-styleguide | 재사용 허락 표기 없음 |
| Write the Docs | https://www.writethedocs.org/guide/writing/docs-principles/ | 표기 없음 |
| GitHub Docs 콘텐츠 모델 | https://docs.github.com/en/contributing/style-guide-and-content-model/about-the-content-model | github/docs 저장소 CC BY 4.0 |
| Vale | https://github.com/vale-cli/vale | MIT |
| markdownlint-cli2 | https://github.com/DavidAnson/markdownlint-cli2 | MIT |
| lychee | https://github.com/lycheeverse/lychee | Apache 2.0 |
| markdown-link-check | https://github.com/tcort/markdown-link-check | ISC |
| textlint | https://github.com/textlint/textlint | MIT |
| Mermaid | https://github.com/mermaid-js/mermaid | MIT |
| Structurizr | https://github.com/structurizr/java | Apache 2.0 |
| Kubernetes 문서(용어집, 판본 단축 코드) | https://github.com/kubernetes/website | CC BY 4.0 |

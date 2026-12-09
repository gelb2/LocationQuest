# 채택한 출처와 라이선스

[기록](../../../../CANONICAL.md#문서-등급) · 2026-12-09 · [LocationQuest PRD](../../../../PRD.md) · [기술 문서 스킬](../SKILL.md) · [글쓰기 스킬의 출처](../../write-locationquest-text/references/sources.md)

2026-12-09 사용자 지시("프로젝트 인프라 문서나 기술 문서 쓰는 스킬 같은걸 찾아보고, 그걸 채택하고, 테크니컬 라이팅 스킬 같은걸 만들어서 에이전트한테 쥐어주고 개선을 할 수 있는 부분을 찾아야 할거 같은데")로 설치된 스킬, 공개 스킬 저장소, 기술 문서 틀과 글쓰기 지침을 조사했다. 그대로 들여올 기술 문서 스킬은 없어서 아래 출처에서 원칙과 절 이름만 골라 이 스킬에 우리 말로 새로 썼다. 예문·프롬프트·본문은 옮기지 않았다. LocationQuest는 고객 납품 작업이라 비영리(NC)·동일조건 변경허락(SA)·변경 금지(ND) 조건이 붙은 출처의 문장을 넣지 않는다.

## 가져온 것

| 출처 | 주소 | 라이선스 | 가져온 것 | 둔 곳 |
| --- | --- | --- | --- | --- |
| 토스 테크니컬 라이팅 가이드 | https://technical-writing.dev · https://github.com/toss/technical-writing | CC BY-NC-SA 4.0, 저작권 Viva Republica | 원칙만 다시 썼다: 문서 유형 넷(학습·문제 해결·참조·설명)과 유형별 점검 항목, 한 페이지에 한 목표, 같은 수준 제목은 같은 문형, 새 개념은 조건·단위와 함께 정의, 한 개념 한 표기, 수치·기준을 구체적으로, AI와 쓸 때 정할 입력(목표·독자 수준·상황). 예문과 프롬프트 문장은 복사하지 않았다 | [문서 종류 고르기](../SKILL.md#문서-종류-고르기), [쓰기 전에 정할 네 값](../SKILL.md#쓰기-전에-정할-네-값), [숫자](numbers-terms.md#숫자), [용어](numbers-terms.md#용어) |
| Diátaxis | https://diataxis.fr | CC BY-SA 4.0 | 두 축(행동을 안내하는가 지식을 주는가 / 배우는 중인가 쓰는 중인가)과 한 문서에 한 유형 | [문서 종류 고르기](../SKILL.md#문서-종류-고르기) |
| Anthropic `doc-coauthoring` | https://github.com/anthropics/skills/blob/main/skills/doc-coauthoring/SKILL.md | 폴더에 라이선스 파일 없음 | 독자 시험 방식(문서와 질문만 받은 새 에이전트의 답을 정답과 대조). 문장은 옮기지 않았다 | [독자 시험](../SKILL.md#독자-시험) |
| Anthropic `internal-comms` | https://github.com/anthropics/skills/tree/main/skills/internal-comms | Apache 2.0 | 문서 종류마다 참고 파일을 나누고 필요한 파일만 읽게 하는 구성 | `references/` 폴더 구성 |
| mcollina/skills `documentation` | https://github.com/mcollina/skills | MIT | 유형별 통과 질문(참조는 30초 안에 찾는가 등) | [점검표](../SKILL.md#점검표) 8 |
| github/awesome-copilot `documentation-writer` | https://github.com/github/awesome-copilot | MIT | 쓰기 전에 정할 값(종류·독자·목표·범위) | [쓰기 전에 정할 네 값](../SKILL.md#쓰기-전에-정할-네-값) |
| DaleSeo/korean-skills `style-guide` | https://github.com/DaleSeo/korean-skills | MIT | 숫자·단위·날짜 표기 일관성 | [숫자](numbers-terms.md#숫자) 5 |
| addy agent-skills `documentation-and-adrs` 0.6.12 | 이 맥의 플러그인 캐시(`~/.claude/plugins/cache/addy-agent-skills/`) | MIT | ADR을 지우지 않고 대체하는 규칙, 기존 번호를 잇는 관례 | [ADR](templates.md#adr) |
| Nygard ADR | https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions | CC0 1.0 | 제목·맥락·결정·상태·결과, 번호는 늘기만 함 | [ADR](templates.md#adr) |
| MADR 4.0.0 | https://adr.github.io/madr/ | MIT 또는 CC0 | 검토한 대안, 확인 방법 | [ADR](templates.md#adr) |
| Design Docs at Google(Malte Ubl, 2020-07-06) | https://www.industrialempathy.com/posts/design-docs-at-google/ | 표기 없음(절 이름만) | 맥락과 범위, 목표와 비목표, 검토한 대안, 횡단 관심사, 쓰지 않을 때 | [설계 문서](templates.md#설계-문서) |
| Rust RFC 템플릿 | https://github.com/rust-lang/rfcs/blob/master/0000-template.md | MIT/Apache-2.0 | 미해결 질문 절 | [설계 문서](templates.md#설계-문서) |
| arc42 | https://github.com/arc42/arc42-template | CC BY-SA 4.0 | 인프라 정본에 빠진 절을 찾는 점검 항목(맥락과 범위, 실행 보기, 배포 보기, 품질 요구, 위험, 용어집)의 이름만 | [정본](templates.md#정본) |
| C4 모델 | https://c4model.com · https://c4model.com/diagrams/checklist | CC BY 4.0 | 네 단계 그림, 표기 규칙, 검토표 | [그림](diagrams.md) |
| Structurizr | https://github.com/structurizr/java | Apache 2.0 | 모델 하나에서 그림 여러 장을 만든다는 원칙 | [노드·간선 표](diagrams.md#노드간선-표) |
| Google SRE 책 사후 분석 | https://sre.google/sre-book/postmortem-culture/ · https://sre.google/sre-book/example-postmortem/ | CC BY-NC-ND 4.0 | 절 이름과 작성 조건만. 본문은 옮기지 않았다 | [장애 분석서](templates.md#장애-분석서) |
| PagerDuty 사고 대응 문서 | https://github.com/PagerDuty/incident-response-docs | Apache 2.0 | 조치 항목, 고객 공지를 따로 쓰는 구성 | [장애 분석서](templates.md#장애-분석서) |
| run-book-template | https://github.com/SkeltonThatcher/run-book-template | 라이선스 없음(항목 이름만) | 운영 인수인계서 점검 항목 | [운영 절차서](templates.md#운영-절차서) |
| Google Technical Writing One·Two | https://developers.google.com/tech-writing | CC BY 4.0 | 독자는 역할과 근접도로 정한다, 필요한 지식에서 가진 지식을 뺀다 | [독자 수준](../SKILL.md#독자-수준) |
| Write the Docs 문서 원칙 | https://www.writethedocs.org/guide/writing/docs-principles/ | 표기 없음(원칙 이름만) | 한 내용 한 곳, 선행 개념을 먼저, 낡은 문서는 고친다 | [독자 수준](../SKILL.md#독자-수준), [숫자](numbers-terms.md#숫자) |
| Kubernetes 문서 | https://github.com/kubernetes/website | CC BY 4.0 | 용어집의 다른 이름·담당 문서 열, 판본 번호를 한 곳에 두는 방식 | [용어](numbers-terms.md#용어), [숫자 원장](numbers-terms.md#숫자-원장) |
| Vale | https://github.com/vale-cli/vale | MIT | 허용 표기와 거부 표기 두 칸 구조만. 도구는 들이지 않았다 | [용어 사전](../../../../GLOSSARY.md)의 열 |
| markdownlint-cli2 | https://github.com/DavidAnson/markdownlint-cli2 | MIT | 규칙 MD001(제목 단계)·MD040(코드 울타리 언어)·MD056(표 열 수)을 수동 점검 항목으로. 설치는 사용자 승인 뒤 | [형식 수동 점검](../SKILL.md#형식-수동-점검) |

## 가져오지 않은 것

| 대상 | 이유 |
| --- | --- |
| 토스 가이드의 예문·프롬프트 원문, Diátaxis·arc42 본문 | 비영리·동일조건 라이선스. 원칙만 우리 말로 새로 썼다 |
| 토스 가이드의 개요 예문, Google 문서의 범위 문장 | 문서가 무엇을 다루는지 예고하는 문장이라 사용자가 금지한 메타카피다. 범위는 작성 입력과 `비목표` 절로 쓴다 |
| 토스 가이드 `가치를 먼저`의 효과 문장 | 전후 값 없는 개선 비율이라 [근거 없는 수치](../../write-locationquest-text/SKILL.md#전면-금지)에 걸린다. `결과와 할 일을 먼저`로 바꿨다 |
| 토스 가이드 `도구를 주체로 쓰지 않기` | 시스템 동작을 적는 정본에서는 `서버는 LLM을 부르지 않는다`처럼 시스템이 주체인 문장이 정확하다 |
| 해요체 | LocationQuest 정본은 한다체다 |
| `doc-coauthoring`의 사용자 질의 단계 | 사용자 결정이 필요한 것만 묻는 프로젝트 원칙과 맞지 않는다. 독자 시험만 가져왔다 |
| arc42 12절 전체 틀, 별도 RFC 절차 | 정본 체계와 겹친다. 빠진 절 점검용으로만 쓴다 |
| SRE 책 본문 | 변경 금지(ND) 라이선스. 절 이름만 썼다 |
| Vale, textlint | 한국어 규칙 묶음이 없고 [글쓰기 검사](../../../../verification/check_writing.py)와 겹친다 |
| markdownlint-cli2 설치, lychee(외부 주소 확인) | 새 도구 설치는 사용자 승인 뒤. 지금은 [형식 수동 점검](../SKILL.md#형식-수동-점검) 명령으로 본다 |

# Templates by Document Type

[안내](../../../../../CANONICAL.md#문서-등급) · [PRD](../../../../../PRD.md) · English translation · [한국어 원문](../../../../../.agents/skills/write-locationquest-techdoc/references/templates.md)

[Guide](../../../../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../../../../PRD.en.md) · [Technical Writing Skill](../SKILL.en.md) · [Document Levels](../../../../CANONICAL.en.md#document-tiers)

Fill in the `<…>` placeholders and remove sections that do not apply. Use the section names as written so readers can find the same information in the same place across documents of the same type. Start each template with the conclusion, the current rule, or what the reader needs to do. Avoid opening with a sentence that describes what the document covers.

Rules for all documents:

- Put the [hierarchy line](../../../../CANONICAL.en.md#hierarchy-line) immediately below the title. In a record, put the date after the document level. In an ADR, put the status and date there.
- Use headings down to `###`. If you need another level, split the document.
- Use the [four-column decision table](#four-column-decision-table) to document decisions and [items to verify](#items-to-verify) for anything you do not know.
- Keep the history and dated facts in records. Keep only current rules and links to supporting evidence in the canonical spec.

## Canonical Spec

```markdown
# <주제> 정본

[정본](CANONICAL.md#문서-등급) · [PRD LQ-NN](PRD.md#<절>) · <따르는 정본>

**<현재 규칙의 결론 한두 문장. 굵게.>** <독자가 할 일이나 담당 코드 한 문장.>

## <규칙 이름>

<조건 → 결과. 수치는 단위·담당 코드 링크와 함께.> [담당 코드](<경로>) · [검사](<verification 경로>)

(그릴 조건에 맞으면 Mermaid 그림과 그 아래 결론 한 문장)

## <다음 규칙 이름>

…

## 확인할 항목

| 확인할 항목 | 담당 | 확인 시점 |
| --- | --- | --- |
```

- Each rule section includes the condition, outcome, numerical values, a link to the implementing code, and a link to the check. If another canonical spec defines the same rule, keep the full text only in the canonical spec assigned in the [table by requirement](../../../../CANONICAL.en.md#canonical-specs-code-and-checks-by-prd-requirement). Link to it from the other specs.
- Check that the infrastructure canonical spec includes context and scope (a system context diagram), a deployment view (a deployment diagram, production targets, and versions), a runtime view (sequence diagrams for key requests), quality goals (numerical targets such as 16.7ms per frame and the conditions for measuring them), risks and mitigations, and a link to the glossary. These checks come from arc42 sections 3·6·7·10·11·12. Use these checks without adopting the entire 12-section template.

## ADR

```markdown
# ADR-NNN <결정을 담은 명사구>

[정본](CANONICAL.md#문서-등급) · 채택 YYYY-MM-DD · [PRD <절>](PRD.md#<절>) · <관련 정본>

<결정 한두 문장. `~한다`로.>

## 맥락

<서로 당기는 조건을 사실로. 수치에는 출처.>

## 결정

<무엇을 한다. 범위와 예외.>

## 검토한 대안

| 대안 | 장점 | 단점 | 기각 이유 |
| --- | --- | --- | --- |

## 결과

- 좋은 것: <…>
- 나쁜 것: <…>

## 확인 방법

<결정을 따르는지 보는 검사·실행 기록 링크.>
```

- Assign ADR numbers in increasing order. When a decision changes, keep the old ADR, write a new one, and add `대체: ADR-NNN` (Superseded by ADR-NNN) to the old ADR’s hierarchy line.
- Keep it to 1~2 pages. If it runs longer, put the design in a separate document in `research/` and link to it.
- The current [Local Runtime Environment ADR](../../../../ADR-001-MACOS-NATIVE.en.md) lacks sections for alternatives considered, consequences, and verification. When updating it, add only those three sections and preserve the decision.

## Design Document

```markdown
# <설계 대상>

[기록](../CANONICAL.md#문서-등급) · YYYY-MM-DD · [PRD <절>](../PRD.md#<절>) · <담당 정본>

<무엇을 어떻게 바꾸기로 제안하는지 한두 문장과 결정이 필요한 것.>

## 맥락과 범위

## 목표와 비목표

## 설계

<개요 → 상세. 절충을 중심으로. 시스템 맥락 그림. API·저장 구조는 윤곽만.>

## 검토한 대안

## 보안·개인정보·관측

## 미해결 질문

| 확인할 항목 | 담당 | 확인 시점 |
| --- | --- | --- |
```

- Skip the design document for problems with only one answer or implementation details with no trade-offs. Write that material as a rule in the canonical spec or as a runbook.
- Align `비목표` (Non-goals) with the [PRD scope](../../../../PRD.en.md). Once the design is accepted, move the rules to the canonical spec that owns them and leave a link to it in the design document.

## Runbook

```markdown
# <작업 이름> 순서

[안내](CANONICAL.md#문서-등급) · [PRD <절>](PRD.md#<절>) · <따르는 정본>

<언제 이 절차를 쓰는가: 계기나 증상 한 문장. 끝나면 무엇이 되는가 한 문장.>

## 준비

<필요한 권한, 도구와 판본, 열어 둘 화면.>

## 순서

1. <행동>. `<명령>`
   기대 결과: <출력이나 화면>
2. …

## 확인

## 되돌리기

## 넘길 곳

<이 절차로 안 풀리면 누구에게 어떤 정보를 넘기는가.>
```

- Include a command and the expected result in each step. Readers need the expected result to tell whether the step succeeded.
- When updating the [Operations Handover](../../../../OPERATIONS-HANDOVER.en.md), check that it covers the runbook checklist (owners, operating hours, data flow, environment differences, access permissions, secrets management, backup and restore).

## Tutorial

```markdown
# <처음 받는 사람이 끝에 얻는 것>

[안내](CANONICAL.md#문서-등급) · [PRD](PRD.md) · [로컬 실행 환경 ADR](ADR-001-MACOS-NATIVE.md)

<끝나면 무엇이 돌아가는가 한 문장.>

## 준비

<맥미니 기준 도구와 판본.>

## 1. <단계 이름>

`<명령>`

<기대 화면이나 출력.>

## 자주 막히는 곳

| 증상 | 원인 | 할 일 |
| --- | --- | --- |
```

- The tutorial passes only if you can follow it from start to finish on a Mac mini without errors. Include only steps you have run.

## Troubleshooting

```markdown
## <증상을 담은 제목>

증상: <오류 메시지·로그 원문>
원인: <조건과 장치. 사람 이름이 아니라.>
해결: <명령·설정>
원리: <왜 풀리는가 한두 문장>
환경 차이: <기기·브라우저·판본별로 다른 점>
```

- Document each bug in one place. The 2026-12-09 briefing review found that bugs involving the Choweol Station name mapping, build memory, and deletion of 237 OpenStreetMap tiles appeared in 2 to 5 places, with slightly different figures. Keep one troubleshooting index table (ID, symptom, cause, fix, measured value, details) and explain each bug in full in one place.

## Reference

```markdown
| 이름 | 형식 | 단위 | 기본값 | 필수 | 조건별 의미 | 예 | 담당 코드 |
| --- | --- | --- | --- | --- | --- | --- | --- |
```

- Use the same columns for every item. Enter `없음` (None) in cells that do not apply so readers can distinguish them from blank cells and unknown values.
- Choose one sort order (by name or by workflow). The reference passes if readers can find the value they need within 30 seconds.

## Incident Analysis

```markdown
# <날짜> <무엇이 멈췄나>

[기록](../CANONICAL.md#문서-등급) · YYYY-MM-DD · <상태: 초안·검토 끝> · [PRD <절>](../PRD.md#<절>)

<무엇이 언제부터 언제까지 누구에게 어떻게 영향을 줬고 지금 어떤 상태인지 한두 문장.>

## 영향

<누가, 몇 명·몇 건, 언제부터 언제까지(KST), 잰 값.>

## 근본 원인

## 계기

## 해결

## 발견 경위

## 조치 항목

| 조치 | 종류(막기·찾기·줄이기) | 담당 | 이슈 |
| --- | --- | --- | --- |

## 잘된 것 · 잘못된 것 · 운이 좋았던 것

## 시간순 기록

| 시각(KST) | 일 |
| --- | --- |

## 근거 자료
```

- Write an incident analysis when the participant workflow at the production URL is interrupted, data is lost, someone intervenes manually in the production DB, or a deployment is rolled back.
- Describe the conditions and mechanisms that caused the incident. Set the status to `초안` (Draft) until the analysis has been reviewed.
- Write customer notices separately using the [customer report](../../write-locationquest-report/SKILL.en.md#customer-reports) format.

## Four-Column Decision Table

Use this table to document a single decision in a canonical spec, briefing, or design document.

| Choice | Alternatives | Reason for the Choice | Measured Value |
| --- | --- | --- | --- |

- Enter `기록 없음` (No record) when a cell would otherwise be blank. Keep `왜` (Why) and `다른 선택지` (Alternatives) in separate cells. The timeline in chapter 4 of the briefing put both values in one cell, which made it hard to spot 11 rows with missing alternatives.
- Write an ADR for major decisions. The 2026-12-09 briefing review found no record of the alternatives (Blender pre-rendering, Unity WebGL, native) or measured values for the decision to use Three.js and real-time rendering on the mobile web. This table directly answers the reader’s first question, “Was the map rendered in Blender?”

## Items to verify

Collect unknowns, items with no record, and things to measure next in one section at the end of the document, using these columns. If chapters use different names and columns, readers cannot scan the items at a glance.

| Item to verify | Owner | When to verify |
| --- | --- | --- |

For documents with multiple chapters, include a single `기록 없음 목록` in the appendix (item, chapter, how to measure it next time, owner, timing).

## Documents with multiple chapters

Follow these rules for documents with multiple chapters, such as briefings. The examples are issues found during the 2026-12-09 briefing review.

| Rule | Issue found |
| --- | --- |
| Start chapter 0 with a one-page summary (five lines of conclusions, one diagram of the overall flow, a condensed decision timeline, and a table mapping each question to where it is answered) | The project conclusions and the timeline of 30 decisions were buried in chapter 4, and there was no table showing which chapter answered each user question |
| Keep shared baselines, the glossary, and troubleshooting guidance in one chapter and link to them from the other chapters | There were 4 copies of the minimum baseline and 4 places with a glossary, and the values differed (25ms vs. 16.7ms per frame) |
| List the same baseline commit and calculation time at the start of every chapter | Chapter 1 listed `9f5c65e8`, chapter 4 listed `d77cf122`, and the rest listed only `develop` |
| Use a single document-wide numbering scheme for chapters and sections, such as `2.4` | The `2장` on the overview page and the `## 4.` in the document used different numbering, so readers could not tell whether the heading meant `2장 4절` or `4장` |
| Keep owner labels out of chapter titles. Put authorship details in one place in the appendix | Titles included `(graphics)` and `작성: server 담당` |
| Keep speaker notes separate from the main text | `브리핑 순서 제안(30분)` appeared in the main text and listed a different order from the chapters |
| Explain concepts before troubleshooting | The explanations of meshes and textures came after the troubleshooting section for close-up scenes |
| Include 1~2 representative screenshots per chapter | There were many tables and 0 screenshots |

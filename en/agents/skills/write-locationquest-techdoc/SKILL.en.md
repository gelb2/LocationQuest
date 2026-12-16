---
name: write-locationquest-techdoc
description: Use this skill to write, restructure, or review LocationQuest canonical specs, guides, ADRs, design documents, runbooks, incident analyses, reference documents, and READMEs. Choose the document type and template, apply the rules for audience knowledge, evidence for numbers, terminology, and diagrams, then run a reader test. Follow write-locationquest-text for sentence rules and write-locationquest-report for reports, proposals, and work records.
---


# LocationQuest technical documentation

[안내](../../../../CANONICAL.md#문서-등급) · [PRD](../../../../PRD.md) · English translation · [한국어 원문](../../../../.agents/skills/write-locationquest-techdoc/SKILL.md)

[Guide](../../../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../../../PRD.en.md) · [Document map](../../../CANONICAL.en.md) · [Glossary](../../../GLOSSARY.en.md)

Read [LocationQuest writing](../write-locationquest-text/SKILL.en.md) first. That skill covers sentence rules and checks for prohibited expressions. The [document map](../../../CANONICAL.en.md#document-tiers) defines document tiers, file locations, hierarchy lines, and the rule that each rule lives in one place. This skill covers document types and templates, audience knowledge, evidence for numbers, terminology, diagrams, reader tests, and reviews of existing documents.

Also follow [No safety theater or responsibility avoidance](../write-locationquest-text/SKILL.en.md#no-safety-theater-or-covering-your-ass). Follow standard software engineering practices for defending against backend and web vulnerabilities, managing secrets, and avoiding unnecessary external API and infrastructure costs. Include 0% unsolicited verification procedures, disclaimers, or language that shifts responsibility.

## When to use this skill

- When writing a canonical spec (`*-CANON.md`), ADR, design document, runbook or how-to guide (`*-GUIDE.md`), troubleshooting guide, reference table, incident analysis, or README tutorial
- When revising the section order, template, diagrams, or terminology in an existing technical document
- When the user asks you to "find areas for improvement" in a document. Use the table in [Reviewing existing documents](#review-of-existing-documents).
- When writing a briefing or explainer for a developer joining the project (first reader: a Toss iOS developer)

## What this skill covers and what it delegates

| Task | Where it belongs |
| --- | --- |
| Prohibited expressions (meta copy, disclaimers, evasive wording, statements about the writer’s attitude, self-justification, AI clichés, exaggeration, and unsupported numbers), plain language, writing checks, and exceptions | [write-locationquest-text](../write-locationquest-text/SKILL.en.md) |
| Order of content in reports, proposals, customer reports, work records, PR descriptions, and agent reports | [write-locationquest-report](../write-locationquest-report/SKILL.en.md) |
| Quotes | [write-locationquest-quote](../write-locationquest-quote/SKILL.en.md) |
| Document tiers, file names and locations, hierarchy lines, and keeping each fact in its owning canonical spec | [Document map](../../../CANONICAL.en.md#document-tiers) |
| Term spelling and definitions | [Glossary](../../../GLOSSARY.en.md) |
| Document type and template selection, audience knowledge, evidence for numbers, terminology rules, diagrams, reader tests, reviews of existing documents, and checklists | This skill |

For customer notices in incident analyses and operations reports sent to customers, follow [Customer reports](../write-locationquest-report/SKILL.en.md#customer-reports) in the report skill.

## Four values to set before writing

| Value | How to set it | Example |
| --- | --- | --- |
| Type | Pick one from the [Choosing a document type](#choosing-a-document-type) table | ADR |
| Audience | Identify the reader’s role and what they already know. Choose from the [Audience knowledge](#audience-knowledge) table | Toss iOS developer. Knows Swift, HTTP, and Git. Is unfamiliar with Next.js, Neon, and Three.js |
| What the reader will do after reading | Use one verb | Run the checks with the matching local PostgreSQL version |
| Scope and exclusions | Identify the systems, time periods, and environments covered, and what other documents cover | Local runtime environment only. For production DB changes, see the [Production DB change skill](../apply-locationquest-migration/SKILL.en.md) |

Use these four values as writing inputs. Avoid turning them into preview phrases such as `이 문서는 …` in the body. Give the conclusion, current rule, or action for the reader in the first paragraph. Record exclusions only in the design document’s `비목표` section and through links to the documents that cover them.

## Choosing a document type

Choose based on what the reader wants to do now. Use one type per document. If you need another type, write a separate document and link the two.

| What the reader wants to do | Type | Tier and location | Template |
| --- | --- | --- | --- |
| Find the rule that applies now | Canonical spec | Canonical spec `*-CANON.md` | [Canonical spec](references/templates.en.md#canonical-spec) |
| Understand a decision, its rationale, and the alternatives | ADR | Canonical spec `ADR-NNN-*.md` (continue the existing numbering) | [ADR](references/templates.en.md#adr) |
| Review a design before making a decision | Design document | Record in `research/`. Move adopted rules into the owning canonical spec | [Design document](references/templates.en.md#design-document) |
| Follow the steps for an established task | Runbook or how-to guide | Guide `*-GUIDE.md`, `OPERATIONS-HANDOVER.md` | [Runbook](references/templates.en.md#runbook) |
| Follow a task from start to finish as a newcomer | Tutorial | Guide README | [Tutorial](references/templates.en.md#tutorial) |
| Diagnose and fix an error | Troubleshooting | Guide | [Troubleshooting](references/templates.en.md#troubleshooting) |
| Look up a value, name, or format | Reference | Table in a canonical spec or a guide | [Reference](references/templates.en.md#reference) |
| Understand an incident’s impact, cause, and response | Incident analysis | Record in `records/` with the date at the end of the file name | [Incident analysis](references/templates.en.md#incident-analysis) |

These four criteria (whether the reader is learning or working, and whether the document guides action or provides knowledge) come from the document types in the Toss Technical Writing Guide and Diátaxis. [Sources used](references/sources.en.md)

## Audience knowledge

| Audience | What they already know | What to explain on first use | Documents they mostly read |
| --- | --- | --- | --- |
| Toss iOS developer (first reader) | Swift, the app lifecycle, HTTP and JSON, Git and PRs, code review, and the names of the document types in the Toss guide | Next.js App Router and where server code lives, Vercel deployments and preview URLs, Neon PostgreSQL and migrations, Three.js and WebGL maps, MCP, and terms marked `예` in the `iOS 독자 풀이 필요` column of the [glossary](../../../GLOSSARY.en.md) | README tutorial, system context diagram, glossary, and the relevant canonical spec |
| Project development agents | Repository structure and the canonical spec system | None. Use links and code paths | Canonical specs, ADRs, and runbooks |
| Operators and customers | The interface and their workflows | All internal terminology | Operations guides and customer reports (report skill) |

1. Give readers the knowledge they need for the task beyond what they already know. Readers who are less familiar with the project need more explanation.
2. When an unfamiliar concept first appears, define it in one or two sentences and specify how it behaves under different conditions and what units it uses (`원거리 LOD 지형(far-field terrain proxy): 드로우 디스턴스 밖을 75m 하이트맵과 텍스처 한 장으로 메우는 지형`).
3. When comparing a web concept to an iOS concept, limit the comparison to behavior they share and state the differences immediately afterward (`타일 스트리밍은 UITableView가 보이는 셀만 만드는 것과 같다. 셀과 달리 지형 타일은 스트리밍 원점에서 1,500m 넘게 멀어질 때 내린다`).
4. Put prerequisite concepts first. A developer joining the project reads in this order: README tutorial → system context diagram → [PRD](../../../PRD.en.md) → relevant canonical spec.

## Numbers, terminology, and diagrams

- **Numbers.** For each number, give the value, unit, what it refers to, conditions, time, and source. Distinguish measurements, targets, upper limits, and estimates. If several documents use the same number, store it once in the numbers ledger and cite it. [Rules for numbers](references/numbers-terms.en.md#numbers)
- **Terminology.** Use one term per concept. The [glossary](../../../GLOSSARY.en.md) provides spellings and definitions. Add a row to the glossary in the same change that introduces a term. [Terminology rules](references/numbers-terms.en.md#terminology)
- **Graphics and engine terminology.** Use standard industry terms (the Korean loanword spellings used in Unity and Unreal documentation and in the industry). Avoid literal translations and coined terms. Give the original English term in parentheses on first use only (`드로우콜(draw call)`). If you need to use a project-specific term, give its industry equivalent alongside it. `그리기 명령` → `드로우콜`, `삼각형 수` → `트리스`·`폴리곤 수`, `정점` → `버텍스`, `그림자 지도` → `섀도우맵`, `메시` → `메쉬`. [Standard industry terms](references/numbers-terms.en.md#standard-industry-terminology)
- **Diagrams.** Draw a diagram when three or more execution units connect in sequence, a request exchange takes three or more steps, there are three or more states, or two or more decision branches overlap. Keep the source as Mermaid text. Below the diagram, write one sentence that states its conclusion. [Diagram rules](references/diagrams.en.md)

## Review of Existing Documents

For requests to “find areas for improvement,” review each document against all 10 items in the [checklist](#checklist) and report the findings in this table. Use `파일:줄` or the section title for the location. Severity is high (readers misunderstand something or get stuck), medium (information is hard to find or compare), or low (polish).

| Document | Section or line | Severity | Issue | Applicable rule | Fix |
| --- | --- | --- | --- | --- | --- |
| `ADR-001-MACOS-NATIVE.md` | Entire document (11 lines) | Medium | Missing sections on alternatives considered, outcomes, and verification | [ADR template](references/templates.en.md#adr), checklist items 1 and 8 | List Docker and a Linux virtual machine as alternatives, explain why they were rejected, and link to the verification checks. Keep the decision as written |
| `INFRASTRUCTURE-MIGRATION-CANON.md` | Entire document (581 lines) | Medium | 0 diagrams and 2 `####` headings | Checklist items 4 and 7 | Add a deployment diagram and an execution flowchart, then promote the level 4 headings or split the sections |
| Briefing chapters 1, 2, 3, and 4 (2026-12-09 review) | Start of each chapter | High | The commit counts differ (911, 909, 428, and 445), and each chapter uses a different reference commit | [Numbers ledger](references/numbers-terms.en.md#numbers-ledger), checklist item 5 | Put the same reference commit and count timestamp at the start of every chapter, and cite the counts from a single table in the ledger |

Put the review table in the work record or PR description. Keep the review history out of the revised document.

## Reader Test

Run this test after drafting or substantially revising a document. It adapts the reader test from Anthropic’s `doc-coauthoring` skill for autonomous agents.

1. Write 5~10 questions a reader (by default, an iOS developer at Toss) would ask when opening the document. For each question, record the correct answer and the section that contains it.
2. Give each question to a fresh agent along with the document body. Withhold repository access and conversation context.
3. Compare the answers with the expected answers. Record incorrect answers, assumed knowledge, ambiguous sentences, and contradictions in a table.
4. After editing, rerun the test with the same questions. Finish when every answer is correct and no new gaps appear.
5. Put the questions, answers, and comparison table in the work record (`evidence/`) or PR description. Keep them out of the document body.

## Checklist

1. The document has a defined type, audience, reader task, and scope, and uses the matching [template](references/templates.en.md). Each document has one type.
2. The first paragraph gives the conclusion, current rule, or required action. It opens directly with that information. `python3 verification/check_writing.py <파일>` passes. ([Writing skill](../write-locationquest-text/SKILL.en.md#self-review-steps))
3. The hierarchy line and file location match the [document tiers](../../../CANONICAL.en.md#document-tiers). `npm run check:docs` passes.
4. Markdown formatting (manual check, [commands below](#manual-formatting-check)). Headings go down to `###` without skipping levels. Headings at the same level use parallel phrasing. Steps use numbered lists. Every opening code fence has a language identifier (`text`, `mermaid`, `sh`, etc.). Every table row has the same number of columns as the header row.
5. Every number has a unit, conditions, a time reference, and a source. Measurements, targets, upper limits, and estimates are clearly distinguished. No number is restated in another document. ([Rules for numbers](references/numbers-terms.en.md#numbers))
6. New terms and abbreviations appear in the [glossary](../../../GLOSSARY.en.md). Terms marked `iOS 독자 풀이 필요: 예` (explanation needed for iOS readers: yes) are explained on first use. Every listed form is used. Graphics and engine terminology follows industry usage, avoids literal translations and coined terms, and includes the original English term in parentheses on first use.
7. Content that meets the [criteria for diagrams](references/diagrams.en.md#when-to-draw-a-diagram) has a diagram, and each diagram passes the [diagram review](references/diagrams.en.md#diagram-review). The diagram source is text.
8. Pass criteria by document type. Tutorial: someone followed it from start to finish on a Mac mini without errors / Runbook: every step has an expected result and a rollback procedure / Reference: every entry uses the same columns, and readers can find the value they need within 30 seconds / Canonical spec, ADR, or design document: includes the rationale and alternatives / Incident analysis: every action item has an owner and an issue.
9. The commands, paths, versions, and links have been verified by running or opening them as appropriate.
10. Every question in the [reader test](#reader-test) was answered correctly.

### Manual Formatting Check

markdownlint is not installed (installation requires user approval). Use the commands below to check three rules from checklist item 4. No output means the checks passed.

```sh
# Lines that skip a heading level (markdownlint MD001)
awk '/^(```|~~~)/{f=!f} !f && /^#+ /{n=index($0," ")-1; if(p && n>p+1) print FILENAME":"NR": "$0; p=n}' 파일.md
# Opening code fences without a language identifier (MD040)
awk '/^(```|~~~)/{if(!f && $0 ~ /^(```|~~~)[ \t]*$/) print FILENAME":"NR; f=!f}' 파일.md
# Table rows with a different column count from the header (MD056)
awk '/^(```|~~~)/{f=!f} f{next} /^\|/{line=$0; gsub(/`[^`]*`/,"",line); gsub(/\\\|/,"",line); c=gsub(/\|/,"|",line); if(!h){h=c} else if(c!=h) print FILENAME":"NR": "c-1"열(머리 "h-1"열)"; next} {h=0}' 파일.md
```

[Sources and licenses used](references/sources.en.md) · [Document templates](references/templates.en.md) · [Numbers and terms](references/numbers-terms.en.md) · [Diagrams](references/diagrams.en.md)

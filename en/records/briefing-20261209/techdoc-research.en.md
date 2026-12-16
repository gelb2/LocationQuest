# Research on the write-locationquest-techdoc skill

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../records/briefing-20261209/techdoc-research.md)

[Record](../../CANONICAL.en.md#document-tiers) · 2026-12-09 · [LocationQuest PRD](../../PRD.en.md) · [One-page technical briefing summary](summary.en.md)

Research date 2026-12-09 · Original request: "I think we should look for skills for writing project infrastructure docs or other technical docs, adopt one, create a technical writing skill for the agent, and find areas we can improve." · Primary reader: an iOS developer at Toss

No technical documentation skill is suitable for adoption as-is. Use the four types in the Toss technical writing guide (learning, problem solving, reference, and explanation, based on the same dimensions as Diátaxis) to organize document types. For decision records, add MADR’s `검토한 대안` (Alternatives considered) and `확인 방법` (Verification method) to the Nygard ADR. Use section names from the Google SRE example for incident postmortems and the C4 checklist for architecture diagrams. Add the reader test from Anthropic’s `doc-coauthoring` to the writing process. Give a fresh agent only the document and the reader’s questions, then compare its answers with the expected answers. Reuse the existing `write-locationquest-text` and `check_writing.py` for sentence-level rules without restating them in the new skill.

LocationQuest has three gaps. It has no glossary. Only 3 of its 22 canonical specs contain diagrams (`CANONICAL.md`, `SOURCE-PIPELINE-CANON.md`, `design/TERRAIN-DATA-CANON.md`). The 581-line `INFRASTRUCTURE-MIGRATION-CANON.md` has no diagrams. `ADR-001-MACOS-NATIVE.md` (11 lines) has no sections for alternatives considered or consequences.

Use only the principles from the Toss guide (CC BY-NC-SA 4.0) and Diátaxis (CC BY-SA 4.0), express them in our own words, and avoid copying examples or prompts. LocationQuest is a client deliverable, so the noncommercial and share-alike terms affect its use of these materials.

## 1. Agent skills

### 1.1 Skills installed on this Mac

| Skill | Location | Scope | What to use in technical docs | License |
| --- | --- | --- | --- | --- |
| `write-locationquest-text` | `LocationQuest/.agents/skills/` (linked from `.claude/skills/`, with a copy in `~/.claude/skills/`) | UI, quest, and error copy, plus prose for canonical specs and reports. Prohibits copy that comments on itself, disclaimers, vague wording, statements about the author’s attitude, self-justification, stock AI phrases, exaggeration, and unsupported figures. Uses plain language (express internal terms, paths, and hashes in everyday words in the body text). Includes the review sequence and `verification/check_writing.py` | All sentence-level rules. The new skill directs the agent to read this skill first and leaves the rules there | Project-owned |
| `write-locationquest-report` | Same location | Order for reports, proposals, client reports, work records, agent reports, and PR descriptions (conclusion → changes and results → evidence → what could not be verified → request) | The `결론 먼저` (Conclusion first) rule for incident postmortems and the `확인할 항목 · 담당 · 확인 시점` (Item to verify · owner · when to verify) format for unverified items | Project-owned |
| `write-locationquest-quote` | Same location | Price quotes | None | Project-owned |
| `write-with-voice` | `~/.claude/plugins/synced/…/write-with-voice/` | Preserves voice in reports, drafts, and UI copy. Has four types, `public`, `report`, `proposal`, and `voice`, with no technical documentation type. Includes the `scripts/audit.mjs` rule checker | None. LocationQuest’s project skills take precedence | No license listed in the installed copy |
| `documentation-and-adrs` (addy agent-skills 0.6.12) | `~/.claude/plugins/cache/addy-agent-skills/agent-skills/0.6.12/skills/` (installed for several projects, including ProjectGameDev) | ADR template (status, date, context, decision, alternatives considered, and consequences), rules for superseding ADRs without deleting them, READMEs, changelogs, and API comments | `기존 관례를 먼저 따른다` (Follow existing conventions first), which means continuing the existing ADR numbering, locations, and titles. Record pros, cons, and the reason for rejecting each rejected alternative | MIT |
| `anthropic-skills:docs`·`docx`·`pdf` | Synced Anthropic skills | File generation | None (these skills cover file generation) | — |

`claude-md-management` from the `claude-plugins-official` marketplace is out of scope because it manages CLAUDE.md files.

### 1.2 Official Anthropic repository

[github.com/anthropics/skills](https://github.com/anthropics/skills) has 19 skills under `skills/`: academy-guide, algorithmic-art, brand-guidelines, canvas-design, claude-api, discernment-nudge, doc-coauthoring, docx, frontend-design, internal-comms, mcp-builder, pdf, pptx, skill-creator, slack-gif-creator, theme-factory, web-artifacts-builder, webapp-testing, xlsx. The README says “many skills are Apache 2.0,” and there is no repository-wide license file.

| Skill | Contents | What to adopt | License |
| --- | --- | --- | --- |
| [`doc-coauthoring`](https://github.com/anthropics/skills/blob/main/skills/doc-coauthoring/SKILL.md) | Write proposals, specifications, decision documents, and RFCs in three stages. ① Gather context (ask about the document type, audience, desired outcome, template, and constraints, with 5~10 questions for each gap). ② For each section, ask questions → generate 5~20 candidates → select → draft → revise parts of the draft. After three consecutive rounds without major revisions, ask what to remove. ③ Run a reader test. Write 5~10 questions a reader might ask. For each question, give a fresh agent only the document and that question, then record what it got right and wrong. Separately ask it to check for ambiguity, incorrect assumptions, and contradictions. Finish when a fresh agent gives the same answers and finds no new gaps | Adopt ③ as written. Streamline ① and ② for autonomous agents because those stages rely on dialogue with the user | No LICENSE file in the folder. Use the method without copying the wording |
| [`internal-comms`](https://github.com/anthropics/skills/tree/main/skills/internal-comms) | Organizes progress updates (3P: progress, plans, problems), internal news, FAQs, and incident reports into separate guide files under `examples/` | Keep a separate reference file for each document type and have the agent read only the relevant file | Apache 2.0 (LICENSE.txt in the folder) |
| `skill-creator` | Writing and evaluating skills | Use when creating the skill | Apache 2.0 |

### 1.3 Community skills

| Skill | Contents | What to adopt | License |
| --- | --- | --- | --- |
| [mcollina/skills `documentation`](https://github.com/mcollina/skills) | Identify one of the four Diátaxis types → apply the pattern for that type → link between types without mixing them → use a pass criterion for each type (tutorial: can a beginner finish without outside help? / how-to guide: does it solve an experienced user’s problem? / reference: can the reader find the fact they need within 30 seconds? / explanation: does the reader understand why?) | Add the pass criteria for each type to the checklist | MIT |
| [github/awesome-copilot `documentation-writer`](https://github.com/github/awesome-copilot/tree/main/skills/documentation-writer) | Acts as a Diátaxis specialist. Sets the document type, audience, goal, and scope, then gets the outline approved before drafting | The four things to define before writing (type, audience, goal, and scope) | MIT |
| [DaleSeo/korean-skills `style-guide`](https://github.com/DaleSeo/korean-skills) | Seven categories for consistency in Korean documentation: tone, terminology, numbers, units, lists, quotations, and date formatting. Gives project rules precedence and recommends the most common form when the same concept has multiple forms | Use the consistency guidance for numbers, units, and dates when defining number rules | MIT |
| [jnu-econovation `claude-skills-technical-writing`](https://skillsmp.com/creators/jnu-econovation/auth-econovation-fe/claude-skills-technical-writing) | Uses the Toss guide as a reference and follows 3 stages: classify the document → review the structure → edit the prose | Use only the sequence of stages. Leave the original Toss guide out of the repository because of its license | Unverified |
| oxidecomputer/claude-plugins `diataxis`, joshuadavidthomas·pproenca `diataxis` | Classifies and writes documents based on the original Diátaxis material | Overlaps with the mcollina version | No license for oxide, MIT for the others |

## 2. Technical documentation frameworks

| Framework | Source | License | Structure | Where to use it in LocationQuest |
| --- | --- | --- | --- | --- |
| Diátaxis | [diataxis.fr/compass](https://diataxis.fr/compass/), [Repository](https://github.com/evildmp/diataxis-documentation-framework) | CC BY-SA 4.0 | Two questions: Does it guide action or provide knowledge? Is the reader learning or applying what they know? Action + learning = tutorial, action + application = how-to guide, knowledge + application = reference, knowledge + learning = explanation. One type per document | Classify documents. Uses the same dimensions as the four types in the Toss guide |
| Toss document types | [technical-writing.dev](https://technical-writing.dev) · [toss/technical-writing](https://github.com/toss/technical-writing) | CC BY-NC-SA 4.0 | Learning-oriented · problem solving (how-to guides and troubleshooting) · reference · explanation | Use the same names because the primary reader is a Toss developer |
| Nygard ADR | [cognitect.com 2011-11-15](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions) | CC0 1.0 | Title (short noun phrase) · context (state the competing forces as facts) · decision (active voice, “We will…”) · status (proposed, accepted, deprecated, or superseded) · consequences (positive, negative, and neutral). 1~2 pages. Numbers only increase and are never reused. Mark reversed decisions as superseded and retain the records | Basis for the decision record template |
| MADR 4.0.0 | [adr.github.io/madr](https://adr.github.io/madr/) · [Template](https://github.com/adr/madr/blob/main/template/adr-template.md) | MIT or CC0 | Context and problem · decision drivers · options considered · decision outcome (why an option was chosen and why others were rejected) · consequences (positive and negative) · confirmation (how to verify that the implementation follows the decision) · pros and cons of each option | `검토한 대안` (Alternatives considered) and `확인 방법` (Verification method). Link to LocationQuest’s check scripts in the verification section |
| Google design docs | [Design Docs at Google, Malte Ubl, 2020-07-06](https://www.industrialempathy.com/posts/design-docs-at-google/) | No license listed (cite only) | Context and scope · goals and non-goals · design (overview → details, focus on trade-offs, include a system context diagram, and outline the API and storage structure) · alternatives considered · cross-cutting concerns (security, privacy, observability). 10~20 pages for large projects and 1~3 pages for small designs. Skip this format for problems with a single answer or implementation guides with no trade-offs. Update the document when the design changes | Design document template. Align `비목표` (Non-goals) with the PRD scope |
| RFC | [Rust RFC template](https://github.com/rust-lang/rfcs/blob/master/0000-template.md) | MIT/Apache-2.0 | Summary · motivation · user-facing explanation · implementation explanation · drawbacks · rationale and alternatives · prior art · unresolved questions · future possibilities | Include a `미해결 질문` (Unresolved questions) section in design documents. Use the existing design process |
| arc42 | [arc42.org](https://arc42.org) · [Repository](https://github.com/arc42/arc42-template) | CC BY-SA 4.0 | 12 sections: introduction and goals · constraints · context and scope · solution strategy · building block view · runtime view · deployment view · cross-cutting concepts · design decisions · quality requirements · risks and technical debt · glossary | Checklist for missing sections in the infrastructure canonical spec (deployment view, runtime view, risks, and glossary). Use only the relevant sections of the 12-section template |
| C4 model | [c4model.com](https://c4model.com/) · [Notation](https://c4model.com/diagrams/notation) · [Checklist](https://c4model.com/diagrams/checklist) | CC BY 4.0 | 4 levels: system context · container · component · code. Supplementary diagrams cover the system landscape, dynamic behavior, and deployment. Independent of notation and tools | Architecture diagram rules (Section 5) |
| Incident postmortem | [Google SRE book on postmortem culture](https://sre.google/sre-book/postmortem-culture/) · [Example](https://sre.google/sre-book/example-postmortem/) | CC BY-NC-ND 4.0 | Write a postmortem for user-visible outages or degradation, data loss, operator intervention (such as a rollback), recovery time above the threshold, or monitoring failure. Keep the analysis blameless. A postmortem that goes unreviewed is as good as unwritten. Example sections: date, authors, and status · summary · impact · root cause · trigger · resolution · detection · action items (action, type, owner, issue) · lessons learned (what went well, what went wrong, where we got lucky) · timeline · supporting evidence | Incident postmortem template. Use only the section names (NoDerivatives term) |
| PagerDuty postmortem | [incident-response-docs](https://github.com/PagerDuty/incident-response-docs) | Apache 2.0 | Overview · what happened · contributing factors · resolution · impact · responders · timeline · what went well and what went poorly · action items · internal and external communications | `대응자` (Responders), `외부 공지문` (External communications). Apply the client reporting rules to messages sent to clients |
| Runbook | [SkeltonThatcher run-book-template](https://github.com/SkeltonThatcher/run-book-template) | No license (consult the structure only) | Service overview and owners · operating hours · data flow · infrastructure and network · fault tolerance · load · environment differences · required resources · security and access · configuration and secrets management · backup and restore procedures … | Candidate sections for the runbook template. Use them as a checklist when reviewing LocationQuest’s `OPERATIONS-HANDOVER.md` |

## 3. Technical writing guidelines

### 3.1 Toss Technical Writing Guide

Address [technical-writing.dev](https://technical-writing.dev) (verified HTTP 200 response), original [github.com/toss/technical-writing](https://github.com/toss/technical-writing) (1,168 stars, last updated 2026-02-04). License CC BY-NC-SA 4.0, copyright Viva Republica. Toss's Technical Writer job posting cites this guide as the basis for its internal documentation standards and AI writing guidelines.

| Section | Rule | Adoption |
| --- | --- | --- |
| Choose a document type | Choose learning, troubleshooting, reference, or explanation based on the reader's goal. Checklist by type — learning (state the goal, ensure readers can follow the steps without errors, present steps in order, provide working examples) / troubleshooting (distinguish symptoms from causes, include error messages and logs, provide fixes readers can apply immediately and explain how they work, cover differences by operating system and version) / reference (be accurate and complete, use a consistent structure, make information easy to find, include examples) / explanation (provide background and principles, include illustrations, state prerequisites) | Adopted |
| Give each page one goal | Set one main goal. Split the page if headings go as deep as `####` (level 4). When covering multiple concepts, link to each document from an overview page | Adopted. Among the current canonical specs, only `INFRASTRUCTURE-MIGRATION-CANON.md` has 2 `####` headings |
| Lead with the benefit | State what the reader gains before listing features or settings | Adopted with a change to `결과와 할 일을 먼저` (Lead with the outcome and next steps). Unsupported figures such as the Toss example `50% 빨라집니다` (It's 50% faster) violate our rules |
| Include an overview | Put an overview directly below the title and state what readers will be able to do after reading | Adopted with a change. The Toss example `이 문서는 … 설명합니다` (This document explains …) is metacopy that the user has prohibited. State the conclusion, current rules, and next steps directly in the first paragraph |
| Make the structure predictable | Use the same hierarchy and format for sections at the same level. Number steps | Adopted |
| Explain in detail | Define new concepts in one or two sentences. State operating conditions, inputs, states, differences over time, and units (for example, what a duration field means under each end condition and that its unit is milliseconds) | Adopted. This is the basis for the rules on numbers and the glossary |
| Headings | Use key terms and keep the same grammatical structure at each level | Adopted |
| Include only necessary information | Use short sentences and cut metadiscourse such as `앞에서 설명했지만` (as explained earlier) and `아시다시피` (as you know) | Already in `write-locationquest-text` |
| Be specific | Use verbs in place of nouns (drop `진행` (proceed with) and `수행` (carry out)), state who does what, where, and how, describe the actual operation in place of literally translated developer jargon such as `던진다` (throw), give figures and criteria (avoid `많을 때` (when there are many)), and restate the source of a value mentioned earlier | Adopted. The first two are sentence-level rules and are candidates for the writing skill |
| Be consistent | Use official technical terms, use one term per concept, spell out abbreviations on first use, and follow common usage when spelling loanwords | Adopted. This is the basis for the glossary rules |
| Write natural Korean | Cut unnecessary Sino-Korean terms and phrasing that sounds translated, such as `처리를 수행` (perform processing) | Candidate for the writing skill |
| Make the actor clear | Use active voice and avoid making the tool the actor | Deferred. LocationQuest's canonical specs use the system as the subject, as in `서버는 LLM을 부르지 않는다` (The server does not call the LLM). The system is the correct subject when a canonical spec describes system behavior |
| Write with AI | Use prompts to choose a document type, review the structure, and refine sentences. Provide the document goal, the readers' knowledge level, the project context, and any additional considerations | Adopted only the four inputs. The prompt wording will stay out of the project |

The Toss guide uses the polite conversational Korean style, while LocationQuest's canonical specs use the plain declarative style. Keep the project's style.

### 3.2 Other guidelines

| Guideline | Source | License | Rules to adopt |
| --- | --- | --- | --- |
| Google Technical Writing One·Two | [developers.google.com/tech-writing](https://developers.google.com/tech-writing/overview) · [Audience](https://developers.google.com/tech-writing/one/audience) · [Documents](https://developers.google.com/tech-writing/one/documents) | Text CC BY 4.0, code Apache 2.0 | "Good documentation = the knowledge and skills readers need to do their work − the knowledge and skills they already have". Define the audience by role and proximity (how familiar they are with the task and its tools). Account for the curse of knowledge. State what's in and out of scope, who the readers are, and what they need to know. Assume readers may stop after the first paragraph and put the main point first. Use the Two course units on illustrations, sample code, large documents, and editing |
| Google developer documentation style guide | [developers.google.com/style](https://developers.google.com/style) | CC BY 4.0 | Organize terminology as a word list |
| Microsoft Writing Style Guide | [Top 10 tips](https://learn.microsoft.com/en-us/style-guide/top-10-tips-style-voice) · [Korean localization style guide](https://aka.ms/korean-styleguide) | No reuse permission stated (quotation only) | Put the most important information first, lead with key terms so readers can scan, make the next action clear, and cut unnecessary words. Use the Korean localization guide as the reference for spacing, loanwords, and punctuation |
| Write the Docs documentation principles | [writethedocs.org/guide/writing/docs-principles](https://www.writethedocs.org/guide/writing/docs-principles/) | No license stated | Make docs easy to scan, separate examples from reference material, stay consistent, keep docs current (outdated docs are worse than no docs), keep docs close to the code, give each topic one home, make sections linkable, explain prerequisite concepts first, and state when coverage is partial |
| GitHub Docs content model | [docs.github.com content model](https://docs.github.com/en/contributing/style-guide-and-content-model/about-the-content-model) | No license stated on the page, CC BY 4.0 in the github/docs repository LICENSE | Order content as concepts → reference → procedures (enable, use, manage, disable, delete) → troubleshooting. The Korean style guide refers readers to the Microsoft guide for general writing style |
| Korean-language resources | Toss guide, Microsoft Korean localization guide, [W3C Requirements for Hangul Text Layout and Typography (klreq)](https://www.w3.org/TR/klreq/), DaleSeo `style-guide` | As listed above for each source | Among publicly available Korean technical writing guides, only the Toss guide also covers document structure |

## 4. Automated checks

### 4.1 Existing LocationQuest checks

| Check | What it checks |
| --- | --- |
| `verification/document-authority.mjs` | Document tier and hierarchy line ([Document tiers](../../CANONICAL.en.md#document-tiers)) |
| `verification/check_writing.py` | Metacopy, disclaimers, vague wording, author stance, self-justification, AI clichés, exaggeration, unsupported figures, and habitual reporting formats. Uses NFKC normalization and records exceptions by sentence in `writing-exceptions.tsv` |
| `verification/check-doc-links.mjs` | Whether document links and code paths exist, whether heading anchors follow GitHub conventions, and whether each module links to its governing canonical spec and includes a relationship diagram |
| `npm run check:docs` | Runs the three checks above in order |

External link availability, Markdown formatting, terminology consistency, conflicting figures across documents, and diagram syntax still lack automated checks. The Mac mini has no installation of vale, markdownlint, or lychee.

### 4.2 External tools

| Tool | Source | License · Latest version | What it can do | LocationQuest decision |
| --- | --- | --- | --- | --- |
| Vale | [vale-cli/vale](https://github.com/vale-cli/vale) · [Vocabulary lists](https://vale.sh/docs/keys/vocab) | MIT · v3.30.0(2026-12-05) | Markup-aware style checker that skips code blocks. Supports `existence` and `substitution` rules, `accept.txt` and `reject.txt` vocabulary lists (enforces exact capitalization for accepted forms), and `nonword: true` to disable word boundaries. Official styles include Google, Microsoft, and write-good (MIT) | Vale has no Korean-specific rule set. Its word-boundary rules fit Korean poorly because particles attach to words. The existing `check_writing.py` covers the same checks, so skip Vale. Use only the vocabulary lists' two-column accept/reject structure in the glossary |
| markdownlint-cli2 | [DavidAnson/markdownlint-cli2](https://github.com/DavidAnson/markdownlint-cli2) | MIT | Skipped heading levels, table column counts, code block language labels, and more | Add as a Node development dependency (a lockfile package allowed by ADR-001). Enable only heading levels (MD001), code block languages (MD040), and table column counts (MD056) |
| lychee | [lycheeverse/lychee](https://github.com/lycheeverse/lychee) | Apache 2.0 · 0.24.2 | Checks whether external links are reachable | Standalone binary. External link results depend on network conditions. Keep the check out of `check:docs` and run it only when updating the source list |
| markdown-link-check | [tcort/markdown-link-check](https://github.com/tcort/markdown-link-check) | ISC | npm tool for the same purpose | Use in place of lychee when running the check within Node |
| textlint | [textlint/textlint](https://github.com/textlint/textlint) | MIT | Plugin-based prose checker. Includes a rule set for Japanese technical documentation (`textlint-rule-preset-ja-technical-writing`, MIT) | No Korean rule set. Skip it |
| mermaid-cli | [mermaid-js](https://github.com/mermaid-js/mermaid) | MIT | Checks diagram syntax and generates images | Downloads a headless browser. A dedicated check that runs only the Mermaid parser in the existing Playwright browser requires fewer dependencies |

### 4.3 Examples of Consistent Numbers and Terminology

- The Kubernetes docs keep the version number in one place in the configuration file (`latest = "v1.37"` in `hugo.toml`) and reference it in the text with the `{{< skew currentVersion >}}` shortcode. One installation guide page uses it 5 times. When the version changes, only one line in the configuration needs updating. [install-kubeadm.md](https://github.com/kubernetes/website/blob/main/content/en/docs/setup/production-environment/tools/kubeadm/install-kubeadm.md)
- The Kubernetes glossary keeps one file per term with `id`, `title`, `short_description`, `aka` (alternate names), `full_link` (the relevant document), and `tags`. The text uses `glossary_tooltip` to look up definitions. [pod.md](https://github.com/kubernetes/website/blob/main/content/en/docs/reference/glossary/pod.md) · CC BY 4.0
- Vale's `accept.txt` and `reject.txt` list allowed and prohibited forms, with one regular expression per line.
- DaleSeo's `style-guide` suggests using the most frequent form when a document uses different terms for the same concept.

## 5. Diagram Rules

| Source | Rule |
| --- | --- |
| [C4 notation](https://c4model.com/diagrams/notation) | Give every diagram a title that states its type and scope (for example, `시스템 맥락 그림: LocationQuest` (System Context Diagram: LocationQuest)) and a legend that explains shapes, colors, borders, lines, and arrowheads. Give every element a name, a type, and a one-line description of its role. Each line goes in one direction and has a label that describes its intent. Avoid the single-word label `쓴다` (Uses). Label connections between processes with the technology or protocol (HTTPS, PostgreSQL connection, and so on). |
| [C4 checklist](https://c4model.com/diagrams/checklist) | Title, type, scope, and legend present? / Name, type, role, and technology for each element / Meaning of abbreviations, colors, shapes, icons, borders, and sizes / For each arrow, an intent label that matches its direction, the technology used, and the meaning of the arrowhead and line style |
| 4 C4 levels | Use one level per diagram. If a diagram gets crowded, split it by level (context → container → component). Use deployment diagrams for deployments and dynamic diagrams for sequences over time. |
| Toss explanatory docs, Google Tech Writing Two lesson on illustrations | Use diagrams to explain concepts and flows. |
| Structurizr ([Apache 2.0](https://github.com/structurizr/java)) | Define the model once and create multiple views. Reuse elements across diagrams so their names stay consistent. |
| Mermaid ([MIT](https://github.com/mermaid-js/mermaid), GitHub renders it in Markdown) | LocationQuest already uses Mermaid in 5 documents, including the relationship diagram in `CANONICAL.md`. Keep diagram source in text form. |

Which diagram to use for each topic:

| Content | Diagram | Mermaid syntax |
| --- | --- | --- |
| Relationships with people and services outside the system (participants, operators, Vercel, Neon, map data sources) | C4 system context | `flowchart` |
| Runtime units and their connections (Next.js app, API, PostgreSQL, static map files, MCP) | C4 container | `flowchart` + `subgraph` |
| Sequence for one request (photo submission → receipt → review → scoring) | Dynamic diagram | `sequenceDiagram` |
| States and transitions (quest proposal, acceptance, submission, finalization, expiration) | State diagram | `stateDiagram-v2` |
| Decision rules (within or beyond 15m of the location, before or after the deadline) | Decision flowchart | Decision diamonds in `flowchart` |
| What gets deployed where | C4 deployment | `flowchart` + `subgraph` |

## 6. Adoption Proposal

### 6.1 Boundaries Between Skills

| Task | Owner |
| --- | --- |
| Sentence rules, including prohibited expressions, plain language, `check_writing.py`, and the exception list | `write-locationquest-text`. The new skill includes only a line saying to read it first and a link. |
| Reports, proposals, customer reports, work records, PR descriptions, and agent reports | `write-locationquest-report` |
| Document tier, location, filename, hierarchy line, and one place per rule | `CANONICAL.md`. The new skill includes only a link. |
| Identifying document types, templates by type, audience knowledge, format for supporting numeric claims, glossary, diagrams, reader testing, review of existing documents, and checklists | New `write-locationquest-techdoc` |

Draft header description for the new skill:

```text
LocationQuest의 정본·안내·ADR·설계 문서·운영 절차서·장애 분석서·참조 문서·README를 새로 쓰거나 구조를 고치거나 진단할 때 적용한다. 문서 종류를 정해 틀을 고르고, 독자 수준, 숫자 근거, 용어 사전, 그림 규칙을 적용한 뒤 독자 시험을 돌린다. 문장 규칙은 write-locationquest-text, 보고서·제안서·작업 기록은 write-locationquest-report를 따른다.
```

### 6.2 Templates by Document Type

Before writing, define four inputs: document type, audience (their role and what they already know), what readers will do after reading, and what is in and out of scope. Sources include the four inputs in Toss's `AI와 함께 쓰기` (Writing with AI), awesome-copilot's `documentation-writer`, and Google's `문서` (Documents) lesson. Use the four inputs to plan the document. The user prohibits putting them in the body in sentences that start with `이 문서는 …` (This document …). State what is out of scope only in the `비목표` (Non-goals) section of a design document.

| Type | Toss and Diátaxis type | Tier and location (CANONICAL) | Sections | Source |
| --- | --- | --- | --- | --- |
| Canonical spec (rules) | Reference + explanation | Canonical spec `*-CANON.md` | Hierarchy line → current rule stated in the opening paragraph → rule sections (conditions, outcomes, numbers, responsible code, and links to checks) → diagrams → links to supporting sources. Put the history and dated facts in a record. | CANONICAL, Toss `한 페이지 하나` (One topic per page), Write the Docs `한 내용 한 곳` (One place for each piece of content) |
| Infrastructure canonical spec checklist | Reference + explanation | Canonical spec | Context and scope (system context diagram) · deployment view (deployment diagram, operational targets and versions) · runtime view (sequence diagrams for key requests) · quality goals (figures such as 60 frames and the conditions for measuring them) · risks and mitigations · glossary links | arc42 sections 3, 6, 7, 10, 11, and 12, C4 |
| ADR | Explanation | Canonical spec `ADR-NNN-*.md` (continue the existing numbering) | Title (noun phrase) · status and date in the hierarchy line (`채택 2026-12-04` (Accepted 2026-12-04), `대체: ADR-00N` (Supersedes ADR-00N)) · context (state competing constraints as facts) · decision (`~한다` (We will …)) · alternatives considered (pros, cons, and why each was rejected) · consequences (positive and negative) · verification (links to check scripts and run records). 1~2 pages. If the decision changes, write a new ADR and mark the old one `대체됨` (Superseded). | Nygard, MADR 4.0.0, addy's `documentation-and-adrs` |
| Design document | Explanation | Use `research/` before the decision. After adoption, move the rules to the relevant canonical spec. | Context and scope · goals and non-goals · design (overview → details, trade-offs) · system context diagram · API and storage structure outline · alternatives considered · security, privacy, and observability · open questions (`확인할 항목 · 담당 · 확인 시점` (Item to verify · owner · when to verify)) | Google design docs, Rust RFC |
| How-to guide or operating procedure | Problem solving (how-to guide) | Guide `*-GUIDE.md`, `OPERATIONS-HANDOVER.md` | When to use it (trigger or symptoms) · required permissions and preparation · numbered steps (commands and expected results for each step) · verification · rollback · escalation contact | Toss problem-solving type, run-book-template, Microsoft `다음 행동을 분명히` (Make the next action clear) |
| Tutorial (for new developers) | Learning | Guide README | Goal (what will be running at the end) · setup (tools and versions for the Mac mini, ADR-001) · steps · expected screen or output for each step · common sticking points | Toss learning type, Diátaxis tutorials |
| Troubleshooting | Problem solving | Guide | Symptoms (exact error messages and log text) · cause · solution (commands and settings) · why the solution works · differences by environment (device, browser, version) | Toss problem-solving type |
| Reference (APIs, DB functions, configuration values, checklists) | Reference | Table in a canonical spec or guide | Use the same columns for every item: name · format · unit · default · whether required · meaning under each condition · example · link to the responsible code | Toss reference type, mcollina `30초 안에 찾는가` (Can readers find it within 30 seconds?) |
| Incident analysis | Explanation | Record `records/*-YYYYMMDD.md` | Date and status in the hierarchy line · conclusion (summary) · impact (who was affected, how much, start and end times, and figures) · root cause · trigger · resolution · how the incident was detected · action item table (action, type, owner, issue link) · what went well / what went wrong / where we got lucky · timeline (KST) · supporting evidence. Identify conditions and mechanisms as causes and avoid blaming individuals. Write one when the participant flow at the production URL is interrupted, data is lost, manual intervention in the production DB is required, or a deployment is rolled back. | Google SRE, PagerDuty, conclusion-first rule from the report skill |

### 6.3 Rules for supporting numerical claims

1. For each figure, give the value, unit, what it applies to, the conditions (device, browser, version, data volume), when it was measured, and a source link. Sources are Toss `구체적인 수치나 기준` and `자세히 설명하기` (units and what the figures mean under each condition), and LocationQuest `과장과 근거 없는 수치`.
2. Label each figure by type. Use `측정값` for a measured value (link to the run record), `목표` for a target (a pass criterion set by the canonical spec), `상한` for an upper limit (a value enforced by code or configuration, with a link to the code), and `추정` for an estimate (include how it was calculated). Use figures only for devices you measured. Sources are memory `60프레임 절대 방어선` (measure a device to determine whether it is slow) and the SRE `영향` section.
3. State each figure only once, in the canonical spec that governs it. Link to that section from other documents. For figures also defined as code constants (the 15m location tolerance, request limits, and so on), link to the constant definition. Sources are CANONICAL `한 규칙 한 곳` and the Kubernetes `skew` shortcode.
4. Report improvements with the before and after values and the measurement conditions common to both. A ratio alone is insufficient.
5. Use `YYYY-MM-DD` for dates and specify KST for times. Use one unit notation throughout the document (either `ms` or `밀리초`). The source is DaleSeo `숫자 및 단위` and `날짜 및 시간`.
6. Follow the report and quote skills for formatting monetary amounts.

### 6.4 Glossary rules

1. Keep one glossary file as the canonical spec (proposed format is one table in `GLOSSARY.md`). Use the columns `용어` (preferred form), `쓰지 않는 표기` (forms to avoid), `한 줄 정의` (one-line definition), `담당 정본` (governing canonical spec), and `iOS 독자 풀이` (explanation for iOS readers, marked `예` if the term needs explaining on first use). Sources are the Kubernetes glossary (`aka`, `full_link`), Vale `accept`/`reject`, and Toss `일관되게 쓰기`.
2. Use one term per concept. If the code name (such as a table or function name) differs from the UI name, record both and specify where to use each. Include the code name alongside the term in canonical specs and work records, and use the UI name in interface copy.
3. Give each abbreviation and product name a one-line explanation the first time it appears in each document. Always explain entries marked `iOS 독자 풀이: 예`.
4. When you introduce a term, add a glossary row in the same change. Use only glossary terms when defining rules.
5. Flag any `쓰지 않는 표기` form that appears in the body. For a term marked `iOS 독자 풀이: 예`, flag its first occurrence in each document if it lacks a parenthetical explanation. Implement the `verification/check-terms` check the same way as `check_writing.py`, using regular expressions to find candidates and a list of sentence-level exceptions.

### 6.5 Diagram rules

1. Draw a structure diagram when three or more services or execution units connect, a sequence diagram when a request exchange takes three or more steps, a state diagram when there are three or more states, and a decision flowchart when two or more decision branches overlap. Use the diagram types in the table in section 5. Sources are C4 and the Toss explanation types.
2. Give each diagram a title that identifies its type and scope, a legend, and a name, type, and one-line role for each element. Use one-way arrows labeled with their purpose, and state the technology and protocol on connections between processes. Use one C4 level per diagram. The source is the C4 notation and review checklist.
3. Keep the Mermaid source in the Markdown. An image alone is insufficient. Directly below each diagram, write one sentence that states its conclusion for readers who cannot see it and for search.
4. When the same element appears in multiple diagrams, use the glossary term as its node name. For structure diagrams with many elements (such as the full infrastructure or the relationships between each PRD requirement and its canonical spec, code, and checks), keep node and edge tables as source data and insert a generated Mermaid block.
   - Node table columns are `id`, `이름` (glossary term), `종류` (person/system/container/data store/external), `역할` (role), `기술` (technology), and `담당 정본` (governing canonical spec).
   - Edge table columns are `출발` (source), `도착` (destination), `의도` (purpose, as a verb phrase), `기술·프로토콜` (technology and protocol), and `근거` (supporting code path).
   - The generation script builds Mermaid from the tables. The check compares the block in the document with the generated output. Sources are Structurizr `모델 하나, 보기 여럿` and the relationship diagram check in `check-doc-links.mjs`.
5. Use the exact figures and units from the canonical spec in decision flowchart conditions (`위치 오차 15m 이하`, location error of 15m or less), and link to the governing canonical spec as specified in numerical rule 3.

### 6.6 Writing for different audiences

| Audience | What they already know | What to explain | Documents |
| --- | --- | --- | --- |
| Toss iOS developer (primary reader) | Swift and the app lifecycle, HTTP and JSON, Git and PRs, code review, and the names of document types in the Toss guide | Next.js App Router and where server code lives, Vercel deployments and preview URLs, Neon PostgreSQL and migrations, Three.js and WebGL maps, MCP, and project-specific terms (quest proposal, intake, and confirmation, photo spots, courses, Lubyanka) | Tutorial README, system context and container diagrams, glossary |
| Project development agent | Repository structure and how the canonical specs are organized | Use links and code paths. No explanations required | Canonical specs, ADRs, runbooks |
| Operators and customers | The interface and their workflows | All internal terminology | Guides and customer reports (report skill) |

Rules:

1. Identify readers by their role and how closely they work with the subject. What readers less familiar with the subject need = the knowledge required for the task − what they already know. The source is the Google `독자` unit.
2. When an unfamiliar concept first appears, define it in one or two sentences and explain how it behaves under each condition. The source is Toss `자세히 설명하기`.
3. When comparing a web concept to an iOS concept, limit the analogy to the behavior they share and state the differences immediately afterward.
4. Introduce prerequisite concepts first. The reading order for a developer new to the project is README tutorial → system context diagram → PRD → governing canonical spec. Sources are Write the Docs `누적` and the GitHub Docs sequence of concept → reference → procedure.

### 6.7 Reader testing

Adapt the 3 stages of `doc-coauthoring` for autonomous agents.

1. Write 5~10 questions the reader (by default, a Toss iOS developer) would ask when opening the document. Record the correct answer and the section that contains it for each question.
2. For each question, give a fresh agent only the document body and the question, and have it answer. Withhold repository access and conversation context.
3. Compare the answers with the expected answers. Record incorrect answers, knowledge the document assumes, ambiguous sentences, and contradictions within the document in a table.
4. After making fixes, rerun the test with the same questions. Finish when every answer is correct and no new gaps appear.
5. Keep the questions, answers, and comparison table in the work record (`evidence/`) or the PR description. Leave them out of the document body.

### 6.8 Reviewing existing documents

For requests to "find areas for improvement," review each document against this skill's checklist and report the findings in a table with the fields `문서 · 절 · 문제 · 근거 규칙 · 고칠 내용` (document, section, issue, applicable rule, and fix). This review measured the following initial candidates:

| Document | Measurement | Fix |
| --- | --- | --- |
| Entire repository | No glossary file | Add `GLOSSARY.md` as described in 6.4 |
| 22 canonical specs | 3 canonical specs contain Mermaid diagrams | Add diagrams following 6.5 to the canonical specs for infrastructure, web architecture, quest decisions, and time limits |
| `INFRASTRUCTURE-MIGRATION-CANON.md` | 581 lines, 0 diagrams, 2 `####` headings | Add a deployment diagram and an execution flowchart. Split the sections with level-4 headings or promote their headings |
| `ADR-001-MACOS-NATIVE.md` | 11 lines, with no sections for alternatives considered, consequences, or verification | Use the 6.2 ADR template to document the alternatives (Docker, Linux virtual machine) and verification (links to checks). Keep the decision as written |
| `WEB-ARCHITECTURE-CANON.md` | 137 lines, 0 diagrams | Add a C4 container diagram |

### 6.9 Checklist

1. The document defines its type, audience, reader task, and scope and follows the matching template in 6.2. Each document has one type.
2. The first paragraph states the conclusion, current rule, or task. It skips previews such as `이 문서는 …`. (`write-locationquest-text`)
3. The hierarchy line and file location match the CANONICAL tier. `npm run check:docs` passes.
4. Headings go no deeper than level 3 (`###`), headings at the same level follow the same grammatical pattern, and steps are numbered.
5. Every figure has a unit, conditions, a measurement time, and a source. Measured values, targets, upper limits, and estimates have distinct labels. No figure is repeated in another document.
6. New terms and abbreviations are in the glossary and are explained on first use. The text uses only the preferred forms.
7. Content that meets the diagram criteria (6.5-1) has a diagram, and the diagram passes the C4 review checklist. Its source is text.
8. Pass criteria by document type are as follows. A tutorial runs from start to finish on a Mac mini without errors / a how-to guide gives the expected result and rollback instructions for each step / a reference uses the same columns for every entry / an explanation or ADR gives the rationale and alternatives / an incident analysis gives an owner and issue for every action item.
9. Commands, paths, versions, and links were verified by running or opening them.
10. Every question in the reader test (6.7) received a correct answer.

### 6.10 Proposed Skill File Structure

```text
.agents/skills/write-locationquest-techdoc/
  SKILL.md                     # Scope (6.1), four inputs to gather before writing, choosing a document type, checklist (6.9), reader test (6.7)
  references/templates.md      # 6.2 section lists by document type and short examples written from scratch in Korean
  references/numbers-terms.md  # 6.3 numbers, 6.4 terminology
  references/diagrams.md       # Section 5 table, 6.5 rules, table format for nodes and edges
  references/sources.md        # Source URLs, licenses, what we adopt and what we leave out
  agents/openai.yaml           # Codex integration using the same setup as the existing skill
```

Add a link under `.claude/skills/` using the same setup as the existing skill. Add two checks to `check:docs`, `verification/check-terms` (6.4-5) and the diagram data cross-check (6.5-4). Add markdownlint-cli2 with only three rules enabled for heading levels, code block languages, and table column counts.

### 6.11 What We Leave Out

| Item | Reason |
| --- | --- |
| Original examples and prompts from the Toss guide, and original text from Diátaxis and arc42 | Noncommercial and share-alike license terms. Restate only the principles in Korean. |
| Toss `개요` (Overview) example (`이 문서는 … 설명합니다` (This document describes …)), Google scope statement (`This document describes …`) | The user prohibits this kind of meta copy. Capture scope in the writing inputs and the `비목표` (Non-goals) section. |
| Benefit claim from Toss’s `가치를 먼저` (Lead with the value) guidance (`50% 빨라집니다` (It’s 50% faster)) | Unsupported figure. Use `결과와 할 일을 먼저` (Lead with the outcome and what to do). |
| Toss’s `도구를 주체로 쓰지 않기` (Avoid making the tool the subject) guidance | The system is the accurate subject when the canonical spec describes system behavior. |
| Polite conversational Korean (haeyo style) | The project’s canonical spec uses plain declarative Korean (handa style). |
| Vale, textlint | They lack Korean rule sets and overlap with `check_writing.py`. |
| Repeated questions to the user in steps 1 and 2 of `doc-coauthoring` | The project asks only questions that require a user decision. Adopt only the reader test. |
| Full 12-section arc42 template, separate RFC process | They overlap with the canonical spec structure. Use them only to check for missing sections. |
| SRE book text | CC BY-NC-ND (no modifications). Use only the section titles. |

## Sources

| Source | Address | License |
| --- | --- | --- |
| Anthropic skills | https://github.com/anthropics/skills | The README says many skills use Apache 2.0. The `doc-coauthoring` folder has no LICENSE file, and `internal-comms` uses Apache 2.0. |
| addy agent-skills `documentation-and-adrs` 0.6.12 | Local file `~/.claude/plugins/cache/addy-agent-skills/agent-skills/0.6.12/skills/documentation-and-adrs/SKILL.md` | MIT |
| mcollina/skills | https://github.com/mcollina/skills | MIT |
| github/awesome-copilot | https://github.com/github/awesome-copilot | MIT |
| DaleSeo/korean-skills | https://github.com/DaleSeo/korean-skills | MIT |
| Toss Technical Writing Guide | https://technical-writing.dev · https://github.com/toss/technical-writing | CC BY-NC-SA 4.0 |
| Diátaxis | https://diataxis.fr | CC BY-SA 4.0 |
| Nygard ADR | https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions | CC0 1.0 |
| MADR 4.0.0 | https://adr.github.io/madr/ | MIT or CC0 |
| Design Docs at Google | https://www.industrialempathy.com/posts/design-docs-at-google/ | No license listed |
| Rust RFC template | https://github.com/rust-lang/rfcs/blob/master/0000-template.md | MIT/Apache-2.0 |
| arc42 | https://github.com/arc42/arc42-template | CC BY-SA 4.0 |
| C4 model | https://c4model.com | CC BY 4.0 |
| Google SRE postmortems | https://sre.google/sre-book/postmortem-culture/ · https://sre.google/sre-book/example-postmortem/ | CC BY-NC-ND 4.0 |
| PagerDuty incident response docs | https://github.com/PagerDuty/incident-response-docs | Apache 2.0 |
| run-book-template | https://github.com/SkeltonThatcher/run-book-template | None |
| Google Technical Writing | https://developers.google.com/tech-writing | CC BY 4.0 (code under Apache 2.0) |
| Microsoft Writing Style Guide | https://learn.microsoft.com/en-us/style-guide/ · https://aka.ms/korean-styleguide | No reuse permission listed |
| Write the Docs | https://www.writethedocs.org/guide/writing/docs-principles/ | No license listed |
| GitHub Docs content model | https://docs.github.com/en/contributing/style-guide-and-content-model/about-the-content-model | CC BY 4.0 for the github/docs repository |
| Vale | https://github.com/vale-cli/vale | MIT |
| markdownlint-cli2 | https://github.com/DavidAnson/markdownlint-cli2 | MIT |
| lychee | https://github.com/lycheeverse/lychee | Apache 2.0 |
| markdown-link-check | https://github.com/tcort/markdown-link-check | ISC |
| textlint | https://github.com/textlint/textlint | MIT |
| Mermaid | https://github.com/mermaid-js/mermaid | MIT |
| Structurizr | https://github.com/structurizr/java | Apache 2.0 |
| Kubernetes docs (glossary, version shortcodes) | https://github.com/kubernetes/website | CC BY 4.0 |

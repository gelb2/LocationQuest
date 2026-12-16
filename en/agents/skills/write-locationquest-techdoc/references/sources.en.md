# Adopted Sources and Licenses

[안내](../../../../../CANONICAL.md#문서-등급) · [PRD](../../../../../PRD.md) · English translation · [한국어 원문](../../../../../.agents/skills/write-locationquest-techdoc/references/sources.md)

[Record](../../../../CANONICAL.en.md#document-tiers) · 2026-12-09 · [LocationQuest PRD](../../../../PRD.en.md) · [Technical Documentation Skill](../SKILL.en.md) · [Sources for the Writing Skill](../../write-locationquest-text/references/sources.en.md)

Following the user's instruction on 2026-12-09 ("I think we should look for skills for writing project infrastructure docs or technical docs, adopt them, create a technical writing skill for the agents, and look for areas we can improve"), we reviewed installed skills, public skill repositories, technical documentation templates, and writing guides. We found no technical documentation skill to adopt as-is, so we selected principles and section names from the sources below and rewrote them in our own words for this skill. We did not copy examples, prompts, or body text. LocationQuest is a client deliverable, so we exclude wording from sources with NonCommercial (NC), ShareAlike (SA), or NoDerivatives (ND) terms.

## What We Adopted

| Source | URL | License | What We Adopted | Where We Used It |
| --- | --- | --- | --- | --- |
| Toss Technical Writing Guide | https://technical-writing.dev · https://github.com/toss/technical-writing | CC BY-NC-SA 4.0, copyright Viva Republica | We rewrote only the principles. Use four document types (learning, problem-solving, reference, and explanation), with checks for each type. Set one goal per page. Use the same grammatical structure for headings at the same level. Define new concepts with their conditions and units. Use one term per concept. State concrete values and criteria. Specify the goal, reader's level, and situation when writing with AI. We did not copy examples or prompt wording | [Choose a Document Type](../SKILL.en.md#choosing-a-document-type), [Four Inputs to Set Before Writing](../SKILL.en.md#four-values-to-set-before-writing), [Numbers](numbers-terms.en.md#numbers), [Terms](numbers-terms.en.md#terminology) |
| Diátaxis | https://diataxis.fr | CC BY-SA 4.0 | Two axes (guiding action or providing knowledge, and learning or applying knowledge) and one type per document | [Choose a Document Type](../SKILL.en.md#choosing-a-document-type) |
| Anthropic `doc-coauthoring` | https://github.com/anthropics/skills/blob/main/skills/doc-coauthoring/SKILL.md | No license file in the folder | Reader testing method (give a fresh agent only the document and questions, then compare its answers with the expected answers). We did not copy the wording | [Reader Test](../SKILL.en.md#reader-test) |
| Anthropic `internal-comms` | https://github.com/anthropics/skills/tree/main/skills/internal-comms | Apache 2.0 | Organize reference files by document type so agents read only the files they need | `references/` folder structure |
| mcollina/skills `documentation` | https://github.com/mcollina/skills | MIT | Pass criteria for each type, such as whether a reader can find a reference answer within 30 seconds | [Checklist](../SKILL.en.md#checklist) 8 |
| github/awesome-copilot `documentation-writer` | https://github.com/github/awesome-copilot | MIT | Inputs to set before writing (type, audience, goal, and scope) | [Four Inputs to Set Before Writing](../SKILL.en.md#four-values-to-set-before-writing) |
| DaleSeo/korean-skills `style-guide` | https://github.com/DaleSeo/korean-skills | MIT | Consistent formatting for numbers, units, and dates | [Numbers](numbers-terms.en.md#numbers) 5 |
| addy agent-skills `documentation-and-adrs` 0.6.12 | This Mac's plugin cache (`~/.claude/plugins/cache/addy-agent-skills/`) | MIT | Supersede ADRs while retaining them, and continue the existing numbering sequence | [ADR](templates.en.md#adr) |
| Nygard ADR | https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions | CC0 1.0 | Title, context, decision, status, and consequences. Numbers only increase | [ADR](templates.en.md#adr) |
| MADR 4.0.0 | https://adr.github.io/madr/ | MIT or CC0 | Alternatives considered and how to verify the decision | [ADR](templates.en.md#adr) |
| Design Docs at Google (Malte Ubl, 2020-07-06) | https://www.industrialempathy.com/posts/design-docs-at-google/ | No license stated (section names only) | Context and scope, goals and non-goals, alternatives considered, cross-cutting concerns, and when to skip a design doc | [Design Doc](templates.en.md#design-document) |
| Rust RFC Template | https://github.com/rust-lang/rfcs/blob/master/0000-template.md | MIT/Apache-2.0 | Unresolved questions section | [Design Doc](templates.en.md#design-document) |
| arc42 | https://github.com/arc42/arc42-template | CC BY-SA 4.0 | Only the names of the checks for missing sections in the infrastructure canonical spec (context and scope, runtime view, deployment view, quality requirements, risks, and glossary) | [Canonical Spec](templates.en.md#canonical-spec) |
| C4 Model | https://c4model.com · https://c4model.com/diagrams/checklist | CC BY 4.0 | Four levels of diagrams, notation rules, and a review checklist | [Diagrams](diagrams.en.md) |
| Structurizr | https://github.com/structurizr/java | Apache 2.0 | Generate multiple diagrams from a single model | [Node and Edge Table](diagrams.en.md#node-and-edge-tables) |
| Google SRE Book Postmortems | https://sre.google/sre-book/postmortem-culture/ · https://sre.google/sre-book/example-postmortem/ | CC BY-NC-ND 4.0 | Section names and criteria for writing a postmortem only. We did not copy the body text | [Postmortem](templates.en.md#incident-analysis) |
| PagerDuty Incident Response Documentation | https://github.com/PagerDuty/incident-response-docs | Apache 2.0 | Separate sections for action items and customer communications | [Postmortem](templates.en.md#incident-analysis) |
| run-book-template | https://github.com/SkeltonThatcher/run-book-template | No license (item names only) | Checklist items for an operations handoff document | [Runbook](templates.en.md#runbook) |
| Google Technical Writing One·Two | https://developers.google.com/tech-writing | CC BY 4.0 | Define the audience by role and familiarity with the subject. Subtract what readers already know from what they need to know | [Reader's Level](../SKILL.en.md#audience-knowledge) |
| Write the Docs Documentation Principles | https://www.writethedocs.org/guide/writing/docs-principles/ | No license stated (principle names only) | Keep each piece of information in one place, introduce prerequisite concepts first, and update outdated docs | [Reader's Level](../SKILL.en.md#audience-knowledge), [Numbers](numbers-terms.en.md#numbers) |
| Kubernetes Documentation | https://github.com/kubernetes/website | CC BY 4.0 | Glossary columns for alternative names and the document responsible for each term, and one place for version numbers | [Terms](numbers-terms.en.md#terminology), [Number Register](numbers-terms.en.md#numbers-ledger) |
| Vale | https://github.com/vale-cli/vale | MIT | Only the two-column structure for accepted and rejected forms. We did not adopt the tool | Columns in the [Glossary](../../../../GLOSSARY.en.md) |
| markdownlint-cli2 | https://github.com/DavidAnson/markdownlint-cli2 | MIT | Use rules MD001 (heading levels), MD040 (code fence language), and MD056 (table column counts) as manual checks. Install only after user approval | [Manual Format Checks](../SKILL.en.md#manual-formatting-check) |

## What We Did Not Adopt

| Item | Reason |
| --- | --- |
| Original examples and prompts from the Toss guide, and body text from Diátaxis and arc42 | NonCommercial and ShareAlike license terms. We rewrote only the principles in our own words |
| Overview examples from the Toss guide and scope statements from Google's design docs | These sentences preview what a document covers, a form of metacopy the user prohibited. State scope in the writing inputs and the `비목표` (Non-goals) section |
| The claim about the effect of the Toss guide's `가치를 먼저` (Lead with value) rule | The improvement percentage gives no before-and-after values, so it falls under [Unsupported Numbers](../../write-locationquest-text/SKILL.en.md#prohibited-in-all-cases). We replaced it with `결과와 할 일을 먼저` (Lead with results and action items) |
| The Toss guide's `도구를 주체로 쓰지 않기` (Avoid making the tool the subject) rule | When a canonical spec describes system behavior, it is accurate to use the system as the subject, as in `서버는 LLM을 부르지 않는다` (The server does not call the LLM) |
| Conversational polite Korean style | The LocationQuest canonical spec uses plain declarative Korean |
| The step in `doc-coauthoring` that asks the user questions | It conflicts with the project principle of asking only about matters that require a user decision. We adopted only the reader test |
| The full 12-section arc42 template and a separate RFC process | They overlap with the canonical spec framework. We use them only to check for missing sections |
| Body text from the SRE book | NoDerivatives (ND) license. We used only the section names |
| Vale, textlint | They lack Korean rule sets and overlap with the [Writing Check](../../../../../verification/check_writing.py) |
| Installing markdownlint-cli2 and lychee (external link checking) | Installing new tools requires user approval. For now, we use the commands in [Manual Format Checks](../SKILL.en.md#manual-formatting-check) |

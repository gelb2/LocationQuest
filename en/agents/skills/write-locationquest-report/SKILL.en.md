---
name: write-locationquest-report
description: Apply this skill when writing or editing LocationQuest reports, proposals, customer reports, agent progress and final reports, release records, and work records (AUDIT-FOLLOWUP and evidence). Present the conclusion, results, evidence, and remaining checks in the specified order and remove phrases banned by write-locationquest-text.
---


# LocationQuest Reports and Proposals

[안내](../../../../CANONICAL.md#문서-등급) · [PRD](../../../../PRD.md) · English translation · [한국어 원문](../../../../.agents/skills/write-locationquest-report/SKILL.md)

[Guide](../../../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../../../PRD.en.md)

Read [LocationQuest Writing](../write-locationquest-text/SKILL.en.md) first. Follow that skill and the [Rewrite Table](../write-locationquest-text/references/banned-phrases.en.md) for banned phrases and checks. This skill defines the order and format of reports and proposals. For quotes, also apply [write-locationquest-quote](../write-locationquest-quote/SKILL.en.md).

Also follow [No Safety Theater or Responsibility Dodging](../write-locationquest-text/SKILL.en.md#no-safety-theater-or-covering-your-ass). Follow standard software engineering practices (protect against backend and web vulnerabilities, manage secrets, and prevent unnecessary external API and infrastructure costs). Include 1% or more of unsolicited verification procedures, disclaimers, or language that dodges responsibility under no circumstances.

For failed or unfinished items, follow [Mandatory failure reporting](../../../AGENTS.en.md#mandatory-failure-reporting).

## Opening

Put the conclusion in the first sentence. Lead with whichever matters most in this report: what succeeded or failed, what the reader needs to decide, or what the reader needs to do. Do not open with a greeting, the history of the work, or a preview of the report. In customer reports, lead with results verified in the product and the costs, time, and conditions the customer needs to make a decision.

## Plain Language

User instruction (2026-12-06): "No jargon only you understand." Apply the writing skill's [Plain Language](../write-locationquest-text/SKILL.en.md#plain-language) guidance to every report. Use everyday language in the body and leave internal terms, paths, hashes, and check names in the linked evidence. Format amounts as specified in the investment plan under [Customer Reports](#customer-reports) below. For quotes, follow [Writing Quotes](../write-locationquest-quote/SKILL.en.md).

## Customer Reports

Separate customer-facing text from internal notes in reports, proposals, and progress updates that customers see. Keep internal notes in a separate file or a work record. Leave them out of the file sent to the customer.

- Leave agent names, including Claude and Codex, commit and PR counts, internal check names, file paths, version hashes, internal mistakes, and the circumstances behind them out of the customer-facing text. Describe results as verified in the product (`운영자 화면은 참가자 화면과 다른 주소에서 아이디와 비밀번호로 열린다` (The operator screen opens at a different address from the participant screen and requires a user ID and password)).
- Use internal notes to record who did the work, which tools they used, which checks they ran, and what mistakes they fixed.

Write the customer-facing text in this order.

1. **Conclusion.** One or two sentences. State what succeeded, what failed, and what the customer needs to decide.
2. **Goal and Scope.** State what this phase will achieve and which work it includes and excludes.
3. **Status.** Group work under `완료` (Complete), `진행 중` (In progress), and `예정` (Planned). For completed work, state what you verified in the product and where you verified it (production URL or demo phone).
4. **Investment Plan.** Present amounts as `최소 / 예상 / 최대` (Minimum / Estimated / Maximum) and mark the estimated amount as `제안가` (Proposed price). List inclusions, exclusions, and assumptions separately.
5. **Roadmap.** State the deliverable and timing for each phase. Include timing only when you have a basis for the estimate.
6. **Risks and Responses.** For each risk, state what triggers it, what impact it has, and how to respond.
7. **Customer Decisions.** Give the options and explain how each affects cost, schedule, and scope.

| Item | Minimum | Estimated (Proposed Price) | Maximum | Included | Excluded | Assumptions |
| --- | --- | --- | --- | --- | --- | --- |

## Proposals

Proposals are customer documents too. Follow the separation and order in [Customer Reports](#customer-reports). In Goal and Scope, describe the problem you verified, the approach you chose, and why. In Status, describe the materials currently available. In the Roadmap, state what needs to be verified. In the Investment Plan, explain how you estimated costs and duration.

- Assign weeks, durations, figures, and detailed tasks only when you have a basis for the estimate, such as the workload, existing code, or dependencies. Omit the sentence if you have no basis for it.
- Describe the solution. A generic process such as `분석 → 개발 → 테스트 → 배포` (Analysis → Development → Testing → Deployment), a list of technologies, or a checklist cannot substitute for it.
- Do not restate requirements as `구현하겠습니다` (We will implement it) or `연동하겠습니다` (We will integrate it). Link to the customer's original requirements, as in [Original Customer Requirements](../../../records/CUSTOMER-REQUIREMENTS-20261202.en.md), and keep them separate from the proposed solution.
- Omit unsupported promises such as `기여하겠습니다` (We will contribute) and `최적의 해법을 제공하겠습니다` (We will provide the best solution). Omit descriptions of how the document was written, such as `검증된 경험을 바탕으로` (Based on proven experience) and `확인 가능한 근거로 작성했습니다` (We wrote this using verifiable evidence). To show how prior work applies, describe the problem the projects share, the work you actually did, and the approach you will use this time.
- Ask only questions the customer needs to decide (scope, budget, data, and whether to make it public). Keep internal review notes and lists of unverified items in the internal notes.

## Work Records and Internal Reports

Write work records (AUDIT-FOLLOWUP and evidence), PR descriptions, and internal notes in this order.

1. **Conclusion.** One or two sentences.
2. **Changes and Results.** State the actual result for each feature, document, or dataset you changed. Include the environment, version, and conditions for each result. Distinguish between synthetic checks, actual runs, physical device tests, user reports, estimates, and plans. State what each number measures, its unit, and the measurement conditions.
3. **Evidence.** Put links to PRs, commits, checks, and captures at the end of the relevant item. Leave execution logs, editorial checks, and explanations of how you wrote the report out of the body.
4. **What You Could Not Verify.** Use one sentence per item to state what you could not verify, why, and how to check it. For unknowns, use `확인할 항목 · 담당 · 확인 시점` (Item to verify · Owner · When to check) in place of `~일 수 있다` (It might be …). Do not repeat the same conditions or warnings in multiple sections.
5. **Requests.** Include only work that another owner or the user needs to do. Honor the owners and methods the user has already chosen, and keep responsibility for your own work. For questions that require a user decision, include the options and the impact of each one.

Use tables for comparisons and lists, and paragraphs for judgments and reasons. Leave headings and nested lists out of short answers. End with the last fact or remaining check. Do not close by repeating the summary or adding a pledge (`노력하겠습니다` (We will do our best)), a sign-off (`도움이 되었기를` (We hope this was helpful)), or an empty offer (`원하시면 …해 드리겠습니다` (If you like, we can …)).

## Agent Progress and Final Reports

In reports to the user and coordinator, present the items from the [Parallel Work Guide](../../team/BRIEF.en.md#before-finishing) in this order: conclusion, what you deployed and the PR links, measurements, what you could not verify, requests for other sessions, and the results of your final Git checks. Write in Korean.

- Follow [Plain Language](#plain-language) because the user reads these reports. Describe changes in terms of screens and behavior. Put file paths and check names in parentheses or links after the plain-language explanation.
- Report only what you verified or measured yourself. Wait for pending deployment results and other agents' results before reporting them.
- When a check passes, state what it covered (`참가자 흐름 전체 시험 통과` (The full participant flow passed testing), `390px 캡처를 직접 봤다` (I inspected the 390px capture)).
- Leave out excuses to the user, explanations of your attitude, and defenses of earlier replies. For mistakes, state what was wrong and what you fixed.

## Rewriting

| Before | After |
| --- | --- |
| In this report, we will summarize the work and its results. Overall, the work went smoothly. | We added a banned-phrase check to the document checks and fixed the sentences it flagged in the canonical spec. The PR description lists the revised sentences and exceptions. |
| Please note that results may vary on a physical device. | Headless Chromium rendered most of the screen in 30 seconds. We will measure the time on the demo phone during the rehearsal on a physical device. |
| We expect server costs to be low. | We still need to verify server costs. Owner: server. When to check: after reviewing the first week's charges in the Vercel usage dashboard. |
| We will deliver a stable implementation within 2 weeks through analysis, design, development, and testing. | We will collect on-site photos for locations that lack photo-spot coordinates, add the coordinates, and measure whether two people find the same route. We will set the timeline after counting the locations. |
| (Customer-facing text) Codex separated the production CMS in 14 commits and passed `check_operator_accounts.py`. | The operator screen opens at a different address from the participant screen and requires a user ID and password. |
| The estimated cost is 300~500만 원. | Minimum 300만 원 / Estimated 400만 원 (proposed price) / Maximum 500만 원. Includes on-site checks for 3 routes. Excludes the app launch. Assumes the location coordinates are available in public data. |

## Review steps

1. Pass the draft to `python3 verification/check_writing.py -` via standard input and fix the wording it flags.
2. Check that the draft still covers every question and instruction from the user.
3. Verify figures, PR numbers, links, versions, and completion status against the actual results.
4. Delete any sentence whose removal would leave the reader's judgment and actions unchanged.

These steps draw on Candidate's reporting skill, SaaS's proposal guidelines, and the writing skills for HeavyMach and Lubyanka. [Compare with the source skills](../write-locationquest-text/references/sources.en.md)

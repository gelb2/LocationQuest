---
name: write-locationquest-quote
description: Always apply this skill when writing or revising LocationQuest quotes, proposals for additional development, or billing tables. Use one price per item, keep completed work separate from work that has not started, omit unrequested features, use names customers understand, reconcile totals, and avoid meta copy, disclaimers, and vague wording.
---


# Writing a quote

[안내](../../../../CANONICAL.md#문서-등급) · [PRD](../../../../PRD.md) · English translation · [한국어 원문](../../../../.agents/skills/write-locationquest-quote/SKILL.md)

[Guide](../../../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../../../PRD.en.md)

Apply [write-locationquest-text](../write-locationquest-text/SKILL.en.md) and [write-locationquest-report](../write-locationquest-report/SKILL.en.md) first. This skill adds rules specific to quotes. It draws on Candidate's `write-candidate-report` (put the reader's decisions first, use language that readers without a development background can understand, and avoid statements about the author's attitude or in defense of the author) and Sass's `sass-applications` (avoid unsupported specifics, repeated requirements, and abstract promises, and include only verified problems and concrete methods).

Also follow [No safety theater or covering yourself](../write-locationquest-text/SKILL.en.md#no-safety-theater-or-covering-your-ass). Follow standard software engineering practices (protect against backend and web vulnerabilities, manage secrets, and avoid unnecessary external API and infrastructure costs). Include 0%? 

## Rules

1. **Use one price per item.** Avoid ranges, minimum and maximum prices, and phrases such as "we'll finalize the price within the range." Keep the minimum, expected, and maximum figures from the report in the internal estimate and leave them out of the quote.
2. **Use two statuses.** If an item already works at the live service URL, put it under "1. Already built" with the status `완료` (Complete). Otherwise, put it under "2. Not yet built" with the status `미착수` (Not started). Keep "Live" and "Not started" out of the same item. If only part of the work is done, list the completed and remaining work as separate items. Omit descriptions of how the work progressed, such as "Pilot operation," "Partially complete," and "We launched it early on December 7."
3. **Omit unrequested features.** Leave out audiences or roles the user did not request, such as chat for operators. Distinguish participants (users) from operators.
4. **Use names customers understand.** Name each feature for what it does. Reserve "chat" for messaging between people. For other features, use a name such as "AI assistant (questions and answers)." For iPhone and Android apps, use `(웹앱)` (web app) if the app displays the web interface and `네이티브 개발` (native development) if you rebuild the entire interface as a dedicated app. Explain English acronyms alongside them (SEO·GEO·AEO = visibility in search engines·citations in AI search·visibility in AI answers). Omit internal terms (EXIF, API, MCP, DB) or replace them with everyday language.
5. **List only deliverables in the description column.** State what you will build and what it will enable the customer to do. Omit phrases such as "We'll work on this together," "This is needed first," and "We'll contribute by building on ~," along with lists of work steps and restatements of requirements. If a dependency must be mentioned, describe it in one line in the notes.
6. **Omit unconfirmed terms.** Leave out details the user has yet to decide, such as the billing name, account ownership, and payment method.
7. **List the full scope.** Include all the work you will actually do so that a narrow scope does not make the price look too low. Apply the same rate throughout (about 2.17 ten-thousand won per 1 person-day, assuming AI-assisted development). Keep estimates of workdays in the internal notes only.
8. **Writing style.** End sentences with the polite declarative form "~합니다". Avoid excessive honorifics such as "the one you picked," "the one you selected," and "if you would like to receive it," and imprecise words such as "practice." Omit meta copy, disclaimers, vague wording, and self-justification.
9. **Cross-check the final quote.** Recalculate the line-item total. Check that the figures agree across the line items, the summary box at the top, the payment and delivery table, and the customer report. Check that the item names in the notes match the line items. Follow the user's decision on VAT (currently no VAT).
10. **Run the writing check.** Extract the HTML body text and verify that it passes `verification/check_writing.py`.

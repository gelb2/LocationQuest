# Prohibited Phrases and How to Rewrite Them

[안내](../../../../../CANONICAL.md#문서-등급) · [PRD](../../../../../PRD.md) · English translation · [한국어 원문](../../../../../.agents/skills/write-locationquest-text/references/banned-phrases.md)

[Guide](../../../../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../../../../PRD.en.md) · [Writing Skill](../SKILL.en.md) · [Checker](../../../../../verification/check_writing.py)

The [checker](../../../../../verification/check_writing.py) flags the phrases below. Replace flagged text with actual conditions, numbers, or actions, or delete it. If the meaning is clear after deletion, leave it there. For sentences that must stay, such as direct quotes, source summaries, and legal notices, record the file, sentence, purpose, and reason in the [exceptions list](../../../../../verification/writing-exceptions.tsv).

## Phrases the Checker Flags

| Category | Phrases | How to Rewrite |
| --- | --- | --- |
| Meta copy | `이 문서는 …를 다룬다·설명한다·정리한다·소개한다`, `이 페이지에서 …를 찾는다`, `이 문서에서는 …하지 않는다`, `살펴보겠습니다`, `알아보겠습니다`, `설명하겠습니다`, `정리해 드리겠습니다`, `말씀드리면`, `아래와 같다`, `이 글은 AI가 작성` | State the information directly. Replace `아래와 같다` before a table with the fact the table shows. |
| Disclaimers | `참고용`, `참고로만`, `참고 자료로만`, `계산 예시이며`, `확정 목표가 아니다`, `보장하지 않는다`, `보장할 수 없다`, `책임지지 않는다`, `법적 효력이 없다`, `정확하지 않을 수`, `예시일 뿐`, `사실과 다를`, `양해 부탁`, `유의하시기`, `판단은 독자에게`, `최종 책임은` | State where the value came from, when it was measured, and in what environment. Describe actual limits in terms of conditions and outcomes. |
| Vague hedging | `~일 수 있다`, `있을·없을·다를·틀릴·바뀔·달라질·될·날·나올·생길·발생할·걸릴·실패할 수 있다`, `~지 않을 수 있다`, `~하지 못할 수 있다`, `모를 수 있다`, `수도 있다`, `가능성이 있다·높다`, `것으로 보인다·추정된다·예상된다`, `~인 것 같다`, `듯하다`, `지도 모른다`, `아마` | State the condition and outcome (`15m를 넘으면 운영자가 확인한다`). If the answer is unknown, use `확인할 항목 · 담당 · 확인 시점`. |
| Author stance | `~라고 하지 않는다`, `~로 보고하지 않는다`, `~로 확대하지 않는다`, `약속하지 않는다`, `주장하지 않는다`, `단정하지 않는다`, `일반화하지 않는다`, `성과로 만들지 않는다`, `~로 …을 대신할 수 없다`, `~를 뜻하지 않는다.` | State what was measured, the environment, and the result. |
| Self-justification | `의도적으로`, `불가피하게`, `부득이`, `합리적인 선택이었다`, `최선을 다했다`, `충분히 검토`, `신중하게 판단`, `꼼꼼히`, `철저히`, `면밀히`, `성실히`, `노력했다`, `공을 들여`, `어쩔 수 없이` | State what went wrong, what impact you observed, what you fixed, and what issues remain. Remove descriptions of how hard you tried. |
| AI clichés | `결론적으로`, `요컨대`, `요약하면`, `정리하면`, `한마디로`, `다양한`, `효과적으로`, `효율적으로`, `원활한`, `최적의`, `획기적`, `혁신적`, `극대화`, `강력한`, `탁월한`, `완벽한`, `체계적`, `종합적`, `적극적`, `심층적`, `핵심적인`, `중요한 역할`, `한층`, `매끄러운`, `사용자 경험을 향상`, `~라고 할 수 있다`, `~것이 중요하다`, `주목할 만한`, `뿐만 아니라`, `나아가`, `손쉽게`, `간편하게`, `직관적인`, `안정적인`, `견고한`, `유연한`, `궁극적으로`, paragraphs that ask a question ending in `~까요?` and then answer it | Remove the modifiers and state what is involved, how many there are, and what happens. |
| Exaggeration | `대폭`, `크게 개선`, `비약적`, `압도적`, `놀라운`, `엄청난`, `최고의`, `완전히 새로운`, `차원이 다른`, `업계 최초`, `극적으로` | Give the before and after values and the measurement conditions. If you have no values, delete the claim. |
| Unsupported numbers | Sentences that give a relative improvement, such as `80% 단축` or `3배 빨라졌다`, with no measurement, baseline, test, or link on the same line | Give the device, version, and conditions used for the measurement, and link to the results. If those details are unavailable, remove the number. |
| Report conventions | Headings such as `## 결론`, `## 마치며`, `## 맺음말`, and `## 들어가며`, plus `도움이 되었기를`, `궁금한 점`, `언제든 문의`, `노력하겠습니다`, `최선을 다하겠습니다`, `기여하겠습니다`, `원하시면 …해 드리겠습니다`, `도와드릴까요`, `개선하도록 하겠습니다` | End with the last fact or what remains to be checked. Name each heading for the content it covers. |

## Rewrite Examples

Every time the [checker](../../../../../verification/check_writing.py) runs, it verifies that the sentence on the left is flagged under the given category and the sentence on the right passes. Changes to this table take effect in the checker immediately.

| Category | Flagged Sentence | Rewritten Sentence |
| --- | --- | --- |
| Meta copy | This document explains the photo review process. | Photo reviewers open a photo in `심사할 사진` (Photos to Review) and choose Approve, Request Retake, or Fail. |
| Meta copy | Below, we’ll walk through the demo sequence. | The demo starts on the phone’s home screen and ends at the operations report. |
| Meta copy | Of the URLs you can call without a session, the following access the DB. | The URLs in the table below access the DB on every request, even without a session. |
| Disclaimers | This figure is for reference only. | This value was measured in headless Chromium on a Mac mini on 2026-12-06. |
| Disclaimers | We do not guarantee the accuracy of the course information. | The course locations came from Gwangju City’s public data, and the location manager approved them. |
| Vague hedging | Results may differ on a real device. | We measure the demo phone’s results during the rehearsal on the device. |
| Vague hedging | Location errors may delay approval. | If you’re more than 15m from the photo spot or location data is missing, an operator reviews the photo. |
| Vague hedging | The tab appears to have reopened because the device ran low on memory. | We could not determine why the tab reopened. At the next rehearsal, we’ll measure memory usage when it happens. |
| Vague hedging | The camera may not open in KakaoTalk. | You opened this page in KakaoTalk. Your record stays in the browser you join from, so open the page in another browser before joining. |
| Vague hedging | If a phone connects to a private IP address over plain HTTP, it may fail to meet secure context requirements. | Opening a plain HTTP URL at a private IP address on a phone gives you an insecure context, which blocks camera and location access. |
| Author stance | We do not treat a passing check as proof of performance on real devices. | The check ran in headless Chromium. We measure frame rates during the rehearsal on a real device. |
| Author stance | We do not count HTTP 200 alone as success. | Check that the mission ID and deadline in the response match the database row. |
| Author stance | We do not report this calculation as the device’s actual GPU memory usage. | We calculated this value from the texture size. |
| Self-justification | At the time, it was a reasonable choice made after careful review. | That version had no coordinates for the photo spot, so it skipped the radius check. |
| Self-justification | In the test where we deliberately kept the row locked, retries held connections. | In the test where we kept the row locked, retries held 4 connections. |
| AI clichés | In conclusion, we can effectively offer a variety of courses. | Participants can choose from 17 courses in Gwangju City by region and distance. |
| AI clichés | We improved the button for a smoother user experience. | On a 390px screen, we made the button at least 44px wide and 44px tall. |
| AI clichés | The design is reliable and accounts for concurrency. | When we sent two concurrent claim requests against local PostgreSQL, it stored one claim. |
| AI clichés | Why do you have to take the photo within 15m? | The server immediately approves photos taken within 15m of the photo spot. |
| Exaggeration | We dramatically sped up photo approval. | The server approves photos taken within 15m without operator review. |
| Unsupported numbers | We reduced photo review time by 80%. | Photos taken within 15m skip operator review. |
| Report conventions | We’ll continue working to improve quality. | (Delete) |
| Disclaimers | The figure of 21 is an example calculation and is not a confirmed target. | The minimum is 21, calculated at 3 per day for 7 days. |
| Report conventions | We hope this was helpful. | (Delete) |
| Report conventions | We can also summarize the deployment record if you’d like. | (Delete) |
| Report conventions | ## Closing Remarks | ## Remaining Checks |

## Play screens

The [writing check](../../../../../verification/check_writing.py) looks for map source headings, dataset names, editorial procedures, and preemptive disclaimers in play-screen source files. For example, remove `Place order: National Walking Tourism Standard Data` from the course picker and keep the course name and controls. Keep the dataset name and terms of use in Settings → Open-source licenses. Keep deadlines, photo submission status, permissions, and instructions players need to use the feature.

## What Checks Miss

The issues below become clear when you read the whole sentence. Check for them in step 3 of the [self-review procedure](../SKILL.en.md#self-review-steps).

| Type | Before | After |
| --- | --- | --- |
| Overstating a small feature | A new home screen that changes how participants get started | A home screen that shows `경안천 한 바퀴` (Gyeongancheon Stream Loop) first to new visitors |
| Wording that hides disagreement | There were different views on the measurement criteria. | State who proposed each value, which value was chosen, and what evidence supported the decision. |
| Changing who did the work | The developer drew the Gyeongancheon Stream map by hand. | The user chose the original Heavy Mech series as the reference for the 2D visuals, and the graphics agent drew the Gyeongancheon Stream map. |
| Ending with a maxim or a pledge | In the end, only evidence from the field can protect the game. | (Delete this. End with the last fact or the remaining check.) |
| Empty proposal | We’ll proceed in this order: analysis → development → testing → deployment. | Use photos taken on site to fill in missing coordinates for photo spots, then measure whether two people find the same route. |
| Repeating the same condition | Repeat `실기기 확인 전` (Pending physical device verification) in every section. | List the remaining physical device checks once at the end. |
| Jargon (internal terms the reader doesn’t know) | `check:docs` passed, `e9ac8319` deployed, `feat/product-48` merged | The document passed its link and writing checks, and we published it at the production URL. |
| Internal records in customer documentation | Claude and Codex fixed it in 14 commits and corrected the mistakes in the first version. | (Customer-facing text) The operator screen opens at a different URL from the participant screen. Record who did the work and what went wrong in the internal notes. |
| Giving only a single amount or a range in a report | The estimated cost is 300~500만 원. | Minimum 300만 원 / estimate 400만 원 (proposed price) / maximum 500만 원. State what’s included, what’s excluded, and any assumptions. Give one amount per line item in the quote. |

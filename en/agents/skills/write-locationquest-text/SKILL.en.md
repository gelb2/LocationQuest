---
name: write-locationquest-text
description: Use this when writing or editing LocationQuest game and web UI copy, quest instructions, errors and notifications, canonical specs, reports, proposals, presentations, dialogue, and agent reports. Describe actual actions and evidence. Remove metacopy, disclaimers, hedging, statements about the writer's stance, self-justification, AI clichés, exaggeration, and unsupported numbers. Also use write-locationquest-report for reports, proposals, and final reports, and write-locationquest-quote for quotes.
---


# Writing for LocationQuest

[안내](../../../../CANONICAL.md#문서-등급) · [PRD](../../../../PRD.md) · English translation · [한국어 원문](../../../../.agents/skills/write-locationquest-text/SKILL.md)

[Guide](../../../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../../../PRD.en.md)

Read and apply these rules whenever you write, edit, or review wording or style. This includes a single button label, a translation, copy in code, a progress update, or a reply. Read the latest user instructions, the requested source text, and the canonical spec for the feature. Use the first sentence to answer the question, state the current status, or tell the reader what to do. Distinguish requests to look up or review source text from requests to edit it. Preserve quotes, figures, negative conditions, and the speaker's tone. In a review, identify what needs editing and give the evidence. When editing, update the approved source language and sync its translations and published derivatives. Describe drafts, user originals, approved copy, and published copy by their actual status. Write product copy before designing the screen. [Visual design canonical spec](../../../VISUAL-DESIGN-CANON.en.md)

For reports, proposals, final agent reports, and work records, also follow the format in [write-locationquest-report](../write-locationquest-report/SKILL.en.md). For quotes, also use [write-locationquest-quote](../write-locationquest-quote/SKILL.en.md). See [Banned phrases and rewrites](references/banned-phrases.en.md) for the list and examples.

## GitHub documentation

- Start the README with what players can do and how to open it. For installation, give the starting environment, dependencies, commands, and expected results. Check paths and command options against the code. When reporting an installation test, name the version and environment you actually used.
- Explain features through play and implementation. Describe the design choice, distinguish requested conditions from implementation values, and give the observed result. Link to the governing specification for internal constraints. Use ordinary feature names and describe the visible action in titles and captions.
- For tests, record the version, device, environment, conditions, subject, measurement, threshold, and result. Attribute browser tests, simulators, physical devices, production results, and player observations to their sources. Date implementation, deployment, and verification separately.
- Search linked documents, translations, captions, published reports, and downloads for the same editorial issue. Read every flagged sentence in context. Keep stable URLs, anchors, images, quotations, and links to downloads. Check that installation links and access terms match what has been published.
- Captions describe the place, vehicle, action, or visible change. Keep capture dates and any needed source hashes or timecodes with the evidence.

## Speaker and source text

In a developer introduction or retrospective, “I” is the person who conceived and played LocationQuest. Attribute investigation, implementation, captures, and measurements to the person or agent who performed them. Use the feature as the subject of feature descriptions, and the reader’s action in installation steps. Use the developer’s own LocationQuest account for motives and interview answers.

Match speaker, facts, figures, version, dates, and completion status across languages. Check titles, text, tables, captions, search descriptions, and downloads. Preserve the Daeheung-dong wording and sequence from 74b26890e.

GitHub covers the motivation, features, installation, changes, verification, versions, and remaining work. SaaS Apps covers features and implementation. Mags uses the developer’s own experience and interview answers. Keep questions without a supplied answer in the interview outline. [SaaS writing materials](../../../sass/README.en.md)

## Plain language

User instruction (2026-12-06): "No alien jargon only you understand." Use words the reader knows.

- Keep unfamiliar internal terms, abbreviations, codenames, version hashes, file paths, and check names out of the main text. Use everyday words that convey the same meaning (`check:docs 통과` → `문서 링크와 글쓰기 검사를 통과했다`, `e9ac8319 배포` → `운영 주소에 올렸다`). If a term is essential, explain it in one line on first use (`MCP(AI 앱이 게임 기록을 읽는 연결)`).
- Industry terms are distinct from internal terms. Use graphics and engine terms as listed under `쓰는 표기` in the [glossary](../../../GLOSSARY.en.md), including vertex, tris, draw call, and shadow map. Keep those terms as written, without replacing them with everyday words or literal translations. On first use only, give the original English term and a brief explanation in parentheses (`드로우콜(draw call, CPU가 GPU에 메쉬 하나를 그리라고 시키는 한 번)`). For an English term absent from the glossary, add a row before using it. Avoid using literal translations (`그리기 명령`, `삼각형 수`) or project-specific coinages in place of industry terms. [Standard industry terms](../write-locationquest-techdoc/references/numbers-terms.en.md#standard-industry-terminology)
- Keep internal terms out of UI copy. Put paths, hashes, and check names in supporting links or evidence files. Link to them only in canonical specs and work records for developers.
- In reports, show amounts as `최소 / 예상 / 최대` and label the expected amount `제안가`. For each amount, state what's included, what's excluded, and the assumptions behind the estimate. Use one amount per line item in quotes ([Writing quotes](../write-locationquest-quote/SKILL.en.md)).
- Split customer-facing reports into a customer-facing body and internal notes. In the customer-facing body, describe the results verified in the product. Omit agent names, including Claude and Codex, as well as commit counts, internal check names, and internal mistakes. Follow the [customer report format](../write-locationquest-report/SKILL.en.md#customer-reports).

## No safety theater or covering your ass

User instruction (2026-12-13): Follow the practices expected of software developers. Allow zero safety theater or covering your ass in writing or any other work. Even 1% is too much.

- **Required practices.** Protect against backend and web vulnerabilities. Keep secrets from leaking through files outside `.gitignore` protection or appearing in commits, logs, or on screen. Avoid adding external LLM APIs or unnecessary backend infrastructure that drive up user costs. These risks are real. Check for them and fix them without asking.
- **Prohibited practices.** Turning unrequested legal reviews, inquiries to government agencies, or verification procedures into tasks, asking users to make decisions or confirm things on your behalf, adding checks, waits, or holds `만일을 위해`, deferring decisions with `확인 필요` items, adding cautions, disclaimers, or caveats to limit responsibility, and bringing back something you decided to omit just to explain its risks. Leave unused material out and skip the risk explanation.
- Once you've made a decision, act and report the result. Ask in one line only when the decision genuinely belongs to the user, such as decisions about money, accounts, or property they own.

## Prohibited in all cases

- **Metacopy.** Remove sentences that preview a document, section, or table, descriptions of the writing process, review intent, or AI use, explanations of why a sentence is useful, decorative UI labels, and endings that add no information. State the content directly.
- **Disclaimers.** Remove preemptive disclaimers (`참고용`, `보장하지 않는다`, `계산 예시이며 확정 목표가 아니다`), attempts to dodge responsibility, and cautions or recommendations about what to decide that are unrelated to the request. For values, give the source, time, and measurement environment. For actual limits, state the conditions and consequences. Use precise status messages to distinguish a completed photo upload from confirmed receipt by the server.
- **Hedging.** Avoid vague wording such as `~일 수 있다`, `~지 않을 수 있다`, `~하지 못할 수 있다`, `~할 가능성이 있다`, `~로 보인다`, and `~인 것 같다`. State the condition and result (`15m 밖이면 운영자가 확인한다`, `카카오톡 안에서 열었다면 다른 브라우저로 여세요`). For unknowns, use `확인할 항목 · 담당 · 확인 시점`. Keep `할 수 있다` when it describes an ability.
- **Writer stance and declarations of compliance.** Remove sentences about what the writer declines to claim, such as `~라고 하지 않는다`, `~로 확대하지 않는다`, `~로 보고하지 않는다`, and `~로 …을 대신할 수 없다`. State what was measured, the environment, and the result. Keep factual statements about things the product or system does not do (`서버는 LLM을 부르지 않는다`).
- **Self-justification.** Remove statements that explain intent, how much effort went into the work, or why an earlier decision was justified (`충분히 검토한 끝에`, `당시에는 합리적인 선택`, `의도적으로`, `철저히`). State where the mistake occurred, the observed impact, what you fixed, and what remains.
- **AI clichés.** Remove unsupported benefits, empty modifiers (`다양한`, `효과적으로`, `원활한`, `안정적인`), stock transitions (`결론적으로`, `뿐만 아니라`, `나아가`), forced contrasts, paragraphs that ask and answer their own questions, endings that lecture, offer maxims, or make pledges, and wording that sounds machine-translated. If the meaning survives the deletion, leave it there.
- **Exaggeration and unsupported numbers.** Avoid grand names or narratives for small features. Avoid claims of improvement such as `대폭`, `비약적`, and `80% 단축` without before-and-after values, measurement conditions, and links. Use praise, benefits, durations, throughput figures, and precise numbers only when evidence supports them.
- **Empty proposals.** Avoid restating requirements with different verbs or padding proposals with technology names and generic steps (`분석 → 개발 → 테스트 → 배포`). State the verified problem, the chosen approach, the materials currently available, and what needs to be verified. Give the basis for cost, time, and outcome estimates.
- **Misattributing actions or evidence.** Keep a user's statement distinct from a confirmed company or customer requirement. Credit the tool for work it performed. Preserve the distinction among synthetic checks, actual runs, user reports, estimates, and plans.
- **Smoothing over disagreement.** When people disagree or raise criticism, say who raised which point, what evidence supports it, and what followed. Preserve the source's account of any agreement or conclusion.

Preserve direct quotes, source text requested by the user, and the user's blunt wording even when they contain items from the list above. Keep strong wording intact when editing for a corporate or legal audience. When needed, state facts that change what people do, such as photo permissions, deadlines, data use, and reward conditions, and state legal notices in legal drafts precisely. For a sentence that the [check](../../../../verification/check_writing.py) flags but that must stay, add the file, sentence, purpose (`인용`, `출처 요약`, `법적 고지`, `검사 계약`, `실제 제한`, `담당 대기`), and reason to the [exceptions list](../../../../verification/writing-exceptions.tsv). Apply exceptions only to individual sentences.

## Screens and quests

- Label buttons with the action they perform. Keep `코스 시작` (Start course), `입구까지 길 찾기` (Get directions to the entrance), `사진 찍기` (Take photo), and `사진 제출` (Submit photo) distinct. Check that start, retry, and completion indicators match the actual behavior and server state.
- Each quest should specify the real place, the action, the subject, the photo requirements, and any confirmed restrictions. Replace place names and prices in sample copy with product-approved values before displaying it. Generated copy must stay within the approved facts when giving instructions or naming places, prizes, or prices.
- If a title or button already conveys the meaning, skip the extra explanation. Error messages should describe the current state and what the player can do next. If the player needs to move, name the actual location and entrance.
- Remove development, collection, editorial review, and publishing procedures, decorative source labels, and disclaimers from play screens. Gather map and course credits in Settings → Open-source licenses. Preserve providers, terms of use, links to originals, and license texts. Keep supporting links in documentation and approved dialogue and quotations on screen.
- Show actual status, deadlines, permissions, what was saved, what will change, and what the player can do next where those details matter. Avoid guessing at causes the server cannot identify (`사진 전체가 한 가지 색입니다. 렌즈가 가려졌는지 확인하세요.` (The entire photo is one color. Check whether the lens is covered.)).
- On admin screens, name the task and show the number waiting, current status, result, and next action. Keep source IDs, file hashes, and revisions under the relevant details.
- Check where and when the copy appears, all four languages, errors, empty states, help, and accessible names. Preserve placeholders, plural branches, link destinations, and button actions in translations. When changing generated and published copy, check it from the approved source through to the rendered screen. Record which strings appear on screen and which remain in source files.
- Use the messages below for the corresponding states. Verify completion in both the UI and the API.

| Situation | Message |
| --- | --- |
| Camera permission denied | Camera access is off. Enable it in your browser settings. |
| File sent and awaiting a server response | Confirming submission |
| Server has received the submission | Photo received |
| Location unavailable and policy allows manual review | We couldn’t verify your location. Submit your photo and an operator will review it. |
| Deadline passed before the submission was confirmed | The submission deadline has passed. |
| Retake requested | Retake the photo so everything listed in the mission is visible. |

[Time limits and photo submission](../../../TIMED-QUEST-EVIDENCE-CANON.en.md)

## Conversations and captions

Answer the question in the first sentence. Add only the evidence the user needs and the concrete next action. Carry out decisions the user has already made without reopening them or handing the work back. Keep brief exchanges free of mandatory headings and nested lists. In captions, describe the subject and action shown on screen. Keep the capture method, resolution, and hash in the evidence file. Put any supporting links at the end of the relevant paragraph or list item.

## Self-review steps

1. Check that the first sentence answers the question, states the current status, or tells the reader what to do.
2. Run the checker. For a document, use `python3 verification/check_writing.py <파일>`. For a draft report, pipe it to `python3 verification/check_writing.py -` on standard input. `npm run check:docs` runs the checker’s [default scope](../../../verification/README.en.md#documentation-changes), including Korean public guides, specifications, production docs, research, and UI copy. Pass other files by name. Replace flagged wording with specific conditions, numbers, or actions, as shown in the [rewriting table](references/banned-phrases.en.md#rewrite-examples), or remove it.
3. Read each sentence in full to catch what the checker misses. Look for internal terms, paths, hashes, and check names the reader won’t recognize, reworded copy that still talks about itself, overstated minor features, shifts in who performs the action, repeated conditions, neutral conclusions that gloss over disagreements, and endings that fall back on maxims or pledges. [What the checker misses](references/banned-phrases.en.md#what-checks-miss)
4. Check figures, quotes, button names, and completion status from the source text through the base language, translations, and derivatives. When changing a screen, check the action and state that display the new copy. Record source checks, test renders, devices, and production observations separately.
5. Reread the headings, body text, buttons, errors, tables, captions, and ending. Delete any sentence whose removal leaves the reader’s actions and decisions unchanged. Review related translations and release copy as far as the request covers them.

The checker finds only known expressions. Use steps 3~5 to assess what the text means and how the feature behaves.

[Reference skills and comparisons](references/sources.en.md) · [SaaS progress and original text](../../../sass/README.en.md) · [Design and writing sources](../../../sass/SOURCES.en.md#design-and-writing-sources)

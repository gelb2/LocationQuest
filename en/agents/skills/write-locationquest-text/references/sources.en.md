# Comparison of the writing skills reviewed

[안내](../../../../../CANONICAL.md#문서-등급) · [PRD](../../../../../PRD.md) · English translation · [한국어 원문](../../../../../.agents/skills/write-locationquest-text/references/sources.md)

[Record](../../../../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../../../../PRD.en.md) · [Writing skill](../SKILL.en.md) · [Report and proposal skill](../../write-locationquest-report/SKILL.en.md)

Following the user's instruction on 2026-12-06 ("Bring in writing skills from other projects. Filter out everything from meta copy to disclaimers."), I read and compared the `SKILL.md` files, references, and scripts in the skill folders below. I opened the other repositories for reading only. Each date comes from the folder's latest Git commit or, if there is no Git history, the file's last modification time.

## 2026-12-28 Writing rules from the three games

| Project | Rules carried into LocationQuest |
| --- | --- |
| HeavyMach | Start with the action or answer, give installation steps and commands, attribute the work, and check measurements, media, public links, captions, and downloads. |
| HeavyMach 2 | Put implementation constraints in their canonical spec. Use public copy for behavior, outcomes, and actions. Match the device, version, time, speaker, and completion status in translations. |
| MachDefense | Use the current specs and original statements. Keep each game’s development motives and experiences with that game. Verify facts, figures, and links across public drafts, translations, and downloads. |

HeavyMach’s publication check and HeavyMach 2’s document check look for recurring wording problems. LocationQuest’s [writing check](../../../../../verification/check_writing.py) and [document link check](../../../../../verification/check-doc-links.mjs) support the same practice.

## 2026-12-29 Comparison of the five source repositories

| Source | Rules reviewed and applied |
| --- | --- |
| HeavyMach `3515e212` | Writing skill, publication inventory, translation and publication checks. Start with player actions and evidence. Keep attribution and status aligned across drafts, captions, and downloads. |
| HeavyMach 2 `9a90a10` | Writing skill, runtime spec, and `tools/check_docs.py`. Keep implementation rules in their specs, explain real constraints through the next action, and check recurring problems in Korean and English public copy. |
| MachDefense `37f9c64` | Writing skill, translation checks, editor workflow, and Sass handoff. Keep original text, figures, images, and versions intact. Compare Korean and English drafts with the published copies. Keep each game’s own account of its development. |
| Sass hub `206e566` and Web `dd08353a` | Application and review skills, the content and proposal specs, and screen and publication copy checks. Trace approved copy through translations, sharing, and generated text to the screen. Identify strings that remain in source files. |
| Candidate hub `5bd624b` and Web `02df6d2` | Reporting and review skills, public and admin copy specifications, and static, admin, and publication input checks. Give each audience the information it needs and scope recurring-copy checks to the relevant surface. |

PR #1016 and the earlier records stay in force. The current Sass writing rules live in `ProjectPersonalFunnelPage` and its Web repository. Sass application writing also points to WritingAuthoringKit’s `write-with-voice`, which calls for preserving placeholders and translation branches. `CERTI_PROJ/no1-sass-platform` has a separate purpose. Sass and Candidate references saved in the games and Grimoire are earlier copies. Each project keeps its own business instructions, publishing tools, and source texts.

[Screens and quests](../SKILL.en.md#screens-and-quests) and [documentation checks](../../../../verification/README.en.md#documentation-changes) cover display routes, all four languages, and where to put play copy and credits.

## Comparison

| Skill | Date | Meta copy | Disclaimers and evasive wording | Self-justification | AI clichés | Exaggeration | Unsupported figures | Report format | Wording lists and examples | Check scripts |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| GameDev hub `write-project-text` | 2026-10-26 `82abaa7` | Remove unnecessary explanations about the writing itself | Remove preemptive disclaimers. No rule for evasive wording | Remove self-assessments and excuses | Aphorisms, vague promises of contributions, and lists of generic steps | Avoid grand names for small features, 4 examples | Give time, cost, and improvement rates only when supported by evidence | Problem → fix → result, answer the question first | 4 heading examples | None |
| HeavyMach `write-project-text` | 2026-10-28 `31c6a53d` | Same as the hub, plus removal of declarations of compliance by the author (`성과로 만들지 않는다` (do not present it as an achievement), `주장하지 않는다` (do not make claims)) | Remove sentences that tell readers how to interpret measurements and remove defensive captions. Use `확인 중` (checking) only while a check is underway | Same as the hub | Same as the hub | Same as the hub | State what was measured, the environment, and the measured values | Same as the hub, with added rules for installation and implementation scope | 1 example of a sentence reporting a measurement | Points to `tools/check_publication.py` outside the skill |
| HeavyMach 2 `write-project-text` | 2026-11-22 `94c1175` | Remove instructions for authors and declarations of compliance | Remove preemptive disclaimers. Replace `확대하지 않는다` (do not expand) with timing and numerical thresholds | Remove self-justification | Remove repetition and explanations about the writing itself | Remove exaggeration | For checks, state what was checked, the conditions, the time, and the result | Include the device, version, and conditions with the result | Five prohibited categories in the source reference (a copy of Candidate section 7.5) | The source reference points to a check in another repository for public-facing and admin copy |
| MachDefense `write-project-text` | 2026-11-04 `94b4a4c` | Keep the development process out of product copy | Remove defensive explanations | Remove self-assessments | Remove unnecessary contrasts and question-and-answer phrasing | Remove exaggerated headings | None | Results, evidence, and unfinished work | None | None |
| Grimoire `write-project-text` | 2026-11-21 (no Git history) | Remove descriptions of editing methods and internal procedures | Remove preemptive disclaimers. Disclaimer copy in the source reference (SaaS canonical spec dated 2026-11-10) includes `자동 판정하지 않는다` (does not make automatic determinations) and `완료를 뜻하지 않는다` (does not mean completion) | Remove excuses and moralizing | The source reference prohibits overblown rhetoric, aphoristic phrasing, and vague promises of contributions | Avoid solemn headings for small fixes | The source reference covers false specificity and calls for adding conditions and observations to declarations such as `정합성을 보장합니다` (ensures consistency) | Symptom → cause → fix → recheck | Examples of prohibited wording from the source reference | None. The source reference uses regex only to flag possible matches |
| Lubyanka `write-project-text` | 2026-12-04 `72cdd49` | Remove previews that put off stating facts | Remove compliance language, declarations of compliance, and repeated warnings. State the conditions and effects of actual limitations | Remove defenses of intent, effort, or earlier judgments | Remove solemn conclusions and neutral conclusions that gloss over disagreements | Remove maxims and pronouncements | Delete unsupported claims instead of replacing them with vague wording | Reread the title, introduction, body, tables, captions, and ending | 5 rewrite examples | None |
| Lubyanka `gemini-writing` | 2026-12-02 `b235a28` | Not applicable (skill for calling a model) | Not applicable | Do not invent reasons for applying or career goals | Do not restate the company description | Not applicable | Not applicable | Not applicable | 6 prohibited categories specific to résumés | `gemini-writing/scripts/resume_guard.py` (regex, NFKC normalization and removal of formatting characters, and checks for 12-word passages copied from the source), `test_resume_guard.py`, `draft.py` (calls the Gemini CLI) |
| Candidate `write-candidate-report` | 2026-10-23 `32a828e` | Remove claims about diligence and defenses of earlier answers | Remove legalistic disclaimers and duplicate warnings. When uncertain, give `확인할 항목` (what to check) and `담당자·확인 시점` (who will check and when) | Remove statements about the author's stance (`약속하지 않습니다` (we make no promises), `성공이라고 하지 않습니다` (we do not call it a success)) | Remove clichéd conclusions | Remove exaggerated declarations | Check usage before calculating costs | Lead with decisions, costs, and roles. State each warning once | 2 rewrite examples | None |
| LocationQuest `write-locationquest-text` (before this update) | 2026-12-05 `cd007985` | Remove meta copy and declarations of compliance | Remove disclaimers and self-defense. No rule for evasive wording | Covered under self-defense | Unsupported claims of benefits, question-and-answer phrasing, and maxims | Covered under AI clichés | Prohibit unsupported figures | One paragraph for customer and development reports | 1 example | None |

I used Lubyanka `write-project-text` (2026-12-04), which was updated most recently and covered the most categories, and HeavyMach (2026-10-28), which had the strictest rules for statements about the author's stance and for reporting measurements. The report format came from Candidate. The prohibited types of proposal wording came from the SaaS canonical spec (the 2026-11-10 version of the source referenced by Grimoire).

## Adopted rules

| Rule | Source | Where it appears in LocationQuest |
| --- | --- | --- |
| Remove statements about the author's stance and declarations of compliance. When reporting measurements, state what was measured, the environment, and the result | HeavyMach `마감` (Final review) and the 2026-10-28 rules, HeavyMach 2 | [Prohibited wording](../SKILL.en.md#prohibited-in-all-cases) |
| Replace evasive wording with conditions and outcomes or `확인할 항목 · 담당 · 확인 시점` (what to check · who will check · when) | Candidate | [Prohibited wording](../SKILL.en.md#prohibited-in-all-cases), [Work records and internal reports](../../write-locationquest-report/SKILL.en.md#work-records-and-internal-reports) |
| Avoid solemn conclusions and phrasing that glosses over disagreements | Lubyanka | [Prohibited wording](../SKILL.en.md#prohibited-in-all-cases) |
| Avoid disclaimer copy, false specificity, lists of procedural steps, restatements of requirements, and vague promises of contributions | SaaS canonical spec (Grimoire's source reference) | [Prohibited wording](../SKILL.en.md#prohibited-in-all-cases), [Proposals](../../write-locationquest-report/SKILL.en.md#proposals) |
| Preserve the user's voice when editing. Avoid softening it into corporate or legal language | SaaS canonical spec, section 2.2 | Last paragraph of [Prohibited wording](../SKILL.en.md#prohibited-in-all-cases) |
| Lead with decisions, costs, and roles. State each warning once | Candidate | [Opening](../../write-locationquest-report/SKILL.en.md#opening) |
| Record exceptions only by file, exact sentence, use, and reason. Never exempt a whole file | Earlier version of the SaaS canonical spec (section 2.3 of the GameDev hub's source reference) | [Exception list](../../../../../verification/writing-exceptions.tsv) |
| Use regex to flag possible matches and assess the whole sentence | SaaS UI copy review, Lubyanka | [Self-review steps](../SKILL.en.md#self-review-steps) |
| Group regex rules, apply NFKC normalization, and remove invisible formatting characters | Lubyanka `gemini-writing/scripts/resume_guard.py` | [Check script](../../../../../verification/check_writing.py) |

I adopted only the structure of `resume_guard.py` because its rules apply specifically to résumés and applications (reasons for applying and restatements of company structure). I skipped `draft.py` because it calls an external model. I did not open HeavyMach's `tools/check_publication.py` or the public-facing copy check in another repository because both were outside the skill folders selected for this review.

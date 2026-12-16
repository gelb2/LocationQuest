# Quest Generation Research and Proposal

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../research/QUEST-GENERATION-REVIEW.md)

[Record](../CANONICAL.en.md#document-tiers) · [LocationQuest PRD LQ-02](../PRD.en.md#first-trial-scope) · [Quest Issuance](../QUEST-SYSTEM-CANON.en.md) · [Course Policy](../QUEST-COURSE-CANON.en.md#course-policy) · [Source Data Pipeline](../SOURCE-PIPELINE-CANON.en.md) · [Terrain Data](../design/TERRAIN-DATA-CANON.en.md)

Rules can generate a variety of quests by matching verified features at each public location with predefined action templates. Rules and human review determine the location, target, conditions, and time limit. If used, an LLM only varies the wording and converts operator requests into parameters. This document is a proposal. The PRD and canonical specs are still unchanged, and implementation will follow the user's decision.

## 1. Current Approach

- Each mission is defined by a single line of entrance text for a location. If the entrance text ends in `보이게` (so that it is visible), as in `안에서 정자가 보이게` (from inside, with the pavilion visible), the prompt is `<장소> <입구 이름> 찍으세요.` (Take a photo at <location> as specified by <entrance text>). Otherwise, it is `<장소>의 표지판 전체를 찍으세요.` (Photograph the entire sign for <location>). The action family is `sign`, the condition family is `whole`, and the template is `entrance-sign.ko.v2`. Product missions use `item-price` and `both-visible`. [Course Input Code](../../src/entities/quest/server/course/reviewed-input.mjs)
- A mission's meaning is identified by `(행동 계열, 장소, 대상, 조건 계열)`. Its wording is stored in `quest_copy_variants` with the template version, writing style, input hash, and candidate number. The database already supports assigning different actions to the same location. [Duplicate Quests](../QUEST-SYSTEM-CANON.en.md#2-quest-deduplication-and-reproducing-the-same-course)
- Course policy limits photo targets to features listed in public data. At parks, players photograph listed pavilions, pergolas, or benches. At bridges, they photograph the bridge and the stream. At buildings, they photograph the building itself. [Course Policy](../QUEST-COURSE-CANON.en.md#course-policy)
- As a result, there is currently one mission per location across 132 locations. Players have little reason to revisit a location, and creating a mission requires someone to write new entrance text.

## 2. Available Data

All of these public datasets are already on hand. Some listed features are missing on site, so they are marked for on-site verification. This is especially important for older datasets, such as the National Standard Bridge Dataset dated 2020-01-01.

| Data | Location features to extract | Source | Verification |
| --- | --- | --- | --- |
| Location type and name | Park, bridge, library, museum, transit stop, village hall | Public location version | Reviewed at publication |
| Park facilities | Facility names in the `공원보유시설(운동·유희·편익·교양·기타)` column (park facilities for sports, recreation, amenities, education, and other uses) | National Standard Urban Park Dataset, Gwangju park data | Listed in the data. Verify each facility on site |
| Bridges and streams | Bridge name, completion year, length, sidewalk width, and name of the stream below | Gwangju bridge and stream data, National Standard Bridge Dataset | Verified from the data when the bridge and stream geometries overlap |
| Buildings | Use, number of floors, and date of approval for use | Building register summary, integrated GIS building data | Listed in the data |
| Street trees | Street name, tree species, and length | National Standard Tree-Lined Streets Dataset | Listed in the data. Appearance varies by season |
| Transit stops | Stop sign number | National transit stop list, Gwangju transit stop survey | The two sources agree within 0.1m |
| Elevation and slope | Elevation at the photo location and elevation difference from the previous location | Copernicus DEM 30m | The 30m grid does not account for buildings or trees |
| Land cover | Whether the surroundings are water, forest, built-up land, or cropland | ESA WorldCover 10m(2021) | As of 2021 |
| Water | Streams and lakes within a radius | OSM water data, Gwangju stream data | Listed in the data |
| Time of day | Sunrise and sunset times, morning, midday, sunset, and night | Calculated from latitude, longitude, and date. No external calls | Calculated values |
| Weather | Rain, snow, and temperature | Korea Meteorological Administration Short-Term Forecast API | Requires a service key, so it was not checked for this proposal |

The map already calculates [morning, midday, sunset, and nighttime lighting](../PRD.en.md#first-trial-scope) using local time in Gwangju. Quest conditions can use the same calculation.

## 3. Quest Parameters

| Parameter | Values | How it is set |
| --- | --- | --- |
| Action | Photograph a sign, photograph a facility, capture two targets in one photo, take a photo looking down, or take a photo at a specified time of day | Select an action template from the list. Each template specifies the features it requires. |
| Target | An entry in the location feature table, such as a facility name, stream name, or stop number | Use only values from the feature table. No free-text input |
| Condition | Framing (from the front, inside, or side), targets visible together, or a time window (such as 30 minutes before sunset through 20 minutes after) | The template sets the value. The server calculates the time window for each date |
| Difficulty | Easy, normal, hard | Calculate from walking distance, uphill sections, how hard the target is to find (sign 1, facility 2, looking down 3), and whether there is a time window |
| Time limit | Minutes | Add an uphill adjustment to the current formula (distance along roads, 63m per minute, and 2 minutes per location). Set the adjustment by comparing it with field records from Namhansanseong. |
| Reward | Number of approved missions | Under the current PRD, scores are part of the game record, and rankings are based on the number of approved missions. Weighting by difficulty would change the ranking rules and requires a user decision |

Exclude actions that cannot be verified from a photo, such as counting objects, listening for sounds, or smelling something. Also exclude actions that ask players to photograph people. Weather cannot be verified for mission approval, so it is excluded from conditions. It can still be used in guidance such as “Recommended courses with plenty of indoor locations on rainy days.”

## 4. Action Template Examples

| Template | Required features | Prompt template | Validation |
| --- | --- | --- | --- |
| Sign (current) `sign/whole` | Entrance with a sign that displays a name | `{장소}의 표지판 전체를 찍으세요.` (Photograph the entire sign for {location}.) | Automatic approval within 15m or operator review |
| Facility `facility/inside` | Facility X in the park facilities column, verified on site | `{장소} 안에서 {시설}{이/가} 보이게 찍으세요.` (Take a photo from inside {location} with {facility} visible.) | The operator checks that the facility is visible |
| Bridge and stream `pair/bridge-stream` | Bridge and stream geometries overlap, and the bridge has a sidewalk | `{다리} 옆에서 다리와 {하천}{이/가} 함께 보이게 찍으세요.` (Take a photo from beside {bridge} with both the bridge and {stream} visible.) | Operator review |
| View from above `view/below` | The photo location is at least 20m higher than water or built-up land within a 300m radius, and the view is verified on site | `{장소}에서 아래쪽 {대상}{이/가} 보이게 찍으세요.` (Take a photo from {location} with {target} visible below.) | Publication requires on-site verification |
| Sunset `time/sunset` | Water or open land within 300m to the west, verified on site | `해 질 무렵 {장소}에서 서쪽 하늘과 {대상}{이/가} 함께 보이게 찍으세요.` (Around sunset, take a photo from {location} with both the western sky and {target} visible.) | The server checks whether it received the submission within the time window. The operator checks the sky |
| Stop number `sign/number` | Stop sign number | `{정류장} 표지판의 {번호} 번호가 보이게 찍으세요.` (Take a photo of the sign for {stop} with the number {number} visible.) | Automatic approval within 15m or operator review |

Fill every template placeholder with a value from the feature table. Select the Korean grammatical particle based on whether the preceding word ends in a consonant, following the same rule as `subjectParticle` in [Source Data Mapping](../../src/features/manage-sources/datasets.ts). Suggest a mission with a time window only if adding the walking time to the current time puts the arrival within that window. Use the timestamp when the server receives the submission to validate timing. The photo's EXIF timestamp plays no role.

## 5. Rule-Based Generation

1. **Location feature table.** Store one row per feature in each public location version. Include the feature type, value, source (source version SHA-256 and original record number), distance and spatial relationships, verification status (second source, on-site verification, or unverified), and validity period. Store only individual features in the database. Keep the original files outside it. [Storage Location](../SOURCE-PIPELINE-CANON.en.md#storage-locations)
2. **Action template table.** For each template, store the version, action and condition families, required features as conditional expressions, prompt template, validation method, and difficulty score. Any change to a template creates a new version.
3. **Mission generator.** Evaluate the conditions for every location × template combination. Only combinations that meet all conditions become mission candidates. For each rejected combination, record which features were missing. The candidate's semantic ID is `(행동, 장소, 대상 특징, 조건)`, which prevents duplicate missions. Generate the wording deterministically from the template.
4. **Course assembly.** Choose a sequence that satisfies constraints such as geographic area, time budget, difficulty, number of distinct actions, at most half of the stops being transit stops, and visiting each location only once. Use the date as the seed so the daily course is reproducible.
5. **Review and publication.** A mission that uses a feature marked “unverified” cannot be published. Publication follows the existing draft version and preview hash process.

Applying the six templates above to the same 132 locations adds missions wherever the required features are available. Count the actual number after building the feature table.

## 6. Where LLMs Can Be Used

| Stage | LLM use | Input | Output | Validation |
| --- | --- | --- | --- | --- |
| Location, target, conditions, and time limit | None | — | — | Rules and human review |
| Photo validation | None | — | — | Location and file checks, plus operator review |
| Wording variants | Optional | Template version and placeholder values | A few sentences with the same meaning | Each sentence must include every placeholder value verbatim, contain no numbers, place names, or words referring to prizes or prices outside the placeholders, and stay within the length limit. Even a sentence that passes validation is saved to `quest_copy_variants` only if an operator selects it |
| Operator request interpretation | Optional | A request written by an operator (for example, "40 minutes around sunset, focusing on bridges by the river") | Parameter JSON containing only allowed values | After validating the JSON format, the system displays the parameters and runs the generator only after the operator confirms them |

The LLM cannot invent targets or facts that are absent from the feature table. Restrict its output to values the rules engine already allows, and store the model, prompt version, input hash, and raw output. The direct definition workflow still works when the LLM is disabled. Manage keys according to [LLM Key Management](../LLM-SECRET-CANON.en.md). When using an LLM to write stories about locations, follow the minimum requirements in the [LLM section of the source data pipeline](../SOURCE-PIPELINE-CANON.en.md#llm).

## 7. Supporting Both Manual and LLM-Assisted Design

The public resources below describe systems that support both manual and AI-assisted design. The [Participant and Operator AI Proposal](USER-LLM-QUEST-REVIEW.en.md) covers connecting users' AI through MCP to guide the design process.

| Resource | Findings | Application to LocationQuest |
| --- | --- | --- |
| Questgram (Alvarez et al., FDG 2021) | Designers enter quest actions themselves, and a grammar suggests the next action or an action to replace. In a study with 6 participants, many described automatic generation as "random and illogical" and found the mixed approach fast and helpful for finding inspiration when they got stuck. Most said the manual and automatic approaches complemented each other. | Manual definition is the default. Suggestions come only from candidates the generator allows. An operator must review fully automated courses before publication. |
| Morai Maker (Guzdial et al., 2019) | Designers treated the same AI differently, as a friend, collaborator, student, or manager. They deleted about 60% (first round) and 45% (second round) of the content the AI added. Of 14 participants, 3 asked for an explanation. | Add a button to clear suggestions in one action. Show "Data used by this mission and its verification status" in place of an explanation. |
| Lode Encoder (2023) | The AI presents a batch of suggestions, and the user can accept it or ask for new suggestions. Suggestions stay within the scope of what the AI learned. | "Show new candidates" shows different combinations under the same conditions. All suggestions must meet those conditions. |
| Roblox Studio Assistant documentation | Users preview script changes before applying them and can accept or cancel each change individually. In Planning Mode, users can edit, reorder, or delete steps before running the plan. The documentation says generated results may need changes before they work. | Show the parameters generated by the LLM first so the operator can edit them before running the generator. Let operators accept or discard wording variants individually. |
| Pokémon GO Field Research | Players receive tasks from PokéStops and can hold up to three at a time. Tasks involve in-game activities such as catching, battling, and hatching. | LocationQuest validates tasks using photos of real locations, so tie action templates to location features. |
| Niantic Wayfarer eligibility criteria | Candidate locations fall into three categories: exploration (historical markers, public libraries), exercise (parks, walking trails, sports fields), and socializing (gazebos, post offices). Eligibility alone does not guarantee approval. | Use these criteria as a reference when grouping action templates by location type. This aligns with the current rule requiring human approval before publishing candidates drawn from public data. |

The following rules apply when both approaches are available:

- Manual definition and LLM assistance produce the same "mission specification" (action, location, target feature, conditions, and time limit). Both use the same validator and preview.
- Record each mission's source as `manual` (selected by an operator), `rule` (selected from generator candidates), or `assist` (selected from candidates generated using LLM parameters). Link the mission to the LLM call record.
- Publishing permissions and version rules are the same for all sources.

## 8. Proposed CMS Workflow

1. The editor selects a region, location type, action, difficulty, time budget, and time of day in `/admin/quests/generate` (tentative). If the editor enables LLM assistance, they write a request, then review and edit the parameters extracted from it.
2. The server runs the generator and displays a list of mission candidates. For each candidate, it shows the wording, target, features used and their sources (data source name, original record number, and SHA-256), verification status, and estimated walking time. It shows how many combinations were excluded for each reason.
3. The editor selects and orders candidates to create a course draft. Candidates that use unverified features are unavailable for selection and go on the location manager's list for on-site verification.
4. When the location manager records the on-site verification, candidates that use the feature become available.
5. The publisher uses the preview hash to publish the course. Missions that players have already received stay the same.

## 9. Proposed Wording for the PRD and Canonical Specs

Proposed addition to PRD LQ-02:

> The server uses rules to match verified features of public locations with predefined action templates and generate mission candidates. The server stores each feature with its source data and verification status and publishes only missions that use verified features. The rules determine the location, target, conditions, and time limit without LLM input. If enabled, the LLM only generates wording variants and interprets operator requests as parameters. The server stores only results that pass validation and receive operator approval.

Proposed additions to the [Quest Issuance Canonical Spec](../QUEST-SYSTEM-CANON.en.md#how-to-add-more-quest-types-without-an-llm) and [Course Policy](../QUEST-COURSE-CANON.en.md#course-policy) include the parameter table, template table, generation sequence, and verification status rules from sections 3, 4, and 5 above. The product and server teams own these two canonical specs, so the sessions responsible for them will update them after the user decides.

## 10. Decisions for the User

1. Which action templates to build first. Start with `facility/inside`, `pair/bridge-stream`, and `sign/number`, which can use existing data alone, or also include `view/below` and `time/sunset`, which require on-site verification.
2. Whether to allow missions tied to a time of day. If allowed, decide which locations nighttime missions can use, such as excluding unlit parks and mountain trails.
3. Whether to award different points by difficulty. If points vary, the ranking rule (number of approved missions) changes.
4. Whether to use weather data. Using it requires a Korea Meteorological Administration API service key.
5. Whether to use an LLM for wording variants and request interpretation. If so, choose a provider and a monthly call limit. If participants' and operators' AI handles request interpretation through MCP and the server only validates the results, request interpretation requires neither a server-side LLM nor a monthly call limit. [Participant and Operator AI Proposal](USER-LLM-QUEST-REVIEW.en.md)
6. Who will verify location features on site and when. All current park candidates require on-site verification because the four standard datasets do not provide a second source within 15m for any candidate. [CMS Work Record](../evidence/cms-record.en.md)

## Sources

- Alvarez, Grevillius, Olsson, Font. [Questgram [Qg]: Toward a Mixed-Initiative Quest Generation Tool](https://aeau.github.io/assets/papers/2021/alvarez2021-fdg03.pdf). FDG 2021. User study in section 4.3.
- Guzdial et al. [Friend, Collaborator, Student, Manager: How Design of an AI-Driven Game Level Editor Affects Creators](https://arxiv.org/abs/1901.06417). CHI 2019. Section 5.
- Doran, Parberry. [A Prototype Quest Generator Based on a Structural Analysis of Quests from Four MMORPGs](https://ianparberry.com/research/quests). PCG 2011. Structural analysis of more than 750 quests.
- [Lode Encoder: AI-constrained co-creativity](https://arxiv.org/abs/2308.01312). 2023.
- Roblox. [Assistant for Studio](https://create.roblox.com/docs/assistant/guide) · [Planning Mode announcement](https://devforum.roblox.com/t/announcing-planning-mode-for-roblox-assistant/4580715).
- [GO Hub guide to research](https://pokemongohub.net/post/guide/go-hub-guide-to-research/) · [Bulbapedia Field Research](https://bulbapedia.bulbagarden.net/wiki/Field_Research).
- [Wayfarer eligibility criteria](https://scopelyexplore.helpshift.com/hc/faq/1980-eligibility-criteria/).
- Gallotta et al. [Large Language Models and Games: A Survey and Roadmap](https://arxiv.org/abs/2402.18659). 2024.

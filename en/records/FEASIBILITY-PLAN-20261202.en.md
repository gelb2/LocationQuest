# LocationQuest Development Feasibility Review · 2026-12-02

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/FEASIBILITY-PLAN-20261202.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-02 draft review · [PRD](../PRD.en.md)

The [Pre-PRD Technical Review](PRE-PRD-TECHNICAL-REVIEW-20261202.en.md) follows up with detailed decisions on whether to begin work on duplicate quests, local data, server-side evaluation and rewards, and map production.

## Proposal

**Development is feasible. We propose starting with a mobile web prototype where participants receive a mission in one area, submit a photo within a time limit, and receive a result.** Before building it, we can test the same route with prepared mission cards in an existing messaging app. This lets us check whether participants can complete it in the field before spending money on server and AI integration.

Each participant should receive a new mission while still allowing other participants to try the same route the operator has verified. The system manages assignment records and deadlines. The operator reviews photos in the first trial. In the first web trial, the server issues missions using rules and approved wording. AI is optional for refining the wording. The app shows the time limit and success criteria as configured for the mission. A single photo cannot reliably establish in every case whether it was edited and whether the participant actually completed the mission. [Quest Issuance and Photo Verification Canonical Spec](../QUEST-SYSTEM-CANON.en.md)

## Provided Materials and Product Hypotheses

The provided video shows an interface for setting a budget and difficulty level in Gwangju, Gyeonggi-do. AI then suggests a destination, menu items, and an estimated remaining balance based on the neighborhood. The new requirements include photo evidence, failing submissions with AI-edited photos or photos that do not meet mission conditions, time limits, verifying that different participants can complete the same route, cash prizes, and prompt sales. The supporting details are in the [Review of the Provided Screens](FIELD-QUEST-REVIEW-20261202.en.md) and [Prospective Customer Requirements](CUSTOMER-REQUIREMENTS-20261202.en.md).

This draft proposes a brand and a scope for product development. A travel package could bundle a designated area with missions. A game integration could add missions to an existing game or event. A prompt product could sell a month's worth of mission instructions and rules for progressing through them. All three options can use the same test route. The first trial checks whether participants can complete the route using the guide alone. The results will inform which option gets development and operating funds.

## First Prototype Flow

1. **Assign.** The operator registers missions in one region they have already walked through. For each mission, they specify the location, action, completion criteria, what the photo must show, the time limit, and an alternative if the original task cannot be completed. We propose 2~3 distinct missions for the first route, each verifiable from a photo.
2. **Start.** The timer starts when the participant accepts the mission. The screen shows the mission requirements, remaining time, an example photo, and a map link.
3. **Submit.** The participant sends a photo taken on site. The web prototype requests camera permission, captures the photo directly, and records when the server finishes receiving it. Browser camera access requires a secure connection and permission. Test permission denial, reopening the camera, and connection loss on the target phones. [W3C Media Capture and Streams](https://www.w3.org/TR/mediacapture-streams/#dom-mediadevices-getusermedia)
4. **Review.** The operator checks the photo against the registered completion criteria and records the result and reason. The participant sees the result and receives the next mission according to the progression rules.

For example, if a mission asks participants to find a public information sign, a photo showing the entire sign and its lettering can establish completion. A single photo can hardly establish whether someone actually walked for 20 minutes or what they discussed with a local resident. The first route therefore uses actions whose completion criteria can be verified from a photo.

## Photo, Deadline, and Duplicate Checks

| Condition | Handling in the First Trial |
| --- | --- |
| Valid photo submitted by the deadline that meets all completion criteria | Passes after operator review. |
| The photo is confirmed to have been edited with AI, or it does not match the specified location, action, or subject | Fails with the reason recorded. The trial rules explicitly address AI-generated photos and resubmission of old photos and handle them separately. |
| The photo is blurry or possible tampering is uncertain | Mark as needing review. Allow a retake before the deadline. After the deadline, review only photos received on time. |
| No completed submission is recorded by the deadline | Fails due to timeout. The server sets the issuance time and deadline. It accepts the submission if it receives the photo and records submission confirmation at or before the deadline. The operator can review it after the deadline. |
| The same participant receives a mission they already completed on this route | Exclude it from assignment. Treat the same action with different wording as the same predefined type. When all eligible missions have been used, tell the participant that the route is complete or direct them to another mission the operator registered. |
| Another participant completes the same verified route | Assign a separate attempt with its own start time and photo record. Use the same version of the conditions as the existing route. |

Direct capture and photo requirements specific to each attempt strengthen the evidence. Where needed, include a sign visible only on site or photo requirements specific to the current round. AI detection and provenance information can flag submissions for further review. Provenance records can be incomplete and do not establish whether the scene in the photo proves mission completion. For suspicious submissions, the operator reviews the photo against the mission requirements and makes the decision. [C2PA Provenance Explainer](https://spec.c2pa.org/specifications/specifications/2.4/explainer/Explainer.html)

Duplicate prevention uses each participant's history within the same program. The system does not issue the same mission again even if the round, wording, or result changes. Resending the same photo and request retrieves the same receipt. [PRD](../PRD.en.md#first-trial-scope)

## Field Validation and Local Web Trial

| Stage | Deliverables and How to Reduce Costs | Criteria for Moving to the Next Stage |
| --- | --- | --- |
| Manual field trial | Mission cards, prompts, and a scoring sheet for one route. In an existing messaging app, set the deadline using the timestamp of the participant's reply indicating they have started, then compare it with the time the photo arrived. The operator reviews the photos. Provide instructions the operator has reviewed. Record travel and venue operating costs and the time spent on manual review. | The person who described the route completes it first, and at least 1 other participant completes it using only the same guide. Reproducibility remains unverified until a participant is recruited. |
| Local mobile web prototype | Test the mission generation script, mission cards and map links, timer, photo submissions, operator review, and virtual rewards. Use approved mission candidates and server rules to check mission variety. | Use synthetic data to test issuance, duplicate prevention, and what happens when the candidate pool runs out. On phones, check successful submissions, cases at the boundary between acceptance and failure, and how the route feels to complete. |
| First deployment | Use Vercel and Neon to verify invite links, external authentication, private photo storage, and actual operating costs. | Monitor external access, processing delays, recovery, and costs. Base any later move to GCP on observed bottlenecks. [Infrastructure and Migration Canonical Spec](../INFRASTRUCTURE-MIGRATION-CANON.en.md) |

We will evaluate three ways to cover AI token usage for users: **running prompts in their own AI accounts**, **using a supported integration that draws on their subscription usage**, and **making separate API calls**. The manual trial can use the first option. OpenAI's subscription usage integration has app support and eligibility requirements, and its app registration options have a defined scope. The cost estimate therefore does not assume that LocationQuest can use it. If we choose API integration, we will measure costs using an operating account and actual call volumes, and manage keys on the server. To meet the requirement of no upfront investment, the trial excludes entering personal API keys in the app. [Subscription Usage Integration](https://learn.chatgpt.com/docs/sign-in-with-chatgpt) · [Developer Integration Scope](https://developers.openai.com/cookbook/articles/sign-in-with-chatgpt) · [API Key Management](https://developers.openai.com/api/docs/guides/api-keys) · [API Pricing](https://developers.openai.com/api/docs/pricing)

This review did not confirm that the product will adopt real-time GPS tracking, automated photo evaluation, real-time place search, or automated budget management. The [PRD](../PRD.en.md#first-trial-scope) sets the scope of the web trial and the build and adoption criteria for 2D and 3D. We will define the scope of the one-month prompt product and the travel package after reviewing the trial data. A separate operational stage will determine the funding, success criteria, who pays out the cash prizes, and how to handle appeals. The first trial can test the flow through the review decision without awarding cash prizes.

## Results to record in the field

- **Feasibility.** Record whether the speaker and another participant understood the same conditions and completed the task in the field. For each person, record how long it took, where they got stuck, and how many times the guide needed clarification.
- **Consistency of review decisions.** Compare how each case is handled: valid submissions, submissions showing a different location or subject, test photos known to have been edited, blurry photos, submissions just before and just after the deadline, and resubmissions. Record the operator’s reasons for each decision and the number of retakes.
- **Progress and cost.** Check whether each person receives a given mission only once and whether another person can start the same course. Record the number of AI calls and photos, review time, and actual spending per participant to estimate how many participants the operation can support.

On 2026-12-02, we reviewed the game plan and analyzed the existing screens. See the [follow-up record](../AUDIT-FOLLOWUP.en.md) for the subsequent local web app run and the remaining field and operational checks.

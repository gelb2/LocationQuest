# Implementation Review for Real-World Missions

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/FIELD-QUEST-REVIEW-20261202.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-02 Record of Supplied Footage and Review of Implementation Approaches · [PRD](../PRD.en.md)

The footage shows a user completing real-world missions and reporting the results to an AI. The current product issues missions using approved server-side rules, accepts photo submissions, and has operators review them. The [PRD](../PRD.en.md#first-trial-scope) governs which presentation elements to adopt and what photo requirements and time limits apply.

## Flow Observed in the Materials

| Material | What the Screen Shows |
| --- | --- |
| Video 01 · 00:00~00:20 | The user enters a request to start in Gwangju, Gyeonggi-do, and raise the difficulty. The AI response shows Day 2, a budget of 25,000원, and 5 main missions. |
| Video 01 · 00:24~00:50 | The screen shows a map, a wheel for surprise missions, and copy for the video intro and thumbnail. The AI tells the user to complete the missions one at a time and report the results. |
| Video 02 · 00:00~00:12 | While looking over the same screen again, the user types a reply saying they have yet to eat breakfast. |
| Video 03 · 00:00~00:18 | Cards show 0원 spent and a remaining balance of 25,000원. The AI asks whether the user is near Gyeonggi Gwangju Station or in downtown Gyeongan-dong. The user enters their neighborhood and sends the reply. |
| Video 03 · 00:18~00:36 | The AI suggests Gyeongan Market and a shop. The screen shows a menu total of 4,800원, an estimated balance of 20,200원 and 80.8%, a map, and an extra mission. The response says the prices come from an older menu and tells the user to check them in person. |
| Screenshot | The titles and requirements for missions 2~5 are readable. |

The main missions are to pick a food the user rarely eats at the market for 5,000원 or less, walk around Cheongseok Park for 20 minutes and take 3 photos, ask a local for a restaurant recommendation, find an item costing 3,000원 or less and send a photo, and sing a song chosen by the AI. The materials also require the user to ask for consent before photographing other people.

The screen showed the map and the wheel. The supplied footage leaves the following unverified: the result of a wheel spin, GPS-based arrival detection, photo submission, actual payment and spending records, new instructions after mission completion, and progression to the next day. The shop and menu prices are recorded as suggestions made in the conversation at the time of recording.

## Comparison of Implementation Approaches

| Approach | Where It Applies to These Materials | What to Draw from GameDev and What Still Needs Work |
| --- | --- | --- |
| 2D mobile web | Mission cards, current mission, location map, budget, result logs, and surprise mission wheel | Use HeavyMach 2's mission state and persistence as references, along with the mobile web checks for input, saving, and resuming in the three restored games. These references inform the screens for candidate locations, maps, photo submissions, and budgets. |
| 2D web with pixel art | Mission icons and off-map screens for avatars, rewards, and the journey | Use the Mach series as a reference for displaying small sprites and checking game dimensions. Use new samples to assess the art style and readability on an actual map. |
| Three.js web 3D | Virtual alley exploration, or cases that call for a 3D journey view or mission effects | Use harbor-scene and Sakura as references for asset loading, scene setup, and camera behavior. Validate map-aligned models, controls, and mobile performance separately. |
| Unity or a native app | Compare these options if 3D movement itself is central or after identifying device requirements that are hard to meet on the web | Use Unity's Blender asset integration and the restored games' native input and app lifecycle checks as references. The current materials provide no basis for adopting the renderers or rules from the existing combat games. |

2D describes how the interface looks. Mobile web describes how users access it. Pixel-art icons and mission effects can appear alongside maps and conversations. Test a single journey on the web, then assess the need for a PWA based on installation and offline requirements.

## What to Compare in the Field Test

Check whether two participants can find the entrance to the same route in one region of Gwangju. The first video shows location selection, budget, actual spending, and remaining balance as actions or information on screen. Use verified location data for prices and opening status. Consult the [PRD](../PRD.en.md#first-trial-scope) and the [Photo Submission Canonical Spec](../TIMED-QUEST-EVIDENCE-CANON.en.md) for the first test's scope for mission issuance, deadlines, taking photos in person, and review.

Have both participants read the mission and accept it individually. Measure preparation time before acceptance separately from the time between acceptance and receipt by the server. Check each case separately: a photo received by the deadline, an attempted submission after the deadline, and a photo received by the deadline that fails the photo requirements. Record when the operator requests a retake and the steps participants take to claim the test reward and view the next mission.

## Materials and Prior Research

- [Supplied Originals and Verification Record](../../evidence/field-quest-media-20261202.json)
- [Previous Comparison of Implementation Approaches](IMPLEMENTATION-OPTIONS-20261202.en.md)
- [Research by Project](PROJECT-REVIEW-20261202.en.md)

# Quest Candidates and Photo Evidence Review

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../research/QUEST-CANDIDATE-AND-PHOTO-REVIEW-20261204.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-04 · Review baseline `dc14ade` · [PRD LQ-02·LQ-03](../PRD.en.md#first-trial-scope)

## Candidate Count and Regional Suitability

We applied the product migrations in order to a disposable PostgreSQL instance. There were 0 places, 0 courses, 0 mission definitions, and 0 slots for course runs. The repository contains no seed data for courses approved for field use. The production database was outside the scope of this check. [Product migrations](../../db/migrations) · [Synthetic course data](../../verification/fixtures/quest-courses.sql)

Loading the synthetic course data creates 2 places, 2 unique missions, 1 action type, 4 course runs, and 5 slots. Both participants used the product's issuance function and received the park sign mission followed by the market sign mission. After ending each mission as failed, both participants sent a third request and received `no_candidate`. Two other runs in the same program excluded missions already issued, and 1 candidate remained in the following season's run. Both synthetic places have `test` as their region and share the same entrance coordinates. These samples cannot validate real-world distances or action diversity. [Issuance function](../../db/migrations/009_quest_offers.sql) · [Course fixtures and duplicate checks](../../verification/check-postgres.py)

| Regional Candidate | Evidence Reviewed | Checks Required Before Issuance |
| --- | --- | --- |
| Gyeongan Market | The City of Gwangju lists the area around 14 Gyeongan-ro 25beon-gil as a traditional market. [Gwangju market guide](https://sil.gjcity.go.kr/depart/contents.do?mId=0115020000) | Confirm which sign to photograph at which entrance, pedestrian access, operating hours, and the item, price, and validity period for the price-based mission. |
| Cheongseok Park | The City of Gwangju describes the park and walking paths along Gyeongancheon Stream at 38 Pabal-ro. [Gwangju Cheongseok Park guide](https://www.gjcity.go.kr/gjvision/apps/webzine/view/2010) | Confirm the coordinates of the designated entrance and sign, how to frame a legible photo on site, and the route and travel time from the market. |

The current issuance code uses approved course slots, the currently published versions of places and entrances, active items and valid observations, and the program's issuance history. The product has no query for total candidate count or reasons for depletion, no filters for actual walking times or operating hours, and no candidate generation for free exploration. [Quest canonical spec](../QUEST-SYSTEM-CANON.en.md)

For the market food selection in the supplied video, the price tag can verify only the item and its listed price. A single photo can help identify where the Cheongseok Park visit took place, but it cannot verify the 20-minute walk or the requirement to take three photos. The mission to find an item costing 3,000 won or less can be reviewed if the item and its price tag are both visible. A single photo cannot verify the conversation involved in getting a restaurant recommendation from a local resident or the act of singing. Prices shown in the recording are excluded as evidence of current prices or payment. [Field materials](../records/FIELD-QUEST-REVIEW-20261202.en.md)

## What Photos and Location Data Can Verify

| Signal | Observations and Remaining Checks |
| --- | --- |
| Submission time | The system uses the submission time recorded by the database to determine whether the submission met the deadline. This timestamp is separate from the photo's creation time. [Photo submission canonical spec](../TIMED-QUEST-EVIDENCE-CANON.en.md) |
| EXIF | In Chrome 158.0.8127.108, a JPEG with EXIF retained its original bytes in the file-picker test path. Saving the same photo through a canvas or converting it to a review preview stripped the EXIF. A new JPEG from the test camera also lacked EXIF. Rejecting otherwise valid photos solely for missing EXIF would also reject this photo taken directly with the camera. [Synthetic reproduction](../../verification/check-photo-evidence.mjs) · [WHATWG canvas serialization](https://html.spec.whatwg.org/multipage/canvas.html#serializing-bitmaps-to-a-file) · [CIPA Exif](https://www.cipa.jp/e/std/std-sec.html) |
| Device location | The Web API returned the location injected into the test browser along with the reported accuracy of 12m. The product does not collect location yet, so we cannot measure radius checks or spoofing detection rates. First, measure how often legitimate users are classified as outside the radius and how often they retake photos at actual entrances, nearby places, and indoor locations. Use a separate sample with simulated locations to measure detection and pass rates. [W3C Geolocation](https://www.w3.org/TR/geolocation/) |
| Same original file | Matching original-file hashes give reviewers a reason to check for reuse. Two synthetic JPEGs that differed only in EXIF decoded to the same pixels and had different SHA-256 hashes. Recompression, photographing a screen, and image compositing change the hash. A matching hash alone cannot establish when the photo was taken or how it was created or edited. [Synthetic reproduction](../../verification/check-photo-evidence.mjs) |
| AI generation, editing, and provenance | Operators compare the photo content with the location and action requirements of the mission at the time. There is currently no automated detector or labeled photo set for evaluation. When testing a model, measure separately how often it falsely flags legitimate photos from actual missions and how often it misses generated or edited photos. Provenance signatures provide additional evidence by verifying the link between a signed record and the file. [NIST AI 100-4](https://www.nist.gov/publications/reducing-risks-posed-synthetic-content-overview-technical-approaches-digital-content) · [C2PA explainer](https://spec.c2pa.org/specifications/specifications/2.4/explainer/Explainer.html) |

We did not collect field or physical-device samples, so we did not calculate real-world error rates for location checks or AI detection. [Photo and metadata review](PHOTO-EVIDENCE-REVIEW-20261203.en.md)

## Review Screen Fix

Before the fix, the operator review screen showed no indicator on the second submission even after two files with the same hash were submitted and both checks finished. The screen now flags a photo when an earlier photo in the same program passed inspection and has the same original SHA-256 hash. The response that feeds the screen omits the hash and the earlier submission's ID. Submission handling, review decisions, and reward rules continue to use the existing code. [Operator review query](../../src/features/review-evidence/server/review-submission.ts)

In the synthetic submission retest, the indicator appeared when we submitted a file with the same original hash for the second mission in the same program. It stayed hidden for the first submission in the program, a file with a different hash, a matching hash in another program, and a matching earlier file that failed inspection. Unauthenticated requests could not open the review details. The Chrome and PostgreSQL integration check also verified on-time submission, review, reward, progression to the next mission, and candidate depletion after two issuances. [Regression check](../../verification/check-web.py)

## LLM Use

SQL and server code select candidates and check for duplicates and deadlines. Photo processing uses file checks and operator review. The local integration check runs this flow with external connections blocked for both the app and the photo job runner. Increasing the candidate count requires approving places, actions, and photo requirements and adding them to the issuance data. Future uses for an LLM could include drafting copy for operator review or suggesting what text appears in a photo. The product currently has no workflow for registering customer keys and managing call volume. [Issuance server](../../src/features/start-quest/server/quest-offer.ts) · [Photo job runner](../../scripts/process-evidence-jobs.mjs) · [Integration check](../../verification/check-web.py)

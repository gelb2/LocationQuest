# Seoul landmark rules

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · Current rules: [명소 명단과 참고자료](../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료) · [한국어 원문](../../records/SEOUL-LANDMARK-RULES-20261219.md) · [LQM analysis](LQM-ANALYSIS-20261219.en.md) · [Technical review of the Reddit comments](REDDIT-REVIEW-20261216.en.md)

**When Seoul is rebuilt, landmarks and major buildings must not turn into generated buildings: each landmark gets a status record on the server, and the screen draws the best version made so far.** The rules below are not implemented yet.

## 1. Where it broke in December

As of `origin/main` on 2026-12-19.

| What happened | Basis |
| --- | --- |
| When the landmark model module (`seoul-landmarks.js`) fails to load, the model-failure handling marks the tile as failed only in Namsan and Jongno. In Gangnam, Hongdae, Samseong and Dongdaemun it logs a console error and draws generic buildings. An exception thrown in a tile step goes to the same handling | [`tile-world.js:382-387`](../../game-map/src/world-real/tile-world.js#L382), [`272-275`](../../game-map/src/world-real/tile-world.js#L272), [`884-886`](../../game-map/src/world-real/tile-world.js#L884) |
| A shared model per facility kind stands in for the real building. The Seoul Museum of History has data for a 94 m × 133 m outline and a height of 14.85 m, but a small museum house was put there | [`civic.js:17-25`](../../game-map/src/world-real/civic.js#L17) |
| Place pictures were at 0 in Jongno, Gangnam, Hongdae and Samseong, and it was still deployed | — |
| The builder judged the pass itself | — |
| Six regions (Namsan, Jongno, Dongdaemun, Gangnam, Hongdae, Samseong) ran at the same time | — |

## 2. Rules

1. **The landmark list comes first.** Build it from the evidence table of 253 landmarks across the 40 Seoul districts ([`HANDOFF-CODEX-20261213.en.md`](HANDOFF-CODEX-20261213.en.md)) and from the material the user gave. For each one, record the material received (photos, outline, height, floors) and its status. Only the user decides to remove a landmark from the list.
2. **A building on the list is drawn with a dedicated model.** If no dedicated model exists yet or it fails to load, the screen draws the best version made so far. Deployment is not blocked and the screen carries no "unfinished" or "estimated" mark. What was actually drawn is recorded on the server instead (section 4).
3. **A completion decision needs a picture with the real photo and our screen side by side from the same direction.** The person who built it and the person who judges it are different.
4. **If supplied material was not used, record the reason.** A landmark with an empty reason is not complete.
5. **Do not start the next region before the current one is finished.**
6. **The remaining ordinary buildings are still generated automatically from real data.** The automation in section 5 decides and verifies the look.

## 3. Finding reference material

For each landmark, first write down the faces it needs: front, left and right sides, back, roof, entrance and distinctive parts. Whether material is short is judged by which face is empty.

If a face is empty, look in this order.

1. Material the user gave
2. Building register, GIS outline and height
3. Photos and drawings on the official sites of the Korea Heritage Service, the Seoul city government and the facility
4. Drawings and elevations from design offices and architecture media
5. Public photos such as Wikimedia Commons
6. Street photos and aerial photos
7. Frames from drone and site-visit video

If a Korean name returns nothing, search again with the English name, an old name, the address or the architect's name. Record each find per face with its address and date. Photos from before a renovation are checked against recent photos and set aside.

Do not stop, and do not swap in a generic building, because one place had nothing. Only after a record showing all seven steps were searched may a face be written as "no material". Then only the empty face is built to fit the outline and height, and that face is recorded as estimated. The other faces are built as the real thing. A face with no material stays on a list to search again, and the next job searches it again in the order above.

## 4. Server record

Each landmark has a status on the server (the operations DB), viewed on the operations admin screen.

- Whether it is a dedicated model or generated
- The reference material used and the source of each face
- Faces that still have no material
- User material that was not used, and why
- The picture placed beside the real photo
- Time of the last update

Whether it is a dedicated model or generated is not written by the person who worked on it. When the map is built, the model number that was actually used is read and recorded automatically. A case where the model failed to load and a generic building was drawn is recorded there too.

At the top of the operations admin screen, show "landmarks left as generated" and "landmarks with an empty face".

## 5. Building automation and the editor

By the user's decision (2026-12-19), buildings are made by automation that does not wait for a person. One command takes every building of a region through checking against official data, falling back where a value is missing, deciding the look, building, verifying, correcting, publishing to the map and recording. A building that gets stuck is sent to the back of the queue with its reason, and the next one starts.

- All source data already received (V-World buildings, the building register, NGII digital maps, Seoul Open Data, OSM, landmark photos and evidence tables) is registered. Each source records how much was actually read and how many values were adopted. A source that is not used carries a reason.
- Walls, windows, doors and roofs are decided from use, structure, year built, storeys and height. Landmarks are compared with real photos, and someone other than the maker judges them.
- The editor in the operations screens picks and saves the same settings on screen. The automation runs to the end without it.
- Only landmarks that the settings cannot match get a model of their own.

The detailed design comes in a separate document.

## 6. Order at the start

1. Build the building automation, the editor and the server records first.
2. Run one region to the end with a single command.
3. Run the remaining regions with the same command.

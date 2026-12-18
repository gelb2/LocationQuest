# PR received from Reddit: the LQM viewer

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/LQM-VIEWER-20261218.md)

The day after LocationQuest was posted on Reddit, fifteenmania (Magpie Labs) published a separate viewer built from this repository's Seoul map. It is an independent GitLab project, not a merge request to this repository.

| Item | Details |
| --- | --- |
| Repository | [https://gitlab.com/magpielabs-group/lqm-viewer](https://gitlab.com/magpielabs-group/lqm-viewer) (MIT, 61 commits, 2026-12-17 15:23 to 12-18 04:41) |
| Live | [lqm.magpielabs.co.kr](https://lqm.magpielabs.co.kr/) |
| Input | The 156 Seoul map tiles built by this repository and the landmark models in the game |
| Credit | Its README names LocationQuest under [data sources](https://gitlab.com/magpielabs-group/lqm-viewer/-/blob/8fb2bf02c278ba9dc8ea2ebd9fbceeb3dc0a6f53/README.md) |

<img src="../../records/lqm-viewer-20261218/live.jpg" alt="Namsan, N Seoul Tower and the surrounding city in the LQM viewer" width="860">

Captured from the live site on 2026-12-18. The 156 Seoul tiles join without seams on one screen, and terrain and waterways continue to the horizon.

## What it changed

From its README and commit history. Performance has not been measured yet.

| Item | LocationQuest | LQM viewer |
| --- | --- | --- |
| Rendering | Three.js | Drops Three.js for WebGPU, with a WebGL2 fallback |
| Map files | Downloads JSON per tile and builds meshes in the browser | Bakes meshes at build time into one pack file and fetches only the needed parts with HTTP Range requests |
| Tile management | Opens one region at a time | Keeps tiles on screen and in a margin around it resident, evicting the least recently used (up to 190) |
| Distant scenery | Empty or synthetic ridges outside the regions | Fills 66 × 70 km with public elevation data and OpenStreetMap water and land cover |
| Facades | Drawn in the browser | Ports our facade patterns and color rules into baked textures; a shader places the windows |
| Bridges | Overpasses drawn on the ground | A commit makes bridges land on the streets they lead to |
| Landmarks | Generated in the game | A [patch](https://gitlab.com/magpielabs-group/lqm-viewer/-/blob/8fb2bf02c278ba9dc8ea2ebd9fbceeb3dc0a6f53/tools/landmarks/game.patch) exports the meshes from our game |
| Lighting | Times of day | Time-lapse bar, lit windows at night, baked ambient occlusion |

## Can it be brought to GitHub?

- GitHub's Fork button works only on GitHub repositories. A GitLab repository can be moved by creating a new GitHub repository and pushing a `git clone --mirror` into it, or with GitHub's Import repository. Commit history and authors are kept.
- The MIT license allows copying and changes. Keep the LICENSE file and the copyright notice (© 2026 fifteenmania).
- The repository holds code only. The map pack (`seoul.<hash>.lqm`) and the distant scenery file come from the author's R2 storage and are not in the repository. A copy has to bake them from our tiles.
- Deployed as is, it would load the map files from the author's address (lqm-maps.magpielabs.co.kr), and that traffic is billed to the author. Switch it to our own R2.

## Analysis plan

1. **Read the code.** Read the pack format ([make_lqm.py](https://gitlab.com/magpielabs-group/lqm-viewer/-/blob/8fb2bf02c278ba9dc8ea2ebd9fbceeb3dc0a6f53/make_lqm.py), [pack.js](https://gitlab.com/magpielabs-group/lqm-viewer/-/blob/8fb2bf02c278ba9dc8ea2ebd9fbceeb3dc0a6f53/pack.js)), the tile residency rules ([state.js](https://gitlab.com/magpielabs-group/lqm-viewer/-/blob/8fb2bf02c278ba9dc8ea2ebd9fbceeb3dc0a6f53/state.js)) and the renderer ([viewer.js](https://gitlab.com/magpielabs-group/lqm-viewer/-/blob/8fb2bf02c278ba9dc8ea2ebd9fbceeb3dc0a6f53/viewer.js), [backend.js](https://gitlab.com/magpielabs-group/lqm-viewer/-/blob/8fb2bf02c278ba9dc8ea2ebd9fbceeb3dc0a6f53/backend.js)), and tabulate what was taken from our map code and how it changed.
2. **Reproduce the build.** Run `make_lqm.py` and `make_basemap.py` on `game-map/public/cities/seoul/tiles` on this Mac (158 files) and check that the same pack comes out. Only the first download of distant scenery data needs the network.
3. **Compare the same views.** Capture Namsan, Gwanghwamun and one more Seoul region from the same angle in our live map and in the LQM viewer, side by side.
4. **Measure.** On the same device, measure the bytes and time to the first view, the frame rate at phone size and GPU memory. On 2026-12-18 the desktop first view was about 30 MB by response headers.
5. **Decide what to adopt.** First candidates: the baked mesh pack with Range loading, the distant scenery, and bridges that land on streets. Compare overpasses together with the FableFlight calculation in the [technical review](REDDIT-REVIEW-20261216.en.md).

Steps 1 to 4 only read and measure, so they do not change the LocationQuest repository. Only what is chosen in step 5 moves into a branch.

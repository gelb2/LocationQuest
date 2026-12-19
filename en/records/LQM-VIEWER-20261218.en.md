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

From its README and commit history. Performance figures are in the [LQM viewer optimization analysis](LQM-ANALYSIS-20261219.en.md).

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

## Plan for moving it to GitHub

Decided by the user on 2026-12-18: move lqm-viewer with all its commits into an independent GitHub repository, and always name the source in its README.

1. **Repository.** Create `gelb2/lqm-viewer` as a new public repository on GitHub. It is independent, with no fork relationship.
2. **History.** Fetch with `git clone --mirror https://gitlab.com/magpielabs-group/lqm-viewer.git` and `git push --mirror` to the new repository. The 61 commits, their authors and times stay unchanged. After the move, check that the last commit hash matches on GitLab and GitHub.
3. **Top of the README.** Add one commit on top that puts the paragraph below, in Korean and English, above the original README. Keep LICENSE and the copyright notice (© 2026 fifteenmania).

   > 출처: [magpielabs-group/lqm-viewer](https://gitlab.com/magpielabs-group/lqm-viewer) (fifteenmania, Magpie Labs, MIT)
   >
   > 이 레포는 reddit의 누군가가 최적화를 한 버전이다. 오리지날 소스코드의 변경은 그쪽으로 가서 보는 것을 권장한다. 나는 추가 최적화를 위해 그대로 가져왔다.

   > Source: [magpielabs-group/lqm-viewer](https://gitlab.com/magpielabs-group/lqm-viewer) (fifteenmania, Magpie Labs, MIT)
   >
   > This repository is a version optimized by someone on Reddit. For changes to the original source code, please see that repository. I brought it over as is for further optimization.

4. **Map address.** The original code loads map files from the author's R2 address. Switching it to our R2 is not part of the commit in step 3; it is committed separately in the next analysis step.
5. **Link.** Add the new repository's link to the "PR received from Reddit" section of the LocationQuest README.

### Result of the move (2026-12-19)

[gelb2/lqm-viewer](https://github.com/gelb2/lqm-viewer) was created as a public repository and the 87 commits of `master` were moved unchanged. Right after the move the last commit was `4a44bf3f` on both GitLab and GitHub. One commit, `d51198b5`, adds the source paragraph at the top of the README. Its first line reads "The original is on GitLab, and this user optimized my project." The map file addresses are still the original ones, so the copy has not been deployed.

## Analysis plan

The results are in the [LQM viewer optimization analysis](LQM-ANALYSIS-20261219.en.md).

1. **Read the code.** Read the pack format ([make_lqm.py](https://gitlab.com/magpielabs-group/lqm-viewer/-/blob/8fb2bf02c278ba9dc8ea2ebd9fbceeb3dc0a6f53/make_lqm.py), [pack.js](https://gitlab.com/magpielabs-group/lqm-viewer/-/blob/8fb2bf02c278ba9dc8ea2ebd9fbceeb3dc0a6f53/pack.js)), the tile residency rules ([state.js](https://gitlab.com/magpielabs-group/lqm-viewer/-/blob/8fb2bf02c278ba9dc8ea2ebd9fbceeb3dc0a6f53/state.js)) and the renderer ([viewer.js](https://gitlab.com/magpielabs-group/lqm-viewer/-/blob/8fb2bf02c278ba9dc8ea2ebd9fbceeb3dc0a6f53/viewer.js), [backend.js](https://gitlab.com/magpielabs-group/lqm-viewer/-/blob/8fb2bf02c278ba9dc8ea2ebd9fbceeb3dc0a6f53/backend.js)), and tabulate what was taken from our map code and how it changed.
2. **Reproduce the build.** Run `make_lqm.py` and `make_basemap.py` on `game-map/public/cities/seoul/tiles` on this Mac (158 files) and check that the same pack comes out. Only the first download of distant scenery data needs the network.
3. **Compare the same views.** Capture Namsan, Gwanghwamun and one more Seoul region from the same angle in our live map and in the LQM viewer, side by side.
4. **Measure.** On the same device, measure the bytes and time to the first view, the frame rate at phone size and GPU memory. On 2026-12-18 the desktop first view was about 30 MB by response headers.
5. **Decide what to adopt.** First candidates: the baked mesh pack with Range loading, the distant scenery, and bridges that land on streets. Compare overpasses together with the FableFlight calculation in the [technical review](REDDIT-REVIEW-20261216.en.md).

Steps 1 to 4 only read and measure, so they do not change the LocationQuest repository. Only what is chosen in step 5 moves into a branch.

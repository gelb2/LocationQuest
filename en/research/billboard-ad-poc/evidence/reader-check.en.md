# 3D Billboard Test Guide Reader Check

[안내](../../../../CANONICAL.md#문서-등급) · [PRD](../../../../PRD.md) · English translation · [한국어 원문](../../../../research/billboard-ad-poc/evidence/reader-check.md)

[Record](../../../CANONICAL.en.md#document-tiers) · 2026-12-10 · [LocationQuest PRD](../../../PRD.en.md) · [Test Guide](../README.en.md)

A reader acting as a developer read only the README and answered all 6 questions correctly.

| Question | Reader’s answer and expected result | Location in the guide |
| --- | --- | --- |
| What environment does the test run in? | Node.js, `three`, `playwright-core`, and an installed copy of Chrome. The automated test uses headless Chrome. | Setup |
| How do I start the automated test? | Run `node research/billboard-ad-poc/measure.mjs /tmp/locationquest-billboard` from the repository root. | Run step 1 |
| Where do I find the results and errors? | Read `results.json`, `processes.json`, and the 5 PNG files in the specified directory. Measurements and errors are saved even if the test fails. | Run step 2 |
| Who receives requests to the external tracking URL? | The local recorder receives them in its place. | Run step 2 |
| How do I clean up the processes and the link? | Check that `shutdown.remaining` is empty to confirm the processes have stopped. Remove the temporary link with `unlink node_modules`. | Run step 3 |
| How do I open the test page manually? | Run `server.mjs` and open the printed `page` URL. Press Ctrl-C in the same terminal to stop the server. | Manual instructions in the Run section |

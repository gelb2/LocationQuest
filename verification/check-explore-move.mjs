// 정본: [메모리와 끊김](../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// node verification/check-explore-move.mjs <로컬 주소> <기록 폴더> <chrome|webkit> <phone|desktop> [구역,…] [가까운 거리 m]
// 첫 화면에서 탐색으로 들어가 동네 단추로 다섯 곳을 차례로 옮긴다. 20초 안에 조각이 다 서지 않거나, 숨은 묶음이나 가까운 먼 상자 건물이 남거나, 450~800m에 땅과 건물을 그리지 않은 자리가 있으면 실패한다.
// 장소 판의 목록을 끝까지 밀었을 때 닫기 단추가 판 밖으로 나가도 실패한다.
// 가까운 거리는 보는 곳에서 700m다. 탐색에서 위에서 볼 때는 모든 기기가 820m 안의 조각을 연다.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { bareGround, enterExplore, openPage, pickPlace, places } from './explore-page.mjs';
import { takeSlot } from '../game-map/tools/capture-slot.mjs';

const [origin, out, engine, shape, pick = Object.keys(places).join(), near = 700] = process.argv.slice(2), ids = pick.split(',');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname));
assert.ok(out && ['chrome', 'webkit'].includes(engine) && ['phone', 'desktop'].includes(shape) && ids.every(id => places[id]) && Number(near) > 0);
const report = { engine, shape, near: Number(near), errors: [], places: {}, missedTaps: 0, close: [], passed: false };
await mkdir(out, { recursive: true });
await takeSlot(console.log);
let browser, page;
try {
  const opened = await openPage({ engine, shape, report });
  ({ browser, page } = opened);
  const { press } = opened;
  const look = () => page.evaluate(near => {
    const view = window.__view(), [x, , z] = view.target;
    let hidden = 0, boxes = 0;
    window.__scene.traverse(object => {
      // 멀어서 끈 차는 숨은 조각이 아니다.
      const { held } = object.userData;
      if (held?.size && !(held.size === 1 && held.has('far'))) hidden++;
      if (object.name !== 'Far buildings' || !object.visible) return;
      const at = object.geometry.attributes.farBox.array;
      for (let i = 0; i < object.geometry.instanceCount; i++) if (Math.hypot(at[i * 4] - x, at[i * 4 + 1] - z) < near) boxes++;
    });
    return { name: document.querySelector('.place-name').textContent, target: [Math.round(x), Math.round(z)], tiles: view.tiles, built: view.built, hidden, boxes };
  }, Number(near));
  await enterExplore(opened, origin, '&debug&seed=2');
  let last = (await look()).target;
  for (const id of ids) {
    const [, title] = places[id];
    await pickPlace(opened, id, report);
    const from = Date.now();
    let seen, ready;
    do {
      await page.waitForTimeout(500);
      seen = await look();
      // 앞 동네의 조각을 새 동네의 결과로 읽지 않게 보는 곳이 옮겨 간 뒤부터 센다.
      ready = Math.hypot(seen.target[0] - last[0], seen.target[1] - last[1]) > 700 && seen.name === title && seen.built > 0 && seen.built === seen.tiles && !seen.hidden && !seen.boxes;
    } while (!ready && Date.now() - from < 20000);
    last = seen.target;
    report.places[id] = { ...seen, ready, bare: await page.evaluate(bareGround), seconds: +((Date.now() - from) / 1000).toFixed(1) };
    await page.screenshot({ path: join(out, `${engine}-${shape}-${id}.jpg`), type: 'jpeg', quality: 84 });
  }
  assert.deepEqual(Object.entries(report.places).filter(([, place]) => !place.ready).map(([id]) => places[id][1]), [], '옮긴 동네에 숨은 조각이나 먼 상자 건물이 남았다');
  assert.deepEqual(Object.entries(report.places).filter(([, place]) => place.bare.length).map(([id, place]) => [places[id][1], place.bare]), [], '보는 곳에서 450~800m에 땅과 건물이 없는 자리가 있다');
  assert.ok(report.close.length && report.close.every(({ inside }) => inside), '목록을 밀면 닫기 단추가 판 밖으로 나간다');
  assert.deepEqual(report.errors, []);
  report.passed = true;
} catch (error) {
  report.failure = String(error);
  report.screen = await page?.evaluate(() => document.body.innerText.slice(0, 300)).catch(() => null);
  throw error;
} finally {
  await browser?.close();
  await writeFile(join(out, `${engine}-${shape}-explore-move.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ engine, shape, passed: report.passed, failure: report.failure?.slice(0, 300), places: report.places, missedTaps: report.missedTaps, close: report.close, errors: report.errors.slice(0, 4), screen: report.screen }));
}

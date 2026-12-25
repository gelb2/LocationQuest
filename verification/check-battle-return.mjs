// 정본: [메모리와 끊김](../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// node verification/check-battle-return.mjs <로컬 주소> <기록 폴더> <chrome|webkit> <phone|desktop>
// 첫 화면 → 탐색 → 홍대로 옮김 → 전투 9초 → 탐색. 다음 가운데 하나면 실패한다.
// 1. 홍대 탐색에서 도로의 차가 서 있다(전투를 준비만 한 탐색과 전투에서 나온 탐색).
// 2. 전투에서 나온 탐색에 적·탄·나는 파편이 투입 전보다 많이 남아 있다. 멈춘 잔해는 정본대로 남으므로 세기만 한다.
// 3. 탐색에서 느린 프레임 때문에 낮춘 계단 다듬기 표본과 그림자 크기로 전투를 한다. 느린 프레임은 이 검사가 만든다.
// 4. 동네 단추를 누른 뒤 투입한 전차의 재질이 선으로 바뀐다.
// 5. 땅 가까이에서 보는 탐색에서 450~800m에 땅과 건물을 그리지 않은 자리가 있다. 전투의 빈 자리는 방위와 거리만 적는다.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { bareGround, enterExplore, openPage, pickPlace } from './explore-page.mjs';
import { takeSlot } from '../game-map/tools/capture-slot.mjs';

const [origin, out, engine, shape] = process.argv.slice(2);
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname));
assert.ok(out && ['chrome', 'webkit'].includes(engine) && ['phone', 'desktop'].includes(shape));
const report = { engine, shape, errors: [], cars: {}, left: {}, picture: {}, bare: {}, missedTaps: 0, close: [], passed: false };
await mkdir(out, { recursive: true });
await takeSlot(console.log);
let browser, page;
try {
  const opened = await openPage({ engine, shape, report });
  ({ browser, page } = opened);
  const { press } = opened, shot = name => page.screenshot({ path: join(out, `${engine}-${shape}-${name}.jpg`), type: 'jpeg', quality: 84 });
  /** 2.5초 사이에 자리가 바뀐 차 묶음과 그대로인 묶음의 수. */
  const cars = () => page.evaluate(async () => {
    const list = [];
    window.__scene.traverseVisible(mesh => { if (mesh.isInstancedMesh && mesh.count && mesh.material.name === 'Moving cars') list.push([mesh, mesh.instanceMatrix.array.slice(0, mesh.count * 16)]); });
    await new Promise(done => setTimeout(done, 2500));
    const moved = list.filter(([mesh, before]) => before.some((value, i) => value !== mesh.instanceMatrix.array[i])).length;
    return { moved, still: list.length - moved };
  });
  /** 보이는 전투 묶음의 인스턴스 수. 탄·파편·적은 `flying`, 멈춘 잔해는 `rubble` 이다. 잔해 묶음만 화면 밖에서 건너뛴다(batch.js). */
  const left = () => page.evaluate(() => {
    const count = { flying: 0, rubble: 0 };
    window.__scene.traverseVisible(mesh => { if (mesh.isInstancedMesh && mesh.name === 'Battle batch') count[mesh.frustumCulled ? 'rubble' : 'flying'] += mesh.count; });
    return count;
  });
  const picture = () => page.evaluate(() => {
    let shadow = 0;
    window.__scene.traverse(light => { if (light.isDirectionalLight && light.castShadow) shadow = Math.max(shadow, light.shadow.mapSize.x); });
    return { samples: window.__battle.world.film.picture.samples, shadow };
  });

  await enterExplore(opened, origin, '&debug&seed=2');
  await page.waitForFunction(() => window.__battle, null, { timeout: 60000 });
  report.picture.first = await picture();
  // 프레임마다 45ms를 붙잡아 느린 기기로 만든다. 36장마다 한 단계씩, 다섯 단계를 낮춘다.
  await page.evaluate(() => new Promise(done => {
    let frames = 0;
    const drag = () => { const until = performance.now() + 45; while (performance.now() < until); if (++frames < 240) requestAnimationFrame(drag); else done(); };
    requestAnimationFrame(drag);
  }));
  report.picture.slowed = await picture();
  await shot('1-탐색');

  // 동네 단추의 이름은 전차 시안의 재질 보기 단추와 같다. 누른 뒤 투입한다.
  await pickPlace(opened, 'hongdae', report);
  await page.waitForTimeout(4000);
  // 달리는 차는 눈에서 330m 안의 조각에만 있다. 여덟 번 확대해 다가간 뒤, 차가 만들어지면 센다.
  await page.evaluate(() => { for (let i = 0; i < 8; i++) document.getElementById('zoom-in').click(); });
  await page.waitForFunction(() => { let found = false; window.__scene.traverseVisible(mesh => { found ||= mesh.isInstancedMesh && mesh.count > 0 && mesh.material.name === 'Moving cars'; }); return found; }, null, { timeout: 30000 }).catch(() => {});
  report.cars.before = await cars();
  report.left.before = await left();
  await shot('1-홍대');
  await press(page.locator('#mode-switch'));
  await page.locator('.argos-operation[open] [data-go]:enabled').waitFor();
  await press(page.locator('.argos-operation[open] [data-go]'));
  await page.waitForFunction(() => document.body.hasAttribute('data-battle') && window.__battle.field.clock > 0 && !document.querySelector('dialog.argos-operation[open]'), null, { timeout: 90000 });
  await page.waitForTimeout(9000);
  report.picture.battle = await picture();
  report.left.battle = await left();
  report.bare.battle = await page.evaluate(bareGround);
  report.wired = await page.evaluate(() => {
    const found = new Set();
    window.__battle.tankRoot.traverse(part => { for (const material of [part.material].flat()) if (material?.wireframe) found.add(material.name || part.name || part.type); });
    return [...found];
  });
  await shot('2-전투');

  // 3초 동안 만지지 않으면 전투 단추가 숨는다. 화면을 한 번 만진 뒤 누른다.
  const { width, height } = page.viewportSize();
  if (shape === 'phone') await page.touchscreen.tap(width / 2, height / 2);
  else await page.mouse.move(width / 2, height / 2, { steps: 4 });
  await page.waitForTimeout(400);
  await press(page.locator('#mode-switch'));
  await press(page.locator('#battle-debrief[open] footer button').last());
  await page.waitForFunction(() => !document.body.hasAttribute('data-battle'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  report.left.after = await left();
  report.cars.after = await cars();
  // 나온 탐색은 전투 카메라의 자리를 이어받아 땅 가까이에서 본다.
  report.bare.ground = await page.evaluate(bareGround);
  report.picture.after = await picture();
  await shot('3-복귀');

  const wrong = [], hold = (kept, message) => { if (!kept) wrong.push(message); };
  for (const when of ['before', 'after']) hold(report.cars[when].moved, `${report.cars[when].still ? '탐색의 차가 서 있다' : '탐색에 달리는 차가 없다'}: ${when}`);
  hold(report.left.battle.flying > report.left.before.flying, '전투에서 센 적과 탄이 없다');
  hold(report.left.after.flying <= report.left.before.flying, '전투의 적·탄·파편이 탐색에 남았다');
  hold(report.picture.slowed.shadow < report.picture.first.shadow, '느린 프레임을 만들었는데 화질이 낮아지지 않았다');
  hold(isDeepStrictEqual(report.picture.battle, report.picture.first), '탐색에서 낮춘 화질로 전투를 했다');
  hold(!report.wired.length, '전차의 재질이 선으로 바뀌었다');
  hold(!report.bare.ground.length, '땅 가까이에서 보는 탐색에서 450~800m에 땅과 건물을 그리지 않은 자리가 있다');
  hold(!report.errors.length, '화면 오류가 났다');
  report.wrong = wrong;
  assert.deepEqual(wrong, []);
  report.passed = true;
} catch (error) {
  report.failure = String(error);
  await page?.screenshot({ path: join(out, `${engine}-${shape}-실패.jpg`), type: 'jpeg', quality: 84 }).catch(() => {});
  throw error;
} finally {
  await browser?.close();
  await writeFile(join(out, `${engine}-${shape}-battle-return.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
}

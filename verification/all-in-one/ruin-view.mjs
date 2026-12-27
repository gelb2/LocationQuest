// 40채를 부순 자리에서 남은 벽이 화면을 가장 많이 채우는 구도를 찾는다. 벽을 켠 그림과 끈 그림에서 달라진 화소를 센다.
// node ruin-view.mjs <쓸 파일.json> <이름=주소> [동네] [채수]   결과의 눈 자리는 ruin-parts.mjs가 EYES로 읽는다.
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { calm, openBattle, openPage, ruin } from './page.mjs';

const sharp = createRequire(new URL('../../package.json', import.meta.url))('sharp');
const [out, run, place = '을지로', count = '40'] = process.argv.slice(2), [side, origin] = run.split('=');
const { browser, page, errors } = await openPage({ free: false, gauge: false, size: [1180, 820, 1] });
const picture = async () => (await sharp(await page.screenshot({ type: 'png' })).resize(236, 164, { fit: 'fill' }).removeAlpha().raw().toBuffer());
try {
  await openBattle(page, origin, place); await calm(page); await page.waitForTimeout(2500);
  const fell = await ruin(page, +count);
  const spots = await page.evaluate(() => {
    const { scene, tankRoot } = window.__battle, walls = new Set(), front = scene.getObjectByName('Ruin walls');
    if (front) walls.add(front);
    for (const b of window.__fell) for (const piece of b.rubbleMesh?.userData.cuts ?? []) if (piece.isMesh) walls.add(piece);
    window.__walls = on => { for (const mesh of walls) { mesh.userData.mask ??= mesh.layers.mask; mesh.layers.mask = on ? mesh.userData.mask : 0; } };
    // 부순 집마다 전차 쪽과 나머지 세 쪽에서 마주 본 눈, 그리고 전차 자리에서 둘러본 열두 방향.
    const t = tankRoot.position, found = [];
    for (const b of window.__fell.slice(0, 14)) for (let k = 0; k < 4; k++) {
      const a = Math.atan2(t.x - b.x, t.z - b.z) + k * Math.PI / 2, far = 17;
      found.push([[b.x + Math.sin(a) * far, b.baseY + 6, b.z + Math.cos(a) * far], [b.x, b.baseY + 3, b.z]]);
    }
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; found.push([[t.x, t.y + 7, t.z], [t.x + Math.sin(a) * 30, t.y + 3, t.z + Math.cos(a) * 30]]); }
    return found;
  });
  const rows = [], differ = (a, b, i) => Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 36;
  for (const eye of spots) {
    await page.evaluate(eye => { window.__walls(true); window.__battle.eye = eye; window.__battle.field.lockDrive(true); }, eye); await page.waitForTimeout(420);
    const on = await picture(); await page.waitForTimeout(120); const again = await picture(); await page.evaluate(() => window.__walls(false)); await page.waitForTimeout(160);
    const off = await picture(); let n = 0, still = 0;
    for (let i = 0; i < on.length; i += 3) { if (differ(on, off, i)) n++; if (differ(on, again, i)) still++; }
    rows.push({ eye, share: n * 3 / on.length, moving: still * 3 / on.length });
  }
  rows.sort((a, b) => (b.share - b.moving) - (a.share - a.moving));
  const best = []; for (const r of rows) if (best.length < 3 && best.every(b => Math.hypot(b.eye[1][0] - r.eye[1][0], b.eye[1][2] - r.eye[1][2]) > 6)) best.push(r); // 서로 다른 집을 보는 셋
  for (const [i, r] of best.entries()) { await page.evaluate(eye => { window.__walls(true); window.__battle.eye = eye; }, r.eye); await page.waitForTimeout(700); await page.screenshot({ path: out.replace(/\.json$/, `-${i + 1}.jpg`), type: 'jpeg', quality: 82 }); console.log(`구도 ${i + 1} 벽이 화면의 ${(100 * r.share).toFixed(0)}% (가만히 둬도 달라지는 화소 ${(100 * r.moving).toFixed(1)}%)`); }
  writeFileSync(out, JSON.stringify({ side, place, fell, errors, best, rows: rows.slice(0, 12) }, null, 1)); console.log(side, '부순 집', fell, '본 구도', rows.length);
} finally { await browser.close(); }
if (errors.length) console.log('오류', errors.slice(0, 3));

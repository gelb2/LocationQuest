// 새 판 하나에서 먼 화소의 짧은 식(farPaint)을 끄고 켜며 잰다. 끈 값을 운영판 칸에 적는다. a b b a로 두 묶음.
// node toggle.mjs <쓸 파일.json> <이름=주소>
import { writeFileSync } from 'node:fs';
import { calm, digest, gauge, look, openBattle, openPage } from './page.mjs';
import { table, weigh } from './pairs.mjs';
const [out, run] = process.argv.slice(2), [, origin] = run.split('='), { browser, page, errors } = await openPage({ size: [912, 420, 3] }), groups = [];
try {
  await openBattle(page, origin, '을지로'); await calm(page); await page.waitForTimeout(2500); await look(page, 185, .95); await page.waitForTimeout(1500);
  for (let g = 0; g < 3; g++) { const group = []; for (const on of [false, true, true, false]) { await page.evaluate(to => { window.__battle.world.lighting.farPaint.to = to; }, on ? 60 : 0); await page.waitForTimeout(500); group.push({ side: on ? '켬' : '끔', errors: [], rows: [{ scene: '탑뷰', ...digest(await gauge(page, 3)) }] }); } groups.push(group); }
} finally { await browser.close(); }
const rows = weigh(groups, '끔', '켬'); writeFileSync(out, JSON.stringify({ errors, rows }, null, 1)); console.log(table(rows, '끔', '켬')); if (errors.length) console.log('오류', errors.slice(0, 3)); process.exit(errors.length || rows.some(r => /느려짐|안 잼/.test(r.verdict)) ? 1 : 0);

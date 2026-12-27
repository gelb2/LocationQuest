// 부순 동네, 주포와 연기, 아주 높은 시점을 하나씩 그리고 겹쳐서 잰다. 빌드 하나에 Chrome 하나.
// node ruin-gun-top.mjs <결과 파일> <이름=주소> [동네] [부술 채수]
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { calm, digest, gauge, look, openBattle, openPage, ruin, ruined } from './page.mjs';

const [out, run, place = '을지로', count = '40'] = process.argv.slice(2), [side, origin] = run.split('=');
const views = [['기본', 34, .36, 0], ['기본', 34, .36, 2.09], ['기본', 34, .36, -2.09], ['탑뷰', 185, .95, 0], ['탑뷰', 185, .95, 2.09]];
const { browser, page, errors } = await openPage(), rows = [], started = Date.now();
mkdirSync(dirname(out), { recursive: true });
try {
  await openBattle(page, origin, place); await calm(page); await page.waitForTimeout(4000);
  for (const town of ['멀쩡', '부숨']) {
    let fell = 0;
    if (town === '부숨') { await look(page, 34, .36); fell = await ruin(page, +count); if (fell < +count) console.log(side, `부순 집 ${fell}/${count}`); }
    for (const gun of [0, 4]) for (const [view, distance, pitch, turn] of views) {
      await look(page, distance, pitch, turn); await page.waitForTimeout(gun ? 1500 : 1300);
      const frames = await gauge(page, gun ? 5 : 1.6, { gun });
      rows.push({ side, town, gun: gun ? '주포' : '고요', view, turn, fell: await ruined(page), ...digest(frames), frames });
      if (turn === 0) await page.screenshot({ path: out.replace(/\.json$/, `-${town}-${gun ? '주포' : '고요'}-${view}.jpg`), type: 'jpeg', quality: 82 });
    }
  }
  const size = await page.evaluate(() => [window.__battle.renderer.domElement.width, window.__battle.renderer.domElement.height]);
  writeFileSync(out, JSON.stringify({ side, place, size, errors, rows }));
  console.log(side, size.join('×'), `${Math.round((Date.now() - started) / 1000)}초`, errors.length ? '오류 ' + errors.slice(0, 2).join(' / ') : '오류 0');
  for (const r of rows) console.log(side, r.town, r.gun, r.view, r.turn, 'GPU', r.gpu?.toFixed(2), 'CPU', r.cpu.toFixed(2), '콜', r.calls, '만', (r.triangles / 1e4).toFixed(0), '장', r.n, '부순', r.fell);
} finally { await browser.close(); }

// 정한 자리를 두 판에서 같은 구도로 찍어 나란히 붙인다(왼쪽 운영판, 오른쪽 새 판). 사람이 직접 열어 본다.
// node looks.mjs <사진 폴더> <운영판 이름=주소> <새 판 이름=주소> <목록.json> [이름…]
// 목록의 한 줄: { name, kind: 'map'|'battle', city?, at: '위도,경도', far, high, turns: [도], lift?, light?, clock?, view?: [[거리, 기울기, 각]], ruin?, fire?, size?: 'desk'|'phone'|'pad' }
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { calm, look, openPage, ruin } from './page.mjs';

const sharp = createRequire(new URL('../../package.json', import.meta.url))('sharp');
const [folder, old, now, list, ...only] = process.argv.slice(2), jobs = JSON.parse(readFileSync(list, 'utf8')).filter(j => !only.length || only.includes(j.name));
const shapes = { desk: [[1600, 900, 1], false], phone: [[912, 420, 2], true], pad: [[1180, 820, 1], true] }, report = [];
mkdirSync(folder, { recursive: true });

async function take(origin, job) {
  const [size, touch] = shapes[job.size ?? 'desk'], { browser, page, errors } = await openPage({ size, touch, free: false, gauge: false }), shots = [];
  page.on('console', m => { if (/WebGL|GL_INVALID/.test(m.text()) || m.type() === 'error' && !/404|Failed to load/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  page.setDefaultTimeout(90_000);
  const snap = async label => shots.push([label, await page.screenshot({ type: 'jpeg', quality: 86 })]);
  try {
    if (job.kind === 'battle') {
      await page.goto(`${origin}/game-map/index.html?city=${job.city ?? 'seoul'}&view=3d&battle=1${job.city === 'gwangju' ? '' : '&region=yongsan'}${job.at ? '&at=' + job.at : ''}&clock=${job.clock ?? '14:00'}&debug&seed=2`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__battle?.game && document.getElementById('boot')?.hidden !== false && window.__battle.field.clock > 1);
      await calm(page); await page.evaluate(() => { const hud = document.getElementById('battle-hud'); if (hud) hud.style.visibility = 'hidden'; });
      if (job.at) await page.evaluate(at => { const B = window.__battle, [lat, lon] = at.split(',').map(Number), [x, z] = B.world.frame.point(lon, lat); B.position({ at: [x, z], yaw: Math.PI }); B.field.lockDrive(true); }, job.at);
      const end = Date.now() + 25_000; while (Date.now() < end && !await page.evaluate(() => [...window.__battle.field.tiles.values()].every(t => t.state === 'built'))) await page.waitForTimeout(500);
      await page.waitForTimeout(2500); if (job.ruin) await ruin(page, job.ruin);
      for (const [distance, pitch, turn = 0] of job.view ?? [[34, .36], [185, .95]]) { await look(page, distance, pitch, turn); await page.waitForTimeout(1500); if (job.fire) { await page.evaluate(() => window.__battle.game.fireSalvo()); await page.waitForTimeout(job.fire); } await snap(`${distance}m-${turn}`); }
    } else {
      await page.goto(`${origin}/game-map/index.html?city=${job.city ?? 'seoul'}&view=3d${job.at ? '&at=' + job.at : ''}&debug&measure=1&seed=2&light=${job.light ?? 'day'}`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.querySelector('#scene')?.dataset.mode === '3d' && document.querySelector('#overlay')?.hidden !== false && window.__view && window.__look);
      const settle = async ms => { const end = Date.now() + ms; do await page.waitForTimeout(400); while (Date.now() < end && !await page.evaluate(() => { const v = window.__view(); return v.built === v.tiles && v.built > 0; })); await page.waitForTimeout(1500); };
      await settle(12_000); const home = await page.evaluate(() => window.__view().target);
      for (const turn of job.turns ?? [0]) { const a = turn * Math.PI / 180; await page.evaluate(([x, z, a, d, h, lift]) => window.__look({ close: true, zoom: 1, target: [x, window.__ground(x, z) + lift, z], offset: [Math.sin(a) * d, h, Math.cos(a) * d] }), [home[0], home[2], a, job.far, job.high, job.lift ?? 0]); await settle(6000); await snap(`${turn}도`); }
    }
  } catch (error) { errors.push('멈춤 ' + String(error).slice(0, 200)); } finally { await browser.close(); }
  return { shots, errors };
}
for (const job of jobs) {
  const [a, b] = [await take(old.split('=')[1], job), await take(now.split('=')[1], job)];
  for (const [i, [label, right]] of b.shots.entries()) {
    const left = a.shots[i]?.[1], file = `${job.name}-${label}.jpg`, { width, height } = await sharp(right).metadata(), w = 900, h = Math.round(height * w / width);
    await sharp({ create: { width: w * 2 + 6, height: h, channels: 3, background: '#f0f' } }).composite([...(left ? [{ input: await sharp(left).resize(w, h).toBuffer(), left: 0, top: 0 }] : []), { input: await sharp(right).resize(w, h).toBuffer(), left: w + 6, top: 0 }]).jpeg({ quality: 86 }).toFile(join(folder, file));
    writeFileSync(join(folder, 'new-' + file), right);
  }
  report.push({ name: job.name, shots: b.shots.map(s => s[0]), oldErrors: a.errors, errors: b.errors }); console.log(job.name, b.shots.length + '장', b.errors.length ? '새 판 오류 ' + JSON.stringify(b.errors.slice(0, 2)) : '', a.errors.length ? '운영판 오류 ' + JSON.stringify(a.errors.slice(0, 1)) : '');
  writeFileSync(join(folder, `report-${only[0] ?? 'all'}.json`), JSON.stringify(report, null, 1));
}
process.exit(report.some(r => r.errors.length) ? 1 : 0);

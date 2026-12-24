// 지도 파이프라인 시연 거리(street.html)를 찍는다. vite 개발 서버를 띄우고 끝나면 끈다. 한 번에 브라우저 하나.
//   bash heavy.sh browser node game-map/tools/factory/materials/street-render.mjs <폴더> <건물들 A,B,..> <구도들 close,far,..> <빛 day,dusk,night> [mode]
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { takeSlot } from '../../capture-slot.mjs';

const here = dirname(fileURLToPath(import.meta.url)), gameMap = join(here, '../../..'), root = join(gameMap, '..');
const [out, keys = 'A', views = 'close', lights = 'day', mode = 'legacy'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const port = 5200 + process.pid % 700;
const vite = spawn(join(root, 'node_modules/.bin/vite'), ['--config', join(here, 'vite.demo.config.js'), '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: gameMap, stdio: ['ignore', 'pipe', 'pipe'] });
writeFileSync(join(out, 'vite.pid'), String(vite.pid));
await new Promise((done, fail) => { vite.stdout.on('data', d => /Local:/.test(String(d)) && done()); vite.on('exit', code => fail(new Error('vite 종료 ' + code))); setTimeout(() => fail(new Error('vite 시간 초과')), 60000); });
await takeSlot();
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
let bad = 0;
// T6(설계 7.4): 같은 벽을 빛이 왼쪽/오른쪽일 때 찍어 줄눈 양옆의 밝기 차의 부호가 반대인지 본다. 지도가 읽는 마감 배열 재질(mergedSkinMaterial)로 찍는다.
async function t6(browser, presets) {
  const sharp = (await import('sharp')).default, results = [];
  for (const preset of presets) {
    const shots = {};
    for (const side of ['left', 'right']) {
      const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
      await page.goto(`http://127.0.0.1:${port}/tools/factory/materials/street.html?t6=${preset}&side=${side}&mode=array&view=close&time=day&b=A`);
      await page.waitForFunction(() => window.__ready, null, { timeout: 180000 });
      await page.waitForTimeout(300);
      const png = await page.screenshot({ path: join(out, `t6-${preset}-${side}.png`) });
      shots[side] = await sharp(png).extract({ left: 280, top: 150, width: 400, height: 300 }).greyscale().raw().toBuffer();
      await page.close();
    }
    const w = 400, h = 300, column = buf => { const c = new Float32Array(w); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) c[x] += buf[y * w + x] / h; return c; };
    const L = column(shots.left), R = column(shots.right), avg = L.map((v, i) => (v + R[i]) / 2);
    const local = x => { let s = 0; for (let k = -8; k <= 8; k++) s += avg[x + k] / 17; return s; };
    let aL = 0, aR = 0, n = 0;
    for (let x = 10; x < w - 10; x++) {
      const dev = Math.abs(avg[x] - local(x));
      if (dev > 2.5 && [-4, -3, -2, -1, 1, 2, 3, 4].every(k => Math.abs(avg[x + k] - local(x + k)) <= dev)) { aL += L[x - 3] - L[x + 3]; aR += R[x - 3] - R[x + 3]; n++; }
    }
    aL /= n || 1; aR /= n || 1;
    const ok = n >= 5 && aL * aR < 0 && Math.abs(aL - aR) > 3;
    results.push({ preset, n, aL: +aL.toFixed(1), aR: +aR.toFixed(1), ok });
    console.log('T6', preset, '줄눈', n, '개, 왼쪽 빛', aL.toFixed(1), ', 오른쪽 빛', aR.toFixed(1), ok ? '통과' : '실패');
  }
  return results;
}
// T7(설계 7.4): 6 m 거리에서 창이 없는 벽의 밝기 표준편차가 광주 기준(같은 재료의 지금 팔레트)의 0.7배 이상. 광주 쪽은 같은 장면을 지금 팔레트로 찍는다.
const legacyStyle = { brick: 0, 'long-brick': 0, tile: 1, mosaic: 1, terracotta: 1, stone: 3, 'stone-large': 3, 'stone-rough': 3, glass: 5, 'glass-block': 5, stucco: 4, 'stucco-line': 4, hanok: 4, wood: 4, panel: 8, 'metal-cassette': 8, 'metal-rib': 8, louver: 8, tower: 9, block: 9, concrete: 9 };
async function t7(browser, presets) {
  const sharp = (await import('sharp')).default, presetsJson = JSON.parse((await import('node:fs')).readFileSync(join(here, '../../../src/world-real/factory/presets.json'), 'utf8')), results = [];
  for (const preset of presets) {
    const finish = presetsJson.find(p => p.id === preset)?.finish, style = legacyStyle[finish] ?? 4, std = {};
    for (const m of ['array', 'legacy']) {
      const page = await browser.newPage({ viewport: { width: 960, height: 600 } });
      await page.goto(`http://127.0.0.1:${port}/tools/factory/materials/street.html?t7=${preset}&style=${style}&mode=${m}&view=close&time=day&b=A`);
      await page.waitForFunction(() => window.__ready, null, { timeout: 180000 });
      const info = await page.evaluate(() => window.__ready);
      await page.waitForTimeout(300);
      const png = await page.screenshot({ path: join(out, `t7-${preset}-${m}.png`) }), { x0, x1, y0, y1 } = info.band;
      const left = Math.max(0, Math.round(x0)), top = Math.max(0, Math.round(y0)), width = Math.min(960 - left, Math.round(x1 - x0)), height = Math.min(600 - top, Math.round(y1 - y0));
      const raw = await sharp(png).extract({ left, top, width, height }).greyscale().raw().toBuffer(), mean = raw.reduce((s, v) => s + v, 0) / raw.length;
      std[m] = Math.sqrt(raw.reduce((s, v) => s + (v - mean) ** 2, 0) / raw.length);
      await page.close();
    }
    const ratio = std.array / Math.max(std.legacy, 1e-6), ok = ratio >= .7;
    results.push({ preset, finish, legacyStyle: style, stdArray: +std.array.toFixed(2), stdLegacy: +std.legacy.toFixed(2), ratio: +ratio.toFixed(2), ok });
    console.log('T7', preset, '새 마감', std.array.toFixed(2), '광주 팔레트', std.legacy.toFixed(2), '비', ratio.toFixed(2), ok ? '통과' : '실패');
  }
  return results;
}
try {
  if (keys === 'T7') { const res = await t7(browser, views.split(',')); bad = res.filter(r => !r.ok).length; await browser.close(); vite.kill(); process.exit(bad ? 1 : 0); }
  if (keys === 'T6') { const res = await t6(browser, views.split(',')); bad = res.filter(r => !r.ok).length; await browser.close(); vite.kill(); process.exit(bad ? 1 : 0); }
  // 모드(legacy, array)마다 페이지를 한 번만 열고 그 안에서 컷을 돌린다.
  for (const m of mode.split(',')) {
    const page = await browser.newPage({ viewport: { width: 960, height: 600 } }), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', msg => { if (msg.type() === 'error' && !/favicon|Failed to load resource/.test(msg.text())) errors.push(msg.text().slice(0, +(process.env.ERR_CHARS ?? 300))); });
    await page.goto(`http://127.0.0.1:${port}/tools/factory/materials/street.html?b=A&view=close&time=day&mode=${m}${process.env.KINDS ? '&kinds=' + process.env.KINDS : ''}`);
    await page.waitForFunction(() => window.__ready, null, { timeout: 180000 }).catch(() => {});
    const first = await page.evaluate(() => window.__ready);
    if (!first) { bad++; console.log(m, '열리지 않음', errors.join(' | ')); await page.close(); continue; }
    writeFileSync(join(out, `${m}-buildings.json`), JSON.stringify(first.buildings, null, 1));
    console.log(m, '건물', JSON.stringify(first.counts));
    for (const b of keys.split(',')) for (const view of views.split(',')) for (const time of lights.split(',')) {
      const info = await page.evaluate(([b, v, t]) => window.shoot(b, v, t), [b, view, time]);
      await page.waitForTimeout(150);
      await page.screenshot({ path: join(out, `${m}-${b}-${view}-${time}.png`) });
      console.log(m, b, view, time, JSON.stringify(info));
    }
    if (errors.length) { bad++; console.log('ERRORS', errors.join(' | ')); }
    await page.close();
  }
} finally { await browser.close(); vite.kill(); }
process.exit(bad ? 1 : 0);

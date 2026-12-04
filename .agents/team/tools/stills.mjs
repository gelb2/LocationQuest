import { readFileSync, readdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import sharp from 'sharp';
const root = process.env.LQ_ROOT + '/', tiles = [], only = process.argv[3];
const area = { places: readdirSync(root + 'db/places').filter(f => f.endsWith('.json')).flatMap(f => JSON.parse(readFileSync(root + 'db/places/' + f, 'utf8')).places) };
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
for (const [file, lat, lon] of [...area.places.map(p => [(p.osm ?? p.record).replace(/\W/g, '-'), p.latitude, p.longitude]), ['gyeongan', 37.4138227, 127.2602331]].filter(j => !only || j[0].startsWith(only))) {
  const p = await b.newPage({ viewport: { width: 1500, height: 900 } });
  await p.goto('http://127.0.0.1:' + process.env.LQ_MAP_PORT + '/game-map/index.html?' + new URLSearchParams({ view: '3d', spot: lat + ',' + lon, name: 'x' }));
  await p.locator('[data-landmark]:not([hidden])').first().waitFor({ timeout: 60000 });
  await p.addStyleTag({ content: '.bar,.trail-panel,.tools,.stage-title,.stage-note,.real-marker:not(.chosen),.real-marker span,.render-measure,.overlay{display:none!important} main{display:block!important} .stage{position:fixed!important;inset:0!important;height:auto!important;min-height:0!important}' });
  await p.waitForTimeout(6000);
  const png = await p.screenshot();
  await sharp(png).resize(960, 520, { fit: 'cover' }).webp({ quality: 74 }).toFile(root + 'public/places/' + file + '.webp');
  tiles.push(await sharp(png).resize(600, 325, { fit: 'cover' }).toBuffer()); await p.close();
}
await b.close();
await sharp({ create: { width: 1800, height: 325 * Math.ceil(tiles.length / 3), channels: 3, background: '#000' } }).composite(tiles.map((input, i) => ({ input, left: i % 3 * 600, top: Math.floor(i / 3) * 325 }))).jpeg({ quality: 85 }).toFile(process.argv[2]);

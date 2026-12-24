// 정본: [지상 광고판 자리](../../SKY-ADS-CANON.md#지상-광고판-자리)
// 지도에 붙인 지상 광고판·전광판(game-map/src/ads/ground.js)을 로컬 빌드로 확인한다: 광주와 광고를 끈 서울은 광고 파일을 받지 않고,
// ads=1인 서울은 자리 종류마다 판 앞에 카메라를 세워 노출이 기록되는지, 낮·밤 화면을 찍는다. 프레임은 재지 않는다. GPU 측정 잠금을 잡은 셸에서 실행한다.
// 사용: LQ_MAP_PORT=43951 node research/billboard-ad-poc/ground-check.mjs <결과 폴더>
import { createReadStream, readFileSync, statSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';
import { poseOf, readSites } from '../../game-map/src/ads/sites.js';
import { tileLayers, tileScene } from '../../game-map/src/mapped/load-tiles.js';
import { groundSampler } from '../../game-map/src/mapped/spatial.js';
import { tileFrame } from '../../game-map/src/mapped/tile-index.js';

const output = resolve(process.argv[2] ?? '/tmp/locationquest-ground-check');
// 둘째 인자: 볼 구역(기본 남산·종로). 강남역은 gangnam, 동대문은 dongdaemun.
const area = process.argv[3] ?? 'jongno';
// 셋째 인자(쉼표로 나눈 자리 종류): 그 종류만 다시 볼 때.
const only = process.argv[4]?.split(',');
await mkdir(output, { recursive: true });
const project = resolve(new URL('../../', import.meta.url).pathname), port = Number(process.env.LQ_MAP_PORT);
const tilesBase = join(project, 'game-map/public/cities/seoul/tiles');
const index = JSON.parse(readFileSync(join(tilesBase, 'index.json'), 'utf8'));
const regions = JSON.parse(readFileSync(join(project, 'game-map/geodata/cities/seoul/regions.json'), 'utf8'));
const inside = (id, tile) => { const [west, south, east, north] = regions.find(each => each.id === id).bbox, [lon, lat] = index.tiles[tile].center; return lon > west && lon < east && lat > south && lat < north; };
const sites = readSites(JSON.parse(readFileSync(join(project, 'game-map/public/ads/seoul-ground-sites.json'), 'utf8')));
const terrain = new Map();
function groundAt(tile, x, z) {
  if (!terrain.has(tile)) {
    const entry = index.tiles[tile], layers = {};
    for (const name of tileLayers) {
      const file = join(tilesBase, tile, `${name}-${entry.layers[name][0].slice(0, 12)}.json`);
      let text;
      try { text = readFileSync(file, 'utf8'); } catch { text = gunzipSync(readFileSync(file + '.gz')).toString('utf8'); }
      layers[name] = JSON.parse(text);
    }
    terrain.set(tile, groundSampler(tileScene(index, tile, layers).elevation));
  }
  return terrain.get(tile)(x, z);
}

// 자리마다 보는 자리(자리 파일의 view: 교차로 가운데·판 앞 등, 없으면 판 앞 `away` m)에 눈높이 `eye` m로 카메라를 세운다.
// 좌표는 그 구역 틀의 장면 좌표, 높이는 땅 위 높이.
function shot(site, away, eye) {
  const frame = tileFrame(index, regionOf(site)), [mx, mz] = frame.middle(site.tile), m = poseOf(site);
  const centre = [m[12], m[13], m[14]], length = Math.hypot(m[8], m[10]), [nx, nz] = [m[8] / length, m[10] / length];
  const [ex, ez] = away ? [centre[0] + nx * away, centre[2] + nz * away] : site.view;
  const target = [centre[0] + mx, centre[1] - groundAt(site.tile, centre[0], centre[2]), centre[2] + mz];
  return { eye: [ex + mx, eye, ez + mz], target };
}
const regionOf = site => regions.find(each => inside(each.id, site.tile))?.id ?? area;
const pick = (test, region = 'jongno') => sites.find(site => inside(region, site.tile) && test(site));
const spotOf = (site, name) => {
  // 판이 선 타일의 가운데를 장소로 걸어 그 타일이 먼저 들어서게 한다.
  const [lon, lat] = index.tiles[site.tile].center;
  return `spot=${lat},${lon}&name=${encodeURIComponent(name)}`;
};
// 구역을 넘기면 그 구역의 자리 종류마다 하나씩, 그리고 구역 위에서 내려다본 한 장(overview)을 찍는다.
const kindsHere = [...new Set(sites.filter(site => inside(area, site.tile)).map(site => site.kind))].filter(kind => !only || only.includes(kind));
const views = area === 'jongno' ? [
  ['wall-screen', pick(site => site.kind === 'wall-screen' && site.source === 'rule/crossing'), 0, 1.7, ['day', 'night']],
  ['osm-screen', pick(site => site.source.startsWith('osm/')), 0, 1.7, ['day']],
  ['roof-screen', pick(site => site.kind === 'roof-screen'), 70, 20, ['day']],
  ['shelter', pick(site => site.kind === 'shelter'), 0, 1.6, ['day', 'night']],
  ['namsan-screen', pick(site => site.kind === 'wall-screen', 'namsan'), 0, 1.7, ['day']],
] : kindsHere.map(kind => {
  const site = pick(each => each.kind === kind && (kind !== 'wall-screen' || each.source === 'rule/crossing'), area) ?? pick(each => each.kind === kind, area);
  return [`${area}-${kind}`, site, 0, kind === 'shelter' ? 1.6 : 1.7, kind.includes('screen') || kind.startsWith('media') ? ['day', 'night'] : ['day']];
});
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.bin': 'application/octet-stream', '.gz': 'application/gzip' };
const server = createServer((q, r) => {
  if (q.url.startsWith('/api/me/')) return r.writeHead(200, { 'Content-Type': 'application/json' }).end('{"places":[]}');
  const file = join(project, 'public', normalize(decodeURIComponent(q.url.split('?')[0])));
  try { const s = statSync(file); r.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': s.size }); createReadStream(file).pipe(r); }
  catch { r.writeHead(404).end(); }
}).listen(port, '127.0.0.1');

const cases = [
  { name: 'gwangju', query: 'measure=1&view=3d', seconds: 0 },
  { name: 'seoul-off', query: `city=seoul&region=${regionOf(views[0][1])}&measure=1&view=3d&${spotOf(views[0][1], '광고판 확인')}`, seconds: 0 },
];
// 구역을 내려다본 한 장: 실제 길가 시설(강남대로 미디어폴)이 있으면 그 시작 위 35m에서 끝 쪽 길을, 없으면 구역 남쪽 가운데 위 70m에서 북쪽을 본다.
if (area !== 'jongno' && !only) {
  const region = regions.find(each => each.id === area);
  const line = JSON.parse(readFileSync(join(project, 'game-map/tools/ads/seoul-real-ads.json'), 'utf8')).lines.find(each => each.region === area);
  const frame = tileFrame(index, area), [w, s0, e0, n] = region.bbox, mid = (w + e0) / 2;
  const [ex, ez] = line ? frame.point(...line.from) : frame.point(mid, s0), [tx, tz] = line ? frame.point(...line.to) : frame.point(mid, (s0 + n) / 2 + (n - s0) / 4);
  const [eh, th] = line ? [35, 8] : [70, 5];
  for (const light of ['day', 'night']) cases.push({ name: `seoul-${area}-overview-${light}`, query: `city=seoul&region=${area}&measure=1&view=3d&ads=1&light=${light}&${spotOf(views[0][1], '광고판 확인')}&eye=${[ex, eh, ez, tx, th, tz].map(v => +v.toFixed(1)).join(',')}`, seconds: 6, shot: true });
}
for (const [kind, site, away, eye, lights] of views) {
  const { eye: e, target: t } = shot(site, away, eye), place = `eye=${[...e, ...t].map(v => +v.toFixed(1)).join(',')}`;
  for (const light of lights) {
    cases.push({ name: `seoul-${kind}-${light}`, kind, site: site.id, query: `city=seoul&region=${regionOf(site)}&measure=1&view=3d&ads=1&light=${light}&${spotOf(site, '광고판 확인')}&${place}`, seconds: 12, shot: true });
  }
}

const result = { observedAt: new Date().toISOString(), cases: {}, errors: [] };
let browser;
try {
  browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'] });
  for (const item of cases) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    const page = await context.newPage(), adRequests = [], errors = [];
    await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
    page.on('request', request => { if (/\/game-map\/(ads\/|assets\/ads-)/u.test(new URL(request.url()).pathname)) adRequests.push(new URL(request.url()).pathname); });
    page.on('pageerror', error => errors.push(error.message.slice(0, 200)));
    const started = Date.now();
    await page.goto(`http://127.0.0.1:${port}/game-map/index.html?${item.query}`);
    await page.locator('[data-landmark]:not([hidden])').first().waitFor({ timeout: 180000 });
    const ready = Date.now() - started;
    await page.waitForTimeout(6000);
    const entry = { site: item.site, ready, adRequests, errors, groundAds: await page.evaluate(() => Boolean(window.__ads?.()?.ground)), sites: await page.evaluate(() => window.__ads?.()?.ground?.sites ?? 0), watched: [] };
    for (let second = 0; second < item.seconds; second++) {
      const watched = await page.evaluate(() => window.__ads?.()?.ground?.watched ?? []);
      if (watched.length) entry.watched = watched;
      await page.waitForTimeout(1000);
    }
    entry.shown = await page.evaluate(() => window.__ads?.()?.ground?.shown ?? null);
    entry.view = await page.evaluate(() => window.__view?.() ?? null);
    entry.log = (await page.evaluate(() => window.__ads?.()?.ground?.log ?? [])).filter(record => record.site);
    entry.target = entry.log.find(record => record.site === item.site) ?? null;
    if (item.shot) { entry.file = `ground-${item.name.replace('seoul-', '')}.jpg`; await page.screenshot({ path: join(output, entry.file), type: 'jpeg', quality: 72 }); }
    result.cases[item.name] = entry;
    console.log(item.name, '광고 파일', adRequests.length, '지상 광고', entry.groundAds, entry.sites, '노출', entry.log.length, entry.target ? '대상 판 노출' : '', errors.length ? '오류 ' + errors.join(' | ') : '');
    await context.close();
  }
} catch (error) {
  result.errors.push(error.stack ?? String(error));
} finally {
  await browser?.close();
  server.close(); server.closeAllConnections();
  await writeFile(join(output, 'ground-check.json'), JSON.stringify(result, null, 1) + '\n');
  console.log('결과', join(output, 'ground-check.json'));
}

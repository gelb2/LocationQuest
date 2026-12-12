// 정본: [하늘 광고와 서울 광고 메쉬 기록](../../records/BILLBOARD-ADS-AERIAL-20261212.md#측정)
// 로컬 지도 빌드의 서울 남산을 맥 브라우저(390×844, CPU 감속)로 열고 비행선·배너 비행기·옥상 전광판을 띄워
// 프레임·드로우콜·메모리와 하늘 매체가 노출 기준을 채운 비율을 잰다. 실제 휴대폰은 쓰지 않는다.
// 사용: LQ_PORT=43950 LQ_MAP_PORT=43951 node research/billboard-ad-poc/aerial-measure.mjs <결과 폴더> [CPU 감속 배율]
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { chromium } from 'playwright-core';
import { tileLayers, tileScene } from '../../game-map/src/mapped/load-tiles.js';
import { tileFrame } from '../../game-map/src/mapped/tile-index.js';
import { groundSampler } from '../../game-map/src/mapped/spatial.js';

const [outArg, rateArg] = process.argv.slice(2);
const output = resolve(outArg ?? '/tmp/locationquest-aerial');
await mkdir(output, { recursive: true });
const rate = Number(rateArg ?? 4);
const project = resolve(new URL('../../', import.meta.url).pathname);
const mapPort = Number(process.env.LQ_MAP_PORT), assetPort = Number(process.env.LQ_PORT);
if (!mapPort || !assetPort) throw new Error('LQ_PORT와 LQ_MAP_PORT가 필요합니다');
// 남산서울타워 정류장(타일 -12_0). slots.mjs의 서울 결과에서 정상에 가장 가까운 쉘터다.
const spot = process.env.AD_SPOT ?? '37.551081,126.990927';
const rounds = Number(process.env.AD_ROUNDS ?? 2), flightMs = Number(process.env.AD_FLIGHT_MS ?? 30000);
const tilesBase = join(project, 'game-map/public/cities/seoul/tiles');

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.gz': 'application/gzip', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary' };
const mapServer = createServer((q, r) => {
  if (q.url.startsWith('/api/me/')) return r.writeHead(200, { 'Content-Type': 'application/json' }).end('{"places":[]}');
  const file = join(project, 'public', normalize(decodeURIComponent(q.url.split('?')[0])));
  try {
    const s = statSync(file);
    r.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream', 'Content-Length': s.size });
    createReadStream(file).pipe(r);
  } catch { r.writeHead(404).end(); }
}).listen(mapPort, '127.0.0.1');
const files = Object.fromEntries(['map-probe.js', 'aerial-probe.js'].map(name => ['/' + name, join(project, 'research/billboard-ad-poc', name)])
  .concat([['/three.module.js', join(project, 'node_modules/three/build/three.module.js')], ['/three.core.js', join(project, 'node_modules/three/build/three.core.js')]]));
const assetServer = createServer(async (q, r) => {
  const file = files[new URL(q.url, 'http://x').pathname];
  if (!file) return r.writeHead(404).end();
  r.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store', 'Content-Type': 'text/javascript; charset=utf-8' }).end(await readFile(file));
}).listen(assetPort, '127.0.0.1');

const index = JSON.parse(readFileSync(join(tilesBase, 'index.json'), 'utf8')), frame = tileFrame(index, 'namsan');
const read = (id, name, digest) => {
  const file = join(tilesBase, id, `${name}-${digest}.json`);
  return JSON.parse(existsSync(file) ? readFileSync(file, 'utf8') : gunzipSync(readFileSync(file + '.gz')).toString('utf8'));
};
const scenes = new Map();
function sceneOf(id) {
  if (!scenes.has(id)) {
    const entry = index.tiles[id];
    if (!entry) return null;
    const layers = {};
    for (const name of tileLayers) layers[name] = read(id, name, entry.layers[name][0].slice(0, 12));
    scenes.set(id, tileScene(index, id, layers));
  }
  return scenes.get(id);
}
const area = ring => Math.abs(ring.reduce((sum, [x, z], i) => { const [nx, nz] = ring[(i + 1) % ring.length]; return sum + x * nz - nx * z; }, 0)) / 2;

/** 보는 곳 둘레 3×3 타일의 옥상 후보(높이 20m 이상·바닥 300㎡ 이상) 가운데 가까운 순. 거리만 기록한다. */
function nearestRoofs([tx, , tz], count) {
  const [ce, cs] = frame.at(tx, tz).split('_').map(Number), found = [];
  for (let de = -1; de <= 1; de++) for (let ds = -1; ds <= 1; ds++) {
    const id = `${ce + de}_${cs + ds}`, data = sceneOf(id);
    if (!data) continue;
    const [ox, oz] = frame.middle(id);
    for (const item of data.structures.buildings) {
      if (item.heightM < 20 || !item.ring?.length || area(item.ring) < 300) continue;
      found.push(Math.hypot(ox + item.point[0] - tx, oz + item.point[1] - tz));
    }
  }
  return found.sort((a, b) => a - b).slice(0, count).map(v => +v.toFixed(1));
}

/** 옥상 전광판 후보: 카메라에서 30~120m 안, 높이 10m 이상 건물의 지붕 가운데. 판은 카메라를 향한다. 지붕 위 다리 2.5m. */
function roofSites(view, count = 30) {
  const [px, , pz] = view.position, [ce, cs] = frame.at(px, pz).split('_').map(Number), found = [];
  for (let de = -1; de <= 1; de++) for (let ds = -1; ds <= 1; ds++) {
    const id = `${ce + de}_${cs + ds}`, data = sceneOf(id);
    if (!data) continue;
    const [ox, oz] = frame.middle(id);
    for (const item of data.structures.buildings) {
      if (item.heightM < 10 || !item.ring?.length) continue;
      const x = ox + item.point[0], z = oz + item.point[1], away = Math.hypot(x - px, z - pz);
      if (away < 30 || away > 120) continue;
      found.push({ site: [x, item.baseY + item.heightM, z, Math.atan2(px - x, pz - z)], away });
    }
  }
  return found.sort((a, b) => a.away - b.away).slice(0, count).map(f => f.site);
}

/** 외벽 전광판 후보: 카메라에서 15~120m, 높이 8m 이상 건물의 길이 12m 이상 벽 가운데 바깥면이 카메라 쪽(내적 0.4 이상)인 곳.
 * 카메라가 보는 방향 ±45° 안만 고른다. 판 아랫변은 땅에서 4m(1층 간판 위), 벽에서 0.3m 띄운다. */
function wallSites(view, count = 30) {
  const [px, , pz] = view.position, [tx, , tz] = view.target, [ce, cs] = frame.at(px, pz).split('_').map(Number), found = [];
  const look = Math.atan2(tx - px, tz - pz);
  for (let de = -1; de <= 1; de++) for (let ds = -1; ds <= 1; ds++) {
    const id = `${ce + de}_${cs + ds}`, data = sceneOf(id);
    if (!data) continue;
    const [ox, oz] = frame.middle(id);
    for (const item of data.structures.buildings) {
      if (item.heightM < 8 || !item.ring?.length) continue;
      for (let i = 1; i < item.ring.length; i++) {
        const [a, b] = [item.ring[i - 1], item.ring[i]], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (length < 12) continue;
        const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        let n = [(b[1] - a[1]) / length, -(b[0] - a[0]) / length];
        if ((item.point[0] - mid[0]) * n[0] + (item.point[1] - mid[1]) * n[1] > 0) n = n.map(v => -v);
        const x = ox + mid[0] + n[0] * .3, z = oz + mid[1] + n[1] * .3, away = Math.hypot(px - x, pz - z);
        if (away < 15 || away > 120 || ((px - x) * n[0] + (pz - z) * n[1]) / away < .4) continue;
        // 카메라가 보는 방향 ±45° 안.
        if (Math.abs(Math.atan2(Math.sin(Math.atan2(x - px, z - pz) - look), Math.cos(Math.atan2(x - px, z - pz) - look))) > .79) continue;
        found.push({ site: [x, item.baseY, z, Math.atan2(n[0], n[1])], away });
      }
    }
  }
  return found.sort((a, b) => a.away - b.away).slice(0, count).map(f => f.site);
}

/** 전광판 후보: 카메라가 보는 방향 ±40° 안, 카메라에서 35~75m 격자 30곳(12×6.75m 판이 화면 1.5%를 넘는 거리는 약 82m 안). 땅 높이는 타일 고도에서 읽는다.
 * 실제로 보이는 곳은 지도에서 깊이 판정으로 고른다(pickScreens). */
function summitSites(view) {
  const [px, , pz] = view.position, [tx, , tz] = view.target, yaw = Math.atan2(tx - px, tz - pz), sites = [];
  for (const away of [35, 45, 55, 65, 75]) for (const turn of [-.7, -.42, -.14, .14, .42, .7]) {
    const angle = yaw + turn, x = px + Math.sin(angle) * away, z = pz + Math.cos(angle) * away;
    const id = frame.at(x, z), data = sceneOf(id);
    if (!data) continue;
    const [ox, oz] = frame.middle(id), ground = groundSampler(data.elevation);
    sites.push([x, ground(x - ox, z - oz), z, Math.atan2(px - x, pz - z)]);
  }
  return sites;
}

const result = { observedAt: new Date().toISOString(), target: 'mac-browser', cpuThrottle: rate, spot, rounds, flightMs, errors: [] };
let browser;
async function cleanup() {
  try { await browser?.close(); } catch (error) { result.errors.push('정리 ' + error.message); }
  for (const server of [mapServer, assetServer]) { server.close(); server.closeAllConnections(); }
}
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { result.errors.push('중단 ' + signal); cleanup().finally(() => process.exit(1)); });

try {
  browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true,
    args: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-precise-memory-info'] });
  result.chromePid = browser.process?.()?.pid ?? null;
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  if (rate > 1) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate });
  result.browser = browser.version();
  page.on('pageerror', error => result.errors.push('page ' + error.message.slice(0, 300)));
  // 두 시점: 정상 정류장의 기본 근접 시점, 같은 자리 30m 위에서 북쪽 도심을 내다보는 시점(?eye=, 땅 높이 기준).
  // 세 시점: 정상 정류장 기본 근접 시점, 같은 자리 30m 위에서 북쪽 도심을 내다보는 시점(?eye=, 땅 높이 기준),
  // 남산 북쪽 도심 롯데백화점 정류장 기본 근접 시점(외벽 전광판).
  const viewpoints = [
    ['shelter', `spot=${spot}`, ['none', 'screens', 'blimp', 'plane'], 1, 'pole'],
    ['overlook', `spot=${spot}&eye=213,30,-2.7,215,10,-202`, ['none', 'screens', 'blimp', 'plane', 'all'], rounds, 'pole'],
    ['street', 'spot=37.564467,126.982173', ['none', 'screens', 'blimp', 'plane'], 1, 'wall'],
  ].filter(([label]) => !process.env.AD_VIEWS || process.env.AD_VIEWS.split(',').includes(label));
  result.viewpoints = {};
  for (const [label, query, names, times, kind] of viewpoints) {
    const vp = result.viewpoints[label] = { runs: [] };
    const started = Date.now();
    await page.goto(`http://127.0.0.1:${mapPort}/game-map/index.html?city=seoul&measure=1&view=3d&name=${encodeURIComponent('하늘 광고 시험')}&${query}`);
    await page.locator('[data-landmark]:not([hidden])').first().waitFor({ timeout: 180000 });
    vp.readyMs = Date.now() - started;
    await page.waitForTimeout(Number(process.env.AD_SETTLE ?? 15000));
    await page.evaluate(async origin => { window.aerial = await import(origin + '/aerial-probe.js'); }, `http://127.0.0.1:${assetPort}`);
    await page.waitForTimeout(500);
    vp.view = await page.evaluate(() => window.__view()).then(v => ({ position: v.position, target: v.target, zoom: v.zoom, tiles: v.tiles }));
    result.budget ??= await page.evaluate(() => window.aerial.budget());
    vp.nearestRoofsM = nearestRoofs(vp.view.target, 6);
    const picked = await page.evaluate(([list, legs]) => window.aerial.pickScreens(list, 6, legs), [kind === 'wall' ? wallSites(vp.view) : kind === 'roof' ? roofSites(vp.view) : summitSites(vp.view), { wall: 4, roof: 2.5 }[kind] ?? 14]);
    vp.screenKind = kind;
    const sites = picked.chosen.map(c => c.site);
    vp.sites = { tested: picked.tested, visible: picked.visible, best: picked.best, chosen: picked.chosen.map(c => ({ at: c.site.map(v => +v.toFixed(2)), screen: +(c.screen * 100).toFixed(2), projected: +(c.projected * 100).toFixed(2), creative: Math.round(c.creative * 100), angle: Math.round(c.angle) })) };
    const caption = () => page.evaluate(() => document.querySelector('.render-measure')?.textContent ?? '');
    const conditions = [['none', []], ['screens', []], ['blimp', ['blimp']], ['plane', ['plane']], ['all', ['blimp', 'plane']]]
      .filter(([name]) => names.includes(name) && (!process.env.AD_CONDITIONS || process.env.AD_CONDITIONS.split(',').includes(name)));
    for (let round = 0; round < times; round++) {
      for (const [name, kinds] of conditions) {
        await page.evaluate(([list, legs]) => window.aerial.placeScreens(list, legs), [name === 'screens' || name === 'all' ? sites : [], { wall: 4, roof: 2.5 }[kind] ?? 14]);
        await page.waitForTimeout(1000);
        const screensView = name === 'screens' ? await page.evaluate(() => window.aerial.viewOnce()) : null;
        const run = await page.evaluate(async ([list, ms]) => {
          const flying = list.length ? window.aerial.fly(list, { durationMs: ms }) : null;
          const measured = await window.aerial.frames(600, { viewEvery: list.length ? Infinity : 200 });
          const exposure = flying ? await flying : null;
          return { measured, exposure };
        }, [kinds, flightMs]);
        run.caption = await caption();
        if (screensView) run.screensView = screensView;
        vp.runs.push({ round, name, ...run });
        const passes = run.exposure?.passes ?? [], skipped = run.exposure?.skipped ?? [];
        console.log(label, round, name, 'p95', run.measured.p95.toFixed(1), run.caption.split('·').slice(-3).join('·'),
          run.exposure ? `노출 ${passes.filter(p => p.impression !== null).length}/${passes.length} 띄우지 않음 ${skipped.length}` : '');
        if (round === 0 && name === 'all') await page.screenshot({ path: join(output, `aerial-${label}-all.png`) });
      }
    }
    await page.evaluate(() => window.aerial.clearScreens());
    if (label === 'overlook') {
      // 매체가 화면 가운데쯤 올 때 한 장씩.
      await page.evaluate(() => { window.aerial.fly(['blimp'], { durationMs: 14000 }); });
      await page.waitForTimeout(6500);
      await page.screenshot({ path: join(output, 'aerial-blimp.png') });
      await page.waitForTimeout(8000);
      await page.evaluate(() => { window.aerial.fly(['plane'], { durationMs: 10000 }); });
      await page.waitForTimeout(4800);
      await page.screenshot({ path: join(output, 'aerial-plane.png') });
      await page.waitForTimeout(5500);
    }
  }
} catch (error) {
  result.errors.push(error.stack ?? String(error));
} finally {
  await cleanup();
  await writeFile(join(output, 'aerial-mac.json'), JSON.stringify(result, null, 1) + '\n');
  console.log('결과', join(output, 'aerial-mac.json'));
  process.exit(result.errors.length ? 1 : 0);
}

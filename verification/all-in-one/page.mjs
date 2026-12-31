// 종합테스트가 함께 쓰는 것: 창 없는 Chrome을 열고, 장마다 GPU 시간·계산 시간·드로우콜·삼각형·새 셰이더를 적고, 정한 장면을 만든다.
// 두 빌드에 같은 측정 코드를 넣으므로 도구가 더하는 시간은 양쪽에 같이 든다.
import { createRequire } from 'node:module';
import { needFps, showFps } from '../fps-meter.mjs';
import { beforeEntry, chooseBattle, goHome, inspectChosenBattle, moveTank, openHome, openPlace, turnClock } from '../mode-entry.mjs';
import { skipOpening } from '../skip-opening.mjs';

const { chromium } = createRequire(new URL('../../package.json', import.meta.url))('playwright-core');

export const spots = {
  을지로: ['yongsan', '37.566344,126.990997'], 청계천: ['yongsan', '37.56855,126.9915'], 한남동: ['yongsan', '37.5345,127.0095'],
  강남: ['gangnam', '37.4989,127.0276'], 홍대: ['mapo', '37.5556,126.9235'], 여의도: ['yeongdeungpo', '37.5250,126.9290'], '여의도 한강': ['yeongdeungpo', '37.5290,126.9325'],
};
export const middle = (values, share = .5) => { const v = values.filter(Number.isFinite).sort((a, b) => a - b); return v.length ? v[Math.min(v.length - 1, v.length * share | 0)] : undefined; };
export const average = values => { const v = values.filter(Number.isFinite); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : undefined; };

/** 페이지가 열리기 전에 들어간다. `__gauge.rows`가 배열인 동안 그린 장마다 한 줄씩 적는다. */
function instrument() {
  const L = window.__gauge = { rows: undefined, wait: [] }, G = WebGL2RenderingContext.prototype, open = HTMLCanvasElement.prototype.getContext;
  let now;
  HTMLCanvasElement.prototype.getContext = function (kind, options) {
    const gl = open.call(this, kind, options);
    if (kind === 'webgl2' && gl && !L.gl) { L.gl = gl; L.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); }
    return gl;
  };
  const count = (key, triangles) => { const origin = G[key]; G[key] = function (...a) { if (now) { now.d++; now.t += triangles(a); } return origin.apply(this, a); }; };
  count('drawElements', a => a[1] / 3); count('drawArrays', a => a[2] / 3); count('drawElementsInstanced', a => a[1] / 3 * a[4]);
  count('drawArraysInstanced', a => a[2] / 3 * a[3]); count('drawRangeElements', a => a[3] / 3);
  const link = G.linkProgram; G.linkProgram = function (program) { if (now) now.p++; L.linked = (L.linked ?? 0) + 1; return link.call(this, program); };
  const extension = G.getExtension;
  G.getExtension = function (key) {
    const found = extension.call(this, key);
    if (key === 'WEBGL_multi_draw' && found && !found.__counted) {
      found.__counted = 1;
      const wrap = (name, counts, offset) => { const origin = found[name]; found[name] = function (...a) { if (now) { now.d++; let s = 0; for (let i = 0; i < a.at(-1); i++) s += a[counts][a[offset] + i]; now.t += s / 3; } return origin.apply(found, a); }; };
      wrap('multiDrawElementsWEBGL', 1, 2); wrap('multiDrawArraysWEBGL', 3, 4);
    }
    return found;
  };
  const raf = window.requestAnimationFrame;
  window.requestAnimationFrame = callback => raf.call(window, time => {
    const gl = L.gl;
    while (L.wait.length && gl.getQueryParameter(L.wait[0][0], gl.QUERY_RESULT_AVAILABLE)) {
      const [query, row] = L.wait.shift();
      row.gpu = gl.getParameter(L.ext.GPU_DISJOINT_EXT) ? undefined : gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(query);
    }
    if (!L.rows || !L.ext) return callback(time);
    if (now) return callback(time);
    const row = { s: performance.now(), d: 0, t: 0, p: 0 }, query = gl.createQuery();
    now = row; gl.beginQuery(L.ext.TIME_ELAPSED_EXT, query);
    try { return callback(time); } finally {
      gl.endQuery(L.ext.TIME_ELAPSED_EXT); now = undefined; row.w = performance.now() - row.s;
      if (row.d) { L.rows.push(row); L.wait.push([query, row]); } else gl.deleteQuery(query);
    }
  });
  L.take = async () => { const rows = L.rows, end = performance.now() + 1500; L.rows = undefined; while (rows.some(r => !('gpu' in r)) && performance.now() < end) await new Promise(r => raf.call(window, r)); return rows.map(r => [+r.s.toFixed(1), r.gpu, +r.w.toFixed(2), r.d, Math.round(r.t), r.p]); };
}

/** 창 없는 Chrome 하나와 페이지 하나. `free`면 화면 주기의 상한을 푼다(시간 측정에만 쓴다). */
export async function openPage({ size = [1180, 820, 2], touch = true, free = true, gauge = true, args = [], storage } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--mute-audio', ...(free ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : []), ...args] });
  const stop = async () => { await browser.close().catch(() => {}); process.exit(143); };
  process.once('SIGTERM', stop); process.once('SIGINT', stop); process.once('SIGALRM', stop);
  const context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: size[2], ...(touch ? { hasTouch: true, isMobile: true } : {}), locale: 'ko-KR', serviceWorkers: 'block', storageState: storage });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(String(error).slice(0, 220)));
  if (gauge) { await page.addInitScript(showFps); await page.addInitScript(instrument); }
  return { browser, context, page, errors };
}

export { beforeEntry };

const press = page => async target => { if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await target.tap(); else await target.click(); };
const oldMap = (page, origin, query) => page.goto(`${origin}/game-map/index.html?${query}`, { waitUntil: 'domcontentloaded' });

/** 서울의 자리와 시각이 적힌 전투. 링크의 둘러보기에서 시각을 맞추고, 첫 화면으로 나와 투입한 뒤 전차를 그 자리로 옮긴다. */
export async function openBattle(page, origin, place, { clock = '14:00', seed = 2, more = '' } = {}) {
  const [region, at] = spots[place] ?? place, query = `city=seoul&view=3d&region=${region}&at=${at}&clock=${clock}&debug&seed=${seed}${more}`;
  if (beforeEntry(origin)) {
    await oldMap(page, origin, query + '&battle=1');
    await page.waitForFunction(() => window.__battle?.game && document.getElementById('boot')?.hidden !== false, null, { timeout: 90_000 });
    return;
  }
  await page.addInitScript(skipOpening);
  await openPlace(page, origin, query, { press: press(page) });
  await goHome(page, { press: press(page) });
  await chooseBattle(page, { press: press(page) });
  await moveTank(page, at.split(',').map(Number));
}

/** 광주의 전투. 작전 화면이 없고 정해진 자리에서 시작한다. */
export async function openGwangju(page, origin, { clock = '14:00' } = {}) {
  if (beforeEntry(origin)) {
    await oldMap(page, origin, `city=gwangju&view=3d&battle=1&debug&seed=2&clock=${clock}`);
    await page.waitForFunction(() => window.__battle?.game && document.getElementById('boot')?.hidden !== false, null, { timeout: 90_000 });
    return;
  }
  await inspectChosenBattle(page);
  await openHome(page, origin, 'debug&seed=2');
  await chooseBattle(page, { city: 'gwangju', press: press(page) });
  await turnClock(page, clock);
}

/** 자리나 빛이 적힌 둘러보기. */
export async function openExplore(page, origin, query) {
  if (!beforeEntry(origin)) return openPlace(page, origin, query, { press: press(page) });
  await oldMap(page, origin, query);
  await page.waitForFunction(() => document.querySelector('#scene')?.dataset.mode === '3d' && document.querySelector('#overlay')?.hidden !== false && window.__view, null, { timeout: 90_000 });
}

/** 적과 웨이브 없이 전차를 세우고, 카메라를 매 장 정한 자리에 묶는다. */
export async function calm(page) {
  await page.evaluate(() => {
    const B = window.__battle, { field, late, game } = B;
    window.__tie = undefined;
    const tie = () => { if (window.__tie) Object.assign(late, window.__tie); requestAnimationFrame(tie); };
    tie();
    late.enemyFireEnabled = false; late.mainAutoAim = false; field.tour && (field.tour.fight = false);
    field.advanceWave = () => {}; field.lockDrive(true); game.clearAllEnemies?.(); B.hold(false);
  });
}
/** 거리(m)·기울기·전차 앞에서 돌린 각(라디안). 가운데 값은 게임의 기본 시점이 34m, .36이다. */
export async function look(page, distance, pitch, turn = 0) {
  await page.evaluate(([distance, pitch, turn]) => {
    const { late, tankRoot } = window.__battle, yaw = (window.__yaw0 ??= late.tgtYaw) + turn;
    window.__tie = { tgtDist: distance, tgtPitch: pitch, tgtYaw: yaw };
    Object.assign(late, { camDist: distance, camPitch: pitch, camYaw: yaw }); void tankRoot;
  }, [distance, pitch, turn]);
}
/** 전차에서 가까운 건물부터 `count`채를 무너뜨리고 다 주저앉을 때까지 기다린다. 무너진 채수를 돌려준다. */
export async function ruin(page, count, seconds = 45) {
  await page.evaluate(count => {
    const { field, tankRoot } = window.__battle, { x, z } = tankRoot.position, far = b => Math.hypot(b.x - x, b.z - z);
    window.__fell = field.near(x, z, 260).filter(b => !b.isDeck && !b.lasting && !b.over && b.tile.state === 'built' && b.state === 'intact').sort((a, b) => far(a) - far(b)).slice(0, count);
  }, count);
  const end = Date.now() + seconds * 1000; let left;
  do {
    left = await page.evaluate(() => { const { tankRoot, game } = window.__battle; let left = 0; for (const b of window.__fell) { if (b.state !== 'ruined') left++; if (b.state === 'intact') game.damageBuilding(b, b.maxHp * 4, new tankRoot.position.constructor(b.x, b.baseY + 3, b.z)); } return left; });
    await page.waitForTimeout(500);
  } while (left && Date.now() < end);
  await page.waitForTimeout(5000);
  return await page.evaluate(() => window.__fell.filter(b => b.state === 'ruined').length);
}
export const ruined = page => page.evaluate(() => { const { field, tankRoot } = window.__battle, { x, z } = tankRoot.position; return field.near(x, z, 300).filter(b => b.state === 'ruined').length; });

/** `seconds` 동안 그린 장을 모두 적는다. `gun`이면 단추를 누르고 있을 때처럼 0.76초마다 주포를 쏜다. 전투에서는 FPS 표시가 꺼져 있으면 재지 않는다. */
export async function gauge(page, seconds, { gun = 0 } = {}) {
  const battle = await page.evaluate(() => Boolean(window.__battle?.game));
  if (battle) await needFps(page, '재기 전');
  const rows = await page.evaluate(async ([seconds, gun]) => {
    const L = window.__gauge; L.rows = [];
    const t = performance.now(), game = window.__battle?.game; let next = 0, shots = 0;
    while (performance.now() - t < seconds * 1000) { if (shots < gun && performance.now() - t >= next) { game.fireSalvo(); shots++; next += 760; } await new Promise(r => setTimeout(r, 20)); }
    const rows = await L.take(); return rows.map(r => [+(r[0] - t).toFixed(1), ...r.slice(1)]);
  }, [seconds, gun]);
  if (battle) await needFps(page, '재는 동안');
  return rows;
}
/** 적은 장들을 한 줄로 줄인다. */
export function digest(rows) {
  const at = i => rows.map(r => r[i]), gaps = rows.slice(1).map((r, i) => r[0] - rows[i][0]);
  return { n: rows.length, gpu: middle(at(1)), gpu95: middle(at(1), .95), gpu99: middle(at(1), .99), cpu: middle(at(2)), cpu95: middle(at(2), .95), cpu99: middle(at(2), .99), cpuMax: Math.max(...at(2)), gapMax: Math.max(...gaps), calls: middle(at(3)), triangles: middle(at(4)), programs: at(5).reduce((a, b) => a + b, 0) };
}

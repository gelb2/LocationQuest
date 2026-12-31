// The battle starts at the place pressed on the operation map: the start of the
// region nearest to 'at'. Record actual cells via the debug view. Use the public timeline button to change the sun's clock.
// Never set pose, navigation, simulation speed or battle state.
import { checkHomeAddress, chooseBattle, goHome, homeReady, openPlace } from '../mode-entry.mjs';
import { skipOpening } from '../skip-opening.mjs';
import { song } from './song.mjs';

export const production = 'https://locationquest.rainmaker8492.workers.dev';
export const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
export function destination(origin, route) {
  const home = route === 'home';
  const url = new URL(home ? '/' : '/game-map/index.html', origin);
  if (!home) {
    url.search = route === 'argos' ? 'city=seoul&view=3d&operation=1&debug&seed=1221'
      : 'city=seoul&view=3d&region=yongsan&battle=1&clock=16:27&light=day&debug&seed=1221';
    if (route === 'manual') url.searchParams.set('at', '37.5132,126.9149');
    if (route === 'singil') {
      url.searchParams.delete('light');
      url.searchParams.set('at', '37.527772,126.925827');
    }
  } else url.search = 'debug&seed=1221';
  return url.href;
}

export async function enter(page, config, log) {
  const url = destination(config.origin, config.route);
  const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  log('document', { status: response?.status(), direct: false });
  if (!response?.ok()) throw Error('Map document unavailable');
  // Every address opens the first screen. A battle starts only from its button.
  await homeReady(page);
  checkHomeAddress(page.url());
  const wanted = new URL(url).searchParams, at = wanted.get('at');
  if (wanted.has('clock')) {
    // The clock comes from a received place link, and the battle keeps it.
    wanted.delete('battle');
    await openPlace(page, new URL(url).origin, wanted);
    await page.mouse.move(400, 300);
    await goHome(page);
  }
  log('home-ready', await page.evaluate(() => ({
    time: performance.now(),
    marks: performance.getEntriesByType('mark')
      .filter(e => /^(서울 비행|첫 화면 준비|서울 진입 준비)/u.test(e.name)).map(e => [e.name, e.startTime])
  })));
  await page.evaluate(skipOpening);
  const plan = config.route === 'argos' || config.route === 'home' ? config.plan ?? 'short' : undefined;
  await chooseBattle(page, { plan, origin: at?.split(',').map(Number) });
  if (plan) log('plan', { plan });
  await page.waitForFunction(() => window.__battle?.field?.clock > 0, null, { timeout: 90000 });
  if (config.timelapse) {
    await page.locator('#timeline[data-playing=false] .time-play').click();
    await page.locator('#timeline[data-playing=true]').waitFor();
  }
  log('entry', await page.evaluate(() => ({
    size: [innerWidth, innerHeight, devicePixelRatio],
    version: document.body.innerText.match(/\bv\d+\.\d+\.\d+\b/u)?.[0],
    clock: document.querySelector('#timeline .time-now span')?.textContent,
    speed: document.querySelector('#timeline .time-speed')?.textContent,
    playing: document.querySelector('#timeline')?.dataset.playing,
    rate: window.__battle?.rate ?? 1
  })));
}

// A repeat is a new, ordinary click. Keep the initial error and its last
// observed time in the log, and never synthesize messages or touch provider state.
export async function retryMusic(page, number, log) {
  // A song added by address is played by YouTube's own controls in the video box.
  const own = page.locator('.music-player [data-do=play][aria-label="재생"]');
  const clicked = await own.isVisible() ? own : page.locator('.music-player .music-video iframe');
  if (!await clicked.isVisible()) return false;
  log('music-retry', { retry: number });
  try {
    await clicked.click({ timeout: 2500 });
    log('music-clicked', { retry: number });
    return true;
  } finally {
    await page.evaluate(() => { if (document.activeElement?.closest('.music-player')) document.activeElement.blur(); });
    await page.mouse.move(10, 10);
  }
}

export async function play(page, log) {
  const dock = page.locator('.music-player');
  const click = button => button.click({ timeout: 3500 });
  try {
    if (!await dock.isVisible()) await click(page.locator('.music-key'));
    // The video box hides the player's own controls, so the repeat mode is chosen first.
    const mode = dock.locator('[data-do=mode]');
    for (let i = 0; i < 3 && await mode.getAttribute('aria-label') !== '이어 듣기: 한 곡 반복'; i++) await click(mode);
    const repeating = await mode.getAttribute('aria-label') === '이어 듣기: 한 곡 반복';
    await click(dock.locator('.music-title'));
    await click(dock.locator('.music-add-video'));
    await dock.locator('.music-address input').fill(song.address, { timeout: 3500 });
    await click(dock.locator('.music-address button'));
    log('track-chosen', { repeating });
  } finally {
    // Tab opens the game's command panel, so only release the player's focus.
    await page.evaluate(() => { if (document.activeElement?.closest('.music-player')) document.activeElement.blur(); });
    await page.mouse.move(10, 10);
  }
}

export function steer({ x, z, yaw }, [tx, tz], escape = 0) {
  if (escape > 0) return ['KeyS', 'KeyA'];
  const angle = Math.atan2(tx - x, tz - z) - yaw;
  const error = Math.atan2(Math.sin(angle), Math.cos(angle));
  const keys = Math.abs(error) < 1.1 ? ['KeyW'] : [];
  if (Math.abs(error) > .13) keys.push(error > 0 ? 'KeyA' : 'KeyD');
  return keys;
}

// A fixed sequence of game-local waypoints, followed by the return trip.
// The page is read only. All travel is through ordinary keydown and keyup.
const allowedKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD']);
export function inputSequence(events, durationMs) {
  const start = events.find(e => e.kind === 'start')?.ms;
  if (!Number.isFinite(start)) throw Error('No timed input recording');
  const requests = [];
  for (const e of events) {
    if (e.kind !== 'keys') continue;
    const at = e.ms - start;
    if (!Number.isFinite(at) || at < (requests.at(-1)?.at ?? 0) ||
        !Array.isArray(e.keys) || e.keys.length > 2 || !e.keys.every(key => allowedKeys.has(key)))
      throw Error('Invalid movement key recording');
    if (at < durationMs) requests.push({ at, keys: e.keys });
  }
  if (!requests.length || events.at(-1).ms - start < durationMs - 1000) throw Error('Incomplete movement key recording');
  return requests;
}

export function driver(page, log, sequence, timeline) {
  const points = [[-6317, 2623], [-6800, 945]];
  let index = 0, held = [], last, stuckAt = 0, escapeUntil = 0, nearest = Infinity, laps = 0;
  let nextKey = 0, maxDelay = 0;
  const phase = ms => ms < timeline.clipMs ? 'clip' : ms < timeline.durationMs ? 'grace' : 'after';
  const requested = { clip: 0, grace: 0, after: 0 }, confirmed = { ...requested };
  async function keys(next) {
    if (next.join() === held.join()) return;
    for (const key of held) if (!next.includes(key)) await page.keyboard.up(key);
    for (const key of next) if (!held.includes(key)) await page.keyboard.down(key);
    held = next;
    log('keys', { keys: next });
  }
  return {
    nextDelay: () => {
      const pending = sequence?.[nextKey];
      const delay = pending ? pending.at - timeline.now() : Infinity;
      return delay > 0 ? delay : Infinity;
    },
    async move() {
      if (sequence) {
        while (nextKey < sequence.length) {
          const event = sequence[nextKey], requestedMs = timeline.now();
          if (requestedMs < event.at || requestedMs >= timeline.durationMs) break;
          requested[phase(requestedMs)]++;
          await keys(event.keys);
          // A Playwright acknowledgement is not proof of a rendered frame.
          const confirmedMs = timeline.now();
          confirmed[phase(confirmedMs)]++;
          maxDelay = Math.max(maxDelay, requestedMs - event.at);
          nextKey++;
          log('replay-input', { index: nextKey, scheduledMs: event.at, requestedMs, confirmedMs });
        }
        return;
      }
      const current = await page.evaluate(() => {
        const b = window.__battle, p = b?.view?.tank ?? b?.tankRoot?.position;
        if (!p || document.hidden) return null;
        return { x: p.x, z: p.z, yaw: b.tankRoot?.rotation?.y, t: performance.now() };
      });
      if (!current) return keys([]);
      if (!Number.isFinite(current.yaw)) return keys(['KeyW']);
      let [x, z] = points[index];
      const distance = Math.hypot(current.x - x, current.z - z);
      nearest = Math.min(nearest, distance);
      if (distance < 48) {
        log('waypoint', { index, distance });
        index = (index + 1) % points.length;
        if (!index) laps++;
        nearest = Infinity;
      }
      if (!last || Math.hypot(current.x - last.x, current.z - last.z) > 7) {
        last = current;
        stuckAt = current.t;
      } else if (current.t - stuckAt > 5000) {
        log('obstruction', { index, distance });
        escapeUntil = current.t + 900;
        stuckAt = current.t;
      }
      await keys(steer(current, points[index], escapeUntil - current.t));
    },
    state: () => sequence ? { sent: nextKey, expected: sequence.length, maxDelay,
      requested: { ...requested }, confirmed: { ...confirmed } } : { index, nearest, laps },
    stop: () => keys([])
  };
}

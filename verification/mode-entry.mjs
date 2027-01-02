// 정본: [서비스 화면](../design/UI-CANON.md#서비스-화면)
// 브라우저 검사가 두 모드에 들어가고 나오는 길. 사용자와 같이 첫 화면의 `둘러보기`와 `아르고스 투입`만 누르고, 둘러보기에서는 오른쪽 위 `메인화면으로 나가기`로 나온다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { mapQuery as mapKeys } from '../src/shared/server/map-entry.mjs';
import places from '../game-map/src/battle/argos-places.json' with { type: 'json' };
import { battleStart } from '../game-map/src/battle/entry.js';
import { tileFrame } from '../game-map/src/mapped/tile-index.js';
import { clockNow, clockText, sunAt } from '../game-map/src/sun-path.js';

const click = target => target.click(), limit = { timeout: 90000 };
/** 첫 화면에서 들어온 지도의 시계가 가리키는 날(mapped/flight-clock.js). */
const openingDay = 225;

/** 첫 화면의 주소이고 지도의 값이 남지 않았는지 본다. */
export function checkHomeAddress(address) {
  const { pathname, searchParams } = new URL(address);
  assert.ok(['/', '/game-map/home.html'].includes(pathname), '첫 화면의 주소가 아니다: ' + address);
  assert.deepEqual(mapKeys.filter(key => searchParams.has(key)), [], '첫 화면의 주소에 지도의 값이 남았다: ' + address);
}

/** 브라우저 안에서 돈다. 첫 화면의 두 단추를 누를 수 있거나 여는 데 실패했으면 참이다. */
export const menuUp = () => {
  if (document.querySelector('dialog.frame-stalled, #boot[data-error]')) return true;
  const boot = document.getElementById('boot'), menu = boot?.querySelector('nav');
  return boot && !boot.hidden && !boot.hasAttribute('data-loading') && document.body.hasAttribute('data-boot') && !document.body.hasAttribute('data-battle')
    && !menu.inert && ['explore', 'battle'].every(mode => menu.querySelector(`[data-entry=${mode}]`)?.checkVisibility({ visibilityProperty: true }));
};

/** 첫 화면의 두 단추를 누를 수 있을 때까지 기다린다. 준비에 실패했거나 화면이 멈췄으면 바로 끝낸다. */
export async function homeReady(page, wait = limit) {
  await page.waitForFunction(menuUp, null, wait);
  assert.equal(await page.locator('#boot[data-error]').count(), 0, '첫 화면이 열리지 않았다');
  assert.equal(await page.locator('dialog.frame-stalled').count(), 0, '화면이 멈췄습니다');
}

/** 첫 화면에서 모드를 고르기 전에 나온 판의 주소들. 견줄 옛 판에는 첫 화면의 문과 나가기 단추가 없어 지도 주소로 연다. `LQ_BEFORE_ENTRY=http://localhost:5001,…` 에 적은 판에만 쓰고, 적지 않은 판은 모두 첫 화면을 거친다. */
export const beforeEntry = origin => (process.env.LQ_BEFORE_ENTRY ?? '').split(',').filter(Boolean).some(old => new URL(old).origin === new URL(origin).origin);

/** 첫 화면을 연다. `query` 에는 debug, seed, measure 처럼 지도와 상관없는 값만 적는다. 구운 폴더를 그대로 여는 서버는 `/` 에 첫 화면이 없어 `path` 를 `homePage` 로 준다. */
export async function openHome(page, origin, query = '', { path = '/', wait } = {}) {
  await page.goto(new URL(path, origin).href + (query && '?' + query), { waitUntil: 'domcontentloaded' });
  await homeReady(page, wait);
}
export const homePage = '/game-map/home.html';

/** 지도나 전투의 주소를 바로 열어도 첫 화면이 뜨는지 본다. */
export async function refuseAddress(page, address) {
  await page.goto(address, { waitUntil: 'domcontentloaded' });
  await homeReady(page);
  checkHomeAddress(page.url());
}

/** 첫 화면에서 도시를 고른다. */
export async function chooseCity(page, city, { press = click } = {}) {
  const turn = page.locator('.boot-turn');
  if (await turn.getAttribute('data-city') !== city) await press(turn);
  await page.waitForFunction(city => document.querySelector('.boot-turn').dataset.city === city, city, limit);
}

/** 둘러보기의 지도가 보이고 나가기 단추를 누를 수 있을 때까지 기다린다. */
export async function exploreReady(page, view = '3d', wait = limit) {
  await page.waitForFunction(view => {
    if (document.querySelector('dialog.frame-stalled, #boot[data-error], #overlay[data-error]')) return true;
    const { body } = document;
    return !body.hasAttribute('data-boot') && !body.hasAttribute('data-battle') && document.getElementById('scene')?.dataset.mode === view && document.getElementById('overlay')?.hidden
      && ![...document.querySelectorAll('[data-loading]:not([hidden])')].some(screen => screen.checkVisibility({ visibilityProperty: true }))
      && !document.querySelector('[data-entry][aria-busy=true]') && document.getElementById('go-home')?.checkVisibility();
  }, view, wait);
  assert.equal(await page.locator('dialog.frame-stalled, #boot[data-error], #overlay[data-error]').count(), 0, '둘러보기가 열리지 않았다');
  const { searchParams } = new URL(page.url());
  assert.ok(!searchParams.has('battle') && !searchParams.has('operation'), '둘러보기의 주소에 전투가 남았다');
}

/** 첫 화면에서 `둘러보기`를 누른다. `city` 를 주지 않으면 첫 화면이 고른 도시로 간다. */
export async function chooseExplore(page, { city, view, press = click } = {}) {
  if (city) await chooseCity(page, city, { press });
  await press(page.locator('#boot [data-entry=explore]'));
  await exploreReady(page, view);
}

/** 자리, 구역, 시각이 적힌 둘러보기를 연다. 코스 링크(`run`)를 받은 사람처럼 첫 화면을 거쳐 `둘러보기`를 누른다. 다른 값은 링크에 적은 그대로 둘러보기에 남는다. `open(길)` 은 주소를 여는 방법이 따로 있는 검사가 준다. */
export async function openPlace(page, origin, query, { press = click, open = path => page.goto(origin + path, { waitUntil: 'domcontentloaded' }) } = {}) {
  const link = new URLSearchParams(query);
  assert.ok(!link.has('battle') && !link.has('operation'), '둘러보기의 링크에는 전투를 적지 않는다');
  if (!link.has('run')) link.set('run', 'screen-check');
  await open('/game-map/index.html?' + link);
  await homeReady(page);
  checkHomeAddress(page.url());
  await chooseExplore(page, { view: link.get('view') ?? '3d', press });
}

/** 브라우저 안에서 돈다. 전투가 화면에 섰거나 여는 데 실패했으면 참이다. */
export const battleUp = inspect => {
  if (document.querySelector('dialog.frame-stalled, #boot[data-error], #overlay[data-error]')) return true;
  const up = document.body.hasAttribute('data-battle') && document.getElementById('boot')?.hidden !== false && !document.querySelector('.argos-operation[open], [data-entry][aria-busy=true]')
    && ![...document.querySelectorAll('[data-loading]:not([hidden])')].some(screen => screen.checkVisibility({ visibilityProperty: true }));
  // 손잡이는 전투가 서기 전에 걸린다. 화면에 선 뒤에도 없으면 기다려도 오지 않는다.
  if (up && inspect && !window.__battle) throw new Error('전투 검사 손잡이(__battle)가 없습니다. 운영 빌드에는 없으므로 npm run build:cheat 의 빌드를 여십시오.');
  return up && (!inspect || window.__battle.game && window.__battle.field.clock > 0);
};

/** 전투가 화면에 서고 단추의 일이 끝날 때까지 기다린다. `inspect` 면 전투의 시계가 흐르는지도 본다. 주소에 debug 가 있던 페이지에만 `__battle` 이 있다. */
export async function battleReady(page, { inspect = true, wait = limit } = {}) {
  await page.waitForFunction(battleUp, inspect, wait);
  assert.equal(await page.locator('dialog.frame-stalled, #boot[data-error], #overlay[data-error]').count(), 0, '전투가 열리지 않았다');
}

/** `위도, 경도` 와 가장 가까운 구역의 출발 자리. 좌표는 `region` 을 연 지도의 것이다. */
async function startNear([latitude, longitude], region = 'yongsan') {
  const index = JSON.parse(await readFile(new URL('../game-map/public/cities/seoul/tiles/index.json', import.meta.url), 'utf8')), frame = tileFrame(index, region), center = frame.point(longitude, latitude);
  return { frame, center, ...battleStart(frame, { region, city: { id: 'seoul' }, center }) };
}

/** 작전 지도에서 `위도, 경도` 와 가장 가까운 구역의 출발 자리를 눌러 출발점으로 삼는다. 지도에 놓인 장소 단추 둘의 자리로 축척을 재고, 휠로 당긴 뒤 누른다. */
async function pickOrigin(page, box, place) {
  const { frame, at: goal } = await startNear(place);
  const known = new Map(places.map(({ id, coords }) => [id, frame.point(coords.lng, coords.lat)]));
  const canvas = box.locator('.operation-map canvas');
  const read = async () => {
    const pins = (await box.locator('.operation-pins [data-place]').evaluateAll(pins => pins.map(({ dataset, style }) => ({ id: dataset.place, left: parseFloat(style.left), top: parseFloat(style.top) })))).filter(({ id }) => known.has(id));
    const [west, east] = [pins.reduce((a, b) => known.get(b.id)[0] < known.get(a.id)[0] ? b : a), pins.reduce((a, b) => known.get(b.id)[0] > known.get(a.id)[0] ? b : a)];
    const scale = (east.left - west.left) / (known.get(east.id)[0] - known.get(west.id)[0]), [x, z] = known.get(west.id);
    return { scale, x: west.left + (goal[0] - x) * scale, y: west.top + (goal[1] - z) * scale };
  };
  const before = await read(), corner = await canvas.boundingBox();
  await page.mouse.move(corner.x + before.x, corner.y + before.y);
  await page.mouse.wheel(0, -600);
  let near = before;
  for (let look = 0; look < 20 && near.scale < before.scale * 2; look++) { await page.waitForTimeout(100); near = await read(); }
  assert.ok(near.scale >= before.scale * 2, '작전 지도를 당기지 못했다');
  await canvas.click({ position: { x: near.x, y: near.y } });
  await page.waitForFunction(([x, y]) => { const { left, top } = document.querySelector('.argos-operation[open] .operation-origin').style; return Math.hypot(parseFloat(left) - x, parseFloat(top) - y) < 40; }, [near.x, near.y], limit);
}

/** 첫 화면에서 `아르고스 투입`을 누른다. 서울은 작전 화면에서 출발하고, 광주는 작전 화면 없이 시작한다.
 * `origin` 은 작전 지도에서 누를 출발점의 [위도, 경도], `plan` 은 길(short, middle, long), `session` 은 저장한 작전이 있을 때의 `이어서`(resume)나 `처음부터`(fresh)다. `resumes` 는 갑자기 닫힌 전투를 이어서 여는 때라 작전 화면이 없다. */
export async function chooseBattle(page, { city = 'seoul', origin, plan, session, resumes = false, inspect = true, press = click, wait = limit } = {}) {
  if (city !== 'seoul' || await page.locator('.boot-turn').count()) await chooseCity(page, city, { press });
  await press(page.locator('#boot [data-entry=battle]'));
  if (city === 'seoul' && !resumes) {
    const box = page.locator('.argos-operation[open]');
    await box.locator('[data-go]:enabled').waitFor(wait);
    if (origin) await pickOrigin(page, box, origin);
    if (plan) await press(box.locator(`[data-plan="${plan}"]`));
    if (session) {
      const choice = box.locator(`[data-${session}]`);
      await press(choice);
      assert.equal(await choice.getAttribute('aria-pressed'), 'true', '작전 화면에서 고른 것이 눌리지 않았다: ' + session);
    }
    await press(box.locator('[data-go]:enabled'));
  }
  await battleReady(page, { inspect, wait });
}

/** `메인화면으로 나가기`가 화면의 오른쪽 위에 있고, 44px 이상이고, 그 자리를 누르면 맨 위에 있는지 본다. */
export async function checkHomeKey(page) {
  const key = await page.locator('#go-home').evaluate(button => {
    const { left, right, top, bottom, width, height } = button.getBoundingClientRect();
    return { left, right, top, bottom, width, height, shown: button.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
      hit: button.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2)), screen: [innerWidth, innerHeight], text: button.textContent.trim() };
  });
  const told = JSON.stringify(key), [wide, high] = key.screen;
  assert.equal(key.text, '메인화면으로 나가기', told);
  assert.ok(key.shown && key.hit, '나가기 단추가 보이지 않거나 다른 것에 덮였다 ' + told);
  assert.ok(key.width >= 44 && key.height >= 44, '나가기 단추가 작다 ' + told);
  assert.ok(key.left >= 0 && key.top >= 0 && key.right <= wide && key.bottom <= high, '나가기 단추가 화면을 벗어났다 ' + told);
  assert.ok(wide - key.right < key.left && wide - key.right <= 80 && key.top <= Math.min(80, high / 3), '나가기 단추가 오른쪽 위에 있지 않다 ' + told);
  return key;
}

/** 둘러보기에서 첫 화면으로 나간다. 전투로 바로 가는 단추가 없는지도 본다. */
export async function goHome(page, { press = click, wait = limit } = {}) {
  assert.equal(await page.locator('#mode-switch, [data-exit=explore]').count(), 0, '두 모드를 바로 바꾸는 단추가 있다');
  await checkHomeKey(page);
  await press(page.locator('#go-home'));
  await homeReady(page, wait);
  checkHomeAddress(page.url());
}

/** 광주의 `아르고스 투입`은 정해진 주소의 새 페이지를 열어 debug 가 붙지 않는다. 단추로 연 전투의 입장이 허가된 뒤에 재는 값만 주소에 더한다.
 * 허가되지 않은 페이지에는 전투의 주소가 없으므로 아무것도 하지 않는다. 페이지를 열기 전에 부른다. */
export const inspectChosenBattle = (page, query = 'debug&seed=2') => page.addInitScript(query => {
  const watch = new MutationObserver(() => {
    if (!document.body?.hasAttribute('data-entry-ready')) return;
    watch.disconnect();
    const address = new URLSearchParams(location.search);
    if (!address.has('battle')) return;
    for (const [name, value] of new URLSearchParams(query)) if (!address.has(name)) address.set(name, value);
    history.replaceState(history.state, '', '?' + address);
  });
  watch.observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-entry-ready'] });
}, query);

/** `inspectChosenBattle` 과 같지만 게임이 주소에서 시각을 읽기 전에 더하므로 `light=day` 도 듣는다. 첫 장부터 정한 시각으로 재는 검사만 쓴다.
 * 게임은 입장을 허가한 전투의 페이지에서만 남긴 전투를 찾고(main.js 의 returnBattle), 그 바로 뒤에 주소를 읽는다. 거부된 페이지는 그때 이미 첫 화면의 주소다. 페이지를 열기 전에 부른다. */
export const measureChosenBattle = (page, query) => page.addInitScript(query => {
  const { getItem } = Storage.prototype;
  Storage.prototype.getItem = function (name) {
    if (/^lq:argos-return(:|$)/.test(name)) {
      const address = new URLSearchParams(location.search);
      if (address.has('battle')) {
        Storage.prototype.getItem = getItem;
        for (const [key, value] of new URLSearchParams(query)) if (!address.has(key)) address.set(key, value);
        history.replaceState(history.state, '', '?' + address);
      }
    }
    return getItem.call(this, name);
  };
}, query);

/** 주소의 `light=day` 가 가리키던 시각(sun-path.js). */
export const daylight = '13:51';

/** 첫 화면에서 막 들어와 `now` 분을 가리키는 시계를 오늘의 `HH:MM` 으로 돌릴 휠(px). 10px 이 1분이고, 위로 굴리면 앞으로 간다. */
export function clockWheel(clock, now) {
  const [hour, minute] = clock.split(':').map(Number), target = hour * 60 + minute;
  return { target, wheel: -((clockNow().day - openingDay) * 1440 + target - now) * 10 };
}

/** 화면의 시계를 휠로 돌려 오늘의 `HH:MM` 에 맞춘다. 첫 화면에서 막 들어온 전투의 시계에만 쓴다. */
export async function turnClock(page, clock) {
  const dial = page.locator('#timeline .time-dial'), { day } = clockNow(), { target, wheel } = clockWheel(clock, Number(await dial.getAttribute('aria-valuenow'))), box = await page.locator('#timeline').boundingBox();
  assert.ok(box, '시계가 보이지 않는다');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel(0, wheel);
  await page.waitForFunction(target => Math.abs(Number(document.querySelector('#timeline .time-dial').getAttribute('aria-valuenow')) - target) <= 1, target, { timeout: 15000 });
  assert.ok((await dial.getAttribute('aria-description')).includes(clockText(sunAt(day, 720).rise)), '시계가 오늘로 가지 않았다');
}

/** 전투의 전차를 `위도, 경도` 로 옮기고 둘레의 조각이 모두 설 때까지 기다린다. `shift` 는 그 자리에서 더 옮길 거리(m)다. */
export async function moveTank(page, [latitude, longitude], { yaw = Math.PI, shift = [0, 0] } = {}) {
  await page.evaluate(([latitude, longitude, yaw, [dx, dz]]) => {
    const battle = window.__battle, [x, z] = battle.world.frame.point(longitude, latitude);
    battle.field.lockDrive(true);
    battle.position({ at: [x + dx, z + dz], yaw });
  }, [latitude, longitude, yaw, shift]);
  const under = () => { const { field, tankRoot: { position: { x, z } } } = window.__battle; return field.ready2(x, z); };
  await page.waitForFunction(under, null, { timeout: 60000 }).catch(() => assert.fail('옮긴 자리의 지도 조각이 서지 않았다'));
  let quiet = 0;
  for (const end = Date.now() + 25000; quiet < 3 && Date.now() < end;) {
    await page.waitForTimeout(500);
    quiet = await page.evaluate(() => [...window.__battle.field.tiles.values()].every(tile => tile.state === 'built')) ? quiet + 1 : 0;
  }
  await page.evaluate(() => { window.__battle.field.lockDrive(false); });
}

/** 전차를 `위도, 경도` 와 가장 가까운 구역의 출발 자리에 똑같이 세운다. 작전 지도에서 고른 출발점은 가까운 길로 몇 m 옮겨지므로, 두 판을 같은 자리에서 견주는 검사만 부른다. */
export async function moveToStart(page, place) {
  const { at, center, yaw } = await startNear(place);
  await moveTank(page, place, { yaw, shift: [at[0] - center[0], at[1] - center[1]] });
}

/** 전차에서 가까운 건물 가운데 `count` 채를 무너뜨리고 열쇠를 돌려준다. 모형을 읽는 중인 건물은 바로 무너지지 않아 둘을 더 고르고, 선 것은 다시 때린다. */
export async function toppleBuildings(page, count, { ms = 40000 } = {}) {
  await page.evaluate(most => {
    const { field, tankRoot } = window.__battle, { x, z } = tankRoot.position, far = b => Math.hypot(b.x - x, b.z - z);
    window.felling = field.near(x, z, 145).filter(b => !b.isDeck && !b.lasting && !b.over && b.tile.state === 'built' && b.state === 'intact').sort((a, b) => far(a) - far(b)).slice(0, most);
  }, count + 2);
  const before = await page.evaluate(() => window.felling.map(({ key, state, hp, maxHp }) => ({ key, state, hp, maxHp })));
  let fell;
  const from = Date.now();
  do {
    fell = await page.evaluate(() => {
      const { tankRoot, game } = window.__battle;
      for (const b of window.felling) if (b.state === 'intact') game.damageBuilding(b, b.maxHp * 4, new tankRoot.position.constructor(b.x, b.baseY + 3, b.z));
      return window.felling.filter(b => b.state === 'ruined' && b.rubbleMesh?.userData.scraps?.some(Boolean)).map(b => b.key);
    });
    await page.waitForTimeout(500);
  } while (fell.length < count && Date.now() - from < ms);
  assert.ok(fell.length >= count, `건물 ${count}채가 무너지지 않았다: ${fell.length}채`);
  // 늦게 무너지기 시작한 건물까지 목록에 넣어, 뒤에서 한 채도 빠뜨리지 않고 견준다.
  await page.waitForFunction(() => window.felling.every(b => b.state !== 'collapsing'), null, { timeout: 30000 });
  const keys = await page.evaluate(() => window.felling.filter(b => b.state === 'ruined').map(b => b.key));
  return { keys, before: before.filter(b => keys.includes(b.key)) };
}

/** 열쇠로 찾은 건물의 상태. `fallen` 은 지도가 무너진 건물로 적었는지, `drawn` 은 합친 메쉬에 남은 꼭짓점의 몫이다. 페이지가 배열을 놓았으면 읽지 않고 `undefined` 다. */
export const buildingState = (page, keys) => page.evaluate(keys => {
  const { field, hooks } = window.__battle, found = [];
  for (const tile of field.tiles.values()) for (const b of tile.houses ?? []) {
    if (!keys.includes(b.key)) continue;
    let all = 0, kept = 0;
    for (const { at, start, count } of tile.owned?.get(b.id) ?? []) {
      if (at.resting || !at.array) continue;
      for (let i = start * 3; i < (start + count) * 3; i += 3) { all++; if (at.array[i] || at.array[i + 1] || at.array[i + 2]) kept++; }
    }
    found.push({ key: b.key, tile: tile.state, state: b.state, whole: b.hp === b.maxHp, rubble: Boolean(b.rubbleMesh?.userData.scraps?.some(Boolean)), fallen: Boolean(hooks.fallen.get(tile.id)?.has(b.id)), drawn: all ? kept / all : undefined });
  }
  return found;
}, keys);

// `잔해` 는 바닥에 놓인 덩어리까지, `무너짐` 은 건물이 사라진 것까지만 본다. 여러 채를 부수면 오래된 덩어리가 새 잔해에 자리를 내준다.
const settled = {
  무너짐: b => b.tile === 'built' && b.state === 'ruined' && b.fallen && (b.drawn === undefined || b.drawn < .05),
  원형: b => b.tile === 'built' && b.state === 'intact' && b.whole && !b.rubble && !b.fallen && (b.drawn === undefined || b.drawn > .99),
  잔해: b => b.tile === 'built' && b.state === 'ruined' && b.rubble && b.fallen && (b.drawn === undefined || b.drawn < .05),
};
/** 열쇠의 건물이 모두 `원형`, `잔해`, `무너짐` 가운데 정한 모습이 될 때까지 기다린다. 조각을 다시 짓는 시간을 준다. 한 채라도 다르면 그 상태를 적고 실패한다. */
export async function expectBuildings(page, keys, shape, when, ms = 60000) {
  assert.ok(keys.length, '견줄 건물이 없다');
  let now;
  for (const end = Date.now() + ms; ; await page.waitForTimeout(500)) {
    now = await buildingState(page, keys);
    if (now.length === keys.length && now.every(settled[shape])) return now;
    if (Date.now() > end) break;
  }
  assert.fail(`${when}: 건물이 ${shape}이 아니다. 찾은 ${now.length}/${keys.length}채 ${JSON.stringify(now.filter(b => !settled[shape](b)))}`);
}

// 정본: [새 그래픽을 넣는 조건](../design/RENDERING-STRATEGY-CANON.md#새-그래픽을-넣는-조건)
// 치트 빌드를 Chrome으로 열어 정한 자리에서 한 장에 그리는 삼각형과 드로우콜을 세고 운영판의 기록과 견준다. 하나라도 늘면 실패한다.
// 시간은 재지 않으므로 다른 일과 나란히 돌 수 있다. 시간은 check-map-frames.mjs 와 기기에서 잰다.
// 장면은 `__battle` 로 만들므로 운영 빌드는 셀 수 없다. 먼저 npm run build:cheat 를 돌린다.
// node verification/check-draw-budget.mjs                 .local-data/cheat-build 를 verification/draw-budget/production.json 과 견준다
// node verification/check-draw-budget.mjs --dist=<폴더>    그 폴더에 구운 판을 견준다
// node verification/check-draw-budget.mjs --save          줄어든 자리만 새 기준으로 적는다. 늘어난 값은 적히지 않는다
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launchBrowser } from './browser.mjs';
import { countInPage } from './draw-budget/count.mjs';
import { grown, lowered, total } from './draw-budget/judge.mjs';
import { scenes } from './draw-budget/places.mjs';
import { serveBuild } from './draw-budget/serve.mjs';
import { chooseBattle, homePage, inspectChosenBattle, openHome, openPlace, turnClock } from './mode-entry.mjs';
import { skipOpening } from './skip-opening.mjs';

const root = new URL('..', import.meta.url).pathname, record = new URL('draw-budget/production.json', import.meta.url);
const value = name => process.argv.find(arg => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const dist = value('dist') ?? join(root, '.local-data/cheat-build'), pictures = value('pictures'), found = {}, faults = [];
if (!existsSync(join(dist, 'game-map/index.html'))) throw new Error(`치트 빌드가 없습니다. npm run build:cheat 를 먼저 실행하세요: ${dist}`);
if (pictures) mkdirSync(pictures, { recursive: true });

const { origin, close } = await serveBuild([dist, join(root, 'public')]);
const browser = await launchBrowser({ gpu: true, args: ['--use-angle=metal', '--mute-audio'] });

/** 아이패드 크기로 첫 화면을 열고 장면의 모드를 골라 자리마다 센다. */
async function visit({ city, battle, explore, stops }) {
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: 'ko-KR', serviceWorkers: 'block' });
  await context.addInitScript(countInPage);
  await context.addInitScript(skipOpening);
  const page = await context.newPage(), press = target => target.tap();
  page.on('pageerror', error => faults.push(`${stops[0].name}: ${String(error).slice(0, 200)}`));
  if (explore) await openPlace(page, origin, explore, { press });
  else {
    if (city === 'gwangju') await inspectChosenBattle(page);
    await openHome(page, origin, 'debug&seed=2', { path: homePage });
    await chooseBattle(page, { city, press });
    await turnClock(page, battle);
  }
  if (battle) await page.evaluate(() => {
    const { late, field, game, renderer } = window.__battle;
    window.__nameDrawn(renderer);
    late.enemyFireEnabled = false;
    field.advanceWave = () => {};
    field.lockDrive(true);
    game.clearAllEnemies?.();
  });
  for (const { name, at, ruin, views } of stops) {
    if (at) await page.evaluate(at => { const { world, field } = window.__battle; window.__battle.position({ at: world.frame.point(...at), yaw: 0 }); field.lockDrive(true); }, at);
    if (ruin) await page.evaluate(ruinNearest, ruin);
    let first = true;
    for (const view of views) {
      if (battle) await page.evaluate(({ distance, pitch }) => Object.assign(window.__battle.late, { tgtDist: distance, tgtPitch: pitch }), view);
      // 옮긴 자리의 조각을 다 짓고 부순 것이 가라앉은 뒤에 센다.
      await page.waitForTimeout(first ? 14_000 : 5000);
      first = false;
      const key = `${name} ${view.name}`.trim();
      found[key] = await page.evaluate(() => window.__countDrawn(20));
      if (pictures) await page.screenshot({ path: join(pictures, key.replaceAll(' ', '-') + '.jpg'), type: 'jpeg', quality: 80 });
    }
  }
  await context.close();
}

/** 페이지 안에서 돈다. 전차에서 가까운 건물부터 `count` 채를 무너뜨리고 다 주저앉을 때까지 기다린다. */
async function ruinNearest(count) {
  const { field, game, tankRoot } = window.__battle, { x, z } = tankRoot.position, far = each => Math.hypot(each.x - x, each.z - z), until = performance.now() + 40_000;
  const chosen = field.near(x, z, 260).filter(each => !each.isDeck && !each.lasting && !each.over && each.tile.state === 'built' && each.state === 'intact').sort((a, b) => far(a) - far(b)).slice(0, count);
  if (chosen.length < count) throw new Error(`부술 건물이 ${chosen.length}채뿐입니다.`);
  while (chosen.some(each => each.state !== 'ruined')) {
    if (performance.now() > until) throw new Error('건물이 40초 안에 다 무너지지 않았습니다.');
    for (const each of chosen) if (each.state === 'intact') game.damageBuilding(each, each.maxHp * 4, new tankRoot.position.constructor(each.x, each.baseY + 3, each.z));
    await new Promise(resolve => setTimeout(resolve, 500));
  }
}

try { await Promise.all(scenes.map(visit)); } finally { await browser.close(); close(); }

const tidy = Object.fromEntries(Object.entries(found).map(([view, kinds]) => [view, Object.fromEntries(Object.entries(kinds).map(([kind, row]) => [kind, { triangles: Math.round(row.triangles), calls: +row.calls.toFixed(2) }]))]));
const production = existsSync(record) ? JSON.parse(readFileSync(record)) : {}, text = ({ triangles, calls }) => `${(triangles / 1e4).toFixed(1)}만 삼각형 · ${calls.toFixed(0)}콜`;
for (const [view, kinds] of Object.entries(tidy)) console.log(view.padEnd(24), production[view] ? text(total(production[view])) + ' → ' : '', text(total(kinds)));
if (value('out')) writeFileSync(value('out'), JSON.stringify(tidy));
const unrecorded = Object.keys(tidy).filter(view => !production[view]);
if (unrecorded.length && !process.argv.includes('--save')) { console.error('운영판의 기록이 없는 자리: ' + unrecorded.join(', ')); process.exitCode = 1; }
if (faults.length) { console.error('페이지 오류\n' + faults.join('\n')); process.exitCode = 1; }
const worse = grown(production, tidy);
for (const { view, missing, over, kinds } of worse) {
  console.error(missing ? `${view}: 세지 못했습니다.` : `${view}: ${over.map(each => ({ triangles: '삼각형', calls: '드로우콜' })[each]).join('과 ')}이 운영판보다 늘었습니다.`);
  for (const { kind, more } of kinds ?? []) console.error(`  ${kind}  +${over[0] === 'triangles' ? (more / 1e4).toFixed(2) + '만' : more.toFixed(1) + '콜'}`);
}
if (worse.length) process.exitCode = 1;
if (process.argv.includes('--save') && !faults.length) { writeFileSync(record, JSON.stringify(lowered(production, tidy), null, 1) + '\n'); console.log('기준을 적었습니다.'); }

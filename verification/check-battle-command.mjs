// 정본: [명령 메뉴](../design/BATTLE-CANON.md#명령-메뉴) · 안내: [지도 전투 조작](../game-mode/README.md#지도-전투-조작)
// `__battle` 을 읽으므로 치트 빌드가 필요하다. npm run build:cheat 뒤 npm run cheat 가 연 주소를 인수로 넣는다.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { launchBrowser } from './browser.mjs';
import { leaveBattle } from './leave-battle.mjs';
import { chooseBattle, daylight, homePage, inspectChosenBattle, openHome, turnClock } from './mode-entry.mjs';
import { SETTLE_MS } from '../game-map/src/battle/command-input.js';
import rafale from '../game-mode/src/enemies/units/fra-rafale.json' with { type: 'json' };

const cell = (page, direction) => page.locator(`#battle-command button[data-direction=${direction}]`);
const hidden = page => page.locator('#battle-command').waitFor({ state: 'hidden' });
const modes = page => page.evaluate(() => ({ ...window.__battle.game.turretModes }));

async function key(page, code) {
  await page.keyboard.down(code);
  await page.keyboard.up(code);
}

async function open(page) {
  await key(page, 'Tab');
  assert.ok(await page.locator('#battle-command').isVisible());
}

export async function checkCommand(page, origin) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await inspectChosenBattle(page);
  await openHome(page, origin, 'debug&seed=2', { path: homePage });
  await chooseBattle(page, { city: 'gwangju' });
  await turnClock(page, daylight);
  await page.waitForFunction(() => window.__battle?.field.clock > .1, {}, { timeout: 90000 });

  await open(page);
  await key(page, 'Escape');
  await hidden(page);
  await open(page);
  await page.mouse.click(20, 200);
  await hidden(page);

  await open(page);
  await cell(page, 'down').click();
  await page.waitForTimeout(SETTLE_MS); // 화면이 바뀐 직후의 누름은 받지 않는다
  await cell(page, 'down').click();
  await hidden(page);
  assert.equal(await page.evaluate(() => window.__battle.field.driveLocked()), true);
  await page.waitForFunction(() => window.__battle.field.driven());

  await page.evaluate(() => {
    const { field, game, late, tankRoot } = window.__battle;
    field.tour.fight = false;
    late.enemyFireEnabled = false;
    game.clearAllEnemies();
    const { x, y, z } = tankRoot.position, yaw = tankRoot.rotation.y;
    for (const [kind, distance, elevation] of [['heavy', 43, 0], ['air', 54, 11]]) {
      const enemy = game.addEnemyInstance({
        kind, stationary: true, exhibit: true,
        x: x + distance * Math.sin(yaw), z: z + distance * Math.cos(yaw), y: y + elevation,
      });
      enemy.hp = enemy.maxHp = 10000;
    }
    const count = window.battleTestShots = {};
    const shot = field.onShot;
    field.onShot = (kind, fromEnemy) => {
      if (kind === 'main' && !fromEnemy && late.mainTarget) {
        const target = late.mainTarget.isJet ? 'jet' : late.mainTarget.kind;
        count[target] = (count[target] ?? 0) + 1;
      }
      shot(kind, fromEnemy);
    };
  });

  await page.waitForFunction(spec => {
    const { game, tankRoot } = window.__battle;
    const yaw = tankRoot.rotation.y, jet = game.spawnFighterJetSortie(0, { spec, angle: yaw, outside: () => true });
    if (!jet) return false;
    const { x, y, z } = tankRoot.position;
    const px = x + 62 * Math.sin(yaw), pz = z + 62 * Math.cos(yaw);
    // 주포 사거리에서 전투기의 속도를 낮춰 같은 표적을 계속 관측한다.
    jet.hp = jet.maxHp = 10000;
    jet.jetSpeed = .03;
    jet.jetProgress = -100;
    jet.jetAim.set(px + 100 * jet.jetDir.x, y, pz + 100 * jet.jetDir.z);
    jet.jetPulloutAlt = y + 15 - 104 * (88 / 233) ** 1.35;
    return true;
  }, rafale, { timeout: 30000 });

  await page.keyboard.down('Tab');
  await key(page, 'd');
  await key(page, 'd');
  await page.keyboard.up('Tab');
  await hidden(page);
  assert.ok(Object.values(await modes(page)).every(mode => mode === 'ground'));
  await page.waitForFunction(() => window.battleTestShots.heavy > 0);
  assert.equal(await page.evaluate(() => window.battleTestShots.air), undefined);
  assert.equal(await page.evaluate(() => window.battleTestShots.jet), undefined);

  await open(page);
  await cell(page, 'right').click();
  assert.ok(await cell(page, 'right').evaluate(button => button.classList.contains('active')));
  await page.waitForTimeout(SETTLE_MS);
  await cell(page, 'down').click();
  const main = page.locator('.command-weapons button').first();
  await page.waitForTimeout(SETTLE_MS);
  await main.click();
  assert.match(await main.innerText(), /공중/u);
  await key(page, 'ArrowLeft');
  assert.match(await main.innerText(), /지상/u);
  await key(page, 'ArrowRight');
  assert.match(await main.innerText(), /공중/u);
  await key(page, 'Tab');
  await hidden(page);
  const heavy = await page.evaluate(() => window.battleTestShots.heavy);
  assert.equal((await modes(page)).main, 'air');
  assert.equal((await modes(page)).pod, 'ground');
  await page.waitForFunction(() => window.battleTestShots.air > 0);
  await page.evaluate(() => {
    const helicopter = window.__battle.game.enemies.find(enemy => enemy.kind === 'air' && !enemy.isJet);
    window.__battle.game.damageEnemy(helicopter, helicopter.hp + 1, helicopter.root.position);
  });
  await page.waitForFunction(() => window.battleTestShots.jet > 0);
  assert.equal(await page.evaluate(() => window.battleTestShots.heavy), heavy);

  assert.deepEqual(errors, []);
  assert.deepEqual(await page.evaluate(() => window.__battle.field.stats.errors), []);
  const shots = await page.evaluate(() => ({ ...window.battleTestShots }));
  await leaveBattle(page);
  assert.deepEqual(errors, []);
  return shots;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  assert.ok(process.argv[2], 'npm run cheat 가 연 치트 빌드의 주소를 입력하세요.');
  const browser = await launchBrowser({ gpu: true, headless: false, args: ['--use-angle=metal', '--mute-audio'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await checkCommand(page, process.argv[2]);
    console.log('탭 유지, 화면 칸, 포탑별 선택과 지상·공중 주포 발사를 확인했습니다.');
  } finally { await browser.close(); }
}

// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { sharedSeoul } from './shared-seoul.mjs';
import { journal, touchJournal } from './argos-journal.mjs';
import { loop, waitForFlight } from './argos-loop.mjs';
import { checkStory, pauseAndCheck, readProgress } from './argos-checkpoint.mjs';
import { nightStreets } from './road-stream.mjs';
import { deployScenes, railScenes, returnScenes } from './field-scenes.mjs';
import { measureEffects } from './sound.mjs';
import { SETTLE_MS } from '../../game-map/src/battle/command-input.js';
import { leaveBattle } from '../leave-battle.mjs';
import { checkHomeAddress, chooseBattle, daylight, goHome, homeReady, inspectChosenBattle, openPlace, turnClock } from '../mode-entry.mjs';

const specFolder = new URL('../../game-mode/src/enemies/units/', import.meta.url);
const units = readdirSync(specFolder).filter(x => x.endsWith('.json')).map(file =>
  JSON.parse(readFileSync(new URL(file, specFolder))).id).sort();
// 시험실에 함께 서는 호위전차 네 대와 수송 장비(game-mode/src/escort/exhibit.js).
const escorts = ['ht01-agl', 'ht01-cram', 'ht01-hmg', 'ht01-kashtan', 'molot', 'molot-drop'];
const exhibits = [...units, ...escorts].sort();
const map = '/game-map/index.html?';
const setting = 'lq-game-mode-sound';
const report = page => page.evaluate(() => {
  const b = window.__battle;
  const { seconds, spawned, shots, hits, kills, waves, errors, seed, tankStuck, lost, noSpawn } = b.field.report();
  return { seconds, spawned, shots, hits, kills, waves, errors, seed, tankStuck, lost, noSpawn,
    x: b.tankRoot.position.x, z: b.tankRoot.position.z, clock: b.field.clock,
    ready: b.field.ready, group: b.field.waves.number, frame: b.renderer.info.render.frame,
    GL: b.renderer.getContext().isContextLost(), direct: b.field.driveLocked() };
});
const total = counts => Object.values(counts).reduce((a, b) => a + b, 0);
const visible = async (page, selector) => page.locator(selector).waitFor({ state: 'visible' });
const moving = page => page.waitForFunction(() =>
  window.__battle?.field.ready && window.__battle.field.clock > 1 && document.querySelector('#overlay').hidden, null,
  { timeout: 90000 });
const twoD = page => page.waitForFunction(() =>
  document.querySelector('#scene')?.dataset.mode === '2d' && document.querySelector('#scene canvas')?.width > 100);
const twoFrames = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

async function explore({ page, start, record, capture }) {
  await openPlace(page, undefined, 'city=gwangju&view=2d&light=day', { open: start });
  await twoD(page);
  const openSound = async () => {
    await page.locator('.place-name').click();
    await page.locator('.place-sound').click();
    await visible(page, '#map-sound[open]');
  };
  await openSound();
  const music = page.locator('#map-volume-music');
  await music.press('Home');
  await music.press('ArrowRight');
  await page.getByRole('button', { name: '효과음 끄기', exact: true }).click();
  const read = () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), setting);
  const after = await read();
  record('설정 변경', after);
  assert.deepEqual(after, { music: 0.01, sfx: 1, musicMute: false, sfxMute: true });
  await capture('mix');
  // 새로고침하면 첫 화면이 뜬다. 거기서 다시 골라 들어간 지도에 음량이 남아 있어야 한다.
  await page.reload({ waitUntil: 'domcontentloaded' });
  await homeReady(page);
  checkHomeAddress(page.url());
  await openPlace(page, undefined, 'city=gwangju&view=2d&light=day', { open: start });
  await twoD(page);
  await openSound();
  assert.equal(await music.inputValue(), '1');
  await page.getByRole('button', { name: '효과음 켜기', exact: true }).click();
  assert.deepEqual(await read(), { ...after, sfxMute: false });
  await page.locator('#map-sound header button').click();
  await page.locator('.place-close').click();
  await page.locator('.tools [data-mode="3d"]').click();
  await page.waitForFunction(() => document.querySelector('#scene')?.dataset.mode === '3d' && document.querySelector('#overlay').hidden, null, { timeout: 90000 });
  await twoFrames(page);
  await capture('3d');
  await page.locator('.tools [data-mode="2d"]').click();
  await twoD(page);
  record('다시 열기', { music: await music.inputValue(), mode: '2D → 3D → 2D' });
  await page.mouse.move(195, 400);
  await goHome(page);
  record('메인화면으로 나가기', page.url());
}

async function command(page, first, second) {
  await page.keyboard.press('Tab');
  const menu = page.locator('#battle-command');
  await menu.waitFor({ state: 'visible' });
  await menu.locator('[data-direction="' + first + '"]').click();
  await page.waitForTimeout(SETTLE_MS); // 화면이 바뀐 직후의 누름은 받지 않는다
  await menu.locator('[data-direction="' + second + '"]').click();
  // 선택 표시는 250ms에 사라져도 직전 선택의 연속 누름을 거르는 시간은 남아 있다.
  await Promise.all([menu.waitFor({ state: 'hidden' }), page.waitForTimeout(SETTLE_MS)]);
}

async function drive({ page, record, capture }, rate) {
  await moving(page);
  const first = await report(page);
  record('전투 진입', first);
  assert.equal(first.seed, 2);
  assert.equal(first.GL, false);
  await command(page, 'down', 'down');
  assert.equal((await report(page)).direct, true);
  await command(page, 'left', 'up');
  assert.ok(await page.locator('[data-cam="aerial"].active').count());
  await capture('view');
  await command(page, 'down', 'up');
  assert.equal((await report(page)).direct, false);
  const sound = await page.evaluate(measureEffects);
  record('전투 효과음 출력', sound);
  console.log('전투 효과음 출력', JSON.stringify(sound));
  assert.ok(sound.state === 'running' && sound.seconds >= 1 && sound.nonSilent >= 3 && sound.peak > 0.001,
    '전투 효과음 출력 신호 미확인');
  // Advance only the game's existing tick loop. Never clear enemies, set HP, force a wave or write progress.
  await page.evaluate(n => { window.__battle.rate = n; }, rate);
  try {
    await page.waitForFunction(clock => {
      const b = window.__battle;
      return b.field.stats.errors.length || b.field.clock > clock + 90 ||
        b.field.clock > clock + 10 && b.field.waves.number >= 2;
    }, first.clock, { polling: 250, timeout: 120000 });
  } finally { await page.evaluate(() => { window.__battle.rate = 1; }); }
  const end = await report(page);
  end.travel = Math.hypot(end.x - first.x, end.z - first.z);
  record('자동 주행과 웨이브', end);
  await capture('drive');
  assert.deepEqual(end.errors, []);
  assert.ok(end.frame > first.frame && end.ready && !end.GL);
  assert.ok(end.travel > 2, '2m 이상 이동하지 못함');
  assert.ok(total(end.spawned) >= 10 && total(end.shots) > 0 && total(end.kills) > 0, '첫 웨이브 등장·사격·격파 미확인');
  assert.ok(end.group >= 2, '실제 2차 웨이브 미도달');
}

async function gwangju(ctx) {
  const { page, start, record } = ctx;
  await inspectChosenBattle(page);
  await start('/?debug&seed=2');
  await homeReady(page);
  await chooseBattle(page, { city: 'gwangju' });
  await turnClock(page, daylight);
  await drive(ctx, 4);
  await leaveBattle(page);
  record('메인화면으로 나가기', page.url());
}

async function argos(ctx) {
  const { page, start, record, capture } = ctx;
  await start('/?debug&seed=2');
  await waitForFlight(page);
  await page.locator('[data-entry=battle]').click();
  await visible(page, '.argos-operation [data-go]');
  await capture('plan');
  await page.locator('.argos-operation [data-go]').click();
  await drive(ctx, 4);
  const { story: live } = await page.evaluate(readProgress);
  assert.ok(live?.chapters.includes(1));
  assert.ok(live.heard.length + live.visited.length + live.scanned.length > 0, '기본 1장 밖에 실제 기록 없음');
  const { story: before } = await pauseAndCheck(page);
  checkStory(live, before);
  record('아르고스 기록', before);
  // 전투의 주소로 다시 열어도 첫 화면이 뜬다. 앞에 떠 있던 전투에서 다른 주소로 떠났으므로 작전 화면에서 `이어서`를 고른다.
  await start(map + 'city=seoul&view=3d&battle=1&light=day&seed=2&debug');
  await homeReady(page);
  checkHomeAddress(page.url());
  await chooseBattle(page, { session: 'resume' });
  await moving(page);
  const { story: again } = await page.evaluate(readProgress);
  checkStory(before, again);
  checkStory(before, (await page.evaluate(readProgress, true)).story);
  record('재진입', again);
}

async function lab({ start, page, record, capture }) {
  await start('/game-mode/index.html?debug');
  await page.waitForFunction(() => window.__lq?.renderer.info.render.frame > 2);
  await page.locator('#btn-lab').click();
  await visible(page, '#lab.open');
  const options = await page.locator('#lab-units [data-unit]').evaluateAll(all => all.map(el => el.dataset.unit));
  record('등록된 기종', { expected: exhibits, actual: options });
  assert.ok(units.length && units.every(Boolean));
  assert.deepEqual([...options].sort(), exhibits);
  const frames = [];
  for (const id of options) {
    const button = page.locator('#lab-units [data-unit="' + id + '"]');
    const previous = await page.evaluate(() => {
      const { scene, renderer } = window.__lq;
      const ids = [];
      // 전투기는 미리 만들어 숨겨 둔 모형을 켠다. 있는지가 아니라 보이게 됐는지를 센다.
      scene.traverseVisible(o => { if (o.isMesh) ids.push(o.id); });
      return { frame: renderer.info.render.frame, ids };
    });
    await button.click();
    await page.waitForFunction(n => window.__lq.renderer.info.render.frame > n + 1, previous.frame);
    // 강하는 하늘에서 시작해 몇 초 뒤에 모형이 보인다.
    if (id === 'molot-drop') await page.waitForFunction(before => {
      let shown = false;
      const existing = new Set(before);
      window.__lq.scene.traverseVisible(o => { shown ||= o.isMesh && !existing.has(o.id); });
      return shown;
    }, previous.ids, { timeout: 15000 });
    const sample = await page.evaluate(before => {
      const { renderer, scene } = window.__lq;
      const { frame, calls, triangles } = renderer.info.render;
      const existing = new Set(before);
      let newMeshes = 0;
      scene.traverseVisible(o => { if (o.isMesh && !existing.has(o.id)) newMeshes++; });
      return { id: document.querySelector('#lab-units .active')?.dataset.unit, calls, triangles, newMeshes, frame };
    }, previous.ids);
    frames.push(sample);
    assert.equal(sample.id, id);
    assert.ok(sample.triangles > 0 && sample.calls > 0 && sample.newMeshes > 0, id + " 모형 추가 실패");
  }
  record('전시 화면', frames);
  await capture('units');
  await page.locator('#lab-close').click();
  assert.equal(await page.locator('#lab.open').count(), 0);
}

export const plan = [
  { id: 'explore', title: '광주 탐색 전환과 음량 저장', conditions: { width: 390, height: 844, rate: 1 }, run: explore },
  { id: 'gwangju', title: '광주에서 시점 전환과 주행', conditions: { width: 1280, height: 800, seed: 2, rate: 4 }, run: gwangju },
  { id: 'argos', title: '서울 비행에서 작전·주행·재진입까지', conditions: { width: 1280, height: 800, seed: 2, rate: 4 }, run: argos },
  { id: 'shared', title: '신길동 탐색과 게임의 공용 지도 대조', conditions: { width: 1240, height: 784, seed: 1221, rate: 1 }, run: sharedSeoul },
  { id: 'streets', title: '서울 야간 주행 중 조각 교체와 건물 표시', conditions: { width: 1280, height: 800, seed: 1221, rate: 4 }, run: nightStreets },
  railScenes,
  returnScenes,
  deployScenes,
  journal,
  touchJournal,
  loop,
  { id: 'lab', title: '게임 시험실의 전체 기종 전시', conditions: { width: 1400, height: 900, rate: 1 }, run: lab },
];

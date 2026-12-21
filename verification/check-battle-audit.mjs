// 정본: [표적과 건카메라](../design/BATTLE-CANON.md#표적과-건카메라) · [전투 효과음과 불길](../design/BATTLE-CANON.md#전투-효과음과-불길)
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { launchBrowser } from './browser.mjs';

const [origin, output] = process.argv.slice(2);
assert.ok(origin, '빌드한 public/을 연 주소를 입력하세요.');
if (output) await mkdir(output, { recursive: true });
const browser = await launchBrowser({ gpu: true, headless: false, args: ['--use-angle=metal', '--mute-audio'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const capture = name => output && page.screenshot({ path: join(output, name + '.jpg'), quality: 82 });
  const at = path => new URL(path, origin).href;
  await page.goto(at('/game-map/index.html?city=gwangju&view=3d&battle=1&light=day&debug&seed=2'));
  await page.waitForFunction(() => window.__battle?.field.clock > .1, {}, { timeout: 90000 });
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  const sound = page.getByRole('dialog', { name: '소리' });
  await sound.getByRole('slider', { name: '음악' }).press('ArrowLeft');
  await sound.getByRole('slider', { name: '효과음' }).press('ArrowLeft');
  await sound.getByRole('button', { name: '음악 끄기' }).click();
  assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('lq-game-mode-sound'))),
    { music: .79, sfx: .99, musicMute: true, sfxMute: false });
  await sound.getByRole('button', { name: '음악 켜기' }).click();
  await sound.getByRole('slider', { name: '음악' }).press('ArrowRight');
  await sound.getByRole('slider', { name: '효과음' }).press('ArrowRight');
  await capture('sound-settings');
  await page.keyboard.press('Escape');
  assert.equal(await sound.isVisible(), false);
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    const { game, field, late, tankRoot } = window.__battle;
    field.tour.fight = false;
    field.lockDrive(true);
    game.clearAllEnemies();
    late.enemyFireEnabled = false;
    const { x, y, z } = tankRoot.position, yaw = tankRoot.rotation.y;
    window.gunEnemy = game.addEnemyInstance({ kind: 'heavy', stationary: true, exhibit: true,
      x: x + 48 * Math.sin(yaw), y, z: z + 48 * Math.cos(yaw) });
    window.gunEnemy.hp = window.gunEnemy.maxHp = 10000;
    const changes = window.gunPhases = [];
    function observe() {
      const { clock, gun } = field;
      if (changes.at(-1)?.phase !== gun.view.phase) changes.push({ phase: gun.view.phase, clock, shown: gun.shown });
      requestAnimationFrame(observe);
    }
    observe();
  });
  const phase = (name, shown) => page.waitForFunction(([name, shown]) => {
    const gun = window.__battle.field.gun;
    return gun.view.phase === name && gun.shown === shown;
  }, [name, shown]);
  await phase('live', true);
  await capture('gun-live');
  await page.evaluate(() => { window.gunEnemy.root.visible = false; });
  await phase('lost', true);
  await phase('hidden', false);
  await capture('gun-hidden');
  await page.evaluate(() => { window.gunEnemy.root.visible = true; });
  await phase('live', true);
  await page.evaluate(() => {
    const enemy = window.gunEnemy;
    window.__battle.game.damageEnemy(enemy, enemy.hp + 1, enemy.root.position);
  });
  await phase('blast', true);
  await phase('offline', true);
  await capture('gun-offline');
  await phase('hidden', false);
  const phases = await page.evaluate(() => window.gunPhases);
  for (const [from, to, length] of [['lost', 'hidden', .3], ['blast', 'offline', .8], ['offline', 'hidden', 2]]) {
    const i = phases.findIndex(phase => phase.phase === from);
    assert.equal(phases[i + 1]?.phase, to);
    const gap = phases[i + 1].clock - phases[i].clock;
    assert.ok(Math.abs(gap - length) < .08, `${from} → ${to} ${gap.toFixed(3)}초`);
  }
  assert.deepEqual(await page.evaluate(() => window.__battle.field.stats.errors), []);
  console.log('건카메라', JSON.stringify(phases));

  await page.goto(at('/game-mode/index.html?debug&lab'));
  await page.waitForFunction(() => window.__lq?.audio && document.getElementById('aim-mode-badge').textContent.includes('고도'));
  const synth = page.getByRole('button', { name: '원본 로파이 BGM', exact: true });
  const file = page.getByRole('button', { name: '새 BGM (LoFiBGM)', exact: true });
  const mix = async (name, music, blast, other) => {
    await page.waitForFunction(({ music, blast, other }) => {
      const audio = window.__lq.audio;
      return audio.underMusic === music && Math.abs(audio.blast.outlet.gain.value - blast) < .005
        && Math.abs(audio.outlet.gain.value - other) < .005
        && Math.abs(audio.blastToEffects.gain.value - (music ? 0 : 1)) < .005;
    }, { music, blast, other });
    const levels = await page.evaluate(() => {
      const audio = window.__lq.audio;
      return { blast: audio.blast.outlet.gain.value, other: audio.outlet.gain.value,
        file: Boolean(audio.fileBgm), synth: audio.bgmOn };
    });
    console.log(name, JSON.stringify(levels));
  };
  await synth.click();
  await mix('합성 BGM', true, 1, .2);
  await synth.click();
  await mix('합성 BGM 정지', false, 0, 1);
  await page.waitForFunction(() => window.__lq.audio.lib.defs.has('LoFiBGM'));
  let resume;
  const gate = new Promise(resolve => { resume = resolve; });
  await page.route('**/audio/music/LoFiBGM.*', async route => { await gate; await route.continue(); });
  await file.click();
  await page.waitForFunction(() => window.__lq.audio._bgmPending);
  await mix('파일 내려받는 중', false, 0, 1);
  await file.click();
  await file.click();
  resume();
  await page.waitForFunction(() => window.__lq.audio.fileBgm);
  await mix('파일 BGM', true, 1, .2);
  await file.click();
  await mix('파일 BGM 정지', false, 0, 1);
  const player = on => page.evaluate(playing => window.dispatchEvent(new CustomEvent('lq:music-playing', { detail: playing })), on);
  await player(true);
  await mix('유튜브 재생 신호', true, 1, .2);
  await synth.click();
  await player(false);
  await mix('유튜브 정지 중 합성 재생', true, 1, .2);
  await synth.click();
  await mix('음악 정지', false, 0, 1);

  await page.locator('#lab-close').click();
  const floor = await page.evaluate(() => {
    const { late, destructibleBuildings, collapseBuilding, tankRoot } = window.__lq;
    const b = destructibleBuildings.filter(b => b.state === 'intact' && b.collapseMode === 'cake' && b.tiers.length > 2)
      .sort((a, b) => a.h - b.h)[0];
    late.tgtLook.set(b.x - tankRoot.position.x, b.baseY + b.h * .35 - tankRoot.position.y, b.z - tankRoot.position.z);
    late.camTarget.copy(late.tgtLook).add(tankRoot.position);
    late.camDist = late.tgtDist = Math.max(42, b.h * 2.2);
    late.camPitch = late.tgtPitch = .44;
    const puffs = window.dustPuffs = [], spawn = late.spawnSprite;
    late.spawnSprite = puff => {
      if (puff.size0 === 2.2 && puff.size1 === 11.5) puffs.push({
        distance: Math.hypot(puff.pos.x - b.x, puff.pos.z - b.z),
        outward: (puff.pos.x - b.x) * puff.vel.x + (puff.pos.z - b.z) * puff.vel.z,
      });
      return spawn(puff);
    };
    const random = Math.random;
    let seed = 2;
    Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    try { collapseBuilding(b); } finally { Math.random = random; }
    return { radius: Math.max(b.w, b.d) * .55, puffs: puffs.slice() };
  });
  assert.equal(floor.puffs.length, 16);
  assert.ok(floor.puffs.some(puff => puff.distance < floor.radius * .35));
  assert.ok(floor.puffs.some(puff => puff.outward < 0));
  await page.waitForFunction(() => window.dustPuffs.length > 28, {}, { timeout: 10000 }).catch(async error => {
    throw new Error(`붕괴 먼지 ${await page.evaluate(() => window.dustPuffs.length)}개, 오류 ${errors.join(', ')}`, { cause: error });
  });
  await page.waitForTimeout(1100);
  await capture('collapse-dust');
  console.log('시안 붕괴 먼지', JSON.stringify({ first: floor.puffs.length, inward: floor.puffs.filter(puff => puff.outward < 0).length,
    total: await page.evaluate(() => window.dustPuffs.length) }));
  assert.deepEqual(errors, []);
} finally { await browser.close(); }

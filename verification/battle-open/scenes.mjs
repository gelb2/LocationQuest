// 정본: [공용 지도와 두 모드](../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)
// 전투를 여닫는 장면들. 장면마다 조립이 다른 모듈을 부른 차례와, 끝난 뒤 물체의 상태를 돌려준다.
import { handed, plain, say, take } from './watch.mjs';

const { fight, openedBattle, operation } = await import('./open-battle.mjs');

// 게임의 모듈은 첫 전투가 화면판을 정한 뒤에야 읽을 수 있다.
let hooks, field, late, stage, canvasOf, audio, staging, opened;
const modules = () => opened ??= (async () => {
  (await openedBattle()).destroy();
  [{ hooks }, { field }, { late }, { scene: stage }] = await Promise.all(['game-map/src/battle/hooks.js', 'game-mode/src/field/hook.js', 'game-mode/src/late.js', 'game-map/src/battle/scene.js'].map(path => import('../../' + path)));
  // 효과음 파일은 받지 않는다.
  ({ audio } = await import('../../game-mode/src/audio/index.js'));
  ({ host: canvasOf } = await import('../../game-map/src/battle/host.js'));
  staging = await import('../../game-mode/src/tank/modules.js');
  // 소리를 부르는 동안 난수가 원래 것인지 본다. 씨앗으로 싸울 때 조립이 이 이름도 감싼다.
  Object.getPrototypeOf(audio).playProbe = () => say('# 소리의 난수 ' + (Math.random === random ? '원래대로' : '바뀜'));
  audio.lib.prepareEffects = async told => { told?.({ done: 1, total: 1 }); };
})();

// 시간은 부를 때마다 1ms 씩 흐른다. 다시 받기를 기다리는 시간은 곧바로 지나간다.
let now = 0;
performance.now = () => ++now;
// 무너진 건물 목록의 이름은 시각으로 짓는다(game-map/src/battle/hooks.js). 돌릴 때마다 같게 세워 둔다.
Date.now = () => 0;
const wait = globalThis.setTimeout;
globalThis.setTimeout = (run, ms, ...args) => wait(run, 0, ...args);
const random = Math.random;

/** 되풀이되는 줄은 한 줄로 줄이고 수를 적는다. */
function short(lines) {
  const kept = [];
  for (let at = 0; at < lines.length;) {
    let best = 0, times = 1;
    for (let size = 1; size <= 6 && !best; size++) {
      let count = 1;
      while (lines.slice(at, at + size).every((line, i) => line === lines[at + count * size + i])) count++;
      if (count > 1) { best = size; times = count; }
    }
    if (!best) { kept.push(lines[at++]); continue; }
    kept.push(...lines.slice(at, at + best), `  × ${times}${best > 1 ? ` (${best}줄)` : ''}`);
    at += best * times;
  }
  return kept;
}
function standing(battle) {
  say('# 카메라 ' + plain(battle.camera.position) + ' 비율 ' + plain(battle.camera.aspect));
  say('# 시점 ' + ['camYaw', 'tgtYaw', 'camPitch', 'tgtPitch', 'camDist', 'tgtDist', 'camShake', 'enemyFireEnabled'].map(key => key + ' ' + plain(late[key])).join(', '));
  say(`# 보는 점 ${plain(late.camTarget)} 전투 장면의 부모 ${stage.parent?.type ?? '없음'}`);
  for (const child of stage.children) say(`# 장면 ${child.type} ${child.name} ${child.visible ? '보임' : '숨음'} ${child.children.length}`);
  say('# 전투 자리 ' + Object.keys(hooks).filter(key => typeof hooks[key] === 'function').join(' '));
  say('# 난수 ' + (Math.random === random ? '원래대로' : '바뀜'));
  say(`# 상태 멈춤 ${battle.held} 다시 그림 ${plain(battle.redraw)} 자리 ${battle.point.map(n => plain(n))}`);
}
const failed = error => { say('오류 ' + (error?.message ?? error)); for (const each of error?.errors ?? []) say('  ' + each.message); };
const call = (name, ...args) => { const told = [...handed].find(([key]) => key.endsWith(name))?.[1]; if (!told) throw new Error('건넨 함수가 없다: ' + name); say('! ' + name); return told(...args); };

/** 앞 장면이 닫힐 때 하던 준비가 끝나기를 기다린다. 기다리지 않으면 그 줄이 다음 장면의 첫 줄로 적힌다. */
async function rested() { for (let i = 0; i < 50; i++) await new Promise(done => wait(done, 0)); }

async function scene(run, options) {
  await modules();
  await rested(); handed.clear(); take();
  const battle = await openedBattle(options);
  // 장면이 도중에 멈춰도 전투는 닫는다. 열어 두면 등록한 벽이 남아 다음 장면이 모두 열리지 못한다.
  try { await run(battle); } finally { battle.destroy(); }
  say('# 닫은 뒤 전투 자리 ' + Object.keys(hooks).filter(key => typeof hooks[key] === 'function').join(' '));
  say(`# 닫은 뒤 그림판 ${plain(canvasOf.canvas)} 전투 장면의 부모 ${stage.parent?.type ?? '없음'}`);
  say('# 닫은 뒤 난수 ' + (Math.random === random ? '원래대로' : '바뀜'));
  return short(take());
}

/** 만드는 도중 `nth` 번째로 신호를 볼 때 끊는다. */
async function cut(nth) {
  await modules();
  await rested(); handed.clear(); take();
  const stop = new AbortController(), { signal } = stop;
  let asked = 0;
  signal.throwIfAborted = () => { if (++asked === nth) { say('== 신호가 끊김'); stop.abort(new Error('투입 취소')); } if (signal.aborted) throw signal.reason; };
  try { (await openedBattle({ signal, flight: false })).destroy(); }
  catch (error) { failed(error); }
  const lines = take(), at = lines.indexOf('== 신호가 끊김');
  return at < 0 ? ['끊기기 전에 다 열렸다'] : short(lines.slice(Math.max(0, at - 3)));
}

export const scenes = {
  '열고 투입하고 나갔다가 다시 투입한다': () => scene(async battle => {
    standing(battle);
    battle.opened(false); standing(battle);
    fight(battle, 3); standing(battle);
    battle.dispose(); standing(battle);
    fight(battle, 2); battle.dispose();
  }),
  '손잡이를 모두 부른다': () => scene(async battle => {
    await battle.prepareEntry((name, counts) => say('받은 수 ' + name + ' ' + plain(counts))).catch(failed);
    await battle.prepareMiniMap({ id: '1_1' });
    await battle.prepareGpu();
    battle.opened(); battle.step(16); battle.picture();
    battle.light({ sky: { gradient: ['#123', '#456', '#789'] }, sun: { turn: 1, intensity: 3, position: [3, 4, 0] } });
    battle.resize(400, 800); battle.mix(true, 2); battle.mix(false, 1);
    battle.notice('알림'); battle.advertise({ settle() {}, step() {}, restore() {}, eye: {} }); battle.previewLights(true);
    say('이어 할 자리 ' + plain(battle.recoveryStart)); say('자리 ' + Object.keys(battle.position));
    standing(battle);
    battle.dispose();
  }),
  '이어서 투입한다': async () => {
    await modules();
    const before = await openedBattle();
    let start;
    try {
      before.opened(false); fight(before, 4);
      start = JSON.parse(JSON.stringify(before.recoveryStart));
      before.dispose();
    } finally { before.destroy(); }
    return scene(async battle => {
      battle.opened(false);
      battle.deploy({ ...operation, fresh: false }); battle.activate(); battle.step(16); standing(battle);
      battle.dispose(); fight(battle, 1);
    }, { flight: false, start });
  },
  '건넨 함수를 부른다': () => scene(async battle => {
    battle.opened(false); fight(battle, 1);
    say('멈춤 메뉴'); call('mountCommand#3', true); standing(battle); battle.step(40); call('mountCommand#3', false); call('mountCommand#2');
    say('작전 보고'); call('mountDebrief#0.halt', true); call('mountDebrief#0.halt', true); battle.step(60); call('mountDebrief#0.halt', false); call('mountDebrief#0.resortie', operation, false); say(plain(hooks.standby()));
    say('무장고'); call('mountCommand#6'); battle.step(80); standing(battle); battle.picture(); call('mountArmory#0.draw'); call('mountArmory#0.cover'); call('mountArmory#0.apply'); battle.armory.shut?.(); battle.step(100);
    say('그 밖'); call('openBreach#0.strike', 'rodsFromGod'); call('install#1.run', { x: 40, z: 60 }); call('late.cameraPresetChanged', 1); call('late.restoreLoadout'); say('! field.shade'); field.shade(); battle.step(400); battle.step(420);
    for (const name of ['mountIdle#0.open', 'openArgos#0.covered', 'openArgos#0.random', 'tankSpot#0.aim']) say(typeof call(name));
    standing(battle);
  }),
  '부포를 내려놓았다가 다시 단다': () => scene(async battle => {
    const { stagingPad, weaponModules } = staging, [first, second] = weaponModules;
    const pad = () => { say(`# 받침 ${stagingPad.visible ? '보임' : '숨음'} ${plain(stagingPad.position)} 층 ${stagingPad.layers.mask}`); for (const { userData, position } of [first, second]) say(`# 부포 ${userData.id} 제자리 ${plain(userData.homePos)} 지금 ${plain(position)}`); };
    battle.opened(false); fight(battle, 1); pad();
    const slots = weaponModules.map(module => module.userData.slot);
    first.userData.slot = null; first.userData.stowed = false; battle.step(40); pad(); battle.step(60); pad();
    late.draggedMod = first; battle.step(80); pad(); late.draggedMod = null; battle.step(100); pad();
    weaponModules.forEach((module, i) => { module.userData.slot = slots[i]; }); battle.step(120); pad();
  }),
  '씨앗으로 싸운다': () => scene(async battle => {
    battle.opened(false); fight(battle, 1);
    const { step } = field.boards;
    field.boards.step = (...args) => { say('# 뽑은 난수 ' + plain(Math.random())); audio.playProbe(); say('# 전투의 난수 ' + (Math.random === random ? '원래대로' : '바뀜')); return step(...args); };
    battle.step(40); battle.step(60); field.boards.step = step; standing(battle);
  }),
  '걸음에서 오류가 난다': () => scene(async battle => {
    battle.opened(false); fight(battle, 1);
    const { step } = field.boards; field.boards.step = () => { throw new Error('간판 고장'); };
    try { battle.step(40); } catch (error) { failed(error); }
    say(`적힌 오류 ${field.stats.errors.length}`); field.boards.step = step; standing(battle);
  }),
  '검수 주소로 연다': () => scene(async battle => {
    battle.opened(false); fight(battle, 2); standing(battle);
    const { __battle: probe } = window; say('검수 창구 ' + Object.keys(probe).sort());
    probe.rate = 3; probe.eye = [[1, 2, 3], [4, 5, 6]]; battle.step(60); standing(battle);
    probe.hold(true); battle.step(80); standing(battle); probe.hold(false);
  }, { search: '&debug&parts=1&spawnTrace=1' }),
  ...Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`여는 도중 ${i + 1}번째 확인에서 그만둔다`, () => cut(i + 1)])),
};

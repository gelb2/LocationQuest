// 정본: [치트 검증판](../../../design/BATTLE-CANON.md#치트-검증판)
// 한 번에 다 돌리기. 게임 안쪽은 창구(gate.js)로만 부르고, 판정은 judge.js 가 한다.
import { cheatNames, lastLevel, SECONDARY_IDS, SLOT_IDS, strikes, WEAPON_CATALOG } from './gate.js';
import { above, frameStats, shareOf, slowest, summary, verdict, weaponIds, weaponSteps } from './judge.js';

const heaviest = 'heaviest';
export const expected = [...weaponIds, ...strikes.map(item => item.name), heaviest];
const round = value => typeof value === 'number' ? +value.toFixed(3) : value;
const plain = table => Object.fromEntries(Object.entries(table).map(([key, value]) => [key, round(value)]));

/** `only` 를 주면 그 항목만 돌린다. 줄 하나가 끝날 때마다 `changed(report)` 를 부른다. */
export async function sweep(gate, { only, breakdown = !only?.length || only.includes('breakdown'), changed = () => {} } = {}) {
  const wanted = only?.length ? expected.filter(id => only.includes(id)) : expected;
  const { canvas } = gate;
  const report = {
    complete: false, running: undefined, wanted, rows: [], base: undefined, order: [],
    device: { agent: navigator.userAgent, screen: [innerWidth, innerHeight], ratio: devicePixelRatio, canvas: [canvas.width, canvas.height] }, audio: undefined,
  };
  const before = { cheats: { ...gate.on }, held: gate.held };
  const used = () => Object.keys(gate.on).filter(name => gate.on[name]).map(name => cheatNames[name]);

  let rest;
  /** 앞 구간이 걷힌 빈 거리를 짧게 잰다. 무기 사이마다 재서 기기가 뜨거워진 몫을 뺀다. */
  async function calm() {
    gate.watchGun();
    gate.clear();
    gate.only(undefined);
    gate.mainAuto(false);
    await settle();
    gate.startFrames();
    await gate.until(() => false, 1.6);
    const { gaps, size, works } = gate.stopFrames();
    rest = frameStats(gaps, size, works);
  }
  /** 뒤의 빈 거리까지 재고 줄을 적는다. */
  async function close(row) {
    const before = rest;
    try { await calm(); } finally { add(row, before, rest === before ? undefined : rest); }
  }
  function add(row, ...rests) {
    if (rests.length) { row.rests = rests.map(each => each && { mean: each.mean, work: each.workMean }); row.extra = above(row.frame, ...rests); }
    report.rows.push(row);
    changed(report);
  }

  /** 한 구간을 재면서 돌린다. `run(seen)` 은 단계별 참·거짓을 돌려준다. */
  async function part(id, name, kind, run) {
    report.running = { id, name };
    changed(report);
    const failures = gate.errors.length, stopped = gate.stats.errors.length, row = { id, name, kind, verdict: '미검사' };
    const seen = gate.begin(), stock = gate.memory(), known = new Set(gate.programs().map(([id]) => id)), began = gate.clockNow, help = gate.state().helped;
    gate.startFrames();
    let steps, crash;
    try { steps = await run(seen, row); } catch (error) { crash = error; }
    const { gaps, size, calls, works } = gate.stopFrames();
    row.frame = frameStats(gaps, size, works);
    let most = 0, sum = 0;
    for (let i = 0; i < size; i++) { sum += calls[i]; most = Math.max(most, calls[i]); }
    row.calls = { mean: size ? Math.round(sum / size) : null, most };
    const now = gate.memory();
    row.memory = now;
    row.made = { geometries: now.geometries - stock.geometries, textures: now.textures - stock.textures, programs: now.programs - stock.programs, names: gate.programs().filter(([id]) => !known.has(id)).map(([, name]) => name) };
    row.seconds = round(gate.clockNow - began);
    const { shots, direct, splash, damage, kills, sounds, fired, reloads, ally, collapses } = gate.seen;
    row.seen = { shots, direct, splash, damage: plain(damage), kills, sounds, fired, reloads, ally, collapses };
    row.cheats = used();
    const { helped } = gate.state();
    row.helped = Object.fromEntries(Object.keys(helped).map(name => [name, helped[name] - help[name]]));
    row.errors = [...gate.errors.slice(failures), ...gate.stats.errors.slice(stopped)];
    if (steps) { row.steps = steps; row.verdict = row.errors.length ? '실패' : verdict(steps); }
    if (row.skipped) row.verdict = row.skipped;
    if (kind === 'base') { report.base = row; row.verdict = '기준'; changed(report); }
    if (crash) { if (kind !== 'base') add(row); throw crash; }
    return row;
  }

  /** 앞 구간의 탄이 다 떨어지고 그 터짐이 걷힐 때까지 기다린다. 박격포탄은 8초까지 난다. */
  async function settle() {
    await gate.until(() => !gate.flying(), 9);
    await gate.until(() => false, 1.4);
  }
  /** 무기가 좋아하는 두 종류를 사거리 안에 세운다. */
  function targets(id) {
    const { prefer = { light: 2, heavy: 1 }, minRangeM, maxRangeM } = WEAPON_CATALOG[id];
    const kinds = Object.keys(prefer).sort((a, b) => prefer[b] - prefer[a]).slice(0, 2);
    const near = Math.max(minRangeM + 8, 18), far = Math.min(maxRangeM * .85, 70);
    return kinds.map(kind => [kind, { near, far }]);
  }
  async function weapon(id, index) {
    const { name, fireIntervalS } = WEAPON_CATALOG[id], fixed = !SECONDARY_IDS.includes(id), heard = gate.audible() === 'running';
    const list = targets(id);
    await close(await part(id, name, 'weapon', async (seen, row) => {
      let stood = 0;
      for (const [kind, reach] of list) stood += gate.spawn(kind, 3, reach);
      if (!stood) { row.skipped = '미검사'; row.note = '사거리 안에 적을 세울 빈 땅이 없음'; return; }
      seen.bought = gate.buy(id);
      row.slot = fixed ? '고정' : SLOT_IDS[index % SLOT_IDS.length];
      gate.only(id, row.slot);
      seen.mounted = gate.mounted(id);
      gate.mainAuto(fixed);
      gate.watchGun(id);
      const least = gate.clockNow + 5;
      let look = gate.clockNow + 1;
      await gate.until(() => {
        // 다 부서지면 이어서 쏠 적을 다시 세운다.
        if (gate.clockNow > look) { look = gate.clockNow + 1; if (gate.alive() < 2) for (const [kind, reach] of list) gate.spawn(kind, 1, reach); }
        return gate.clockNow > least && Object.values(weaponSteps(id, gate.seen, heard)).every(value => value !== false);
      }, 12 + 2 * fireIntervalS);
      gate.watchGun();
      row.stood = stood;
      return weaponSteps(id, gate.seen, heard);
    }));
  }

  const strikeRuns = {
    async rodsFromGod(seen, row) {
      const kills = gate.stats.breachKills.rodsFromGod;
      row.stood = gate.spawn('heavy', 3, { near: 45, far: 70 }) + gate.spawn('light', 2, { near: 45, far: 70 });
      const point = gate.centre();
      if (!point) { row.skipped = '미검사'; row.note = '적을 세울 빈 땅이 없음'; return; }
      const { aimed, used: ran } = gate.strike('rodsFromGod', point);
      await gate.until(() => seen.damage.rodsFromGod > 0, 6);
      await gate.until(() => false, 6); // 구름과 붕괴까지 잰다
      return { aim: aimed, launch: ran, land: seen.damage.rodsFromGod > 0, tally: gate.stats.breachKills.rodsFromGod > kills };
    },
    async iffSpoof(seen, row) {
      row.stood = gate.spawn('light', 3, { near: 45, far: 75 }) + gate.spawn('heavy', 2, { near: 45, far: 75 });
      if (!row.stood) { row.skipped = '미검사'; row.note = '적을 세울 빈 땅이 없음'; return; }
      const kills = gate.stats.breachKills.iffSpoof, { used: ran } = gate.strike('iffSpoof');
      const on = gate.spoofLeft() > 0;
      let turned = false;
      await gate.until(() => { turned ||= gate.turned(); return turned && seen.damage.iffSpoof > 0 && gate.stats.breachKills.iffSpoof > kills; }, 45);
      return { launch: ran && on, turn: turned, land: seen.damage.iffSpoof > 0, tally: gate.stats.breachKills.iffSpoof > kills };
    },
    async escortDeploy(seen, row) {
      gate.cheats({ harmless: false });
      const { sent, lost } = gate.stats.escort, { used: ran } = gate.strike('escortDeploy');
      const landed = await gate.until(() => gate.escorts.every(unit => unit.live), 25);
      row.stood = gate.spawn('light', 3) + gate.spawn('heavy', 2) + gate.spawn('air', 1);
      await gate.until(() => seen.ally > 20 && seen.damage.escortDeploy > 0, 20);
      const fought = seen.ally > 0 && seen.damage.escortDeploy > 0;
      const target = gate.escorts.find(unit => unit.live);
      if (target) for (let i = 0; i < 60 && target.live; i++) gate.struck(target);
      await gate.until(() => false, 2);
      row.note = '파괴는 적 포탄 피해(58)를 피격 함수에 되풀이해 넣어 만듦';
      return { launch: ran && gate.stats.escort.sent >= sent + 4, land: landed, fire: fought, wreck: gate.stats.escort.lost > lost && target?.state === 'wreck' };
    },
  };
  async function strike({ name, label }) {
    gate.cheats({ gauge: true });
    const row = await part(name, label, 'strike', async (seen, row) => {
      const run = strikeRuns[name];
      if (!run) { row.skipped = '미구현'; row.note = '게임에 만들지 않은 기능'; return; }
      return run(seen, row);
    });
    if (strikeRuns[name]) await close(row); else add(row);
  }

  let most = 0, look = 0, five;
  // 적 전차는 76~88m 에 멈춰 사거리 68m 인 유탄발사기가 쏠 일이 없다. 가까운 적을 셋까지 이어서 세운다.
  function feed() {
    most = Math.max(most, gate.alive());
    if (gate.clockNow < look) return;
    look = gate.clockNow + .5;
    if (gate.close(58) < 3) gate.spawn(gate.clockNow % 2 < 1 ? 'light' : 'heavy', 1, { near: 24, far: 54 });
  }
  function heavyFive() {
    const slow = slowest(report.rows.filter(row => row.kind === 'weapon' && SECONDARY_IDS.includes(row.id))).map(row => row.id);
    five = [...slow, ...SECONDARY_IDS.filter(id => !slow.includes(id)).reverse()].slice(0, SLOT_IDS.length);
    gate.clear();
    gate.cheats({ gauge: true, harmless: true });
    gate.mount(five);
    gate.mainAuto(true);
  }
  /** 6단계 웨이브와 호위전차 네 대가 모두 나올 때까지. */
  async function stage() {
    gate.waves(lastLevel);
    gate.strike('escortDeploy');
    most = look = 0;
    await gate.until(() => { feed(); return most >= 14 && gate.escorts.every(unit => unit.live); }, 30);
    gate.strike('iffSpoof');
  }
  async function everything() {
    heavyFive();
    await gate.until(() => false, .5);
    const row = await part(heaviest, '가장 무거운 장면', 'scene', async (seen, row) => {
      const { escort, breachUsed } = gate.stats, sent = escort.sent, rods = breachUsed.rodsFromGod;
      row.loadout = five;
      gate.watchGuns(five);
      await stage();
      for (let i = 0; i < 3; i++) {
        gate.strike('rodsFromGod', gate.block());
        await gate.until(() => { feed(); return false; }, 4.5);
      }
      const silent = () => five.filter(id => !seen.guns[id]);
      await gate.until(() => { feed(); return !silent().length; }, 14);
      gate.watchGun();
      row.guns = { ...seen.guns };
      if (silent().length) row.note = '쏘지 않은 부포: ' + silent().map(id => WEAPON_CATALOG[id].name).join(', ');
      row.most = most;
      row.wave = gate.state().wave;
      return {
        loadout: five.every(gate.mounted), escort: gate.escorts.every(unit => unit.live) && (escort.sent >= sent), wave: row.wave >= lastLevel && most >= 14,
        rods: breachUsed.rodsFromGod === rods + 3, collapse: seen.collapses > 0, fire: !silent().length && seen.shots.main > 0 && seen.shots.podMissile > 0,
      };
    });
    add(row, rest);
  }

  /** 가장 무거운 장면에서 하나씩 끄고 켜며 번갈아 잰다. 부포는 내리고, 나머지는 그리기에서만 뺀다. */
  async function divide() {
    report.running = { id: 'breakdown', name: '무거운 까닭 나누기' };
    changed(report);
    const failures = gate.errors.length;
    // 앞에서 가장 무거운 장면을 돌렸으면 그 장면을 이어서 쓴다.
    if (!five) { heavyFive(); await stage(); }
    const names = { escorts: '호위전차 그리기', guns: '부포 다섯 문', enemies: '적 그리기', effects: '폭발·연기 그리기', pieces: '탄·파편 그리기' };
    const spans = Object.fromEntries(Object.keys(names).map(id => [id, { on: [], off: [], hid: 0 }]));
    gate.startFrames();
    let taken;
    try {
      for (let turn = 0; turn < 2; turn++) for (const id of Object.keys(names)) for (const state of turn ? ['on', 'off'] : ['off', 'on']) {
        const dark = state === 'off';
        if (id === 'guns') { if (dark) gate.only(undefined); else gate.mount(five); } else gate.hide(dark ? id : undefined);
        // 구간마다 신의 지팡이를 같은 때에 떨어뜨려 폭발의 양을 맞춘다. 바꾼 직후의 장은 뺀다.
        gate.strike('rodsFromGod', gate.block());
        await gate.until(() => { feed(); return false; }, .5);
        spans[id].hid = Math.max(spans[id].hid, gate.hideMore());
        report.running.state = id + '-' + state;
        const from = gate.frames;
        await gate.until(() => { feed(); return false; }, 3);
        spans[id][state].push([from, gate.frames]);
        if (dark && id === 'guns') gate.mount(five);
        gate.hide();
      }
    } finally { gate.hide(); taken = gate.stopFrames(); }
    const { gaps, works, draws, squads, calls } = taken, lists = { mean: gaps, work: works, draw: draws, squad: squads, calls };
    report.breakdown = { loadout: five, cheats: used(), errors: gate.errors.slice(failures), parts: Object.entries(names).map(([id, name]) => ({ id, name, hid: spans[id].hid, ...shareOf(spans[id].on, spans[id].off, lists) })) };
    changed(report);
  }

  try {
    gate.unlock();
    report.audio = gate.audible();
    gate.cheats({ arsenal: true, scrap: true, gauge: false, harmless: false });
    gate.hold(true);
    gate.clear();
    gate.only(undefined);
    gate.mainAuto(false);
    await gate.until(() => false, 2);
    await part('base', '빈 거리', 'base', async () => { await gate.until(() => false, 4); });
    await calm();
    for (const [index, id] of weaponIds.entries()) if (wanted.includes(id)) await weapon(id, index);
    for (const item of ['rodsFromGod', 'iffSpoof', 'cruiseSalvo', 'escortDeploy'].map(name => strikes.find(each => each.name === name))) if (wanted.includes(item.name)) await strike(item);
    if (wanted.includes(heaviest)) await everything();
    if (breakdown) await divide();
  } catch (error) {
    report.stopped = error.message;
  } finally {
    gate.watchGun();
    gate.stopFrames();
    gate.clear();
    gate.cheats(before.cheats);
    gate.restore();
    gate.mainAuto(true);
    gate.hold(before.held);
    gate.waves(1);
    report.running = undefined;
    report.audio = gate.audible();
    report.order = slowest(report.rows).map(({ id, name, frame, extra }) => ({ id, name, extra, mean: frame.mean, p95: frame.p95 }));
    // 고른 항목만 돌렸으면 나머지는 미검사다.
    Object.assign(report, summary(report.rows, expected), { complete: true });
    if (report.breakdown?.errors.length) report.passed = false;
    changed(report);
  }
  return report;
}

// 정본: [치트 검증판](../../../design/BATTLE-CANON.md#치트-검증판)
// 치트가 게임 안쪽을 부르는 하나뿐인 창구. 게임이 쓰는 함수만 부르고, 적의 체력과 규칙 값은 바꾸지 않는다.
import { Vector3 } from 'three';
import { late } from '../../../game-mode/src/late.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { audio } from '../../../game-mode/src/audio/index.js';
import { barrels, tankRoot } from '../../../game-mode/src/tank/hull.js';
import { scene } from '../battle/scene.js';
import { projectiles } from '../../../game-mode/src/effects/spawn.js';
import { weaponModules } from '../../../game-mode/src/tank/modules.js';
import { enemies, enemyGroup } from '../../../game-mode/src/enemies/assets.js';
import { addEnemyInstance } from '../../../game-mode/src/enemies/meshes.js';
import { fleet } from '../../../game-mode/src/enemies/units/index.js';
import { DEFAULT_LOADOUT, OWN_LIMIT, SECONDARY_IDS, SLOT_IDS, WEAPON_CATALOG } from '../../../game-mode/src/weapons/catalog.js';
import { armory } from '../battle/armory-state.js';
import { strikes } from '../battle/breach.js';
import { liveLimit, waveLevel } from '../battle/waves.js';

export { SECONDARY_IDS, SLOT_IDS, WEAPON_CATALOG, strikes };

/** 켜고 끄는 치트. 처음에는 모두 꺼져 있다. */
export const cheatNames = { arsenal: '부포 모두 보유', scrap: '잔해 무한', gauge: '타격 게이지 충전', harmless: '호위전차 무적' };
export const kindNames = { heavy: '전차', light: '장갑차', air: '헬기', jet: '전투기' };
export const clocks = { 새벽: 6, 낮: 13, 해질녘: 19, 밤: 23 };
export const lastLevel = 6;

const enough = 1e7, eye = new Vector3(), way = new Vector3(), nearby = [], quiet = Object.fromEntries(SLOT_IDS.map(slot => [slot, null]));
const samples = 16384, gaps = new Float64Array(samples), calls = new Uint32Array(samples), works = new Float64Array(samples), draws = new Float64Array(samples), squads = new Float64Array(samples);

export function openGate({ equip, battle, renderer, navigation, lifetime }) {
  const on = { arsenal: false, scrap: false, gauge: false, harmless: false };
  const kept = { owned: undefined };
  let seen = blank(), blame, aimed = false, watched, turns = 0;
  // 치트가 실제로 한 일의 수. 치트를 모두 끈 검사에서는 셋 다 0이어야 한다.
  const helped = { damage: 0, scrap: 0, gauge: 0 };
  const waiters = [], errors = [];

  function blank() {
    return { shots: {}, direct: {}, splash: {}, damage: {}, kills: {}, sounds: {}, fired: 0, reloads: 0, ally: 0, collapses: 0, mounted: undefined, bought: undefined };
  }
  const add = (table, key, n = 1) => { table[key] = (table[key] ?? 0) + n; };

  // 부포 10종의 문은 로딩 때 만들어 둔다. 전투 중에는 만들어 둔 문만 바꿔 끼운다.
  const loadoutOf = ids => Object.fromEntries(SLOT_IDS.map((slot, i) => [slot, ids[i] ?? null]));
  for (let i = 0; i < SECONDARY_IDS.length; i += SLOT_IDS.length) equip(loadoutOf(SECONDARY_IDS.slice(i, i + SLOT_IDS.length)));
  equip();

  // ── 지켜보기 ──
  function listen(name, after) {
    const plain = field[name];
    field[name] = (...args) => { const value = plain?.(...args); after(...args); return value; };
  }
  listen('onShot', (kind, enemy, owner) => { if (owner?.escort) seen.ally++; else if (!enemy) add(seen.shots, kind); });
  listen('onHit', (shot, { directHitEnemy }) => {
    blame = shot.fromEnemy || shot.owner?.escort ? undefined : shot.kind;
    aimed = Boolean(directHitEnemy);
    if (blame && directHitEnemy) add(seen.direct, blame);
  });
  // 화염은 onHit 없이 바로 피해를 준다. 신의 지팡이와 반전한 전투기, 호위전차의 피해는 게임이 적는 이름(field.blame)을 쓴다.
  listen('onDamage', share => {
    const from = field.blame ?? blame ?? 'flame';
    add(seen.damage, from, share);
    if (from === 'flame') add(seen.direct, from);
    else if (!aimed) add(seen.splash, from);
    aimed = false;
  });
  listen('onKill', () => add(seen.kills, field.blame ?? blame ?? 'flame'));
  listen('onCollapse', b => { if (!b.isDeck) seen.collapses++; });
  listen('watch', () => {
    blame = undefined;
    turns++;
    keep();
    if (watched) watched();
    for (let i = waiters.length - 1; i >= 0; i--) {
      const waiter = waiters[i], done = waiter.test();
      if (!done && field.clock < waiter.end) continue;
      waiters.splice(i, 1);
      waiter.resolve(Boolean(done));
    }
  });
  const report = text => { if (errors.length < 60) errors.push(String(text).slice(0, 400)); };
  const failed = event => report(event.reason?.stack ?? event.reason ?? event.error?.stack ?? event.message);
  addEventListener('error', failed); addEventListener('unhandledrejection', failed);
  const { error: plainError } = console;
  console.error = (...args) => { report(args.map(arg => arg?.stack ?? arg).join(' ')); plainError.apply(console, args); };
  lifetime.defer(() => { removeEventListener('error', failed); removeEventListener('unhandledrejection', failed); console.error = plainError; });

  // ── 켜고 끄기 ──
  function keep() {
    if (on.scrap && armory.record.scrap < enough) { armory.record.scrap = enough; helped.scrap++; }
    if (on.gauge && field.breach.gauge < 100) { field.breach.damage(500); helped.gauge++; }
    if (on.harmless) for (const unit of field.squad?.units ?? []) if (unit.live && unit.hp < unit.maxHp) { unit.hp = unit.maxHp; helped.damage++; }
  }
  function cheats(wanted = {}) {
    for (const [name, value] of Object.entries(wanted)) {
      if (!(name in on)) throw new Error('없는 치트 ' + name);
      if (on[name] === Boolean(value)) continue;
      on[name] = Boolean(value);
      const { record } = armory;
      if (name === 'arsenal' && on.arsenal) { kept.owned = { ...record.owned }; for (const id of SECONDARY_IDS) record.owned[id] = OWN_LIMIT; }
      else if (name === 'arsenal') { record.owned = kept.owned; trimLoadout(record); equip(); }
      if (name === 'scrap') { if (on.scrap) kept.scrap = record.scrap; else record.scrap = kept.scrap; }
    }
    return { ...on };
  }
  /** 가진 수를 넘게 끼운 자리를 비운다. */
  function trimLoadout(record) {
    const used = {};
    for (const slot of SLOT_IDS) { const id = record.loadout[slot]; if (id && (used[id] = (used[id] ?? 0) + 1) > record.owned[id]) record.loadout[slot] = null; }
  }

  // ── 무장 ──
  const moduleOf = id => weaponModules.find(mod => mod.userData.id === id && mod.userData.slot);
  const mounted = id => WEAPON_CATALOG[id].mountType !== 'hardpoint' || Boolean(moduleOf(id)?.visible);
  /** 무장고의 구매 함수로 한 문을 산다. 값이 정가만큼 줄고 한 문이 늘어야 산 것이다. */
  function buy(id) {
    const { record } = armory;
    if (WEAPON_CATALOG[id].mountType !== 'hardpoint') return undefined;
    const owned = record.owned[id];
    if (owned >= OWN_LIMIT) record.owned[id] = OWN_LIMIT - 1;
    const before = record.scrap, had = record.owned[id];
    const bought = armory.buy(id) === true && armory.record.scrap === before - WEAPON_CATALOG[id].cost && armory.record.owned[id] === had + 1;
    return bought;
  }
  function watchGun(id) {
    if (!id) { watched = undefined; return; }
    if (id === 'main') {
      const last = barrels.map(barrel => barrel.recoil), shots = barrels.map(() => 0);
      watched = () => { for (let i = 0; i < barrels.length; i++) { const { recoil } = barrels[i]; if (recoil > last[i] + 1e-6) { seen.fired++; if (++shots[i] > 1) seen.reloads++; } last[i] = recoil; } };
    } else if (id === 'pod') {
      let last = late.podMissileGauge, spent = false;
      watched = () => { const now = late.podMissileGauge; if (now < last - .5) { seen.fired++; spent = true; } else if (spent && now > last) { seen.reloads++; spent = false; } last = now; };
    } else {
      const { userData } = moduleOf(id);
      let last = userData.fireCd ?? 0;
      // 다음 발은 재장전 시간이 0이 되어야 나간다. 두 번째 발사가 재장전의 증거다.
      watched = () => { const now = userData.fireCd ?? 0; if (now > last + 1e-6) { if (seen.fired++) seen.reloads++; } last = now; };
    }
  }

  /** 끼운 부포를 한꺼번에 지켜본다. 문마다 쏜 횟수를 `seen.guns` 에 적는다. */
  function watchGuns(ids) {
    const guns = ids.map(moduleOf), last = guns.map(gun => gun.userData.fireCd ?? 0);
    seen.guns = Object.fromEntries(ids.map(id => [id, 0]));
    watched = () => { for (let i = 0; i < guns.length; i++) { const now = guns[i].userData.fireCd ?? 0; if (now > last[i] + 1e-6) seen.guns[ids[i]]++; last[i] = now; } };
  }

  // ── 적 ──
  const alive = () => { let n = 0; for (const e of enemies) if (e.alive) n++; return n; };
  function openSpot(x, z, y) {
    if (!field.ready2(x, z) || field.water(x, z)) return false;
    for (const b of field.near(x, z, 6, nearby)) if (!b.isDeck && b.state === 'intact' && field.gap(b, x, z) < 5) return false;
    for (const e of enemies) if (e.alive && Math.hypot(e.root.position.x - x, e.root.position.z - z) < 9) return false;
    eye.copy(tankRoot.position); eye.y += 4.6;
    way.set(x, y + 1.8, z).sub(eye);
    const reach = way.length();
    return field.march(eye, way.divideScalar(reach), reach - 2, 2, 1) === Infinity;
  }
  /** 전차에서 보이는 빈 땅. 앞쪽부터 돌아가며 찾는다. */
  function groundSpot(near, far) {
    const { x, z } = tankRoot.position, yaw = tankRoot.rotation.y;
    for (let i = 0; i < 48; i++) for (let k = 0; k < 4; k++) {
      const turn = yaw + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * Math.PI / 24, away = near + (far - near) * [.35, .7, 0, 1][k];
      const px = x + Math.sin(turn) * away, pz = z + Math.cos(turn) * away, py = field.height(px, pz, field.land(px, pz) + 2);
      if (openSpot(px, pz, py)) return { x: px, y: py, z: pz };
    }
  }
  const free = kind => { const list = fleet[kind], from = turns % list.length; for (let i = 0; i < list.length; i++) { const spec = list[(from + i) % list.length]; if (!field.unitAvailability?.(spec)) return spec; } };
  /** 종류와 수를 정해 부른다. `at` 은 지상 적 한 기의 자리 [x, z]. 체력은 그 종류의 값 그대로다. 세운 수를 돌려준다. */
  function spawn(kind, count = 1, { near = 30, far = 70, at } = {}) {
    if (!(kind in kindNames)) throw new Error('없는 적 종류 ' + kind);
    if (!Number.isInteger(count) || count < 1 || count > liveLimit) throw new Error('적의 수는 1~' + liveLimit + ' ' + count);
    if (at && !openSpot(at[0], at[1], field.height(at[0], at[1], field.land(at[0], at[1]) + 2))) throw new Error('적을 세울 수 없는 자리 ' + at);
    let sent = 0;
    for (; sent < count; sent++) {
      const spec = free(kind);
      if (!spec || alive() >= liveLimit) break;
      if (kind === 'jet') { if (!(field.callJets(spec, 1, Math.random) > 0)) break; continue; }
      let enemy;
      if (kind === 'air') {
        const { x, z } = tankRoot.position, dist = Math.max(near, Math.min(far, 55)), ang = tankRoot.rotation.y + (sent % 2 ? -1 : 1) * (.35 + sent * .3);
        const px = x + Math.sin(ang) * dist, pz = z + Math.cos(ang) * dist;
        let y = field.height(px, pz) + 20;
        for (const b of field.near(px, pz, 14, nearby)) if (b.state === 'intact') y = Math.max(y, b.baseY + b.h + 8);
        enemy = addEnemyInstance({ kind, spec, x: px, y, z: pz, orbitAng: ang, orbitDist: dist, orbitSpd: 9.5 / dist, anchorX: x, anchorZ: z });
        if (enemy) { enemy.alt = 20; enemy.orbitGoal = dist; }
      } else {
        const spot = at && !sent ? { x: at[0], y: field.height(at[0], at[1], field.land(at[0], at[1]) + 2), z: at[1] } : groundSpot(near, far);
        if (!spot) break;
        enemy = addEnemyInstance({ kind, spec, ...spot, rotY: Math.atan2(tankRoot.position.x - spot.x, tankRoot.position.z - spot.z), stationary: true });
        if (enemy) enemy.root.position.y = spot.y;
      }
      if (!enemy) break;
      enemy.waveLevel = waveLevel(1);
      field.onSpawn(enemy, field.waves.number, 0);
    }
    return sent;
  }
  /** 선 적을 거두고 웨이브를 멈춘다. 격파로 세지 않는다(roads.js 의 거둠). */
  function clear() { field.tour.fight = false; field.restartWaves(); }
  function waves(level) { field.restartWaves(level); field.tour.fight = true; }

  // ── 타격 ──
  const order = name => strikes.findIndex(item => item.name === name);
  /** 단추와 같은 길로 부른다. 지면을 고르는 타격은 `point` 에 쏜다. */
  function strike(name, point) {
    const i = order(name), { breach } = field, used = field.stats.breachUsed[name];
    if (!breach.built(i)) return { built: false };
    if (breach.aiming >= 0) breach.cancel();
    if (!breach.ready(i) && on.gauge) breach.damage(500);
    breach.press(i);
    const picking = breach.aiming === i;
    if (picking && point) breach.fire(point);
    return { built: true, aimed: picking, used: field.stats.breachUsed[name] === used + 1 };
  }
  /** 전차 둘레에서 서 있는 건물이 가장 많이 모인 자리. */
  function block() {
    const { x, z } = tankRoot.position;
    let best = { x: x + 50, y: 0, z }, most = -1;
    for (let i = 0; i < 24; i++) for (const away of [55, 75]) {
      const px = x + Math.sin(i * Math.PI / 12) * away, pz = z + Math.cos(i * Math.PI / 12) * away;
      let n = 0;
      if (field.ready2(px, pz)) for (const b of field.near(px, pz, 24, nearby)) if (!b.isDeck && b.state === 'intact') n++;
      if (n > most) { most = n; best = { x: px, y: field.land(px, pz), z: pz }; }
    }
    return { ...best, buildings: most };
  }

  // ── 시작 조건 ──
  const places = () => (navigation.presets ?? []).map(({ name, at }) => ({ name, at }));
  async function move(name) {
    const place = places().find(each => each.name === name);
    if (!place) throw new Error('없는 위치 ' + name);
    const spot = { at: place.at, yaw: tankRoot.rotation.y };
    battle.position(spot);
    await until(() => field.ready2(...place.at), 40);
    battle.position(spot);
  }
  /** 시계의 바늘을 키보드로 돌리는 것과 같은 길이다(mapped/timeline.js). */
  function clock(hour) {
    const dial = document.querySelector('#timeline .time-dial');
    if (!dial) return false;
    const press = code => dial.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
    press('Home');
    for (let i = 0; i < hour; i++) press('PageUp');
    return true;
  }
  /** 회차는 저장한 기록에서 읽으므로 적고 다시 연다. */
  function round(count) {
    const key = 'lq-battle-argos';
    let run = {};
    try { run = JSON.parse(field.records.getItem(key)) ?? {}; } catch { /* 새 기록으로 적는다 */ }
    field.records.confirm(key, JSON.stringify({ visits: {}, ...run, count }));
    location.reload();
  }

  // ── 재기 ──
  let ticket, size = 0, previous;
  // 그리기 차례가 시작한 때부터 그 장의 스크립트가 모두 끝난 때까지. 화면 주기에 묶인 기기에서도 구간의 무게가 갈린다.
  const after = new MessageChannel();
  after.port1.onmessage = () => { if (ticket !== undefined && size && size <= samples) works[size - 1] = performance.now() - previous; };
  lifetime.defer(() => after.port1.close());
  const { info } = renderer;
  // 화면 그리기와 호위전차 계산에 든 시간. 그리기 안에서 다시 부르는 그리기는 한 번만 센다.
  let drawing = 0, drawn = 0, squadSpent = 0, dimmed = false;
  const plainRender = renderer.render, { squad } = field, plainSquad = squad?.step;
  renderer.render = function (...args) {
    // 신의 지팡이의 흰 섬광은 장면에 없고 다 그린 화면 위에 따로 그린다(rods.js).
    if (dimmed && args[0].material?.name === 'Rod flash') return;
    const from = drawing++ ? 0 : performance.now();
    try { return plainRender.apply(this, args); } finally { if (!--drawing) drawn += performance.now() - from; }
  };
  if (squad) squad.step = function (dt) { const from = performance.now(); try { return plainSquad.call(this, dt); } finally { squadSpent += performance.now() - from; } };
  lifetime.defer(() => { renderer.render = plainRender; if (squad) squad.step = plainSquad; });
  function sample(now) {
    if (previous !== undefined && size < samples) { gaps[size] = now - previous; draws[size] = drawn; squads[size] = squadSpent; calls[size++] = info.render.calls; }
    previous = now;
    drawn = squadSpent = 0;
    info.reset();
    after.port2.postMessage(0);
    ticket = requestAnimationFrame(sample);
  }
  function startFrames() {
    stopFrames();
    size = 0; previous = undefined;
    info.autoReset = false;
    ticket = requestAnimationFrame(sample);
  }
  function stopFrames() {
    if (ticket !== undefined) cancelAnimationFrame(ticket);
    ticket = undefined;
    info.autoReset = true;
    return { gaps, size, calls, works, draws, squads };
  }
  lifetime.defer(stopFrames);
  /** 지금 있는 셰이더 [번호, 재질 이름]. 로딩 뒤에 생긴 것을 이름으로 가린다. */
  const programs = () => (info.programs ?? []).map(({ id, name, type }) => [id, name || type]);
  const memory = () => ({
    geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs?.length ?? null,
    heapMiB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
  });

  // ── 나눠 보기 ──
  // 그리는 층을 비워 화면과 그림자에서만 뺀다. 움직임과 사격의 계산은 그대로다. 풀에 넣어 둔 유닛도 함께 숨긴다.
  const effectNames = new Set(['Battle dust', 'Battle grit', 'Battle flames', 'Battle sprites', 'Battle cracks', 'Rod cloud', 'Rod beam']);
  const rootsOf = {
    escorts: () => scene.children.filter(child => child.name === 'Battle escorts'),
    enemies: () => [enemyGroup],
    effects: () => scene.children.filter(child => effectNames.has(child.name) || effectNames.has(child.material?.name)),
    pieces: () => scene.children.filter(child => child.name === 'Battle batch'),
  };
  const masks = new Map();
  let hidden;
  /** 숨긴 뒤에 새로 들어온 것까지 숨긴다. */
  function hideMore() {
    if (hidden) for (const root of hidden) root.traverse(object => { if (object.layers.mask) { masks.set(object, object.layers.mask); object.layers.mask = 0; } });
    return masks.size;
  }
  /** `part` 를 화면에서 뺀다. 값이 없으면 모두 되돌린다. */
  function hide(part) {
    for (const [object, mask] of masks) object.layers.mask = mask;
    masks.clear();
    hidden = part && rootsOf[part]();
    dimmed = part === 'effects';
    return hideMore();
  }
  lifetime.defer(() => hide());

  const base = {};
  const soundsNow = () => { for (const [name, sound] of audio.polyphony.sounds) base[name] = sound.played; };
  function until(test, seconds) {
    return new Promise((resolve, reject) => waiters.push({ test, end: field.clock + seconds, resolve, reject }));
  }

  return {
    on, cheats, buy, mounted, watchGun, watchGuns, spawn, clear, waves, strike, block, places, move, clock, round, alive, until, startFrames, stopFrames, memory, programs, errors, hide, hideMore,
    /** 지금까지 잰 장의 수. 한 번 재는 동안 구간을 나누는 눈금이다. */
    get frames() { return size; },
    canvas: renderer.domElement,
    /** 한 자리에 한 문만 끼우고 나머지는 내린다. 저장한 장착은 그대로다. */
    only(id, slot) { equip(id && WEAPON_CATALOG[id].mountType === 'hardpoint' ? { ...quiet, [slot]: id } : quiet); },
    mount(ids) { equip(loadoutOf(ids)); },
    /** 무장고와 같은 길로 끼우고 저장한다. */
    choose(slot, id) { if (id) armory.equip(slot, id); else armory.unequip(slot); equip(); },
    restore() { equip(); },
    loadout: () => ({ ...DEFAULT_LOADOUT, ...armory.record.loadout }),
    mainAuto(value) { late.mainAutoAim = value; },
    hold(value) { field.lockDrive(value); },
    get held() { return field.driveLocked(); },
    get clockNow() { return field.clock; },
    get stats() { return field.stats; },
    get escorts() { return field.squad?.units ?? []; },
    /** 적 포탄 한 발의 피해를 게임의 피격 함수로 넣는다. 호위전차의 파괴 검사에만 쓴다. */
    struck(unit) { field.squad.struck(unit, 'enemyShell'); },
    spoofLeft: () => field.breach.left(order('iffSpoof')),
    turned: () => enemies.some(e => e.alive && e.isJet && e.prey),
    centre() { let n = 0, x = 0, z = 0; for (const e of enemies) if (e.alive && !e.isJet && e.kind !== 'air') { n++; x += e.root.position.x; z += e.root.position.z; } return n ? { x: x / n, y: field.land(x / n, z / n), z: z / n } : undefined; },
    flying: () => projectiles.length,
    /** 전차 둘레 `far` m 안에서 살아 있는 지상 적의 수. */
    close(far) { let n = 0; const { x, z } = tankRoot.position; for (const e of enemies) if (e.alive && !e.isJet && e.kind !== 'air' && Math.hypot(e.root.position.x - x, e.root.position.z - z) < far) n++; return n; },
    begin() { seen = blank(); aimed = false; soundsNow(); return seen; },
    get seen() { for (const [name, sound] of audio.polyphony.sounds) { const n = sound.played - (base[name] ?? 0); if (n) seen.sounds[name] = n; } return seen; },
    unlock() { audio.unlock(); },
    audible: () => audio.ctx?.state ?? 'none',
    abort() { for (const { reject } of waiters.splice(0)) reject(new Error('중단')); },
    state: () => ({
      clock: +field.clock.toFixed(1), position: [tankRoot.position.x, tankRoot.position.z].map(Math.round), wave: field.waves.number, alive: alive(),
      gauge: Math.round(field.breach.gauge), scrap: armory.record.scrap, owned: { ...armory.record.owned }, loadout: { ...armory.record.loadout },
      escorts: (field.squad?.units ?? []).map(({ state, hp }) => ({ state, hp })), buildings: field.stats.buildings, cheats: { ...on }, helped: { ...helped },
    }),
  };
}

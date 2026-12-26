// 정본: [스스로 싸우는 탱크](../../../design/BATTLE-CANON.md#스스로-싸우는-탱크)
// 전투의 집계와 자동 조종. 조종은 원본의 키 입력과 같은 값(전진·후진·좌우)만 낸다.
import { say } from '../shared/copy/index.js';
import { manualSteering } from './navigation-stops.js';
import { navigationPilot } from './navigation-pilot.js';
import { late } from '../../../game-mode/src/late.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { enemies } from '../../../game-mode/src/enemies/assets.js';
import { weaponModules } from '../../../game-mode/src/tank/modules.js';
import { fireTurretMissilePod, podTarget } from '../../../game-mode/src/weapons/guns.js';
import { POD } from '../../../game-mode/src/weapons/catalog.js';
import { breachTally } from './breach.js';
import { podBurst } from './pod-burst.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { earnScrap, scrapFor } from './scrap.js';

const wrap = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const fresh = () => ({ waves: 0, spawned: { heavy: 0, light: 0, air: 0, jet: 0 }, shots: {}, hits: {}, buildings: 0, decks: 0, kills: { heavy: 0, light: 0, air: 0, jet: 0 }, falls: {}, street: {}, scrapEarned: 0, noSpawn: 0, retired: 0, peakAlive: 0, longestIdle: 0, byCountry: { spawned: {}, kills: {} }, lost: 0, stuck: 0, tankStuck: 0, buried: 0, inWall: 0, driven: 0, tiles: 0, errors: [], notes: [], breachUsed: breachTally(), breachKills: breachTally(), escort: { sent: 0, lost: 0, aimed: 0, bombs: 0 } });

export function wireTally(world) {
  const s = field.stats = fresh(), add = (table, key) => { table[key] = (table[key] ?? 0) + 1; };
  // 증원 무전은 웨이브마다 둘째 무리의 첫 적에서 한 번 낸다.
  let reinforced = 0, diving = false;
  field.onSpawn = (e, wave, group) => {
    if (group === 1) reinforced = 0;
    if (group === 2 && reinforced !== wave) { reinforced = wave; field.argos?.reinforce(e.country); }
    add(s.spawned, e.isJet ? 'jet' : e.kind);
    if (e.country) add(s.byCountry.spawned, e.country);
  };
  field.add = key => add(s.street, key);
  field.onShot = (kind, enemy, owner) => { add(s.shots, kind); if (enemy && owner?.foe) s.escort.aimed++; if (enemy) field.argos?.engagement(enemy.country); };
  field.onHit = (shot, { hitPlayer, hitEscort, directHitEnemy, directHitBuilding, hitBoard, hitGround }) => {
    field.blame = shot.owner?.escort ? 'escortDeploy' : shot.owner?.prey ? 'iffSpoof' : undefined;
    const on = hitPlayer ? '탱크' : hitEscort ? '호위전차' : directHitEnemy ? '적' : directHitBuilding ? (directHitBuilding.isDeck ? '다리' : '건물') : hitBoard ? '광고판' : hitGround ? '땅' : '소멸';
    add(s.hits[shot.kind] ??= {}, on);
    if (hitPlayer) field.argos?.hit(shot.kind, shot.owner?.kind, shot.owner?.calibre, shot.owner?.country);
    if (hitPlayer || directHitEnemy) field.argos?.engagement(hitPlayer ? shot.owner?.country : directHitEnemy.country);
    if (on !== '소멸') field.strike(directHitBuilding && !directHitBuilding.isDeck ? '건물' : directHitEnemy || hitPlayer || hitEscort || hitBoard ? '차량' : '땅', directHitBuilding && !directHitBuilding.isDeck ? field.outward(directHitBuilding, shot.grp.position) : undefined, directHitBuilding);
    if (directHitEnemy) field.armorChips(shot.grp.position, shot.vel, shot.kind);
    if (shot.kind === 'main' && on !== '소멸') field.knock(shot.grp.position.x, shot.grp.position.z, 7, false, undefined, true, shot.grp.position.y);
  };
  field.onCollapse = b => { field.boards?.collapse(b); if (b.isDeck) s.decks++; else { s.buildings++; field.argos?.collapse(); } field.note(b.isDeck ? `${b.name} ${b.part}번 칸 절단` : `건물 붕괴 ${b.h}m`, b); };
  field.onFall = who => add(s.falls, who);
  field.note = (text, p) => { if (s.notes.length < 400) s.notes.push(`${field.clock.toFixed(1)}s ${text} (${p.x.toFixed(0)}, ${p.z.toFixed(0)})`); };
  field.report = () => ({ seed: field.seed, seconds: +field.clock.toFixed(1), ...structuredClone(s), spawnTrace: field.spawnTrace?.report(), alive: enemies.filter(e => e.alive).length });
  const helm = document.getElementById('battle-helm');
  let shown;
  field.status = () => {
    const mode = say(field.driven() ? '외부 조종 감지' : '자율 기동');
    if (mode === shown) return;
    helm.textContent = shown = mode;
  };
  field.onDamage = share => field.breach?.damage(share);
  field.onKill = (e, crushed) => {
    field.argos?.kill(e, crushed);
    field.breach?.kill(e);
    add(s.kills, e.isJet ? 'jet' : e.kind);
    earnScrap(scrapFor(e, crushed), s);
    if (e.country) add(s.byCountry.kills, e.country);
  };
  const last = { x: 0, z: 0 };
  let at, idleAt;
  /** 살아 있는 적과 땅에 묻히거나 벽 안에 든 유닛을 센다. */
  field.watch = () => {
    const p = tankRoot.position, moved = Math.hypot(p.x - last.x, p.z - last.z);
    if (moved < 5) s.driven += moved;
    last.x = p.x; last.z = p.z;
    const tile = field.tick % 15 ? at : world.frame.at(p.x, p.z);
    if (tile !== at) { if (at) s.tiles++; at = tile; }
    let alive = 0, striking = false;
    for (const e of enemies) {
      if (!e.alive) continue;
      alive++;
      if (e.isJet) {
        // 함께 강하하는 전투기는 한 편대로 보고 첫 진입에만 알린다.
        const dive = e.jetPhase === 'dive';
        if (dive && !e.prey && !e.dived && !diving && !striking) field.argos?.dive(e.country);
        striking ||= dive;
        e.dived = dive;
        continue;
      }
      if (field.tick % 15) continue;
      const q = e.root.position;
      if (e.kind !== 'air') {
        // 35m 안으로 들어온 순간에 한 번. 벗어나면 다시 센다.
        const near = Math.hypot(q.x - p.x, q.z - p.z) <= 35;
        if (near && !e.close) field.argos?.near(e.country);
        e.close = near;
      }
      if (!e.buried && q.y < field.land(q.x, q.z) - .6) { e.buried = true; s.buried++; field.note(`${e.kind} #${e.id} 땅속`, q); }
      if (!e.inWall && field.cellOf(q.x, q.z).some(b => !b.isDeck && !b.over && b.state === 'intact' && q.y < b.baseY + b.h && field.gap(b, q.x, q.z) === 0)) { e.inWall = true; s.inWall++; field.note(`${e.kind} #${e.id} 건물 안`, q); }
    }
    diving = striking;
    s.peakAlive = Math.max(s.peakAlive, alive);
    if (!alive && Math.abs(late.steeringPolicy.linearVel) < .2 && !field.driven()) {
      idleAt ??= field.clock;
      s.longestIdle = Math.max(s.longestIdle, field.clock - idleAt);
    } else idleAt = undefined;
    if (field.tick % 15 === 0 && !s.tankBuried && !field.ford?.phase && p.y < field.land(p.x, p.z) - 1.2) { s.tankBuried = true; s.buried++; field.note('탱크 땅속', p); }
  };
}

const keepKey = 'lq-battle-drive-lock';

export function makePilot(random) {
  // ── 누가 모는가 ──
  // 이동 키와 화면 조종 원판만 조종을 가져온다. 발사·조준·시점은 조종을 바꾸지 않는다.
  let locked = false, resumed = -Infinity, manual = false;
  try { locked = field.records.getItem(keepKey) === '1'; } catch { /* 저장이 막힌 브라우저는 이번 전투에서만 고른다 */ }
  const manualSteer = manualSteering(locked);
  field.driveLocked = () => manualSteer.locked;
  const saveLock = on => {
    try { field.records.confirm(keepKey, on ? '1' : '0'); } catch { /* 이번 전투에서만 고른다 */ }
  };
  field.startAutomaticDrive = () => {
    if (manualSteer.locked) saveLock(false);
    manualSteer.startAutomatic();
    manual = false;
  };
  field.lockDrive = on => {
    if (on === manualSteer.locked) return;
    manualSteer.lock(on, field.clock);
    saveLock(on);
  };
  const navigation = navigationPilot(), handInput = { throttle: 0, steer: 0 }, pilotInput = { ...handInput };
  field.driven = () => manual;
  field.helm = (_dt, throttle, steer, hand) => {
    const { clock } = field;
    const was = manual;
    // 열람 기록을 읽는 동안에는 주행 키를 받지 않는다. 직접으로 잠갔으면 서 있고, 아니면 스스로 간다.
    const reading = field.readingArchive;
    if (reading) { throttle = steer = 0; hand = false; }
    manual = reading ? manualSteer.locked : manualSteer.active(clock, hand) || document.body.hasAttribute('data-battle-lab');
    const { vL, vR } = late.steeringPolicy;
    field.navigation.step(!manual, !hand && Math.max(Math.abs(vL), Math.abs(vR)) < .35, was || manual);
    if (manual && !was) navigation.reset();
    if (was && !manual && field.navigation.stops.length) field.navigation.resume();
    if (!field.navigation.stops.length && field.obstacle) navigation.reset();
    fight(clock);
    if (manual) { path = null; handInput.throttle = throttle; handInput.steer = steer; return handInput; }
    if (was) { resumed = clock; escape = 0; haltFrom = clock - 13; haltUntil = -1; mark = { clock, x: tankRoot.position.x, z: tankRoot.position.z }; }
    if (field.navigation.stops.length) {
      const route = navigation.drive();
      if (route) { path = null; return route; }
    }
    return field.pilot();
  };
  /** 적이 줄면 다음 웨이브를 부르고, 겨눈 적에게 미사일을 쏜다. 누가 몰든 이어진다. */
  function fight(clock) {
    if (!document.body.hasAttribute('data-battle-lab')) {
      field.advanceWave(tour.fight);
      field.assignAttackers();
    }
    if (podTurn(late.podMissileGauge) && late.mainTarget && !field.obstacle && clock >= podAt) {
      const ready = podTarget();
      if (ready) fireTurretMissilePod();
      podAt = clock + (ready ? POD.burstGapS : .2);
    }
  }
  const podTurn = podBurst();
  late.mainAutoAim = late.gradedSteer = true;
  // 원본이 여는 순간 난수로 정한 부포의 첫 발사 시각도 씨앗에서 다시 뽑는다.
  for (const mod of weaponModules) { mod.userData.fireCd = .3 + random() * .4; mod.userData.missileCd = 1.6 + random(); }
  let path = null, onward = false, at = 0, turned = 0, haltFrom = -99, haltUntil = -1, podAt = 4, escape = 0, turn = 1, mark = { clock: 0, x: 0, z: 0 };
  // 검사용: 자동 조종이 갈 곳을 정해 준다. 길 종류(heavy·light)와 여러 곳을 차례로 받는다.
  const tour = field.tour = { kind: 'heavy', stops: null, fight: true };
  field.travelYaw = () => {
    if (!manual && field.navigation.paths[0]) return navigation.heading();
    const p = tankRoot.position, waypoint = path?.[at];
    return !manual && waypoint ? Math.atan2(waypoint[0] - p.x, waypoint[1] - p.z) : tankRoot.rotation.y;
  };
  let chooseAt = -Infinity;
  function openGround(x, z) {
    for (let i = 0; i < 8; i++) {
      const yaw = tankRoot.rotation.y + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 4;
      const px = x + 24 * Math.sin(yaw), pz = z + 24 * Math.cos(yaw);
      if (!field.ready2(px, pz) || field.water(px, pz)) continue;
      if (field.cellOf(px, pz).some(b => !b.isDeck && !b.over && b.state === 'intact' && field.gap(b, px, pz) < 5)) continue;
      path = [[px, pz]]; at = 0; return;
    }
  }
  const choose = () => {
    path = null;
    if (!field.roadsReady()) return;
    const { x, z } = tankRoot.position, near = field.roadEntry('civil');
    if (near?.gap > 12) { path = [near.on]; at = 0; return; }
    const wide = field.reached(tour.kind), kind = wide ? tour.kind : 'civil';
    const found = wide ?? field.reached(kind);
    if (!found) { openGround(x, z); return; }
    const { at: spots, cost } = found;
    if (tour.stops?.length) {
      const [gx, gz] = tour.stops[0];
      if (Math.hypot(gx - x, gz - z) < 30) { tour.stops.shift(); return; }
      let best = -1, least = Infinity;
      for (let i = 0; i < cost.length; i++) if (cost[i] < 1e9) { const d = Math.hypot(spots[i * 3] - gx, spots[i * 3 + 1] - gz); if (d < least) { least = d; best = i; } }
      // 닿을 수 있는 가장 가까운 길목까지 왔으면 다음 곳으로 간다.
      if (best < 0 || Math.hypot(spots[best * 3] - x, spots[best * 3 + 1] - z) < 14) { tour.stops.shift(); return; }
      path = field.routeTo(kind, best)?.points ?? null;
      at = 1;
      return;
    }
    // 폭 9m 이상 도로망에서 150~480m 떨어진 교차점을 씨앗으로 고른다.
    const far = [];
    for (let i = 0; i < cost.length; i++) { const d = Math.hypot(spots[i * 3] - x, spots[i * 3 + 1] - z); if (d > 150 && d < 480 && cost[i] < 900) far.push(i); }
    // 지금 가던 쪽으로 이어지는 길을 고른다. 조종을 넘겨받은 자리와 길을 다시 이은 때에는 더 많이 견준다. 돌아서거나 멈칫하지 않는다.
    let least = Infinity;
    for (let i = far.length ? onward || field.clock - resumed < 1 ? 24 : 5 : 0; i > 0; i--) {
      const points = field.routeTo(kind, far[Math.floor(random() * far.length)])?.points, ahead = points?.find(([a, b]) => Math.hypot(a - x, b - z) > 14);
      if (!ahead) continue;
      const bend = Math.abs(wrap(Math.atan2(ahead[0] - x, ahead[1] - z) - tankRoot.rotation.y));
      if (bend < least) { least = bend; path = points; at = 1; }
    }
    if (!path) {
      let farthest = 14, end = -1;
      for (let i = 0; i < cost.length; i++) if (cost[i] < 900) {
        const d = Math.hypot(spots[i * 3] - x, spots[i * 3 + 1] - z);
        if (d > farthest) { end = i; farthest = d; }
      }
      if (end >= 0) { path = field.routeTo(kind, end)?.points; at = 1; }
    }
    if (!path) openGround(x, z);
    onward = false;
  };
  const drive = (throttle, steer = 0) => {
    pilotInput.throttle = throttle; pilotInput.steer = steer;
    return pilotInput;
  };
  field.pilot = () => {
    const p = tankRoot.position, clock = field.clock;
    const target = late.mainTarget;
    if (escape > clock) return drive(-1, turn);
    // 겨눈 적이 보이면 멈춰 쏜다. 한 번에 12초까지, 그 뒤 8초는 달린다.
    if (!field.navigation.stops.length && target && field.mainInRange && !field.mainPitchBlocked && !target.isJet && clock > haltUntil) { if (clock - haltFrom > 20) haltFrom = clock; if (clock - haltFrom < 12) { mark = { clock, x: p.x, z: p.z }; return drive(0); } }
    if (turned !== field.roadsTurn) { turned = field.roadsTurn; path = null; onward = true; chooseAt = -Infinity; } // 길이 바뀌면 새로 고른다
    if ((!path || at >= path.length) && clock >= chooseAt) { choose(); chooseAt = clock + .5; }
    if (!path) return drive(0);
    while (at < path.length && Math.hypot(path[at][0] - p.x, path[at][1] - p.z) < 9) at++;
    if (at >= path.length) return drive(0);
    const err = wrap(Math.atan2(path[at][0] - p.x, path[at][1] - p.z) - tankRoot.rotation.y);
    if (clock - mark.clock > 5) {
      if (Math.hypot(p.x - mark.x, p.z - mark.z) < 1.5 && Math.abs(err) < .6) { field.stats.tankStuck++; field.note('탱크 5초 동안 1.5m 못 감', p); escape = clock + 2.2; turn = random() < .5 ? 1 : -1; path = null; mark = { clock: clock + 2.2, x: p.x, z: p.z }; return drive(-1, turn); }
      mark = { clock, x: p.x, z: p.z };
    }
    if (Math.abs(err) > .6 && Math.abs(err) < 1.4 && clock - resumed < 3 && late.steeringPolicy.linearVel > 1.5) return drive(.6, Math.sign(err));
    if (Math.abs(err) > .6) return drive(0, Math.sign(err));
    return drive(1, Math.abs(err) > .02 ? Math.max(-1, Math.min(1, err * 1.8)) : 0);
  };
}

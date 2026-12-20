// 정본: [스스로 싸우는 탱크](../../../game-mode/README.md#스스로-싸우는-탱크)
// 전투의 집계와 자동 조종. 조종은 원본의 키 입력과 같은 값(전진·후진·좌우)만 낸다.
import { late } from '../../../game-mode/src/late.js';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { enemies } from '../../../game-mode/src/enemies/assets.js';
import { weaponModules } from '../../../game-mode/src/tank/modules.js';
import { fireTurretMissilePod } from '../../../game-mode/src/weapons/guns.js';
import { field } from '../../../game-mode/src/field/hook.js';

const wrap = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
const fresh = () => ({ waves: 0, spawned: { heavy: 0, light: 0, air: 0, jet: 0 }, shots: {}, hits: {}, buildings: 0, decks: 0, kills: { heavy: 0, light: 0, air: 0, jet: 0 }, falls: {}, street: {}, noSpawn: 0, lost: 0, stuck: 0, tankStuck: 0, buried: 0, inWall: 0, driven: 0, tiles: 0, errors: [], notes: [] });

/** 집계 줄에 쓰는 도시 이름. 광주는 광주광역시로 읽히지 않게 도를 붙인다. */
const cityNames = { gwangju: '경기 광주', seoul: '서울' };

export function wireTally(world, city) {
  const s = field.stats = fresh(), add = (table, key) => { table[key] = (table[key] ?? 0) + 1; };
  field.add = key => add(s.street, key);
  field.onShot = kind => add(s.shots, kind);
  field.onHit = (shot, { hitPlayer, directHitEnemy, directHitBuilding, hitGround }) => {
    const on = hitPlayer ? '탱크' : directHitEnemy ? '적' : directHitBuilding ? (directHitBuilding.isDeck ? '다리' : '건물') : hitGround ? '땅' : '소멸';
    add(s.hits[shot.kind] ??= {}, on);
    if (on !== '소멸') field.strike(directHitBuilding && !directHitBuilding.isDeck ? '건물' : directHitEnemy || hitPlayer ? '차량' : '땅', directHitBuilding && !directHitBuilding.isDeck ? field.outward(directHitBuilding, shot.grp.position) : undefined, directHitBuilding);
    if (shot.kind === 'main' && on !== '소멸') field.knock(shot.grp.position.x, shot.grp.position.z, 7);
  };
  field.onCollapse = b => { if (b.isDeck) s.decks++; else s.buildings++; field.note(b.isDeck ? `${b.name} ${b.part}번 칸 절단` : `건물 붕괴 ${b.h}m`, b); };
  field.onFall = who => add(s.falls, who);
  field.note = (text, p) => { if (s.notes.length < 400) s.notes.push(`${field.clock.toFixed(1)}s ${text} (${p.x.toFixed(0)}, ${p.z.toFixed(0)})`); };
  field.report = () => ({ seed: field.seed, seconds: +field.clock.toFixed(1), ...structuredClone(s), alive: enemies.filter(e => e.alive).length });
  const box = document.createElement('div'), [place, helm, tally] = ['span', 'strong', 'span'].map(tag => document.createElement(tag)), lock = field.lockKey = document.createElement('button');
  box.className = 'field-status';
  lock.type = 'button'; lock.textContent = '직접 조종 고정'; lock.className = 'drive-lock';
  place.textContent = cityNames[city.id];
  box.append(place, helm, tally, lock);
  document.body.append(box);
  let shown = '';
  field.status = () => {
    const { shots, hits, buildings, decks, kills } = s, dead = kills.heavy + kills.light + kills.air + kills.jet;
    // 두 상태 문구는 사용자가 정했다.
    const mode = field.driven() ? 'EXTERNAL OVERRIDE DETECTED' : 'AUTONOMOUS EXECUTION', text = `주포 ${shots.main ?? 0}발 중 명중 ${hits.main?.적 ?? 0} · 적 ${dead}기 파괴 · 건물 ${buildings}채 · 다리 ${decks}칸`;
    if (mode + text === shown) return;
    helm.textContent = mode; tally.textContent = text; shown = mode + text;
  };
  const counted = new WeakSet(), last = { x: 0, z: 0 };
  let at;
  /** 걸음마다: 파괴한 적을 세고, 땅에 묻히거나 벽 안에 든 유닛을 찾는다. */
  field.watch = () => {
    const p = tankRoot.position, moved = Math.hypot(p.x - last.x, p.z - last.z);
    if (moved < 5) s.driven += moved;
    last.x = p.x; last.z = p.z;
    const tile = field.tick % 15 ? at : world.frame.at(p.x, p.z);
    if (tile !== at) { if (at) s.tiles++; at = tile; }
    for (const e of enemies) {
      if (!e.alive) { if (!counted.has(e)) { counted.add(e); s.kills[e.isJet ? 'jet' : e.kind]++; } continue; }
      if (field.tick % 15 || e.isJet) continue;
      const q = e.root.position;
      if (!e.buried && q.y < field.land(q.x, q.z) - .6) { e.buried = true; s.buried++; field.note(`${e.kind} #${e.id} 땅속`, q); }
      if (!e.inWall && field.cellOf(q.x, q.z).some(b => !b.isDeck && b.state === 'intact' && q.y < b.baseY + b.h && field.gap(b, q.x, q.z) === 0)) { e.inWall = true; s.inWall++; field.note(`${e.kind} #${e.id} 건물 안`, q); }
    }
    if (field.tick % 15 === 0 && !s.tankBuried && p.y < field.land(p.x, p.z) - 1.2) { s.tankBuried = true; s.buried++; field.note('탱크 땅속', p); }
  };
}

const handsOff = 3, keepKey = 'lq-battle-drive-lock'; // 손을 뗀 뒤 이만큼 지나면 탱크가 다시 스스로 몬다(초, 사용자 지시)

export function makePilot(random, canvas) {
  // ── 누가 모는가 ──
  // 이동 키와 화면 조종 원판만 조종을 가져온다. 발사·조준·시점은 조종을 바꾸지 않는다.
  let locked = false, touched = -Infinity, resumed = -Infinity, manual = false, viewed = -Infinity, yawWas, looking = false, aside = .5;
  try { locked = localStorage.getItem(keepKey) === '1'; } catch { /* 저장이 막힌 브라우저는 이번 전투에서만 고른다 */ }
  const showLock = () => { field.lockKey.classList.toggle('active', locked); field.lockKey.setAttribute('aria-pressed', String(locked)); };
  field.lockKey.addEventListener('click', () => { locked = !locked; if (!locked) touched = field.clock; try { localStorage.setItem(keepKey, locked ? '1' : '0'); } catch { /* 위와 같다 */ } showLock(); });
  showLock();
  canvas.addEventListener('pointerdown', () => { looking = true; });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { looking = false; });
  field.driven = () => manual;
  field.helm = (dt, throttle, steer, hand) => {
    const { clock } = field;
    if (hand) touched = clock;
    const was = manual;
    manual = locked || clock - touched < handsOff;
    fight(clock);
    look(dt, clock, was);
    if (manual) { path = null; return { throttle, steer }; }
    if (was) { resumed = clock; escape = 0; haltFrom = clock - 13; haltUntil = -1; mark = { clock, x: tankRoot.position.x, z: tankRoot.position.z }; }
    return field.pilot(dt);
  };
  /** 스스로 몰 때 시점은 탱크 뒤를 따라간다. 사용자가 돌린 시점은 3초 동안 두었다가 천천히 되돌린다. */
  function look(dt, clock, was) {
    if (yawWas !== undefined && Math.abs(late.tgtYaw - yawWas) > 1e-6 || looking && viewed > clock - handsOff) viewed = clock;
    if (manual) viewed = -Infinity;
    const since = Math.min(clock - viewed - handsOff, manual || was ? 0 : clock - resumed);
    // 비스듬한 뒤가 건물에 막히면 덜 비스듬한 쪽이나 반대쪽에서 본다. 좁은 길에서는 길을 따라 바로 뒤에서 보게 된다.
    if (since > 0 && field.tick % 20 === 0) { const open = [aside, .5, .25, 0, -.25, -.5].map(value => [value, field.camOpen(tankRoot.rotation.y + Math.PI + value)]), most = Math.max(...open.map(([, share]) => share)); if (open[0][1] < Math.min(.8, most - .12)) [aside] = open.slice(1).find(([, share]) => share > most - .06); else if (aside !== .5 && open[1][1] > .9) aside = .5; }
    if (since > 0) late.tgtYaw = late.camYaw + wrap(tankRoot.rotation.y + Math.PI + aside - late.camYaw) * Math.min(1, dt * 2 * Math.min(1, since / 3));
    yawWas = late.tgtYaw;
  }
  /** 적이 줄면 다음 웨이브를 부르고, 겨눈 적에게 미사일을 쏜다. 누가 몰든 이어진다. */
  function fight(clock) {
    const p = tankRoot.position, alive = enemies.filter(e => e.alive && !e.isJet);
    // 230m 안의 적이 3기 이하면 다음 웨이브를 부른다(원본의 E 키). 멀리 처진 적까지 합쳐 24기를 넘기지 않는다.
    if (tour.fight && field.roadsReady() && clock >= waveAt && alive.length <= 16 && alive.filter(e => e.root.position.distanceTo(p) < 230).length <= 3) { field.spawnWave(); waveAt = clock + 20; }
    if (late.mainTarget && clock >= podAt && late.podMissileGauge >= 1) { fireTurretMissilePod(); podAt = clock + 2.8; }
  }
  late.mainAutoAim = late.gradedSteer = true;
  // 원본이 여는 순간 난수로 정한 부포의 첫 발사 시각도 씨앗에서 다시 뽑는다.
  for (const mod of weaponModules) { mod.userData.fireCd = .3 + random() * .4; mod.userData.missileCd = 1.6 + random(); }
  let path = null, onward = false, at = 0, turned = 0, haltFrom = -99, haltUntil = -1, podAt = 4, waveAt = 1, escape = 0, turn = 1, mark = { clock: 0, x: 0, z: 0 };
  // 검사용: 자동 조종이 갈 곳을 정해 준다. 길 종류(heavy·light)와 여러 곳을 차례로 받는다.
  const tour = field.tour = { kind: 'heavy', stops: null, fight: true };
  const choose = () => {
    const found = field.reached?.(tour.kind);
    if (!found) return;
    const { x, z } = tankRoot.position, { nodes, cost } = found;
    path = null;
    if (tour.stops?.length) {
      const [gx, gz] = tour.stops[0];
      if (Math.hypot(gx - x, gz - z) < 30) { tour.stops.shift(); return; }
      let best = -1, least = Infinity;
      for (let i = 0; i < nodes.length; i++) if (cost[i] < 1e9) { const d = Math.hypot(nodes[i][0] - gx, nodes[i][1] - gz); if (d < least) { least = d; best = i; } }
      // 닿을 수 있는 가장 가까운 길목까지 왔으면 다음 곳으로 간다.
      if (best < 0 || Math.hypot(nodes[best][0] - x, nodes[best][1] - z) < 14) { tour.stops.shift(); return; }
      path = field.routeTo(tour.kind, best)?.points ?? null;
      at = 1;
      return;
    }
    // 폭 9m 이상 도로망에서 150~480m 떨어진 교차점을 씨앗으로 고른다.
    const far = [];
    for (let i = 0; i < nodes.length; i++) { const d = Math.hypot(nodes[i][0] - x, nodes[i][1] - z); if (d > 150 && d < 480 && cost[i] < 900) far.push(i); }
    // 지금 가던 쪽으로 이어지는 길을 고른다. 조종을 넘겨받은 자리와 길을 다시 이은 때에는 더 많이 견준다. 돌아서거나 멈칫하지 않는다.
    let least = Infinity;
    for (let i = far.length ? onward || field.clock - resumed < 1 ? 24 : 5 : 0; i > 0; i--) {
      const points = field.routeTo(tour.kind, far[Math.floor(random() * far.length)])?.points, ahead = points?.find(([a, b]) => Math.hypot(a - x, b - z) > 14);
      if (!ahead) continue;
      const bend = Math.abs(wrap(Math.atan2(ahead[0] - x, ahead[1] - z) - tankRoot.rotation.y));
      if (bend < least) { least = bend; path = points; at = 1; }
    }
    onward = false;
  };
  field.pilot = dt => {
    const p = tankRoot.position, clock = field.clock;
    const target = late.mainTarget;
    if (escape > clock) return { throttle: -1, steer: turn };
    // 겨눈 적이 보이면 멈춰 쏜다. 한 번에 12초까지, 그 뒤 8초는 달린다.
    if (target && !target.isJet && clock > haltUntil) { if (clock - haltFrom > 20) haltFrom = clock; if (clock - haltFrom < 12) { mark = { clock, x: p.x, z: p.z }; return { throttle: 0, steer: 0 }; } }
    if (turned !== field.roadsTurn) { turned = field.roadsTurn; path = null; onward = true; } // 길이 바뀌면 새로 고른다
    if (!path || at >= path.length) { choose(); if (!path) { mark = { clock, x: p.x, z: p.z }; return { throttle: 0, steer: 0 }; } }
    while (at < path.length && Math.hypot(path[at][0] - p.x, path[at][1] - p.z) < 9) at++;
    if (at >= path.length) return { throttle: 0, steer: 0 };
    const err = wrap(Math.atan2(path[at][0] - p.x, path[at][1] - p.z) - tankRoot.rotation.y);
    if (clock - mark.clock > 5) {
      if (Math.hypot(p.x - mark.x, p.z - mark.z) < 1.5 && Math.abs(err) < .6) { field.stats.tankStuck++; field.note('탱크 5초 동안 1.5m 못 감', p); escape = clock + 2.2; turn = random() < .5 ? 1 : -1; path = null; mark = { clock: clock + 2.2, x: p.x, z: p.z }; return { throttle: -1, steer: turn }; }
      mark = { clock, x: p.x, z: p.z };
    }
    if (Math.abs(err) > .6 && Math.abs(err) < 1.4 && clock - resumed < 3 && late.steeringPolicy.linearVel > 1.5) return { throttle: .6, steer: Math.sign(err) };
    if (Math.abs(err) > .6) return { throttle: 0, steer: Math.sign(err) };
    return { throttle: 1, steer: Math.abs(err) > .02 ? Math.max(-1, Math.min(1, err * 1.8)) : 0 };
  };
}

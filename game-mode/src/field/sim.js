// 시험장의 자동 전투(?sim=1)와 집계. 조종은 원본의 키 입력과 같은 값(전진·후진·좌우)만 낸다.
import { late } from '../late.js';
import { tankRoot } from '../tank/hull.js';
import { enemies } from '../enemies/assets.js';
import { knock } from './street.js';
import { weaponModules } from '../tank/modules.js';
import { fireTurretMissilePod } from '../weapons/guns.js';
import { field } from './hook.js';

const wrap = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };

export const freshStats = () => ({ waves: 0, spawned: { heavy: 0, light: 0, air: 0, jet: 0 }, shots: {}, hits: {}, buildings: 0, decks: 0, kills: { heavy: 0, light: 0, air: 0, jet: 0 }, falls: {}, noSpawn: 0, lost: 0, stuck: 0, tankStuck: 0, buried: 0, inWall: 0, driven: 0, 나무: 0, 가로등: 0, errors: [], notes: [] });

let box;
export function wireStats() {
  const s = () => field.stats, add = (table, key) => { table[key] = (table[key] ?? 0) + 1; };
  field.onShot = kind => add(s().shots, kind);
  field.onHit = (shot, { hitPlayer, directHitEnemy, directHitBuilding, hitGround }) => {
    const on = hitPlayer ? '탱크' : directHitEnemy ? '적' : directHitBuilding ? (directHitBuilding.isDeck ? '다리' : '건물') : hitGround ? '땅' : '소멸';
    add(s().hits[shot.kind] ??= {}, on);
    if (shot.kind === 'main' && on !== '소멸') knock(shot.grp.position.x, shot.grp.position.z, 7);
  };
  field.onCollapse = b => { if (b.isDeck) s().decks++; else s().buildings++; field.note(b.isDeck ? `${b.name} ${b.part}번 칸 절단` : `건물 붕괴 ${b.h}m`, b); };
  field.onFall = who => add(s().falls, who);
  field.note = (text, p) => { if (s().notes.length < 400) s().notes.push(`${field.clock.toFixed(1)}s ${text} (${p.x.toFixed(0)}, ${p.z.toFixed(0)})`); };
  field.report = () => {
    const { x, y, z } = tankRoot.position, sum = [x, y, z, tankRoot.rotation.y, ...enemies.flatMap(e => [e.root.position.x, e.root.position.y, e.root.position.z, e.hp])];
    let mark = 2166136261; for (const v of sum) for (const c of v.toFixed(6)) mark = Math.imul(mark ^ c.charCodeAt(0), 16777619);
    return { seed: field.seed, seconds: +field.clock.toFixed(2), ...structuredClone(s()), alive: enemies.filter(e => e.alive).length, fingerprint: (mark >>> 0).toString(16) };
  };
  box = document.createElement('div'); box.className = 'field-status'; document.body.append(box);
  let shown = '';
  field.status = () => {
    const { shots, hits, buildings, decks, kills } = s(), dead = Object.values(kills).reduce((a, b) => a + b, 0), hit = hits.main?.적 ?? 0;
    const text = `광주 경안천${field.sim ? ` · 자동 전투 · 씨앗 ${field.seed} · ${Math.floor(field.clock)}초` : ''} · 주포 ${shots.main ?? 0}발 중 명중 ${hit} · 적 ${dead}기 파괴 · 건물 ${buildings}채 · 다리 ${decks}칸`;
    if (text !== shown) box.textContent = shown = text;
  };
}

const counted = new WeakSet(), last = { x: 0, z: 0 };
/** 걸음마다: 파괴한 적을 세고, 땅에 묻히거나 벽 안에 든 유닛을 찾는다. */
export function watch() {
  const s = field.stats, p = tankRoot.position, moved = Math.hypot(p.x - last.x, p.z - last.z);
  if (moved < 5) s.driven += moved;
  last.x = p.x; last.z = p.z;
  for (const e of enemies) {
    if (!e.alive) { if (!counted.has(e)) { counted.add(e); s.kills[e.isJet ? 'jet' : e.kind]++; } continue; }
    if (field.tick % 15 || e.isJet) continue;
    const q = e.root.position;
    if (!e.buried && q.y < field.land(q.x, q.z) - .6) { e.buried = true; s.buried++; field.note(`${e.kind} #${e.id} 땅속`, q); }
    if (!e.inWall && field.near(q.x, q.z, 2).some(b => !b.isDeck && b.state === 'intact' && q.y < b.baseY + b.h && field.gap(b, q.x, q.z) === 0)) { e.inWall = true; s.inWall++; field.note(`${e.kind} #${e.id} 건물 안`, q); }
  }
  if (field.tick % 15 === 0 && !s.tankBuried && p.y < field.land(p.x, p.z) - 1.2) { s.tankBuried = true; s.buried++; field.note('탱크 땅속', p); }
}

export function makePilot(random) {
  late.mainAutoAim = true;
  // 원본이 여는 순간 난수로 정한 부포의 첫 발사 시각도 씨앗에서 다시 뽑는다.
  for (const mod of weaponModules) { mod.userData.fireCd = .3 + random() * .4; mod.userData.missileCd = 1.6 + random(); }
  let path = null, at = 0, turned = 0, haltFrom = -99, haltUntil = -1, podAt = 4, waveAt = 1, escape = 0, turn = 1, mark = { clock: 0, x: 0, z: 0 };
  const choose = () => {
    // 폭 9m 이상 도로망에서 150~480m 떨어진 교차점을 씨앗으로 고른다.
    const { nodes, inside } = field.networks.heavy, { x, z } = tankRoot.position, far = nodes.filter(([nx, nz], i) => inside[i] && Math.hypot(nx - x, nz - z) > 150 && Math.hypot(nx - x, nz - z) < 480);
    for (let tries = 0; tries < 8 && far.length; tries++) {
      const way = field.route('heavy', [x, z], far[Math.floor(Math.random() * far.length)]);
      if (way && way.metres < 900) { path = way.points; at = 1; return; }
    }
    path = null;
  };
  field.pilot = dt => {
    const p = tankRoot.position, clock = field.clock;
    const alive = enemies.filter(e => e.alive && !e.isJet);
    // 230m 안의 적이 3기 이하면 다음 웨이브를 부른다(원본의 E 키). 멀리 처진 적까지 합쳐 24기를 넘기지 않는다.
    if (clock >= waveAt && alive.length <= 16 && alive.filter(e => e.root.position.distanceTo(p) < 230).length <= 3) { field.spawnWave(); waveAt = clock + 20; }
    const target = late.mainTarget;
    if (target && clock >= podAt && late.podMissileGauge >= 1) { fireTurretMissilePod(); podAt = clock + 2.8; }
    late.tgtYaw = late.camYaw + wrap(tankRoot.rotation.y + Math.PI + .5 - late.camYaw) * Math.min(1, dt * 2);
    if (escape > clock) return { throttle: -1, steer: turn };
    // 겨눈 적이 보이면 멈춰 쏜다. 한 번에 12초까지, 그 뒤 8초는 달린다.
    if (target && !target.isJet && clock > haltUntil) { if (clock - haltFrom > 20) haltFrom = clock; if (clock - haltFrom < 12) { mark = { clock, x: p.x, z: p.z }; return { throttle: 0, steer: 0 }; } }
    if (turned !== field.roadsTurn) { turned = field.roadsTurn; path = null; } // 다리가 끊기면 길을 새로 고른다
    if (!path || at >= path.length) { choose(); if (!path) return { throttle: 0, steer: 0 }; }
    while (at < path.length && Math.hypot(path[at][0] - p.x, path[at][1] - p.z) < 9) at++;
    if (at >= path.length) return { throttle: 0, steer: 0 };
    const err = wrap(Math.atan2(path[at][0] - p.x, path[at][1] - p.z) - tankRoot.rotation.y);
    if (clock - mark.clock > 5) {
      if (Math.hypot(p.x - mark.x, p.z - mark.z) < 1.5 && Math.abs(err) < .6) { field.stats.tankStuck++; field.note('탱크 5초 동안 1.5m 못 감', p); escape = clock + 2.2; turn = Math.random() < .5 ? 1 : -1; path = null; mark = { clock: clock + 2.2, x: p.x, z: p.z }; return { throttle: -1, steer: turn }; }
      mark = { clock, x: p.x, z: p.z };
    }
    if (Math.abs(err) > .6) return { throttle: 0, steer: Math.sign(err) };
    return { throttle: 1, steer: Math.abs(err) > .09 ? Math.sign(err) : 0 };
  };
}

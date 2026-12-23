// 정본: [아르고스 소개 영상](README.md#장면표)
// 자리는 그 자리 도로를 따라 [왼쪽, 앞](m)으로 적는다. 시각은 12월 23일의 지도 시각이고, 해는 16시 46분에 4도 높이로 낮아져 17시 17분에 진다.
import { clamp, ease, iso, mix } from './math.js';

const dusk = { wet: .12, density: .0009, glow: .22 }, haze = { wet: .22, density: .0024, glow: .26 };
const warm = { exposure: .95, saturation: .95, contrast: .2, halo: .4, corner: .35, grain: .035 };
const place = (at, home, clock, air, look) => ({ at, home, clock, air, look: { ...warm, ...look } });
const sejong = place([37.5712, 126.9769], [-1245, -5793.8, Math.PI], '16:46', dusk);
const hongdae = place([37.5563, 126.9236], [-6073.2, -3956.7, 2.321], '16:48', dusk);
const gangnam = place([37.5030, 127.0420], [3163.7, 2279.9, .40], '17:00', dusk, { exposure: 1.1 });
const river = place([37.5170, 126.9960], [221, 444, Math.PI], '17:04', { wet: .2, density: .0014, glow: .24 }, { exposure: .9 });
const sillim = place([37.4842, 126.9296], [-5791, 4033.3, -1.004], '17:46', { wet: .5, density: .004, glow: .34, height: 26 }, { exposure: 1.35, saturation: .75, halo: .7 });

/** 도로 위 한 점: 그 자리의 처음 방향에서 왼쪽 side, 앞 front. */
const on = (p, side, front) => { const [x, z, yaw] = p.home, s = Math.sin(yaw), c = Math.cos(yaw); return [x + s * front + c * side, z + c * front - s * side]; };
const ground = (s, p, side, front, up = 0) => { const [x, z] = on(p, side, front); return [x, s.ground(x, z) + up, z]; };
/** 강에서는 바닥이 아니라 수면에서 높이를 잰다. */
const afloat = (s, p, side, front, up) => { const [x, z] = on(p, side, front); return [x, (s.field.waterY(x, z) ?? 6) + up, z]; };
const put = (s, p, side, front, turn = 0) => { const [x, z] = on(p, side, front); s.place(x, z, p.home[2] + turn); };
const once = (s, key, t, at, act) => { if (t >= at && !(s.done ??= {})[key]) { s.done[key] = true; act(); } };
const near = (s, p, side, front) => { const [x, z] = on(p, side, front); return s.field.near(x, z, 30).filter(b => !b.isDeck).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; };
/** 건물을 길 위 한 점 쪽으로 무너뜨린다. */
const fell = (s, b, [x, z]) => { if (!b || b.state !== 'intact') return; s.game.collapseBuilding(b, s.tank.position.clone().set(x - b.x, 0, z - b.z).normalize(), null); s.log('fell'); };
const blast = (s, [x, y, z], size) => { s.game.spawnImpactExplosion(s.tank.position.clone().set(x, y, z), size); s.log('blast', { size }); };
const lamp = (at, power, color = [1, .74, .46], reach = 46) => ({ at, power, color, reach });

// 무리
const K2 = ['heavy', 'kor-k2'], K21 = ['light', 'kor-k21'], M1 = ['heavy', 'usa-m1a2-sepv3'], STRYKER = ['light', 'usa-stryker'], T90 = ['heavy', 'rus-t-90m'], BTR = ['light', 'rus-btr-82a'], APACHE = ['air', 'usa-ah-64e'], KA52 = ['air', 'rus-ka-52'], JET = ['jet', 'kor-kf-21'];
const armor = [K2, K21, M1, STRYKER];
/** 기갑 부대를 줄지어 세운다. sides 는 줄마다의 왼쪽 자리, from 은 첫 대의 앞 자리, step 은 앞뒤 간격(음수면 뒤로 이어진다). */
function column(s, p, { sides, from, step, rows, turn = 0, kinds = armor, frail = true }) {
  const made = [];
  for (let r = 0; r < rows; r++) for (const [c, side] of sides.entries()) {
    const [x, z] = on(p, side + Math.sin(r * 2.3 + c * 1.7) * .8, from + step * (r + (c % 2) * .42)), [kind, id] = kinds[(c + r) % kinds.length];
    made.push(s.enemy(kind, id, x, z, p.home[2] + turn + Math.sin(r * 3.1 + c) * .03, { frail }));
  }
  (s.herd ??= []).push(...made);
  return made;
}
/** 폭발에 헬기 잔해에 무너지지 않게 둘 것. 게임은 동상도 건물로 세어 무너뜨린다. 높이를 지면 아래로 두면 떨어지는 잔해가 지나간다. */
const spare = (s, p, side, front, reach = 26) => { const [x, z] = on(p, side, front); for (const b of s.field.near(x, z, reach)) { b.hp = b.maxHp = 1e9; b.h = -1e3; } };
const march = (list, speed, dt) => { for (const e of list) if (e.alive) { const a = e.root.rotation.y; e.root.position.x += Math.sin(a) * speed * dt; e.root.position.z += Math.cos(a) * speed * dt; e.filmMoved = speed * dt; } };
const aimAt = (s, e) => s.gunTo([e.root.position.x, e.root.position.y + 1.2, e.root.position.z]);
/** 정한 간격으로 포신을 바꿔 가며 가까운 줄부터 쏜다. */
function barrage(s, t, { from = 0, gap = .35, to = 99, list = s.herd, pods = 0, pick = [0, 3, 1, 5, 2, 7] }) {
  const alive = list.filter(e => e.alive && e.kind !== 'air').sort((a, b) => a.root.position.distanceTo(s.tank.position) - b.root.position.distanceTo(s.tank.position));
  const n = Math.floor((t - from) / gap);
  if (alive.length) s.aimGun(...aimAt(s, alive[Math.min(alive.length - 1, pick[Math.max(0, n + 1) % pick.length])]));
  if (n >= 0 && t < to && n !== s.shotNo) { s.shotNo = n; s.fire(n % 3); if (pods && n % pods === pods - 1) s.missile(); }
}
/** 헬기 편대. path(번호, 시각) 이 [왼쪽, 앞, 높이, 기울기, 방향] 을 준다. */
function squadron(s, p, count, path, kinds = [APACHE]) {
  s.path = (i, t) => { const [side, front, up, bank = 0, turn = 0] = path(i, t); return { side, front, up, bank, turn }; };
  s.fliers = Array.from({ length: count }, (_, i) => { const a = s.path(i, 0), [x, z] = on(p, a.side, a.front), [kind, id] = kinds[i % kinds.length]; return s.enemy(kind, id, x, z, p.home[2] + a.turn, { y: a.up }); });
  s.base = s.ground(...on(p, 0, 0));
}
function fly(s, p, t) {
  for (const [i, e] of (s.fliers ?? []).entries()) if (e.alive) {
    const a = s.path(i, t), [x, z] = on(p, a.side, a.front);
    e.root.position.set(x, s.base + a.up + Math.sin(t * 2.1 + i * 1.9) * .5, z);
    e.root.rotation.set(.16, p.home[2] + a.turn, a.bank + Math.sin(t * 1.3 + i) * .05);
  }
}
/** 전투기 한 대. delay 초만큼 늦게 닿도록 더 먼 데서 떠난다. */
function sortie(s, p, side, front, turn, delay, lift = 40) {
  const [ax, az] = on(p, side, front), yaw = p.home[2] + turn, y = s.ground(ax, az), dirX = Math.sin(yaw), dirZ = Math.cos(yaw), start = 150 + delay * 72;
  const e = s.game.spawnFighterJetSortie(0, { site: { x: ax - dirX * start, y: y + lift + 60, z: az - dirZ * start, aimX: ax, aimY: y, aimZ: az, dirX, dirZ, pullout: y + lift, start }, spec: s.specs['kor-kf-21'] });
  if (e) { s.enemies.push(e); e.hp = e.maxHp = 1e6; }
  return e;
}
const face = Math.PI;

export const shots = [
  { id: '01', ...sejong, air: { ...dusk, density: .0005 }, seconds: 4, units: armor,
    setup(s) { put(s, sejong, -34, -138); s.setGun(0, 2); s.foes = column(s, sejong, { sides: [-26, -34, -42], from: 60, step: 17, rows: 8, turn: face }); },
    start(s) { s.hush(); s.drive.throttle = 1; s.speed(7); },
    tick(s, t, dt) { march(s.herd, 8, dt); },
    camera: (s, t) => iso(ground(s, sejong, -30, mix(-50, -34, ease(t / 4))), 190, 18, mix(330, 240, ease(t / 4)), 700) },

  { id: '02', ...hongdae, air: haze, look: { ...hongdae.look, exposure: .72, halo: .3 }, seconds: 1.6,
    setup(s) { put(s, hongdae, 5, 66, face); s.setGun(0, 2); },
    start(s) { s.drive.throttle = 1; s.speed(8.4); },
    camera: (s, t) => ({ eye: s.local(-8.6, .9, -10.5), look: s.local(-2.4, 2.6, 8), fov: 44, roll: -.03, shake: .05 }) },

  { id: '03', ...hongdae, look: { ...hongdae.look, exposure: .62, halo: .2 }, seconds: 2.4, units: armor,
    setup(s) { put(s, hongdae, 5, 46, face); s.setGun(0, 1); column(s, hongdae, { sides: [-8, 0, 8, 16], from: -46, step: -15, rows: 6 }); },
    start(s) { s.hush(); s.drive.throttle = .8; s.speed(6); },
    tick(s, t, dt) { march(s.herd, 7, dt); },
    camera: (s, t) => ({ eye: ground(s, hongdae, -2.5, -158 + t * 9, 8.5 - t * .5), look: ground(s, hongdae, 5, 30, 5), fov: 26, shake: .03 }) },

  { id: '04', ...hongdae, seconds: 5.6, lead: 1, units: armor,
    setup(s) { put(s, hongdae, 5, 58, face); s.setGun(0, 1); column(s, hongdae, { sides: [-8, 0, 8, 16], from: -22, step: -15, rows: 7 }); s.b = near(s, hongdae, -36, -14); },
    start(s) { s.arm(); s.drive.throttle = .5; s.speed(3); },
    tick(s, t, dt) { march(s.herd, 7, dt); barrage(s, t, { from: -.5, gap: .3, to: 5.3, pods: 2 }); once(s, 'b', t, 1.7, () => fell(s, s.b, on(hongdae, 6, -26)));
      for (const [i, e] of s.herd.entries()) once(s, 'e' + i, t, 3.4 + (i % 13) * .15, () => { if (e.alive) s.kill(e); }); },
    camera: (s, t) => iso(ground(s, hongdae, 6, mix(-2, -14, ease(t / 5.6))), 45, 36, mix(164, 142, ease(t / 5.6))) },

  { id: '05', ...hongdae, clock: '16:50', look: { ...hongdae.look, exposure: .6, halo: .15 }, seconds: 1.4, lead: .4,
    setup(s) { put(s, hongdae, 5, 60, face); s.setGun(0, 1.5); },
    start(s) { s.drive.throttle = .4; s.speed(3); },
    tick(s, t) { for (const [i, at] of [0, .22, .44, .95, 1.1].entries()) once(s, 'f' + i, t, at, () => s.fire(i % 3)); },
    camera: (s, t) => ({ eye: s.local(-5.5, 3.6, 21), look: s.local(.6, 4.8, 0), fov: 36, kick: .8, shake: .03 }) },

  { id: '06', ...hongdae, clock: '16:50', air: haze, look: { ...hongdae.look, exposure: .85 }, seconds: 3, lead: 1.2, units: armor,
    setup(s) { put(s, hongdae, 5, 62, face); s.setGun(0, 1); column(s, hongdae, { sides: [-9, -1, 7], from: 4, step: -13, rows: 6 }); },
    start(s) { s.arm(); s.drive.throttle = .7; s.speed(4); },
    tick(s, t, dt) { march(s.herd, 5, dt); barrage(s, t, { from: -1, gap: .26, pods: 2, pick: [2, 0, 4, 1, 6, 3] }); },
    camera: (s, t) => ({ eye: ground(s, hongdae, 14.5, 31 - t * 3, 3.8), look: ground(s, hongdae, -1, -26, 3), fov: 46, kick: .5, shake: .05 }) },

  { id: '07', ...sejong, clock: '16:54', look: { ...sejong.look, exposure: 1.12 }, seconds: 4.2, lead: .4, units: [APACHE, KA52, ...armor],
    setup(s) { put(s, sejong, -36, -46); s.setGun(0, 16); spare(s, sejong, 2, 62);
      squadron(s, sejong, 8, (i, t) => [[-36, -20, -52, -8, -62, 2, -30, -46][i], 100 + [0, 14, 16, 30, 34, 44, 52, 62][i] - t * 15, 34 + (i % 3) * 5, 0, face], [APACHE, KA52]);
      column(s, sejong, { sides: [-26, -34, -42], from: 26, step: 15, rows: 4, turn: face }); },
    hold(s) { fly(s, sejong, 0); },
    start(s) { s.arm(); s.drive.throttle = .5; s.speed(3); },
    tick(s, t, dt) { fly(s, sejong, t); march(s.herd, 6, dt); barrage(s, t, { from: .1, gap: .42 }); if (t > .2 && Math.floor(t / .3) !== s.podNo) { s.podNo = Math.floor(t / .3); s.missile(); }
      for (const [i, at] of [.7, 1.15, 1.6, 1.9, 2.4, 2.8, 3.2, 3.5].entries()) once(s, 'k' + i, t, at, () => s.kill(s.fliers[i], 1.6)); },
    camera: (s, t) => iso(ground(s, sejong, -26, mix(24, 16, ease(t / 4.2)), 8), 22, 34, mix(190, 176, t / 4.2)) },

  { id: '08', ...hongdae, clock: '16:54', look: { ...hongdae.look, exposure: .8 }, seconds: 2.6, lead: .6, units: [APACHE, KA52],
    setup(s) { put(s, hongdae, 5, 30, face); s.setGun(0, 18);
      squadron(s, hongdae, 6, (i, t) => [[2, 12, -8, 18, 4, -4][i], -12 - [0, 10, 14, 24, 30, 40][i] + t * 8, 27 + (i % 3) * 7, (i % 2 ? .12 : -.12), 0], [KA52, APACHE]); },
    hold(s) { fly(s, hongdae, 0); },
    start(s) { s.arm(); s.drive.throttle = .5; s.speed(3); },
    tick(s, t) { fly(s, hongdae, t); if (Math.floor((t + .6) / .34) !== s.podNo) { s.podNo = Math.floor((t + .6) / .34); s.missile(); }
      for (const [i, at] of [.45, .9, 1.2, 1.55, 1.9, 2.2].entries()) once(s, 'k' + i, t, at, () => s.kill(s.fliers[i], 1.7)); },
    camera: (s, t) => ({ eye: s.local(7, 1.7, -21), look: s.local(-1.5, 17 - t, 26), fov: 58, kick: .5, shake: .05 }) },

  { id: '09', ...gangnam, seconds: 2, lead: .1, units: [JET],
    setup(s) { put(s, gangnam, 2, 40, face); s.setGun(0, 12); },
    start(s) { s.jets = [sortie(s, gangnam, 6, 30, 0, 0, 50), sortie(s, gangnam, 25, 47, 0, 0, 57), sortie(s, gangnam, -11, 50, 0, 0, 54), sortie(s, gangnam, 9, 72, 0, 0, 62)]; s.drive.throttle = .5; s.speed(3); },
    camera: (s, t) => { const j = s.jets?.[0]?.root.position; const at = j ? [j.x, j.y, j.z] : ground(s, gangnam, 2, -120, 110), yaw = gangnam.home[2], k = 30 - t * 4; return { eye: [at[0] - Math.sin(yaw) * k + 5, at[1] + 9, at[2] - Math.cos(yaw) * k], look: [at[0] + Math.sin(yaw) * 40, at[1] - 14, at[2] + Math.cos(yaw) * 40], fov: 52, roll: -.08, shake: .12 }; } },

  { id: '10', ...gangnam, seconds: 4.2, lead: 1.1, units: [JET],
    setup(s) { put(s, gangnam, 2, 26, face); s.setGun(0, 14); s.b = near(s, gangnam, -31, -26); },
    start(s) { s.arm(); s.jets = [[4, 6, 0], [16, -8, .4], [-8, -16, .75], [10, 0, 1.15], [0, -24, 1.5]].map(([side, front, delay], i) => sortie(s, gangnam, side, front, .1, delay, 60 + i % 3 * 8)); s.drive.throttle = 1; s.speed(6); },
    tick(s, t) { once(s, 'b', t, 1.1, () => fell(s, s.b, on(gangnam, 6, -40)));
      once(s, 'm', t, .7, () => s.missile()); once(s, 'n', t, .9, () => s.missile()); once(s, 'o', t, 1.4, () => s.missile());
      for (const [i, at] of [[1, 1.05], [2, 1.5], [4, 2.2]]) once(s, 'j' + i, t, at, () => s.kill(s.jets[i], 1.9)); },
    camera: (s, t) => iso(ground(s, gangnam, 0, mix(-8, -16, t / 4.2), 6), 155, 36, mix(196, 180, t / 4.2)) },

  { id: '11', ...gangnam, look: { ...gangnam.look, exposure: 1.4 }, seconds: 1.4, lead: 1.1,
    setup(s) { put(s, gangnam, 3, 40, face); s.setGun(0, 0); },
    start(s) { for (let i = 0; i < 6; i++) blast(s, ground(s, gangnam, -9 + i * 5, 25 - (i % 2) * 5, 1), 1.9); s.drive.throttle = 1; s.speed(8.4); },
    camera: (s, t) => ({ eye: ground(s, gangnam, 3, -1, 1.0), look: ground(s, gangnam, 3, 40, 4.4), fov: 30, shake: .04 }) },

  { id: '12', ...river, seconds: 3.8, lead: 1.5,
    setup(s) { put(s, river, 0, 0); s.setGun(18, 3); },
    start(s) { s.drive.throttle = 1; s.speed(4); },
    camera: (s, t) => iso(s.local(0, 4, 2), 48, 25, mix(150, 122, t / 3.8), 420) },

  { id: '13', ...river, look: { ...river.look, exposure: .64, halo: .2 }, seconds: 2.6, lead: 1.5,
    setup(s) { put(s, river, 0, 14); s.setGun(-10, 4); },
    start(s) { s.drive.throttle = 1; s.speed(4); },
    camera: (s, t) => ({ eye: s.local(-24 + t * 1.4, 7.2, 46 - t * 1.5), look: s.local(-1, 9.4, 0), fov: 27, shake: .02 }) },

  { id: '14', ...sejong, clock: '17:22', look: { ...sejong.look, exposure: 1.2 }, seconds: 4.8, lead: .8, units: [T90, BTR, ...armor],
    setup(s) { put(s, sejong, -36, -20); s.setGun(0, 1); spare(s, sejong, 2, 62);
      column(s, sejong, { sides: [-26, -34, -42], from: 26, step: 15, rows: 3, turn: face, kinds: [T90, BTR] });
      column(s, sejong, { sides: [-28, -36, -44], from: -66, step: -15, rows: 3, kinds: [K2, K21] });
      column(s, sejong, { sides: [10, 26, 42], from: -34, step: 15, rows: 3, turn: -Math.PI / 2, kinds: [M1, STRYKER] }); },
    start(s) { s.arm(); s.drive.throttle = .3; s.speed(2); },
    tick(s, t, dt) { march(s.herd, 5, dt); barrage(s, t, { from: -.6, gap: .24, to: 4.6, pods: 2, pick: [0, 6, 2, 9, 4, 1] });
      if (t > 1.6 && Math.floor(t / .3) !== s.podNo) { s.podNo = Math.floor(t / .3); s.missile(); }
      for (const [i, n] of [18, 21, 19, 24, 9, 22, 10, 20, 25, 12, 23, 11, 26, 13, 15, 14, 16, 17].entries()) once(s, 'e' + n, t, 1.9 + i * .15, () => { const e = s.herd[n]; if (e?.alive) s.kill(e); }); },
    camera: (s, t) => iso(ground(s, sejong, -16, mix(-14, -18, t / 4.8), 4), mix(196, 204, t / 4.8), 38, mix(184, 164, t / 4.8)) },

  { id: '15', ...sejong, clock: '17:22', look: { ...sejong.look, exposure: 1.1 }, seconds: 1.6, lead: .3, units: [T90, BTR],
    setup(s) { put(s, sejong, -36, -20); s.setGun(-14, 4); column(s, sejong, { sides: [-26, -34, -42], from: 30, step: 15, rows: 3, turn: face, kinds: [T90, BTR] }); },
    start(s) { s.arm(); s.drive.throttle = .2; s.speed(1); },
    tick(s, t, dt) { march(s.herd, 5, dt); if (Math.floor((t + .3) / .2) !== s.podNo) { s.podNo = Math.floor((t + .3) / .2); s.missile(); } once(s, 'a', t, .5, () => s.fire(1)); once(s, 'b', t, 1.1, () => s.fire(0)); },
    camera: (s, t) => ({ eye: s.local(-9.5, 8.2, -11.5), look: s.local(-1.5, 5.6, 14), fov: 46, kick: .5, shake: .04 }) },

  { id: '16', ...sillim, seconds: 12.1,
    setup(s) { put(s, sillim, 8, -6, .37); s.setGun(0, -2); },
    start(s) { s.aimGun(-26, 4); },
    tick(s, t) { if (t >= search[0][0]) s.setGun(...searching(t)); },
    camera: (s, t) => ({ eye: ground(s, sillim, 22.6, 41 - (t < 3.6 ? t * 1.6 : 5.76 + 2.1 * (1 - Math.exp((3.6 - t) / 1.3))), 1.9), look: s.local(0, 5.6, 0), fov: 24, shake: .012, lamps: alley(s) }) },

  { id: '17', ...gangnam, clock: '17:36', look: { ...gangnam.look, exposure: 1.35 }, seconds: 5.4, lead: .7, units: [T90, BTR, ...armor],
    setup(s) { put(s, gangnam, 2, 52, face); s.setGun(0, 1); column(s, gangnam, { sides: [-13, -5, 9, 17], from: -14, step: -15, rows: 7, kinds: [T90, K2, BTR, M1, K21, STRYKER] });
      s.a = near(s, gangnam, -30, -55); s.b = near(s, gangnam, -31, -26); s.c = near(s, gangnam, 40, -60); },
    start(s) { s.arm(); s.drive.throttle = .3; s.speed(2); },
    tick(s, t, dt) { march(s.herd, 6, dt); barrage(s, t, { from: -.4, gap: .32, to: 3.4, pods: 2 });
      once(s, 'a', t, .5, () => fell(s, s.a, on(gangnam, 4, -62))); once(s, 'b', t, 1, () => fell(s, s.b, on(gangnam, 4, -30))); once(s, 'c', t, 1.5, () => fell(s, s.c, on(gangnam, 0, -80)));
      for (const [i, e] of s.herd.entries()) once(s, 'e' + i, t, 3.1 + (i % 9) * .12, () => { if (e.alive) s.kill(e); });
      once(s, 'last', t, 4.95, () => { for (const i of [0, 1, 2]) s.fire(i); }); },
    camera: (s, t) => iso(ground(s, gangnam, 0, mix(2, -10, ease(t / 5)), 8), 155, 34, mix(216, 184, ease(t / 5))) },
];

/** 신림동에서 포탑이 두리번거리는 차례: [움직이기 시작하는 초, 다 돌아간 초, 좌우 각도, 위아래 각도]. 사이의 빈 시간은 멈춰서 보는 시간이다. 마주 보는 화면에서 음수가 왼쪽이다. */
const search = [[3.8, 4.5, -32, 6], [4.9, 7.1, 14, 2.5], [7.45, 8.3, 22, 5], [8.8, 10.6, -15, 2], [10.95, 11.65, -6, 4]];
const searching = t => { let at = [-26, 4]; for (const [from, to, yaw, pitch] of search) { if (t < from) break; const k = ease((t - from) / (to - from)); at = [mix(at[0], yaw, k), mix(at[1], pitch, k)]; } return at; };

/** 신림동 골목의 가로등 둘과 골목 어귀에서 전차를 비추는 등 하나. */
const alley = s => [lamp(ground(s, sillim, 19.5, 22, 6), .55), lamp(ground(s, sillim, 23, 36, 6), .4), lamp(ground(s, sillim, 13, 10, 7), .5)];

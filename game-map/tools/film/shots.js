// 정본: [아르고스 소개 영상](README.md#장면표)
// 장면 열아홉 개. 자리는 그 자리 도로를 따라 [왼쪽, 앞](m)으로 적는다.
import { clamp, ease, mix } from './math.js';

const night = { wet: 1, density: .0085, glow: .62, height: 60 };
const hongdae = { at: [37.5563, 126.9236], home: [-6073.2, -3956.7, 2.321], clock: '21:00', air: night, look: { exposure: 1.75, saturation: .36, contrast: .24, halo: 1.1, shadow: [.97, 1, 1.02] } };
const eulji = { at: [37.5663, 126.9910], home: [-186.5, -4741.4, -2.74], clock: '17:18', air: { wet: .8, density: .0026, glow: .34 }, look: { exposure: 1.35, saturation: .58, contrast: .26, halo: .8 } };
const sillim = { at: [37.4842, 126.9296], home: [-5791, 4033.3, -1.004], clock: '07:58', air: { wet: .5, density: .004, glow: .3, height: 26 }, look: { exposure: 1.05, saturation: .62, contrast: .2, halo: .6, shadow: [.94, 1, 1.06], light: [1.04, 1, .93] } };
const river = { at: [37.5170, 126.9960], home: [221, 444, Math.PI], clock: '21:00', air: { wet: .4, density: .0022, glow: .4 }, look: { exposure: 1.7, saturation: .46, contrast: .24, halo: .8 } };

/** 도로 위 한 점: 그 자리의 처음 방향에서 왼쪽 side, 앞 front. */
const on = (place, side, front, up = 0) => { const [x, z, yaw] = place.home, s = Math.sin(yaw), c = Math.cos(yaw); return [x + s * front + c * side, up, z + c * front - s * side]; };
const ground = (s, place, side, front, up) => { const [x, , z] = on(place, side, front); return [x, s.ground(x, z) + up, z]; };
const put = (s, place, side, front, turn = 0) => { const [x, , z] = on(place, side, front); s.place(x, z, place.home[2] + turn); };
const foe = (s, place, kind, spec, side, front, turn = Math.PI) => { const [x, , z] = on(place, side, front); return s.enemy(kind, spec, x, z, place.home[2] + turn); };
/** 정한 시각에 한 번만. */
const once = (s, key, t, at, act) => { if (t >= at && !(s.done ??= {})[key]) { s.done[key] = true; act(); } };
/** 적 전차를 앞으로 몬다. */
const roll = (e, speed, dt) => { const a = e.root.rotation.y; e.root.position.x += Math.sin(a) * speed * dt; e.root.position.z += Math.cos(a) * speed * dt; e.filmMoved = speed * dt; };
const blast = (s, [x, y, z], size) => { s.game.spawnImpactExplosion(s.tank.position.clone().set(x, y, z), size); s.log('blast', { size }); };
const lamp = (at, power, color = [1, .74, .46], reach = 46) => ({ at, power, color, reach });
const cool = [.72, .84, 1];
/** 건물을 [x, , z] 쪽으로 무너뜨린다. */
const fell = (s, b, [x, , z]) => { if (!b || b.state !== 'intact') return; s.game.collapseBuilding(b, s.tank.position.clone().set(x - b.x, 0, z - b.z).normalize(), null); s.log('fell'); };
const near = (s, place, side, front) => { const [x, , z] = on(place, side, front); return s.field.near(x, z, 30).filter(b => !b.isDeck).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; };

export const shots = [
  { id: '01', ...hongdae, look: { ...hongdae.look, exposure: 1.15 }, seconds: 3.2, lead: .6,
    setup(s) { put(s, hongdae, 5, 0); s.setGun(0, 1.5); },
    start(s) { s.drive.throttle = .35; s.speed(2.6); },
    tick(s, t) { once(s, 'a', t, .4, () => s.fire(1)); once(s, 'b', t, .8, () => s.fire(0)); once(s, 'c', t, 1.2, () => s.fire(2)); once(s, 'd', t, 2.4, () => { for (const i of [0, 1, 2]) s.fire(i); }); },
    camera: (s, t) => ({ eye: s.local(1.6 - t * .25, 4.3, 19.5 - t * .5), look: s.local(0, 4.7, 0), fov: 34, kick: .9, shake: .02 }) },

  { id: '02', ...eulji, seconds: 3.2,
    setup(s) { put(s, eulji, 0, 0); s.setGun(0, 2); },
    start(s) { s.drive.throttle = 1; s.speed(5); },
    camera: (s, t) => {
      // 구름 아래에서 길 위로 곧장 떨어져 전차 뒤 땅바닥에 선다.
      const k = clamp(t / 2.75), fall = k < .82 ? 1 - .93 * (k / .82) ** 1.7 : .07 * (1 - ease((k - .82) / .18)), tilt = ease((k - .45) / .55);
      return { eye: s.local(mix(-26, 6, ease(k)), 2.6 + 440 * fall, mix(-95, -19, ease(k / .7))), look: s.local(mix(4, -1, k), mix(-60, 7, tilt), mix(70, 46, tilt)), fov: mix(50, 42, k), roll: .2 * (1 - ease(k)), aim: s.local(0, 0, 0) };
    } },

  { id: '03', ...hongdae, seconds: 1.6,
    setup(s) { put(s, hongdae, 5, -60); s.setGun(0, 2); },
    start(s) { s.drive.throttle = 1; s.speed(8.4); },
    camera: (s, t) => ({ eye: s.local(8.8, .75, 6.5), look: s.local(4.2, 1.6, -4), fov: 46, roll: .035, shake: .05 }) },

  { id: '04', ...hongdae, seconds: 1.6, units: [['heavy', 'kor-k2']],
    setup(s) { put(s, hongdae, 5, -24); s.setGun(0, 2); s.k2 = [foe(s, hongdae, 'heavy', 'kor-k2', 9, 62), foe(s, hongdae, 'heavy', 'kor-k2', 0, 70)]; },
    start(s) { s.drive.throttle = 1; s.speed(8.4); },
    camera: (s, t) => ({ eye: ground(s, hongdae, 14.5 - t * .5, 78, 2.5), look: ground(s, hongdae, 4.5, 0, 5), fov: 21, shake: .03 }) },

  { id: '05', ...hongdae, seconds: 1.2, units: [['heavy', 'kor-k2']],
    setup(s) { put(s, hongdae, 5, -28); s.setGun(0, 2); s.k2 = [foe(s, hongdae, 'heavy', 'kor-k2', 9, 62), foe(s, hongdae, 'heavy', 'kor-k2', 0, 70)]; },
    start(s) { s.arm(); for (const [i, e] of s.k2.entries()) { e.mainFireCd = .3 + i * .4; e.mgBurstCd = 9; } s.drive.throttle = 1; s.speed(8.4); },
    camera: (s, t) => ({ eye: ground(s, hongdae, 2.6, 51.5, 1.4), look: ground(s, hongdae, 11, 61.5, 2.6), fov: 46, shake: .05,
      lamps: [lamp(ground(s, hongdae, 13.5, 69, 8), 1.1, cool), lamp(ground(s, hongdae, 2, 79, 8), .8, cool), lamp(ground(s, hongdae, 1, 55, 6), .3)] }) },

  { id: '06', ...hongdae, seconds: 2,
    setup(s) { put(s, hongdae, 5, -34); s.setGun(0, 1); },
    start(s) { s.drive.throttle = 1; s.speed(8.4); },
    tick(s, t) { once(s, 'a', t, .1, () => blast(s, s.local(2.6, 3.4, 6.2), 1.5)); once(s, 'b', t, .5, () => blast(s, s.local(-2.8, 4.8, 3.6), 1.7)); },
    camera: (s, t) => ({ eye: ground(s, hongdae, 3, 24, 1.3), look: s.local(0, 4.6, 4), fov: mix(17, 21, t / 2), kick: .6, shake: .03 }) },

  { id: '07', ...hongdae, seconds: 2, units: [['heavy', 'rus-t-90m']], lead: .1,
    setup(s) { put(s, hongdae, 5, 0); s.setGun(12, 6); s.t90 = foe(s, hongdae, 'heavy', 'rus-t-90m', 8, 13.5, Math.PI * .93); },
    start(s) { s.drive.throttle = 1; s.speed(6.5); },
    camera: (s, t) => ({ eye: ground(s, hongdae, 15.5, 17.5, 1.1), look: ground(s, hongdae, 6.5, 11.5, 2.7), fov: 50, kick: .8, shake: .04,
      lamps: [lamp(ground(s, hongdae, 1, 21, 5), 1.5, cool), lamp(ground(s, hongdae, 15, 23, 5), .3)] }) },

  { id: '08', ...hongdae, seconds: .8,
    setup(s) { put(s, hongdae, 5, 0); s.setGun(-6, 0); },
    start(s) { s.aimGun(24, 26); s.drive.throttle = .5; s.speed(4); },
    camera: (s, t) => ({ eye: s.local(5.2, 5.6, 9.5), look: s.local(.4, 5.4, 3), fov: 36, shake: .05 }) },

  { id: '09', ...hongdae, seconds: 2.4, units: [['air', 'rus-ka-52']],
    setup(s) { put(s, hongdae, 5, 60); s.setGun(0, 20); const [x, , z] = on(hongdae, 6, -120); s.heli = s.enemy('air', 'rus-ka-52', x, z, hongdae.home[2], { y: 60 }); },
    hold(s) { fly(s, 0); },
    start(s) { s.drive.throttle = .6; s.speed(4); },
    tick(s, t) { fly(s, t); },
    camera: (s, t) => { const h = s.heli.root.position, [ex, , ez] = on(hongdae, 6 + 6 * Math.cos(t), heliAt(t) - 21 + t * 1.6); return { eye: [ex, h.y + 4.2 - t * .8, ez], look: ground(s, hongdae, 5, heliAt(t) + 34, 24), fov: 52, roll: -.1 + t * .07, shake: .1 }; } },

  { id: '10', ...hongdae, seconds: 2, units: [['air', 'rus-ka-52']], lead: .5,
    setup(s) { put(s, hongdae, 5, 0); s.setGun(-20, 8); const [x, , z] = on(hongdae, 10, 42); s.heli = s.enemy('air', 'rus-ka-52', x, z, hongdae.home[2] + Math.PI, { y: 40 }); },
    hold(s) { hover(s, 0); },
    start(s) { s.drive.throttle = .4; s.speed(3); },
    tick(s, t) { if (s.heli.alive) hover(s, t); once(s, 'x', t, .95, () => { s.game.damageEnemy(s.heli, 1e7, s.heli.root.position); }); },
    camera: (s, t) => ({ eye: s.local(-10.5, 1.8, -16), look: s.local(3, 13 - t * 1.2, 24), fov: 52, kick: .5, shake: .06 }) },

  { id: '11', ...hongdae, seconds: 1.6, units: [['jet', 'kor-kf-21']],
    setup(s) { put(s, hongdae, 9, 4); s.setGun(-8, 14);
      const [ax, , az] = on(hongdae, 5, 30), yaw = hongdae.home[2] + Math.PI, y = s.ground(ax, az);
      s.site = { x: ax - Math.sin(yaw) * 150, y: y + 70, z: az - Math.cos(yaw) * 150, aimX: ax, aimY: y, aimZ: az, dirX: Math.sin(yaw), dirZ: Math.cos(yaw), pullout: y + 40, start: 150 }; },
    start(s) { s.jet = s.game.spawnFighterJetSortie(0, { site: s.site, spec: s.specs['kor-kf-21'] }); s.enemies.push(s.jet); s.jet.hp = 1e6; s.drive.throttle = .3; s.speed(2); },
    lead: 1.25,
    camera: (s, t) => { const j = s.jet?.root.position, far = ground(s, hongdae, 6, 60, 34); return { eye: ground(s, hongdae, -1, -18, 1.5), look: j ? [mix(far[0], j.x, .55), mix(far[1], j.y, .5), mix(far[2], j.z, .55)] : far, fov: 56, kick: 1, shake: .06 }; } },

  { id: '12', ...hongdae, seconds: 2.4, lead: .9,
    setup(s) { put(s, hongdae, 5, 40); s.setGun(0, 10); },
    start(s) { s.b = near(s, hongdae, 44, 22); fell(s, s.b, on(hongdae, 0, 8)); s.drive.throttle = 1; s.speed(6); },
    camera: (s, t) => ({ eye: ground(s, hongdae, 1, -22, 1.4), look: ground(s, hongdae, 30 - t * 4, 22, 38 - t * 7), fov: 60, kick: 1, roll: .05 }) },

  { id: '13', ...hongdae, look: { ...hongdae.look, exposure: 2.6 }, seconds: 1.6,
    setup(s) { put(s, hongdae, 5, -4); s.setGun(0, 0); s.b = near(s, hongdae, -35, -16); },
    lead: 1.1,
    start(s) { for (let i = 0; i < 6; i++) blast(s, ground(s, hongdae, -7 + i * 5, 12 + (i % 2) * 5, 1), 1.9); s.drive.throttle = 1; s.speed(8.4); },
    camera: (s, t) => ({ eye: ground(s, hongdae, 5, 36, 1.0), look: ground(s, hongdae, 5, 0, 4.4), fov: 30, shake: .04 }) },

  { id: '14', ...river, seconds: 3.6,
    setup(s) { put(s, river, 0, 0); s.setGun(18, 3); },
    start(s) { s.drive.throttle = 1; s.speed(4); },
    lead: 1.5,
    camera: (s, t) => ({ eye: ground2(s, river, 74 - t * 2, 8, 3.2), look: s.local(0, 9.5, -6), fov: 25, shake: .02 }) },

  { id: '15', ...river, seconds: 2.4,
    setup(s) { put(s, river, 0, 10); s.setGun(-10, 4); },
    start(s) { s.drive.throttle = 1; s.speed(4); },
    lead: 1.5,
    camera: (s, t) => ({ eye: s.local(9.5, 6.3, 15), look: s.local(0, 7.6, 0), fov: 38, shake: .03 }) },

  { id: '16', ...river, seconds: 2,
    setup(s) { put(s, river, 0, 20); s.setGun(0, 4); },
    start(s) { s.drive.throttle = 1; s.speed(4); },
    lead: 1.5,
    camera: (s, t) => ({ eye: s.local(92 - t * 3, 66 + t * 3, -42), look: s.local(-34, 0, 24), fov: 38, aim: s.local(0, 0, 0) }) },

  { id: '17', ...sillim, seconds: 2.8,
    setup(s) { put(s, sillim, 8, -6, .37); s.setGun(0, -2); },
    camera: (s, t) => ({ eye: ground(s, sillim, 22.6, 41 - t * 1.2, 1.9), look: s.local(0, 5.6, 0), fov: 23, shake: .012, lamps: alley(s) }) },

  { id: '18', ...sillim, seconds: 2,
    setup(s) { put(s, sillim, 8, -6, .37); s.setGun(0, -3); },
    start(s) { s.aimGun(-75, 8); },
    camera: (s, t) => ({ eye: s.local(-5.5, 5.2, 15), look: s.local(-.2, 5.4, 2), fov: 40, shake: .02, lamps: alley(s) }) },

  { id: '19', ...hongdae, look: { ...hongdae.look, exposure: 1.5 }, seconds: 4,
    setup(s) { put(s, hongdae, 9, 62); s.b = near(s, hongdae, 48, 92); s.a = s.gunTo([s.b.x, s.b.baseY + 26, s.b.z]); s.setGun(s.a[0], s.a[1]); },
    lead: .5,
    tick(s, t) {
      for (const [i, at] of [0, .4, .8].entries()) once(s, 'shot' + i, t, at, () => s.fire(i));
      once(s, 'last', t, 3.6, () => { for (let i = 0; i < 3; i++) s.fire(i); });
      // 첫 포탄이 닿으면 맞은 건물이 길 쪽으로 무너지고, 뒤의 고층이 따라 내려앉는다.
      for (const [key, at, side, front] of [['d', .7, 48, 92], ['e', 1.4, 47, 124]]) once(s, key, t, at, () => fell(s, near(s, hongdae, side, front), on(hongdae, 0, front - 40)));
    },
    camera: (s, t) => ({ eye: ground(s, hongdae, -11 + t * .6, 36 + t * .5, 1.7), look: ground(s, hongdae, 38, 90, 25 - t * 1.6), fov: 53, kick: .9, shake: .03 }) },
];

/** 신림동 골목의 가로등 둘과 골목 어귀에서 전차를 비추는 등 하나. */
const alley = s => [lamp(ground(s, sillim, 19.5, 22, 6), .55), lamp(ground(s, sillim, 23, 36, 6), .4), lamp(ground(s, sillim, 13, 10, 7), .5)];
const heliAt = t => -120 + t * 34;
function fly(s, t) {
  const f = heliAt(t), [x, , z] = on(hongdae, 6 + 5 * Math.sin(t * 1.5), f), e = s.heli.root;
  e.position.set(x, s.ground(...on(hongdae, 5, 0).filter((_, i) => i !== 1)) + 44 - t * 5 + Math.sin(t * 3) * .5, z);
  e.rotation.set(.24, hongdae.home[2] + .12 * Math.cos(t * 1.5), -.3 * Math.sin(t * 1.5 + .4));
}
function hover(s, t) {
  const [x, , z] = on(hongdae, 14 - t * 5, 44 - t * 6), e = s.heli.root;
  e.position.set(x, s.ground(x, z) + 27 - t * 3, z);
  e.rotation.set(.18, hongdae.home[2] + Math.PI, .22);
}
/** 강에서는 바닥이 아니라 수면에서 높이를 잰다. */
const ground2 = (s, place, side, front, up) => { const [x, , z] = on(place, side, front); return [x, (s.field.waterY(x, z) ?? 6) + up, z]; };
export { roll };

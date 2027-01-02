// 정본: [들이받기와 무너짐](../../../design/BATTLE-CANON.md#들이받기와-무너짐)
// 부서지는 건물의 먼지·조각·금. 건물 기록을 읽어 낼 자리와 색을 정하고 field 의 puff·grain·crack 에 낸다. 이어서 새는 먼지의 우수리는 무너짐 기록 `f` 에 남긴다.
// `share` 는 함께 무너지는 건물끼리 먼지를 나눠 갖는 몫이다. 몇 채가 무너지는지는 부르는 쪽(crumble-fall.js)이 안다.
import { field } from '../../../game-mode/src/field/hook.js';
import { late } from '../../../game-mode/src/late.js';
import { around, clamp, edge, footing, puffOf, r, spread, wallOf, within } from './crumble-outline.js';

/** 적이 맞았을 때 튀는 수(조각·불티), 조각 크기(m), 빠르기(m/s). */
export const chipping = {
  tracer: { chips: 3, sparks: 2, size: .11, speed: 6 }, flak20: { chips: 3, sparks: 2, size: .12, speed: 7 },
  autocannon30: { chips: 6, sparks: 4, size: .15, speed: 8 }, grenade: { chips: 8, sparks: 5, size: .16, speed: 8 }, mlrs: { chips: 8, sparks: 5, size: .16, speed: 8 },
  missile: { chips: 10, sparks: 6, size: .18, speed: 9 }, podMissile: { chips: 16, sparks: 9, size: .22, speed: 11 }, mortar120: { chips: 20, sparks: 11, size: .26, speed: 12 },
  main: { chips: 24, sparks: 13, size: .28, speed: 13 }, losat: { chips: 24, sparks: 13, size: .28, speed: 13 },
  locaasDart: { chips: 16, sparks: 9, size: .22, speed: 11 }, harop: { chips: 20, sparks: 11, size: .26, speed: 12 }, tomahawk: { chips: 24, sparks: 13, size: .28, speed: 13 },
};
export const concrete = [.23, .215, .195];
const steel = [.07, .075, .08], soot = [.05, .048, .045], bare = [.42, .43, .45], glowing = [2.4, .85, .2], tone = [0, 0, 0], pale = [.62, .59, .54], soil = [.55, .48, .38];

export const hueOf = b => b.hue ?? concrete;
/** 먼지의 색: 콘크리트 회색, 벽 색, 흙색 가운데 하나. */
const dustOf = b => {
  const pick = r();
  if (pick < .5) return .46 + r() * .12;
  if (pick < .75) return soil;
  const hue = hueOf(b), top = Math.max(hue[0], hue[1], hue[2]);
  for (let i = 0; i < 3; i++) tone[i] = .5 * (hue[i] / top * .4 + pale[i]);
  return tone;
};
/** 큰 건물의 덩어리와 벽판(1~3m). */
const boulder = (b, x, y, z, vx, vy, vz) => { const flat = r() < .55; field.grain(x, y, z, vx, vy, vz, 1 + r() * r() * 1.3, 5 + r() * 3 + b.h * .02, r() < (flat ? .3 : .75) ? concrete : hueOf(b), flat); };

/** 벽 전체에서 나는 먼지와 떨어지는 조각. `share` 는 얼마나 버텼는지(0~1). */
export function shed(b, dust, chips, share) {
  const wide = 4 + Math.min(10, Math.sqrt(wallOf(b)) * .1), big = b.isTall && wallOf(b) > 2500;
  for (let i = 0; i < dust; i++) { const [x, z, nx, nz] = edge(b), y = b.baseY + r() * b.h; field.puff(x + nx * .4, y, z + nz * .4, nx * (.5 + r()), -1.4 - r() * 2.6, nz * (.5 + r()), 1.2 + r(), wide * (.8 + r() * .9), 1.9 + r() * 1.8, .2 + share * .24, dustOf(b)); }
  for (let i = 0; i < chips; i++) { const [x, z, nx, nz] = edge(b), y = b.baseY + (.25 + r() * .75) * b.h; if (big && r() < .09 * share) boulder(b, x + nx * .6, y, z + nz * .6, nx * (1 + r() * 2), 0, nz * (1 + r() * 2)); else field.grain(x + nx * .25, y, z + nz * .25, nx * (.5 + r() * 1.8), r() * .8, nz * (.5 + r() * 1.8), .12 + r() * (.22 + share * .26), 2.6 + r() * 2 + b.h * .03, r() < .3 ? concrete : hueOf(b)); }
}
/** 맞은 자리 둘레의 벽에 금을 낸다. */
export function split(b, x, z, y, wide) {
  for (let tries = 0; tries < 12; tries++) {
    const [ex, ez, nx, nz] = edge(b);
    if (Math.hypot(ex - x, ez - z) > wide) continue;
    const size = Math.min(b.h * .5, 2.6 + r() * 2.8);
    field.crack(b, ex, clamp(y + spread(wide), b.baseY + size * .5, b.baseY + b.h - size * .55), ez, nx, nz, size);
    return;
  }
}
/** 층 하나가 눌려 앉은 순간: 그 이음매의 둘레 전체에서 먼지와 조각이 옆으로 터져 나와 잘린 면을 가린다. */
export function crunch(b, share, y, strong, part) {
  const area = footing(b), grown = puffOf(b), ox = part?.dx ?? 0, oz = part?.dz ?? 0;
  late.camShake = Math.min(.6, late.camShake + (b.isTall ? .16 : .1) * strong);
  around(b, grown * .42 / (strong * share), (x, z, nx, nz) => { const v = 2 + r() * r() * 11, turn = spread(1.3), c = Math.cos(turn), s = Math.sin(turn); field.puff(x + ox + nx, y + spread(3), z + oz + nz, (nx * c - nz * s) * v, .3 + r() * 1.8, (nx * s + nz * c) * v, grown * (.2 + r() * .16), grown * (.5 + r() * .65), 2.2 + r() * 2 + grown * .08, .62 + r() * .3, dustOf(b), false, r() * .22); });
  for (let i = Math.min(130, 34 + area * .22) * strong; i > 0; i--) { const [x, z, nx, nz] = edge(b); field.grain(x + ox, y + r() * 3, z + oz, nx * r() * 8 + spread(3), r() * 5, nz * r() * 8 + spread(3), .16 + r() * r() * .85, 3.2 + r() * 2.4, r() < .45 ? concrete : hueOf(b)); }
  if (b.isTall) for (let i = Math.min(26, b.round * .12) * strong; i > 0; i--) { const [x, z, nx, nz] = edge(b); boulder(b, x + ox + nx * .5, y + r() * 5, z + oz + nz * .5, nx * (1 + r() * 7) + spread(2), r() * 3.5, nz * (1 + r() * 7) + spread(2)); }
}
/** 바닥으로 깔려 흐르는 먼지. 옆 건물이 막은 쪽은 짧게, 트인 길 쪽은 멀리 간다. 방향마다 세기가 달라 고리가 되지 않는다. */
export function surge(f, share, strong) {
  const { b } = f, grown = puffOf(b), far = Math.min(1, b.h / 40), lobes = f.lobes;
  if (!f.lobed) { f.lobed = true; lobes[0] = r() * 6.3; lobes[1] = r() * 6.3; lobes[2] = 2 + Math.floor(r() * 2); }
  around(b, grown * .34 / (strong * share), (x, z, nx, nz) => {
    const turn = spread(1.5), c = Math.cos(turn), s = Math.sin(turn), dx = nx * c - nz * s, dz = nx * s + nz * c, way = Math.atan2(dz, dx), lobe = .55 + .3 * Math.sin(way * lobes[2] + lobes[0]) + .25 * Math.sin(way * 5 + lobes[1]);
    const shut = field.near(x + dx * 11, z + dz * 11, 2).some(o => o !== b && !o.isDeck && o.state === 'intact' && field.gap(o, x + dx * 11, z + dz * 11) < 1);
    const v = (3 + 13 * far * (.3 + r() * .7)) * lobe * (shut ? .3 : 1), size = grown * (.6 + r() * .6);
    field.puff(x + nx * 2 + spread(3), field.land(x, z) + size * (.1 + r() * .14), z + nz * 2 + spread(3), dx * v, .1 + r() * .5, dz * v, size * .35, size, 4.4 + r() * 2.2 + far * 1.8, .5 + r() * .32, dustOf(b), false, r() * .9, .9 + r() * .35);
  });
  // 가운데에서 솟아 잔해를 덮는 구름. 둘레의 것과 이어져 테두리로 남지 않는다.
  for (let i = Math.min(56, footing(b) / (grown * grown * .22)) * strong * share; i > 0; i--) { const [x, z] = within(b), size = grown * (.7 + r() * .6); field.puff(x, field.land(x, z) + size * (.12 + r() * .35), z, spread(5), .5 + r() * 2.4, spread(5), size * .4, size, 3.4 + r() * 2.6 + far, .5 + r() * .34, dustOf(b), false, r() * .7, r() * .6); }
}
/** 눌리는 층과 갈라진 이음매에서 이어서 새어 나오는 먼지. */
export function seep(f, share, at, dt) {
  const { b, parts } = f, grown = puffOf(b), rate = b.round / grown * share;
  f.seep = (f.seep ?? 0) + dt * rate * 5.5;
  for (; f.seep >= 1; f.seep--) { const [x, z, nx, nz] = edge(b), v = 2 + r() * 6; field.puff(x + at.dx + nx, b.baseY + f.pile + r() * at.h * (1 - at.crushed), z + at.dz + nz, nx * v + spread(3), r() * 1.6, nz * v + spread(3), grown * .3, grown * (.6 + r() * .6), 2 + r() * 2, .62 + r() * .3, dustOf(b)); }
  f.open = (f.open ?? 0) + dt * rate * 3.4;
  for (; f.open >= 1; f.open--) { const part = parts[f.floor + 1 + Math.floor(r() * (parts.length - f.floor - 1))]; if (!part) continue; const [x, z, nx, nz] = edge(b), v = 1 + r() * 4; field.puff(x + part.dx + nx * .5, b.baseY + part.y + (r() < .45 ? spread(2) : r() * part.h), z + part.dz + nz * .5, nx * v, -.4 + r() * 1.2, nz * v, grown * .2, grown * (.45 + r() * .5), 1.8 + r() * 1.8, .5 + r() * .3, dustOf(b)); }
}
/** 무너지는 동안 둘레와 안에서 이어서 오르는 먼지. `done` 은 눌린 층의 몫(0~1). */
export function churn(f, dt, done) {
  const { b } = f;
  f.dust += dt * Math.min(46, 14 + b.w * b.d / 30);
  for (; f.dust >= 1; f.dust--) {
    if (r() < .45) { const [x, z, nx, nz] = edge(b), v = 1 + r() * r() * 8, turn = spread(1.7), c = Math.cos(turn), s = Math.sin(turn); field.puff(x, field.land(x, z) + .4 + r() * 1.4, z, (nx * c - nz * s) * v, .2 + r(), (nx * s + nz * c) * v, 2.2 + r() * 2, 7 + r() * 6, 2.6 + r() * 2.2, .4, .5); continue; }
    const [x, z] = within(b), top = b.h * (1 - done); field.puff(x + spread(3), b.baseY + r() * Math.max(2, top), z + spread(3), spread(4), .6 + r() * 3, spread(4), 2.4 + r() * 2, 6 + r() * 5, 2.4 + r() * 2, .4, r() < .25 ? .2 : .52);
  }
}
/** 다 무너진 잔해에서 한동안 오르는 연기와 먼지. */
export function smoulder(f, share, dt) {
  const { b } = f;
  f.smoke += dt * Math.max(2.4, Math.min(9, footing(b) / 130)) * share;
  for (; f.smoke >= 1; f.smoke--) { const [x, z] = within(b); field.puff(x, field.land(x, z) + .8, z, spread(.8), .8 + r(), spread(.8), 2, Math.max(5, puffOf(b) * .8) + r() * 3, 3.4 + r() * 2, .34, r() < .25 ? .16 : dustOf(b)); }
}

/** 포탄·폭탄이 때린 자리: 벽 조각과 먼지, 금. 옆 건물에 번진 피해는 그 건물의 벽에만 남는다. */
export function chip(b, hit, dir, dmg) {
  if (dir) b.push = [dir.x, dir.z];
  if (field.gap(b, hit.x, hit.z) > 1.6) return;
  const n = Math.min(18, 3 + Math.round(dmg / 8));
  for (let i = 0; i < n; i++) field.grain(hit.x + spread(1.6), hit.y + spread(1.6), hit.z + spread(1.6), (dir ? -dir.x * 3 : 0) + spread(7), 1 + r() * 4, (dir ? -dir.z * 3 : 0) + spread(7), .12 + r() * .32, 2.4 + r() * 1.6, r() < .4 ? concrete : hueOf(b));
  if (dmg < 20) return;
  for (let i = 0; i < 5; i++) field.puff(hit.x + spread(2), hit.y + spread(2), hit.z + spread(2), spread(3), .5 + r(), spread(3), 1.4, 6, 2.4, .38, .52);
  if (b.group) for (let i = 0; i < 3; i++) split(b, hit.x, hit.z, hit.y, 4);
}
/** 시안과 공유하는 바닥 먼지 요청. */
export function floorDust(x, y, z, radius, count) {
  for (let i = Math.ceil(count * .7); i > 0; i--) { const a = r() * 6.3, d = Math.sqrt(r()) * radius, v = .6 + r() * r() * 6, way = a + spread(3.4); field.puff(x + Math.cos(a) * d, y + r() * .8, z + Math.sin(a) * d, Math.cos(way) * v, .3 + r() * 1.3, Math.sin(way) * v, 1.8 + r() * 1.6, 5 + r() * 5, 2 + r() * 1.6, .36, .5, false, r() * .5); }
}
/** 맞은 적에서 튀는 쇳조각과 불티. 탄이 온 쪽으로 되튀고 위로 솟는다. 연사 탄은 0.05초에 한 번만 낸다. */
export function armorChipper() {
  let struckAt = -1;
  return (p, vel, kind) => {
    const { chips, sparks, size, speed } = chipping[kind] ?? chipping.tracer;
    if (chips <= 3) { if (field.clock - struckAt < .05 && field.clock >= struckAt) return; struckAt = field.clock; }
    const fast = Math.hypot(vel.x, vel.y, vel.z) || 1, bx = -vel.x / fast, by = -vel.y / fast, bz = -vel.z / fast;
    for (let i = 0; i < chips; i++) {
      const v = speed * (.35 + r() * .9), pick = r();
      field.grain(p.x + bx * .3, p.y + .1, p.z + bz * .3, bx * v * .45 + spread(speed * 1.3), by * v * .3 + speed * (.3 + r() * .7), bz * v * .45 + spread(speed * 1.3),
        size * (.5 + r() * r() * 1.2), 1 + r() * 1.3, pick < .35 ? glowing : pick < .75 ? bare : steel);
    }
    for (let i = 0; i < sparks; i++) field.puff(p.x, p.y, p.z, bx * speed * r() + spread(speed * 1.6), speed * (.2 + r() * .8), bz * speed * r() + spread(speed * 1.6), size * .7, .03, .18 + r() * .3, 1, 1, true);
  };
}
/** 부서진 차와 적: 쇳조각, 불티, 검은 연기. */
export function wreckDust(p, heavy) {
  for (let i = heavy ? 34 : 20; i > 0; i--) field.grain(p.x + spread(2), p.y + .5 + r(), p.z + spread(2), spread(13), 2 + r() * 7, spread(13), .1 + r() * .3, 2.6 + r() * 2, r() < .5 ? steel : soot);
  for (let i = heavy ? 18 : 10; i > 0; i--) field.puff(p.x + spread(1.5), p.y + .8, p.z + spread(1.5), spread(13), 3 + r() * 8, spread(13), .3, .06, .4 + r() * .6, 1, 1, true);
  for (let i = heavy ? 9 : 5; i > 0; i--) field.puff(p.x + spread(2), p.y + .6 + r(), p.z + spread(2), spread(2.4), 1.6 + r() * 2.4, spread(2.4), 1.2, 5 + r() * 4, 2.6 + r() * 2, .46, .06, false, r() * .9);
}
/** 조각 하나를 더 잘게 깨고 가루로 날린다. */
export function powder(x, y, z, size, hue) {
  for (let i = Math.min(12, 4 + Math.round(size * 2.4)); i > 0; i--) field.grain(x + spread(size), y + r() * size * .5, z + spread(size), spread(3.4), .6 + r() * 2.4, spread(3.4), .08 + r() * Math.min(.34, size * .11), .9 + r() * 1.1, hue);
  for (let i = size > 2 ? 3 : 2; i > 0; i--) field.puff(x + spread(size), y + .4, z + spread(size), spread(4), .8 + r() * 2, spread(4), 1.4 + size * .3, 5 + size * .9, 1.8 + r() * 1.6, .5, .5, false, r() * .2);
}

// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 거리 단계(LOD)를 고르는 자리만 바꾼다. 문턱과 점묘, 한 단계를 지키는 시간은 게임의 것이다. 단계가 바뀐 수와 두 벌로 그린 조각도 센다.
import { crushedWrecks } from '../../../../game-mode/src/enemies/assets.js';
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { camera } from '../../battle/scene.js';
import { gunDetail } from '../../battle/unit-copy.js';
import { aside } from '../../shared/draw-counts.js';
import { unitLevel } from '../../world-real/lod.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:lod-acts');

/** `count(이름, 수)` 는 실제로 바뀐 수를 센다. 적의 사본은 게임이 검사용으로 내놓은 `__battle.units` 에서 읽는다. */
export function openLodActs({ renderer: { info }, acts, count }) {
  const units = globalThis.__battle?.units, known = new WeakMap(), burnt = new Set();
  let restore, tally = blank(), doubled = 0;
  function blank() { return { frames: 0, changed: { enemies: 0, wrecks: 0 }, levels: { enemies: [0, 0, 0], wrecks: [0, 0, 0] }, fades: 0, extra: 0, most: 0, calls: 0, callsMost: 0, plainCalls: 0 }; }

  /** 사본 하나의 단계 있는 조각들. `lead` 는 세 단계에 모두 도형이 있는 조각이라 지금 단계를 말해 준다. */
  function partsOf(copy) {
    let found = known.get(copy);
    if (!found) {
      const parts = new Set(), take = object => { const part = gunDetail(object); if (part) parts.add(part); };
      // 떨어져 나간 포탑은 몸체 밑에 없다.
      copy.made.root.traverse(take); copy.made.turretGrp?.traverse(take);
      known.set(copy, found = { parts: [...parts], lead: [...parts].find(({ levels }) => levels.every(Boolean)), level: 0, fading: false });
    }
    return found;
  }
  /** 전차에서 잰 거리와 카메라에서 잰 거리가 서로 다른 단계를 고르는 유닛의 수. */
  function moved(scale, tank) {
    let n = 0;
    for (const { made: { root, spec } } of units.owner.values()) {
      const long = scale * (spec.size?.length ?? 8), at = eye => unitLevel(1, long / Math.max(1, eye.distanceTo(root.position)));
      if (at(tank) !== at(camera.position)) n++;
    }
    return n;
  }
  /** 단계를 고르는 동안만 전차의 자리에 카메라의 자리를 넣는다. units.js 의 roll 은 전차의 자리를 거리에만 쓴다. */
  function fromEye() {
    const own = Object.hasOwn(units, 'roll'), plain = units.roll;
    units.roll = function (scale) {
      const { position } = tankRoot, { x, y, z } = position;
      count('unitEye', moved(scale, position));
      position.copy(camera.position);
      try { return plain.call(this, scale); } finally { position.set(x, y, z); }
    };
    return () => { if (own) units.roll = plain; else delete units.roll; };
  }
  return {
    has: name => name === 'unitEye' ? Boolean(units?.owner) : undefined,
    changed() {
      if (acts.has('unitEye') === Boolean(restore) || !units?.owner) return;
      if (restore) { restore(); restore = undefined; } else restore = fromEye();
    },
    ready() {},
    /** 그릴 목록을 만든 뒤 부른다. */
    frame() {
      doubled = 0;
      if (!units?.owner) return;
      tally.frames++;
      burnt.clear(); for (const { root } of crushedWrecks) burnt.add(root);
      for (const [root, copy] of units.owner) {
        const state = partsOf(copy), { lead } = state, kind = burnt.has(root) ? 'wrecks' : 'enemies';
        if (!lead) continue;
        const level = Math.max(0, lead.levels.indexOf(lead.object.geometry)), fading = lead.other.visible;
        if (fading && (level !== state.level || !state.fading)) tally.changed[kind]++;
        state.level = level; state.fading = fading;
        if (!root.visible) continue;
        tally.levels[kind][level]++;
        if (fading) for (const { other } of state.parts) if (other.visible) doubled++;
      }
    },
    /** 그 장의 그림을 모두 그린 뒤 부른다. 드로우콜은 창구(meter.js)가 장마다 지우므로 지금까지가 한 장의 몫이다. */
    drawn() {
      if (!units?.owner) return;
      const calls = info.render.calls + aside.calls;
      if (!doubled) { tally.plainCalls += calls; return; }
      tally.fades++; tally.extra += doubled; tally.most = Math.max(tally.most, doubled);
      tally.calls += calls; tally.callsMost = Math.max(tally.callsMost, calls);
    },
    /** 앞서 부른 뒤로 센 것. `twice` 는 두 벌로 그린 장, `plain` 은 나머지 장이다. */
    told() {
      const { frames, changed, levels, fades, extra, most, calls, callsMost, plainCalls } = tally, share = (sum, n) => n ? Math.round(sum / n * 10) / 10 : null;
      tally = blank();
      return {
        changed, levels: Object.fromEntries(Object.entries(levels).map(([kind, list]) => [kind, list.map(n => share(n, frames) ?? 0)])),
        twice: { frames: fades, meshes: share(extra, fades), most, calls: share(calls, fades), callsMost }, plain: { frames: frames - fades, calls: share(plainCalls, frames - fades) },
      };
    },
    close() { restore?.(); restore = undefined; },
  };
}

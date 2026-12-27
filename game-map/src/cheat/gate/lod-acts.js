// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 거리 단계(LOD)를 고르는 자리만 바꾼다. 문턱과 점묘, 한 단계를 지키는 시간은 게임의 것이다. 단계가 바뀐 수와 두 벌로 그린 조각도 센다. 그림 한 장으로 바꾸는 일은 unit-cards.js 가 한다.
import { crushedWrecks } from '../../../../game-mode/src/enemies/assets.js';
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { camera } from '../../battle/scene.js';
import { gunDetail } from '../../battle/unit-copy.js';
import { aside } from '../../shared/draw-counts.js';
import { lodSeconds, unitLevel } from '../../world-real/lod.js';
import { openCards } from './cards.js';
import { openEscortActs } from './escort-acts.js';
import { farGround } from './far-ground.js';
import { openFarProps, propFold } from './far-props.js';
import { farGlass, farWalls } from './far-walls.js';
import { openRepaint, tankAt } from './repaint.js';
import { openSolidOrder } from './solid-order.js';
import { treeCard, treeFar, treeFold, treeHalf } from './tree-acts.js';
import { openUnitCards } from './unit-cards.js';
import { wallSkip } from './wall-skip.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:lod-acts');

/** 단계를 고르는 화소에 곱하는 값. 0이면 늘 가장 단순한 단계이고, 절반이면 단계가 바뀌는 거리가 절반이 된다. */
const shares = { wreckLowest: 0, wreckHalf: .5, foeLowest: 0, foeHalf: .5 };
const namesOf = { wrecks: ['unitEye', 'wreckLowest', 'wreckHalf', 'wreckCard'], enemies: ['unitEye', 'foeLowest', 'foeHalf', 'foeCard'] }, cardNames = ['wreckCard', 'foeCard'], unitNames = new Set(Object.values(namesOf).flat());
/** 단계마다 확실히 그 단계에 드는 화소. */
const inside = [Infinity, 160, 0];

/** `count(이름, 수)` 는 실제로 바뀐 수를 센다. 적의 사본은 게임이 검사용으로 내놓은 `__battle.units` 에서 읽는다. */
export function openLodActs(kit) {
  const { renderer, acts, count, root } = kit;
  // 접는 일(treeFold)은 그림의 옅기를 바꾸는 것보다 뒤에 온다.
  const paint = openRepaint(kit, { wallFar: farWalls, wallGlass: farGlass, groundFar: farGround, wallSkip, treeHalf, treeCard, treeFar, treeFold, propHalf: propFold(object => kit.sorting.ofMap(object)) });
  const order = openSolidOrder(kit), props = openFarProps(kit), maps = [paint, order, props];
  const { info } = renderer, sheets = openCards({ renderer, root }), cards = openUnitCards(sheets), escorts = openEscortActs({ acts, count, cards: sheets });
  const { units, field } = globalThis.__battle ?? {}, known = new WeakMap(), burnt = new Set(), steered = new Map();
  let tally = blank(), doubled = 0, seen = 0, active = false, restore;
  function blank() { return { frames: 0, changed: { enemies: 0, wrecks: 0 }, levels: { enemies: [0, 0, 0], wrecks: [0, 0, 0] }, cards: { enemies: 0, wrecks: 0, without: 0 }, fades: 0, extra: 0, most: 0, calls: 0, callsMost: 0, plainCalls: 0 }; }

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
  const levelOf = ({ lead }) => lead ? Math.max(0, lead.levels.indexOf(lead.object.geometry)) : 0;
  function sort() { burnt.clear(); for (const { root } of crushedWrecks) burnt.add(root); }
  const kindOf = copy => burnt.has(copy.made.root) ? 'wrecks' : 'enemies';
  /** 이 사본의 단계를 바꾸는, 지금 켠 일의 이름. */
  const nameOf = copy => namesOf[kindOf(copy)].find(name => acts.has(name));
  const away = (eye, { made: { root } }) => Math.max(1, eye.distanceTo(root.position));
  /** 게임이 고르는 화소(units.js 의 roll)와, `name` 을 켰을 때의 화소. */
  const pixelsOf = copy => seen * (copy.made.spec.size?.length ?? 8) / away(tankRoot.position, copy);
  const fromEye = (copy, pixels) => pixels * away(tankRoot.position, copy) / away(camera.position, copy);
  const turned = (name, copy, pixels) => name === 'unitEye' ? fromEye(copy, pixels) : pixels * (shares[name] ?? 1);

  /** 켜고 끈 장에는 점묘 없이 바로 그 단계로 간다. 멈춘 전투에는 걸음이 오지 않아 점묘가 끝나지 않는다. 늦춰 부르는 시각은 점묘와 한 단계를 지키는 시간(1.25초)을 넘기는 값이다. */
  function jump(copy, see, level) {
    const state = partsOf(copy);
    for (const late of [0, lodSeconds, 1.55, 1.55 + lodSeconds]) {
      if (state.lead && !state.lead.other.visible && levelOf(state) === level) return;
      see.call(copy, inside[level], field.clock + late);
    }
  }
  /** 사본 하나를 `name` 에 맞춘다. 켜기 전의 단계를 적어 두었다가, 끄면 그 단계에서 게임이 고를 단계로 돌아간다. */
  function turn(copy, name) {
    const old = steered.get(copy), see = old?.see ?? copy.see, level = old?.level ?? levelOf(partsOf(copy));
    if (old) { copy.see = see; steered.delete(copy); }
    jump(copy, see, unitLevel(level, turned(name, copy, pixelsOf(copy))));
    if (!name) return;
    steered.set(copy, { name, level, see });
    copy.see = function (pixels, time) { return see.call(this, turned(nameOf(copy), copy, pixels), time); };
  }
  /** 바뀐 사본만 맞춘다. 도는 동안 새로 나온 적은 나온 장에 맞추고, 부서져 종류가 바뀐 것은 게임의 점묘로 넘어간다. */
  function align(all) {
    sort();
    for (const copy of units.owner.values()) {
      const name = nameOf(copy), old = steered.get(copy);
      if (all ? name !== old?.name : name && !old) turn(copy, name);
    }
    for (const [copy, { see }] of steered) if (units.owner.get(copy.made.root) !== copy) { copy.see = see; steered.delete(copy); }
  }
  const shoot = name => { if (units?.owner) cards.shoot(name, name === 'wreckCard'); };
  if (units?.owner) {
    const own = Object.hasOwn(units, 'roll'), plain = units.roll;
    units.roll = function (scale) { seen = scale; if (active) align(false); return plain.call(this, scale); };
    restore = () => { if (own) units.roll = plain; else delete units.roll; };
  }
  return {
    has: name => unitNames.has(name) ? Boolean(units?.owner) : escorts.has(name) ?? paint.has(name) ?? order.has(name),
    changed() { escorts.changed(); for (const each of maps) each.changed(); for (const name of cardNames) if (acts.has(name)) shoot(name); active = [...unitNames].some(name => acts.has(name)); if (units?.owner && seen) align(true); },
    /** 임포스터의 그림은 바퀴를 시작하기 전에 찍는다. */
    ready(wanted) { escorts.ready(wanted); for (const each of maps) each.ready(wanted); for (const name of cardNames) if (wanted.has(name)) shoot(name); },
    /** 그릴 목록을 만든 뒤 부른다. */
    frame(list) {
      doubled = 0;
      tankAt.value.copy(tankRoot.position);
      escorts.frame(list); order.frame(list); props.frame();
      if (!units?.owner) return;
      tally.frames++;
      sort(); cards.begin();
      for (const [root, copy] of units.owner) {
        const state = partsOf(copy), { lead } = state, kind = kindOf(copy), name = nameOf(copy);
        if (!lead) continue;
        const level = levelOf(state), fading = lead.other.visible;
        if (fading && (level !== state.level || !state.fading)) tally.changed[kind]++;
        state.level = level; state.fading = fading;
        if (!root.visible) continue;
        if (cardNames.includes(name)) {
          const taken = cards.take(name, copy, state, fromEye(copy, pixelsOf(copy)));
          if (taken) { tally.cards[kind]++; count(name); continue; }
          if (taken === undefined) tally.cards.without++;
        }
        tally.levels[kind][level]++;
        if (fading) for (const { other } of state.parts) if (other.visible) doubled++;
        const pixels = name && pixelsOf(copy);
        if (name && unitLevel(1, pixels) !== unitLevel(1, turned(name, copy, pixels))) count(name);
      }
      cards.draw(list);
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
      const { frames, changed, levels, cards: taken, fades, extra, most, calls, callsMost, plainCalls } = tally, share = (sum, n) => n ? Math.round(sum / n * 10) / 10 : null;
      tally = blank();
      return {
        first: share(order.told(), frames) ?? 0,
        changed, levels: Object.fromEntries(Object.entries(levels).map(([kind, list]) => [kind, list.map(n => share(n, frames) ?? 0)])),
        cards: Object.fromEntries(Object.entries({ ...taken, escorts: escorts.told() }).map(([kind, n]) => [kind, share(n, frames) ?? 0])),
        twice: { frames: fades, meshes: share(extra, fades), most, calls: share(calls, fades), callsMost }, plain: { frames: frames - fades, calls: share(plainCalls, frames - fades) },
      };
    },
    close() { for (const each of maps.toReversed()) each.close(); escorts.close(); for (const [copy, { see }] of steered) copy.see = see; steered.clear(); restore?.(); restore = undefined; cards.close(); sheets.close(); },
  };
}

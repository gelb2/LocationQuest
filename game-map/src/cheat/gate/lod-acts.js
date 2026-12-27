// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 거리 단계(LOD)를 고르는 자리만 바꾼다. 문턱과 점묘, 한 단계를 지키는 시간은 게임의 것이다. 단계가 바뀐 수와 두 벌로 그린 조각도 센다. 그림 한 장으로 바꾸는 일은 unit-cards.js 가 한다.
import { crushedWrecks } from '../../../../game-mode/src/enemies/assets.js';
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { camera } from '../../battle/scene.js';
import { gunDetail } from '../../battle/unit-copy.js';
import { aside } from '../../shared/draw-counts.js';
import { drawRules } from '../../shared/draw-rules.js';
import { lodSeconds, rules, unitStage } from '../../world-real/lod.js';
import { openCards } from './cards.js';
import { openEscortActs } from './escort-acts.js';
import { fineGround } from './far-ground.js';
import { openFarProps, propFold } from './far-props.js';
import { farGlass, farWalls } from './far-walls.js';
import { openRepaint, tankAt } from './repaint.js';
import { openSolidOrder } from './solid-order.js';
import { treeCard, treeFar, treeFold, treeHalf } from './tree-acts.js';
import { openUnitCards } from './unit-cards.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:lod-acts');

/** 단계를 고르는 화소에 곱하는 값. 0이면 늘 가장 단순한 단계이고, 절반이면 단계가 바뀌는 거리가 절반이 된다. */
const shares = { wreckLowest: 0, wreckHalf: .5, foeLowest: 0, foeHalf: .5 };
const model = 'unitModel', namesOf = { wrecks: ['wreckLowest', 'wreckHalf', 'wreckCard', model], enemies: ['foeLowest', 'foeHalf', 'foeCard', model] }, cardNames = ['wreckCard', 'foeCard'], unitNames = new Set(Object.values(namesOf).flat());
/** 단계마다 확실히 그 단계에 드는 화소. 모형 셋과 게임의 그림판이다. */
const { edges, picture } = drawRules({ battle: true }).enemy, inside = [Infinity, (edges[0].px + edges[1].px) / 2, (edges[1].px + edges[2].px) / 2, 0];

/** `count(이름, 수)` 는 실제로 바뀐 수를 센다. 적의 사본은 게임이 검사용으로 내놓은 `__battle.units` 에서 읽는다. */
export function openLodActs(kit) {
  const { renderer, acts, count, root } = kit;
  // 접는 일(treeFold)은 그림의 옅기를 바꾸는 것보다 뒤에 온다.
  const paint = openRepaint(kit, { wallFar: farWalls, wallGlass: farGlass, groundFine: fineGround, treeHalf, treeCard, treeFar, treeFold, propHalf: propFold(object => kit.sorting.ofMap(object)) });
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
  /** 게임이 고르는 화소(units.js 의 roll)와, `name` 을 켰을 때의 화소. */
  const awayOf = ({ made: { root } }) => camera.position.distanceTo(root.position), pixelsOf = copy => seen * (copy.made.spec.size?.length ?? 8) / Math.max(1, awayOf(copy));
  const turned = (name, pixels) => pixels * (shares[name] ?? 1);

  /** 켜고 끈 장에는 점묘 없이 바로 그 단계로 간다. 멈춘 전투에는 걸음이 오지 않아 점묘가 끝나지 않는다. 늦춰 부르는 시각은 점묘와 한 단계를 지키는 시간(1.25초)을 넘기는 값이고, 멈춘 채 여러 번 바꾸면 그만큼 더 늦춘다. */
  function jump(copy, see, level) {
    for (let i = 0; i < 24; i++) {
      if (copy.blend < 0 && copy.level === level) return;
      see.call(copy, inside[level] ?? 0, field.clock + (i >> 1) * 1.55 + (i & 1) * lodSeconds, awayOf(copy));
    }
  }
  const release = (copy, { see, pictured }) => { copy.see = see; if (pictured) copy.carded = true; };
  /** 사본 하나를 `name` 에 맞춘다. 켜기 전의 단계를 적어 두었다가, 끄면 그 단계에서 게임이 고를 단계로 돌아간다. */
  function turn(copy, name) {
    const old = steered.get(copy), see = old?.see ?? copy.see, level = old?.level ?? copy.level;
    if (old) { release(copy, old); steered.delete(copy); }
    const pictured = name === model && copy.carded;
    // 그림판이 없는 사본이 되면 게임이 스스로 가장 단순한 모형을 고른다. `see` 는 그대로 두어 게임이 멈춘 잔해를 건너뛰는 일도 남긴다.
    if (pictured) copy.carded = false;
    jump(copy, see, unitStage(rules.enemy, level, turned(name, pixelsOf(copy)), awayOf(copy), copy.carded));
    if (!name) return;
    steered.set(copy, { name, level, see, pictured });
    if (name === model) return;
    copy.see = function (pixels, time, away) { return see.call(this, turned(nameOf(copy), pixels), time, away); };
  }
  /** 바뀐 사본만 맞춘다. 도는 동안 새로 나온 적은 나온 장에 맞추고, 부서져 종류가 바뀐 것은 게임의 점묘로 넘어간다. */
  function align(all) {
    sort();
    for (const copy of units.owner.values()) {
      const name = nameOf(copy), old = steered.get(copy);
      if (all ? name !== old?.name : name && !old) turn(copy, name);
    }
    for (const [copy, old] of steered) if (units.owner.get(copy.made.root) !== copy) { release(copy, old); steered.delete(copy); }
  }
  const shoot = name => { if (units?.owner) cards.shoot(name, name === 'wreckCard'); };
  if (units?.owner) {
    const own = Object.hasOwn(units, 'roll'), plain = units.roll;
    units.roll = function (scale) { seen = scale; if (active) align(false); return plain.call(this, scale); };
    restore = () => { if (own) units.roll = plain; else delete units.roll; };
  }
  return {
    has: name => name === model ? Boolean(units?.owner) && [...units.owner.values()].some(copy => copy.carded || steered.get(copy)?.pictured) : unitNames.has(name) ? Boolean(units?.owner) : escorts.has(name) ?? paint.has(name) ?? order.has(name),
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
          const taken = cards.take(name, copy, state, pixelsOf(copy));
          if (taken) { tally.cards[kind]++; count(name); continue; }
          if (taken === undefined) tally.cards.without++;
        }
        tally.levels[kind][level]++;
        if (fading) for (const { other } of state.parts) if (other.visible) doubled++;
        const pixels = name && pixelsOf(copy);
        // 게임이라면 그림판으로 그렸을 사본을 센다. 화면 밖이거나 가린 것은 게임도 그리지 않는다.
        if (name === model) { if (steered.get(copy)?.pictured && !copy.hidden && unitStage(rules.enemy, copy.level, pixels, awayOf(copy), true) === picture) count(name); continue; }
        if (name && unitStage(rules.enemy, 1, pixels) !== unitStage(rules.enemy, 1, turned(name, pixels))) count(name);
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
    close() { for (const each of maps.toReversed()) each.close(); escorts.close(); for (const [copy, old] of steered) release(copy, old); steered.clear(); restore?.(); restore = undefined; cards.close(); sheets.close(); },
  };
}

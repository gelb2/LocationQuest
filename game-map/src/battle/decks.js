// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 지도의 다리를 교각 자리에서 칸으로 나눈다. 칸마다 체력이 있고, 부서진 칸은 가운데가 꺾여 내려앉는다.
// 여기서는 끊긴 다리의 기억을 갖고, 조각을 여닫을 때 칸을 세우고 치운다. 그림은 deck-picture.js, 낙하는 deck-fall.js, 기둥은 pier-stand.js 가 맡는다.
import { Vector3 } from 'three';
import { bridgeSites } from '../mapped/bridge-sites.js';
import { audio } from '../../../game-mode/src/audio/index.js';
import { crushedWrecks } from '../../../game-mode/src/enemies/assets.js';
import { field } from '../../../game-mode/src/field/hook.js';
import { late } from '../../../game-mode/src/late.js';
import { spawnBuildingDebris, spawnFloorDust } from '../../../game-mode/src/world/buildings.js';
import { deckFall, footWide } from './deck-fall.js';
import { joinWalks } from './deck-fold.js';
import { footDeck, walkColumns, walkingPiers } from './deck-foot.js';
import { deckPicture } from './deck-picture.js';
import { spanOf, spansOf } from './deck-spans.js';
import { gap, place, unplace } from './ground.js';
import { wireHalts } from './halts.js';
import { pierRam } from './pier-ram.js';
import { standingPiers } from './pier-stand.js';
import { addBox, emptyBox } from './shadow-patch.js';
import { stripSpans } from './strip-shape.js';
import { wireStrips } from './strips.js';

// 광잔교, 사천교, 성산대교, 내곡I.C광장연결교와 이름 없는 다리 하나. 둘레의 땅이 도랑이나 물가 둑으로 끊겨, 덮은 땅을 밟으면 턱에서 더 떨어진다.
// 땅 자료를 고치면 뺀다. 그때까지 이 상판은 땅에 묻힌 자리에서도 상판을 밟는다.
const dugDecks = new Set(['bridges/514', 'bridges/207', 'bridges/470', 'bridges/ngii-bridge_area/A0070000-1405', 'osm/way/327917407']);

const gone = new Float64Array(6);

export function wireDecks(renderer, world) {
  const zero = new Vector3(), kept = new Map();   // 다리 열쇠 → 칸들. 조각을 떠났다 돌아와도 끊긴 채로 있다
  const shut = new Map(); // 고가 열쇠 → 끊긴 칸의 번호
  const worn = new Map(); // 칸 열쇠 → 맞기만 한 칸의 체력. 건물처럼 조각을 떠났다 돌아와도 약한 채로 있다
  // 굽은 길은 한 조각을 여러 번 지난다. 원본 번호가 같아도 시작 거리가 다른 구간의 체력은 따로 기억한다.
  const stripKey = (tile, strip) => tile.id + '|' + strip.id + (strip.foot ? '@' + strip.from : '');
  const wornKey = ({ bridge: { tile, foot, deck, strip }, part }) =>
    (strip ? stripKey(tile, strip) : tile.id + '|' + (foot ?? deck).id) + '|' + part;
  function keepWear(b) {
    if (b.state !== 'intact' || !(b.hp < b.maxHp || b.pushed)) return;
    const { hp, maxHp, measured, under, damageStage, leanAngle, targetLean, hold, pushed } = b;
    worn.set(wornKey(b), { hp, maxHp, measured, under, damageStage, leanAngle, targetLean, hold, pushed });
  }
  function wear(b) { const key = wornKey(b), mark = worn.get(key); if (mark && b.state === 'intact') Object.assign(b, mark); worn.delete(key); }
  const strips = wireStrips({ mats: world.mats, lost: half => fall.lift(half) }), picture = deckPicture(world.mats, strips), fall = deckFall(strips), piers = standingPiers(), halts = wireHalts();
  const walks = walkingPiers(piers);
  pierRam(walks);

  /** 고가 하나의 칸들. 끊긴 적이 있으면 끊긴 채로 세운다. */
  function stripOf(tile, strip) {
    const key = stripKey(tile, strip), broken = shut.get(key), { spans, rows, marks } = stripSpans(strip, tile.offset);
    const bridge = { strip, tile, split: false, key, broken: broken ?? new Set() };
    Object.assign(bridge, { rows, marks, spans: spans.map((own, i) => spanOf(bridge, strip, i + 1, { name: strip.name ?? (strip.rail ? '고가 선로' : strip.kind === 'viaduct' ? '고가도로' : '이름 없는 다리'), yaw: -Math.atan2(own.dir[1], own.dir[0]), ...own }, breakSpan)) });
    for (const b of broken ? bridge.spans.filter(({ part }) => broken.has(part)) : []) { b.state = 'ruined'; strips.halve(b); for (const half of b.halves) fall.lay(b, half); }
    if (broken) { bridge.split = true; strips.rest(bridge); }
    return bridge;
  }

  // 묶인 그림의 주인은 원본 번호 하나다. 그 그림을 걷을 때 같은 번호의 다른 구간은 온전한 채로 남긴다.
  function keepSections(bridge) {
    for (const other of bridge.sections ?? []) if (!other.split) {
      other.split = true;
      strips.rest(other);
    }
  }

  /** 돌아온 조각의 다리. 떠나 있는 동안 그림을 내준 칸이 있으면 다시 짓는다. */
  function reopen(bridge) {
    const { spans } = bridge;
    for (const b of spans) b.away = false;
    if (!bridge.split || spans.every(b => b.halves.every(half => half.grp))) return;
    for (const b of spans) fall.drop(b);
    picture.draw(bridge);
    for (const b of spans) if (b.state !== 'intact') { b.state = 'ruined'; for (const half of b.halves) fall.lay(b, half); }
  }

  /** 칸이 끊긴다. 두 조각이 가운데부터 꺾여 떨어지고, 올라가 있던 유닛은 받칠 것이 없어져 같이 떨어진다. */
  function breakSpan(b) {
    if (b.lasting) return;
    const { strip, foot, tile } = b.bridge;
    if (strip || foot) {
      const { key } = b.bridge, broken = shut.get(key) ?? b.bridge.broken;
      broken.add(b.part);
      shut.set(key, broken);
      if (foot) {
        b.bridge.split = true;
        unplace(b);
        walks.leave(b);
        if (b.columnKey) for (const pier of tile.piers ?? []) if (pier.id === b.columnKey) for (const c of pier.columns) c.state = 'ruined';
        for (const half of b.halves) half.fold?.(b.deckY, 0);
      } else {
        strips.halve(b);
        strips.rest(b.bridge);
        if (!b.bridge.split) { b.bridge.split = true; keepSections(b.bridge); picture.hide(b.bridge); }
      }
    } else { picture.split(b.bridge); kept.set(tile.id + '|' + b.deck.id, b.bridge); }
    b.craters.length = 0;
    audio.playBuildingCollapse(true);
    late.camShake = Math.min(.65, late.camShake + .36);
    spawnFloorDust(b.x, b.deckY, b.z, Math.max(b.w, b.d) * .5, 16);
    spawnBuildingDebris(b.x, b.deckY - 1, b.z, b.w, 1.5, b.d, 24, zero);
    if (strip?.rail) halts.under(b); else if (!foot) picture.clearOver(b);
    const inside = (x, z) => gap(b, x, z) < .3;
    fall.start(b);
    field.onCollapse(b);
    // 상판의 두께, 난간, 그 위에 놓인 선로와 전주(halts.js)까지다. 보행로는 계단이 땅까지 내려온다.
    const [w, n, e, s] = b.box, wide = foot ? footWide : 1.5, low = foot ? Math.min(b.baseY - 2, field.land(b.x, b.z) - 1) : b.baseY - 2;
    field.shade(addBox(emptyBox(gone), w - wide, low, n - wide, e + wide, b.baseY + b.h + (strip?.rail ? 10 : 5), s + wide));
    if (foot) return; // 끊어진 것은 머리 위의 보행로다. 밑길은 열어 둔다.
    field.navigation?.cut(b);
    field.closeRoads(b);
    field.clearStreet(inside);
    for (const w of crushedWrecks) if (inside(w.root.position.x, w.root.position.z)) w.baseY = w.root.position.y = field.land(w.root.position.x, w.root.position.z);
  }

  field.bridgeCounts = strips.counts;
  field.updateDecks = fall.step;
  // 맞기 시작하면 체력을 정한다(상판에서 땅까지의 높이를 안다).
  const before = field.beforeDamage;
  field.beforeDamage = (b, dmg) => { if (b.isDeck) { if (!b.measured && !b.lasting) { b.measured = true; b.under = Math.max(0, b.deckY - field.land(b.x, b.z)); b.hp += b.under * 3.5; b.maxHp = b.hp; } } else before(b, dmg); };
  field.openDecks = tile => {
    const sites = bridgeSites(tile.data);
    // 서울 자료에는 같은 다리가 두세 번 들어 있다. 한 다리로 세우고 지울 때 함께 지운다.
    const decks = [], twins = new Map();
    for (const deck of tile.data.mobility.bridges) {
      if (deck.stones || !(deck.ring?.length > 3)) continue;
      const same = decks.find(({ point: [x, z], widthM }) => Math.hypot(x - deck.point[0], z - deck.point[1]) < 2 && Math.abs(widthM - deck.widthM) < 1);
      if (same) twins.set(same, [...twins.get(same) ?? [], deck.id]); else decks.push(deck);
    }
    tile.decks = decks.map(deck => {
      const old = kept.get(tile.id + '|' + deck.id);
      if (old) { old.tile = tile; reopen(old); }
      const bridge = old ?? spansOf(tile, deck, sites, breakSpan);
      if (!old) bridge.spans.forEach(wear);
      bridge.dug = dugDecks.has(String(deck.id).split(':')[0]);
      bridge.twins = twins.get(deck) ?? [];
      return bridge;
    });
    for (const strip of tile.data.viaducts?.strips ?? []) {
      const bridge = stripOf(tile, strip);
      bridge.spans.forEach(wear);
      if (strip.foot) {
        const same = tile.decks.find(other => other.strip?.id === strip.id);
        if (same) {
          bridge.sections = same.sections ??= [same];
          bridge.sections.push(bridge);
          if (same.split || bridge.split) keepSections(bridge);
        }
      }
      tile.decks.push(bridge);
    }
    for (const foot of tile.data.street?.footbridges ?? []) {
      const bridge = footDeck(tile, foot, breakSpan);
      if (!bridge) continue;
      bridge.key = tile.id + '|' + foot.id;
      const broken = shut.get(bridge.key);
      bridge.broken = broken ?? new Set();
      for (const b of bridge.spans) {
        if (!broken?.has(b.part)) { wear(b); continue; }
        bridge.split = true;
        b.state = 'ruined';
        for (const half of b.halves) fall.lay(b, half);
      }
      tile.decks.push(bridge);
    }
    for (const bridge of tile.decks) {
      walks.open(bridge);
      for (const b of bridge.spans) if (!bridge.foot || b.state === 'intact') place(b);
    }
    if (tile.data.street?.footbridges?.length) piers.join(tile, { userData: { piers: walkColumns(tile) } });
    halts.open(tile);
  };
  /** 다시 지은 조각에 끊긴 다리가 있으면 그 다리의 그림을 지운다. */
  field.joinDecks = (tile, group) => {
    piers.join(tile, group);
    halts.join(tile, group);
    joinWalks(tile, group);
    for (const bridge of tile.decks ?? []) if (bridge.split && !bridge.foot) {
      picture.hide(bridge, group);
      if (bridge.deck) for (const b of bridge.spans) if (b.state !== 'intact') picture.clearOver(b, group);
    }
  };
  field.closeDecks = tile => {
    halts.leave(tile);
    piers.leave(tile);
    for (const bridge of tile.decks ?? []) {
      bridge.spans.forEach(unplace);
      bridge.spans.forEach(walks.leave);
      if (!bridge.deck || !bridge.split) bridge.spans.forEach(keepWear); // 끊긴 다리는 칸을 통째로 갖고 있다(kept)
      if (bridge.deck) { if (bridge.tile === tile) { bridge.tile = { id: tile.id, offset: tile.offset }; for (const b of bridge.spans) b.away = true; } continue; } // 닫힌 조각의 자료를 붙들지 않는다
      if (!bridge.foot) strips.discard(bridge.rest);
      for (const b of bridge.spans) fall.drop(b);
    }
    tile.decks = undefined;
  };
  field.restoreDecks = () => {
    const again = new Set();
    fall.clear();
    for (const bridge of kept.values()) {
      for (const b of bridge.spans) {
        for (const half of b.halves) strips.discard(half);
        Object.assign(b, { craters: [], halves: [], hp: b.maxHp, state: 'intact', damageStage: 0, shake: 0 });
      }
      bridge.split = false;
      again.add(bridge.tile.id);
    }
    // 맞거나 밀렸지만 끊기지 않은 다리도 건물처럼 처음 체력으로 돌린다.
    for (const tile of field.tiles.values()) {
      for (const { spans } of tile.decks ?? []) for (const b of spans) if (b.state === 'intact') Object.assign(b, { hp: b.maxHp, damageStage: 0, shake: 0, leanAngle: 0, targetLean: 0, pushed: 0 });
      for (const pier of tile.piers ?? []) for (const column of pier.columns) column.pushed = 0;
    }
    for (const key of shut.keys()) again.add(key.split('|')[0]);
    for (const id of piers.forget()) again.add(id);
    halts.restore(again);
    shut.clear();
    kept.clear();
    worn.clear();
    return again;
  };
}

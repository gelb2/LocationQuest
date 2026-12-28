// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 그리는 것을 하나씩 끄고 켠다. 전투의 물체는 그릴 목록에서 빼고, 지도의 물체는 그리기 명령을 보내지 않는다. 게임의 코드와 물체의 값은 바꾸지 않는다.
import { MeshBasicMaterial, StaticDrawUsage } from 'three';
import { field } from '../../../../game-mode/src/field/hook.js';
import { crushedWrecks, enemyGroup, fcsLinesGroup } from '../../../../game-mode/src/enemies/assets.js';
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { ink } from '../../battle/ink.js';
import { drawn, scene } from '../../battle/scene.js';
import { battleKind, clashes, kindOfMap, mapKind, switchOf, union } from '../parts/kinds.js';
import { openWreckActs } from './wreck-acts.js';
import { openActs } from './acts.js';
import { openBoxRows } from './box-rows.js';
import { openCutActs } from './cut-acts.js';
import { openFilmActs } from './film-acts.js';
import { openGlowActs } from './glow-acts.js';
import { openLeanActs } from './lean-acts.js';
import { openLodActs } from './lod-acts.js';
import { openShadowReads } from './shadow-reads.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:switches');
/** 싸우는 동안 생기고 사라지는 종류. 지금 장면에 없어도 이 판에 없는 것이 아니다. */
const passing = new Set(['enemies', 'wrecks', 'escorts', 'ruins', 'ford']);
const colours = { walls: '#9a948a', ground: '#6f7468', water: '#3f6971' };

/** 물체를 종류로 가른다. 이름은 한 번만 읽는다. */
function openSorting() {
  const known = new WeakMap(), placed = new WeakMap(), unitRoots = new WeakMap(), shapes = new WeakMap(), wrecked = new Set(), present = new Set(), strays = new Map();
  /** 전투 장면의 물체. 적의 모형은 살아 있는지에 따라 달라 그때마다 본다. */
  function ofBattle(object) {
    let kind = known.get(object);
    if (!kind) {
      kind = battleKind(object.name) ?? battleKind(object.material?.name) ?? mapKind(object.name) ?? mapKind(object.material?.name);
      for (let at = object, below; !kind && at && at !== scene; below = at, at = at.parent) {
        if (at === enemyGroup) { kind = 'unit'; if (below) unitRoots.set(object, below); }
        else kind = at === tankRoot ? 'tank' : at === fcsLinesGroup ? 'aims' : battleKind(at.name);
      }
      // 이름이 없는 것은 셋이다. 무너지는 건물의 조각은 돌려 쓰는 칸(cutSlot)이나 건물의 재질로, 물결은 제 셰이더로, 조준 고리는 빛을 받지 않는 재질로 그린다.
      kind ??= object.geometry?.userData.cutSlot || object.material?.isMeshStandardMaterial ? 'ruins' : object.material?.isShaderMaterial ? 'ford' : 'aims';
      if (object.material) known.set(object, kind);
    }
    return kind === 'unit' ? wrecked.has(unitRoots.get(object)) ? 'wrecks' : 'enemies' : kind;
  }
  function ofMap(object) {
    // 가림을 나눠 그리는 조각은 원래 메시의 도형을 빌려 쓴다(cover-split.js).
    if (object.name === 'Cover piece') return shapes.get(object.geometry) ?? 'other';
    let kind = placed.get(object);
    if (kind) return kind;
    const names = [object.name, [object.material].flat()[0]?.name];
    for (let at = object.parent; at; at = at.parent) { if (at === scene) { placed.set(object, 'battle'); return 'battle'; } names.push(at.name); }
    kind = kindOfMap({ part: object.userData.part, names, pooled: object.geometry?.userData.pooled });
    placed.set(object, kind);
    if (object.geometry) shapes.set(object.geometry, kind);
    if (kind === 'other') { const label = names.filter(Boolean).slice(0, 3).join(' < ') || object.type; strays.set(label, (strays.get(label) ?? 0) + 1); }
    return kind;
  }
  return {
    ofBattle, ofMap, present, strays,
    wrecks() { wrecked.clear(); for (const { root } of crushedWrecks) wrecked.add(root); },
    /** 장면을 한 번 훑어 이 판에 있는 종류를 적는다. 풀에 넣어 둔 것도 센다. */
    look() {
      this.wrecks();
      scene.traverse(object => { if (object.isMesh || object.isLine || object.isPoints) present.add(ofBattle(object)); });
      scene.parent?.traverse(object => { if (object.isMesh || object.isLine || object.isPoints || object.isSprite) { const kind = ofMap(object); if (kind !== 'battle') present.add(kind); } });
    },
  };
}

/** 그리지 않은 동안 밀린 부분 올리기를 통째로 다시 올리게 한다. 바뀌지 않는 도형은 배열을 놓았을 수 있어 건드리지 않는다. */
function renew({ geometry, instanceMatrix, instanceColor }) {
  for (const attribute of [...Object.values(geometry?.attributes ?? {}), geometry?.index, instanceMatrix, instanceColor]) {
    const own = attribute?.isInterleavedBufferAttribute ? attribute.data : attribute;
    if (!own?.clearUpdateRanges || !own.array || own.usage === StaticDrawUsage) continue;
    own.clearUpdateRanges();
    own.needsUpdate = true;
  }
}

/** 재는 동안에만 그리기에 끼어든다. `set([])` 이면 모두 켠 채로 세기만 하고, `close()` 가 모두 되돌린다. `unitShade` 는 움직이는 전투 물체의 그림자(battle/shadow.js)다. */
export function openSwitches({ battle, renderer, navigation, lifetime, shadows, unitShade }) {
  let live;
  function open() {
    const sorting = openSorting(), hide = new Set(), cheap = new Set(), acts = new Set(), away = new Set(), plains = new Map();
    let tally = blank(), gunning = false, screen = false;
    function blank() { return { frames: 0, hide: {}, acts: {}, cheap: {}, seen: {} }; }
    const add = (table, name, n = 1) => { table[name] = (table[name] ?? 0) + n; }, count = (name, n) => add(tally.acts, name, n);
    const film = openFilmActs(renderer, acts, count), doing = openActs({ battle, renderer, navigation, shadows, acts, count });
    const wrecks = openWreckActs({ acts, hide, count, unitShade });
    const kit = { renderer, battle, acts, count, sorting, root: () => scene.parent, tiles: () => field.tiles.values() };
    // 셰이더 글과 그리는 순서만 바꾸는 것은 아래의 끼어들기보다 먼저 끼어들어, 실제로 보내는 명령만 받는다.
    const cuts = openCutActs(renderer, acts, count);
    const glows = openGlowActs(renderer, acts, count);
    const lean = openLeanActs(kit);
    const lods = openLodActs(kit);
    const reads = openShadowReads(kit);
    // 먼 차, 간판, 거리 시설이 함께 든 메시는 상자마다 뺀다.
    const rows = openBoxRows({ boxes: globalThis.__battle?.world?.boxes, hide, acts }), dropped = kind => add(tally.hide, kind);
    // 뒤에 연 것이 먼저 닫힌다.
    const texts = [cuts, glows, lean, lods, wrecks];
    const plain = { begin: drawn.begin, picture: battle.picture, render: renderer.render, send: renderer.renderBufferDirect };

    // 전투의 물체: 게임이 한 장마다 새로 만드는 납작한 목록에서 뺀다. 본 그림, 거울, 유닛 그림자가 모두 이 목록을 읽고 다음 장에는 저절로 되돌아온다.
    function begin() {
      const again = drawn.drawing;
      plain.begin.call(drawn);
      if (again) return;
      tally.frames++;
      doing.held();
      if (acts.has('lamps')) doing.darken();
      if (acts.has('wreckShadow')) sorting.wrecks();
      wrecks.step();
      if (hide.size || away.size) thin(scene.children);
      lods.frame(scene.children);
      rows.frame();
    }
    /** 끈 종류를 목록에서 뺀다. */
    function thin(list) {
      let kept = 0;
      sorting.wrecks();
      for (let i = 0; i < list.length; i++) {
        const object = list[i], kind = object.isLight ? undefined : sorting.ofBattle(object);
        if (kind && hide.has(kind)) { add(tally.hide, kind); away.add(object); continue; }
        if (away.delete(object)) renew(object);
        list[kept++] = object;
      }
      list.length = kept;
    }
    /** 칠하는 값만 뺀 재질. 면과 앞뒤, 깊이는 원래 재질을 따른다. */
    function plainOf(kind, { side, depthWrite, depthTest, transparent, polygonOffset, polygonOffsetFactor, polygonOffsetUnits }) {
      const key = [kind, side, depthWrite, depthTest, transparent, polygonOffset, polygonOffsetFactor, polygonOffsetUnits].join();
      if (!plains.has(key)) plains.set(key, new MeshBasicMaterial({ name: 'lq-cheat plain', color: colours[kind], fog: false, toneMapped: false, side, depthWrite, depthTest, transparent, polygonOffset, polygonOffsetFactor, polygonOffsetUnits }));
      return plains.get(key);
    }
    // 지도의 물체: 시야에서 고르는 일은 그대로 두고 그리기 명령만 보내지 않는다. 한 번 구워 두는 지도의 그림자에는 손대지 않는다.
    function send(camera, from, geometry, material, object, group) {
      // 잔해의 그림자만 뺀다. 그림자의 두 패스(battle/shadow.js)는 깊이만 적는 재질로 그린다.
      if (!screen && material.isMeshDepthMaterial && acts.has('wreckShadow') && sorting.ofMap(object) === 'battle' && sorting.ofBattle(object) === 'wrecks') { count('wreckShadow'); return; }
      if (screen || !from || material.isMeshDepthMaterial) return plain.send.call(renderer, camera, from, geometry, material, object, group);
      if (gunning) {
        add(tally.seen, 'gun');
        if (hide.has(battleKind(object.name))) { add(tally.hide, battleKind(object.name)); return; }
      } else {
        const kind = sorting.ofMap(object);
        if (kind !== 'battle') {
          if (rows.mesh === object) { if (!rows.told(dropped, count)) return; }
          else if (hide.has(kind)) { add(tally.hide, kind); return; }
          if (cheap.has(kind)) { add(tally.cheap, kind); material = plainOf(kind, material); }
          else if (doing.readsCover(material)) add(tally.seen, 'cover');
        }
        reads.mark(material);
      }
      plain.send.call(renderer, camera, from, geometry, material, object, group);
    }
    function render(from, camera, ...rest) {
      const draw = (...all) => plain.render.apply(renderer, all);
      if (from.isMesh) {
        const pass = film.passOf(from.material);
        if (pass) add(tally.seen, pass);
        if (pass && film.handle(pass, from, camera, onScreen)) return;
        if (pass === 'air' && reads.air(from, camera, onScreen)) return;
        if (from === ink.mesh && acts.has('hud')) return;
        return onScreen(from, camera, ...rest);
      }
      if (camera.userData.mirrored) { add(tally.seen, 'mirror'); if (acts.has('mirror')) { count('mirror'); return; } }
      else if (!gunning) reads.before(from, camera);
      return draw(from, camera, ...rest);
    }
    function onScreen(...all) { const was = screen; screen = true; try { return plain.render.apply(renderer, all); } finally { screen = was; } }
    function picture() { gunning = true; try { return plain.picture.call(battle); } finally { gunning = false; lods.drawn(); } }

    Object.assign(renderer, { render, renderBufferDirect: send });
    drawn.begin = begin; battle.picture = picture;
    sorting.look();
    return {
      /** 끌 것을 바꾼다. 바뀐 것만 손댄다. */
      set(ids) {
        const next = union(ids), [clash] = clashes(ids), shade = acts.has('wreckShadow') !== next.acts.has('wreckShadow');
        if (clash) throw new Error('함께 켤 수 없는 스위치 ' + clash.join('와 '));
        for (const name of [...acts]) if (!next.acts.has(name)) { acts.delete(name); doing.stop(name); }
        for (const name of next.acts) if (!acts.has(name)) { acts.add(name); doing.start(name); }
        const units = [...new Set([...hide, ...next.hide])].some(kind => hide.has(kind) !== next.hide.has(kind) && /^(?:enemies|wrecks|escorts|tank|shells|ruins)$/.test(kind));
        hide.clear(); for (const kind of next.hide) hide.add(kind);
        cheap.clear(); for (const kind of next.cheap) cheap.add(kind);
        film.changed();
        for (const each of texts) each.changed();
        reads.changed(); rows.changed();
        // 멈춘 잔해의 그림자는 사본에 한 번만 얹는다(battle/shadow.js). 빼거나 되돌린 뒤에는 처음부터 새로 그린다.
        if (units || shade) renderer.shadowMap.needsUpdate = true;
      },
      /** 셰이더 글을 바꾸는 항목은 켜기 전에 미리 엮는다. 다음 그리기부터 한 번씩 엮는다. */
      ready(ids) { const { acts: wanted } = union(ids); for (const each of texts) each.ready(wanted); },
      /** 앞서 부른 뒤로 센 것. 한 장의 평균이다. */
      counts() {
        const { frames, ...tables } = tally, share = table => Object.fromEntries(Object.entries(table).map(([name, n]) => [name, +(n / Math.max(1, frames)).toFixed(2)]));
        tally = blank();
        return { frames, farOff: doing.farOff(), lod: lods.told(), ...Object.fromEntries(Object.entries(tables).map(([name, table]) => [name, share(table)])) };
      },
      /** 장면을 다시 훑는다. 전투가 자리를 잡은 뒤에 부른다. */
      look: () => sorting.look(),
      /** 이 판에 없는 스위치인가. 끌 종류가 장면에 하나도 없고 멈출 일도 없는 것이다. 까닭을 따로 적은 항목(`none`)은 그 까닭을 준다. */
      missing(id) {
        const { hide: kindsOf = [], acts: own = [], cheap: flat = [], none } = switchOf(id);
        const shown = [...kindsOf, ...flat].some(kind => passing.has(kind) || sorting.present.has(kind));
        return none ?? (!shown && !own.some(name => reads.has(name) ?? lean.has(name) ?? lods.has(name) ?? wrecks.has(name) ?? doing.has(name)));
      },
      get strays() { return Object.fromEntries([...sorting.strays].sort((a, b) => b[1] - a[1]).slice(0, 40)); },
      close() {
        this.set([]);
        film.close(); doing.close(); reads.close(); rows.close();
        for (const object of away) renew(object);
        away.clear();
        drawn.begin = plain.begin; battle.picture = plain.picture;
        Object.assign(renderer, { render: plain.render, renderBufferDirect: plain.send });
        for (const each of texts.toReversed()) each.close();
        for (const material of plains.values()) material.dispose();
        renderer.shadowMap.needsUpdate = true;
      },
    };
  }
  const switches = {
    open() { return live ??= open(); },
    get on() { return Boolean(live); },
    close() { live?.close(); live = undefined; },
  };
  lifetime.defer(switches.close);
  return { switches };
}

// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 그리지 않는 것 말고 멈추는 일. 게임이 이름으로 부르는 함수만 잠깐 바꿔 끼우고 되돌린다. 게임의 코드는 이 파일을 모른다.
import { enemies, enemySharedMuzzleLight } from '../../../../game-mode/src/enemies/assets.js';
import { field } from '../../../../game-mode/src/field/hook.js';
import { muzzleFlashes, shtoraLight } from '../../../../game-mode/src/tank/hull.js';
import { batches, sprites } from '../../battle/scene.js';
import { neverCovers } from '../../world-real/stage-paint.js';
import { openPrecision } from './precision-acts.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:acts');
// 운영판 h5 에는 없는 파일이다. 없으면 그 스위치는 "이 판에는 없음"이 된다.
const farPaint = Object.values(import.meta.glob('../../world-real/far-light.js', { eager: true }))[0]?.farPaint;
const nothing = () => {}, no = () => false;

/** `owner.key` 를 바꿔 끼운다. 없으면 undefined, 있으면 되돌리는 함수를 준다. */
function swap(owner, key, make) {
  if (typeof owner?.[key] !== 'function') return;
  const own = Object.hasOwn(owner, key), plain = owner[key];
  owner[key] = make(plain);
  return () => { if (own) owner[key] = plain; else delete owner[key]; };
}
const together = undo => { const done = undo.filter(Boolean); return done.length ? () => { for (const each of done) each(); } : undefined; };

/** `count(이름, 수)` 는 실제로 멈춘 수를 센다. `acts` 는 지금 멈춘 일의 묶음이다. */
export function openActs({ battle, renderer, navigation, shadows, acts, count }) {
  const undo = new Map(), lights = [...muzzleFlashes.map(flash => flash.light), enemySharedMuzzleLight, shtoraLight].filter(Boolean);
  const precision = openPrecision(renderer, count);
  let cover, covered;

  const made = {
    shadow: () => { shadows(false, () => count('shadow')); return () => shadows(true); },
    /** 전차를 가리는 건물을 찾는 계산과, 화소를 버리는 재질을 함께 뺀다. 값이 거짓이면 지도는 버리는 명령이 없는 쌍둥이 재질로 그린다(cover-split.js). */
    cover() { const { coverCell } = battle.view; battle.view.coverCell = undefined; return () => { battle.view.coverCell = coverCell; }; },
    /** 건카메라의 칸을 접으면 게임이 제 조건으로 그리기를 멈춘다(gun-camera/panel.js 가 칸의 크기를 읽는다). */
    gun() { const cell = document.getElementById('battle-cam'); return cell && styled([[cell, 'display', 'none']]); },
    foeStep: () => together([
      // 적을 옮기고 겨누고 쏘게 하는 한 걸음만 거른다. 폭발이 닿은 적을 찾는 순서는 그대로 돈다.
      swap(enemies, 'forEach', plain => function (each, self) { if (String(each).includes('hpGroup')) { count('foeStep', enemies.reduce((n, enemy) => n + (enemy.alive ? 1 : 0), 0)); return; } plain.call(this, each, self); }),
      swap(field, 'refreshRoads', () => nothing), swap(field, 'gatheringRoads', () => no), swap(field, 'prepareSpawns', () => nothing), swap(field, 'assignAttackers', () => nothing),
    ]),
    escortStep: () => together([
      swap(field.squad, 'step', () => () => count('escortStep', (field.squad?.units ?? []).filter(unit => unit.live).length)), swap(field.escort, 'step', () => nothing), swap(field.escort?.draw, 'sync', () => nothing),
    ]),
    effectSync: () => together([swap(batches, 'sync', () => () => count('effectSync')), swap(sprites, 'sync', () => nothing)]),
    hud,
    precision: precision.start,
    // 아래 넷은 막힌 곳을 가리는 시험에만 쓴다. 화질이 달라지므로 고침으로 넣지 않는다.
    msaa() { const film = globalThis.__battle?.world?.film; if (!film?.picture.samples) return; film.lower('samples'); return () => film.lower('samples', false); },
    halfPicture: () => pictureAt(ratio => ratio / 2),
    plainRatio: () => pictureAt(ratio => Math.min(1, ratio)),
    /** 휴대폰에서 25만 트리스마다 그리기를 끊어 보내는 것(webgl-resources.js 의 shortPasses). 한 장에 부른 수를 센다. */
    flush: () => swap(renderer.getContext(), 'flush', () => () => count('flush')),
    farPaint() { if (!farPaint?.to) return; const { to } = farPaint; farPaint.to = 0; return () => { farPaint.to = to; }; },
  };
  /** 그림의 화소 수만 바꾼다. 창과 시점은 그대로다. */
  function pictureAt(change) {
    const film = globalThis.__battle?.world?.film, ratio = renderer.getPixelRatio(), next = change(ratio);
    if (!film || next === ratio) return;
    const turn = to => { renderer.setPixelRatio(to); film.resize(true); };
    turn(next);
    return () => turn(ratio);
  }
  function styled(rows) {
    const plain = rows.map(([element, key]) => element.style[key]);
    for (const [element, key, value] of rows) element.style[key] = value;
    return () => rows.forEach(([element, key], i) => { element.style[key] = plain[i]; });
  }
  /** 글자와 단추를 감추고, 바뀐 글의 자리를 다시 재고 칠하는 일을 브라우저가 하지 않게 한다. 건카메라의 칸은 자리를 지켜야 그대로 그려진다. */
  function hud() {
    const roots = ['battle-hud', 'touch-ui'].map(id => document.getElementById(id)).filter(Boolean), cell = document.getElementById('battle-cam'), panel = document.getElementById('cheat-panel');
    if (!roots.length) return;
    const rows = roots.flatMap(root => [[root, 'visibility', 'hidden'], ...[...root.children].filter(child => child !== panel && !child.contains(cell)).map(child => [child, 'contentVisibility', 'hidden'])]);
    // 치트 창은 남겨 두어야 다시 켤 수 있다.
    if (panel) rows.push([panel, 'visibility', 'visible']);
    const size = roots.reduce((n, root) => n + root.querySelectorAll('*').length, 0);
    return together([styled(rows), swap(field, 'status', () => () => count('hud', size)), swap(navigation, 'draw', () => nothing)]);
  }

  // 만드는 쪽에서 거르는 이펙트. 한 묶음으로 그리는 것 안에서 하나만 뺄 때 쓴다. 이미 뜬 것은 제 수명이 다해야 사라진다.
  let firing = false;
  const spawns = [
    swap(field, 'puff', plain => function (...all) { const spark = Boolean(all[11]); if (acts.has('sparks') && spark) return count('sparks'); if (acts.has('muzzleSmoke') && firing && !spark) return count('muzzleSmoke'); return plain.apply(this, all); }),
    swap(field, 'flame', plain => function (...all) { if (acts.has('muzzleFire') && firing) return count('muzzleFire'); return plain.apply(this, all); }),
    swap(field, 'muzzle', plain => function (...all) { firing = true; try { return plain.apply(this, all); } finally { firing = false; } }),
    swap(field, 'spit', plain => function (...all) { if (acts.has('spit')) return count('spit'); return plain.apply(this, all); }),
  ];

  return {
    /** 이 판에서 멈출 수 있는 일인가. 화면 처리와 거울, 만드는 쪽은 장면에서 세어 본 뒤에 안다. */
    has: name => name !== 'farPaint' || Boolean(farPaint?.to),
    start(name) { const back = made[name]?.(); if (back) undo.set(name, back); },
    stop(name) { undo.get(name)?.(); undo.delete(name); },
    /** 켜 둔 동안 한 장에 한 번씩 센다. 부르는 함수가 따로 없는 일이다. */
    held() { for (const name of ['msaa', 'halfPicture', 'plainRatio']) if (undo.has(name)) count(name); },
    farOff: () => Boolean(farPaint) && farPaint.to === 0,
    /** 그리기 직전의 불빛을 끈다. 세기는 게임이 걸음마다 새로 적으므로 되돌릴 것이 없다. 등의 수는 그대로라 셰이더를 다시 엮지 않는다. */
    darken() { for (const light of lights) if (light.intensity > 0) { light.intensity = 0; count('lamps'); } },
    /** 옅어지는 건물의 재질이 읽는 값을 찾아 손잡이를 단다. 모든 재질이 한 값을 함께 읽는다(occlusion.js 의 coverOn). 지금 화소를 버리며 그리는 재질이면 참이다. */
    readsCover(material) {
      const box = renderer.properties.get(material).uniforms?.coverOn;
      // 원에 걸친 임포스터는 옅어지는 처리를 늘 꺼 둔다(world-real/stage-paint.js).
      if (!box || box === neverCovers) return false;
      if (box !== cover) {
        uncover();
        cover = box; covered = box.value;
        Object.defineProperty(box, 'value', { configurable: true, enumerable: true, get: () => acts.has('cover') ? false : covered, set(next) { covered = next; } });
      }
      return Boolean(box.value);
    },
    close() { for (const back of undo.values()) back(); undo.clear(); precision.close(); for (const back of spawns.reverse()) back?.(); uncover(); },
  };
  function uncover() { if (cover) Object.defineProperty(cover, 'value', { configurable: true, enumerable: true, writable: true, value: covered }); cover = undefined; }
}

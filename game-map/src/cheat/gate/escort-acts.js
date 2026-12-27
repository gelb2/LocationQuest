// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 호위전차의 거리 단계와 그림 한 장(cards.js)을 켜고 끈다. 게임은 네 대를 한 도형으로 묶어 그리고, 가까운 것에만 궤도판을 더 그린다. 부포, 부포 자리의 빛, 그림자는 게임이 그리던 대로 둔다.
import * as T from 'three';
import { escortMoves } from '../../../../game-mode/src/escort/mesh.js';
import { screenHeight } from '../../../../game-mode/src/landscape.js';
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';
import { camera } from '../../battle/scene.js';
import { drawRules } from '../../shared/draw-rules.js';
import { unitLevel } from '../../world-real/lod.js';
import { small } from './cards.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:escort-acts');
/** 단계를 고르는 화소에 곱하는 값. `long` 은 게임이 단계를 고를 때 쓰는 호위전차의 길이다(battle/escort-draw.js). */
const shares = { escortLowest: 0, escortHalf: .5, escortCard: 1 }, names = Object.keys(shares), long = 8, { edges } = drawRules({ battle: true }).escort;
/** 따로 도는 두 조각과, 그 조각의 좌표에서 형상을 담는 공(m). 격파되면 포탑은 떨어져 나간다. */
const pieces = [{ frame: 'chassis', centre: new T.Vector3(0, 1.36, .09), reach: 4.8 }, { frame: 'turretYaw', centre: new T.Vector3(.1, 2.1, 2), reach: 6.5 }];
/** 부서진 기체를 검게 칠하는 값. 게임의 셰이더와 같다. */
const soot = dark => 1 - .87 * dark;

export function openEscortActs({ acts, count, cards }) {
  const { draw, tanks } = globalThis.__battle?.escort ?? {}, plain = draw?.sync, part = name => draw.meshes.find(mesh => mesh.name === 'Escort ' + name);
  const painted = draw && ['body', 'bands', 'lens'].map(part), shoes = draw && part('shoes');
  /** 게임이 고르던 단계. 끄면 이 단계에서 이어 간다. */
  const levels = tanks?.map(() => 2), was = new Set();
  let last, now, taken, told = 0;
  const pixels = ({ root }, scale) => scale * long / Math.max(1, camera.position.distanceTo(root.position));
  /** 보이는 기체를 가까운 것부터. 게임이 앞줄부터 채우는 차례와 같다. */
  const near = () => tanks.filter(({ root }) => root.visible).map(tank => ({ tank, away: camera.position.distanceTo(tank.root.position) })).sort((a, b) => a.away - b.away).map(({ tank }) => tank);
  const args = () => last ?? [tankRoot.position, camera.position, screenHeight() * camera.projectionMatrix.elements[5] * .5];
  /** 지금 그리는 궤도판의 수에서 가까운 단계인 기체를 읽는다. */
  function learn() {
    const plates = shoes.visible ? shoes.geometry.instanceCount / tanks[0].shoes.length : 0, close = near().slice(0, plates);
    tanks.forEach((tank, i) => { levels[i] = close.includes(tank) ? 0 : 1; });
  }
  /** 기체마다 `levels` 의 단계로 맞춘 뒤 지금 거리로 다시 고르게 한다. 멈춘 전투에는 이 부름이 오지 않아 여기서 부른다. */
  function settle() {
    const [origin, eye, scale] = args();
    plain.call(draw, origin, { distanceTo: position => levels[tanks.findIndex(({ root }) => root.position === position)] === 0 ? 0 : scale * long * 2 / (edges[0].px + edges[1].px) }, scale);
    plain.call(draw, origin, eye, scale);
  }
  function sync(origin, eye, scale) {
    last = [origin, eye, scale];
    if (!now) return plain.call(draw, origin, eye, scale);
    tanks.forEach((tank, i) => { if (tank.root.visible) levels[i] = unitLevel(levels[i], pixels(tank, scale)); });
    plain.call(draw, origin, eye, scale * shares[now]);
  }
  /** 한 조각만 자세표에 남긴다. 나머지 무리의 행렬은 0이라 면이 생기지 않는다. */
  function stand({ frame, centre, reach }) {
    const tank = tanks.find(({ soot: dark }) => !dark) ?? tanks[0], moves = escortMoves.map(name => tank[name]), shown = tanks.map(({ root }) => root.visible), { soot: dark } = tank;
    tank.root.updateWorldMatrix(true, true);
    const kept = moves.map(({ matrixWorld, matrixWorldAutoUpdate }) => ({ at: matrixWorld.clone(), auto: matrixWorldAutoUpdate })), inverse = tank[frame].matrixWorld.clone().invert();
    const inside = object => { for (let at = object; at; at = at.parent) if (at === tank.turretYaw) return true; return false; };
    // 떨어져 나간 포탑은 차체 밑에 없어도 제 좌표에서 찍힌다.
    moves.forEach((object, i) => { object.matrixWorldAutoUpdate = false; if (inside(object) === (frame === 'turretYaw')) object.matrixWorld.multiplyMatrices(inverse, kept[i].at); else object.matrixWorld.set(...Array(16).fill(0)); });
    for (const each of tanks) each.root.visible = each === tank;
    tank.soot = 0;
    plain.call(draw, new T.Vector3(), camera.position, 0);
    const meshes = painted.map(({ geometry, material, receiveShadow }) => { const mesh = new T.Mesh(geometry, material); mesh.receiveShadow = receiveShadow; mesh.boundingSphere = new T.Sphere(centre, reach); mesh.layers.mask = camera.layers.mask; return mesh; });
    return { meshes, centre, reach, free() {
      moves.forEach((object, i) => { object.matrixWorldAutoUpdate = kept[i].auto; object.matrixWorld.copy(kept[i].at); });
      tanks.forEach(({ root }, i) => { root.visible = shown[i]; }); tank.soot = dark;
    } };
  }
  function shoot() {
    if (taken) return;
    if (!now) learn();
    taken = cards.shoot('escortCard', pieces.map(piece => ({ stand: () => stand(piece) })));
    settle();
  }
  if (draw) draw.sync = sync;
  return {
    has: name => Object.hasOwn(shares, name) ? Boolean(draw) : undefined,
    ready(wanted) { if (draw && wanted.has('escortCard')) shoot(); },
    changed() {
      const next = names.find(name => acts.has(name));
      if (!draw || next === now) return;
      if (next === 'escortCard') shoot();
      if (!now) learn();
      now = next; was.clear();
      settle();
      if (now) sync(...args());
    },
    /** 그릴 목록을 만든 뒤 부른다. 줄은 가까운 것부터라 먼 것은 그리는 수를 줄여 뺀다. */
    frame(list) {
      if (!now) return;
      const order = near(), [, , scale] = args();
      if (now !== 'escortCard') { const less = tanks.filter(({ root }, i) => root.visible && levels[i] === 0).length - (shoes.visible ? shoes.geometry.instanceCount / tanks[0].shoes.length : 0); if (less > 0) count(now, less); return; }
      let keep = order.length;
      while (keep && small(was.has(order[keep - 1]), pixels(order[keep - 1], scale))) keep--;
      was.clear(); cards.begin(now);
      for (const tank of order.slice(keep)) {
        was.add(tank); told++;
        for (const [i, { frame }] of pieces.entries()) if (tank[frame].visible) cards.put(now, taken[i], tank[frame].matrixWorld, soot(tank.soot ?? 0));
      }
      for (const mesh of painted) mesh.geometry.instanceCount = keep;
      if (!keep) for (const mesh of painted) { const at = list.indexOf(mesh); if (at >= 0) list.splice(at, 1); }
      if (order.length > keep) count(now, order.length - keep);
      cards.push(now, list);
    },
    /** 앞서 부른 뒤로 그림으로 바꾼 수의 합. */
    told() { const sum = told; told = 0; return sum; },
    close() { if (!draw) return; if (now) { now = undefined; settle(); } draw.sync = plain; },
  };
}

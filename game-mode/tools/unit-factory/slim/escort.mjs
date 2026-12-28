// 정본: [호위전차](../../../../design/BATTLE-CANON.md#호위전차) · 안내: [줄인 모형](../../../README.md#줄인-모형)
// 호위전차와 부포 네 종, 강하 컨테이너의 단계마다 그릴 삼각형을 골라 game-map/src/battle/escort-slim.json 에 적는다. 이들의 모형은 코드가 만들므로 게임을 불러 합친 도형을 읽는다. 줄이는 법과 허용치는 적과 같다(carve.mjs).
// 쓰기: node game-mode/tools/unit-factory/slim/escort.mjs [단계 …] [이름 …]. 이름은 body, agl, kashtan, cram, hmg, pod, door 다. 적지 않으면 모두 굽는다. 모형을 고치면 다시 굽는다.
import { readFileSync, writeFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { mode } from '../../../../game-map/src/battle-unit-stock.fixture.mjs';
import { drawRules } from '../../../../game-map/src/shared/draw-rules.js';
import { carve, closest, joined } from './carve.mjs';
import { axesOf, framesOf, under, wayOf } from './soup.mjs';

const store = new URL('../../../../game-map/src/battle/escort-slim.json', import.meta.url), battle = path => import('../../../../game-map/src/battle/' + path);
const [{ fusedMaterial }, { podLong, podParts, tankLong, tankParts }, { slimmed }] = await Promise.all(['merge.js', 'escort-parts.js', 'escort-slim.js'].map(battle));
const [{ buildEscortTankMesh, escortMoves }, { createMolotDrop }, { escortPosts }, { appliqueMat, armorMat, pbr }] = await Promise.all(['escort/mesh.js', 'escort/molot.js', 'escort/landing.js', 'tank/materials.js'].map(mode));
const { escort, container } = drawRules({ battle: true }), moduleBones = 4, degree = Math.PI / 180;

const tanks = escortPosts.map(({ slot }) => buildEscortTankMesh(slot)), { pods } = createMolotDrop({ tanks, center: new Vector3(), ground: {}, random: () => .5 });
export const fused = fusedMaterial('escort', pbr);
const tank = tankParts({ tanks, fused, moduleRow: tanks.length * escortMoves.length, moduleBones, slims: {} }), pod = podParts({ pods, fused, slims: {} });
/** 전차의 칠. 같은 칠끼리는 작은 덩이를 조금 더 뺀다. */
const paints = [armorMat, appliqueMat].map(material => fused.maps.lines.get(material));

/** 합친 도형들을 삼각형의 목록으로 편다. `names` 는 도형마다의 무리다. 묶음은 무리, 재질 표의 줄, 바퀴 축으로 나누고, 부품은 자리가 이어진 덩이다. `bins` 를 주면 거기에 이어 적는다. */
export function soupOf(shapes, names, bins = []) {
  const all = shapes.map(shape => shape.index ? shape.toNonIndexed() : shape), n = all.reduce((sum, { attributes }) => sum + attributes.position.count / 3, 0);
  const pos = new Float64Array(n * 9), nor = new Float64Array(n * 9), bin = new Int32Array(n), root = Int32Array.from({ length: n }, (_, t) => t), spots = new Map();
  const top = t => { while (root[t] !== t) t = root[t] = root[root[t]]; return t; };
  let at = 0;
  for (const [i, { attributes: { position, normal, part } }] of all.entries()) {
    pos.set(position.array, at * 9); nor.set(normal.array, at * 9);
    for (let t = 0; t < position.count / 3; t++) {
      const [line, y, z, k] = part ? part.array.subarray(t * 12, t * 12 + 4) : ['band', 0, 0, 0], mat = part ? paints.includes(line) ? 'paint' + line : 'line' + line : line, key = [names[i], mat, k ? [y.toFixed(3), z.toFixed(3), Math.sign(k)] : ''].join('|');
      let own = bins.findIndex(each => each.key === key);
      if (own < 0) own = bins.push({ key, frame: names[i], mat, wheel: k ? { y, z, r: 1 / Math.abs(k) } : undefined }) - 1;
      bin[at + t] = own;
      for (let c = 0; c < 3; c++) { const spot = i + ' ' + [0, 1, 2].map(j => Math.round(position.array[(t * 3 + c) * 3 + j] * 5e3)); if (spots.has(spot)) root[top(at + t)] = top(spots.get(spot)); else spots.set(spot, at + t); }
    }
    at += position.count / 3;
  }
  return { n, pos, nor, bin, of: Int32Array.from(root, (_, t) => top(t)), bins };
}
/** 무리마다 [어버이의 이름, 그 안의 자리]. `list` 는 [이름, 물체]이고 어버이가 앞에 온다. */
function rigOf(list) {
  const frames = {};
  list[0][1].updateWorldMatrix(true, true);
  for (const [name, object] of list) {
    if (object !== list[0][1] && [object.rotation.x, object.rotation.y, object.rotation.z].some(turn => Math.abs(turn) > 1e-6)) throw new Error(name + ' 의 처음 자세가 돌아 있습니다');
    let up = object.parent; while (up && !list.some(([, each]) => each === up)) up = up.parent;
    const parent = object === list[0][1] ? null : list.find(([, each]) => each === up)[0];
    frames[name] = { parent, at: parent ? up.worldToLocal(object.getWorldPosition(new Vector3())).toArray() : [0, 0, 0] };
  }
  return frames;
}
const spin = random => random() * Math.PI * 2, tilt = pitch => Math.asin(Math.max(-1, Math.min(1, pitch)));
/** 줄일 덩이마다 { 도형들, 도형마다의 무리, 무리의 뼈대, 처음 1m의 크기, 자세, 견주는 방향 }. */
export const pieces = {
  body() {
    const list = escortMoves.map(name => [name, tanks[0][name]]), frames = rigOf(list), { gunPitch, mgBarrelGrp } = frames;
    // 지붕의 기관총은 높이 0.43m의 축에서 든다.
    frames.lift = { parent: mgBarrelGrp.parent, at: [0, .43, 0] }; mgBarrelGrp.parent = 'lift'; mgBarrelGrp.at = [0, -.43, 0];
    if (!gunPitch) throw new Error('주포의 무리가 없습니다');
    const whole = [[16, [1, 22]], [12, [45, 68]], [1, [88]]], turned = { turretYaw: ['y', 1.1], gunPitch: ['x', -.15], auxMgHead: ['y', .9], lift: ['x', -.5], radarRig: ['y', .7], ejHatchPivot: ['x', 1.2] };
    return {
      shapes: tank.body.parts.map(({ levels }) => levels[0]), names: tank.body.parts.map(({ bone }) => escortMoves[bone]), frames, long: tankLong, rule: escort, fixed: tank.bandShape,
      turn: random => ({ turretYaw: ['y', random() < .35 ? 0 : spin(random)], gunPitch: ['x', .1 - random() * .6], auxMgHead: ['y', spin(random)], lift: ['x', .18 - random() * 1.5], radarRig: ['y', spin(random)], ejHatchPivot: ['x', random() < .7 ? 0 : random() * 1.75] }),
      // 부서지면 포탑이 날아가 차체와 포탑이 따로 보인다.
      apart: 'turretYaw', views: [[whole], [[[8, [4, 40]]], turned, .11], [[[8, [4, 35, 70]]], undefined, 0, 'hull'], [[[8, [0, 40, -40, 75, -75]]], undefined, 0, 'turret']], eye: random => tilt(random() * 1.06 - .06),
    };
  },
  ...Object.fromEntries(tank.mounts.map((mount, i) => [mount[0].userData.id, () => {
    const { head, spinPart } = mount[0].userData, nameOf = object => object === mount[0] ? 'base' : object === head ? 'head' : object === spinPart ? 'spin' : 'barrel' + mount.indexOf(object), { parts } = tank.guns[i];
    return {
      // 부포는 0.78배로 얹는다.
      shapes: parts.map(({ levels }) => levels[0]), names: parts.map(({ bone }) => nameOf(mount[bone % moduleBones])), frames: rigOf(mount.map(each => [nameOf(each), each])), long: tankLong, rule: escort, size: mount[0].getWorldScale(new Vector3()).x,
      turn: random => ({ head: ['y', spin(random)], spin: ['z', spin(random)] }),
      views: [[[[14, [2, 25]], [10, [50, 70, -15]], [1, [88]]]], [[[8, [5, 40]]], { head: ['y', 1.1], spin: ['z', .4] }]], eye: random => tilt(random() * 1.3 - .3),
    };
  }])),
  // 컨테이너는 하늘에서 내려오고 문은 떨어져 나가므로 따로 떼어 모든 방향에서 본다.
  ...Object.fromEntries([['pod', pod.hull], ['door', pod.door]].map(([name, { parts }]) => [name, () => ({
    shapes: parts.map(({ levels }) => levels[0]), names: parts.map(() => name), frames: { [name]: { parent: null, at: [0, 0, 0] } }, long: podLong, rule: container,
    turn: () => ({}), views: [[[[14, [2, 28, -28]], [10, [58, -58]], [1, [88, -88]]]]], eye: random => tilt(random() * 2 - 1),
  })])),
};

/** 이 단계가 가장 크게 그려질 때 덩이의 1m가 차지하는 화소. */
export const scaleOf = ({ long, rule, size = 1 }, tier) => (tier ? rule.edges[tier - 1].px / long : closest) * size;
/** 한 덩이의 한 단계를 굽는다. */
export function slimEscort(name, tier) {
  const piece = pieces[name](), { shapes, names, frames, fixed: cover, turn, apart, views, eye } = piece, yard = { frames }, scale = scaleOf(piece, tier);
  const soup = soupOf(shapes, names), { bins } = soup, fixed = cover && soupOf([cover], ['chassis'], bins), among = own => fixed ? joined(own, fixed) : own;
  const hides = part => frame => part === 'hull' && under(yard, frame, apart) || part === 'turret' && !under(yard, frame, apart);
  const pose = random => {
    const pick = apart ? random() : 0, part = pick < .6 ? undefined : pick < .8 ? 'hull' : 'turret', pitch = part === 'turret' ? tilt(random() * 2 - 1) : eye(random);
    return { frames: framesOf(yard, turn(random)), roll: random() * 3, hidden: hides(part), eye: wayOf(spin(random), pitch) };
  };
  const stands = shift => views.flatMap(([rings, turned, roll = 0, part]) => rings.flatMap(([count, pitches]) => pitches.flatMap(pitch => Array.from({ length: count }, (_, i) => ({ axes: axesOf(wayOf(((i + shift) / count * 360 + pitch * 1.7) * degree, (pitch + (Math.abs(pitch) > 80 ? 0 : shift * 9)) * degree)), frames: framesOf(yard, turned), roll, hidden: hides(part) })))));
  // 네 대뿐이고 늘 가까이 있어, 먼 단계도 윤곽을 1화소까지만 어긋나게 둔다.
  return carve({ way: 0, scale, goal: among(soup), soup, pose, stands: stands(0), checks: stands(.5), fixed, read: text => among(soupOf(slimmed(shapes, text), names, bins)) });
}

if (import.meta.url === new URL(process.argv[1], 'file:').href) {
  const given = process.argv.slice(2), tiers = given.filter(each => /^[012]$/.test(each)).map(Number), named = given.filter(each => pieces[each]);
  for (const tier of tiers.length ? tiers : [2, 1, 0]) for (const name of named.length ? named : Object.keys(pieces)) {
    const began = Date.now(), { text, ...found } = slimEscort(name, tier), all = JSON.parse(readFileSync(store));
    (all[name] ??= ['', '', ''])[tier] = text;
    writeFileSync(store, JSON.stringify(all, null, 1) + '\n');
    console.log(JSON.stringify({ name, tier, ...found, seconds: Math.round((Date.now() - began) / 1000) }));
  }
  process.exit(0);
}

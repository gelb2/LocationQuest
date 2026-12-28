// 정본: [유닛의 그림자](../../../../design/BATTLE-CANON.md#유닛의-그림자) · 안내: [그림자 도형](../../../README.md#그림자-도형)
// 기종마다 그림자만 드리우는 도형 둘(가까운 그림자, 먼 그림자)을 지어 src/enemies/shades.json 에 적는다.
// 쓰기: node game-mode/tools/unit-factory/shades/make.mjs [기종 …]. 기종을 적지 않으면 모두 짓는다. 모형을 고친 기종은 다시 짓는다.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { raise } from '../../../src/enemies/factory/skeletons.js';
import { shades } from '../../../../game-map/src/shared/draw-rules.js';
import { shrink } from './shrink.mjs';

const units = new URL('../../../src/enemies/units/', import.meta.url), store = new URL('../../../src/enemies/shades.json', import.meta.url);
/** 게임이 따로 움직이는 무리(battle/units.js). 나머지 무리는 저를 단 무리에 굳힌다. */
const moves = name => /^(root|body|turret|gun|chin|rotor|rotorUpper|tail|bomb\d+|leadingEdge\d+)$/.test(name);
const matrix = (yard, name, turn) => {
  const { at } = yard.frames[name];
  return new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn?.(name) ?? [0, 0, 0])), new Vector3(1, 1, 1));
};

/** 그림자를 드리우는 세모의 목록 [x, y, z, 무리] 셋. `bones` 는 움직이는 무리의 이름이다. */
export function castOf(yard, bones) {
  const out = [], v = new Vector3();
  function put(geometry, frame) {
    const way = new Matrix4(), flat = geometry.index ? geometry.toNonIndexed() : geometry, { position } = flat.attributes;
    while (!moves(frame)) { way.premultiply(matrix(yard, frame)); frame = yard.frames[frame].parent; }
    const bone = bones.indexOf(frame);
    for (let i = 0; i < position.count; i += 3) out.push([0, 1, 2].map(k => [...v.fromBufferAttribute(position, i + k).applyMatrix4(way), bone]));
  }
  for (const part of yard.parts) if (part.cast && !part.ink) put(part.geo, part.frame);
  for (const band of yard.bands ?? []) put(band, 'root');
  return out;
}
/** 견주는 해의 방향 여덟. */
export const suns = [[25, 20], [25, 110], [45, 65], [45, 155], [45, 245], [45, 335], [65, 200], [88, 0]].map(([height, side]) => {
  const h = height * Math.PI / 180, a = side * Math.PI / 180;
  return [-Math.cos(h) * Math.sin(a), -Math.sin(h), -Math.cos(h) * Math.cos(a)];
});
/** 행렬의 위 세 줄. */
export const rowsOf = ({ elements: e }) => [e[0], e[4], e[8], e[12], e[1], e[5], e[9], e[13], e[2], e[6], e[10], e[14]];
/** 견주는 자세 둘과 해의 방향. 둘째 자세는 포탑과 로터를 돌려, 처음 자세에서 가려 있던 면도 남긴다. */
export function viewsOf(yard, bones) {
  const turned = name => name === 'turret' ? [0, 1.1, 0] : name.startsWith('rotor') ? [0, .5, 0] : name === 'tail' ? [.5, 0, 0] : [0, 0, 0];
  const poses = [undefined, turned].map(turn => bones.map(name => {
    const way = new Matrix4();
    for (let at = name; at; at = yard.frames[at].parent) way.premultiply(matrix(yard, at, turn));
    return rowsOf(way);
  }));
  return suns.flatMap(sun => poses.map(pose => [pose, sun]));
}
/** 꼭짓점은 1cm 정수로 적는다: { at: [x, y, z, 무리, …], tri: [번호 셋, …] }. */
export function pack(shape) {
  const at = [], seen = new Map(), tri = [];
  for (const face of shape) for (const [x, y, z, bone] of face) {
    const spot = [x, y, z].map(value => Math.round(value * 100)), key = [...spot, bone].join();
    if (!seen.has(key)) { seen.set(key, seen.size); at.push(...spot, bone); }
    tri.push(seen.get(key));
  }
  return { at, tri };
}
/** 적어 둔 도형을 세모의 목록으로 되돌린다. */
export const unpack = ({ at, tri }) => Array.from({ length: tri.length / 3 }, (_, i) => [0, 1, 2].map(k => {
  const v = tri[i * 3 + k] * 4;
  return [at[v] / 100, at[v + 1] / 100, at[v + 2] / 100, at[v + 3]];
}));

export function shadeOf(spec) {
  const [full, coarse] = [1, 2].map(tier => raise(spec.kind, spec, tier)), all = Object.keys(full.frames).filter(moves);
  const used = new Set(castOf(full, all).map(face => face[0][3])), bones = all.filter((_, k) => used.has(k));
  const target = castOf(full, bones), views = viewsOf(full, bones), bomb = face => bones[face[0][3]].startsWith('bomb'), kept = faces => faces.filter(face => !bomb(face));
  // 날개 밑 미사일은 먼 모형에 없어 중간 모형에서 옮긴다. 쏘면 사라지는 무리이고, 먼 그림자의 한 칸보다 가늘어 먼 도형에는 넣지 않는다.
  const near = shrink([...kept(castOf(coarse, bones)), ...target.filter(bomb)], shades.nearMade, views, { target }), far = shrink(kept(near.shape), shades.far, views, { target: kept(target) });
  return { bones, near: pack(near.shape), far: pack(far.shape), share: [near.share, far.share] };
}
/** 이름마다 한 줄로 적는다. */
export const save = (store, kept) => writeFileSync(store, '{\n' + Object.keys(kept).sort().map(name => JSON.stringify(name) + ': ' + JSON.stringify(kept[name])).join(',\n') + '\n}\n');
export const line = ({ tri }, off) => `${tri.length / 3}개(다른 칸 ${(off * 100).toFixed(1)}%)`;
export const load = id => JSON.parse(readFileSync(new URL(id + '.json', units)));
export const every = () => readdirSync(units).filter(name => name.endsWith('.json')).map(name => name.slice(0, -5));

if (process.argv[1]?.endsWith('shades/make.mjs')) {
  const asked = process.argv.slice(2);
  for (const id of asked.length ? asked : every()) {
    const began = Date.now(), { share, ...made } = shadeOf(load(id));
    // 기종마다 읽고 다시 적어, 여러 기종을 나눠 돌려도 서로 지우지 않는다.
    const kept = existsSync(store) ? JSON.parse(readFileSync(store)) : {};
    kept[id] = made;
    save(store, kept);
    console.log(id, '가까운 그림자', line(made.near, share[0]), '먼 그림자', line(made.far, share[1]), Math.round((Date.now() - began) / 1000) + '초');
  }
}

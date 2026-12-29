// 원본: references/Gemini/argos_as_03_standalone_unit_design_reference.html 의 buildArgosAS03. 가상의 무인기이고 게임에서만 쓰는 모양이다.
// 치수와 좌표, 면의 수를 원본 그대로 적는다. 앞은 -z 이고, 게임의 축과 크기로는 as03-model.js 가 한 번에 옮긴다.
// 전시용 장면, 조준선, 총구 불꽃, 날아가는 탄은 옮기지 않았다.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeBeveledBox, makeStrut, normalizeWorldUVs } from '../../../game-mode/src/tank/materials.js';
import { loft, section } from './as03-geometry-forms.js';
import { lettered, striped } from './as03-geometry-marks.js';
import { as03Side } from './as03-geometry-sides.js';

const { PI, cos, sin } = Math, TAU = PI * 2;
/** 동체 단면의 [z, 반너비, 아래, 위]. */
const rows = [
  [-7.4, .03, -.06, .02], [-6.7, .20, -.24, .14], [-5.6, .42, -.42, .32], [-4.3, .62, -.54, .48], [-3.0, .80, -.60, .60],
  [-1.4, .98, -.62, .70], [.2, 1.16, -.64, .72], [1.8, 1.26, -.62, .66], [3.0, 1.20, -.56, .52], [3.7, 1.08, -.46, .40],
];
/** 붉은 눈의 반지름과, 눈의 좌표에서 빛무리가 서는 자리와 너비. */
const eye = .225;
export const halo = { z: -eye * .72, wide: eye * 5.2 };
/** 배기 불꽃이 시작하는 자리(z)와, 다른 세션이 효과를 놓을 자리. 원본의 좌표다. */
export const flameAt = 4.30, mounts = { gun: [0, -.44, -5.25], leftPod: [-2.45, -.70, -.2], rightPod: [2.45, -.70, -.2] };

/** 부품을 `root` 에 놓는 함수들. */
function placer(root) {
  const put = (mesh, at, turn) => { if (at) mesh.position.set(...at); if (turn) mesh.rotation.set(...turn); root.add(mesh); return mesh; };
  return {
    put,
    /** `cut` 은 [모서리 깎기, 깎는 단, 무늬 한 장의 폭]이다. */
    box: ([w, h, d], paint, [bevel, steps, tile], at, turn) => put(makeBeveledBox(w, h, d, paint, bevel, steps, tile), at, turn),
    plain: (size, paint, at, turn) => put(new T.Mesh(new T.BoxGeometry(...size), paint), at, turn),
    tube: (top, bottom, long, around, paint, at, turn = [PI / 2, 0, 0]) => put(new T.Mesh(new T.CylinderGeometry(top, bottom, long, around), paint), at, turn),
    ball: (r, around, rise, paint, at, grown = [1, 1, 1], tile) => { const mesh = put(new T.Mesh(new T.SphereGeometry(r, around, rise), paint), at); mesh.scale.set(...grown); if (tile) normalizeWorldUVs(mesh.geometry, tile); return mesh; },
    ring: (r, thick, around, along, paint, at, turn) => put(new T.Mesh(new T.TorusGeometry(r, thick, around, along), paint), at, turn),
    strut: (from, to, r, paint) => put(makeStrut(new T.Vector3(...from), new T.Vector3(...to), r, paint)),
    /** `mark` 는 원본에서 기체 이름이 비치는 큰 판이다. */
    plate: (geometry, paint, mark = false) => { put(new T.Mesh(geometry, paint)).userData.mark = mark; },
  };
}
/** 가운데 선의 동체, 등, 배. */
function fuselage({ amber, applique, armor, black, dark, gun, hydraulic, truss }, { ball, box, plain, plate, strut, tube }) {
  const rings = rows.map(row => section(row));
  plate(loft(rings.slice(0, 3), 2.2), dark);
  plate(loft(rings.slice(2), 3.2), armor);
  tube(.42, .48, .34, 12, applique, [0, -.04, -5.55]);
  strut([0, -.02, -7.38], [0, -.02, -7.95], .028, hydraulic);

  ball(.5, 14, 10, armor, [0, .60, 1], [.86, .74, 4.4], 3);
  box([.76, .16, 1.55], applique, [.035, 2, 2.4], [0, .94, .15]);
  box([.66, .14, 1.35], applique, [.03, 2, 2.4], [0, .87, 1.75], [-.09, 0, 0]);
  for (const x of [-.24, .24]) {
    box([.22, .08, .72], dark, [.015, 1, 1.8], [x, .92, 1.65], [-.09, 0, 0]);
    plain([.14, .03, .56], amber, [x, .955, 1.65], [-.09, 0, 0]);
  }
  for (const x of [-.44, .44]) tube(.022, .022, 2.3, 8, truss, [x, .86, .95]);
  plain([.11, .11, .92], black, [-.50, .22, -4.6]);
  for (let i = 0; i < 6; i++) tube(.009, .009, .09, 6, hydraulic, [-.508 + cos(i * TAU / 6) * .022, .22 + sin(i * TAU / 6) * .022, -5.06]);
  box([.04, .36, .46], dark, [.01, 1, 1.5], [-.26, 1.06, 2.1]);
  box([.28, .30, 1.10], applique, [.04, 2, 2], [-.68, -.04, -3.35]);

  box([.62, .28, 3.25], dark, [.05, 2, 2.4], [0, -.76, .15]);
  tube(.24, .24, 1.85, 14, armor, [0, -.92, -.35]);
  for (const z of [-.95, .15]) box([.56, .08, .14], applique, [.015, 1, 1.8], [0, -1.14, z]);
  tube(.14, .17, 1.05, 12, dark, [0, -.44, -3.87]);
  for (let b = 0; b < 6; b++) tube(.020, .020, 1.35, 6, gun, [cos(b / 6 * TAU) * .068, -.44 + sin(b / 6 * TAU) * .068, -4.57]);
  tube(.102, .102, .09, 12, armor, [0, -.44, -5.07]);
}
/** 사람이 타지 않는 덮개와 그 앞의 큰 붉은 눈. */
function canopy({ applique, armor, dark, gun, hydraulic, lens, truss }, { ball, box, put, ring, strut, tube }) {
  ball(.5, 16, 12, applique, [0, .56, -2.1], [1, .94, 3.28], 2.2);
  box([.36, .14, 1.95], dark, [.028, 2, 2], [0, .99, -1.65]);
  for (const s of [-1, 1]) {
    box([.15, .15, 3.05], armor, [.025, 2, 2], [s * .51, .50, -2.1]);
    tube(.018, .018, 1.45, 8, truss, [s * .54, .68, -1.95]);
    for (const z of [-1.55, -2.42]) strut([s * .48, .52, z], [0, 1.03, z + .08], .036, dark);
  }
  tube(.285, .38, .62, 24, armor, [0, .74, -3.14], [PI / 2 - .10, 0, 0]);
  ring(.285, .028, 10, 28, gun, [0, .75, -3.37], [.10, 0, 0]);
  for (let i = 0; i < 8; i++) tube(.013, .013, .032, 6, hydraulic, [cos(i / 8 * TAU) * .285, .75 + sin(i / 8 * TAU) * .285, -3.39]);

  const socket = put(new T.Group(), [0, .75, -3.40], [-.08, 0, 0]), own = placer(socket), r = eye;
  own.tube(r * 1.12, r * 1.22, r * .95, 22, dark);
  own.ring(r * 1.08, r * .14, 8, 22, gun, [0, 0, -r * .44]);
  own.ball(r, 18, 12, lens, [0, 0, -r * .30], [1, 1, .30]);
  own.ring(r * .64, r * .055, 6, 18, dark, [0, 0, -r * .56]);
  for (const turn of [0, PI / 2]) own.tube(r * .045, r * .045, r * 2.05, 6, dark, [0, 0, -r * .56], [0, 0, turn]);
}
/** 원본과 정점까지 같은 부품들. `paints` 는 as03-appearance.js 의 재질이다. */
export function as03Parts(paints) {
  const root = new T.Group(), put = placer(root);
  fuselage(paints, put);
  canopy(paints, put);
  for (const s of [-1, 1]) as03Side(s, paints, put);
  return root;
}
/** 부품에 표식을 입힌다. 줄무늬는 두 색의 면으로 가르고, 장갑 그림의 전차 글자를 지운다. 큰 판에 놓을 'AS-03' 글자는 따로 모아 준다. */
export function as03Marks(root, paints) {
  const letters = new T.Group(), meshes = [];
  root.traverse(object => { if (object.isMesh) meshes.push(object); });
  for (const mesh of meshes) {
    if (mesh.material === paints.caution) {
      const [bright, black] = striped(mesh.geometry), dark = new T.Mesh(black, paints.cautionDark);
      mesh.geometry = bright;
      dark.position.copy(mesh.position);
      root.add(dark);
    } else if (mesh.material.map && mesh.material !== paints.lens) {
      const made = lettered(mesh.geometry);
      mesh.geometry = made.clean;
      if (mesh.userData.mark && made.letters) letters.add(new T.Mesh(made.letters, mesh.material === paints.armor ? paints.armorMark : paints.appliqueMark));
    }
  }
  return letters;
}
/** 배기구 두 갈래의 자리와 바깥·속 불꽃 원뿔 치수·색·밝기. 원본 좌표다. */
export const flameBranches = [-.58, .58];
export const flameOffsetY = -.05;
export const flameLayers = [
  { radius: .34, long: 2.5, hue: 0xff7d1a, share: .65, around: 12 },
  { radius: .34 * .52, long: 2.5 * .62, hue: 0xfff6d4, share: .88, around: 10 },
];
/** 배기구 둘의 바깥 불꽃과 속불꽃을 이은 도형. 불꽃이 시작하는 자리가 0 이다. 더하는 빛이라 투명도를 색에 곱해 정점에 적는다. */
export function as03Flame() {
  const cones = flameBranches.flatMap(x => flameLayers.map(({ radius, long, hue, share, around }) => {
    const cone = new T.ConeGeometry(radius, long, around, 1, true).rotateX(PI / 2).translate(x, flameOffsetY, long / 2), color = [hue >> 16, hue >> 8 & 255, hue & 255].map(value => value / 255 * share);
    return cone.setAttribute('color', new T.Float32BufferAttribute(Array(cone.attributes.position.count).fill(color).flat(), 3));
  }));
  return mergeGeometries(cones);
}

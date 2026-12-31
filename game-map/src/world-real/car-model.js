import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { box } from './detail-range/boxes.js';

// Each row is one cross-section from tail to nose: x, sill, belt line, top, half width at the belt, half width on top.
const shapes = {
  sedan: { rows: [[-2.26, .46, .80, .84, .74, .60], [-2.14, .32, .93, .97, .86, .70], [-1.56, .28, .98, 1.02, .89, .74], [-.92, .28, .98, 1.40, .90, .60], [0, .28, .97, 1.46, .90, .63],
    [.50, .28, .96, 1.42, .90, .61], [1.28, .28, .95, 1.00, .89, .76], [1.98, .32, .84, .88, .85, .66], [2.24, .44, .66, .70, .72, .52]], wheels: [-1.38, 1.40] },
  suv: { rows: [[-2.24, .56, 1.02, 1.10, .82, .70], [-2.16, .36, 1.06, 1.46, .90, .70], [-1.88, .34, 1.08, 1.66, .93, .70], [-.4, .34, 1.07, 1.71, .94, .71], [.42, .34, 1.06, 1.66, .94, .69],
    [1.12, .34, 1.05, 1.12, .93, .80], [1.96, .38, .98, 1.04, .89, .72], [2.22, .52, .78, .84, .78, .58]], wheels: [-1.36, 1.38] },
  van: { rows: [[-2.5, .52, 1.10, 1.20, .84, .76], [-2.42, .34, 1.14, 1.84, .92, .80], [-2.2, .32, 1.14, 1.94, .95, .82], [.6, .32, 1.13, 1.97, .96, .82], [1.24, .32, 1.12, 1.86, .95, .78],
    [1.94, .34, 1.06, 1.14, .92, .80], [2.36, .44, .84, .90, .82, .66]], wheels: [-1.56, 1.52] },
  truck: { rows: [[.62, .50, 1.16, 1.84, .82, .74], [.70, .42, 1.18, 1.92, .85, .76], [1.5, .42, 1.16, 1.90, .85, .74], [2.06, .42, 1.06, 1.16, .84, .76], [2.30, .46, .86, .92, .80, .70]], wheels: [-1.5, 1.50], bed: true },
};
const ink = hex => new THREE.Color(hex).toArray();
const tones = { paint: null, glass: ink('#0d1418'), plastic: ink('#1b1e20'), tyre: ink('#131415'), rim: ink('#8f9699'), head: ink('#eef1ea'), tail: ink('#a81d18'), plate: ink('#d9dcd6'), sign: ink('#d98a1e') };

export function solid(geometry, tone) {
  const result = geometry.index ? geometry.toNonIndexed() : geometry, count = result.attributes.position.count;
  result.deleteAttribute('uv');
  result.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => tones[tone] ?? [1, 1, 1]).flat(), 3));
  result.setAttribute('paint', new THREE.Float32BufferAttribute(new Float32Array(count).fill(tones[tone] ? 0 : 1), 1));
  return result;
}

export const bar = (width, height, depth, x, y, z, tone) => solid(new THREE.BoxGeometry(width, height, depth).translate(x, y, z), tone);

/** A body stretched over its cross-sections, with windows between the belt line and the roof. */
export function shell(rows) {
  const sections = rows.map(([x, sill, belt, top, wide, roof]) => [[wide * .92, sill], [wide, sill + .16], [wide * 1.01, (sill + belt) / 2 + .08], [wide * .965, belt], [roof, top - .045], [roof * .72, top], [0, top + .015]].map(([z, y]) => [x, y, z]));
  const faces = { paint: [], glass: [], plastic: [] };
  const quad = (list, a, b, c, d) => list.push(...a, ...c, ...b, ...a, ...d, ...c);
  const mirror = ([x, y, z]) => [x, y, -z];
  for (let row = 1; row < sections.length; row++) {
    const [back, front] = [sections[row - 1], sections[row]], cabin = [rows[row - 1], rows[row]].map(([, , belt, top]) => top - belt > .2);
    for (let part = 1; part < back.length; part++) {
      const side = part === 4 && (cabin[0] || cabin[1]), screen = part > 4 && cabin[0] !== cabin[1], list = faces[part === 1 ? 'plastic' : side || screen ? 'glass' : 'paint'];
      const [a, b, c, d] = [back[part - 1], front[part - 1], front[part], back[part]];
      quad(list, a, d, c, b);
      quad(list, mirror(a), mirror(b), mirror(c), mirror(d));
    }
  }
  for (const [section, turn] of [[sections[0], false], [sections.at(-1), true]]) for (let part = 1; part < section.length; part++) {
    const [a, b, c, d] = [section[part - 1], section[part], mirror(section[part]), mirror(section[part - 1])];
    quad(faces.paint, ...(turn ? [a, b, c, d] : [d, c, b, a]));
  }
  return Object.entries(faces).filter(([, list]) => list.length).map(([tone, list]) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
    geometry.computeVertexNormals();
    return solid(toCreasedNormals(geometry, .7), tone);
  });
}

const made = new Map();
/** 모양은 한 번만 만들고 부를 때마다 베껴 준다. 조각마다 다시 만들면 9ms가 든다. */
export function carModel(kind) {
  if (!made.has(kind)) made.set(kind, build(kind));
  return made.get(kind).clone();
}

const finish = { rough: .34, metal: .12, env: 1.5 }, painted = { ...finish, paint: true };
/** 먼 차를 대신하는 상자들: 바퀴 그늘, 차체, 위가 좁은 유리칸, 지붕, 트럭의 짐칸. 크기는 단면에서 얻는다. 임포스터는 바퀴 그늘을 빼고 차체를 바닥 쪽으로 늘인다. */
function boxesOf({ rows, bed }) {
  const tail = rows[0][0], nose = rows.at(-1)[0], cabin = rows.map(([, , belt, top], i) => top - belt > .2 ? i : -1).filter(i => i >= 0), [first, last] = [cabin[0], cabin.at(-1)];
  const inside = rows.slice(first, last + 1), widest = Math.max(...rows.map(row => row[4])), belt = inside.reduce((sum, row) => sum + row[2], 0) / inside.length, top = Math.max(...inside.map(row => row[3]));
  const [from, to] = [rows[Math.max(0, first - 1)][0], rows[Math.min(rows.length - 1, last + 1)][0]], roof = inside.at(-1)[0] - inside[0][0], roofAt = (inside.at(-1)[0] + inside[0][0]) / 2, roofWide = Math.max(...inside.map(row => row[5])) * 2;
  const along = (a, b, low, high, wide, hex, look) => box([b - a, high - low, wide], [(a + b) / 2, (low + high) / 2, 0], hex, look), glass = '#0d1418', dark = '#131415';
  const windows = along(from, to, belt - .02, top - .04, widest * 1.92, glass, { ...finish, taper: [roof / (to - from), roofWide / (widest * 1.92)] });
  const cover = box([roof, .05, roofWide * .96], [roofAt, top - .02, 0], '#ffffff', painted), load = bed ? [box([3.1, .5, 1.7], [-.98, .84, 0], '#ffffff', painted)] : [];
  const low = bed ? -2.52 : tail, body = floor => along(tail, nose, floor, belt - .01, widest * 1.98, '#ffffff', { ...painted, taper: [.975, .95] });
  return { lod: [along(low + .3, nose - .3, .04, .46, widest * 1.84, dark, { rough: .9 }), body(.36), windows, cover, ...load], impostor: [body(.18), windows, cover, ...load] };
}
/** 차종마다 먼 모습(detail-range/boxes.js). */
export const carFar = Object.fromEntries(Object.entries(shapes).map(([kind, shape]) => [kind, boxesOf(shape)]));

function build(kind) {
  const { rows, wheels, bed } = shapes[kind], parts = shell(rows), tail = bed ? -2.52 : rows[0][0], nose = rows.at(-1)[0], wide = rows[1][4];
  if (bed) parts.push(bar(3.1, .36, 1.7, -.98, .91, 0, 'paint'));
  for (const x of wheels) for (const side of [-1, 1]) {
    const turned = geometry => geometry.rotateY(side > 0 ? 0 : Math.PI).translate(x, .33, side * (wide + .055));
    parts.push(solid(new THREE.CylinderGeometry(.33, .33, .2, 11, 1, true).rotateX(Math.PI / 2).translate(x, .33, side * (wide - .045)), 'tyre'),
      solid(turned(new THREE.CircleGeometry(.33, 11)), 'tyre'), solid(turned(new THREE.CircleGeometry(.2, 7).translate(0, 0, .006)), 'rim'));
  }
  for (const side of [-1, 1]) {
    parts.push(bar(.10, .13, .34, nose - .07, rows.at(-1)[2] - .04, side * wide * .68, 'head'), bar(.08, bed ? .12 : .2, bed ? .14 : .26, tail + .04, bed ? .62 : rows[0][2] - .06, side * wide * .76, 'tail'));
    parts.push(bar(.14, .10, .16, rows.findLast(([, , belt, top]) => top - belt > .2)[0] + .42, rows.at(-2)[2] + .22, side * (wide + .08), 'plastic'));
  }
  parts.push(bar(.03, .11, .42, tail - .01, .55, 0, 'plate'), bar(.03, .11, .42, nose + .01, .44, 0, 'plate'));
  if (bed) {
    parts.push(bar(3.0, .03, 1.58, -.98, 1.09, 0, 'plastic'), bar(.05, .56, 1.6, .54, 1.22, 0, 'plastic'), bar(4.3, .14, .7, -.1, .50, 0, 'plastic'));
  }
  return mergeGeometries(parts);
}

/** The colour of each car replaces the colour of its painted faces only. */
export function carMaterial(name) {
  const material = new THREE.MeshStandardMaterial({ name, vertexColors: true, roughness: .34, metalness: .12, envMapIntensity: 1.5 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'attribute float paint;\n' + shader.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb = mix(color.rgb, instanceColor.rgb, paint);\n#endif');
  };
  return material;
}

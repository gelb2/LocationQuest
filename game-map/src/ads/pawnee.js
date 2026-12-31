// 정본: [하늘 광고 매체](../../../SKY-ADS-CANON.md#하늘-광고-매체)
// 현수막을 끄는 농업기 Piper PA-25 Pawnee를 실물 비율로 깎는다. 길이 7.55m, 날개폭 11.02m, 날개 넓이 17㎡, 바퀴까지 높이 2.18m.
// 앞쪽이 −z, 오른쪽이 +x이고 원점은 날개의 앞 4분의 1 자리다. 조종석이 약품 통 뒤로 높이 솟고, 낮은 날개를 위에서 두 버팀대로 잡는 모양이다.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { colorBytes } from '../world-real/small-attributes.js';
import { adPropellers } from './propellers.js';

export const pawnee = Object.freeze({ length: 7.55, span: 11.02, height: 2.18, nose: -2.6, tail: 4.95, chord: 1.6, propeller: adPropellers.duster.radius * 2 });
const colors = { body: '#ece6d6', trim: '#c4472c', glass: '#1c262c', metal: '#7b8288', tyre: '#1a1b1c' };

/** 고리(같은 수의 점)들을 이어 붙인 겉면. 끝은 막는다. */
function loft(rings) {
  const n = rings[0].length, at = rings.flat(2), index = [];
  for (let r = 1; r < rings.length; r++) for (let i = 0; i < n; i++) {
    const a = (r - 1) * n + i, b = (r - 1) * n + (i + 1) % n, c = r * n + i, d = r * n + (i + 1) % n;
    index.push(a, b, d, a, d, c);
  }
  for (let i = 1; i < n - 1; i++) index.push(0, i + 1, i, (rings.length - 1) * n, (rings.length - 1) * n + i, (rings.length - 1) * n + i + 1);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setIndex(index);
  return geometry;
}
/** 동체 단면: z 자리에서 반너비 w, 아래 low, 위 top. 네모에 가까운 둥근 꼴. */
const section = ([z, w, low, top], n = 14) => Array.from({ length: n }, (_, i) => {
  const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), round = v => Math.sign(v) * Math.abs(v) ** .72;
  return [w * round(c), (top + low) / 2 + (top - low) / 2 * round(s), z];
});
// 날개꼴: 앞에서 뒤로 잰 몫과 두께의 몫. 윗면을 뒤에서 앞으로, 아랫면을 앞에서 뒤로.
const foil = [[1, 0], [.75, .5], [.4, .92], [.15, .78], [.03, .36], [0, 0], [.03, -.22], [.15, -.36], [.4, -.36], [.75, -.18]];
/** 날개·꼬리날개의 단면. `at(가로 자리)`가 앞 끝 자리와 시위, 두께를 준다. */
const wingOf = points => (stations, place) => loft(stations.map(([span, lead, chord, thick]) => points.map(([x, y]) => place(span, y * thick, lead + x * chord))));
function rodOf(from, to, r, sides) {
  const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to), length = a.distanceTo(b);
  return new THREE.CylinderGeometry(r, r, length, sides, 1).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())).translate(...a.add(b).multiplyScalar(.5).toArray());
}

/** 기체 하나로 합친 도형. 프로펠러는 따로 돈다. `plain` 은 둥근 것의 변과 날개꼴의 점을 줄인 원거리 모형이고, 541화소로 보일 때 윤곽이 한 화소 남짓 안에서 같다. */
export function pawneeBody(plain = false) {
  const sides = many => plain ? Math.max(4, Math.round(many * .7)) : many, wing = wingOf(plain ? foil.filter(([x]) => x !== .75) : foil), rod = (from, to, r, many = 6) => rodOf(from, to, r, sides(many));
  const parts = [], hue = new THREE.Color(), put = (name, ...list) => {
    for (const geometry of list) {
      const flat = geometry.index ? geometry.toNonIndexed() : geometry;
      // 도형마다 따로 부드럽게 한 뒤 풀어, 동체와 날개의 굽은 면이 각지지 않는다.
      if (geometry.index && !geometry.attributes.normal) { geometry.computeVertexNormals(); flat.setAttribute('normal', geometry.toNonIndexed().attributes.normal); }
      flat.deleteAttribute('uv');
      hue.set(colors[name]);
      const { count } = flat.attributes.position, tone = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) hue.toArray(tone, i * 3);
      flat.setAttribute('color', colorBytes(tone));
      parts.push(flat);
    }
  };
  const { span, chord, tail } = pawnee, half = span / 2, rise = Math.tan(7 * Math.PI / 180);
  put('body', loft([[-2.32, .3, -.32, .28], [-2.18, .42, -.44, .38], [-1.5, .46, -.56, .46], [-.6, .46, -.64, .58], [.15, .45, -.64, .74], [.9, .43, -.58, .78], [1.7, .37, -.48, .66], [2.8, .25, -.3, .42], [4.1, .1, -.1, .2], [4.7, .04, -.02, .12]].map(row => section(row, sides(14)))));
  put('trim', new THREE.ConeGeometry(.2, .42, sides(10)).rotateX(-Math.PI / 2).translate(0, -.02, -2.39));
  // 조종석: 앞 유리가 약품 통 위로 솟고 뒤로 등이 흘러내린다.
  put('glass', loft([[.3, .3, .5, .72], [.62, .36, .5, .93], [1.2, .36, .5, .97], [1.5, .33, .5, .93], [2.1, .2, .4, .62]].map(row => section(row, sides(10)))));
  put('body', loft([[.62, .28, .9, .95], [.9, .32, .94, 1.], [1.25, .32, .94, 1.], [1.52, .27, .87, .95]].map(row => section(row, sides(8)))));
  for (const side of [-1, 1]) {
    const place = (s, y, z) => [side * s, -.5 + s * rise + y, z], order = list => side > 0 ? list.toReversed() : list;
    // 날개 끝은 둥글다.
    put('body', wing(order([[.3, -.4, chord, .2], [4.4, -.4, chord, .2]]), place));
    put('trim', wing(order([[4.4, -.4, chord, .2], [5.1, -.36, chord * .94, .17], [5.4, -.22, chord * .7, .11], [half, .02, chord * .34, .04]]), place));
    // 위에서 잡는 버팀대 둘.
    const strut = z => rod([side * .42, .5, z], place(3, .1, z), .035);
    put('metal', strut(-.1), strut(.75));
    const flat = (s, y, z) => [side * s, .16 + y, z];
    put('body', wing(order([[.06, 3.95, .95, .06], [1.1, 4.08, .8, .05], [1.45, 4.3, .42, .03]]), flat));
    // 고정 바퀴 다리.
    const wheel = [side * 1.06, -1.2 + .24, -.5];
    put('metal', rod([side * .36, -.5, -.75], wheel, .04), rod([side * .36, -.5, .05], wheel, .035));
    put('tyre', new THREE.CylinderGeometry(.24, .24, .17, sides(12)).rotateZ(Math.PI / 2).translate(...wheel));
  }
  // 수직꼬리날개는 위가 둥글다.
  put('trim', wing([[.98, 4.5, .3, .03], [.85, 4.3, .6, .05], [.55, 4.02, .93, .06], [.1, 3.7, 1.2, .07]], (s, y, z) => [-y, s, z]));
  put('metal', rod([0, -.06, 4.2], [0, -.32, 4.45], .025));
  put('tyre', new THREE.CylinderGeometry(.09, .09, .06, sides(8)).rotateZ(Math.PI / 2).translate(0, -.36, 4.5));
  // 견인 고리.
  put('metal', rod([0, .06, 4.6], [0, .04, tail], .03, 5));
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  merged.computeBoundingSphere();
  return merged;
}

/** 두 날 프로펠러. 원점이 도는 축이고 `nose` 자리에 놓는다. */
export function pawneePropeller() {
  const r = pawnee.propeller / 2, blades = [0, Math.PI].map(turn => {
    const blade = new THREE.BoxGeometry(.15, r - .12, .035).translate(0, (r + .12) / 2, 0), p = blade.attributes.position;
    // 끝으로 갈수록 좁고 눕는다.
    for (let i = 0; i < p.count; i++) { const t = p.getY(i) / r, a = .9 - t * .65, x = p.getX(i) * (1.15 - t * .4), z = p.getZ(i); p.setX(i, x * Math.cos(a) - z * Math.sin(a)); p.setZ(i, x * Math.sin(a) + z * Math.cos(a)); }
    return blade.rotateZ(turn);
  });
  const merged = mergeGeometries(blades), tone = new Float32Array(merged.attributes.position.count * 3), hue = new THREE.Color(colors.metal);
  for (let i = 0; i < tone.length; i += 3) hue.toArray(tone, i);
  merged.setAttribute('color', colorBytes(tone));
  merged.deleteAttribute('uv');
  merged.computeVertexNormals();
  for (const blade of blades) blade.dispose();
  return merged;
}
/** 프로펠러가 도는 자리. */
export const [hub] = adPropellers.duster.hubs;

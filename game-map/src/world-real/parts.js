import * as THREE from 'three';

// A box whose edges are cut. Each corner has one vertex for each of its three faces, so light rolls over the edges.
const corners = Array.from({ length: 24 }, (_, index) => ({ sign: [1, 2, 4].map(bit => index / 3 & bit ? 1 : -1), axis: index % 3 }));
const boxFaces = (() => {
  const id = (sign, axis) => ((sign[0] > 0) + (sign[1] > 0) * 2 + (sign[2] > 0) * 4) * 3 + axis, faces = [], signs = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const put = (axis, value, rest) => { const sign = []; sign[axis] = value; sign[(axis + 1) % 3] = rest[0]; sign[(axis + 2) % 3] = rest[1]; return sign; };
  for (let axis = 0; axis < 3; axis++) {
    for (const value of [-1, 1]) faces.push(signs.map(rest => id(put(axis, value, rest), axis)));
    for (const [p, q] of signs) faces.push([[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([run, side]) => id(put(axis, run, [p, q]), (axis + 1 + side) % 3)));
  }
  for (const value of [-1, 1]) for (const rest of signs) faces.push([0, 1, 2].map(axis => id(put(0, value, rest), axis)));
  // Every face turns its front outwards.
  const at = index => new THREE.Vector3(...corners[index].sign.map((sign, axis) => sign * (axis === corners[index].axis ? 1 : .8)));
  return faces.flatMap(face => {
    const [a, b, c] = face.map(at), out = b.clone().sub(a).cross(c.clone().sub(a)).dot(a.add(b).add(c)) > 0, ring = out ? face : face.toReversed();
    return ring.slice(2).flatMap((_, step) => [ring[0], ring[step + 1], ring[step + 2]]);
  });
})();

const up = new THREE.Vector3(0, 1, 0), point = new THREE.Vector3(), face = new THREE.Vector3(), turn = new THREE.Quaternion(), place = new THREE.Matrix4(), turned = new THREE.Matrix3(), tones = new Map();
const toneOf = hex => {
  if (!tones.has(hex)) tones.set(hex, new THREE.Color(hex));
  return tones.get(hex);
};

// Large static facades only append triples and triangle indices. Write the
// final GPU precision directly instead of growing several arrays of doubles.
class Stream {
  length = 0;
  constructor(Type) { this.data = new Type(16384); }
  push(x, y, z) {
    const count = y === undefined ? 1 : 3;
    if (this.length + count > this.data.length) {
      const more = new this.data.constructor(this.data.length * 2);
      more.set(this.data);
      this.data = more;
    }
    this.data[this.length++] = x;
    if (count === 3) {
      this.data[this.length++] = y;
      this.data[this.length++] = z;
    }
  }
  take() { return this.data.subarray(0, this.length); }
}

/** Many small solid parts in one geometry. Each part has its colour, its roughness, how metallic it is and how it shines at night. */
export class Parts {
  position = [];
  normal = [];
  color = [];
  finish = [];
  index = [];

  static streamed() {
    const parts = new Parts();
    for (const name of ['position', 'normal', 'color', 'finish']) parts[name] = new Stream(Float32Array);
    parts.index = new Stream(Uint32Array);
    parts.bars = new Map();
    return parts;
  }

  /** `move` is a matrix or a place [x, y, z]. */
  add(geometry, move, hex, { rough = .62, metal = 0, glow = 0, flip } = {}) {
    const start = this.position.length / 3, { r, g, b } = toneOf(hex), at = geometry.attributes.position.array, facing = geometry.attributes.normal.array, shade = geometry.attributes.color?.array;
    const matrix = move?.isMatrix4 ? move : place.makeTranslation(...move ?? [0, 0, 0]), m = matrix.elements, n = turned.getNormalMatrix(matrix).elements;
    for (let i = 0; i < at.length; i += 3) {
      const x = at[i], y = at[i + 1], z = at[i + 2], u = facing[i], v = facing[i + 1], w = facing[i + 2];
      const nx = n[0] * u + n[3] * v + n[6] * w, ny = n[1] * u + n[4] * v + n[7] * w, nz = n[2] * u + n[5] * v + n[8] * w, size = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      this.position.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
      this.normal.push(nx / size, ny / size, nz / size);
      // A baked shade (mesh-utils bakeVerticalAO) darkens the part's colour vertex by vertex.
      if (shade) this.color.push(r * shade[i], g * shade[i + 1], b * shade[i + 2]); else this.color.push(r, g, b);
      this.finish.push(rough, metal, glow);
    }
    const index = geometry.index?.array, count = index?.length ?? at.length / 3, mirrored = matrix.determinant() < 0 !== Boolean(flip), corner = i => start + (index ? index[i] : i);
    for (let i = 0; i < count; i += 3) this.index.push(corner(i), corner(i + (mirrored ? 2 : 1)), corner(i + (mirrored ? 1 : 2)));
    return this;
  }

  /** 이미 빚은 부품을 옮겨 붙인다. */
  copy(from, [x, y, z]) {
    const start = this.position.length / 3;
    for (let i = 0; i < from.position.length; i += 3) this.position.push(from.position[i] + x, from.position[i + 1] + y, from.position[i + 2] + z);
    for (const name of ['normal', 'color', 'finish']) for (let i = 0; i < from[name].length; i += 3) this[name].push(from[name][i], from[name][i + 1], from[name][i + 2]);
    for (let i = 0; i < from.index.length; i += 3) this.index.push(start + from.index[i], start + from.index[i + 1], start + from.index[i + 2]);
    return this;
  }

  /** A box of [width, height, depth] around a middle point. `soft` is how much of each edge is cut. */
  box(size, middle, hex, { soft = .008, turn: angles, ...finish } = {}) {
    const start = this.position.length / 3, cut = Math.min(soft, size[0] * .3, size[1] * .3, size[2] * .3);
    if (angles) turn.setFromEuler(new THREE.Euler(...angles));
    const { r, g, b } = toneOf(hex), rough = finish.rough ?? .62, metal = finish.metal ?? 0, glow = finish.glow ?? 0;
    const x = size[0] / 2, y = size[1] / 2, z = size[2] / 2;
    // The same 24 corners serve every mullion and wall panel. Reuse the vectors
    // instead of allocating an array and a normal for each corner.
    for (let i = 0; i < corners.length; i++) {
      const { sign, axis } = corners[i];
      point.set(sign[0] * (axis === 0 ? x : x - cut), sign[1] * (axis === 1 ? y : y - cut), sign[2] * (axis === 2 ? z : z - cut));
      face.set(0, 0, 0).setComponent(axis, sign[axis]);
      if (angles) { point.applyQuaternion(turn); face.applyQuaternion(turn); }
      this.position.push(point.x + middle[0], point.y + middle[1], point.z + middle[2]);
      this.normal.push(face.x, face.y, face.z);
      this.color.push(r, g, b);
      this.finish.push(rough, metal, glow);
    }
    for (const at of boxFaces) this.index.push(start + at);
    return this;
  }

  /** A round bar between two points. */
  bar(from, to, radius, hex, { sides = 8, end = radius, ...finish } = {}) {
    const a = new THREE.Vector3(...from), along = new THREE.Vector3(...to).sub(a), length = along.length();
    const matrix = new THREE.Matrix4().makeRotationFromQuaternion(turn.setFromUnitVectors(up, along.divideScalar(length))).setPosition(a);
    // Hundreds of railings on one facade use the exact same cylinder.
    const key = this.bars && [end, radius, length, sides].join('/');
    let cylinder = this.bars?.get(key);
    if (!cylinder) {
      cylinder = new THREE.CylinderGeometry(end, radius, length, sides).translate(0, length / 2, 0);
      if (this.bars?.size < 64) this.bars.set(key, cylinder);
    }
    return this.add(cylinder, matrix, hex, finish);
  }

  ball([width, height, depth], middle, hex, finish) {
    return this.add(new THREE.SphereGeometry(.5, 9, 7).scale(width, height, depth), middle, hex, finish);
  }

  /** Loose triangles, each with its own flat light. */
  flat(positions, hex, finish) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    return this.add(geometry, undefined, hex, finish);
  }

  /** A smooth skin over a grid of points. */
  skin(grid, hex, finish) {
    const geometry = new THREE.BufferGeometry(), wide = grid[0].length, index = [];
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(grid.flat(2), 3));
    for (let row = 1; row < grid.length; row++) for (let at = 1; at < wide; at++) {
      const [a, b, c, d] = [(row - 1) * wide + at - 1, (row - 1) * wide + at, row * wide + at, row * wide + at - 1];
      index.push(a, b, c, a, c, d);
    }
    geometry.setIndex(index).computeVertexNormals();
    return this.add(geometry, undefined, hex, finish);
  }

  build() {
    const geometry = new THREE.BufferGeometry();
    if (this.index instanceof Stream) {
      for (const name of ['position', 'normal', 'color', 'finish']) geometry.setAttribute(name, new THREE.BufferAttribute(this[name].take(), 3));
      const index = this.index.take();
      return geometry.setIndex(new THREE.BufferAttribute(this.position.length / 3 > 65535 ? index : new Uint16Array(index), 1));
    }
    for (const name of ['position', 'normal', 'color', 'finish']) geometry.setAttribute(name, new THREE.Float32BufferAttribute(this[name], 3));
    return geometry.setIndex(this.index);
  }
}

/** 마감의 네 번째 성분은 묶으면서 옮긴 높이 + 1이다(part-spans.js). 묶지 않은 모형은 비어 있어 1로 읽힌다. */
/** 전용 모형의 불빛 값이 이보다 작은 유리는 꺼진 방이다. 꺼진 유리는 0.12와 0.15로, 켜진 창은 0.186부터 적혀 있다. 일반 건물의 꺼진 창처럼 빛을 내지 않는다. */
export const unlitGlass = .17;
/** The one material of all parts. Dust gathers near the ground and paint wears unevenly. `lamp` is a tube of light above the parts: half its length, its height and its depth. */
export function partsMaterial(name, detail, lamp) {
  const material = new THREE.MeshStandardMaterial({ name, vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.BackSide }), dusk = { value: 0 };
  material.userData.dusk = dusk;
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { partDetail: { value: detail }, partDusk: dusk });
    shader.uniforms.partUnlit = { value: name === 'Building parts' ? unlitGlass : 0 };
    shader.uniforms.partLamp = { value: new THREE.Vector3(...lamp) };
    shader.vertexShader = 'attribute vec4 finish; varying vec3 partFinish, partAt; varying float partLit; uniform vec3 partLamp;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      partFinish = finish.xyz; partAt = position - vec3(0., finish.w - 1., 0.);
      vec3 toLamp = vec3(clamp(partAt.x, -partLamp.x, partLamp.x), partLamp.yz) - partAt;
      partLit = max(0., dot(normalize(toLamp), normal) * .85 + .15) / (.5 + dot(toLamp, toLamp));`);
    shader.fragmentShader = 'varying vec3 partFinish, partAt; varying float partLit; uniform sampler2D partDetail; uniform float partDusk, partUnlit;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        float partWorn = texture2D(partDetail, vec2(partAt.x + partAt.z * .6, partAt.y + partAt.z * .8) / 1.7).r;
        float partDust = smoothstep(.5, .0, partAt.y) * smoothstep(.25, .65, partWorn + .2) * step(abs(partFinish.z), .01);
        diffuseColor.rgb = mix(diffuseColor.rgb * (1. + (partWorn - .5) * .34 * smoothstep(.45, .9, partFinish.x)), vec3(.20, .18, .155), partDust * .5);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(partFinish.x + (partWorn - .5) * .12 + partDust * .3, .08, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = partFinish.y * (1. - partDust * .5);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * (vec3(max(0., partFinish.z)) + partLit * vec3(5.2, 4.4, 3.2)) * partDusk + step(partUnlit, -partFinish.z) * max(0., -partFinish.z) * vec3(1., .70, .36) * partDusk;');
  };
  return material;
}

// 정본: [해의 길](../../../design/LIGHTING-EFFECTS-CANON.md#해의-길)
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { seenSun } from '../lighting.js';
import { gatherSky, readSky } from './far-light.js';

const width = 256, height = 128;
/** How many turns a sky drawn in parts takes. */
export const parts = 4;
const { _renderCube: filterCube, _textureToCubemap: takePicture } = THREE.PMREMGenerator.prototype;
if (!filterCube || !takePicture) throw new Error('three.js PMREMGenerator changed: environment-light.js needs updating');

/** Cuts work of the given costs, in order, into `count` runs of about the same cost. Returns where each run ends. */
export function evenRuns(costs, count, before = 0) {
  const share = (costs.reduce((sum, cost) => sum + cost, before)) / count, ends = Array(count).fill(0);
  let done = before;
  costs.forEach((cost, i) => { const run = Math.min(count - 1, Math.floor((done + cost / 2) / share)); ends[run] = i + 1; done += cost; });
  for (let run = 1; run < count; run++) ends[run] = Math.max(ends[run], ends[run - 1]);
  return ends;
}

/** The three.js filter of a sky, whose work can also be done a part at a time. The first sky is filtered whole, and what three.js asks for then
 * (a roughness level into six faces) is noted down; a sky in parts asks for the same draws with the same shaders, so the finished picture is the same. */
class SkyFilter extends THREE.PMREMGenerator {
  asked = [];
  noted = false;
  _renderCube(target, lod, material) {
    if (target !== this._sourceTarget && !this.noted) this.asked.push({ lod, material, uniforms: Object.entries(material.uniforms).filter(([name]) => name !== 'envMap').map(([name, { value }]) => [name, value]) });
    filterCube.call(this, target, lod, material);
  }
  /** One face for every level, cut into parts of about the same number of texture reads. */
  plan() {
    this.noted = true;
    const { _cubeSize: size } = this;
    this.faces = this.asked.flatMap(level => {
      const reads = /sourceSize/.test(level.material.fragmentShader) ? 768 : level.lod ? 256 : 1;
      return [0, 1, 2, 3, 4, 5].map(face => ({ ...level, face, cost: (size >> level.lod) ** 2 * reads }));
    });
    this.ends = evenRuns(this.faces.map(({ cost }) => cost), parts, size ** 2 * 6 * 4);
  }
  part(n, picture, target) {
    const { _renderer: renderer, _boxMesh: box, _cubeCamera: cube, faces, ends } = this;
    if (!n) takePicture.call(this, picture);
    const before = renderer.getRenderTarget();
    for (let i = n ? ends[n - 1] : 0; i < ends[n]; i++) {
      const { lod, material, uniforms, face } = faces[i], size = target.width >> lod;
      for (const [name, value] of uniforms) material.uniforms[name].value = value;
      box.material = material;
      target.viewport.set(0, 0, size, size);
      renderer.setRenderTarget(target, face, lod);
      renderer.render(box, cube.children[face]);
    }
    target.viewport.set(0, 0, target.width, target.height);
    renderer.setRenderTarget(before);
  }
}

/** The heights of the roofs across the street, one for every seven columns of the picture, as a share of the way up. */
const roofs = Array.from({ length: Math.ceil(width / 7) }, (_, block) => .05 + .30 * ((Math.sin(block * 12.9898) * 43758.5453 % 1 + 1) % 1) ** 1.6);

const fragmentShader = `
  uniform vec3 zenith, horizon, low, ground, glow, sun;
  uniform float roofs[${roofs.length}];
  void main() {
    float column = floor(gl_FragCoord.x), latitude = (gl_FragCoord.y / ${height}. - .5) * PI, longitude = (gl_FragCoord.x / ${width}. - .5) * PI2;
    float up = sin(latitude), around = cos(latitude);
    float aim = around * (cos(longitude) * sun.x + sin(longitude) * sun.z) + up * sun.y;
    vec3 color = up >= 0. ? mix(horizon, zenith, pow(up, .70)) : mix(low, ground, min(1., -up * 9.)) * .62;
    color += glow * pow(max(0., aim), 19.) * clamp(up * 8., 0., 1.);
    float roof = roofs[int(column / 7.)];
    if (up > -.02 && up < roof) color = mix(color, ground, .8) * .62;
    gl_FragColor = vec4(min(color, 1.), 1.);
  }`;

/** The colour of that picture towards a direction, as the shader above paints it. */
export function skyAt({ zenith, horizon, low, ground, glow, sun }) {
  return (x, y, z, out) => {
    const aim = Math.max(0, x * sun.x + y * sun.y + z * sun.z) ** 19 * Math.min(1, Math.max(0, y * 8));
    const roof = roofs[Math.floor(Math.min(width - 1, (Math.atan2(z, x) / Math.PI / 2 + .5) * width) / 7)], rise = Math.max(0, y) ** .7, fall = Math.min(1, -y * 9);
    ['r', 'g', 'b'].forEach((c, i) => {
      let value = (y >= 0 ? horizon[c] + (zenith[c] - horizon[c]) * rise : (low[c] + (ground[c] - low[c]) * fall) * .62) + glow[c] * aim;
      if (y > -.02 && y < roof) value = (value + (ground[c] - value) * .8) * .62;
      out[i] = Math.min(1, value);
    });
  };
}

/** What polished surfaces mirror: the sky, the sun's side of it and the roofs across the street.
 * One picture, one generator and two targets serve the whole day: drawing the sky again for another sun makes nothing new on the GPU.
 * `draw` makes a sky at once. While the clock runs `start` and `step` make it in parts beside the one in use. */
export function environmentLight(renderer) {
  const picture = new THREE.WebGLRenderTarget(width, height, { depthBuffer: false });
  picture.texture.mapping = THREE.EquirectangularReflectionMapping;
  const uniforms = { roofs: { value: roofs }, sun: { value: new THREE.Vector3() }, ...Object.fromEntries(['zenith', 'horizon', 'low', 'ground', 'glow'].map(name => [name, { value: new THREE.Color() }])) };
  const material = new THREE.ShaderMaterial({ name: 'Environment light', uniforms, fragmentShader: '#include <common>\n' + fragmentShader, vertexShader: 'void main() { gl_Position = vec4(position.xy, 1., 1.); }', depthTest: false, depthWrite: false, toneMapped: false });
  const quad = new FullScreenQuad(material), generator = new SkyFilter(renderer);
  const colors = Object.fromEntries(Object.entries(uniforms).map(([name, { value }]) => [name, value])), around = { value: new Float32Array(27) };
  let target, beside, done = parts;

  function paint(profile) {
    const [zenith, horizon, low, ground] = profile.sky.gradient;
    for (const [name, color] of Object.entries({ zenith, horizon, low, ground, glow: profile.sun.color })) uniforms[name].value.set(color);
    uniforms.glow.value.multiplyScalar(.71);
    uniforms.sun.value.set(...seenSun(profile)).normalize();
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(picture);
    quad.render(renderer);
    renderer.setRenderTarget(before);
  }
  /** The finished sky goes under the texture every material already holds. Another texture would make three.js look up the program of each of them again. */
  function swap() {
    for (const [a, b, name] of [[target, beside, '__webglFramebuffer'], [target.texture, beside.texture, '__webglTexture']]) {
      const one = renderer.properties.get(a), other = renderer.properties.get(b);
      [one[name], other[name]] = [other[name], one[name]];
    }
  }
  return {
    /** The light of the whole sky on a surface, by where it faces (far-light.js). */
    around,
    turn(angle, fresh) {
      if (fresh) readSky(skyAt(colors));
      gatherSky(around.value, angle);
    },
    get texture() { return target.texture; },
    /** A sky in parts is not finished yet. */
    get busy() { return done < parts; },
    draw(profile) {
      done = parts;
      paint(profile);
      target = generator.fromEquirectangular(picture.texture, target);
      if (beside) return;
      generator.plan();
      beside = generator._allocateTarget();
      renderer.initRenderTarget(beside);
    },
    start(profile) {
      paint(profile);
      done = 0;
    },
    /** Draws one part. True after the last, when the new sky is in place. */
    step() {
      generator.part(done, picture.texture, beside);
      if (++done < parts) return false;
      swap();
      return true;
    },
    dispose() {
      target?.dispose();
      beside?.dispose();
      picture.dispose();
      generator.dispose();
      material.dispose();
      quad.dispose();
    },
  };
}

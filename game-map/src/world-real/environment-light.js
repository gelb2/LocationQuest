import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { seenSun } from '../lighting.js';

const width = 256, height = 128;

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

/** What polished surfaces mirror: the sky, the sun's side of it and the roofs across the street.
 * One picture, one generator and one target serve the whole day: drawing the sky again for another sun makes nothing new on the GPU. */
export function environmentLight(renderer) {
  const picture = new THREE.WebGLRenderTarget(width, height, { depthBuffer: false });
  picture.texture.mapping = THREE.EquirectangularReflectionMapping;
  const uniforms = { roofs: { value: roofs }, sun: { value: new THREE.Vector3() }, ...Object.fromEntries(['zenith', 'horizon', 'low', 'ground', 'glow'].map(name => [name, { value: new THREE.Color() }])) };
  const material = new THREE.ShaderMaterial({ name: 'Environment light', uniforms, fragmentShader: '#include <common>\n' + fragmentShader, vertexShader: 'void main() { gl_Position = vec4(position.xy, 1., 1.); }', depthTest: false, depthWrite: false, toneMapped: false });
  const quad = new FullScreenQuad(material), generator = new THREE.PMREMGenerator(renderer);
  let target;
  return {
    get texture() { return target.texture; },
    draw(profile) {
      const [zenith, horizon, low, ground] = profile.sky.gradient;
      for (const [name, color] of Object.entries({ zenith, horizon, low, ground, glow: profile.sun.color })) uniforms[name].value.set(color);
      uniforms.glow.value.multiplyScalar(.71);
      uniforms.sun.value.set(...seenSun(profile)).normalize();
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(picture);
      quad.render(renderer);
      renderer.setRenderTarget(before);
      target = generator.fromEquirectangular(picture.texture, target);
    },
    dispose() {
      target?.dispose();
      picture.dispose();
      generator.dispose();
      material.dispose();
      quad.dispose();
    },
  };
}

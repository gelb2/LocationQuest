import * as THREE from 'three';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { field } from '../../../game-mode/src/field/hook.js';

const wakeLength = 56;
const bowAt = x => 8.5 - Math.abs(x) * .28 - x * x * .083;
const finish = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
`;
const vertex = `
  attribute float wet;
  varying vec2 point;
  varying float cover;
  void main() {
    point = position.xz;
    cover = wet;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;

function masked(geometry) {
  geometry.setAttribute('wet', new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count), 1).setUsage(THREE.DynamicDrawUsage));
  return geometry;
}

function band(steps, rows, point) {
  const geometry = new THREE.PlaneGeometry(1, 1, steps, rows).toNonIndexed();
  const at = geometry.attributes.position, uv = geometry.attributes.uv;
  for (let i = 0; i < at.count; i++) at.setXYZ(i, ...point(uv.getX(i), uv.getY(i)));
  return geometry;
}

export function fordEffects() {
  const uniforms = { time: { value: 0 }, flow: { value: 0 }, foam: { value: 0 }, pour: { value: 0 } };
  function mesh(geometry, vertexShader, fragmentShader, order) {
    const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms, vertexShader, fragmentShader });
    const object = new THREE.Mesh(geometry, material);
    object.renderOrder = order;
    object.visible = false;
    return object;
  }
  const water = mesh(masked(new THREE.PlaneGeometry(69, wakeLength + 13, 24, 29).rotateX(-Math.PI / 2).translate(0, 0, (13 - wakeLength) / 2)), vertex, `
    uniform float time, flow, foam;
    varying vec2 point;
    varying float cover;
    float hash(vec2 p) {
      p = fract(p * vec2(.1031, .11369));
      p += dot(p, p.yx + 19.19);
      return fract((p.x + p.y) * p.x);
    }
    float foamNoise(vec2 p) {
      vec2 cell = floor(p), f = fract(p);
      f = f * f * (3. - 2. * f);
      return mix(mix(hash(cell), hash(cell + vec2(1., 0.)), f.x),
                 mix(hash(cell + vec2(0., 1.)), hash(cell + 1.), f.x), f.y);
    }
    void main() {
      float x = abs(point.x), z = point.y;
      float bow = z - (8.5 - x * .28 - x * x * .083);
      float surge = (1. - smoothstep(.25, 2.6, abs(bow + sin(point.x * 2.7 - time * 5.) * .24))) * (1. - smoothstep(4., 7.5, x));
      float back = max(0., 4. - z);
      float width = 1.1 + back * .022;
      float arms = x - (4.2 + back * .43) + sin(back * .44 - time * 1.4) * (.22 + back * .005);
      float wake = (1. - smoothstep(.14, width, abs(arms)));
      float inner = (1. - smoothstep(.14, width * .8, abs(arms + 2.5 + back * .029))) * .57;
      float trail = (wake + inner) * (1. - smoothstep(40., ${wakeLength + 3}., back)) * smoothstep(0., 9., back);
      float wash = (1. - smoothstep(4., 7.4, x)) * (1. - smoothstep(7., 21., back)) * smoothstep(0., 5., back);
      float spread = cover * foam * (surge * .88 + flow * (trail * .95 + wash * .32));
      if (spread < .023) discard;
      vec2 drift = vec2(point.x, z + time * 1.5);
      float lather = foamNoise(drift * vec2(2.2, 1.1)) * .69 + foamNoise(drift * vec2(5.6, 3.7)) * .31;
      float grain = smoothstep(.19, .79, lather);
      gl_FragColor = vec4(mix(vec3(.58, .72, .74), vec3(.99, 1., .97), grain), spread * (.32 + .68 * grain));
      ${finish}
    }
  `, 9);
  const crest = mesh(masked(band(28, 3, (u, v) => {
    const x = (u - .5) * 14;
    return [x, v * (1.9 - .98 * Math.abs(2 * u - 1)), bowAt(x) - v * (1.45 - .43 * v)];
  })), `
    attribute float wet;
    uniform float time, flow;
    varying vec2 wave;
    varying float cover;
    void main() {
      vec3 p = position;
      wave = uv; cover = wet;
      p.y *= (.43 + .57 * flow) * (.83 + .17 * sin(uv.x * 21. - time * 7.));
      p.z += sin(uv.x * 32. + time * 6.) * .24 * uv.y;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
    }
  `, `
    uniform float time, foam, flow;
    varying vec2 wave;
    varying float cover;
    void main() {
      float edge = .92 + .06 * sin(wave.x * 73. - time * 8.) + .035 * sin(wave.x * 169. + time * 12.);
      float white = smoothstep(.16, .68, wave.y) * (1. - smoothstep(edge - .14, edge, wave.y));
      float side = smoothstep(0., .18, min(wave.x, 1. - wave.x));
      float fold = .66 + .34 * sin(wave.x * 103. + wave.y * 23. - time * 9.);
      gl_FragColor = vec4(mix(vec3(.48, .67, .70), vec3(1., 1., .99), white), cover * side * foam * flow * (.21 + .79 * white) * fold);
      ${finish}
    }
  `, 10);

  const card = new THREE.PlaneGeometry(1, 1);
  const sprayGeometry = new THREE.InstancedBufferGeometry().copy(card);
  card.dispose();
  const sprays = [];
  for (let i = 0; i < 128; i++) {
    const seed = (i * .61803398875) % 1, side = i % 2 ? 1 : -1;
    const turret = i % 3 !== 0, x = side * (turret ? 2.4 + seed * 1.7 : seed * 6.4);
    sprays.push(x, turret ? 3.6 - seed * 4 : bowAt(x), seed, (i * .381267) % 1);
  }
  sprayGeometry.setAttribute('jet', new THREE.InstancedBufferAttribute(new Float32Array(sprays), 4));
  sprayGeometry.instanceCount = sprays.length / 4;
  const spray = mesh(sprayGeometry, `
    attribute vec4 jet;
    uniform float time, foam, flow;
    varying vec2 drop;
    varying float life;
    void main() {
      float age = fract(jet.w + time * (1.04 + jet.z * .72));
      float lift = (8. + jet.z * 8.) * age * (1. - age);
      vec3 p = vec3(jet.x + sign(jet.x) * age * (1.3 + jet.z * 4.1), .24 + lift * (.4 + .6 * flow),
                    jet.y - age * (3. + 3. * jet.z));
      vec4 eye = modelViewMatrix * vec4(p, 1.);
      vec2 size = vec2(.23, .48) * (.34 + jet.z) * (1. + age * .45);
      eye.xy += position.xy * size;
      drop = uv * 2. - 1.;
      life = (1. - age) * foam * flow * (.46 + .54 * jet.z);
      gl_Position = projectionMatrix * eye;
    }
  `, `
    varying vec2 drop;
    varying float life;
    void main() {
      float edge = 1. - dot(drop, drop);
      gl_FragColor = vec4(.95, .99, 1., life * smoothstep(0., .90, edge));
      ${finish}
    }
  `, 11);
  spray.frustumCulled = false;

  const sheets = [];
  for (const side of [-1, 1]) {
    sheets.push(band(20, 4, (u, v) => [side * (5.65 + .81 * v + .18 * Math.sin(u * 55)), 3.7 - 4.02 * v, -6.05 + u * 11.75]));
    sheets.push(band(16, 4, (u, v) => [side * (.1 + u * 5.6), 3.48 - 3.8 * v, -7.15 - v * 1.05]));
  }
  const geometry = new THREE.BufferGeometry();
  for (const name of ['position', 'uv']) {
    const values = sheets.flatMap(sheet => Array.from(sheet.attributes[name].array));
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, name === 'position' ? 3 : 2));
  }
  for (const sheet of sheets) sheet.dispose();
  const runoff = mesh(geometry, `
    uniform float time;
    varying vec2 fall;
    void main() {
      fall = uv;
      vec3 p = position;
      p.x += sign(p.x) * uv.y * .19 * sin(uv.x * 185. - time * 12.);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
    }
  `, `
    uniform float time, pour;
    varying vec2 fall;
    void main() {
      float sheets = .43 + .57 * smoothstep(-.42, .65, sin(fall.x * 97.) * sin(fall.x * 193. + fall.y * 2.));
      float flow = .52 + .48 * sin(fall.y * 25. - time * 18. + fall.x * 29.);
      float rim = smoothstep(0., .08, min(fall.x, 1. - fall.x));
      float base = 1. - smoothstep(.4 + .24 * flow, 1., fall.y);
      gl_FragColor = vec4(mix(vec3(.66, .82, .85), vec3(1., 1., .96), flow), pour * rim * base * sheets * (.61 + .39 * flow));
      ${finish}
    }
  `, 12);
  const stream = new THREE.Group(), root = new THREE.Group(), p = tankRoot.position;
  stream.add(water, crest, spray);
  root.add(stream, runoff);
  let last = -Infinity;
  function shoreMask({ geometry }, yaw, surface) {
    const { position, wet } = geometry.attributes, sin = Math.sin(yaw), cos = Math.cos(yaw);
    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i), z = position.getZ(i), a = p.x + x * cos + z * sin, b = p.z - x * sin + z * cos;
      wet.setX(i, field.water(a, b) && !field.deckAt(a, b, surface + .13) ? 1 : 0);
    }
    wet.needsUpdate = true;
  }
  return {
    mesh: root,
    warm(weave) {
      stream.visible = water.visible = crest.visible = spray.visible = runoff.visible = true;
      try { return weave(root); } finally { stream.visible = runoff.visible = false; }
    },
    draw(now, speed) {
      const { phase, surface, wet } = field.ford, active = phase > 0;
      if (!active) { stream.visible = runoff.visible = false; last = -Infinity; return; }
      stream.visible = water.visible = crest.visible = true;
      spray.visible = wet && phase > .27;
      runoff.visible = !wet;
      const yaw = tankRoot.rotation.y + (speed < -.2 ? Math.PI : 0);
      // Water can crest .29m above its sampled level.
      stream.position.set(p.x, surface + .36, p.z);
      stream.rotation.y = yaw;
      if (runoff.visible) { runoff.position.copy(p); runoff.rotation.y = tankRoot.rotation.y; }
      uniforms.time.value = field.clock;
      uniforms.foam.value = Math.min(1, phase * 1.35) * (wet ? 1 : .64);
      uniforms.flow.value = Math.min(1, Math.abs(speed) / 4);
      uniforms.pour.value = wet ? 0 : Math.min(1, phase * 1.5);
      if (now - last < 100) return;
      last = now;
      shoreMask(water, yaw, surface); shoreMask(crest, yaw, surface);
    },
    dispose() { for (const effect of [water, crest, spray, runoff]) { effect.geometry.dispose(); effect.material.dispose(); } },
  };
}

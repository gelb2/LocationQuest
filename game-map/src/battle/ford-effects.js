// 정본: [도하](../../../design/BATTLE-CANON.md#도하)
import * as T from 'three';
import { field } from '../../../game-mode/src/field/hook.js';
import { dampLife, disturbedLife } from './ford.js';
import { pickAtDraw, stageGlsl, stages } from '../render/effect-view.js';
import { depth, finish, noise, traces } from './ford-traces.js';
import { seeRim } from '../render/puff-rim.js';

const patch = 64, metres = .75;
const podEnds = [[2.55, .8], [-2.55, .8], [5.05, -5], [-5.05, -5]];
const mild = new T.Color('#b5c8c6'), white = new T.Color('#edf3e9');

/** 길이가 `size` m인 물의 판. 멀어서 작으면 물의 깊이를 꼭짓점에서 읽고, 더 작으면 움직이는 결 대신 결의 평균을 쓴다. 여유 안에서 섞는다. */
const farOff = size => `near = stageAt(share * ${size.toFixed(1)}, (viewMatrix * modelMatrix[3]).xyz);
      wet = near.x < 1. ? wetness(world) : 0.;`;
const closely = `
  float wetHere() { return near.x <= 0. ? wet : mix(wet, wetness(world), min(1., near.x)); }
  float fine(vec2 p) { return near.y <= 0. ? .5 : mix(.5, grain(p), min(1., near.y)); }
`;

/** 궤도 옆에서 튀는 물방울 104개의 자리. */
function dropShape() {
  const card = new T.PlaneGeometry(1, 1), drops = new T.InstancedBufferGeometry().copy(card);
  card.dispose();
  const jets = [];
  for (let i = 0; i < 104; i++) {
    const seed = (i * .618034) % 1, sign = i % 2 ? 1 : -1;
    jets.push(sign * (2.5 + seed * 3.2), 6.8 - seed * (i % 3 ? 11.4 : 5.9), seed, (i * .381267) % 1);
  }
  drops.setAttribute('jet', new T.InstancedBufferAttribute(new Float32Array(jets), 4));
  drops.instanceCount = jets.length / 4;
  // 옆으로 9.9m, 위로 3.4m, 앞 6.8m에서 뒤 8.6m까지 튄다.
  drops.boundingSphere = new T.Sphere(new T.Vector3(0, 1.4, -.9), 13);
  return drops;
}
/** 물에서 나온 차체 옆과 뒤로 흘러내리는 물줄기. */
function drainShape() {
  const sheet = new T.PlaneGeometry(1, 1, 24, 4), pos = [], tex = [];
  for (const side of [-1, 1]) for (let k = 0; k < 2; k++) {
    const { index, attributes: { uv } } = sheet;
    for (let i = 0; i < index.count; i++) {
      const j = index.getX(i), u = uv.getX(j), v = uv.getY(j);
      const span = k ? u * 5.05 : u * 10.9 - 5.2;
      const high = 2.15 + .26 * Math.sin(span * 2.7) + .21 * Math.cos(span * 4.3);
      pos.push(k ? side * span : side * (5.42 + v * .42), high - v * 2.48, k ? -6.08 - v * .62 : span);
      tex.push(u, v);
    }
  }
  sheet.dispose();
  const drain = new T.BufferGeometry();
  drain.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  drain.setAttribute('uv', new T.Float32BufferAttribute(tex, 2));
  return drain;
}
/** 도하하는 차의 물결, 물보라, 물줄기, 젖은 자국. 로딩 때 `join` 으로 우리 전차와 호위전차를 한 대씩 잇는다. 도형은 함께 쓴다.
 * 차마다 둘레의 물과 지나온 자국을 무리 둘로 나눠 `draw` 로 장면 바로 아래에 세운다. 단계는 한 대의 물이 차지하는 크기로 정하므로, 여러 대와 길게 이어진 자국을 한 무리로 묶지 않는다. */
export function fordEffects(draw) {
  const groups = [], foamColor = { value: mild.clone() }, shapes = {}, cars = [];
  /** `car` 는 `{ root, chassis, ford, share, speed(), live() }` 다. `share` 는 우리 전차에 견준 크기다. */
  function join(car) { const made = carEffects(car, foamColor, shapes); cars.push(made); for (const each of made.groups) { groups.push(each); draw(each); } }
  return {
    /** 장면에 넣은 무리. 차를 이을 때마다 는다. */
    groups, join,
    light(profile) { foamColor.value.set(profile.sky.gradient[2]).lerp(white, Math.min(.86, .27 + profile.sun.intensity / 12)); },
    warm(weave) {
      for (const each of cars) each.show(true);
      try { return Promise.all(groups.map(weave)); } finally { for (const each of cars) each.show(false); }
    },
    draw(now) { for (let i = 0; i < cars.length; i++) cars[i].draw(now); },
    dispose() { for (const each of cars) each.dispose(); for (const name in shapes) shapes[name].dispose(); },
  };
}

function carEffects({ root: tank, chassis, ford, share, speed: speedOf, live }, foamColor, shapes) {
  const pixels = new Uint8Array(patch * patch), bottom = new T.DataTexture(pixels, patch, patch, T.RedFormat);
  bottom.minFilter = bottom.magFilter = T.LinearFilter;
  const maskOrigin = new T.Vector2(Infinity, Infinity);
  const uniforms = {
    time: { value: 0 }, flow: { value: 0 }, foam: { value: 0 }, pour: { value: 0 },
    bottom: { value: bottom }, maskOrigin: { value: maskOrigin }, foamColor, share: { value: share }, tall: { value: 1 }, stageEdges: stages.splash.edges,
  };

  function make(name, geo, vertexShader, fragmentShader, renderOrder) {
    const mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms, vertexShader, fragmentShader });
    const mesh = new T.Mesh(geo, mat);
    mesh.name = name; mesh.renderOrder = renderOrder;
    return seeRim(mesh, () => uniforms.tall);
  }

  const water = make('Ford water', shapes.water ??= new T.PlaneGeometry(21, 25, 24, 30).rotateX(-Math.PI / 2).translate(0, 0, -.8), `
    uniform float time, flow, share, tall;
    varying vec2 point, world, near;
    varying float rising, wet;
    ${noise}
    ${depth}
    ${stageGlsl}
    void main() {
      point = position.xz;
      vec3 p = position;
      float bow = 7.9 - p.x * p.x * .094;
      float roll = grain(vec2(p.x * .59 - time * .33, time * .82));
      float bank = exp(-pow((p.z - bow + (roll - .5) * 1.2) * .65, 2.)) * (1. - smoothstep(3.3, 7.7, abs(p.x)));
      float trough = exp(-dot((p.xz - vec2(.3, -7.2)) / vec2(4.4, 3.9), (p.xz - vec2(.3, -7.2)) / vec2(4.4, 3.9)));
      rising = bank * (.65 + .55 * roll);
      p.y += flow * (rising - .15 * trough);
      vec4 at = modelMatrix * vec4(p, 1.);
      world = at.xz;
      ${farOff(25)}
      gl_Position = projectionMatrix * viewMatrix * at;
    }
  `, `
    uniform float time, flow, foam;
    uniform vec3 foamColor;
    varying vec2 point, world, near;
    varying float rising, wet;
    ${noise}
    ${depth}
    ${closely}
    void main() {
      float coverage = wetHere();
      float outline = dot(point / vec2(9., 10.7), point / vec2(9., 10.7));
      float fringe = 1. - smoothstep(.3, .96, outline + .32 * fine(point * .51 + time * .3));
      if (coverage * fringe * foam < .018) discard;
      vec2 drift = point + vec2(sin(point.y * .4 + time * .85), cos(point.x * .3 - time * .72)) * 1.6;
      float cloud = fine(drift * .39 + time * vec2(.09,-.22));
      float boil = fine(drift * vec2(1.6,.93) - time * vec2(.21,.34));
      float flecks = fine(world * 5.2 + time * .27);
      float lumps = smoothstep(.29, .74, cloud * .61 + boil * .39);
      float froth = smoothstep(.59, .86, cloud * .38 + boil * .45 + flecks * .17);
      float breakUp = smoothstep(.26, .67, fine(drift * vec2(1.19, 1.9)));
      float crest = rising * flow * breakUp;
      float plunge = (1. - smoothstep(-9., -4., point.y)) * (1. - smoothstep(1.6, 4.6, abs(point.x)));
      vec3 muddy = mix(vec3(.25, .28, .23), vec3(.46, .34, .17), lumps);
      muddy = mix(muddy, vec3(.09,.18,.17), plunge * .68);
      vec3 color = mix(muddy, foamColor, min(.98, froth * .82 + crest * .84));
      float alpha = fringe * foam * coverage * (.08 + .51 * lumps + .33 * froth + crest * .42);
      gl_FragColor = vec4(color, min(.92, alpha));
      ${finish}
    }
  `, 9);

  shapes.drops ??= dropShape();
  const spray = make('Ford spray', shapes.drops, `
    attribute vec4 jet;
    uniform float time, foam, flow, share, tall;
    varying vec2 drop, world;
    varying float life, near, wet;
    ${stageGlsl}
    ${depth}
    void main() {
      float age = fract(jet.w + time * (.67 + jet.z * .92));
      vec3 p = vec3(jet.x + sign(jet.x) * age * (1.1 + jet.z * 3.1), .1 + (3. + 7. * jet.z) * age * (1. - age) * flow, jet.y - age * (1. + jet.z * 3.));
      vec4 at = modelMatrix * vec4(p, 1.);
      vec4 eye = viewMatrix * at;
      // 아주 작은 방울은 물의 깊이를 꼭짓점에서 한 번만 읽는다.
      near = stageAt(share * .42 * (.28 + jet.z) * (.64 + age), eye.xyz).y;
      vec2 corner = position.xy * share * vec2(.19, .42) * (.28 + jet.z) * (.64 + age);
      eye.xy += corner;
      world = at.xz + corner.x * vec2(viewMatrix[0].x, viewMatrix[2].x)
                    + corner.y * vec2(viewMatrix[0].y, viewMatrix[2].y);
      wet = near < 1. ? wetness(world) : 0.;
      life = (1. - age) * foam * flow * (.31 + .42 * jet.z);
      drop = uv * 2. - 1.;
      gl_Position = projectionMatrix * eye;
    }
  `, `
    uniform vec3 foamColor;
    varying vec2 drop, world;
    varying float life, near, wet;
    ${depth}
    void main() {
      float feather = 1. - abs(drop.x + .33 * drop.y) * 1.1 - drop.y * drop.y;
      float cover = (near <= 0. ? wet : mix(wet, wetness(world), min(1., near))) * life * smoothstep(0., .92, feather);
      if (cover < .008) discard;
      gl_FragColor = vec4(foamColor, cover);
      ${finish}
    }
  `, 10);

  const runoff = make('Ford runoff', shapes.drain ??= drainShape(), `
    uniform float share, tall;
    varying vec2 falling, world, near;
    varying float wet;
    ${depth}
    ${stageGlsl}
    void main() {
      falling = uv;
      vec4 at = modelMatrix * vec4(position, 1.);
      world = at.xz;
      ${farOff(10.9)}
      gl_Position = projectionMatrix * viewMatrix * at;
    }
  `, `
    uniform vec3 foamColor;
    uniform float time, pour;
    varying vec2 falling, world, near;
    varying float wet;
    ${noise}
    ${depth}
    ${closely}
    void main() {
      float coverage = wetHere();
      if (coverage <= 0.) discard;
      float strands = pow(fine(vec2(falling.x * 85., 1.5)), 2.) * smoothstep(.24, .6, fine(vec2(falling.x * 16., 3.8)));
      float flow = fine(vec2(falling.x * 39., falling.y * 6. - time * 13.));
      float edges = smoothstep(0., .095, min(falling.x, 1. - falling.x));
      float base = 1. - smoothstep(.24 + .48 * flow, 1., falling.y);
      gl_FragColor = vec4(mix(vec3(.28,.28,.22), foamColor, .72 + flow * .28), coverage * pour * strands * base * edges * (.44 + .55 * flow));
      ${finish}
    }
  `, 12);

  const wake = traces(uniforms, false), damp = traces(uniforms, true);
  const around = new T.Group(), behind = new T.Group(), stream = new T.Group(), p = tank.position;
  stream.scale.setScalar(share); runoff.scale.setScalar(share);
  around.add(stream, runoff); behind.add(wake.mesh, damp.mesh);
  stream.add(water, spray);
  for (const effect of [water, spray, runoff]) pickAtDraw(effect, stages.splash.end, 20);
  stream.visible = runoff.visible = false;

  let updated = -Infinity, last = 0, foam = 0, flow = 0, lastWake = -Infinity, lastMark = -Infinity, drip = -Infinity, wetBefore = false;
  function sample(now) {
    const x = Math.floor(p.x / metres - patch / 2) * metres, z = Math.floor(p.z / metres - patch / 2) * metres;
    if (now - updated < 120 || x === maskOrigin.x && z === maskOrigin.y && now - updated < 700) return;
    maskOrigin.set(x, z); updated = now;
    for (let j = 0; j < patch; j++) for (let i = 0; i < patch; i++) {
      const deep = field.waterDepth(x + (i + .5) * metres, z + (j + .5) * metres);
      pixels[j * patch + i] = Math.round(Math.min(3, Math.max(0, 1 + deep)) * 85);
    }
    bottom.needsUpdate = true;
  }
  function stamp(time, yaw) {
    const sin = Math.sin(yaw), cos = Math.cos(yaw);
    for (const [ax, az] of podEnds) {
      const lx = ax * share, lz = az * share, x = p.x + lx * cos + lz * sin, z = p.z - lx * sin + lz * cos;
      if (field.waterDepth(x, z) >= 0) continue;
      const y = field.land(x, z);
      if (Math.abs(y - p.y) > 2.2) continue;
      const xx = field.land(x + cos, z - sin), zz = field.land(x + sin, z + cos);
      damp.add(x, y + .046, z, time, yaw, xx - y, zz - y, dampLife);
    }
  }
  return {
    groups: [around, behind],
    show(on) { stream.visible = runoff.visible = wake.mesh.visible = damp.mesh.visible = on; },
    draw(now) {
      const { phase, surface, wet } = ford, speed = speedOf(), time = field.clock, dt = Math.min(.12, time - last);
      const yaw = tank.rotation.y + (speed < -.2 ? Math.PI : 0);
      last = time;
      if (wetBefore && !wet) drip = time;
      wetBefore = wet;
      const moving = Math.min(1, Math.abs(speed) / 4.2);
      flow += ((wet ? moving : 0) - flow) * (1 - Math.exp(-dt * (moving > flow ? 4.2 : 1.6)));
      foam += ((wet ? phase * (.10 + .90 * moving) : 0) - foam) * (1 - Math.exp(-dt * (wet ? 2.3 : 3.2)));
      uniforms.time.value = time;
      uniforms.flow.value = flow;
      uniforms.foam.value = foam;
      uniforms.pour.value = Math.max(0, 1 - (time - drip) / 2.7);
      stream.visible = foam > .025 && phase > 0;
      spray.visible = wet && flow > .14;
      runoff.visible = live() && !wet && uniforms.pour.value > 0;
      if (stream.visible) { stream.position.set(p.x, surface + .24, p.z); stream.rotation.y = yaw; }
      if (runoff.visible) { runoff.position.copy(p); runoff.quaternion.multiplyQuaternions(tank.quaternion, chassis.quaternion); }
      if (wet && moving > .18 && time > lastWake + .27) {
        const sin = Math.sin(yaw), cos = Math.cos(yaw), stagger = Math.sin(time * 19) * 1.7 * share, back = 3.8 * share;
        wake.add(p.x - back * sin + stagger * cos, surface + .13, p.z - back * cos - stagger * sin, time, yaw, 0, 0, disturbedLife(speed));
        lastWake = time;
      }
      if (runoff.visible && Math.abs(speed) > .6 && time > lastMark + .24) { stamp(time, tank.rotation.y); lastMark = time; }
      wake.draw(time); damp.draw(time);
      if (stream.visible || runoff.visible || wake.mesh.visible) sample(now);
    },
    dispose() {
      for (const effect of [water, spray, runoff]) effect.material.dispose();
      wake.dispose(); damp.dispose(); bottom.dispose();
    },
  };
}

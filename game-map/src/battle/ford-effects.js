import * as THREE from 'three';
import { tankRoot } from '../../../game-mode/src/tank/hull.js';
import { field } from '../../../game-mode/src/field/hook.js';

export function fordEffects() {
  const geometry = new THREE.PlaneGeometry(36, 37, 14, 14).rotateX(-Math.PI / 2).translate(0, 0, -6.5);
  const positions = geometry.attributes.position, mask = new THREE.BufferAttribute(new Float32Array(positions.count), 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('wet', mask);
  const uniforms = { time: { value: 0 }, flow: { value: 0 }, foam: { value: 0 }, pour: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms,
    vertexShader: `
      attribute float wet;
      varying vec2 point;
      varying float cover;
      void main() {
        point = position.xz;
        cover = wet;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      uniform float time, flow, foam, pour;
      varying vec2 point;
      varying float cover;
      void main() {
        float x = abs(point.x), z = point.y;
        float ripple = sin(point.x * 3.3 + z * 1.9 - time * 6.) * sin(point.x * 5.3 - z * 2.2 + time * 4.);
        float bow = z - (7.8 - x * .45 - x * x * .11);
        float surge = (1. - smoothstep(.2, 1.8, abs(bow + ripple * .45))) *
                      (1. - smoothstep(4.4, 7.2, x)) * smoothstep(.1, 3., z);
        float back = clamp(-z, 0., 25.);
        float arms = x - (1.9 + back * .53);
        float wake = (1. - smoothstep(.2, 1.25, abs(arms + sin(back * .9 - time * 3.) * .55))) *
                     smoothstep(.0, 4., back) * (1. - smoothstep(10., 25., back));
        float impact = (1. - smoothstep(1.5, 4.2, x)) * (1. - smoothstep(.5, 5.5, abs(z - 1.5)));
        float drain = (1. - smoothstep(.7, 1.6, abs(x - 4.1))) *
                      smoothstep(1.5, 6., -z) * (1. - smoothstep(7., 12., -z));
        float alpha = cover * (foam * (surge * .64 + wake * .63 * flow + impact * .65) *
                     (.47 + .53 * smoothstep(-.25, .55, ripple)) + pour * drain * .48 * max(0., ripple));
        if (alpha < .018) discard;
        gl_FragColor = vec4(mix(vec3(.62, .78, .78), vec3(.93, .96, .90), surge + impact), alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const water = new THREE.Mesh(geometry, material), p = tankRoot.position;
  const drainGeometry = new THREE.BufferGeometry();
  const drops = [];
  for (const side of [-1, 1]) for (const z of [-4.7, -3.2, -1.7, -.1, 2.5, 3.8]) {
    const x = side * (Math.abs(z) < 3 ? 5.05 : 4.6);
    drops.push(x, 3.5, z - .18, x, .25, z - .32, x, .25, z + .32, x, 3.5, z - .18, x, .25, z + .32, x, 3.5, z + .18);
  }
  drainGeometry.setAttribute('position', new THREE.Float32BufferAttribute(drops, 3));
  const drainMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms,
    vertexShader: `
      varying vec3 point;
      void main() { point = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }
    `,
    fragmentShader: `
      uniform float time, pour;
      varying vec3 point;
      void main() {
        float stream = smoothstep(.05, .85, sin(point.y * 11. + time * 18. + point.z * 6.));
        gl_FragColor = vec4(.83, .91, .87, pour * stream * smoothstep(.25, 1.1, point.y) * .57);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const runoff = new THREE.Mesh(drainGeometry, drainMaterial);
  runoff.visible = false; runoff.renderOrder = 10;
  const mesh = new THREE.Group();
  mesh.add(water, runoff);
  water.visible = false; water.renderOrder = 9;
  let last = -Infinity;
  return {
    mesh,
    warm(weave) {
      water.visible = runoff.visible = true;
      try { return weave(mesh); } finally { water.visible = runoff.visible = false; }
    },
    draw(now, speed) {
      const { phase, surface, wet } = field.ford;
      const active = phase > 0;
      water.visible = active;
      runoff.visible = active && !wet;
      if (!active) return;
      water.position.set(p.x, surface + .11, p.z);
      const yaw = tankRoot.rotation.y + (speed < -.2 ? Math.PI : 0);
      water.rotation.y = yaw;
      if (runoff.visible) { runoff.position.copy(p); runoff.rotation.y = tankRoot.rotation.y; }
      uniforms.time.value = field.clock;
      uniforms.foam.value = phase * (wet ? 1 : .45);
      uniforms.flow.value = Math.min(1, Math.abs(speed) / 3.5);
      uniforms.pour.value = wet ? 0 : phase;
      if (now - last < 100) return;
      last = now;
      const sin = Math.sin(yaw), cos = Math.cos(yaw);
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i), z = positions.getZ(i), a = p.x + x * cos + z * sin, b = p.z - x * sin + z * cos;
        mask.setX(i, field.water(a, b) && !field.deckAt(a, b, surface + .13) ? 1 : 0);
      }
      mask.needsUpdate = true;
    },
    dispose() { geometry.dispose(); material.dispose(); drainGeometry.dispose(); drainMaterial.dispose(); },
  };
}

import * as THREE from 'three';

const keepAlpha = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

/** Marks the chosen place: rings on its ground and a shaft of light over it. */
export function makeBeacon(scene, ground) {
  const uniforms = { seconds: { value: 0 }, tint: { value: new THREE.Color('#ffc23d') } };
  const layer = (geometry, fragment) => {
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
      name: 'Place mark', ...keepAlpha, uniforms, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 at; varying vec3 face; void main() { at = uv; face = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 at; varying vec3 face; uniform float seconds; uniform vec3 tint; void main() { float light; ${fragment} gl_FragColor = vec4(tint * light, 1.); }`,
    }));
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    return mesh;
  };
  const disc = new THREE.CircleGeometry(5.4, 40).rotateX(-Math.PI / 2);
  const rings = layer(disc, `
    float away = length(at - .5) * 2., wave = fract(seconds * .38);
    light = smoothstep(.07, .0, abs(away - .52)) * 1.1 + smoothstep(.10, 0., abs(away - wave)) * (1. - wave) * .8 + (1. - smoothstep(.0, .52, away)) * .16;`);
  const shaft = layer(new THREE.CylinderGeometry(.5, .28, 7, 14, 1, true).translate(0, 3.5, 0), `
    light = pow(max(0., 1. - at.y), 1.2) * pow(abs(normalize(face).z), 2.) * (.42 + .08 * sin(seconds * 1.7 - at.y * 5.));`);
  rings.material.polygonOffset = true;
  rings.material.polygonOffsetFactor = -4;
  rings.material.polygonOffsetUnits = -30;
  const group = new THREE.Group();
  group.add(rings, shaft);
  group.visible = false;
  scene.add(group);
  let chosen = false;
  return {
    show([x, z]) {
      group.position.set(x, ground(x, z) + .15, z);
      const rise = [ground(x + 3, z) - ground(x - 3, z), ground(x, z + 3) - ground(x, z - 3)];
      rings.rotation.set(Math.atan2(rise[1], 6), 0, Math.atan2(rise[0], 6));
      chosen = true;
    },
    hide() { chosen = false; },
    /** A place that fills the picture needs no mark, and neither do the battle and the flight: `hidden` puts it out. */
    draw(hidden) { group.visible = chosen && !hidden; },
    tick(seconds) { uniforms.seconds.value = seconds; },
    dispose() {
      for (const mesh of group.children) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      group.removeFromParent();
    },
  };
}

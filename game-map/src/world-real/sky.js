import * as THREE from 'three';

export function riverSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      horizon: { value: new THREE.Color() },
      zenith: { value: new THREE.Color() },
      sunDirection: { value: new THREE.Vector3() },
      sunColor: { value: new THREE.Color() },
      cloudLight: { value: new THREE.Color() },
    },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      varying vec3 direction;
      uniform vec3 horizon, zenith, sunDirection, sunColor, cloudLight;
      float hash21(vec2 p) {
        return fract(sin(dot(p, vec2(16.473, 43.159))) * 35274.815);
      }
      float noise(vec2 p) {
        vec2 a = floor(p), g = fract(p);
        g = g*g*(3.-2.*g);
        return mix(mix(hash21(a), hash21(a+vec2(1.,0.)), g.x),
          mix(hash21(a+vec2(0.,1.)), hash21(a+vec2(1.,1.)), g.x), g.y);
      }
      void main() {
        vec3 dir = normalize(direction);
        float high = smoothstep(-.10,.58,dir.y);
        vec3 sky = mix(horizon,zenith,high);
        float sunAim = max(0.,dot(dir,sunDirection));
        sky += sunColor * (pow(sunAim,5.)*.16 + pow(sunAim,28.)*.20 + pow(sunAim,500.)*.9);
        vec2 plane = dir.xz / (max(0.,dir.y) + .16) * vec2(2.4,3.9);
        float strata = noise(plane)*.58 + noise(plane*2.2+3.)*.29 + noise(plane*4.)*.13;
        float cloud = smoothstep(.50,.72,strata) * smoothstep(.015,.20,dir.y) * .62;
        sky = mix(sky,cloudLight,cloud);
        gl_FragColor = vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1420, 32, 14), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -20;
  return {
    mesh,
    follow(camera) { mesh.position.copy(camera.position); },
    light(p, dusk) {
      const u = material.uniforms;
      u.horizon.value.set(p.fog);
      u.zenith.value.set(p.sky.gradient[0]);
      u.sunDirection.value.set(...p.sun.position).normalize();
      u.sunColor.value.set(p.sun.color);
      u.cloudLight.value.set(dusk ? '#baa4a3' : '#e0e2d6');
    },
  };
}

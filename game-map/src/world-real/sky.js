import * as THREE from 'three';
import { seenSun } from '../lighting.js';

export const skyGradient = `
  vec3 openSky(vec3 dir, vec3 horizon, vec3 zenith, vec3 sunDirection, vec3 sunColor, float flight) {
    float high = mix(smoothstep(-.10,.58,dir.y), smoothstep(-.025,.23,dir.y), flight);
    float sunAim = max(0., dot(dir,sunDirection));
    return mix(horizon, zenith, high) + sunColor *
      (pow(sunAim,5.)*mix(.16, .09, flight)*(1.-.9*high) + pow(sunAim,28.)*.20 + pow(sunAim,500.)*.9);
  }`;

export function riverSky() {
  const material = new THREE.ShaderMaterial({
    name: 'River sky', side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      horizon: { value: new THREE.Color() },
      zenith: { value: new THREE.Color() },
      sunDirection: { value: new THREE.Vector3() },
      sunColor: { value: new THREE.Color() },
      cloudLight: { value: new THREE.Color() },
      flight: { value: 0 },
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
      uniform float flight;
      float hash21(vec2 p) {
        return fract(sin(dot(p, vec2(16.473, 43.159))) * 35274.815);
      }
      float noise(vec2 p) {
        vec2 a = floor(p), g = fract(p);
        g = g*g*(3.-2.*g);
        return mix(mix(hash21(a), hash21(a+vec2(1.,0.)), g.x),
          mix(hash21(a+vec2(0.,1.)), hash21(a+vec2(1.,1.)), g.x), g.y);
      }
      float heap(vec2 p) {
        float shape = noise(p) * .50 + noise(p * 2.07 + 7.) * .25;
        return shape + noise(p * 4.3 - 3.) * .13 + noise(p * 8.9 + 1.7) * .08 + noise(p * 18.) * .04;
      }
      ${skyGradient}
      void main() {
        vec3 dir = normalize(direction);
        vec3 sky = openSky(dir, horizon, zenith, sunDirection, sunColor, flight);
        float sunAim = max(0.,dot(dir,sunDirection));
        // Heaped clouds: a broad shape eaten away by finer noise, lit on the side that faces the sun.
        vec2 plane = dir.xz / (max(0.,dir.y) + .14) * vec2(1.5,2.1);
        vec2 toSun = normalize(sunDirection.xz) * .16;
        float cover = heap(plane), lit = heap(plane + toSun);
        float edge = smoothstep(.015,.22,dir.y);
        float body = smoothstep(.49,.66,cover) * edge;
        vec3 puff = mix(cloudLight, mix(horizon, zenith, .35) * .86, clamp((lit - .52) * 2.6, 0., .8));
        sky = mix(sky, puff + sunColor * pow(sunAim, 6.) * .25, body * .88);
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
    light(p) {
      const u = material.uniforms;
      u.flight.value = p.sky.flight ?? 0;
      u.horizon.value.set(p.sky.horizon ?? p.fog);
      u.zenith.value.set(p.sky.gradient[0]);
      u.sunDirection.value.set(...seenSun(p)).normalize();
      u.sunColor.value.set(p.sun.color);
      u.cloudLight.value.set(p.cloud);
    },
  };
}

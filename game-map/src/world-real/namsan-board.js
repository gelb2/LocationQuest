import * as THREE from 'three';
import { towerSite } from './street-buildings/namsan-tower.js';

const half = 1000, bottom = -42;

export function namsanBoard(index, frame) {
  const [east, north] = index.regions.namsan;
  const x = towerSite[0] - east, z = north - towerSite[1];
  const ids = frame.around(x, z, Math.SQRT2 * half).filter(({ id }) => {
    const [u, v] = frame.middle(id);
    return Math.max(Math.abs(u - x), Math.abs(v - z)) < half + frame.half;
  }).map(({ id }) => id);
  const planes = [
    new THREE.Plane(new THREE.Vector3(1, 0, 0), half - x),
    new THREE.Plane(new THREE.Vector3(-1, 0, 0), half + x),
    new THREE.Plane(new THREE.Vector3(0, 0, 1), half - z),
    new THREE.Plane(new THREE.Vector3(0, 0, -1), half + z),
  ];
  return { ids, planes, center: new THREE.Vector3(x, 45, z), base: new THREE.Vector4(x, bottom, z, half) };
}

// One indexed strip per edge. Share a material and keep each corner sharp.
export function boardSides({ center }, ground) {
  const vertices = [], uv = [], indices = [];
  const corners = [[-half,-half], [half,-half], [half,half], [-half,half]];
  const steps = 500;
  for (let face = 0; face < 4; face++) {
    const [a, b] = corners[face], [c, d] = corners[(face + 1) % 4];
    for (let i = 0; i <= steps; i++) {
      const x = center.x + a + (c - a) * i / steps, z = center.z + b + (d - b) * i / steps;
      const top = ground(x, z) + .8, k = vertices.length / 3;
      vertices.push(x, bottom, z, x, top, z);
      uv.push(0, face % 2, 1, face % 2);
      if (i) indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  const material = new THREE.ShaderMaterial({
    vertexShader: `
      varying vec4 strata;
      void main() {
        strata = vec4(position.x + position.z, position.y - (${bottom.toFixed(1)}), uv);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec4 strata;
      void main() {
        float x = strata.x, h = strata.y;
        float grit = fract(52.98292 * fract(dot(strata.xy, vec2(.06711, .00584)))) - .5;
        float seam = sin(x * .021) + .45 * sin(x * .071) + .3 * grit;
        float layer = strata.z + .024 * seam;
        vec3 earth = mix(vec3(.070,.045,.040), vec3(.114,.076,.060), smoothstep(.31,.36,layer));
        earth = mix(earth, vec3(.171,.121,.081), smoothstep(.66,.70,layer));
        earth *= (.9 + .18 * strata.w) * (1. + .12 * grit + .046 * sin(h * 1.6 + seam));
        gl_FragColor = vec4(mix(vec3(.023,.029,.040), earth, smoothstep(10.,14.,h)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(geometry, material);
}

// 정본: [하늘](../../../design/RENDERING-STRATEGY-CANON.md#하늘)
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { seenSun } from '../lighting.js';

export const skyGradient = `
  vec3 openSky(vec3 dir, vec3 horizon, vec3 zenith, vec3 sunDirection, vec3 sunColor) {
    float high = smoothstep(-.10,.58,dir.y);
    float sunAim = max(0., dot(dir,sunDirection));
    return mix(horizon, zenith, high) + sunColor *
      (pow(sunAim,5.)*.16*(1.-.9*high) + pow(sunAim,28.)*.20 + pow(sunAim,500.)*.9);
  }`;

/** 구름의 두께. 소음 다섯 겹이고, 화면이 아니라 로딩 때 `cloudPicture` 만 센다. */
const heap = `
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
      }`;
/** 구름판에서 하늘이 읽는 자리의 끝. 이보다 먼 자리는 지평선이라 구름이 옅어져 없다(`edge`). 가장 잔 겹의 한 칸에 네 화소가 든다. */
const reach = [9.9, 13.8], picture = [1536, 2048];
/** 그림에 담는 두께의 범위. 구름의 가장자리(.49~.66)와 그늘(.52~.83)이 이 안에 든다. */
const thin = .48, thick = .84;
const vec = values => `vec2(${values.map(value => value.toFixed(1)).join(', ')})`;

/** 구름의 두께를 그림 한 장(1536×2048, 화소마다 1바이트)에 굽는다. 월드를 열 때 한 번이다. */
function cloudPicture(renderer) {
  const target = new THREE.WebGLRenderTarget(...picture, { format: THREE.RedFormat, depthBuffer: false });
  const quad = new FullScreenQuad(new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 1., 1.); }',
    fragmentShader: `${heap}
      void main() { gl_FragColor = vec4((heap((gl_FragCoord.xy / ${vec(picture)} * 2. - 1.) * ${vec(reach)}) - ${thin}) / ${(thick - thin).toFixed(2)}); }`,
  }));
  const before = renderer.getRenderTarget();
  renderer.setRenderTarget(target);
  quad.render(renderer);
  renderer.setRenderTarget(before);
  quad.material.dispose();
  quad.dispose();
  return target;
}

/** `renderer` 가 없으면 구름을 굽지 않는다. 하늘을 그리지 않는 판이 그렇게 부른다. */
export function riverSky(renderer) {
  const clouds = renderer && cloudPicture(renderer);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      horizon: { value: new THREE.Color() },
      zenith: { value: new THREE.Color() },
      sunDirection: { value: new THREE.Vector3() },
      sunColor: { value: new THREE.Color() },
      cloudLight: { value: new THREE.Color() },
      overcast: { value: 0 },
      clouds: { value: clouds?.texture ?? null },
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
      uniform sampler2D clouds;
      // 흐린 날에는 구름의 문턱을 낮춰 하늘을 덮고 해를 가린다(weather-light.js).
      uniform float overcast;
      // How thick the clouds are over a place of their plane, from the picture made when the world opened.
      float heap(vec2 p) { return texture2D(clouds, p / ${vec(reach.map(value => value * 2))} + .5).r * ${(thick - thin).toFixed(2)} + ${thin}; }
      ${skyGradient}
      void main() {
        vec3 dir = normalize(direction);
        vec3 sunlit = sunColor * (1. - overcast * .85);
        vec3 sky = openSky(dir, horizon, zenith, sunDirection, sunlit);
        float sunAim = max(0.,dot(dir,sunDirection));
        // Heaped clouds: a broad shape eaten away by finer noise, lit on the side that faces the sun.
        vec2 plane = dir.xz / (max(0.,dir.y) + .14) * vec2(1.5,2.1);
        vec2 toSun = normalize(sunDirection.xz) * .16;
        float cover = heap(plane), lit = heap(plane + toSun);
        float edge = smoothstep(.015,.22,dir.y);
        float body = smoothstep(.49 - overcast * .17, .66 - overcast * .17, cover) * edge;
        vec3 puff = mix(cloudLight, mix(horizon, zenith, .35) * .86, clamp((lit - .52) * 2.6, 0., .8));
        sky = mix(sky, puff + sunlit * pow(sunAim, 6.) * .25, body * .88);
        gl_FragColor = vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1420, 32, 14), material);
  mesh.name = 'Impostor sky';
  // 불투명한 것(0)의 뒤, 뒤의 색에 섞어 그리는 가는 것(thin-parts.js 의 1)의 앞이다. 하늘의 반지름은 능선보다 가까우므로 깊이의 범위를 가장 먼 값 하나로 눌러,
  // 아무것도 그리지 않은 화소에만 칠한다. 하늘은 깊이를 적지 않아 뒤의 단계가 읽는 깊이도 같다.
  mesh.renderOrder = .5;
  mesh.onBeforeRender = ({ getContext }) => getContext().depthRange(1, 1);
  mesh.onAfterRender = ({ getContext }) => getContext().depthRange(0, 1);
  return {
    mesh,
    dispose() { clouds?.dispose(); },
    follow(camera) { mesh.position.copy(camera.position); },
    light(p) {
      const u = material.uniforms;
      u.horizon.value.set(p.fog);
      u.zenith.value.set(p.sky.gradient[0]);
      u.sunDirection.value.set(...seenSun(p)).normalize();
      u.sunColor.value.set(p.sun.color);
      u.cloudLight.value.set(p.cloud);
      u.overcast.value = p.overcast ?? 0;
    },
  };
}

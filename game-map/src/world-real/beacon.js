// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { gone, markCovered, markScale, markStage, picture, under } from './mark-stage.js';
import { ofMainEye } from './stage-pick.js';
import { markMoving } from './static-cache.js';

const keepAlpha = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
/** 고리의 반지름, 빛기둥의 키와 위아래 반지름(m). */
const wide = 5.4, tall = 7, crown = .5, foot = .28;
const ringsLight = `
    float away = length(at - .5) * 2., wave = fract(seconds * .38);
    light = (1. - smoothstep(.0, .07, abs(away - .52))) * 1.1 + (1. - smoothstep(0., .10, abs(away - wave))) * (1. - wave) * .8 + (1. - smoothstep(.0, .52, away)) * .16;`;
/** `toEye` 는 옆면이 눈을 보는 만큼이다. */
const shaftLight = 'light = pow(max(0., 1. - at.y), 1.2) * pow(abs(toEye), 2.) * (.42 + .08 * sin(seconds * 1.7 - at.y * 5.));';
const plainVertex = 'varying vec2 at; varying vec3 face; void main() { at = uv; face = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';

/** 임포스터: 땅에 누운 네모 하나와, 세로 줄을 축으로 눈을 보는 네모 하나. 원기둥의 앞뒤 두 겹은 두 배의 빛으로 낸다. */
function cardShape() {
  const disc = new THREE.PlaneGeometry(wide * 2, wide * 2).rotateX(-Math.PI / 2), shaft = new THREE.PlaneGeometry(2, tall).translate(0, tall / 2, 0);
  shaft.attributes.position.array.forEach((value, i, array) => { if (i % 3 === 0) array[i] = value * (array[i + 1] > 1 ? crown : foot); });
  for (const [shape, upright] of [[disc, 0], [shaft, 1]]) shape.setAttribute('upright', new THREE.Float32BufferAttribute(new Array(4).fill(upright), 1));
  const card = mergeGeometries([disc, shaft]);
  disc.dispose(); shaft.dispose();
  // 세운 네모는 어느 쪽으로도 돌아선다.
  card.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, tall / 2, 0), Math.hypot(wide, tall));
  return card;
}

/** Marks the chosen place: rings on its ground and a shaft of light over it. `pictureTall()` is the height of the picture in pixels. */
export function makeBeacon(scene, ground, pictureTall) {
  const uniforms = { seconds: { value: 0 }, tint: { value: new THREE.Color('#ffc23d') }, slope: { value: new THREE.Matrix4() } }, group = markMoving(new THREE.Group());
  const lit = (vertexShader, light) => new THREE.ShaderMaterial({
    ...keepAlpha, uniforms, side: THREE.DoubleSide, vertexShader,
    fragmentShader: `varying vec2 at; varying vec3 face; uniform float seconds; uniform vec3 tint; void main() { float light; ${light} gl_FragColor = vec4(tint * light, 1.); }`,
  });
  const onGround = material => Object.assign(material, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -30 });
  const rings = onGround(lit(plainVertex, ringsLight)), shaft = lit(plainVertex, `float toEye = normalize(face).z; ${shaftLight}`);
  // `face` 에는 세운 네모인지, 가운데에서 옆으로 떨어진 몫, 눈이 내려다보는 만큼을 싣는다.
  const card = onGround(lit(`attribute float upright; uniform mat4 slope; varying vec2 at; varying vec3 face;
    void main() {
      vec3 back = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
      vec2 beside = normalize(vec2(back.z, -back.x) + vec2(1e-5, 0.));
      vec3 spot = upright > .5 ? vec3(beside.x * position.x, position.y, beside.y * position.x) : (slope * vec4(position, 1.)).xyz;
      at = uv; face = vec3(upright, uv.x * 2. - 1., length(back.xz));
      gl_Position = projectionMatrix * modelViewMatrix * vec4(spot, 1.);
    }`, `if (face.x > .5) { float toEye = sqrt(max(0., 1. - face.y * face.y)) * face.z; ${shaftLight} light *= 2.; }
    else { ${ringsLight} light *= step(away, 1.); }`));
  const disc = segments => new THREE.CircleGeometry(wide, segments).rotateX(-Math.PI / 2), tube = segments => new THREE.CylinderGeometry(crown, foot, tall, segments, 1, true).translate(0, tall / 2, 0);
  let hidden = false, stage, chosen = false;
  const layer = (name, geometry, material) => {
    const mesh = new THREE.Mesh(geometry, material), inView = mesh.intersectsFrustum;
    mesh.name = name;
    mesh.renderOrder = 3;
    mesh.intersectsFrustum = frustum => !(hidden && ofMainEye(frustum)) && inView.call(mesh, frustum);
    group.add(mesh);
    return mesh;
  };
  /** 단계마다 그리는 메시. 고리의 밝기는 화소마다 거리로 셈하므로 테두리를 이루는 변이 줄어도 그림이 같다. */
  const near = [layer('Place mark rings', disc(40), rings), layer('Place mark shaft', tube(14), shaft)], plain = [layer('Place mark rings', disc(16), rings), layer('Place mark shaft', tube(8), shaft)];
  const forms = [near, plain, [layer('Impostor mark place', cardShape(), card)]];
  group.visible = false;
  scene.add(group);
  return {
    show([x, z]) {
      group.position.set(x, ground(x, z) + .15, z);
      const rise = [ground(x + 3, z) - ground(x - 3, z), ground(x, z + 3) - ground(x, z - 3)];
      for (const [mesh] of [near, plain]) mesh.rotation.set(Math.atan2(rise[1], 6), 0, Math.atan2(rise[0], 6));
      uniforms.slope.value.makeRotationFromEuler(near[0].rotation);
      chosen = true;
    },
    hide() { chosen = false; },
    /** A place that fills the picture needs no mark, and neither do the battle and the flight: `off` puts it out. `camera` 는 단계를 고르고 건물에 가렸는지 묻는 눈이다. */
    draw(off, camera) {
      group.visible = chosen && !off;
      if (!group.visible) return;
      const { x, y, z } = group.position, below = under(camera, y);
      stage = markStage(stage, camera, markScale(camera, pictureTall), wide * 2, Math.max(0, group.position.distanceTo(camera.position) - wide), Math.max(0, Math.hypot(x - below.x, z - below.z) - wide));
      hidden = markCovered(camera, x - wide, y - wide, z - wide, x + wide, y + tall, z + wide);
      forms.forEach((meshes, i) => { for (const mesh of meshes) mesh.visible = stage !== gone && i === Math.min(stage, picture); });
    },
    tick(seconds) { uniforms.seconds.value = seconds; },
    dispose() {
      for (const { geometry } of group.children) geometry.dispose();
      for (const material of [rings, shaft, card]) material.dispose();
      group.removeFromParent();
    },
  };
}

// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 멀리 있는 적과 잔해를 미리 찍은 그림 한 장(임포스터)으로 바꿔 그린다. 재는 도구라 찍을 때의 해와 처음 자세를 그대로 쓴다. 회전 날개의 흐린 판, 분사 불꽃, 항법등, 체력 막대, 그림자는 게임이 그리던 대로 둔다.
import * as T from 'three';
import { applyScorchedWreckMaterials, enemyGroup } from '../../../../game-mode/src/enemies/assets.js';
import { fleet } from '../../../../game-mode/src/enemies/units/index.js';
import { camera, scene as battleScene } from '../../battle/scene.js';
import { gunDetail } from '../../battle/unit-copy.js';
import { unitLayer } from '../../shared/unit-layers.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:unit-cards');
/** 그림 한 벌은 여덟 방향을 세 높이에서 찍은 스물네 칸이고, 한 칸은 64화소다. 한 판에는 네 벌씩 줄을 짓는다. `bright` 는 8비트에 담는 가장 밝은 값이다. */
const tile = 64, sides = 8, rises = [.1, .5, .9], wide = tile * sides, tall = tile * rises.length, across = 4, bright = 4, capacity = 256;
/** 화면에서 이 길이(화소)보다 작으면 그림으로 바꾼다. 게임이 가장 단순한 LOD로 넘어가는 크기와 같고, 한 번 바꾼 것은 7.5% 넘게 벗어나야 되돌린다. */
export const edge = 80;

const right = new T.Vector3(), up = new T.Vector3(), eye = new T.Vector3(), middle = new T.Vector3(), axes = [0, 1, 2].map(() => new T.Vector3());
/** 조각의 자리 `place` 에 둔 중심 `centre`, 반지름 `reach` 의 조각을 `from` 에서 볼 때 쓸 칸을 고르고, 눈을 바라보는 판의 행렬을 적는다. 판은 조각만큼 앞에 세워 아랫부분이 땅에 묻히지 않게 한다. */
export function face(out, place, centre, reach, from) {
  place.extractBasis(...axes);
  const grown = Math.max(...axes.map(axis => { const long = axis.length(); axis.divideScalar(long || 1); return long; }));
  middle.copy(centre).applyMatrix4(place); eye.copy(from).sub(middle);
  const away = eye.length(); eye.divideScalar(away || 1);
  const [x, y, z] = axes.map(axis => eye.dot(axis)), row = y < (rises[0] + rises[1]) / 2 ? 0 : y < (rises[1] + rises[2]) / 2 ? 1 : 2, side = (Math.round(Math.atan2(x, z) / (Math.PI * 2) * sides) + sides) % sides;
  right.copy(axes[0]).multiplyScalar(z).addScaledVector(axes[2], -x);
  if (right.lengthSq() < 1e-6) right.copy(axes[0]); else right.normalize();
  up.crossVectors(eye, right);
  const long = reach * grown, near = Math.min(long, away / 2), size = long * (away - near) / (away || 1);
  out.makeBasis(right.multiplyScalar(size), up.multiplyScalar(size), axes[0].copy(eye).multiplyScalar(size)).setPosition(middle.addScaledVector(eye, near));
  return side + row * sides;
}
/** 칸 `index` 를 찍을 때 눈이 있는 방향. */
export function eyeOf(index, out = new T.Vector3()) {
  const around = index % sides / sides * Math.PI * 2, rise = rises[Math.floor(index / sides)], flat = Math.sqrt(1 - rise * rise);
  return out.set(Math.sin(around) * flat, rise, Math.cos(around) * flat);
}

/** 기종마다 대표 하나에서 찍을 조각을 모은다. 포탑은 떨어져 나가거나 따로 돌므로 몸체와 나눈다. */
function gather() {
  const types = [], met = new Set();
  // 처음 자세로 세워 둔 숨은 사본을 먼저 본다.
  for (const root of [...enemyGroup.children].sort((a, b) => a.visible - b.visible)) {
    const parts = [];
    let turret;
    root.traverse(object => { const part = gunDetail(object); if (part) parts.push(part); if (object !== root && object.userData.unit) turret = object; });
    // 부서졌거나 단계가 바뀌는 중인 사본은 재질이 달라 건너뛴다. 같은 기종의 다른 사본에서 찍는다.
    const named = parts.flatMap(({ object }) => [object.material].flat()).find(({ name }) => name.startsWith('Fused '))?.name.slice(6);
    if (!named || met.has(parts[0].levels[0]) || parts.some(({ other }) => other.visible)) continue;
    for (const { levels } of parts) met.add(levels[0]);
    const kind = Object.keys(fleet).find(key => fleet[key].some(spec => spec?.id === named)), under = ({ object }) => { for (let at = object; at; at = at.parent) if (at === turret) return true; return false; };
    types.push({ kind: kind === 'jet' ? 'air' : kind, parts, pieces: [[root, parts.filter(part => !turret || !under(part))], ...turret ? [[turret, parts.filter(under)]] : []] });
  }
  return types;
}
/** 조각을 제 좌표에 세운 사본의 무리와 그 크기. 찍은 뒤에 `free()` 로 버린다. */
function stand(frame, parts) {
  const group = new T.Group(), box = new T.Box3(), one = new T.Box3(), step = new T.Matrix4();
  for (const { object, levels } of parts) {
    const geometry = levels[1] ?? levels[0], mesh = object.clone(false);
    mesh.geometry = geometry; mesh.visible = true; mesh.frustumCulled = false; mesh.matrixWorld.identity();
    for (let at = object; at !== frame; at = at.parent) mesh.matrixWorld.premultiply(at.matrixAutoUpdate ? step.compose(at.position, at.quaternion, at.scale) : at.matrix);
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
      one.copy(geometry.boundingBox);
      if (mesh.isInstancedMesh) { mesh.getMatrixAt(i, step); one.applyMatrix4(step); }
      box.union(one.applyMatrix4(mesh.matrixWorld));
    }
    group.add(mesh);
  }
  return { group, centre: box.getCenter(new T.Vector3()), reach: box.getSize(new T.Vector3()).length() / 2 || 1, free() { for (const mesh of group.children) if (mesh.isInstancedMesh) mesh.dispose(); } };
}

/** `take()` 로 그 장에 바꿀 것을 고르고 `draw(목록)` 이 납작한 목록에서 원래 조각을 빼고 그림을 넣는다. 그림은 재기 전에 `shoot()` 이 한 번만 찍는다. */
export function openUnitCards({ renderer, root }) {
  const plain = renderer.render, send = renderer.renderBufferDirect, sets = new Map(), owner = new WeakMap();
  let was = new Set(), now = new Set();

  /** `burnt` 면 그을린 잔해의 재질로, 아니면 지금 재질로 모든 기종을 찍는다. 본 화면의 빛과 안개를 그대로 써서 셰이더를 새로 엮지 않는다. */
  function shoot(name, burnt) {
    if (sets.has(name)) return;
    const types = gather(), pages = types.flatMap(({ pieces }) => pieces).length;
    if (!pages) return;
    const lines = Math.ceil(pages / across), source = root(), lights = [];
    source.traverseVisible(object => { if (object.isLight) lights.push(object); });
    const photo = new T.Scene(), lens = new T.OrthographicCamera(), bake = new T.Scene();
    photo.matrixWorldAutoUpdate = false; lens.layers.mask = camera.layers.mask;
    photo.fog = source.fog; photo.environment = source.environment; photo.environmentIntensity = source.environmentIntensity; photo.environmentRotation.copy(source.environmentRotation);
    // 가로세로 두 배로 찍고 줄여 담아 가장자리를 다듬는다.
    const strip = new T.WebGLRenderTarget(wide * 2, tall * 2, { type: T.HalfFloatType }), atlas = new T.WebGLRenderTarget(wide * across, tall * lines, { depthBuffer: false });
    const paint = new T.ShaderMaterial({ uniforms: { strip: { value: strip.texture } }, depthTest: false, depthWrite: false, blending: T.NoBlending, toneMapped: false,
      vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: `varying vec2 at; uniform sampler2D strip; void main() { vec4 seen = texture2D(strip, at); gl_FragColor = vec4(sqrt(clamp(seen.rgb / max(seen.a, .001) / ${bright}., 0., 1.)), seen.a); }` });
    const sheet = new T.Mesh(new T.PlaneGeometry(2, 2), paint); sheet.frustumCulled = false; sheet.layers.enableAll(); bake.add(sheet);
    const { info, shadowMap } = renderer, { calls, triangles, points, lines: strokes } = info.render, { render: shade } = shadowMap, over = renderer.renderBufferDirect;
    const target = renderer.getRenderTarget(), cube = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel(), clear = renderer.getClearColor(new T.Color()), alpha = renderer.getClearAlpha(), { autoClear } = renderer;
    // 서 있는 그림자 지도 밖에서 찍는다. 안에서 찍으면 그 자리 건물의 그늘이 함께 찍힌다.
    const far = new T.Vector3(camera.position.x + 4000, 0, camera.position.z + 4000), look = new T.Vector3(), away = new T.Matrix4().makeTranslation(far), found = new Map(), card = cardOf(atlas, lines);
    let page = 0;
    function frame(into, x, y, w, h) { into.viewport.set(x, y, w, h); into.scissor.set(x, y, w, h); into.scissorTest = true; renderer.setRenderTarget(into); }
    try {
      renderer.renderBufferDirect = send; shadowMap.render = () => {}; renderer.setClearColor('#000', 0); renderer.autoClear = false;
      for (const { kind, parts, pieces } of types) {
        const type = [];
        for (const [frameOf, list] of pieces) {
          const { group, centre, reach, free } = stand(frameOf, list);
          if (burnt) applyScorchedWreckMaterials({ kind, root: group, hpGroup: null });
          for (const mesh of group.children) mesh.matrixWorld.premultiply(away);
          photo.children = [...lights, ...group.children];
          Object.assign(lens, { left: -reach, right: reach, top: reach, bottom: -reach, near: reach * .5, far: reach * 6 }); lens.updateProjectionMatrix();
          frame(strip, 0, 0, wide * 2, tall * 2); renderer.clear();
          for (let i = 0; i < sides * rises.length; i++) {
            look.copy(far).add(centre);
            eyeOf(i, lens.position).multiplyScalar(reach * 3).add(look); lens.lookAt(look); lens.updateMatrixWorld();
            frame(strip, i % sides * tile * 2, Math.floor(i / sides) * tile * 2, tile * 2, tile * 2);
            plain.call(renderer, photo, lens);
          }
          frame(atlas, page % across * wide, Math.floor(page / across) * tall, wide, tall);
          plain.call(renderer, bake, lens);
          type.push({ page: page++, centre, reach });
          free();
        }
        for (const { levels } of parts) found.set(levels[0], type);
      }
      // 그림을 그리는 셰이더도 본 화면과 같은 빛으로 미리 엮는다.
      photo.children = [...lights, card.mesh]; card.mesh.count = 1;
      frame(strip, 0, 0, 1, 1); plain.call(renderer, photo, lens);
    } finally {
      photo.children = []; card.mesh.count = 0;
      Object.assign(renderer, { renderBufferDirect: over, autoClear }); shadowMap.render = shade;
      renderer.setClearColor(clear, alpha); renderer.setRenderTarget(target, cube, mip);
      Object.assign(info.render, { calls, triangles, points, lines: strokes });
      strip.dispose(); paint.dispose(); sheet.geometry.dispose();
    }
    sets.set(name, { found, atlas, ...card });
  }
  /** 판마다 어느 칸을 볼지 적는 인스턴스 메시. 장면 나무에는 넣지 않고 그리는 목록에만 넣는다. */
  function cardOf(atlas, lines) {
    const geometry = new T.PlaneGeometry(2, 2), corner = new T.InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('cardCorner', corner);
    const material = new T.MeshBasicMaterial({ name: 'lq-cheat card', map: atlas.texture });
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'attribute vec2 cardCorner;\n' + shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = cardCorner + clamp(uv, ${(.5 / tile).toFixed(5)}, ${(1 - .5 / tile).toFixed(5)}) / vec2(${across * sides}., ${lines * rises.length}.);`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `vec4 seen = texture2D(map, vMapUv); if (seen.a < .5) discard; diffuseColor.rgb *= seen.rgb * seen.rgb * ${bright}.;`);
    };
    material.customProgramCacheKey = () => 'lq-cheat card ' + lines;
    const mesh = new T.InstancedMesh(geometry, material, capacity);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); mesh.count = 0; mesh.frustumCulled = mesh.matrixWorldAutoUpdate = false; mesh.layers.set(unitLayer); mesh.name = 'lq-cheat unit cards';
    // 부모만 적어 두어 스위치가 전투의 물체로 알아보게 한다.
    mesh.parent = battleScene;
    return { mesh, corner, lines };
  }
  function shown(object) { for (let at = object; at; at = at.parent) { if (!at.visible) return false; if (at === enemyGroup) return true; } return false; }
  const place = new T.Matrix4();
  function put({ mesh, corner, lines }, frame, { page, centre, reach }) {
    if (mesh.count === capacity || !shown(frame)) return;
    const at = face(place, frame.matrixWorld, centre, reach, camera.position);
    mesh.setMatrixAt(mesh.count, place);
    corner.setXY(mesh.count++, (page % across * sides + at % sides) / (across * sides), (Math.floor(page / across) * rises.length + Math.floor(at / sides)) / (lines * rises.length));
  }
  return {
    shoot,
    /** 한 장의 고르기를 시작한다. */
    begin() { [was, now] = [now, was]; now.clear(); for (const { mesh } of sets.values()) mesh.count = 0; },
    /** 화면에서 `pixels` 길이로 보이는 사본을 그림으로 바꾸면 참, 가까워 그대로 두면 거짓이다. 찍어 둔 그림이 없으면 undefined 다. */
    take(name, copy, { parts }, pixels) {
      const set = sets.get(name), type = set?.found.get(parts[0]?.levels[0]);
      if (!type) return undefined;
      if (pixels >= edge * (was.has(copy) ? 1.075 : .925)) return false;
      now.add(copy);
      const { root: body, turretGrp, trackShoeMesh } = copy.made;
      if (!owner.has(parts[0].object)) for (const mesh of [...parts.flatMap(({ object, other }) => [object, other]), trackShoeMesh]) if (mesh) owner.set(mesh, copy);
      put(set, body, type[0]);
      if (type[1] && turretGrp) put(set, turretGrp, type[1]);
      return true;
    },
    /** 고른 사본의 조각을 목록에서 빼고 그림을 넣는다. 다음 장에는 게임이 목록을 새로 만든다. */
    draw(list) {
      if (!now.size) return;
      let kept = 0;
      for (let i = 0; i < list.length; i++) if (!now.has(owner.get(list[i]))) list[kept++] = list[i];
      list.length = kept;
      for (const { mesh, corner } of sets.values()) if (mesh.count) { mesh.instanceMatrix.needsUpdate = corner.needsUpdate = true; list.push(mesh); }
    },
    close() {
      for (const { atlas, mesh } of sets.values()) { mesh.parent = null; mesh.geometry.dispose(); mesh.material.dispose(); mesh.dispose(); atlas.dispose(); }
      sets.clear(); was.clear(); now.clear();
    },
  };
}

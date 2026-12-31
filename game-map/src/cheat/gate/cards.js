// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 모형을 여러 방향에서 미리 찍어 그림 한 장(임포스터)으로 갈음하는 도구. 무엇을 언제 바꿀지는 부르는 쪽(unit-cards.js, escort-acts.js)이 정한다. 재는 도구라 찍을 때의 해와 자세를 그대로 쓴다.
import * as T from 'three';
import { camera, scene as battleScene } from '../../battle/scene.js';
import { unitLayer } from '../../shared/unit-layers.js';
import { lookAtMesh } from '../../shared/warm-view.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:cards');
/** 그림 한 벌은 여덟 방향을 세 높이에서 찍은 스물네 칸이고, 한 칸은 64화소다. 한 판에는 네 벌씩 줄을 짓는다. `bright` 는 8비트에 담는 가장 밝은 값이다. */
const tile = 64, sides = 8, rises = [.1, .5, .9], wide = tile * sides, tall = tile * rises.length, across = 4, bright = 4;
/** 화면에서 이 길이(화소)보다 작으면 그림으로 바꾼다. 게임이 유닛을 가장 단순한 LOD로 넘기는 크기와 같다. */
const edge = 80;
/** 한 번 바꾼 것은 7.5% 넘게 벗어나야 되돌린다. `was` 는 앞 장에 그림이었는지다. */
export const small = (was, pixels) => pixels < edge * (was ? 1.075 : .925);

const right = new T.Vector3(), up = new T.Vector3(), eye = new T.Vector3(), middle = new T.Vector3(), axes = [0, 1, 2].map(() => new T.Vector3()), place = new T.Matrix4(), hue = new T.Color(), card = new T.Sphere();
/** 조각의 자리 `at` 에 둔 중심 `centre`, 반지름 `reach` 의 조각을 `from` 에서 볼 때 쓸 칸을 고르고, 눈을 바라보는 판의 행렬을 적는다. 판은 조각만큼 앞에 세워 아랫부분이 땅에 묻히지 않게 한다. */
export function face(out, at, centre, reach, from) {
  at.extractBasis(...axes);
  const grown = Math.max(...axes.map(axis => { const long = axis.length(); axis.divideScalar(long || 1); return long; }));
  middle.copy(centre).applyMatrix4(at); eye.copy(from).sub(middle);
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

/** `root()` 는 본 화면이 그리는 장면이다. */
export function openCards({ renderer, root }) {
  const plain = renderer.render, send = renderer.renderBufferDirect, sets = new Map();

  /** 판마다 어느 칸을 볼지 적는 인스턴스 메시. 장면 나무에는 넣지 않고 그리는 목록에만 넣는다. */
  function sheetOf(name, atlas, lines, capacity) {
    const geometry = new T.PlaneGeometry(2, 2), { uv } = geometry.attributes, corner = new T.InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(T.DynamicDrawUsage);
    // 옆 칸이 묻어나지 않게 반 화소씩 안으로 읽는다.
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * (tile - 1) + .5) / (wide * across), (uv.getY(i) * (tile - 1) + .5) / (tall * lines));
    geometry.setAttribute('cardCorner', corner);
    const material = new T.MeshBasicMaterial({ name: 'lq-cheat card', map: atlas.texture });
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'attribute vec2 cardCorner;\n' + shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = uv + cardCorner;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `vec4 seen = texture2D(map, vMapUv); if (seen.a < .5) discard; diffuseColor.rgb *= seen.rgb * seen.rgb * ${bright}.;`);
    };
    material.customProgramCacheKey = () => 'lq-cheat card';
    const mesh = new T.InstancedMesh(geometry, material, capacity);
    mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(capacity * 3).fill(1), 3).setUsage(T.DynamicDrawUsage);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage); mesh.count = 0; mesh.matrixWorldAutoUpdate = false; mesh.layers.set(unitLayer); mesh.name = 'lq-cheat cards ' + name;
    // 놓은 칸을 모두 감싼 공이다. 아직 놓지 않은 칸은 행렬이 0이라 원점의 한 점이다.
    mesh.boundingSphere = new T.Sphere(undefined, 0);
    // 부모만 적어 두어 스위치가 전투의 물체로 알아보게 한다.
    mesh.parent = battleScene;
    return { mesh, corner, lines, atlas, capacity };
  }
  return {
    has: name => sets.has(name),
    /** 조각들을 찍어 이름을 붙여 둔다. 조각은 `stand()` 로 `{ meshes, centre, reach, free }` 를 주고, 메시의 `matrixWorld` 는 조각의 좌표다. 차례대로 `{ page, centre, reach }` 를 돌려준다. 본 화면의 빛과 안개를 그대로 써서 셰이더를 새로 엮지 않는다. */
    shoot(name, pieces, capacity = 256) {
      const lines = Math.ceil(pieces.length / across), source = root(), lights = [], taken = [];
      source.traverseVisible(object => { if (object.isLight) lights.push(object); });
      const photo = new T.Scene(), lens = new T.OrthographicCamera(), bake = new T.Scene();
      photo.matrixWorldAutoUpdate = false; lens.layers.mask = camera.layers.mask;
      photo.fog = source.fog; photo.environment = source.environment; photo.environmentIntensity = source.environmentIntensity; photo.environmentRotation.copy(source.environmentRotation);
      // 가로세로 두 배로 찍고 줄여 담아 가장자리를 다듬는다.
      const strip = new T.WebGLRenderTarget(wide * 2, tall * 2, { type: T.HalfFloatType }), atlas = new T.WebGLRenderTarget(wide * across, tall * lines, { depthBuffer: false });
      const paint = new T.ShaderMaterial({ uniforms: { strip: { value: strip.texture } }, depthTest: false, depthWrite: false, blending: T.NoBlending, toneMapped: false,
        vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }',
        fragmentShader: `varying vec2 at; uniform sampler2D strip; void main() { vec4 seen = texture2D(strip, at); gl_FragColor = vec4(sqrt(clamp(seen.rgb / max(seen.a, .001) / ${bright}., 0., 1.)), seen.a); }` });
      const film = new T.Mesh(new T.PlaneGeometry(2, 2), paint), sheet = sheetOf(name, atlas, lines, capacity); film.layers.enableAll(); bake.add(film);
      const { info, shadowMap } = renderer, { calls, triangles, points, lines: strokes } = info.render, { render: shade } = shadowMap, over = renderer.renderBufferDirect;
      const target = renderer.getRenderTarget(), cube = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel(), clear = renderer.getClearColor(new T.Color()), alpha = renderer.getClearAlpha(), { autoClear } = renderer;
      // 서 있는 그림자 지도 밖에서 찍는다. 안에서 찍으면 그 자리 건물의 그늘이 함께 찍힌다.
      const far = new T.Vector3(camera.position.x + 4000, 0, camera.position.z + 4000), away = new T.Matrix4().makeTranslation(far), look = new T.Vector3();
      function frame(into, x, y, w, h) { into.viewport.set(x, y, w, h); into.scissor.set(x, y, w, h); into.scissorTest = true; renderer.setRenderTarget(into); }
      try {
        renderer.renderBufferDirect = send; shadowMap.render = () => {}; renderer.setClearColor('#000', 0); renderer.autoClear = false;
        for (const [page, piece] of pieces.entries()) {
          const { meshes, centre, reach, free } = piece.stand();
          try {
            for (const mesh of meshes) mesh.matrixWorld.premultiply(away);
            photo.children = [...lights, ...meshes];
            Object.assign(lens, { left: -reach, right: reach, top: reach, bottom: -reach, near: reach * .5, far: reach * 6 }); lens.updateProjectionMatrix();
            frame(strip, 0, 0, wide * 2, tall * 2); renderer.clear();
            for (let i = 0; i < sides * rises.length; i++) {
              look.copy(far).add(centre);
              eyeOf(i, lens.position).multiplyScalar(reach * 3).add(look); lens.lookAt(look); lens.updateMatrixWorld();
              frame(strip, i % sides * tile * 2, Math.floor(i / sides) * tile * 2, tile * 2, tile * 2);
              plain.call(renderer, photo, lens);
            }
            frame(atlas, page % across * wide, Math.floor(page / across) * tall, wide, tall);
            lookAtMesh(lens, film);
            plain.call(renderer, bake, lens);
          } finally { photo.children = []; free?.(); }
          taken.push({ page, centre, reach });
        }
        // 그림을 그리는 셰이더도 본 화면과 같은 빛으로 미리 엮는다. 행렬이 모두 0이라 화소는 생기지 않는다.
        photo.children = [...lights, sheet.mesh]; sheet.mesh.count = 1;
        lookAtMesh(lens, sheet.mesh);
        frame(strip, 0, 0, 1, 1); plain.call(renderer, photo, lens);
      } finally {
        photo.children = []; sheet.mesh.count = 0;
        Object.assign(renderer, { renderBufferDirect: over, autoClear }); shadowMap.render = shade;
        renderer.setClearColor(clear, alpha); renderer.setRenderTarget(target, cube, mip);
        Object.assign(info.render, { calls, triangles, points, lines: strokes });
        strip.dispose(); paint.dispose(); film.geometry.dispose();
      }
      sets.set(name, sheet);
      return taken;
    },
    begin(name) { const set = sets.get(name); if (set) { set.mesh.count = 0; set.mesh.boundingSphere.makeEmpty(); } },
    /** 조각 하나를 자리 `at` 에 놓는다. `shade` 는 밝기에 곱하는 값이다. */
    put(name, { page, centre, reach }, at, shade = 1) {
      const { mesh, corner, lines, capacity } = sets.get(name);
      if (mesh.count === capacity) return;
      const index = face(place, at, centre, reach, camera.position);
      card.center.setFromMatrixPosition(place); card.radius = Math.SQRT2 * place.getMaxScaleOnAxis();
      mesh.boundingSphere.union(card);
      mesh.setMatrixAt(mesh.count, place); mesh.setColorAt(mesh.count, hue.setScalar(shade));
      corner.setXY(mesh.count++, (page % across * sides + index % sides) / (across * sides), (Math.floor(page / across) * rises.length + Math.floor(index / sides)) / (lines * rises.length));
    },
    /** 놓은 것이 있으면 그리는 목록에 넣는다. */
    push(name, list) {
      const { mesh, corner } = sets.get(name) ?? {};
      if (!mesh?.count) return;
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = corner.needsUpdate = true;
      list.push(mesh);
    },
    close() {
      for (const { atlas, mesh } of sets.values()) { mesh.parent = null; mesh.geometry.dispose(); mesh.material.dispose(); mesh.dispose(); atlas.dispose(); }
      sets.clear();
    },
  };
}

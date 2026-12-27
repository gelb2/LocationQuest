// 정본: [모든 오브젝트의 네 조건](../../../design/RENDERING-STRATEGY-CANON.md#모든-오브젝트의-네-조건)
// 조준 고리. 멀리서는 변이 적은 고리, 더 멀리서는 고리를 화소로 그리는 네모 한 장이다. 도시 지도의 전투는 고리를 그리지 않고 원본 화면(/game-mode)만 그린다.
import { coveredByBuildings } from '../../../game-map/src/shared/building-cover.js';
import { drawRules, nearer, pixelScale, stageOf } from '../../../game-map/src/shared/draw-rules.js';
import { touch } from '../../../game-map/src/world-real/picture-size.js';
import * as THREE from '../compat/three.js';

const { mark } = drawRules({ battle: true, touch });

/** `paint` 의 색과 짙기로 고리를 그리는 네모의 재질. 색은 같은 객체를 함께 써서 조준이 맞아 바뀔 때 함께 바뀐다. */
function cardPaint(paint, inner, outer) {
  const card = paint.clone();
  card.name = 'Impostor mark aim';
  card.color = paint.color;
  card.customProgramCacheKey = () => 'impostor-mark-aim';
  card.onBeforeCompile = shader => {
    shader.uniforms.ringEdges = { value: new THREE.Vector2(inner, outer) };
    shader.vertexShader = 'varying vec2 vRing;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vRing = position.xy;');
    shader.fragmentShader = 'uniform vec2 ringEdges; varying vec2 vRing;\n' + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float ringAt = length(vRing), ringSoft = fwidth(ringAt) * .5;
      diffuseColor.a *= smoothstep(ringEdges.x - ringSoft, ringEdges.x + ringSoft, ringAt) * (1. - smoothstep(ringEdges.y - ringSoft, ringEdges.y + ringSoft, ringAt));`);
  };
  return card;
}

/** 땅에 누운 고리. 그릴 때마다 `camera` 에서 본 단계의 모습으로 바꾸고, 표의 끝을 넘었거나 건물에 가렸으면 보내지 않는다. 단계는 고리의 지름이 차지하는 화소로 정한다. `pictureTall()` 은 그림의 세로 화소다. 켜고 끄는 것과 자리는 부르는 쪽이 정한다. */
export function aimRing(name, inner, outer, segments, paint, camera, pictureTall) {
  const forms = [segments, segments * .75].map(sides => new THREE.RingGeometry(inner, outer, sides)), card = new THREE.PlaneGeometry(outer * 2, outer * 2), cardMaterial = cardPaint(paint, inner, outer);
  const ring = new THREE.Mesh(forms[0], paint), inView = ring.intersectsFrustum;
  let stage;
  ring.name = name;
  ring.rotation.x = -Math.PI / 2;
  ring.intersectsFrustum = frustum => {
    const { x, y, z } = ring.position, reach = outer * ring.scale.x;
    const metres = Math.max(0, ring.position.distanceTo(camera.position) - reach), shown = nearer(mark.end, stage === undefined ? undefined : stage !== mark.gone, metres);
    stage = shown ? Math.min(mark.picture, stageOf(mark, stage, metres, pixelScale(camera, pictureTall()), reach * 2)) : mark.gone;
    const far = stage >= mark.picture;
    ring.geometry = far ? card : forms[stage];
    ring.material = far ? cardMaterial : paint;
    return stage !== mark.gone && !coveredByBuildings(camera, x - reach, y - .1, z - reach, x + reach, y + .1, z + reach) && inView.call(ring, frustum);
  };
  return ring;
}

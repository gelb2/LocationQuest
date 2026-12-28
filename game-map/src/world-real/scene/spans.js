// 정본: [다리와 철길의 세 단계](../../../../design/RENDERING-STRATEGY-CANON.md#다리와-철길의-세-단계)
// 구역을 통째로 짓는 지도의 다리, 철길, 옹벽. 32m 칸으로 나눠 칸마다 단계와 끝을 고르고, 화면 밖과 건물에 가린 칸은 보내지 않는다. 이어진 지도도 같은 것으로 보낸다(tile-world.js).
import { familyOf, packGroupSteps, spanSender } from '../part-spans.js';
import { touch } from '../picture-size.js';
import { stagesOf, withStages } from '../stage-paint.js';

/** 재질마다 하나로 묶는 이름. 상판과 철길 바닥처럼 이어진 것은 묶지 않고 색인만 칸으로 나눈다(part-spans.js). */
const packed = new Set(['Brook walls', 'Viaduct concrete', 'Footbridges']);
const nameOf = ({ name }) => { const family = familyOf(name); return packed.has(family) ? family : undefined; };
/** `group` 의 다리, 철길, 옹벽을 칸으로 나누는 걸음. 배열을 GPU 로 보내고 놓기 전에 나눈다. */
export const spanSteps = group => packGroupSteps(group, nameOf);

/** `within` 은 땅의 네모가 그리는 끝 안에 걸치는지 답한다. */
export function sceneSpans(renderer, within, lifetime) {
  const sender = spanSender(renderer, within), sent = [];
  lifetime.defer(sender.close);
  return {
    /** 칸으로 나눈 메시와, 나누지 않았지만 단계가 있는 메시(장식의 큰 칸, 병원)를 맡는다. 재질에 그리는 끝을 더한 뒤에 부른다(draw-reach.js). */
    attach(root) { root.traverse(mesh => { if (mesh.geometry?.userData.spans || mesh.isMesh && stagesOf(mesh.material)) { sent.push(mesh); sender.attach(mesh); } }); },
    /** 한 장의 시작에 그 장의 카메라를 받는다. */
    stand(camera) { sender.stand(camera, { touch, alone: true }); },
    /** 먼 단계의 셰이더도 첫 그림 전에 준비한다. */
    compile: (scene, camera) => Promise.all(sent.flatMap(mesh => withStages(mesh, () => renderer.compileAsync(mesh, camera, scene)))),
  };
}

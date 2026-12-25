// 정본: [첫 화면 준비](../../../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
import { Object3D } from 'three';
import { checkedPreparation } from '../flyover.js';

/** 셰이더를 다 엮은 뒤 그림 한 장을 그린다. `output`이 없으면 화면에 그린다. */
export async function firstPicture(renderer, world, camera, output) {
  return checkedPreparation(renderer, async () => {
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(world.film.picture);
    let compiling;
    try { compiling = world.compile(camera); }
    finally { renderer.setRenderTarget(before); }
    await compiling;
    if (camera.userData.seoulFlight) world.film.prepareExplore();
    world.beforePicture(camera);
    world.film.render(world.scene, camera, 0, camera.position, output);
    if (!camera.userData.seoulFlight) world.film.prepareMirror();
  });
}

const nothing = new Object3D();
/** three.js는 그림자를 앞 그림의 조명 수로 그린다. 전투의 빛을 먼저 모아야 로딩에서 준비한 그림자 셰이더를 첫 그림부터 쓴다. */
export const gatherLights = (renderer, world, camera) => { renderer.compile(nothing, camera, world.scene); };

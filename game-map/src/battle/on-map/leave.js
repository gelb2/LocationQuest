// 정본: [서비스 화면](../../../../design/UI-CANON.md#서비스-화면)
import { PerspectiveCamera, Vector3 } from 'three';
import { unitLayer } from '../../shared/unit-layers.js';
import { detailLayer, skywardLayer } from '../../world-real/detail-range.js';

/** 전투에서 탐색으로 돌아간다. 시점은 미리 만든 카메라 하나에 다시 적는다. */
export function returnToExplore({ world, prepare, ground, places, explored }, session, uploads) {
  const target = new Vector3(), eye = new PerspectiveCamera(53, 1, .8, 9500), back = { eye, target };
  eye.userData.mapAerial = true;
  const { topAt } = places.space;
  let leaving = false;
  /** 달리던 방향을 지키고 앞줄 지붕 위로 올린다. */
  function view() {
    const { point, camera, target: aim } = session.now;
    const yaw = Math.atan2(camera.position.x - aim.x, camera.position.z - aim.z), x = Math.sin(yaw), z = Math.cos(yaw);
    target.set(point[0], ground(...point), point[1]);
    let reach = 160, above = 240;
    for (let metres = 12; metres <= reach; metres += 4) {
      const dx = target.x + x * metres, dz = target.z + z * metres;
      const slope = (Math.max(ground(dx, dz), topAt(dx, dz)) + 6 - target.y) / metres;
      if (slope * reach > 360) reach = Math.max(12, Math.min(reach, 360 / slope));
      above = Math.max(above, Math.min(360, slope * reach));
    }
    eye.aspect = camera.aspect;
    eye.updateProjectionMatrix();
    eye.position.set(target.x + reach * x, target.y + above, target.z + reach * z);
    return back;
  }
  return {
    view,
    get leaving() { return leaving; },
    /** 달리는 동안 탐색으로 돌아간 첫 그림을 보이지 않는 곳에 준비한다. */
    async stage(progress) {
      const battle = session.now, output = (view(), world.film.warmTarget());
      for (const layer of [detailLayer, skywardLayer, unitLayer]) eye.layers.enable(layer);
      eye.lookAt(target);
      eye.updateMatrixWorld();
      const withoutBattle = work => {
        battle.previewLights(false);
        try { return work(); }
        finally { battle.previewLights(true); }
      };
      leaving = true;
      try {
        const made = await world.prepareExploreDetails(eye.position, prepare);
        await withoutBattle(() => world.warmExplore(eye, output, prepare, explored() ? made : undefined));
        progress(.66);
        await prepare(() => withoutBattle(() => world.film.render(world.scene, eye, 0, target, output)));
        await uploads();
      } finally { leaving = false; output.dispose(); }
      progress(1);
    },
  };
}

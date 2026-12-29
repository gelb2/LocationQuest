// 정본: [서비스 화면](../../../../design/UI-CANON.md#서비스-화면)
import { PerspectiveCamera, Vector3 } from 'three';
import { unitLayer } from '../../shared/unit-layers.js';
import { detailLayer, skywardLayer } from '../../world-real/detail-range.js';
import { touch } from '../../world-real/picture-size.js';
import { previewStages } from '../../world-real/stage-pick.js';

/** 전투에서 탐색으로 돌아간다. 시점은 미리 만든 카메라 하나에 다시 적는다. */
export function returnToExplore({ world, prepare, ground, places, explored }, session, uploads) {
  const target = new Vector3(), eye = new PerspectiveCamera(53, 1, .8, 9500), back = { eye, target };
  eye.userData.mapAerial = true;
  const { topAt } = places.space;
  // `early` 는 현재 준비다. 미리 준비한 것을 이어받으면 그 준비에 진행을 보이는 함수도 둔다.
  // `ready` 는 탐색의 첫 그림을 준비한 시점, `unseen` 은 그 준비 없이 전투를 끝낸 것이다. 첫 화면에서 둘러보기를 고를 때 준비한다.
  // `torn` 은 전투가 부순 조각을 다시 짓기 시작해, 둘러보기 전에 그 조각이 서기를 기다려야 하는 것이다.
  let early, unseen = false, torn = false;
  const ready = new Vector3(NaN, NaN, NaN);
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
  /** 탐색으로 돌아간 첫 그림을 보이지 않는 곳에 준비한다. 취소된 준비의 그림은 버린다. */
  async function make(own) {
    const until = own.halt.signal;
    const battle = session.now;
    if (battle) view();
    const output = world.film.warmTarget();
    for (const layer of [detailLayer, skywardLayer, unitLayer]) eye.layers.enable(layer);
    eye.lookAt(target);
    eye.updateMatrixWorld();
    const step = work => prepare(() => { until.throwIfAborted(); return work(); });
    const withoutBattle = work => {
      if (!battle) return work();
      battle.previewLights(false);
      try { return work(); }
      finally { battle.previewLights(true); }
    };
    // 결산 판 뒤에서는 멈춘 전투가 아직 화면을 맡고 있다. 준비하는 그림만 탐색의 조건표로 그리고, 전투의 이력과 가림은 그대로 둔다.
    const exploring = work => previewStages(eye, { touch }, work), mending = torn && !battle;
    try {
      if (mending) await world.prepareExploreView(eye, target, true, step, () => {}, until);
      const made = await world.prepareExploreDetails(eye.position, step);
      // 다시 지은 조각은 소품뿐 아니라 벽과 땅도 새것이다.
      await withoutBattle(() => world.warmExplore(eye, output, work => step(() => exploring(work)), explored() && !mending ? made : undefined));
      until.throwIfAborted();
      own.tell?.(.66);
      await step(() => withoutBattle(() => exploring(() => world.film.render(world.scene, eye, 0, target, output))));
      until.throwIfAborted();
      await uploads();
      until.throwIfAborted();
      ready.copy(eye.position);
      unseen = false;
      if (mending) torn = false;
    } finally { output.dispose(); }
  }
  function drop() {
    const own = early;
    early = undefined;
    own?.halt.abort(new DOMException('전투를 이어 감', 'AbortError'));
  }
  function begin() {
    if (early || !session.now && !unseen) return;
    const own = early = { halt: new AbortController(), done: false };
    own.work = make(own).then(() => { own.done = true; });
    // 누르기 전에 실패했으면 누를 때 처음부터 다시 준비한다.
    own.work.catch(() => { if (early === own) early = undefined; });
  }
  return {
    /** 전투를 끄는 때의 시점. */
    left() {
      view();
      unseen = torn || !ready.equals(eye.position);
      return back;
    },
    /** 부서진 조각을 다시 짓기 시작했다. 앞서 준비한 그림은 부서진 지도의 것이라 버린다. */
    rebuilt() {
      drop();
      unseen = torn = true;
    },
    /** 나가기를 누르고 준비가 끝나기를 기다리는 중. */
    get leaving() { return Boolean(early?.tell); },
    /** 나갈 준비를 하는 중. 누르기 전에 미리 하는 것도 든다. */
    get readying() { return Boolean(early); },
    /** 나가기의 결산 판이 떴다. 전투가 멈춰 시점이 그대로이므로 누르기 전에 준비한다. */
    begin,
    /** 판을 닫고 전투를 이어 간다. 시점이 달라지므로 하던 준비를 버린다. */
    drop,
    /** 나가기를 눌렀거나, 전투를 끝낸 첫 화면에서 둘러보기를 골랐다. 미리 하던 준비가 있으면 이어받고, 이미 준비한 그림은 다시 만들지 않는다. */
    async stage(progress) {
      begin();
      const own = early;
      if (!own) return progress(1);
      own.tell = progress;
      try {
        if (own.done) progress(.66);
        await own.work;
        own.halt.signal.throwIfAborted();
      } finally {
        if (early === own) early = undefined;
      }
      progress(1);
    },
  };
}

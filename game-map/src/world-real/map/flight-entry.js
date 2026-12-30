// 정본: [서비스 화면](../../../../design/UI-CANON.md#서비스-화면)
import { Vector3 } from 'three';
import { prepareFlightDisplay } from '../flight-display.js';
import { checkedPreparation, exploreLanding, makeFlyover } from '../flyover.js';
import { waitWithShelf } from '../../mapped/shelf-wait.js';
import { emptyPools, planHelper } from '../plan-textures.js';
import { firstPicture } from './first-picture.js';

/** 첫 화면의 비행을 다 준비해 띄우고, 탐색으로 내려앉고, 다시 올라간다. */
export function flightEntry({ renderer, world, tiles, stage, ground, signal, gate, flight, warm, cameras, places, marks, boards, light, resize, mode }) {
  const untilReady = waitWithShelf(tiles?.shelf), help = planHelper();
  let loading;
  /** 내려앉은 자리의 구도로 한 번 그려 둔다. */
  async function drawLanding(focus) {
    const { camera, target } = flight.now, preview = camera.clone();
    focus.y = ground(focus.x, focus.z);
    const end = exploreLanding(preview, target, focus);
    delete preview.userData.seoulFlight;
    preview.position.copy(end.position);
    preview.fov = end.fov;
    preview.lookAt(focus);
    preview.updateProjectionMatrix();
    await warm.hold(async () => {
      try {
        world.fly(preview, focus, 0, true);
        await firstPicture(renderer, world, preview, warm.output);
      } finally { world.fly(flight.now.camera, flight.now.target, 0); }
    });
  }
  async function load(progress, onPhase, plan) {
    const phase = (name, counts) => { progress(); onPhase?.(name, counts); };
    const rider = mode()?.entry(plan);
    phase(rider?.phase ?? 'map');
    const focus = flight.lock(flight.focus()), four = (world.landingSpot?.ids ?? []).map(id => { const [x, z] = world.frame.middle(id); return { x, z }; });
    const points = [focus, ...four, rider?.spot()].filter(Boolean);
    try {
      const baseIds = world.reserveFlightView(points) ?? [];
      void world.receiveFlight({ progress }).catch(() => {});
      const warmSome = async list => {
        for (const id of list) {
          const [x, z] = world.frame.middle(id);
          await warm.place({ x, z }, flight.now.camera);
          progress();
        }
      };
      const baseGeometry = warmSome(baseIds);
      baseGeometry.catch(() => {});
      await rider?.load(progress);
      signal?.throwIfAborted();
      const assets = rider?.assets(phase);
      // 조각은 다른 곳을 살펴보는 동안 닫힐 수 있어 비행을 다시 시작할 때도 확인한다.
      const ids = world.reserveFlightView(points, ...rider?.wish() ?? []);
      const baseSet = new Set(baseIds);
      const geometry = async () => {
        await baseGeometry;
        await warmSome(ids.filter(id => !baseSet.has(id)));
      };
      await Promise.all([assets, geometry(), world.launchReady(), world.receiveFlight({ progress })]);
      phase('scene');
      world.approach(focus);
      world.fly(flight.now.camera, flight.now.target, 0);
      await rider?.draw(progress);
      await drawLanding(focus);
      phase('gpu');
      rider?.drawn();
      await firstPicture(renderer, world, flight.now.camera);
      const frames = await flight.submit(() => prepareFlightDisplay(flight.draw, () => warm.uploads(progress), signal));
      performance.mark('서울 비행 화면 제출', { detail: { frames } });
      // 비행과 출발지 평면도 준비가 끝난 뒤에 빈 풀과 작업자 여분 버퍼를 비워 도중 재할당을 막는다.
      emptyPools();
      await world.settleMemory();
      performance.mark('서울 진입 준비 완료', { detail: { tiles: ids } });
    } finally {
      world.reserveFlightView();
      flight.lock();
    }
  }
  return {
    prepare(onPhase, plan) {
      if (!flight.now || gate.closed) throw new Error('서울 비행을 준비할 수 없습니다.');
      if (loading) return loading;
      help(true);
      return loading = checkedPreparation(renderer, () => untilReady(progress => load(progress, onPhase, plan), signal)).finally(() => help(false));
    },
    /** `point`(장면의 [x, z])를 주면 그 자리에, 없으면 비행이 고른 모서리에 내려앉는다. */
    async leave(point) {
      if (!flight.now) return;
      const { camera, target } = flight.now, focus = flight.lock(point ? new Vector3(point[0], 0, point[1]) : flight.focus());
      await mode()?.settled();
      await warm.place(focus, camera);
      await warm.uploads();
      focus.y = ground(focus.x, focus.z);
      await flight.descend(exploreLanding(camera, target, focus), focus, light.landed);
      performance.mark('서울 하강 완료');
      world.approach();
      world.releaseLaunch();
      flight.end();
      cameras.adopt(camera, target, true);
      light.relight();
    },
    async enter() {
      if (!tiles?.flyover || flight.now || mode()?.now) return;
      const next = makeFlyover(world.frame);
      next.resize(stage.clientWidth, stage.clientHeight);
      gate.suspend(true);
      try {
        await world.warmFlight(next);
        loading = undefined;
        flight.rise(next);
        places.leave(next.target);
        marks.rest();
        boards.rest();
        cameras.release();
        resize();
        light.relight();
        await firstPicture(renderer, world, next.camera);
        gate.mark();
      } finally { gate.suspend(false); }
    },
  };
}

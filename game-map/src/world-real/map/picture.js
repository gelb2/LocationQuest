// 정본: [느린 기기](../../../../design/RENDERING-STRATEGY-CANON.md#느린-기기) · [해상도](../../../../design/RENDERING-STRATEGY-CANON.md#해상도)
import { Vector2 } from 'three';
import { drawRatio } from '../draw-ratio.js';
import { frameBudget } from '../frame-budget.js';
import { pictureOf } from '../../../../game-mode/src/landscape.js';

/** 화면의 크기와 땅 위에서 그리는 한 장. 비행하는 동안의 그림은 flight.js가 그린다. */
export function mapPicture({ renderer, world, stage, cameras, flight, gate, mode, boards, sample, places, reduced, still }) {
  const size = new Vector2();
  let last = 0, late = false, explored = false;
  function resize() {
    const width = Math.max(1, stage.clientWidth), height = Math.max(1, stage.clientHeight);
    cameras.resize(width, height);
    flight.resize(width, height);
    mode()?.resize(width, height);
    renderer.getSize(size);
    const [across, up] = pictureOf(width, height);
    if (across !== size.x || up !== size.y) {
      renderer.setPixelRatio(drawRatio(across, up));
      renderer.setSize(across, up, false);
    }
    world.film.resize(Boolean(mode()?.now));
  }
  // 탐색에서 느려지면 효과만 차례로 낮춘다. 해상도는 그대로다.
  const budget = frameBudget(['reflection', 'mirror', 'air', 'samples', 'shadow'].map(step => () => { world.lower(step); resize(); gate.mark(); }));
  return {
    resize,
    /** 다음 그림을 그리기 직전에 크기를 다시 잰다. */
    resizeLater() { late = true; },
    get last() { return last; },
    /** 탐색 화면을 한 번이라도 그렸는지. */
    get explored() { return explored; },
    /** `marks`는 길·표지·핀, `casting`은 그림자 한 칸을 새로 그릴 차례인지다. */
    draw(now, marks, casting) {
      if (late) { late = false; resize(); }
      const session = mode()?.now, { route, beacon } = marks;
      explored ||= !session;
      const camera = session?.camera ?? cameras.camera, target = session?.target ?? cameras.target;
      const reflectionUpdated = world.update(now * .001, camera, reduced, target, casting, session?.view);
      route.follow(camera);
      const near = !session && places.close && camera.isPerspectiveCamera;
      beacon.draw(!session && (near || still));
      beacon.tick(reduced ? 1.9 : now * .001);
      sample.before();
      world.beforePicture(camera);
      if (!flight.now) boards.update(now, camera, reduced, session?.held);
      const trace = session?.trace, filmAt = trace && performance.now();
      trace?.beginGpu();
      session?.drawn.begin();
      try { world.film.render(world.scene, camera, now * .001, target); }
      finally { session?.drawn.end(); trace?.endGpu(); trace?.cost('film', filmAt); }
      const gunAt = trace && performance.now();
      session?.picture();
      trace?.cost('gunCamera', gunAt);
      if (!flight.now) boards.measure(now, camera, world.film.picture.depthTexture);
      if (!session) marks.pins.draw(camera, places.active, near);
      sample.after(now);
      gate.drawn(reflectionUpdated);
      if (!session && !world.board && last && !reduced) budget.frame(now - last);
      last = now;
    },
  };
}

// 정본: [느린 기기](../../../../design/RENDERING-STRATEGY-CANON.md#느린-기기) · [해상도](../../../../design/RENDERING-STRATEGY-CANON.md#해상도)
import { Vector2 } from 'three';
import { drawRatio } from '../draw-ratio.js';
import { frameBudget } from '../frame-budget.js';
import { touch } from '../picture-size.js';
import { closeStages } from '../stage-pick.js';
import { pictureOf } from '../../../../game-mode/src/landscape.js';

/** 화면의 크기와 땅 위에서 그리는 한 장. 비행하는 동안의 그림은 flight.js가 그린다. */
export function mapPicture({ renderer, world, stage, cameras, flight, hover, gate, mode, boards, life, sample, places, reduced, still }) {
  const size = new Vector2();
  let last = 0, late = false, explored = false;
  function resize() {
    const width = Math.max(1, stage.clientWidth), height = Math.max(1, stage.clientHeight);
    cameras.resize(width, height);
    flight.resize(width, height);
    hover.resize(width, height);
    mode()?.resize(width, height);
    renderer.getSize(size);
    const [across, up] = pictureOf(width, height);
    if (across !== size.x || up !== size.y) {
      renderer.setPixelRatio(drawRatio(across, up));
      renderer.setSize(across, up, false);
    }
    world.film.resize(Boolean(mode()?.now));
  }
  function settle() {
    if (!late) return;
    late = false;
    resize();
  }
  // 탐색에서 느려지면 효과만 차례로 낮춘다. 해상도는 그대로다.
  const budget = frameBudget(['reflection', 'mirror', 'air', 'samples', 'shadow'].map(step => on => { world.lower(step, on); late = true; gate.mark(); }));
  return {
    resize,
    /** 모드를 얹거나 내렸다. 이 지도가 앞 모드로 보던 눈과 가림, 단계의 이력을 놓는다.
     * 다음 그림을 그리기 직전에 크기를 다시 재고, 모드가 그리는 동안에는 낮춘 효과를 되돌린다. */
    modeChanged(on) { closeStages(world.scene, { battle: on, touch }); late = true; budget.lift(on); },
    /** 화면의 크기가 바뀌었다. 크기를 바꾸면 캔버스가 비므로 다음 그림을 그리기 직전에 바꾼다. */
    sized() { late = true; gate.mark(); },
    /** 미뤄 둔 크기를 맞춘다. 비행과 하강은 그리기 전에 부른다. */
    settle,
    /** 준비하느라 늦은 프레임은 느린 기기로 세지 않는다. */
    hold: budget.hold,
    get last() { return last; },
    /** 탐색 화면을 한 번이라도 그렸는지. */
    get explored() { return explored; },
    /** `marks`는 길·표지·핀, `casting`은 그림자 한 칸을 새로 그릴 차례인지다. */
    draw(now, marks, casting) {
      settle();
      const session = mode()?.now, { route, beacon } = marks ?? {};
      explored ||= !session;
      const camera = session?.camera ?? cameras.camera, target = session?.target ?? cameras.target;
      const weaving = world.update(now * .001, camera, reduced, target, casting, session?.view);
      if (!session) route?.follow(camera);
      route?.draw(!session);
      const near = !session && places.close && camera.isPerspectiveCamera;
      if (!session && !flight.now) marks?.settle();
      beacon?.draw(session || near || still, camera);
      beacon?.tick(reduced ? 1.9 : now * .001);
      sample.before();
      const trace = session?.trace;
      // 물의 거울도 본 그림과 같은 행렬과 납작한 목록으로 그린다. 거울을 그리는 장에 전투의 행렬을 두 번 맞추지 않는다.
      session?.drawn.begin();
      try {
        world.beforePicture(camera);
        if (!flight.now) boards.update(now, camera, reduced, session?.held);
        // 움직이는 분수, 전동차, 유람선은 전투와 비행이 아닌 장에만 있다.
        if (session || flight.now) life?.rest();
        else life?.update(now * .001, camera, renderer.domElement.height, reduced);
        trace?.cost('tileCompile', performance.now() - world.wove);
        const filmAt = trace && performance.now();
        trace?.beginGpu();
        try { world.film.render(world.scene, camera, now * .001, target); }
        finally { trace?.endGpu(); trace?.cost('film', filmAt); }
      } finally { session?.drawn.end(); }
      const gunAt = trace && performance.now();
      session?.picture();
      trace?.cost('gunCamera', gunAt);
      if (!session) { marks?.pins.draw(camera, places.active, near); marks?.signs?.draw(camera, near); }
      sample.after(now);
      gate.drawn(weaving);
      if (!session && !world.board && last && !reduced) budget.frame(now - last);
      last = now;
    },
  };
}

// 정본: [서비스 화면](../../../../design/UI-CANON.md#서비스-화면)
import { overheadCamera } from '../flyover.js';
import { touch } from '../picture-size.js';
import { glideTour } from '../scene-tour.js';
import { closeStages } from '../stage-pick.js';
import { hoverPath } from './hover-path.js';
import { hoverViews } from './hover-views.js';

/** 그림자까지 선 첫 그림으로 치는 장수. */
const settled = 6;

/** 전투나 탐색에서 첫 화면으로 돌아온 동안, 이미 서 있는 조각 위를 천천히 이어 날며 내려다본다. 파일을 받지 않고 조각도 새로 열지 않는다.
 * 건물이 모인 자리(hover-views.js)를 잇는 길(hover-path.js)로 다니고, 길이 끝나면 온 길을 되돌아간다. */
export function mapHover({ world, gate, light, boards, marks, cameras }) {
  const overhead = overheadCamera(), { camera, target, resize } = overhead, view = { camera, target }, pose = {};
  let tour, path, began = false, drawn = 0, shown, relit = false;
  function finish(answer) {
    shown?.(answer);
    shown = undefined;
  }
  /** 화면에 드는 조각이 모두 서 있는지. 빈 자리가 보이면 상자 건물이 드러난다. */
  const whole = ids => ids.every(world.standsWhole);
  return {
    /** 메뉴 뒤에서 보이는 카메라({ camera, target }). 보이지 않으면 없다. */
    get now() { return tour && view; },
    resize,
    /** 그리기 시작한다. 그림자까지 선 첫 그림이 나오면 `true`, 건물이 모인 자리가 없거나 그 전에 그만두면 `false` 로 끝난다. */
    async start() {
      if (tour) return true;
      // 첫 화면으로 돌아왔다. 훑을 자리가 없어 그리지 않더라도 앞 모드의 눈과 가림, 단계의 이력을 놓는다.
      closeStages(world.scene, { touch });
      const list = hoverViews(world, overhead, cameras.target);
      if (!list.length) return false;
      const way = hoverPath(world, overhead, list);
      path = way.path;
      tour = glideTour(path, way.pieces.length, which => whole(way.pieces[which]));
      began = false;
      drawn = 0;
      marks.rest();
      // 하늘 광고는 거두고 지상 광고판은 멈춘 그림으로 둔다.
      boards.update(performance.now(), camera, true);
      // 탐색을 위에서 보던 빛은 이 그림의 빛과 같다. 거리에서 보던 빛일 때만 바꾼다.
      const { camera: left } = cameras;
      relit = Boolean(left.isPerspectiveCamera && !left.userData.mapAerial);
      if (relit) light.relight();
      gate.mark();
      return new Promise(resolve => { shown = resolve; });
    },
    stop() {
      if (!tour) return;
      tour = path = undefined;
      if (relit) light.relight();
      finish(false);
    },
    draw(now) {
      if (!began) { began = true; tour.start(now); }
      overhead.look(path.sample(tour.step(now), pose));
      // 탐색을 위에서 볼 때(camera.js)처럼 눈의 높이를 물에 알린다. 알리지 않으면 강의 반짝임이 해 쪽에만 드문드문 남는다.
      camera.userData.mapHeight = camera.position.y - target.y;
      world.hover(camera, target, now / 1000);
      world.beforePicture(camera);
      world.film.render(world.scene, camera, now / 1000, target);
      gate.drawn();
      if (shown && ++drawn > settled) finish(true);
    },
  };
}

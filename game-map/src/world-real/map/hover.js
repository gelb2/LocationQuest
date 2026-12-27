// 정본: [서비스 화면](../../../../design/UI-CANON.md#서비스-화면)
import { overheadCamera, sceneTiles } from '../flyover.js';
import { sceneSeconds, sceneTour } from '../scene-tour.js';

/** 세워 둔 지도에서 보이는 구도. 조각 하나의 가운데를 겨눈다. 평지에서는 훑는 동안 화면이 그 조각 밖으로 나가지 않는다. 조각마다 90도씩 돌려 본다. */
const quarters = [14, 104, 194, 284].map(yaw => Object.freeze({ yaw, pitch: 58, reach: 620, ahead: 140, right: 0, turn: 5 }));
/** 차례로 볼 조각의 수. 전투를 끝낸 자리에서 가까운 것부터다. */
const most = 8;
/** 그림자까지 선 첫 그림으로 치는 장수. */
const settled = 6;

/** 전투나 탐색에서 첫 화면으로 돌아온 동안, 이미 서 있는 조각 위를 천천히 내려다본다. 파일을 받지 않고 조각도 새로 열지 않는다.
 * 전투를 끝낸 자리에서 가까운 조각부터 차례로 본다. */
export function mapHover({ world, gate, light, boards, marks, cameras, curtain }) {
  const { camera, target, pose, resize } = overheadCamera(), view = { camera, target };
  let tour, spots, began = false, drawn = 0, shown, relit = false;
  function finish(answer) {
    shown?.(answer);
    shown = undefined;
  }
  /** 열려 있는 조각마다 겨눌 자리와, 훑는 동안 화면에 드는 조각. 비탈에서는 이웃 조각도 든다. */
  function around({ x, z }) {
    const away = spot => Math.hypot(spot.x - x, spot.z - z);
    const open = world.openTiles().map(id => { const [mx, mz] = world.frame.middle(id); return { x: mx, y: world.ground(mx, mz), z: mz }; });
    return open.sort((a, b) => away(a) - away(b)).slice(0, most).map((spot, i) => {
      const scene = quarters[i % quarters.length];
      return { ...spot, scene, ids: [...sceneTiles(view, world.frame, part => pose(scene, part, spot))] };
    });
  }
  /** 화면에 드는 조각이 모두 서 있는지. 빈 자리가 보이면 상자 건물이 드러난다. */
  const whole = ({ ids }) => ids.every(world.standsWhole);
  return {
    /** 메뉴 뒤에서 보이는 카메라({ camera, target }). 보이지 않으면 없다. */
    get now() { return tour && view; },
    resize,
    /** 그리기 시작한다. 그림자까지 선 첫 그림이 나오면 `true`, 다 선 조각이 없거나 그 전에 그만두면 `false` 로 끝난다. */
    async start() {
      if (tour) return true;
      const list = around(cameras.target);
      if (!list.some(whole)) return false;
      spots = list;
      tour = sceneTour({ curtain, count: list.length, whole: which => whole(list[which]) });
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
      tour = spots = undefined;
      curtain.lift(true);
      if (relit) light.relight();
      finish(false);
    },
    draw(now) {
      if (!began) { began = true; tour.start(now); }
      const seconds = tour.step(now), spot = spots[tour.which];
      pose(spot.scene, seconds / sceneSeconds, spot);
      world.hover(camera, target, now / 1000);
      world.beforePicture(camera);
      world.film.render(world.scene, camera, now / 1000, target);
      gate.drawn();
      if (shown && ++drawn > settled) finish(true);
    },
  };
}

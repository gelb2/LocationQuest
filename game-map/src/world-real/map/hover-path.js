// 정본: [서비스 화면](../../../../design/UI-CANON.md#서비스-화면)
// 전투나 탐색에서 돌아온 메뉴가 고른 자리들(hover-views.js)을 끊기지 않게 잇는 길. 새로 받는 것은 없다.
import { Vector3 } from 'three';
import { tilesInView } from '../flyover.js';
import { glidePath, piecesOf } from '../scene-tour.js';

/** 자리 사이를 지날 때 지켜야 하는 몫. 화면에서 지붕이 덮는 몫의 하한과 물이 덮는 몫의 상한이다. 넓은 강이나 공원을 건너는 토막은 잇지 않는다. */
const built = { roof: .1, water: .15 }, across = 12, down = 9;
/** 한 자리만 볼 때 좌우로 도는 각도. */
const swing = 45;
const ray = new Vector3();

/** 카메라가 지금 보는 화면에 건물이 모여 있는지. */
function crowded(world, { camera, target }) {
  let roofs = 0, wet = 0;
  for (let row = 0; row < down; row++) for (let col = 0; col < across; col++) {
    ray.set((col + .5) / across * 2 - 1, (row + .5) / down * 2 - 1, .5).unproject(camera).sub(camera.position);
    const far = (target.y - camera.position.y) / ray.y, x = camera.position.x + ray.x * far, z = camera.position.z + ray.z * far;
    if (world.topAt(x, z) > -Infinity) roofs++;
    else if (world.wet(x, z)) wet++;
  }
  return roofs >= built.roof * across * down && wet <= built.water * across * down;
}

/** `yaw` 를 `from` 에서 덜 도는 쪽의 각도로 적는다. */
const nearest = (yaw, from) => from + ((yaw - from) % 360 + 540) % 360 - 180;

/** `views`(hoverViews 의 답)의 첫 자리에서 가까운 차례로 잇는다. 사이에 드는 조각이 모두 서 있고 건물이 모인 데로만 잇고, 이어지지 않는 자리는 지나지 않는다.
 * 길(`path`)과 토막마다 화면에 드는 조각(`pieces`)을 돌려준다. */
export function hoverPath(world, view, views) {
  const seen = pose => { view.look(pose); return [...tilesInView(view, world.frame)]; };
  const passable = (a, b) => { let whole = true; piecesOf(glidePath([a, b]), pose => { whole &&= seen(pose).every(world.standsWhole) && crowded(world, view); return []; }); return whole; };
  const stopOf = ({ x, y, z, scene }) => ({ x, y, z, yaw: scene.yaw, pitch: scene.pitch, reach: scene.reach });
  const [first, ...rest] = views.map(stopOf), stops = [first];
  while (rest.length) {
    const last = stops.at(-1), away = ({ x, z }) => Math.hypot(x - last.x, z - last.z);
    rest.sort((a, b) => away(a) - away(b));
    const found = rest.findIndex(stop => {
      stop.yaw = nearest(stop.yaw, last.yaw);
      return (away(stop) > 1 || stop.yaw !== last.yaw) && passable(last, stop);
    });
    if (found < 0) break;
    stops.push(...rest.splice(found, 1));
  }
  if (stops.length === 1) stops.unshift({ ...first, yaw: first.yaw - swing }), stops.push({ ...first, yaw: first.yaw + swing });
  const path = glidePath(stops);
  return { path, pieces: piecesOf(path, seen) };
}

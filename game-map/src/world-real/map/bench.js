// 정본: [지도 조작](../../../../design/GRAPHICS-RENDERING-CANON.md#지도-조작)
import { measureRendering } from '../../render-measure.js';
import { scenePoint } from '../../mapped/live-places.js';
import { sightLine } from './sight-line.js';

/** 측정(measure=1)으로 연 지도에만 재는 도구가 쓰는 함수를 창에 단다. */
export function measuringHooks({ stage, renderer, world, data, tiles, ground, places, cameras, flight, light, boards, gate, sample, setLight, reflection, lifetime }) {
  const measure = measureRendering(stage, renderer, reflection ? '평면 반사' : '하늘 반사');
  sample.watch(measure);
  // Measuring tools read the triangles of each mesh and where the camera is from here.
  window.__scene = world.scene;
  window.__timings = again => world.timings?.(again);
  window.__ads = () => boards.opened;
  // Close-up inspection (tools/closeups.mjs): a place's scene point with its ground, the camera, the lens and the picture without the air and grade.
  window.__point = (latitude, longitude) => { const [x, z] = scenePoint(data.manifest, longitude, latitude); return [x, ground(x, z), z]; };
  // closeups has already checked the sight line. Use its eye even beyond the ordinary map's 34 m limit.
  window.__restore = ({ target, offset }) => {
    const [x, y, z] = target, eye = target.map((v, i) => v + offset[i]);
    cameras.focus({ point: [x, z], baseY: y - 2 }, { target, eye, exact: true });
    cameras.detailView();
    gate.mark();
  };
  window.__fov = degrees => cameras.lens(degrees);
  window.__subject = () => places.close?.subject ?? null;
  window.__post = on => { world.film.post(on); gate.mark(); };
  // The sun at another minute of a day ({ day, minute }) without opening the map again; the shadow map follows it.
  if (tiles?.flyover) window.__flightPose = flight.pose;
  window.__clock = setLight;
  // A camera as `view()` gives it ({ close, target, offset, zoom }), for pictures framed like another map's. `width` in metres sets the zoom from above.
  window.__look = ({ width, ...state }) => {
    if (width) state.zoom = cameras.enlargedFor(width);
    cameras.restore(state); light.relight(); gate.mark();
  };
  window.__ground = (x, z) => ground(x, z);
  window.__blocked = sightLine(world.scene, { ground, space: places.space });
  window.__view = () => {
    const counts = world.count?.(), visibleTiles = Object.entries(counts?.made ?? {})
      .filter(([, tile]) => tile.state === 'built' && tile.visible).map(([id]) => world.frame.middle(id));
    return { position: cameras.camera.position.toArray(), target: cameras.target.toArray(), zoom: cameras.camera.zoom,
      samples: world.film.picture.samples, tileSize: world.frame?.size, visibleTiles, ...counts };
  };
  sample.label();
  lifetime.defer(measure.destroy);
}

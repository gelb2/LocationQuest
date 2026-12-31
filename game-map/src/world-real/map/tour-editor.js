// 정본: [지도 코스 조절](../../../../OPERATOR-SECURITY-CANON.md#지도-코스-조절)
import { stopWorker, trackWorker } from '../../worker-count.js';
import { Raycaster, Vector2, Vector3 } from 'three';
import { boxOf } from '../../../../game-mode/src/landscape.js';
import { centerOf } from '../../mapped/mode-address.js';

const isAt = value => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);

/** 길 찾는 작업 스레드. 처음 물을 때 연다. 고가와 다리는 지도가 로딩에서 받은 것을 넘긴다. */
async function openWalks({ base, index: { schemaVersion, grid, tiles, regions } }, answer, broken) {
  const { loadViaducts } = await import('../viaduct-files.js');
  const walks = trackWorker(new Worker(new URL('./tour-walks.js', import.meta.url), { type: 'module' }));
  walks.onmessage = ({ data }) => answer(data);
  walks.onerror = event => { event.preventDefault?.(); stopWorker(walks); broken(event.message); };
  walks.postMessage({ base, index: { schemaVersion, grid, tiles, regions }, decks: Object.fromEntries(Object.keys(tiles).map(id => [id, loadViaducts(id)]).filter(([, made]) => made)) });
  return walks;
}

/** 관광코스 편집 화면(editor=tours)에 담긴 지도. 누른 자리의 위도와 경도를 알리고, 더한 장소가 설 자리와 두 장소 사이의 걷는 길을 찾아 그려 보인다. 같은 출처의 바깥 화면하고만 주고받는다. */
export function tourEditor({ canvas, world, cameras, ground, topAt, origin, tiles, marks, gate, lifetime }) {
  const outside = window.parent, home = location.origin, send = message => outside.postMessage(message, home);
  const ray = new Raycaster(), pointer = new Vector2();
  let picking = false, walks, closed = false;
  const pick = on => { picking = on; canvas.style.cursor = on ? 'crosshair' : ''; };
  const waiting = new Set(), answer = ({ seq, found }) => { waiting.delete(seq); send({ type: 'lq-tours/found', seq, found }); };
  /** 스레드가 멈췄다. 기다리던 물음에 못 찾았다고 답하고, 다음 물음에서 다시 연다. */
  function broken(why) {
    console.error(why);
    walks = undefined;
    for (const seq of [...waiting]) answer({ seq, found: { reason: 'lost' } });
  }
  async function ask({ seq, spot, leg }) {
    if (!(isAt(spot) || Array.isArray(leg) && leg.length === 2 && leg.every(isAt))) return;
    waiting.add(seq);
    try {
      const thread = await (walks ??= openWalks(tiles, answer, broken));
      if (closed) stopWorker(thread); else thread.postMessage(spot ? { seq, spot } : { seq, leg });
    } catch (error) { broken(error); }
  }
  const place = ([latitude, longitude]) => world.frame.point(longitude, latitude);
  /** 자리 하나를 가운데에 두고 표지를 세운다. `line` 을 주면 그 길도 그린다. 출입을 막은 땅은 지도 자료에 없어 운영자가 길을 보고 가린다. */
  function look({ at, line }) {
    if (!isAt(at)) return;
    const point = place(at);
    marks.route.show(Array.isArray(line) && line.every(isAt) ? line.map(place) : undefined);
    marks.beacon.show(point);
    cameras.focus({ point, baseY: ground(...point) });
    gate.mark();
  }
  function receive({ origin: from, source, data }) {
    if (from !== home || source !== outside) return;
    if (data?.type === 'lq-tours/pick') pick(Boolean(data.on));
    else if (data?.type === 'lq-tours/look') look(data);
    else if (data?.type === 'lq-tours/ask') ask(data);
  }
  function press(event) {
    if (!picking) return;
    const box = boxOf(canvas);
    pointer.set((event.clientX - box.left) / box.width * 2 - 1, -((event.clientY - box.top) / box.height * 2 - 1));
    ray.setFromCamera(pointer, cameras.camera);
    // 시선을 따라가다 건물 꼭대기나 땅 밑으로 들어가는 자리가 누른 자리다. 건물을 누르면 그 건물의 자리를 준다.
    for (let away = 1; away < 4000; away += 1.5) {
      const { x, y, z } = ray.ray.at(away, new Vector3());
      if (y >= topAt(x, z) && y >= ground(x, z)) continue;
      marks.beacon.show([x, z]);
      gate.mark();
      send({ type: 'lq-tours/spot', at: centerOf(origin, [x, z]).map(value => +value.toFixed(6)) });
      pick(false);
      event.stopPropagation();
      return;
    }
  }
  window.addEventListener('message', receive);
  canvas.addEventListener('pointerdown', press, true);
  lifetime.defer(() => {
    closed = true;
    window.removeEventListener('message', receive);
    walks?.then(thread => stopWorker(thread), () => {});
  });
  send({ type: 'lq-tours/ready' });
}

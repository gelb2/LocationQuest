// 정본: [큰 건물은 미리 잘라 둔다](../../../design/BATTLE-CANON.md#큰-건물은-미리-잘라-둔다)
// 전용 모형이 선 큰 건물을 작업 스레드에 맡겨 층마다 잘라 둔다. 화면은 모형의 배열을 넘기고, 돌아온 조각을 한 프레임에 건다(ruin-tiers.js).
import { field } from '../../../game-mode/src/field/hook.js';
import { storeys } from '../mapped/facade-grid.js';
import { spanCopy } from '../world-real/part-spans.js';
import { modelled, wholeSpans } from './models.js';

/** 묶은 꼭짓점이 이보다 적은 모형은 그 자리에서 자른다. 맥미니의 노드에서 한 채를 떼어 내는 데 1ms쯤이다. */
export const largeFrom = 6000;
/** 맡긴 뒤 이만큼(초) 지나도 오지 않으면 그 자리에서 자른다. */
const patience = .5;
/** 아직 걸지 않은 조각이 이만큼(바이트) 쌓이면 더 맡기지 않는다. 전차에서 이만큼(m) 멀어진 건물의 조각은 버린다. */
const shelfRoom = 24e6, shelfReach = 90;

const begin = () => new Worker(new URL('./cut-worker.js', import.meta.url), { type: 'module' });
const pushOf = b => b.push ?? [Math.sin(b.yaw), Math.cos(b.yaw)];

export function cutsAhead(start = typeof Worker === 'undefined' ? undefined : begin) {
  const asked = new Map(), shelf = new Set();   // 답을 기다리는 번호 → 건물, 잘라 둔 건물
  let worker, serial = 0, held = 0, sample, settle;
  const ready = new Promise(resolve => { settle = resolve; });
  const counts = { asked: 0, used: 0, late: 0, dropped: 0, failed: 0 };

  function stop() {
    worker?.terminate();
    worker = undefined;
    for (const b of asked.values()) b.ahead = null;
    for (const b of shelf) b.ahead = null;
    asked.clear();
    shelf.clear();
    held = 0;
    settle();
  }
  function answer({ data }) {
    if (data.ready) { sample = data.ready; settle(); return; }
    const b = asked.get(data.id);
    asked.delete(data.id);
    if (!b || b.ahead?.id !== data.id) { spend(data); return; }
    if (data.error) { counts.failed++; b.ahead.failed = true; return; }
    b.ahead.made = data;
    shelf.add(b);
    held += data.buffer.byteLength;
  }
  /** 다 쓴 자리를 작업 스레드로 돌려보내 화면의 쓰레기 수집이 치우지 않게 한다. */
  function spend({ buffer }) { if (buffer?.byteLength) worker?.postMessage({ spent: buffer }, [buffer]); }
  function forget(b) {
    const { ahead } = b;
    if (!ahead) return;
    b.ahead = null;
    asked.delete(ahead.id);
    if (shelf.delete(b)) { held -= ahead.made.buffer.byteLength; spend(ahead.made); }
  }
  /** 작업 스레드에 맡길 만큼 큰 건물이면 모형의 구간들. 조각이 다 서기 전의 답은 외우지 않는다. */
  function spansOf(b) {
    if (b.large === false || !worker) return;
    const spans = modelled(b) && !b.lasting && wholeSpans(b, field.gap), size = spans ? spans.reduce((sum, { count }) => sum + count, 0) : 0;
    b.large = size >= largeFrom || (b.tile.state === 'built' ? false : undefined);
    return b.large ? spans : undefined;
  }
  function ask(b, spans) {
    const { x, z, h, tile: { offset: [ox, oz] } } = b, shift = [ox - x, -b.baseY, oz - z], id = ++serial, push = pushOf(b);
    const parts = spans.map(({ mesh, home, start, count }) => ({ ...spanCopy(mesh, home, start, count), shift, paint: mesh.geometry.attributes.color.itemSize }));
    b.ahead = { id, push, since: undefined, materials: spans.map(({ mesh }) => mesh.material), made: undefined, failed: false };
    asked.set(id, b);
    counts.asked++;
    worker.postMessage({ id, h, floor: storeys(b.item).height, tall: b.isTall, push, parts }, parts.flatMap(({ index, attributes }) => [index.buffer, ...attributes.map(({ array }) => array.buffer)]));
  }
  /** 낮은 건물은 맞은 쪽부터 무너지게 두 쪽으로 자른다. 미리 자른 것과 다른 쪽에서 맞았으면 다시 자른다. 필요해진 뒤에는 그때의 방향을 지킨다. */
  const turned = (b, { made, push, since }) => since === undefined && !(made ? made.tall : b.isTall) && (push[0] !== pushOf(b)[0] || push[1] !== pushOf(b)[1]);

  return {
    /** 작업 스레드를 연다. 로딩에서 한 번 부른다. */
    open(lifetime) {
      if (!start) { settle(); return; }
      try { worker = start(); } catch { settle(); return; }
      worker.onmessage = answer;
      worker.onmessageerror = stop;
      worker.onerror = event => { event.preventDefault?.(); stop(); };
      lifetime.defer(stop);
    },
    ready,
    /** 로딩에서 데울 때 만든 상자의 조각. 거는 코드를 한 번 돌리는 데 쓴다. 한 번만 준다. */
    sample(material) {
      const given = sample && { ...sample, sample: true, materials: [material, material], bytes: new Uint8Array(sample.buffer) };
      sample = undefined;
      return given;
    },
    spend,
    /** 큰 모형이면 참. 부품을 화면에서 읽지 않는다. */
    large: b => Boolean(b.ahead || b.large && worker || spansOf(b)),
    /** 큰 모형을 미리 맡긴다. 이번에 맡겼으면 참, 맡길 것이 없거나 이미 맡겼으면 거짓이다. 한 번에 한 채씩 맡긴다.
     * 낮은 건물은 어느 쪽에서 맞는지 알아야 자를 수 있어 맞은 때 맡긴다. */
    prepare(b) {
      if (b.ahead || asked.size || held > shelfRoom || !b.isTall && !b.push) return false;
      const spans = spansOf(b);
      if (spans) ask(b, spans);
      return Boolean(spans);
    },
    /** 지금 떼어 낼 건물의 조각을 기다려야 하는지. 맡기지 않았으면 맡긴다. */
    waiting(b) {
      if (b.group || b.lasting) return false;
      if (b.ahead && turned(b, b.ahead)) forget(b);
      if (!b.ahead) { const spans = spansOf(b); if (!spans) return false; ask(b, spans); }
      if (b.ahead.made || b.ahead.failed) return false;
      // 미리 맡긴 것도 기다린 시간은 처음 필요한 때부터 센다.
      b.ahead.since ??= field.clock;
      return field.clock - b.ahead.since < patience;
    },
    /** 잘라 둔 조각. 없으면 그 자리에서 자른다. */
    take(b) {
      const { ahead } = b;
      if (!ahead) return;
      if (!ahead.made || turned(b, ahead)) { if (!ahead.failed) counts.late++; forget(b); return; }
      b.ahead = null;
      shelf.delete(b);
      held -= ahead.made.buffer.byteLength;
      counts.used++;
      return Object.assign(ahead.made, { materials: ahead.materials, bytes: new Uint8Array(ahead.made.buffer) });
    },
    forget,
    /** 전차가 지나친 건물의 조각을 버린다. 곧 떼어 낼 건물은 둔다. */
    tidy(x, z) { for (const b of shelf) if (!(field.clock - b.ahead.since < 2) && field.gap(b, x, z) > shelfReach) { counts.dropped++; forget(b); } },
    counts: () => ({ ...counts, waiting: asked.size, shelf: shelf.size, held }),
  };
}

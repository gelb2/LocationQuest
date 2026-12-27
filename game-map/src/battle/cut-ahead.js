// 정본: [큰 건물은 미리 잘라 둔다](../../../design/BATTLE-CANON.md#큰-건물은-미리-잘라-둔다)
// 전용 모형이 선 큰 건물을 작업 스레드에 맡겨 층마다 잘라 둔다. 화면은 모형의 배열을 넘기고, 돌아온 조각을 한 프레임에 건다(ruin-tiers.js).
import { field } from '../../../game-mode/src/field/hook.js';
import { storeys } from '../mapped/facade-grid.js';
import { cutReady, spanCopy } from '../world-real/part-spans.js';
import { modelled, wholeSpans } from './models.js';

/** 묶은 꼭짓점이 이보다 적은 모형은 그 자리에서 자른다. 맥미니의 노드에서 한 채를 떼어 내는 데 1ms쯤이다. */
export const largeFrom = 6000;
/** 필요해진 뒤 이만큼(초) 지나도 오지 않으면 그 자리에서 자른다. */
const patience = .5;
/** 미리 자른 조각이 이만큼(바이트) 쌓이면 더 미리 맡기지 않는다. 전차에서 이만큼(m) 멀어진 건물의 조각은 버린다. */
const shelfRoom = 16e6, shelfReach = 90;
/** 여러 채가 함께 무너져도 곧 걸 것은 이만큼만 맡긴다. 화면은 한 프레임에 한 채만 건다. */
const inHand = 3;
/** 작업 스레드가 맡은 건물의 `model`. 화면은 이 모형을 읽지 않는다. */
const handed = Object.freeze([]);

const begin = () => new Worker(new URL('./cut-worker.js', import.meta.url), { type: 'module' });
const pushOf = b => b.push ?? [Math.sin(b.yaw), Math.cos(b.yaw)];
/** 필요해진 지 얼마 되지 않아 곧 걸 조각이다. */
const soon = ({ ahead }) => field.clock - ahead.since < patience;
/** 전차가 지나쳤고, 곧 떼어 낼 것도 아니다. */
const passed = (b, x, z) => !(field.clock - b.ahead.since < 2) && field.gap(b, x, z) > shelfReach;
/** 낮은 건물은 맞은 쪽부터 무너지게 두 쪽으로 자른다. 미리 자른 것과 다른 쪽에서 맞았으면 다시 자른다. 필요해진 뒤에는 그때의 방향을 지킨다. */
const turned = (b, { made, push, since }) => since === undefined && !(made ? made.tall : b.isTall) && (push[0] !== pushOf(b)[0] || push[1] !== pushOf(b)[1]);

export function cutsAhead(start = typeof Worker === 'undefined' ? undefined : begin) {
  const asked = new Map(), shelf = new Set();   // 답을 기다리는 번호 → 건물, 잘라 둔 건물
  let worker, serial = 0, held = 0, sample, settle;
  const ready = new Promise(resolve => { settle = resolve; });
  const counts = { asked: 0, used: 0, late: 0, dropped: 0, failed: 0 };

  function stop() {
    clear();
    worker?.terminate();
    worker = undefined;
    settle();
  }
  function answer({ data }) {
    if (data.ready) { sample = data.ready; settle(); return; }
    const b = asked.get(data.id);
    asked.delete(data.id);
    // 그사이 조각이 닫혔거나, 기다리다 화면이 잘랐거나, 전투를 나갔다.
    if (b?.ahead?.id !== data.id) { spend(data); return; }
    if (data.error) { counts.failed++; b.ahead.failed = true; return; }
    b.ahead.made = data;
    shelf.add(b);
    held += data.buffer.byteLength;
  }
  /** 다 쓴 자리를 쓰레기 수집을 기다리지 않고 바로 놓는다. 그럴 수 없는 브라우저에서는 작업 스레드로 넘겨 화면이 치우지 않게 한다. */
  function spend({ buffer }) {
    if (!buffer?.byteLength) return;
    if (buffer.transfer) buffer.transfer(0);
    else worker?.postMessage({ spent: buffer }, [buffer]);
  }
  /** 맡긴 일과 잘라 둔 조각을 잊는다. 스레드에 남은 일의 답은 오는 대로 버린다. */
  function forget(b) {
    const { ahead } = b;
    if (b.model === handed) b.model = undefined;
    if (!ahead) return;
    b.ahead = null;
    asked.delete(ahead.id);
    if (shelf.delete(b)) { held -= ahead.made.buffer.byteLength; spend(ahead.made); }
  }
  function clear() {
    for (const b of [...asked.values(), ...shelf]) forget(b);
    if (sample) spend(sample);
    sample = undefined;
  }
  /** 작업 스레드에 맡길 만큼 큰 건물이면 모형의 구간들. 조각이 다 서기 전의 답은 외우지 않는다. */
  function spansOf(b) {
    if (b.large === false || !worker) return;
    const spans = modelled(b) && !b.lasting && wholeSpans(b, field.gap), size = spans ? spans.reduce((sum, { count }) => sum + count, 0) : 0;
    b.large = size >= largeFrom || (b.tile.state === 'built' ? false : undefined);
    return b.large ? spans : undefined;
  }
  function ask(b) {
    const id = ++serial;
    b.model = handed;
    b.ahead = { id, push: pushOf(b), since: undefined, sent: false, materials: undefined, made: undefined, failed: false };
    asked.set(id, b);
    counts.asked++;
    send(b);
  }
  /** 모형의 배열을 떠서 보낸다. 배열이 GPU에만 있으면 읽을 자리로 옮기기 시작하고, 다 옮겨진 뒤에 다시 부르면 보낸다. */
  function send(b) {
    const { ahead, x, z, h, tile: { offset: [ox, oz] } } = b, { id, push } = ahead, spans = spansOf(b);
    if (!spans) { asked.delete(id); ahead.failed = true; return; }
    let still = false;
    for (const { mesh, home, start: first, count } of spans) if (!cutReady(mesh, home, first, count)) still = true;
    if (still) return;
    ahead.sent = true;
    ahead.materials = spans.map(({ mesh }) => mesh.material);
    const shift = [ox - x, -b.baseY, oz - z];
    const parts = spans.map(({ mesh, home, start: first, count }) => ({ ...spanCopy(mesh, home, first, count), shift, paint: mesh.geometry.attributes.color.itemSize }));
    worker.postMessage({ id, h, floor: storeys(b.item).height, tall: b.isTall, push, parts }, parts.flatMap(({ index, attributes }) => [index.buffer, ...attributes.map(({ array }) => array.buffer)]));
  }
  /** 곧 걸 조각이 손에 찼다. */
  function full() {
    let count = 0;
    for (const b of asked.values()) if (soon(b)) count++;
    for (const b of shelf) if (soon(b)) count++;
    return count >= inHand;
  }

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
      const given = sample && { ...sample, materials: [material, material], bytes: new Uint8Array(sample.buffer) };
      sample = undefined;
      return given;
    },
    spend,
    /** 작업 스레드가 자를 건물이면 참. 부품을 화면에서 읽지 않는다. */
    large: b => Boolean(worker && (b.model === handed || b.model === undefined && spansOf(b))),
    /** 큰 모형을 맡아 미리 자르게 한다. 한 번에 한 채씩 보낸다. 낮은 건물은 어느 쪽에서 맞는지 알아야 자를 수 있어 맞은 때 보낸다. */
    prepare(b) {
      if (!worker || b.ahead || b.large === false || b.model !== undefined && b.model !== handed) return;
      if (!b.large && !spansOf(b)) return;
      b.model = handed;
      if (!asked.size && held <= shelfRoom && (b.isTall || b.push)) ask(b);
    },
    /** 지금 떼어 낼 건물의 조각을 기다려야 하는지. 맡기지 않았으면 맡긴다. */
    waiting(b) {
      if (b.group || b.lasting || b.model !== undefined && b.model !== handed) return false;
      if (b.ahead && turned(b, b.ahead)) forget(b);
      if (!b.ahead) {
        if (b.large && worker && full()) return true;
        if (!spansOf(b)) { forget(b); return false; }
        if (full()) return true;
        ask(b);
      }
      const { ahead } = b;
      // 미리 맡긴 것도 기다린 시간은 처음 필요한 때부터 센다.
      ahead.since ??= field.clock;
      if (!ahead.sent && !ahead.failed) send(b);
      return !ahead.made && !ahead.failed && field.clock - ahead.since < patience;
    },
    /** 잘라 둔 조각. 없으면 그 자리에서 자른다. */
    take(b) {
      const { ahead } = b;
      if (!ahead?.made || turned(b, ahead)) { if (ahead && !ahead.failed) counts.late++; forget(b); return; }
      b.ahead = null;
      shelf.delete(b);
      held -= ahead.made.buffer.byteLength;
      counts.used++;
      return Object.assign(ahead.made, { materials: ahead.materials, bytes: new Uint8Array(ahead.made.buffer) });
    },
    forget,
    /** 맡긴 일과 잘라 둔 조각을 모두 잊는다. 전투를 나갈 때 부른다. */
    clear,
    /** 전차가 지나친 건물의 조각을 버린다. 배열이 옮겨지기를 기다리던 것은 다시 보내고, 지나쳤으면 잊는다. */
    tidy(x, z) {
      for (const b of shelf) if (passed(b, x, z)) { counts.dropped++; forget(b); }
      for (const b of asked.values()) if (!b.ahead.sent) { if (passed(b, x, z)) forget(b); else send(b); }
    },
    counts: () => ({ ...counts, waiting: asked.size, shelf: shelf.size, held }),
  };
}

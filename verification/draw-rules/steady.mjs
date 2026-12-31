// 정본: [장면 검사](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 같은 소스는 늘 같은 장면을 만들게 한다. 시계, 난수, 타이머, 작업 스레드의 답이 오는 차례를 정해진 차례 하나로 만든다.
// 실제 시간은 쓰지 않는다. 스레드에 맡긴 일은 정한 시간(`took`)이 걸린 것으로 치고, 시계가 그때에 닿았는데 아직 끝나지 않았으면 시계를 세우고 기다린다.
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';

const { setImmediate: soon } = globalThis, RealDate = globalThis.Date, realNow = performance.now.bind(performance);
/** `calmTurns` 번 잇달아 아무 일도 없으면 약속(Promise)의 사슬도 끝난 것으로 본다. 기다리는 것 없이 타이머만 `mostEvents` 번 돌면 오지 않는 것을 기다리는 것이다. `took` 은 스레드의 일 하나에 걸린 것으로 치는 시간(ms)이다. */
const calmTurns = 10, mostEvents = 400_000, took = 16;

export function steady(first = 20261228) {
  let ticks = 1e6, seed = first, calm = 0, serial = 0, ran = 0;
  const events = new Map(), asked = [], busyUntil = new Map();
  const touch = () => { calm = 0; };
  const add = event => { event.id = ++serial; events.set(event.id, event); touch(); return event; };
  const nextEvent = () => { let found; for (const event of events.values()) if (!found || event.due < found.due || event.due === found.due && event.id < found.id) found = event; return found; };
  function fire(event) {
    if (++ran > mostEvents) throw new Error('장면이 기다리는 것이 오지 않습니다.');
    ticks = Math.max(ticks, event.due);
    if (event.every === undefined) events.delete(event.id); else event.due = ticks + Math.max(1, event.every);
    event.work();
  }
  /** 실제 이벤트 고리의 한 바퀴마다 부른다. 조용해지면 때가 된 일, 기다리는 쪽, 다음 일의 차례로 하나만 한다. */
  function turn() {
    soon(turn);
    if (++calm < calmTurns) return;
    const event = nextEvent(), due = event?.due <= ticks;
    if (!due && asked.length) { ran = 0; touch(); asked.shift()(); return; }
    if (!event || event.working) return;
    touch();
    fire(event);
  }
  const start = (work, ms, given, every) => add({ work: () => work(...given), due: ticks + Math.max(0, Number(ms) || 0), every }).id, stop = id => { events.delete(id); };
  // Node 의 fetch 는 처음 쓸 때 FinalizationRegistry 를 읽는다. 지우기 전에 한 번 연다.
  new Response('');
  process.env.TZ = 'Asia/Seoul';
  performance.now = () => ticks += .002;
  Object.assign(globalThis, {
    setTimeout: (work, ms, ...given) => start(work, ms, given), clearTimeout: stop, setInterval: (work, ms, ...given) => start(work, ms, given, Number(ms) || 0), clearInterval: stop,
    Date: class Date extends RealDate { constructor(...given) { if (given.length) super(...given); else super(Date.now()); } static now() { return 1.8e12 + Math.floor(ticks); } },
    // 안 쓰는 메모리를 거두는 때는 그때그때 다르다. 게임은 이것이 없으면 거둘 때를 재지 않고, 거두기를 앞당기려고 잡는 256MB짜리 빈 배열도 잡지 않는다(collection-watch.js).
    FinalizationRegistry: undefined,
    // 압축은 바로 푼다. 스레드에서 풀면 끝나는 차례가 그때그때 다르다.
    DecompressionStream: class { constructor() { const parts = [], { readable, writable } = new TransformStream({ transform(part) { parts.push(part); }, flush(out) { out.enqueue(new Uint8Array(gunzipSync(Buffer.concat(parts)))); } }); Object.assign(this, { readable, writable }); } },
  });
  Math.random = () => (seed = seed * 48271 % 2147483647) / 2147483647;
  Object.defineProperty(globalThis.crypto, 'subtle', { value: { digest: async (name, bytes) => { const hash = createHash(name.replace('-', '').toLowerCase()).update(ArrayBuffer.isView(bytes) ? bytes : new Uint8Array(bytes)).digest(); return hash.buffer.slice(hash.byteOffset, hash.byteOffset + hash.byteLength); } } });
  // 작업 스레드의 수는 맥마다 다른 값을 읽는다.
  Object.defineProperty(globalThis.navigator, 'hardwareConcurrency', { value: 6 });
  soon(turn);
  return {
    now: realNow, touch,
    wind(ms) { ticks += ms; },
    /** 스레드에 맡긴 일 하나. 한 스레드의 일은 맡긴 차례로 이어진다. `answer(일)` 로 답을 모으고 `done()` 이 불린 뒤에야 그 답을 준다. `drop()` 은 스레드를 닫은 것이다. */
    job(who) {
      const due = Math.max(ticks, busyUntil.get(who) ?? 0) + took, answers = [], event = add({ due, working: true, work: () => { for (const answer of answers) answer(); } });
      busyUntil.set(who, due);
      return { answer(work) { answers.push(work); }, done() { event.working = false; }, drop() { events.delete(event.id); } };
    },
    /** 지금 시각까지의 일과 그 뒤에 이어지는 일이 모두 끝날 때까지 기다린다. 시계는 가지 않는다. */
    settle: () => new Promise(done => { asked.push(done); touch(); }),
  };
}

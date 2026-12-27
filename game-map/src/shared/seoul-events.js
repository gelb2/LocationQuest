// 정본: [지도의 서울 행사](../../../design/UI-CANON.md#지도의-서울-행사)
import { publishedContent } from '../../../src/shared/published.mjs';
import { withOverlay } from '../../../src/shared/seoul-sights/overlay.mjs';

const address = '/seoul-events/map.json', changes = '/api/map/sights', shelfName = 'lq-events', least = 3000;

/** 오늘의 한국 날짜. */
export const koreanDay = (now = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', dateStyle: 'short' }).format(now);

/** 모양이 틀린 행사와 가 볼 곳만 버린다. 행사 목록이 아니면 던진다. */
const placed = ({ at }) => at?.length === 2 && at.every(Number.isFinite);
const readable = ({ received, events, places = [] }) => ({ received,
  events: events.filter(event => event.title?.ko && placed(event) && event.start && event.end), places: places.filter(place => place.name?.ko && placed(place)) });

/** 행사 파일과 운영자가 고친 목록을 한 번 함께 받아 합친다. 받은 행사 파일은 다음에 못 받을 때 쓰게 브라우저에 남긴다. 고친 목록은 남기지 않으며, 못 받으면 모은 자료 그대로다.
 * `arrived` 는 던지지 않는다. 못 받으면 지난번 파일(`old`)을, 그것도 없으면 빈 목록을 준다. */
export function eventBook({ fetcher = globalThis.fetch, store = globalThis.caches, wait = least } = {}) {
  const stop = new AbortController(), begun = performance.now();
  const shelf = (async () => store?.open(shelfName))().catch(() => {});
  async function fresh() {
    const answer = await fetcher(address, { signal: stop.signal });
    if (!answer.ok) throw new Error('행사 파일 ' + answer.status);
    const text = await answer.text(), found = readable(JSON.parse(text));
    shelf.then(kept => kept?.put(address, new Response(text))).catch(() => { /* 저장소가 찼다. */ });
    return found;
  }
  async function before() {
    const kept = await (await shelf)?.match(address);
    return kept ? { ...readable(await kept.json()), old: true } : { events: [], places: [] };
  }
  const collected = fresh().catch(before).catch(() => ({ events: [], places: [] }));
  const arrived = Promise.all([collected, publishedContent(changes, { fetcher, signal: stop.signal })]).then(([book, content]) => withOverlay(book, content));
  let cutting;
  return {
    arrived,
    /** 받기 시작하고 3초가 지났으면 더 기다리지 않는다. 막을 걷을 때 부르므로 지도를 받는 동안에는 3초를 넘겨도 기다린다. */
    settle() {
      cutting ??= setTimeout(() => stop.abort(), Math.max(0, wait - (performance.now() - begun)));
      return arrived.finally(() => clearTimeout(cutting));
    },
  };
}

const books = new WeakMap();
/** 문서 하나에서 한 번 받는 서울 행사. 지도 모드와 게임 모드가 같은 것을 쓴다. 첫 화면은 `veiled` 로 열고 막을 걷을 때 `settle` 을 부른다. 그 밖의 화면은 3초까지만 기다린다. */
export function openEvents(veiled) {
  let book = books.get(document);
  if (!book) { books.set(document, book = eventBook()); if (!veiled) book.settle(); }
  return book;
}

// 정본: [수집과 적재](../../../../SOURCE-PIPELINE-CANON.md#수집과-적재)
// 목록을 20쪽까지 읽고 본 글의 상세를 날마다 다시 받아 SQLite에 적는다. 누리집마다 한 번에 하나씩 받고, 한 곳이 막혀도 나머지는 간다.
import { reader } from './fetch.mjs';
import { factOf, marksOf, readDetail, readList, wantsDetail } from './posts.mjs';
import { anomaly, failureOf, mostPages, mostSilent } from './rules.mjs';

const nap = ms => new Promise(done => setTimeout(done, ms));
/** 한 작업을 빌리는 시간(초). 서울시 표처럼 큰 파일은 길게 빌린다. */
const leases = { list: 90, detail: 90, feed: 900 };
const siteOf = address => new URL(address).origin;
const pageOf = (source, number) => { const address = new URL(source.list); if (number > 1) address.searchParams.set(source.pages, number); return address.href; };
const nameOf = by => typeof by === 'object' ? by.ko : by;

const hostOf = address => new URL(address).host.replace(/^www\./u, '');
/** 이 글만의 주소가 있고 같은 누리집에 있을 때만 상세를 읽는다. 앞의 www는 있어도 없어도 같은 곳이다. */
const own = (source, address) => !(source.address && !source.address.includes('{id}')) && hostOf(address) === hostOf(source.list);

/** SQLite가 다른 프로세스의 쓰기를 기다리다 그만둔 것(SQLITE_BUSY). */
const busy = 5;

/**
 * 실행 하나를 끝까지 돈다. `feeds`는 한 번에 통째로 받는 표({ id, name, list, read(page), save(rows), empty, count(rows) })다. 철마다 비는 표는 `empty`, 행의 배열이 아닌 표는 `count`가 건수를 센다.
 * 돌고 있는 실행이 있으면 `busy`, 오늘 것이 이미 온전하면 `done`을 준다.
 */
export async function collect(store, { key, day, trigger, sources, feeds = [], visit = reader, sleep = nap, tell = () => {}, stop = () => false }) {
  const first = source => ({ id: source.id, name: nameOf(source.by), list: source.list, site: siteOf(source.list), url: source.list, kind: 'list' });
  const opened = store.openRun({ key, day, trigger, sources: [...sources.map(first), ...feeds.map(feed => ({ ...first({ ...feed, by: feed.name }), kind: 'feed' }))] });
  if (!opened.run) return opened;
  const { run, owner } = opened, byId = new Map([...sources, ...feeds].map(source => [source.id, source])), readers = new Map(), silent = new Map(), asked = {};
  if (!opened.resumed) store.atomic(() => { for (const source of sources) for (const [index, url] of (source.more ?? []).entries()) store.enqueue(run.id, { source: source.id, site: siteOf(url), url, kind: 'list', payload: { number: index + 2 } }); });
  let lost = false;
  // 화면을 만드는 일이 자료 파일을 오래 잡고 있으면 이번 박동은 거르고 15초 뒤에 다시 적는다. 잠긴 것과 주인이 바뀐 것은 다르다.
  const beat = setInterval(() => { try { lost ||= !store.beat(run.id, owner); } catch (error) { if (error.errcode !== busy) throw error; tell('자료 파일이 잠겨 박동을 한 번 거름'); } }, 15_000);
  const visitorOf = site => readers.get(site) ?? readers.set(site, visit(site)).get(site);

  /** 원천의 작업이 모두 끝났으면 밀려난 글을 확인하고 닫는다. */
  function advance(id) {
    const source = byId.get(id);
    if (!source || store.pending(run.id, id)) return;
    const broken = store.get(`SELECT last_error_code, last_error FROM tasks WHERE run_id = ? AND source_id = ? AND kind <> 'detail' AND status = 'needs_operator' LIMIT 1`, run.id, id);
    if (source.read) { store.settle(run.id, id, { listed: store.note('feed:' + id)?.count ?? 0 }); return; }
    const count = store.countSeen(run.id, id), failed = broken ? undefined : anomaly({ before: store.baseline(run.id, id, source.since), count, empty: source.empty });
    if (!broken && !failed && !source.naming && !visitorOf(siteOf(source.list)).single) {
      const pushed = store.unseen(run.id, id).filter(item => !item.gone && own(source, item.url) && (row => row.start && row.end >= day)(factOf(source, item)));
      if (store.atomic(() => pushed.reduce((sum, item) => sum + store.enqueue(run.id, { source: id, site: siteOf(source.list), url: item.url, kind: 'detail', key: String(item.id), payload: { pushed: true } }), 0))) return;
    }
    const status = store.settle(run.id, id, { failed: failed ?? undefined, marks: source.naming ? [] : marksOf(source, store.itemsOf(id)) });
    const why = failed ?? (broken ? [broken.last_error_code, broken.last_error].filter(Boolean).join(': ') : '');
    tell(`${id.padEnd(20)} ${status} 글 ${count}${why ? ' · ' + why : ''}`);
  }

  function keepList(task, source, answer) {
    const rows = readList(source, answer.text), number = task.payload?.number ?? 1;
    if (!rows.length && number === 1 && !source.empty && !source.more) return { outcome: 'parse_error', message: '목록이 비었거나 모양이 바뀜' };
    const found = store.saveRows(task, { url: task.url, ...answer }, rows, { start: (number - 1) * 1000 });
    for (const { itemId, title, address } of found) if (wantsDetail(source, title) && own(source, address)) store.enqueue(run.id, { source: source.id, site: task.site, url: address, kind: 'detail', key: String(itemId) });
    // 새 글이 하나도 없으면 마지막 쪽을 지난 것이다.
    if (source.pages && number < mostPages && found.some(({ again }) => !again) && !visitorOf(task.site).single) store.enqueue(run.id, { source: source.id, site: task.site, url: pageOf(source, number + 1), kind: 'list', payload: { number: number + 1 } });
    return {};
  }
  function keepDetail(task, source, answer) {
    const item = store.itemsOf(source.id).find(({ id }) => String(id) === task.item_key);
    if (!item) return {};
    if (answer.failed) { store.saveGone(task); return { outcome: 'gone' }; }
    const read = readDetail(source, item, answer.text);
    if (read) { store.saveDetail(task, { url: task.url, ...answer }, read.data, read.print); return {}; }
    // 목록에서 밀려난 글의 주소에 다른 화면이 나오면 지워진 글이다. 목록에 있는 글이면 누리집의 고장으로 보고 앞서 읽은 것을 쓴다.
    if (task.payload?.pushed) { store.saveGone(task); return { outcome: 'gone' }; }
    if (item.detail?.start) return { outcome: 'parse_error', message: '글에서 제목을 찾지 못함' };
    store.saveDetail(task, { url: task.url, ...answer }, { title: item.list.title });
    return {};
  }
  /** 받은 결과를 한 트랜잭션으로 적는다. */
  const keep = (task, source, answer) => store.atomic(() => {
    const removed = task.kind === 'detail' && (answer.status === 404 || answer.status === 410 || answer.moved);
    if (answer.failed && !removed) { store.finish(task, { outcome: answer.outcome, status: answer.status, code: answer.code, message: answer.failed, transient: answer.transient }); return; }
    store.finish(task, { status: answer.status, ...(source.read ? store.note('feed:' + source.id, { count: answer.count, day }) : (task.kind === 'list' ? keepList : keepDetail)(task, source, answer)) });
  });
  async function fetchFeed(source, visitor) {
    try {
      const rows = await source.read(visitor.page), count = source.count?.(rows) ?? rows.length, why = anomaly({ before: source.empty ? null : store.note('feed:' + source.id)?.count ?? null, count, empty: source.empty });
      if (why) return { outcome: 'parse_error', failed: why, transient: false };
      await source.save(rows);
      return { count };
    } catch (error) { return failureOf(error); }
  }

  async function work(site) {
    const visitor = visitorOf(site);
    while (!lost && !stop()) {
      const { task, next } = store.lease(run.id, site, kind => leases[kind]);
      if (!task) { if (!next) return; await sleep(Math.min(60_000, Math.max(200, Date.parse(next) - store.now()))); continue; }
      const source = byId.get(task.source_id);
      const answer = !source ? { outcome: 'policy_error', failed: '설정에서 뺀 원천', transient: false } : source.read ? await fetchFeed(source, visitor) : await visitor.page(task.url);
      if (lost) return;
      asked[site] = visitor.count ?? 0;
      try { keep(task, source, answer); } catch (error) {
        if (!store.beat(run.id, owner)) return;
        store.atomic(() => store.finish(task, { outcome: 'parse_error', message: String(error.message).slice(0, 300) }));
      }
      silent.set(site, answer.outcome === 'connect_timeout' ? (silent.get(site) ?? 0) + 1 : 0);
      const halted = silent.get(site) >= mostSilent ? store.atomic(() => store.halt(run.id, site, `연결 시간 초과가 ${mostSilent}번 이어져 멈춤`)) : [];
      for (const id of new Set([task.source_id, ...halted])) advance(id);
    }
  }
  try {
    // 앞서 멈춘 실행에서 작업은 끝났지만 닫지 못한 원천을 먼저 닫는다.
    for (const { source_id: id } of store.all(`SELECT source_id FROM run_sources WHERE run_id = ? AND status = 'running'`, run.id)) advance(id);
    for (let sites; !lost && !stop() && (sites = store.all(`SELECT DISTINCT site FROM tasks WHERE run_id = ? AND status IN ('queued', 'leased', 'waiting_retry')`, run.id)).length;) await Promise.all(sites.map(({ site }) => work(site)));
  } finally { clearInterval(beat); }
  if (lost) throw new Error('다른 실행이 이어받음');
  const closed = store.closeRun(run.id, owner);
  store.note('asked', asked);
  return { run: closed, resumed: opened.resumed, asked };
}

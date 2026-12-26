// 시험이 함께 쓰는 가짜 누리집. 시계와 받기를 손으로 돌린다.
import { collect } from './collect.mjs';
import { rowsOf, spread } from './posts.mjs';
import { openStore } from './store.mjs';

export const plainSource = { id: 'x', by: '어느 재단', list: 'https://example.org/list', link: 'no=(\\d+)', kind: 'exhibition' };
export const post = (no, title) => `<li><a href="v?no=${no}">${title}</a></li>`;
export const detail = (title, period, more = '') => '<p>누리집 차림표</p>'.repeat(60) + `<p>${title}</p><p>기간: ${period}</p><p>장소: 1전시실</p>${more}`;
export const at = (day, hour = 3) => Date.parse(`${day}T${String(hour).padStart(2, '0')}:00:00+09:00`);

/** `pages`는 주소마다의 글이나 답 `{ failed, … }`이다. 적지 않은 주소는 404다. */
export function fakeSite(sources = [plainSource], file = ':memory:') {
  const clock = { now: 0 }, asked = [], pages = {};
  const web = { clock, asked, pages, store: openStore(file, { now: () => clock.now, random: () => 0 }),
    sources: day => sources.flatMap(source => spread(source, ...day.split('-'))),
    list(...rows) { pages[sources[0].list] = `<ul>${rows.join('')}</ul>`; },
    async day(day, { key = 'scheduled:' + day, feeds = [], ...more } = {}) {
      clock.now = Math.max(clock.now, at(day)); asked.length = 0;
      return collect(web.store, { key, day, trigger: 'scheduled', sources: web.sources(day), feeds, sleep: async ms => { clock.now += ms; }, ...more,
        visit: () => ({ count: 0, single: false, async page(address) {
          asked.push(address); clock.now += 1200;
          const said = pages[address], answer = typeof said === 'function' ? said(asked.filter(one => one === address).length) : said;
          return answer === undefined ? { failed: 'HTTP 404', outcome: 'http_error', status: 404, transient: false } : typeof answer === 'string' ? { text: answer, status: 200, type: 'text/html' } : answer;
        } }) });
    },
    rows: (day, id = sources[0].id) => rowsOf(web.store, web.sources(day).find(source => source.id === id), day) };
  return web;
}

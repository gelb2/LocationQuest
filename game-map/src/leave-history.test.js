// 정본: [화면 배치](../../design/UI-CANON.md#화면-배치)
import assert from 'node:assert/strict';
import test from 'node:test';
import { admitEntry, goHome, openBattle, openCity, watchReturn } from './shared/entry-pass.js';

function tab() {
  const pages = [new URL('https://game.test/')], session = new Map();
  let at = 0;
  const document = () => {
    const url = pages[at], events = new Map();
    const page = {
      location: {
        href: url.href, pathname: url.pathname, search: url.search,
        assign(href) { pages.splice(++at, Infinity, new URL(href, url)); },
        replace(href) { pages[at] = new URL(href, url); },
      },
      history: { state: null, replaceState(state) { this.state = state; } },
      sessionStorage: { getItem: key => session.get(key), setItem: (key, value) => session.set(key, value), removeItem: key => session.delete(key) },
      addEventListener: (type, work) => events.set(type, work),
      show: persisted => events.get('pageshow')?.({ persisted }),
    };
    page.top = page;
    return page;
  };
  return { document, step: offset => { at += offset; return document(); }, paths: () => pages.map(url => url.pathname) };
}

const battle = '/game-map/battle.html?city=seoul&view=3d&battle=1';
const flat = '/game-map/explore.html?city=seoul&view=2d';

test('입장 뒤로 홈에 가고 앞으로 돌아와도 다 쓴 통행증으로 전투를 켤 수 없다', () => {
  const one = tab(), home = one.document();
  assert.equal(admitEntry(home), 'home');
  assert.equal(openBattle(battle, home), true);
  assert.equal(admitEntry(one.document()), 'battle');
  assert.equal(admitEntry(one.step(-1)), 'home');
  assert.equal(admitEntry(one.step(1)), 'home');
  assert.deepEqual(one.paths(), ['/', '/game-map/home.html']);
});

test('전투를 마치고 홈에서 새 탐색을 열어도 전투 주소가 남지 않는다', () => {
  const one = tab();
  openBattle(battle + '&debug&seed=2', one.document());
  const fight = one.document();
  assert.equal(admitEntry(fight), 'battle');
  fight.history.state.argosOperation = { plan: 'short' };
  goHome(fight);
  const home = one.document();
  assert.equal(admitEntry(home), 'home');
  assert.equal(home.location.search, '?debug=&seed=2');
  assert.deepEqual(home.history.state, { homeBehind: true });
  assert.equal(openCity(flat, home), true);
  assert.equal(admitEntry(one.document()), 'explore');
  assert.deepEqual(one.paths(), ['/', '/game-map/explore.html']);
});

test('브라우저가 보관해 둔 탐색 화면을 그대로 되살리지 않는다', () => {
  const one = tab();
  openCity(flat, one.document());
  const page = one.document();
  assert.equal(admitEntry(page), 'explore');
  watchReturn(page);
  page.show(false);
  assert.equal(one.paths().at(-1), '/game-map/explore.html');
  page.show(true);
  assert.equal(one.paths().at(-1), '/game-map/home.html');
});

// 정본: [공용 지도와 두 모드](../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)
// 첫 화면, 탐색, 2D, 전투, 광주, 남산 판을 열어 장소·구역·시각·위치·모드·뒤로 가기·고장을 돌리고, 부른 차례와 화면에 남은 글을 적는다.
// 모드는 첫 화면의 두 단추로만 들어가고 메인화면으로만 나온다. 지도 주소로 여는 가지는 고른 모드를 이어 여는 새 페이지이고, 통행증 없이 연 주소(`raw`)는 첫 화면이 된다.
// 다시 적기: node verification/explore-page/record.mjs   모두 보기: EXPLORE_PAGE_ALL=1 node verification/explore-page/record.mjs /dev/stdout
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { borrow, broken, clock, faults, kit, openTab, plain, said, say, spy, tick, trip, wait } from './stage.mjs';
import { Event, draw } from './dom.mjs';

const from = path => new URL('../../game-map/' + path, import.meta.url), json = path => JSON.parse(readFileSync(from(path)));
const { registerAds } = await import(from('src/mapped/ad-ports.js'));
registerAds({ billboards: () => {}, loadPixelAds: async () => ({ pixelAds: () => {} }) });
const { openExplorePage } = await import(from('src/explore/page.js'));
const { openBattlePage } = await import(from('src/battle/on-page/page.js'));
const { homeFlight } = await import(from('src/mapped/home-flight.js'));
const { mountBoot } = await import(from('src/boot.js'));
const { coverLoading } = await import(from('src/shared/loading-cover.js'));
const { openPageWork, pageEntry, pageLifetime, savePageState, startPage } = await import(from('src/shared/page-entry.js'));
const { tileFrame } = await import(from('src/mapped/tile-index.js'));
const { centerOf } = await import(from('src/mapped/mode-address.js'));
const { allowReopen, chooseMode, firstScreen, openPage, pictureOnly } = await import(from('src/shared/entry-pass.js'));
// node 가 모듈을 읽으며 내는 주의에는 프로세스 번호가 있다. 기록을 시작하기 전에 흘려보낸다.
await new Promise(done => setTimeout(done, 50));
const indexes = { '/game-map/cities/seoul/': json('public/cities/seoul/tiles/index.json'), '/game-map/': json('public/tiles/index.json') };

const roller = seed => { let a = seed * 0x9E3779B1 | 0; return () => { a = a + 0x6D2B79F5 | 0; let v = Math.imul(a ^ a >>> 15, 1 | a); v = v + Math.imul(v ^ v >>> 7, 61 | v) ^ v; return ((v ^ v >>> 14) >>> 0) / 4294967296; }; };
const hash = text => createHash('sha256').update(text).digest('hex').slice(0, 12), all = Boolean(process.env.EXPLORE_PAGE_ALL);
const day = { day: 200, minute: 700 };

/** 구역 하나의 장소와 길. 이름과 좌표는 구역마다 다르다. */
function regionData(base, id) {
  const [east, north] = indexes[base].regions[id], n = id.length;
  const at = [[40 + n, 60], [-120, 30 * n], [200, -90 - n]];
  return {
    manifest: { id, originWgs84: centerOf([127, 38], [east - 200000, 600000 - north]).reverse(), bounds: [-600, -600, 600, 600], revision: id + '-r1', ...n % 2 && { focus: [-300, -200, 500, 400] } },
    elevation: { cols: 3, rows: 3, pitch: 600, origin: [-600, -600], heights: [0, 1, 2, 3, 4, 5, 6, 7, 8] },
    places: { landmarks: at.map((point, i) => ({ id: `${id}-${i}`, title: `${id} 장소 ${i}`, source: i !== 1 && '자료', point, baseY: 1, ...i === 2 && { unnamed: n % 3 === 0 } })) },
  };
}
const seoul = '37.5663,126.9779';
/** 서버가 답하는 다음 장소. */
const steps = {
  없음: undefined, 미션: { href: '/quests/3', label: '미션 열기', title: '도심 한 바퀴', active: true, spot: { latitude: 37.5663, longitude: 126.9779 } },
  '찾을 곳': { href: '/quests/4', label: '다음 미션 보기', spots: [{ latitude: 37.5512, longitude: 126.9882 }, { latitude: 37.5702, longitude: 126.9768 }] },
  이름없음: { href: '/', label: '코스 고르기' }, 광주: { href: '/quests/5', label: '미션 열기', title: '경안천', active: true, spot: { latitude: 37.4100, longitude: 127.2560 } }, 고장: 'offline',
};
const kinds = {
  '첫 화면': { at: '/' }, '첫 화면 손': { at: '/', touch: true }, '첫 화면 자료 아낌': { at: '/', saveData: true, step: '미션' }, '첫 화면 정지': { at: '/', reduced: true },
  탐색: { at: '/game-map/index.html?view=3d&city=seoul', step: '미션' }, '탐색 손': { at: '/game-map/index.html?view=3d&city=seoul&region=jung', touch: true, step: '찾을 곳' }, '탐색 구역': { at: '/game-map/index.html?view=3d&region=jongno&light=night' },
  '탐색 자리': { at: `/game-map/index.html?city=seoul&at=${seoul}&run=r1`, step: '찾을 곳' }, '탐색 장소': { at: `/game-map/index.html?spot=${seoul}&city=seoul&name=시청&kind=공공기관`, step: '이름없음' }, 고르기: { at: '/game-map/index.html', step: '광주', raw: true },
  '평면 서울': { at: '/game-map/index.html?view=2d&city=seoul&region=jung', step: '미션' }, 평면: { at: '/game-map/index.html?view=2d&region=gyeongan', step: '광주' }, '평면 손': { at: '/game-map/index.html?view=2d&city=seoul&region=jung', touch: true }, 광주: { at: '/game-map/index.html?view=3d&city=gwangju&clock=0830&date=0801', step: '광주' }, '조각 없이': { at: '/game-map/index.html?view=3d&region=gyeongan&tiles=0' },
  전투: { at: '/game-map/index.html?battle=1&city=seoul', operation: true }, '전투 손': { at: '/game-map/index.html?battle=1&city=seoul&region=namsan', touch: true, operation: true }, '전투 광주': { at: '/game-map/index.html?battle=1&city=gwangju' },
  작전: { at: '/game-map/index.html?city=seoul&view=3d&operation=1', raw: true }, '남산 판': { at: '/game-map/index.html?view=board&tiles=0' }, '끼운 지도': { at: `/game-map/index.html?view=3d&region=jung`, framed: true, step: '미션' }, 촬영: { at: '/game-map/index.html?view=3d&region=jung&still=1&light=dusk' },
};
/** 정해 둔 차례에서만 여는 주소. 단추를 누르지 않고 모드의 주소를 바로 열었다. */
const addresses = {
  '주소 탐색': { at: '/game-map/index.html?view=3d&city=seoul&region=jung', raw: true }, '주소 장소': { at: `/game-map/index.html?view=3d&city=seoul&spot=${seoul}&name=시청`, raw: true }, '주소 전투': { at: '/game-map/index.html?battle=1&city=seoul', raw: true, operation: true },
};
/** 정해 둔 차례가 가야 할 화면에 가지 못했다. 기록으로 남기지 않고 바로 실패한다. */
class Missed extends Error {}
const failures = {
  '파일 없음': () => Object.assign(new Error('없는 파일'), { status: 404 }), '모듈 없음': () => new TypeError('Failed to fetch dynamically imported module: x'), 형식: () => new TypeError("Cannot read properties of null (reading 'precision')"),
  '그래픽 없음': () => new Error('Error creating WebGL context.'), 자료: () => new Error('자료가 잘못됐습니다.'),
};

/** 고르기로는 드물게 지나가는 차례. */
const courses = [
  ['평면 손', '입체로…', '전환…@투입', '전환…', '뒤로…'], ['평면', '입체로…', '구역…', '평면으로…', '입체로…', '구역…', '평면으로…', '위치', '입체로…', '전환…'], ['평면 서울', '전환…!투입@투입', '전환…@무장고+투입', '전환…'], ['평면 서울', '전환…@무장고+투입', '전환…', '평면으로…', '전환…@무장고'],
  ['평면 서울', '입체로…', '전환…!전투 지도 만들기@투입', '전환~@투입', '뒤로…'], ['탐색', '엶!전투 준비', '평면으로…', '전환…!전투 준비:자료@투입', '전환…', '뒤로…'], ['탐색', '엶!조각 목록', '다시 열기', '전환…!전투 조각 목록:자료@투입', '다시 열기'], ['남산 판', '엶!조각 목록', '다시 열기'], ['조각 없이', '엶!둘레', '위치', '구역…', '평면으로…!지도 만들기:자료', '다시 열기'],
  ['첫 화면', '첫 화면 투입~@기다림+투입', '주소 지도', '뒤로…'], ['첫 화면', '첫 화면 탐색…', '뒤로…!비행 다시', '앞으로…'], ['첫 화면', '첫 화면 탐색…', '뒤로~', '앞으로~', '뒤로…', '첫 화면 투입…@투입', '뒤로~', '앞으로…'], ['첫 화면', '숨김@새 판', '첫 화면 탐색…!지도 만들기:자료', '다시 열기', '탐색 확인', '나감…', '첫 화면 탐색…'],
  ['첫 화면', '첫 화면 투입…!투입@투입', '다시 시도…', '첫 화면 탐색…', '탐색 확인', '전환…@투입', '전투 확인'],
  ['탐색', '평면으로…', '전환…@투입', '전투 확인', '연결 끊김', '뒤로…', '첫 화면 확인', '앞으로…', '첫 화면 확인', '첫 화면 탐색…'],
  ['탐색', '주소 지도', '전환~@기다림+투입', '뒤로…', '전환…@투입', '나감…', '첫 화면 탐색…', '평면으로…', '뒤로…'], ['탐색', '평면으로…', '덮인 지도 끊김', '전환…@투입', '연결 끊김'],
  ['탐색', '평면으로…', '전환…!투입@투입', '다시 시도…', '첫 화면 탐색…', '평면으로…', '입체로…'], ['탐색 구역', '구역…', '장소', '평면으로…', '구역…', '입체로…', '위치'], ['평면', '입체로…', '평면으로…', '입체로…', '연결 끊김', '그냥…'], ['전투', '연결 끊김', '숨김@새 판', '전환…', '전환…@투입'], ['전투 손', '연결 끊김', '전환…', '평면으로…', '입체로…', '전환…@투입'],
  ['첫 화면', '첫 화면 투입…@미리+무장고+투입', '전환…'], ['평면 서울', '주소 지도', '입체로~', '뒤로~', '앞으로…'],
  ['고르기', '그냥…', '주소 지도', '전환…@투입'], ['탐색', '엶!지도 만들기:파일 없음', '그냥…', '전환…@투입', '전투 확인'], ['탐색', '엶!지도 만들기:형식'], ['탐색 구역', '엶!지도 만들기:그래픽 없음', '다시 열기'], ['조각 없이', '엶!구역 자료:자료', '다시 열기'], ['평면', '입체로…!평면1.destroy', '평면으로…!지도 만들기:모듈 없음'], ['탐색', '숨김@새 판', '전환…@투입', '전환…'], ['첫 화면', '저장 거부', '첫 화면 탐색…', '전환…@투입', '연결 끊김', '새로 고침'],
  // 관광코스를 보다가 장소·구역·지도·모드를 바꾼다.
  ['탐색', '위치', '코스', '코스 표식', '위치', '구역…', '코스 표식'], ['탐색', '평면으로…', '코스', '전환…@투입', '코스 없음 확인', '전환…', '코스', '뒤로…'], ['탐색 구역', '코스', '평면으로…', '입체로…', '코스', '코스', '주소 지도'], ['첫 화면', '첫 화면 탐색…', '코스', '뒤로…', '앞으로…', '첫 화면 확인', '첫 화면 탐색…', '코스', '전환…!투입@투입'], ['탐색', '코스', '장소…', '코스', '장소…', '코스', '장소…'], ['광주', '탐색 확인', '코스 없음 확인'],
  // 첫 화면으로 돌아와 메뉴만 띄운 뒤에 새 판이 나와도 그 지도와 전투로 잇는다.
  ['첫 화면', '첫 화면 탐색…', '뒤로…', '숨김@새 판', '첫 화면 투입…@투입', '뒤로…', '첫 화면 탐색…'],
  // 두 모드는 첫 화면을 거쳐서만 오간다. 처음부터와 이어서 투입하고, 바로 바꾸라는 부탁과 떠 있지 않은 단추의 누름은 듣지 않는다.
  ['첫 화면', '첫 화면 탐색…', '탐색 확인', '숨은 단추', '나감…', '첫 화면 확인', '첫 화면 투입…@새로투입', '전투 확인', '나감…', '첫 화면 확인', '첫 화면 투입…@이어투입', '전투 확인', '바로 탐색', '전투 확인', '나감…', '첫 화면 탐색…', '탐색 확인'],
  // 2D 지도에서도 메인화면으로 나간다.
  ['첫 화면', '첫 화면 탐색…', '평면으로…', '탐색 확인', '나감…', '첫 화면 확인', '첫 화면 투입…@투입', '전투 확인'],
  // 광주를 골라 두 모드에 들어간다. 도시를 옮기는 단추는 탐색에서만 듣는다.
  ['첫 화면', '도시 막힘', '도시 넘김', '첫 화면 탐색…', '그냥…', '탐색 확인', '도시', '그냥…', '탐색 확인', '나감…', '그냥…', '첫 화면 확인'], ['첫 화면', '도시 넘김', '첫 화면 투입…', '그냥…', '전투 확인', '도시 막힘', '전투 확인', '나감…', '그냥…', '첫 화면 확인'],
  // 전투가 갑자기 닫혔으면 투입 단추가 그 전투를 잇는다. 새로 고치면 첫 화면이고 새 작전을 고른다.
  ['첫 화면', '첫 화면 투입…@투입', '전투 확인', '숨김', '갑자기 닫힘', '그냥…', '첫 화면 확인', '첫 화면 투입…', '그냥…', '전투 확인'], ['첫 화면', '첫 화면 투입…@투입', '전투 확인', '새로 고침', '그냥…', '첫 화면 확인', '첫 화면 투입…@투입', '전투 확인'],
  // 모드의 주소를 바로 열면 첫 화면이 뜬다. 장소의 링크는 둘러보기를 누를 때 잇는다.
  ['주소 탐색', '첫 화면 확인', '첫 화면 탐색…', '탐색 확인'], ['주소 장소', '첫 화면 확인', '첫 화면 탐색…', '그냥…', '탐색 확인', '나감…', '그냥…', '첫 화면 확인'], ['주소 전투', '첫 화면 확인', '첫 화면 투입…@투입', '전투 확인'],
];

async function session(kind, seed, each, course) {
  const set = kinds[kind] ?? addresses[kind], roll = roller(seed * 977 + kind.length * 31), pick = list => list[Math.floor(roll() * list.length)], chance = part => roll() < part;
  clock.now = 1000; clock.id = 0; clock.timers.clear(); clock.frames.clear(); faults.clear(); broken.clear(); said.length = 0; kit.refuse = false; kit.setTouch(Boolean(set.touch));
  const sight = { map: undefined, count: 0, mount: undefined, choose: undefined, screens: [], script: [], released: false, bar: undefined, mounts: [] };
  const server = async url => {
    await wait(30); const answer = (body, status = 200) => ({ ok: status < 400, status, json: async () => body, blob: async () => body, arrayBuffer: async () => body });
    if (steps[set.step] === 'offline' || sight.offline) throw new TypeError('끊김');
    if (url.startsWith('/game-map/assets/')) return answer(url, seed === 3 ? 404 : 200); // 셋째 판은 오프닝을 못 받아 앞의 로딩 막으로 투입한다.
    if (url.startsWith('/api/me/next')) return answer(steps[set.step] ?? {}, steps[set.step] ? 200 : 401);
    if (url === '/api/me/places') return answer({ places: seed % 2 ? [{ name: '숭례문', latitude: 37.5600, longitude: 126.9753 }, { name: '숭례문', latitude: 37.5601, longitude: 126.9753 }, { name: '바다', latitude: 30, longitude: 120 }] : [] });
    return answer({}, sight.released ? 404 : 200);
  };
  const original = new URL(set.at, 'https://quest.test');
  if (original.pathname.endsWith('index.html') && !set.raw && !set.framed && !pictureOnly(original.searchParams)) {
    const battling = original.searchParams.has('battle');
    original.pathname = battling ? '/game-map/battle.html' : '/game-map/explore.html';
    if (battling && !original.searchParams.has('view')) original.searchParams.set('view', '3d');
  }
  const tab = openTab(original.href, { server, reduced: set.reduced, framed: set.framed, saveData: set.saveData, geolocation: seed !== 3 });
  const operationAt = () => ({ origin: { id: 'o', name: '출발', at: [900 + Math.round(roll() * 4000), 2700 + Math.round(roll() * 3000)] }, yaw: 1, plan: pick(['short', 'long']), stops: [], fresh: chance(.3) });
  if (set.operation) tab.entries[0].state = { argosOperation: { ...operationAt(), fresh: true } };

  // 지도와 화면의 대역
  const scene = (name, own) => { const it = spy(name, Object.defineProperties({ tiled: false, wide: false, flyingOver: false, mode: undefined, looking: undefined, snapshot: () => sight.mount }, Object.getOwnPropertyDescriptors(own))); sight.map = it; return it; };
  kit.makePixelScene = async (mount, data, choose, options) => {
    const name = '평면' + ++sight.count; sight.mounts.push(mount); say('2D 지도', data.places.landmarks.map(one => one.id), Object.keys(data).sort(), options.region.id, options.city.id); sight.mount = mount; sight.choose = choose; await wait(60); trip('지도 만들기');
    if (!options.index) return scene(name, { looking: () => [30, 40] });
    // spy는 없는 속성도 함수로 돌려준다. 2D 조각 지도의 시점, 도시, 선택은 실제로 보관한다.
    const frame = tileFrame(options.index, options.opened);
    let target = options.at ?? [30, 40], zoom = 2, from;
    return scene(name, {
      wide: true, looking: () => [...target], selectedPin: () => from,
      cityAt(point) {
        const id = frame.at(...point);
        if (Object.hasOwn(options.index.tiles, id)) return options.city.id;
        return options.neighbours.find(city => Object.hasOwn(indexes['/game-map/' + city.path].tiles, id))?.id;
      },
      view: () => ({ target: [target[0], 0, target[1]], zoom, offset: [0, 1, .001] }),
      restore(state) { target = [state.target[0], state.target[2]]; zoom = state.zoom ?? zoom; },
      moveTo(_, at) { target = at; from = undefined; },
      focus(place) { if (place.point) target = place.point; from = place.from; },
    });
  };
  kit.makeMappedWorld = async (mount, data, choose, signal, time, ring, tiles, seats) => {
    const name = '지도' + ++sight.count, { index, ...rest } = tiles ?? {}, target = [20, 30];
    sight.mounts.push(mount); say('3D 지도', data.places.landmarks.map(one => [one.id, one.point]), time, Boolean(ring), rest, seats?.mode); sight.mount = mount; sight.choose = choose; sight.signal = signal;
    await wait(80); if (seats?.mode) trip('전투 지도 만들기'); trip('지도 만들기'); if (signal.aborted) say('끊긴 뒤에 만듦');
    let flying = Boolean(tiles?.flyover), ready = Boolean(tiles?.battle || tiles?.battleReady && flying);
    sight.fighting = Boolean(tiles?.battle);
    const mode = tiles && seats?.mode && spy(name + '.전투', {
      get battleReady() { return ready; }, get tankPoint() { return [target[0] + 5, target[1]]; }, get recoveryStart() { return { at: [target[0] + 5, target[1]], navigation: seed === 2 && !tiles.operation ? undefined : { id: 'n' } }; },
      prepareBattle: async () => { await wait(40); trip('전투 준비'); ready = true; }, openArmory: async () => { await wait(40); trip('무장고'); ready = true; },
      stageBattle: async (at, progress) => { progress(.5); await wait(60); trip('투입'); ready = true; flying = false; progress(1); if (at) [target[0], target[1]] = at; }, stageExplore: async progress => { progress(.7); await wait(30); trip('돌아옴'); },
      setBattle: on => { sight.fighting = on; }, beginBattle: () => { trip('전투 시작'); }, resortie: async () => { await wait(40); trip('재출격'); },
    });
    return scene(name, { tiled: Boolean(tiles), mode, whole: tiles && (async (waits, until) => { await wait(30); if (until?.aborted) throw until.reason; waits?.(); await wait(40); }), get flyingOver() { return flying; }, looking: () => [...target], view: () => ({ target: [target[0], 3, target[1]], zoom: 2 }), moveTo: (_, at) => { [target[0], target[1]] = at; }, focus: place => { if (place.point) [target[0], target[1]] = place.point; },
      prepareFlightEntry: async (phase, waiting) => { phase('map'); await waiting; await wait(40); trip('비행 준비'); ready = true; },
      leaveFlight: async () => { await wait(50); trip('하강'); flying = false; }, enterFlight: async () => { await wait(50); trip('비행 다시'); flying = true; } });
  };
  // 첫 로딩에서 받는 것. 셋째 판은 서버가 답하지 못한다.
  const receive = name => async () => { say(name); await wait(30); if (seed === 3) throw new Error(name + ' 고장'); };
  kit.mapShelf = () => ({ fetch: undefined, heard: work => work, receive: receive('묶음 받기'), more: receive('더한 코스의 조각 받기') }); kit.courseTiles = async () => { say('더한 코스의 조각 고르기'); return []; }; kit.mapPacks = () => ({ packs: [], known: [] });
  kit.launchTiles = () => []; kit.receiveTiles = receive('조각 받기'); kit.receiveModules = receive('전투 스크립트 받기'); kit.receiveSurroundings = receive('둘레 파일 받기');
  kit.courseReady = async () => {};
  kit.prepareOperation = async ({ base, city, signal }) => { say('작전 자료', base, city?.id, signal); await wait(30); trip('작전 자료'); return { signal, defaults: { snapped: [900, 2700] }, releasePanel: () => say('작전 자료 놓음'), openOperation: options => kit.openOperation(options) }; };
  kit.prepareOperationScreen = (assets, city) => say('작전 화면 준비', city.id); kit.prepareAmbience = async () => { say('배경 소리'); await wait(10); };
  // 준비가 끝나고 0.2초 뒤에 화면을 눌러 넘어간다.
  kit.openingShow = ({ files }) => {
    say('오프닝 준비', Object.keys(files.voices));
    let on = false, left = false, leaving = false, disposed = false, over, finish;
    const drop = () => { if (on) { on = left = leaving = false; say('오프닝 걷음'); } };
    return {
      get on() { return on; }, wake: () => say('오프닝 소리 켬'), drop,
      begin() { if (on) return; on = true; over = new Promise(done => { finish = done; }); say('오프닝 시작'); },
      async leave(sounds, commit) {
        say('오프닝 뒤 준비 끝'); wait(200).then(finish); await over; await wait(60);
        if (disposed) return;
        leaving = true; sounds(.9);
        const steps = commit(), back = left; while (steps?.next && !steps.next().done) await wait(16);
        left = false; if (back) return; say('오프닝에서 전투로'); await wait(90); drop();
      },
      quit() { if (on && !leaving) { left = true; say('오프닝 뒤로'); finish(); } },
      dispose() { disposed = true; drop(); finish?.(); },
    };
  };
  kit.openOperation = async ({ center, preview, armory, prepared, cancelled, launch }) => {
    say('작전 화면', center, Boolean(prepared)); trip('작전 화면');
    const { document } = tab, dialog = document.createElement('dialog'); dialog.className = 'argos-operation'; document.body.append(dialog); dialog.showModal();
    let closed; const shut = new Promise(done => dialog.addEventListener('close', () => { closed = true; dialog.remove(); done(); }));
    for (const act of sight.script.splice(0)) {
      if (closed) break;
      if (act === '미리') { await Promise.race([preview([1200, 2900]), shut]); await wait(20); }
      if (act === '무장고') await Promise.race([armory([1200, 2900]).catch(error => say('무장고 오류', error)), shut]);
      if (act === '기다림') await Promise.race([wait(200), shut]);
      if (act.endsWith('투입') && !closed) { const operation = operationAt(); if (act !== '투입') operation.fresh = act === '새로투입'; launch?.(); dialog.remove(); say('고른 작전', cancelled()); return operation; }
    }
    if (!closed) dialog.close(); return undefined;
  };
  kit.mountTimeline = (home, { battle, clock: first, change }) => { say('시간 막대', battle, first); sight.bar = change; return spy('막대'); };
  kit.regionList = (regions, now, move) => { say('구역 목록', regions.length, now); const list = tab.document.createElement('div'); list.className = 'region-list'; list.dataset.now = now; list.call = text => { list.dataset.called = text; }; list.open = on => say('목록 폄', on); sight.move = move; sight.regions = regions; return list; };
  // 관광코스는 지도에 시키는 일만 한다. 화면은 explore-courses.test.js 가 본다.
  sight.tour = undefined;
  kit.mountCourses = ({ map, closePlaces }) => {
    let places, pending, stop = 0;
    const show = () => {
      map.show(places, places[stop].point); map.height(...places[stop].point); map.route(places.map(place => place.point)); map.focus(places[stop]);
    };
    return sight.tour = {
      get open() { return Boolean(places); },
      begin() {
        if (!map.ready()) return '준비 안 됨';
        closePlaces(); stop = 0; places = [[37.5700, 126.9820], [37.5760, 126.9850]].map((at, i) => ({ id: '코스-' + i, title: '코스 ' + i, source: '자료', point: map.point(...at) }));
        show(); return '';
      },
      pick(index) { if (!places) return false; say('코스가 받음', index); if (places[index]) { stop = index; map.focus(places[index]); } return true; },
      look() { say('코스 다시 봄', map.ready()); if (pending && map.ready()) { places = pending; pending = undefined; show(); } },
      suspend() { if (places) { pending = places; map.route(); map.back(); places = undefined; } },
      end() { pending = undefined; if (!places) return; say('코스 끝', map.ready()); if (map.ready()) { map.route(); map.back(); } places = undefined; },
    };
  };
  kit.mountIdle = () => ({ start() {}, wake() {}, dispose() {} }); kit.openSoundSettings = () => say('소리 설정');
  kit.loadTileIndex = async base => { say('조각 목록', base); await wait(20); if (tab.window.location.pathname.endsWith('/battle.html')) trip('전투 조각 목록'); trip('조각 목록'); return indexes[base]; };
  kit.loadTileAreas = async base => { say('동네 이름', base); await wait(40); if (seed === 3) return null; return { cells: 1, names: ['가동', '나동', '다동'], tiles: Object.fromEntries(Object.keys(indexes[base].tiles).map((id, i) => [id, String(i % 3)])) }; };
  const cut = url => url.match(/^(.*?)data\/([^/]+)\/$/).slice(1);
  kit.loadRegionPlaces = async url => { say('구역 장소', url); await wait(20); trip('구역 장소'); return { ...regionData(...cut(url)), lite: true }; };
  kit.holdScene = async url => { say('구역 자료 들기', url); await wait(20); return undefined; };
  kit.loadMappedScene = async url => {
    say('구역 자료', url); await wait(40); trip('구역 자료');
    const line = (a, b) => Array.from({ length: 9 }, (_, i) => [a[0] + (b[0] - a[0]) * i / 8, a[1] + (b[1] - a[1]) * i / 8]);
    return { ...regionData(...cut(url)), mobility: { roads: [{ centerlines: [line([-400, 0], [400, 0]), line([0, -400], [0, 400])] }], bridges: [] }, street: { crosswalks: [] } };
  };
  kit.loadMappedRing = async url => { say('둘레', url); await wait(20); trip('둘레'); return { ring: 1 }; }; kit.withRing = (data, ring) => ({ ...data, ...ring });

  function enter() {
    tab.load();
    sight.map = sight.move = sight.choose = sight.bar = sight.tour = undefined;
    sight.mounts.length = 0;
    sight.fighting = false;
    const { window, document } = tab, page = pageEntry();
    const { entered, tool, configuration } = page;
    if (entered === 'home' && tab.leaving) return;
    if (tool && window.location.pathname.endsWith('index.html')) {
      void openPage('/game-map/explore.html' + window.location.search, window, { replace: true });
      return;
    }
    const selection = entered ?? (tool ? 'explore' : 'home');
    startPage(page);
    if (selection === 'home') {
      const boot = mountBoot();
      pageLifetime(boot.close);
      void openPageWork(() => boot.still ? boot.ready() : homeFlight(boot), { failed: boot.failed });
    } else {
      const cover = coverLoading(selection === 'battle');
      const ads = { billboards: () => {}, loadPixelAds: async () => ({ pixelAds: () => {} }) };
      void openPageWork(() => selection === 'battle' ?
        openBattlePage(configuration, cover, ads.billboards) : openExplorePage(configuration, cover, ads), { cover });
    }
    if (selection !== 'battle') savePageState();
  }
  const find = selector => tab.document.querySelector(selector), text = selector => { const one = find(selector); return one ? (one.hidden ? '(숨김)' : '') + one.textContent : '없음'; };
  const bootUp = () => Boolean(find('#boot')) && !find('#boot').hidden, bootState = () => !find('#boot') ? '없음' : !bootUp() ? '숨김' : find('#boot').hasAttribute('data-error') ? '실패' : find('#boot').hasAttribute('data-loading') ? '준비' : '뜸';
  let shown = [];
  /** 앞 줄과 달라진 것만 적는다. */
  const tell = (name, result = '') => {
    const lines = said.splice(0), counts = {}, body = tab.document.body, { pathname, search } = tab.window.location;
    for (const line of lines) { const key = line.slice(0, line.indexOf('(')); counts[key] = (counts[key] ?? 0) + 1; }
    const stops = tab.document.querySelectorAll('.stop'), kept = [...tab.local.kept.keys(), ...tab.session.kept.keys()].map(key => key.replace('lq:', ''));
    const look = [pathname + search, `기록 ${tab.at + 1}/${tab.entries.length} ${Object.keys(tab.window.history.state ?? {})}`, `몸 ${[...body.attributes.keys()].sort()}`, `모드 ${find('#scene').dataset.mode} ${find('#scene').children.map(one => one.className)}`, tab.document.title, text('.place-name'), text('#walk-status'), text('#go-home'), `첫 화면 ${bootState()}`, `덮개 ${text('#overlay')}`,
      `장소 ${stops.length} ${stops.filter(one => one.getAttribute('aria-pressed') === 'true').map(one => one.dataset.landmark)}`, text('.stage-note'), text('#light'), `창 ${tab.document.querySelectorAll('dialog').map(one => one.className)}`, `저장 ${kept}`], fresh = look.filter((part, i) => part !== shown[i]).join(' · ');
    shown = look;
    each(`${kind} ${seed} · ${name} | ${result} | ${fresh} | 문서 ${hash(draw(tab.document))} | 부름 ${lines.length} ${hash(lines.join('\n'))} ${Object.entries(counts).map(([key, n]) => key + (n > 1 ? '×' + n : '')).join(' ')}`);
    if (all) { for (const line of lines) each('    ' + line); each('    ' + draw(tab.document)); }
  };
  /** 페이지를 떠났으면 새 문서로 연다. */
  const settle = async (frames = 30) => {
    let result = '';
    for (let i = 0; tab.leaving && i < 4; i++) {
      const { how, url } = tab.leaving; result += ' → ' + how;
      if (!['뒤로', '앞으로', '닫힘'].includes(how)) tab.window.dispatchEvent(new Event('pagehide', { persisted: false }));
      if (url && (how === '이동' || how === '바꿔 엶')) {
        const next = new URL(url, tab.window.location.href), entry = { url: next, state: null, life: 0 };
        if (how === '이동') tab.entries.splice(++tab.at, Infinity, entry);
        else tab.entries[tab.at] = entry;
      }
      sight.released = false; if (!course) broken.delete('지도 만들기'); enter(); await run(frames);
    }
    if (tab.leaving) throw new Missed(`${kind} ${seed} [${course}] 이동이 끝나지 않았습니다. ${result} → ${tab.leaving.how}`);
    return result;
  };
  const run = async (count, gap = 16) => { for (let i = 0; i < count && !tab.leaving; i++) await tick(gap); };
  const fail = (spec, times = 1, of) => {
    const [name, asked] = spec.split(':'), kindOf = asked ?? of ?? pick(Object.keys(failures));
    if (name.includes('.')) { faults.set(name, 1); return `고장 ${name}`; }
    broken.set(name, { error: failures[kindOf](), times }); return `고장 ${name} ${kindOf}`; };
  const click = selector => {
    const one = typeof selector === 'string' ? find(selector) : selector;
    if (!one || one.hidden) {
      if (course && told.name) expect(`${told.name}에서 누를 단추`, false);
      return '없음';
    }
    one.click();
    return '';
  };
  // 정해 둔 차례의 한 걸음은 `이름~!고장@작전 화면에서 할 일` 로 적는다. `~` 는 짧게, `…` 는 끝까지 기다린다.
  let told = {};
  const rare = part => Boolean(told.name) || chance(part), maybe = (part, list) => told.fault ? fail(told.fault, told.times) : !told.name && chance(part) ? fail(pick(list)) : '', rest = list => told.wait ? list.at(told.wait === '~' ? 0 : -1) : pick(list);
  const plan = () => told.script?.split('+') ?? pick([['미리', '투입'], ['투입'], ['무장고', '투입'], ['미리', '무장고'], ['기다림', '투입'], ['기다림']]);
  const back = steps => async () => { const bad = told.fault ? maybe() : '', said = await tab.go(steps) ? '' : '없음'; await run(rest([2, 160])); return said + bad; };
  const onBoot = () => bootState() === '뜸', inBattle = () => tab.window.location.search.includes('battle=1');
  const mapped = () => find('#scene') && Boolean(find('.tools') && !find('.tools').hidden);
  /** 전투의 멈춤 화면(data-exit)에서 나가기를 고르면 결산 판이 이 부탁을 보낸다. */
  const leaveBattle = to => { tab.window.dispatchEvent(new Event('lq:argos-leave', { detail: { to, control: tab.document.createElement('button'), over: () => say('결산 판 닫음'), failed: text => say('결산 판 돌려줌', text) } })); return '나가기 ' + to; };
  /** 메인화면으로 나간다. 전투에서는 결산 판이, 탐색에서는 오른쪽 위 단추가 한다. */
  const goHome = () => inBattle() && !find('#overlay[data-error]') ? leaveBattle('home') : '나가기 단추' + click('#go-home'), canCross = () => bootUp() || inBattle() && sight.fighting || find('#go-home') && !find('#go-home').hidden;
  const choose = to => onBoot() ? to + click(`#boot [data-entry=${to}]`) : `${to} 못 누름(${bootState()})`;
  /** 첫 화면까지 나간다. 새 페이지로 나가면 그 페이지가 준비될 때까지 기다린다. */
  const outside = async wait => { if (bootUp()) return ''; const said = goHome(); await run(wait); const moved = await settle(); if (moved) await run(90); return said + moved + ' '; };
  /** 다른 모드로 간다. 첫 화면으로 나와 그 모드의 단추를 누른다. */
  const cross = async to => { const said = await outside(rest([4, 160, 160])), pressed = choose(to); await run(rest([4, 160, 160])); return said + pressed; };
  /** 정해 둔 차례가 그 화면에 갔는지 본다. */
  const expect = (where, right) => { if (!right) throw new Missed(`${kind} ${seed} [${course}] ${where}이 아니다: ${tab.window.location.pathname + tab.window.location.search} 첫 화면 ${bootState()} 모드 ${find('#scene')?.dataset.mode} 덮개 ${text('#overlay')}`); return where; };
  const inExplore = () => mapped() && !bootUp() && !inBattle() && !tab.document.body.hasAttribute('data-boot'), inFight = () => inBattle() && !bootUp() && find('#scene').dataset.mode === '3d' && sight.fighting && find('#overlay').hidden;
  const atHome = () => onBoot() && firstScreen(tab.window.location.pathname, new URLSearchParams(tab.window.location.search));
  const pressCity = () => { const link = find('.cities a:not([aria-current])'), event = new Event('click', { bubbles: true }); if (!link) return undefined; link.dispatchEvent(event); return event.defaultPrevented; };
  const acts = {
    그냥: [() => true, () => run(rest([2, 20, 80]))], 오래: [() => true, () => run(8, 2100)],
    '첫 화면 탐색': [onBoot, async () => { const bad = maybe(.25, ['하강']); const said = click('#boot [data-entry=explore]'); await run(rest([3, 60])); return said + bad; }], '첫 화면 투입': [onBoot, async () => { sight.script = plan(); const bad = maybe(.25, ['투입', '작전 화면']); const said = click('#boot [data-entry=battle]'); await run(rest([3, 160])); return said + bad; }],
    전환: [canCross, async () => { sight.script = plan(); const any = pick(['mode', 'home', 'mode']), only = !told.name && any === 'home'; const bad = maybe(.25, ['투입', '돌아옴', '작전 화면', '무장고', '전투 시작', '지도 만들기']); const said = only && !bootUp() ? await outside(rest([4, 160, 160])) : await cross(inBattle() ? 'explore' : 'battle'); return `${said} ${sight.script} ${bad}`; }],
    // 나가기도 시작 단추도 거듭 누른다. 먼저 누른 투입만 남고 뒤따른 둘러보기는 듣지 않는다.
    '두 번 누름': [canCross, async () => { sight.script = ['투입']; let said = ''; if (!bootUp()) { said = goHome() + goHome(); await run(60); if (await settle()) await run(90); } said += ' ' + choose('battle') + choose('battle'); await run(1); said += choose('explore'); await run(120); return said; }],
    재출격: [inBattle, async () => { const bad = maybe(.3, ['재출격']); tab.window.dispatchEvent(new Event('lq:argos-resortie', { detail: { operation: operationAt(), failed: () => say('결산 판 돌려줌') } })); await run(20); return bad; }],
    평면으로: [mapped, async () => { const bad = maybe(.2, ['지도 만들기']); const said = click('[data-mode="2d"]'); await run(rest([2, 60])); return said + bad; }], 입체로: [mapped, async () => { const bad = maybe(.2, ['지도 만들기']); const said = click('[data-mode="3d"]'); await run(rest([2, 60])); return said + bad; }],
    '다시 열기': [() => find('#overlay button'), async () => { click('#overlay button'); await run(60); }],
    장소: [() => mapped() && !inBattle(), async () => {
      const stops = tab.document.querySelectorAll('.stop'), one = pick(course && told.name ? stops.filter(stop => !stop.hidden) : stops);
      const said = click(one); await run(rest([1, 12])); return said;
    }], '지도에서 장소': [() => mapped() && sight.choose, async () => { sight.choose(pick([0, 1, 2, 3, 99]), ...chance(.5) ? [false] : []); await run(8); }],
    구역: [() => mapped() && sight.move, async () => { const bad = maybe(.15, ['구역 장소']), next = pick(sight.regions).id; Promise.resolve(sight.move(next)).catch(error => say('놓친 오류', error)); await run(rest([1, 30])); return next + bad; }], '목록 갈래': [() => find('.region-views button'), async () => { click(pick(tab.document.querySelectorAll('.region-views button'))); await run(2); }],
    '장소 판': [() => find('.place-name'), async () => { click(pick(['.place-name', '.place-close'])); await run(1); }], 조작: [mapped, async () => { for (const id of ['zoom-in', 'zoom-out', 'reset', 'close-view']) click('#' + id); await run(2); }],
    '시각 단추': [mapped, async () => { click('#light'); await run(3); }], '시간 막대': [() => sight.bar, async () => { for (let i = 0; i < 6; i++) { sight.bar({ day: 200, minute: (600 + i * 170) % 1440 }); await run(1); } await run(rest([2, 8]), 400); }],
    위치: [mapped, async () => {
      const said = click('#locate'), spot = tab.spots.at(-1); if (!spot) { await run(1); return said + ' 못 켬'; }
      const near = (dx, dz) => { const [lat, lon] = seoul.split(',').map(Number), gwangju = tab.window.location.search.includes('gy'); return { coords: { latitude: (gwangju ? 37.41 : lat) + dz / 111000, longitude: (gwangju ? 127.256 : lon) + dx / 88000 } }; };
      if (chance(.2)) { spot.bad({ code: 1 }); await run(1); return '거절'; } if (chance(.2)) { spot.good({ coords: { latitude: 35, longitude: 129 } }); await run(1); return '밖'; }
      spot.good(near(0, 0)); await run(12); spot.good(near(3, 0)); await run(4); spot.good(near(40, 30)); await run(12); return said;
    }],
    뒤로: [() => tab.at > 0, back(-1)], 앞으로: [() => tab.at < tab.entries.length - 1, back(1)], '빠른 뒤로': [() => tab.at > 0, async () => { await tab.go(-1); await run(1); if (!tab.leaving) await tab.go(1); await run(60); }],
    '주소 지도': [() => true, async () => { const { window } = tab; if (window.top !== window) return ''; window.history.pushState(null, '', pick(['/game-map/index.html?city=seoul&view=2d', '/game-map/index.html?city=seoul&view=3d', '/game-map/index.html?city=seoul&view=3d&battle=1', '/'])); await tab.go(0); await run(80); return window.location.search; }],
    숨김: [() => true, async () => { const { document } = tab; if (told.script === '새 판' || chance(.3)) sight.released = true; document.hidden = true; document.dispatchEvent(new Event('visibilitychange')); await run(3, sight.released ? 11000 : pick([16, 11000])); document.hidden = false; document.dispatchEvent(new Event('visibilitychange')); await run(6); return sight.released ? '새 판' : ''; }],
    '연결 끊김': [() => rare(.4) && find('.surface'), async () => { const hidden = chance(.3); tab.document.hidden = hidden; find('.surface').dispatchEvent(new Event('lq:graphics-lost')); await run(3); if (hidden) { tab.document.hidden = false; tab.document.dispatchEvent(new Event('visibilitychange')); } await run(4); return hidden ? '숨은 채' : ''; }],
    '전환 중 끊김': [() => canCross() && !inBattle() && rare(.5), async () => { sight.script = ['투입']; const said = await outside(60) + choose('battle'); await run(8); find('.mode-staged, .surface')?.dispatchEvent(new Event('lq:graphics-lost')); await run(6); return said; }],
    '덮인 지도 끊김': [() => sight.mounts.length > 1 && rare(.4), async () => { sight.mounts.at(-2).dispatchEvent(new Event('lq:graphics-lost')); await run(6); }],
    '화면 멈춤': [() => find('.surface'), async () => { find('.surface').dispatchEvent(new Event('lq:frame-stalled', { detail: { retry: () => say('다시 그림') } })); await run(1); const buttons = tab.document.querySelectorAll('.frame-stalled button'); if (!buttons.length) return '창 없음'; if (chance(.5)) find('.frame-stalled').dispatchEvent(new Event('cancel')); else click(buttons[chance(.7) ? 0 : 1]); await run(3); }],
    말: [() => true, async () => { tab.window.dispatchEvent(new Event('lq:language')); await run(1); }], '탭 되살림': [() => true, async () => { tab.window.dispatchEvent(new Event('pagehide', { persisted: true })); await run(1); }],
    '새로 고침': [() => rare(.4), async () => { tab.window.location.reload(); }], '저장 거부': [() => rare(.3), async () => { kit.refuse = !kit.refuse; }], 끊김: [() => rare(.3), async () => { sight.offline = !sight.offline; }],
  };
  // 차례에 적었을 때만 하는 일. 고르기에 넣으면 앞의 기록이 모두 달라진다.
  const asked = { 코스: [mapped, async () => { const said = sight.tour ? sight.tour.begin() : '코스 없음'; await run(2); return said; }], '코스 표식': [mapped, async () => { sight.choose(1); await run(2); }],
    '코스 없음 확인': [() => inFight() || inExplore(), () => expect('탐색 코스 없음', !sight.tour)],
    '첫 화면 확인': [() => true, () => expect('첫 화면', atHome())], '탐색 확인': [() => true, () => expect('탐색', inExplore())], '전투 확인': [() => true, () => expect('전투', inFight())],
    나감: [canCross, () => outside(rest([4, 160]))], '다시 시도': [() => bootState() === '실패' || find('#overlay[data-error]'), async () => {
      if (find('#overlay[data-error]')) return outside(90);
      const said = click('#boot .boot-retry') + await settle(); await run(90); return said;
    }],
    '도시 넘김': [onBoot, async () => { const said = click('#boot .boot-turn'); await run(60); return said + find('#boot .boot-turn').dataset.city; }],
    도시: [inExplore, () => { expect('도시를 옮기는 탐색', pressCity() && ['이동', '바꿔 엶'].includes(tab.leaving?.how)); return tab.leaving.url; }], '도시 막힘': [() => true, () => { const held = pressCity(); return expect('도시 단추가 막힌 화면', held !== false && !tab.leaving); }],
    // 전투에서 탐색으로 바로 가라는 부탁은 거절하고 판을 돌려준다.
    '바로 탐색': [inBattle, async () => { const from = said.length, asked = leaveBattle('explore'); await run(30); expect('판을 돌려받은 전투', said.slice(from).some(line => line.startsWith('결산 판 돌려줌')) && !said.slice(from).some(line => line.startsWith('결산 판 닫음')) && inFight()); return asked; }],
    '숨은 단추': [inExplore, () => expect('탐색 문서에 홈 단추 없음', !find('#boot [data-entry]'))],
    '갑자기 닫힘': [inBattle, () => { const url = new URL('/', tab.window.location.href); tab.entries.splice(++tab.at, Infinity, { url, state: null, life: 0 }); tab.leaving = { how: '닫힘' }; }] };
  // 세 번째 판은 여는 도중에 고장 난다. 되풀이되는 고장은 두 번째 열 때도 난다.
  let bad = '';
  if (course?.[0].startsWith('엶!')) bad = fail(course.shift().slice(2), 9, '자료');
  if (seed === 3) bad = fail(pick(['지도 만들기', '지도 만들기', '조각 목록', '구역 장소', '전투 준비', '비행 준비', '작전 자료', '구역 자료', '둘레']), pick([1, 3]));
  if (seed === 4) { sight.script = ['투입']; }
  // 앞 페이지에서 단추로 고른 모드를 새 페이지로 잇는다. 그림만 쓰는 화면과 끼운 지도는 고르는 단추가 없다.
  if (set.at !== '/' && !set.raw && !set.framed && !pictureOnly(new URLSearchParams(set.at.split('?')[1]))) { tab.load(); chooseMode(set.at.includes('battle=1') ? 'battle' : 'explore'); allowReopen(); }
  enter();
  // 준비 중에 누른 단추는 버린다. 준비가 끝나도 저절로 들어가지 않는다.
  if (seed === 2 && bootState() === '준비') find('#boot [data-entry=battle]')?.click();
  if (seed === 4) { await run(5); if (find('.surface')) find('.surface').dispatchEvent(new Event('lq:graphics-lost')); }
  await run(90); tell('엶', bad + await settle());
  // 앞쪽 몇 가지는 정해진 차례로 지나가고, 나머지는 고른다.
  const first = course ?? (set.at === '/' || set.raw ? [['첫 화면 탐색', '전환', '뒤로', '뒤로', '첫 화면 투입', '재출격', '전환'], ['전환', '뒤로', '뒤로', '첫 화면 탐색'], ['첫 화면 투입', '첫 화면 투입', '전환', '뒤로'], ['첫 화면 탐색', '전환 중 끊김', '뒤로']][seed - 1]
    : [['장소', '구역', '전환', '재출격', '평면으로', '전환', '구역', '위치'], ['평면으로', '구역', '위치', '전환', '전환', '뒤로'], ['전환', '전환', '평면으로', '입체로', '위치', '장소'], ['두 번 누름', '전환', '전환 중 끊김', '장소', '위치']][seed - 1]);
  const names = Object.keys(acts);
  for (let i = 0; i < (course ? course.length + 4 : 26); i++) {
    told = /^(?<name>[^~…!@]+)(?<wait>[~…])?(?:!(?<fault>[^@]+))?(?:@(?<script>.+))?$/.exec(first[i] ?? '')?.groups ?? {};
    const name = told.name ?? pick(names), [may, act] = acts[name] ?? asked[name];
    if (!may()) {
      if (course && told.name) expect(`${first[i]} 실행 조건`, false);
      continue;
    }
    const required = course && told.name, before = said.length;
    let result;
    try { result = await act(); }
    catch (error) {
      if (error instanceof Missed) throw error;
      if (required) throw new Error(`${kind} ${seed} · ${first[i]} 실행 실패`, { cause: error });
      result = '오류 ' + error.message;
      if (process.env.EXPLORE_PAGE_WHY) process.stderr.write(error.stack + '\n');
    }
    if (required && result?.includes('못 누름')) expect(`${first[i]}에서 누를 첫 화면 단추`, false);
    const moved = await settle(told.wait === '…' ? 180 : 30);
    if (required && name === '나감') {
      const errors = said.slice(before).filter(line => line.startsWith('기록된 오류('));
      if (errors.length) throw new Missed(`${kind} ${seed} · ${first[i]} ${errors.join(', ')}`);
    }
    broken.clear(); tell(first[i] ?? name, (result ?? '') + moved);
  }
}

/** 지도의 해는 오늘 날짜를 따른다. 어느 날 돌려도 같게 하루로 묶는다. */
const RealDate = Date, today = new RealDate(2026, 11, 24, 12).getTime();
class FixedDate extends RealDate { constructor(...at) { super(...at.length ? at : [today]); } static now() { return today; } }

export async function sessions(only) {
  globalThis.Date = FixedDate;
  const out = [], cleanupErrors = [], { random } = Math, lost = [];
  const back = borrow(error => { if (error instanceof AggregateError) cleanupErrors.push(error); });
  Math.random = roller(7);
  const slip = error => { lost.push(error); say('놓친 오류', error); }; process.on('unhandledRejection', slip);
  try { for (const kind of only ? [only] : Object.keys(kinds)) for (let seed = 1; seed <= 4; seed++) await session(kind, seed, line => out.push(line));
    if (!only) for (const [i, [kind, ...course]] of courses.entries()) await session(kind, 10 + i, line => out.push(line), course); }
  finally { globalThis.Date = RealDate; Math.random = random; back(); process.off('unhandledRejection', slip); if (process.env.EXPLORE_PAGE_WHY) for (const error of lost) process.stderr.write('놓침 ' + error?.stack + '\n'); }
  if (cleanupErrors.length) throw new AggregateError(cleanupErrors, '페이지 정리 중 오류가 발생했습니다.');
  return out.map(line => line.trimEnd()).join('\n') + '\n';
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) writeFileSync(process.argv[2] ?? new URL('golden.txt', import.meta.url), await sessions(process.env.EXPLORE_PAGE_ONLY));

import assert from 'node:assert/strict';
import test from 'node:test';
import { decideBuilding, fallbackFacade, groundCandidates, groundOrder, primaryFacade, readFacts } from '../decide.mjs';
import { FAMILY_VARIANTS, facadeCandidates, neighbourVote } from '../facade.mjs';
import { groundChoices, shapeCache, touchesRect } from '../tile.mjs';
import { checkSettings, FACADE_PRESETS } from '../shared.mjs';
import { hashId } from '../../../../src/mapped/spatial.js';
import { groundPresets } from '../../../../src/world-real/factory/exterior.js';
import { isPavilion, woodenZones } from '../heritage.mjs';
import { roofColorOf } from '../roofcolor.mjs';

const RING = [[0, 0], [10, 0], [10, 8], [0, 8], [0, 0]];
test('외벽 제작기는 가장 오래 쓰지 않은 판정부터 비우고 다음 실행에는 넘기지 않는다', () => {
  const results = shapeCache();
  for (let i = 0; i < 16; i++) results.set(i, { id: i });
  assert.equal(results.get(0).id, 0);
  results.set(16, { id: 16 });
  assert.equal(results.get(1), undefined);
  assert.equal(results.get(0).id, 0);
  results.set(2, { id: 99 });
  assert.equal(results.get(2).id, 99);
  assert.equal(results.get(3).id, 3);
  assert.equal(shapeCache().get(2), undefined);
  for (let i = 17; i < 762; i++) results.set(i, { id: i });
  assert.equal(results.get(745), undefined);
  assert.equal(results.get(746).id, 746);
});
function entry(over = {}) {
  return {
    id: { pnu: '1', areaM2: 80, center: [100, 100] },
    outline: { use: 'v', ring: null },
    floors: { use: 3 }, height: { use: 10 },
    roof: { use: 'flat', material: 'concrete', from: 'r' },
    use: { use: '제2종근린생활시설', seen: [] }, structure: { use: '철근콘크리트구조', text: null, seen: [] },
    approved: { use: '1985-03-01' }, name: { use: null, seen: [] }, address: {},
    entrance: { use: { point: [5, 0], wall: 0, form: null, level: null, role: null }, from: 'w' },
    lift: 0, shops: null, colours: { wall: null, wallMaterial: null, roof: null }, empty: [],
    x: { ring: [RING], groundShops: [] },
    ...over,
  };
}
const env = (facade, extra = {}) => ({ key: 'gis_buildings/11140000000001', landmarkKeys: new Set(), ground: { sample: null, roads: [] }, facade, ...extra });
const decide = (e, extra) => {
  const c = readFacts('gis_buildings/11140000000001', e);
  const facade = primaryFacade(e, c, 'gis_buildings/11140000000001') ?? fallbackFacade(c, null, 'gis_buildings/11140000000001');
  return decideBuilding(e, env(facade, extra));
};
const base = (over) => ({ cls: 'office', floors: 3, year: 1985, wood: false, light: false, block: false, tileRoof: false, ...over });

test('외벽 규칙: 줄마다 후보', () => {
  const e = entry();
  assert.deepEqual(facadeCandidates(e, base({ cls: 'apartment', floors: 15, year: 1985 })).list, [46]);
  assert.deepEqual(facadeCandidates(e, base({ cls: 'apartment', floors: 15, year: 2010 })).list, [47]);
  assert.deepEqual(facadeCandidates(e, base({ cls: 'apartment', floors: 15, year: 0 })).list, [9, 10, 11]);
  assert.deepEqual(facadeCandidates(e, base({ cls: 'apartment', floors: 4, year: 1995 })).list, [0, 2, 14, 15, 26, 26, 29, 30]);
  assert.deepEqual(facadeCandidates(e, base({ cls: 'house', year: 1990 })).list, [0, 2, 15, 16, 0, 15, 26, 26, 29, 30]);
  assert.deepEqual(facadeCandidates(e, base({ cls: 'house', hanokLike: true, floors: 1 })).list, [48]);
  assert.deepEqual(facadeCandidates(e, base({ cls: 'office', floors: 12, year: 2005 })).list, [39, 40, 41, 42]);
  assert.deepEqual(facadeCandidates(e, base({ cls: 'office', floors: 12, year: 0 })).list, [39, 40, 41, 42]);
  assert.deepEqual(facadeCandidates(e, base({ cls: 'commerce', year: 2015 })).list, [12, 13, 14, 22, 25, 33, 36, 37, 19, 7, 5]);
  assert.deepEqual(facadeCandidates(e, base({ cls: 'commerce', floors: 9, year: 2015 })).list, [5, 25, 33, 36, 37, 12, 7]);
  const brick = entry({ structure: { use: '벽돌구조', text: null, seen: [] } });
  assert.equal(facadeCandidates(brick, base({ cls: 'commerce', floors: 3, year: 1985 })).rule, '2b');
  assert.ok(facadeCandidates(brick, base({ cls: 'commerce', floors: 3, year: 1985 })).list.filter(i => [0, 2, 12, 13, 14, 15, 16].includes(i)).length >= 6);
  assert.deepEqual(facadeCandidates(e, base({ cls: 'transport', sub: 'station' })).list, [40, 40, 25, 32, 39]);
  assert.deepEqual(facadeCandidates(e, base({ cls: 'transport', sub: 'small' })).list, [26, 1, 32, 20]);
  assert.deepEqual(facadeCandidates(e, base({ cls: 'industrial', sub: 'parking' })).list, [19, 20, 37]);
  assert.deepEqual(facadeCandidates(e, base({ cls: 'industrial', sub: 'garage' })).list, [8, 19, 34]);
  assert.deepEqual(facadeCandidates(e, base({ cls: 'education', floors: 7 })).list, [22, 44]);
  assert.deepEqual(facadeCandidates(e, base({ cls: 'industrial' })).list, [8, 34, 35]);
  assert.deepEqual(facadeCandidates(e, base({ cls: 'house', hanokLike: true, floors: 2 })).list, [48]);
  assert.deepEqual(facadeCandidates(e, base({ cls: 'commerce', hanokLike: true, floors: 2 })).rule, '2h');
  assert.deepEqual(facadeCandidates(e, base({ cls: 'commerce', floors: 2, light: true })).list, [34, 35, 8]);
});

test('외벽 규칙 2: 대장 글의 낱말이 먼저다', () => {
  const e = entry({ structure: { use: '철근콘크리트구조', text: '커튼월 유리', seen: [] } });
  assert.deepEqual(facadeCandidates(e, base({ cls: 'house' })).list, [39]);
});

test('규칙 1: OSM 벽 재료와 색', () => {
  const e = entry({ colours: { wall: '#aa8844', wallMaterial: 'brick', roof: null } });
  const c = readFacts('k', e);
  const f = primaryFacade(e, c, 'k');
  assert.equal(f.rule, '1');
  assert.equal(FACADE_PRESETS[f.index].finish, 'brick');
  const out = decide(e);
  assert.equal(out.settings.facade.color, '#aa8844');
});

test('규칙 14: 이웃 투표는 계열만 정하고 외벽 번호는 건물이 고른다', () => {
  const near = [{ family: 'brick', floors: 3 }, { family: 'brick', floors: 4 }, { family: 'tile', floors: 3 }, { family: 'brick', floors: 9 }];
  assert.equal(neighbourVote(3, near), 'brick'); // 층수 차가 2 이하인 세 채(brick, brick, tile)의 최빈 계열
  assert.equal(neighbourVote(3, near.slice(2)), null); // 두 채뿐이면 투표하지 않는다
  assert.equal(neighbourVote(3, [{ family: 'stone', floors: 3 }, { family: 'tile', floors: 3 }, { family: 'tile', floors: 2 }, { family: 'stone', floors: 3 }]), 'stone'); // 비기면 가까운 쪽
  const picked = new Set();
  for (let i = 0; i < 60; i += 1) picked.add(fallbackFacade({ shops: false }, 'brick', `gis_buildings/1114000000${String(i).padStart(4, '0')}`).index);
  assert.ok(picked.size >= 4, `같은 계열 안에서 외벽이 다양해야 한다: ${[...picked]}`);
  assert.ok([...picked].every((i) => FAMILY_VARIANTS.brick.includes(i)));
  assert.ok([1, 26].includes(fallbackFacade({ shops: true }, null, 'a').index));
  assert.ok([6, 17].includes(fallbackFacade({ shops: false }, null, 'a').index));
});

test('자료가 비어 이웃으로 정한 외벽은 찾는 중으로 남는다', () => {
  const blank = entry({ use: { use: null, seen: [] }, structure: { use: null, text: null, seen: [] }, approved: { use: null }, find: { items: ['floors', 'groundFloor'] }, floors: { use: 1, state: '찾는 중' } });
  const out = decide(blank);
  assert.equal(out.why.state, '찾는 중');
  assert.deepEqual(out.why.find, ['facade', 'floors', 'groundFloor']);
  assert.equal(decide(entry()).why.state, undefined);
});

test('이름에 역·차고·주차장이 있으면 용도가 비어도 그 갈래로 정한다', () => {
  const mk = (name) => entry({ use: { use: null, seen: [] }, structure: { use: null, text: null, seen: [] }, approved: { use: null }, name: { use: name, seen: [] }, id: { pnu: '1', areaM2: 2000, center: [1, 1] } });
  assert.equal(readFacts('k', mk('청량리 공영주차장')).sub, 'parking');
  assert.equal(readFacts('k', mk('청량리역사')).cls, 'transport');
  assert.equal(readFacts('k', mk('가나 슈퍼')).blank, true);
});

test('주택 계열은 같은 외벽 번호라도 색을 달리한다', () => {
  const colors = new Set();
  for (let i = 0; i < 40; i += 1) {
    const e = entry({ use: { use: '단독주택', seen: [] }, structure: { use: '벽돌구조', text: null, seen: [] } });
    const key = `gis_buildings/1114000000${String(i).padStart(4, '0')}`;
    const c = readFacts(key, e);
    const out = decideBuilding(e, { key, landmarkKeys: new Set(), ground: { sample: null, roads: [] }, facade: { ...primaryFacade(e, c, key), index: 0, rule: '5', position: 0 } });
    colors.add(out.settings.facade.color);
  }
  assert.ok(colors.size > 20);
});

test('설정은 1.6의 검사를 통과하고 같은 입력이면 같은 결과다', () => {
  const e = entry({ shops: { first: 2, top: 3, kinds: ['음식'] }, name: { use: '청량빌딩', seen: [] } });
  const a = decide(e), b = decide(e);
  assert.ok(checkSettings(a.settings).ok);
  assert.deepEqual(a.settings, b.settings);
  assert.deepEqual(a.why, b.why);
  assert.equal(a.settings.signs[0].text, '청량빌딩');
});

test('명소 명단의 건물은 공통 현관을 붙이지 않는다', () => {
  const key = 'gis_buildings/11140000000001';
  assert.equal(decide(entry(), { landmarkKeys: new Set([key]) }).settings.civic, 'none');
  assert.equal(decide(entry()).settings.civic, undefined);
});

test('같은 상호는 건물 이름 간판으로 한 번 더 넣지 않는다', () => {
  const e = entry({ name: { use: '세시봉', seen: [] }, x: { ring: [RING], groundShops: [{ name: '세시봉', branch: '' }] } });
  const out = decide(e);
  assert.equal(out.settings.signs, undefined);
  assert.equal(out.why.sign, 's0:shop-name');
});

test('차양은 시장과 오래된 근생 일부에만, 유리 건물에는 없다', () => {
  let on = 0;
  for (let i = 0; i < 200; i += 1) {
    const e = entry({ shops: { first: 1 }, approved: { use: '1980-01-01' }, floors: { use: 2 } });
    const key = `gis_buildings/1114000000${String(i).padStart(4, '0')}`;
    const c = readFacts(key, e);
    const out = decideBuilding(e, { key, landmarkKeys: new Set(), ground: { sample: null, roads: [] }, facade: primaryFacade(e, c, key) });
    if (out.settings.entrance.canopy) on += 1;
  }
  assert.ok(on > 20 && on < 120, `오래된 근생 200채 가운데 차양 ${on}`);
  const glass = entry({ use: { use: '업무시설', seen: [] }, floors: { use: 14 }, height: { use: 50 }, approved: { use: '2015-01-01' }, shops: { first: 3 } });
  assert.equal(decide(glass).settings.entrance.canopy, false);
});

test('낡음과 때: 7.3의 식', () => {
  // 1976년 벽돌 단독주택: 나이 1(50년)이지만 낡음과 때는 0.7에서 멈춘다(1/15 단위로 반올림해 0.7333)
  const e = entry({ use: { use: '단독주택', seen: [] }, structure: { use: '벽돌구조', text: null, seen: [] }, approved: { use: '1976-01-01' }, floors: { use: 2 } });
  const s = decide(e).settings.facade;
  assert.equal(s.wear, 0.7333);
  assert.equal(s.dirt, 0.7333);
});

test('조각 네모에 닿는 윤곽', () => {
  const rect = { west: 0, east: 100, south: 0, north: 100 };
  assert.ok(touchesRect([[[90, 50], [110, 50], [110, 60], [90, 60], [90, 50]]], rect));
  assert.ok(!touchesRect([[[110, 50], [120, 50], [120, 60], [110, 60], [110, 50]]], rect));
  assert.ok(touchesRect([[[-10, -10], [110, -10], [110, 110], [-10, 110], [-10, -10]]], rect));
});

test('입구의 벽 번호는 지도가 그리는 윤곽의 변 번호다(시작 꼭짓점이 달라도 같은 벽)', () => {
  const e = entry({ entrance: { use: { point: [10, 4], wall: 1, form: 'EH_IA', level: 'ED_ED', role: null }, from: 'e' } });
  const shifted = [[10, 8], [0, 8], [0, 0], [10, 0], [10, 8]]; // 대조표 윤곽(RING)과 시작 꼭짓점이 다르다
  const out = decide(e, { mapRings: [shifted] });
  assert.equal(out.settings.entrance.wall, 3);
  assert.equal(out.settings.entrance.at, 0.5);
  assert.equal(out.settings.entrance.type, 'shops'); // 근린생활시설의 길 쪽 1층은 문짝 자료가 있어도 점포 앞면이다
  assert.equal(out.settings.entrance.steps, 4);
  const plain = decide(e, { mapRings: [RING] });
  assert.equal(plain.settings.entrance.wall, 1);
});

test('지도 윤곽이 없거나 둘 이상이면 벽 번호를 적지 않는다', () => {
  const e = entry();
  const none = decide(e);
  assert.equal(none.settings.entrance.wall, undefined);
  assert.equal(none.settings.entrance.at, undefined);
  assert.ok(none.settings.entrance.type);
  assert.ok(none.why.flags.includes('entrance-wall-unanchored'));
  assert.match(none.why.entrance, /!no-wall$/);
  const two = decide(e, { mapRings: [RING, RING] });
  assert.equal(two.settings.entrance.wall, undefined);
});

test('한옥: 목구조 2층 이하는 기와이거나 지붕 재료가 없으면 한옥, 기와가 아니라고 적힌 건 아니다', () => {
  const wood = (over = {}) => entry({ use: { use: '단독주택', seen: [] }, structure: { use: '일반목구조', text: '목조', seen: [] }, floors: { use: 1 }, roof: { use: null, material: null, from: null }, ...over });
  const c = (e) => readFacts('k', e);
  assert.equal(c(wood()).hanokLike, true);
  assert.equal(c(wood()).hanokAssumed, true);
  assert.equal(c(wood({ roof: { use: 'gabled', material: 'tile', from: 'r' } })).hanokAssumed, false);
  assert.equal(c(wood({ roof: { use: 'flat', material: 'concrete', from: 'r' } })).hanokLike, false);
  assert.equal(c(wood({ roof: { use: 'flat', material: null, from: 'r' } })).hanokLike, false);
  assert.equal(c(wood({ roof: { use: 'flat', material: null, from: 'N' } })).hanokLike, true); // 이웃에서 옮겨 온 모양은 근거가 아니다
  assert.equal(c(wood({ roof: { use: 'gabled', material: 'slate', from: 'r' } })).hanokLike, false);
  assert.equal(c(wood({ floors: { use: 3 } })).hanokLike, false);
  assert.equal(c(wood({ use: { use: '공동주택', seen: [] } })).hanokLike, false);
  const shop = decide(wood({ use: { use: '제2종근린생활시설', seen: [] } })); // 1층 목조 점포는 한옥이 아니다
  assert.notEqual(shop.settings.facade.preset, 'hanok-plaster');
  assert.equal(shop.settings.entrance.type, 'shops');
  const out = decide(wood());
  assert.equal(out.settings.facade.preset, 'hanok-plaster');
  assert.equal(out.settings.roof.shape, 'hanok');
  assert.ok(out.why.flags.includes('hanok-roof-assumed'));
  assert.equal(out.why.state, '찾는 중');
  assert.ok(out.why.find.includes('roof'));
  assert.equal(decide(wood({ roof: { use: 'gabled', material: 'tile', from: 'r' } })).why.state, undefined);
  const korean = decide(wood({ structure: { use: '일반목구조', text: '한식목구조,조적조,판넬조', seen: [] } }));
  assert.equal(korean.settings.facade.preset, 'hanok-plaster');
});

test('지붕 모양은 대조표가 채택한 값을 따른다(검증 V4가 이 값과 견준다)', () => {
  const roofOf = (roof, over = {}) => decide(entry({ roof, ...over })).settings.roof.shape;
  assert.equal(roofOf({ use: 'gabled', material: 'concrete', from: 'r' }), 'gable');
  assert.equal(roofOf({ use: 'gabled', material: 'tile', from: 'r' }), 'gable'); // 기와 장단비 규칙이 채택값을 뒤집지 않는다
  assert.equal(roofOf({ use: 'hipped', material: 'tile', from: 'r' }), 'hip');
  assert.equal(roofOf({ use: 'flat', material: 'concrete', from: 'r' }), 'flat');
  assert.equal(roofOf({ use: null, material: 'slate', from: null }), 'gable'); // 모양 자료가 없을 때만 재료 규칙
});

test('놀이시설 구역의 건물: 밝은 지붕, 실외기 없음, 종류는 면적·높이로', () => {
  const park = (area, height, name = '매직아일랜드') => entry({
    use: { use: null, seen: [] }, structure: { use: null, text: null, seen: [] }, approved: { use: null },
    id: { pnu: null, areaM2: area, center: [1, 1] }, height: { use: height }, floors: { use: 1 },
    x: { ring: [RING], groundShops: [], venue: [{ kind: 'tourism=theme_park', name }] },
  });
  const kiosk = decide(park(40, 3));
  const shop = decide(park(130, 5.6));
  const platform = decide(park(520, 8));
  assert.equal(kiosk.settings.roof.shape, 'pyramid');
  assert.equal(shop.settings.roof.shape, 'gable');
  assert.equal(platform.settings.roof.shape, 'hip');
  assert.ok(platform.settings.trims.columns >= 2);
  for (const out of [kiosk, shop, platform]) {
    assert.equal(out.settings.trims.unit, 0);
    assert.equal(out.settings.trims.hood, 0);
    assert.deepEqual(out.settings.roof.props, []);
    assert.ok(['render-white', 'stucco-ivory', 'brick-long-white', 'tile-beige'].includes(out.settings.facade.preset));
    assert.match(out.settings.roof.color, /^#[0-9a-f]{6}$/);
  }
  assert.equal(shop.settings.signs[0].text, '매직아일랜드');
  assert.equal(kiosk.settings.signs, undefined);
  assert.equal(readFacts('k', entry({ use: { use: '단독주택', seen: [] }, x: { ring: [RING], venue: [{ kind: 'theme_park' }] } })).sub, null); // 주택은 구역에 들어도 주택이다
});

test('놀이시설 구역 판정: 박물관·미술관 면은 놀이시설이 아니다', () => {
  const v = (venue) => readFacts('k', entry({ use: { use: '문화및집회시설', seen: [] }, x: { ring: [RING], venue } })).sub;
  assert.equal(v([{ kind: 'tourism=theme_park', name: '롯데월드 매직아일랜드' }]), 'amusement');
  assert.equal(v([{ kind: 'tourism=zoo', name: '서울대공원' }]), 'amusement');
  assert.equal(v([{ kind: 'tourism=museum', name: '어린이 놀이 박물관' }]), null);
  assert.equal(v([{ kind: 'tourism=gallery', name: '갤러리' }]), null);
  assert.equal(v([{ kind: 'leisure=miniature_golf', name: null }]), 'amusement');
});

test('지붕 색: 사진에서 잰 색이 먼저, 다음 OSM에 적힌 색, 없으면 구역 비율', () => {
  const measured = decide(entry(), { roofColor: { rgb: '#c8c4bc', measured: true } });
  assert.equal(measured.settings.roof.color, '#c8c4bc');
  assert.equal(measured.why.roofColor, 'aerial');
  const share = decide(entry(), { roofColor: { rgb: '#eeeeee', measured: false, subtype: '흰색' } });
  assert.equal(share.settings.roof.color, '#eeeeee');
  assert.equal(share.why.roofColor, 'aerial-share:흰색');
  const written = entry({ colours: { wall: null, wallMaterial: null, roof: '#336699' } });
  assert.equal(decide(written, { roofColor: { rgb: '#c8c4bc', measured: true } }).settings.roof.color, '#c8c4bc');
  assert.equal(decide(written, { roofColor: { rgb: '#eeeeee', measured: false, subtype: '흰색' } }).settings.roof.color, '#336699');
  const none = decide(entry());
  assert.notEqual(none.why.roofColor, 'aerial');
});

test('관광 명소(tourism=attraction) 안의 건물은 놀이시설이 아니다: 궁궐과 시장에 놀이시설 색을 칠하지 않는다', () => {
  const inside = (name, over = {}) => entry({ use: { use: '문화및집회시설', seen: [] }, x: { ring: [RING], groundShops: [], venue: [{ kind: 'tourism=attraction', name }] }, ...over });
  for (const name of ['경복궁', '종묘', '남대문시장']) assert.equal(readFacts('k', inside(name)).sub, null);
  const out = decide(inside('경복궁'), { roofColor: { rgb: '#424d51', measured: true } });
  assert.deepEqual([out.settings.roof.color, out.why.roofColor, out.why.amusement], ['#424d51', 'aerial', undefined]);
  assert.equal(readFacts('k', inside('어린이 놀이동산')).sub, 'amusement'); // 이름이 놀이시설이면 그대로 놀이시설이다
});

test('전각 구역: 목구조가 다수인 문화재 구역에서 지붕 자료가 없는 건물은 기와 맞배지붕이고 옥상 물건이 없다', () => {
  const zone = [[[[0, 0], [200, 0], [200, 200], [0, 200], [0, 0]], []]];
  const none = { use: null, material: null, from: null };
  const blank = (over = {}) => entry({ use: { use: null, seen: [] }, structure: { use: null, text: null, seen: [] }, floors: { use: 1 }, roof: none, id: { pnu: null, areaM2: 180, center: [100, 100] }, ...over });
  const of = (use) => blank({ structure: { use, text: null, seen: [] } });
  const wood = of('일반목구조'), brick = of('벽돌구조');
  assert.equal(woodenZones([zone], [wood, wood, wood, wood, brick, blank()]).length, 1);
  assert.equal(woodenZones([zone], [wood, wood, wood, brick, brick]).length, 0); // 대학·산성처럼 목구조가 다수가 아닌 구역
  assert.equal(woodenZones([zone], [wood, wood]).length, 0);
  const tags = new Map([['osm/way/1', { building: 'yes', amenity: 'toilets' }], ['osm/way/2', { building: 'warehouse' }], ['osm/way/3', { building: 'gatehouse' }]]);
  const pavilion = (e, key = 'k') => isPavilion(key, e, [zone], tags);
  assert.equal(pavilion(blank()), true);
  assert.equal(pavilion(wood), true);
  assert.equal(pavilion(blank(), 'osm/way/3'), true);
  assert.equal(pavilion(brick), false);
  assert.equal(pavilion({ ...wood, floors: { use: 3 } }), false);
  assert.equal(pavilion(blank(), 'osm/way/1'), false);
  assert.equal(pavilion(blank(), 'osm/way/2'), false);
  assert.equal(pavilion(blank({ use: { use: '창고시설', seen: [] } })), false);
  assert.equal(pavilion(blank({ name: { use: '창덕궁관리소', seen: [] } })), false);
  assert.equal(pavilion(blank({ floors: { use: 4 } })), false);
  assert.equal(pavilion(blank({ id: { pnu: null, areaM2: 180, center: [300, 100] } })), false);
  const out = decide(blank(), { pavilion: true });
  assert.deepEqual([out.settings.roof.shape, out.settings.roof.material, out.settings.roof.props, out.why.roof], ['gable', 'tile', [], 'r10']);
  assert.equal(decide(blank({ roof: { use: 'flat', material: 'concrete', from: 'r' } }), { pavilion: true }).settings.roof.shape, 'flat'); // 적힌 자료가 먼저다
  assert.equal(decide(blank({ roof: { use: 'gabled', material: null, from: 'o' } }), { pavilion: true }).settings.roof.material, 'tile');
  assert.equal(decide(blank()).settings.roof.shape, 'flat');
});

test('지붕 색: OSM의 색 이름과 채도가 끝까지 찬 값은 칠하지 않는다', () => {
  const roofed = roof => entry({ colours: { wall: null, wallMaterial: null, roof } });
  for (const label of ['blue', 'red', 'green', 'brown', '#0000FF', '#00CC99']) {
    const photo = decide(roofed(label), { roofColor: { rgb: '#3a5f8a', measured: true } });
    assert.deepEqual([photo.settings.roof.color, photo.why.roofColor], ['#3a5f8a', 'aerial'], label); // 실제로 파란 금속 지붕은 사진에서 잰 파랑으로 남는다
    const share = decide(roofed(label), { roofColor: { rgb: '#6f8a7a', measured: false, subtype: '녹색 방수' } });
    assert.equal(share.why.roofColor, 'aerial-share:녹색 방수', label);
    assert.deepEqual(decide(roofed(label)).settings.roof, decide(roofed(null)).settings.roof, label);
  }
});

test('지붕 색 찾기: 가까운 영상 값을 건물에 붙이고, 없으면 구역 비율대로 나눈다', () => {
  const grid = new Map([['10,10', [{ center: [105, 105], pnu: '1', rgb: '#102030', kind: '평지붕', subtype: '회색' }]]]);
  const roofs = { grid, total: 2, kinds: [{ name: '회색', n: 1, rgb: '#999999' }, { name: '흰색', n: 1, rgb: '#eeeeee' }] };
  const near = roofColorOf(roofs, { id: { pnu: '1', center: [106, 106] } }, 'k');
  assert.deepEqual([near.rgb, near.measured], ['#102030', true]);
  const far = roofColorOf(roofs, { id: { pnu: '1', center: [150, 150] } }, 'k');
  assert.equal(far.measured, false);
  assert.ok(['#999999', '#eeeeee'].includes(far.rgb));
  const otherParcel = roofColorOf(roofs, { id: { pnu: '2', center: [106, 106] } }, 'k');
  assert.equal(otherParcel.measured, false);
});

test('연면적이 큰 판매·운수시설은 벽돌 외벽 후보에서 뺀다', () => {
  const store = (area, F) => entry({ use: { use: '판매시설', seen: [] }, floors: { use: F }, id: { pnu: '1', areaM2: area, center: [1, 1] }, approved: { use: '1985-01-01' } });
  const big = readFacts('k', store(1500, 5));
  assert.equal(big.large, true);
  const bigList = facadeCandidates(store(1500, 5), big);
  assert.ok(bigList.list.every((i) => ![0, 2, 12, 13, 14, 15, 16].includes(i)));
  assert.ok(bigList.rule.endsWith('L'));
  const small = readFacts('k', store(300, 3));
  assert.equal(small.large, false);
  assert.equal(readFacts('k', entry({ use: { use: '단독주택', seen: [] }, id: { pnu: '1', areaM2: 5000, center: [1, 1] } })).large, false);
});

test('지붕 색 찾기: 건물키로 보정한 대표색을 먼저 쓴다', () => {
  const roofs = { byKey: new Map([['gis_buildings/1', '#112233']]), grid: new Map(), total: 0, kinds: [] };
  const hit = roofColorOf(roofs, { id: { center: [0, 0] } }, 'gis_buildings/1');
  assert.deepEqual([hit.rgb, hit.measured], ['#112233', true]);
  assert.equal(roofColorOf(roofs, { id: { center: [0, 0] } }, 'gis_buildings/2'), null);
});

test('목조 2층은 한옥이 아니라 목조 건물이고, 근린생활시설이면 1층이 점포 앞면이다', () => {
  const wood2 = (use) => entry({
    use: { use, seen: [] }, structure: { use: '일반목구조', text: '목조', seen: [] }, approved: { use: '1949-05-01' },
    floors: { use: 2 }, roof: { use: 'gabled', material: 'tile', from: 'r' },
  });
  const shop = decide(wood2('제2종근린생활시설'));
  assert.notEqual(shop.settings.facade.preset, 'hanok-plaster');
  assert.ok(['wood-warm', 'stucco-sand', 'render-brown', 'concrete-old'].includes(shop.settings.facade.preset));
  assert.match(shop.why.facade, /^13w\//);
  assert.equal(shop.settings.entrance.type, 'shops');
  assert.deepEqual(shop.settings.facade.levels?.[0] && [shop.settings.facade.levels[0].from, shop.settings.facade.levels[0].to], [1, 1]);
  assert.notEqual(shop.settings.roof.shape, 'hanok');
  const house = decide(wood2('단독주택'));
  assert.notEqual(house.settings.facade.preset, 'hanok-plaster');
  assert.match(house.why.facade, /^5w\//);
  const one = decide(entry({ use: { use: '단독주택', seen: [] }, structure: { use: '일반목구조', text: '목조', seen: [] }, floors: { use: 1 }, roof: { use: 'gabled', material: 'tile', from: 'r' } }));
  assert.equal(one.settings.facade.preset, 'hanok-plaster'); // 1층은 그대로 한옥
});

const shop = (i, x, y, year = 1995) => {
  const key = `gis_buildings/11140000${100000 + i * 37}`, use = i % 3 ? '제2종근린생활시설' : '공동주택';
  const each = entry({ id: { pnu: String(i), areaM2: 80, center: [x, y] }, approved: { use: String(year) }, use: { use, seen: [] } }), c = readFacts(key, each);
  return { key, entry: each, c, facade: primaryFacade(each, c, key) };
};

test('1층 마감은 지도가 읽는 다섯 가지에서만 고르고, 시기와 구조가 다르면 후보가 다르다', () => {
  const known = new Set(['granite-rough', 'granite-white', 'stone-dark', 'metal-dark', 'tile-beige']);
  assert.equal(groundPresets.length, known.size);
  for (const cls of ['house', 'apartment', 'commerce', 'office', 'education', 'other', null]) for (const year of [0, 1975, 1995, 2005, 2015]) for (const shops of [true, false]) {
    assert.ok(groundCandidates({ cls, year, shops }, 'brick').every((name) => known.has(name)));
  }
  const at = (year, structure) => groundCandidates({ cls: 'commerce', year, shops: true }, 'stucco', structure).join();
  assert.equal(new Set([at(1980), at(2005), at(2015)]).size, 3);
  assert.equal(at(0, '일반철골구조'), at(2015));
  assert.equal(at(1980), at(0));
});

test('붙어 선 건물의 1층 마감은 번호가 뒤인 쪽이 다음 후보로 넘기고, 조각 경계의 양쪽에서 같은 마감이 나온다', () => {
  // 경계 x = 0의 양쪽으로 12m마다 선 상가와 공동주택.
  const street = Array.from({ length: 240 }, (_, i) => shop(i, (i % 24) * 12 - 138, Math.floor(i / 24) * 12, 1960 + i % 60));
  const x = ({ entry: { id } }) => id.center[0], whole = groundChoices(street), west = groundChoices(street.filter((item) => x(item) < 60)), east = groundChoices(street.filter((item) => x(item) >= -60).reverse());
  let same = 0, plain = 0, pairs = 0;
  const first = (item) => groundOrder(item.c, item.c.cls === 'apartment' ? undefined : FACADE_PRESETS[item.facade.index].finish, (what) => hashId(`${item.key}:${what}`))[0];
  for (const [i, item] of street.entries()) {
    assert.equal((x(item) < 0 ? west : east).get(item.key), whole.get(item.key));
    if (i % 24 === 23) continue;
    const next = street[i + 1];
    pairs += 1;
    same += whole.get(item.key) === whole.get(next.key);
    plain += first(item) === first(next);
  }
  assert.ok(same < plain * .75, `이웃과 같은 마감 ${same}/${pairs}, 규칙이 없으면 ${plain}`);
});

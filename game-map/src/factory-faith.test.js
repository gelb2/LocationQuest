// 정본: [종교 건물](../../design/landmarks/FAITH-CANON.md#공용-모형의-종류)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { buildLibrary, partsModel } from './world-real/factory/index.js';
import { classes } from './world-real/factory/models/landmark.js';
import { typeOf } from '../tools/factory/landmarks/instances.mjs';
import { faithOf, retype, wrongFaith } from '../tools/factory/landmarks/faith.mjs';

const at = path => new URL(path, import.meta.url), facts = (use, floors = 1, areaM2 = 300) => ({ use: { use }, floors: { use: floors }, id: { areaM2 } });
const folder = at('../public/cities/seoul/buildings/models/'), links = JSON.parse(readFileSync(at('../tools/factory/models/links/faith.json')));

test('십자가와 종탑이 달린 모형은 교회와 성당 이름에만 준다', () => {
  for (const [name, use, floors] of [['관문사', '종교시설', 7], ['도선사', '종교시설', 1], ['성주암', '종교시설', 2], ['진관사 칠성각', '종교시설', 1], ['조계사 대웅전', '종교시설', 1], ['이슬람 중앙성원', '종교시설', 3], ['한국정교회 성 니콜라스 대성당', '종교시설', 2], ['천도교 중앙대교당', '제2종근린생활시설', 4], ['구세군중앙회관', '업무시설', 2], ['원불교 교당', '종교시설', 3], ['예수그리스도 후기성도 교회 서울 성전', '종교시설', 2], ['뮤지엄한미 삼청', '종교시설', 1], ['연희문학창작촌', '종교시설', 1], ['돈보스코', '종교시설', 8], ['이름 모를 곳', '종교시설', 2], ['금성당', '문화및집회시설', 1], ['금란교회교육관', '종교시설', 4]])
    assert.notEqual(typeOf(name, facts(use, floors)), 'church', name);
  for (const name of ['명동성당', '가회동성당', '경향교회', '연세중앙교회', '대한성공회 서울주교좌성당']) assert.equal(typeOf(name, facts('종교시설', 3)), 'church', name);
});

test('절과 사당은 기와지붕 모형으로 서고, 사로 끝나는 회사와 사당동은 절이 아니다', () => {
  for (const [name, use, floors, type] of [['관문사', '종교시설', 7, 'temple'], ['도봉사', '종교시설', 2, 'hanok'], ['화계사 대웅전', '', 1, 'hanok'], ['길상사', '문화및집회시설', 2, 'hanok'], ['보광사', '수련시설', 2, 'hanok'], ['불광사', '교육연구시설', 6, 'temple'], ['성불사', '숙박시설', 1, 'hanok'], ['김유신 장군 사당', '', 1, 'hanok'], ['인왕산 국사당', '종교시설', 1, 'hanok'], ['금성당', '문화및집회시설', 1, 'hanok']]) assert.equal(typeOf(name, facts(use, floors)), type, name);
  for (const [name, use, floors, type] of [['국회의사당', '업무시설', 7, 'office'], ['사당제4동사무소', '단독주택', 2, 'civic'], ['사당중학교', '교육연구시설', 5, 'school'], ['사당솔밭도서관', '교육연구시설', 5, 'culture'], ['한국관광공사 서울센터', '업무시설', 20, 'office'], ['CJ 본사', '업무시설', 20, 'office'], ['KT 혜화지사', '제1종근린생활시설', 3, 'shops'], ['서울음악사', '제1종근린생활시설', 2, 'shops'], ['구립증산도서관', '교육연구시설', 4, 'culture'], ['103동 (잠원동 11989)', '공동주택', 12, 'apartment']]) assert.equal(typeOf(name, facts(use, floors)), type, name);
  for (const name of ['CJ 본사', '한국조폐공사', '음악춘추사', '공공청사', '기숙사', '운현궁']) assert.equal(faithOf(name, '종교시설') === 'temple', false, name);
});

test('나가 있는 공용 모형과 고칠 목록을 합치면 종교가 뒤바뀐 곳이 없다', () => {
  const fixed = new Map(links.map(row => [row.key, row])), wrong = [];
  for (const file of readdirSync(folder)) {
    const model = JSON.parse(gunzipSync(readFileSync(new URL(file, folder)))), [op] = model.ops;
    if (op.id !== 'landmark') continue;
    const row = fixed.get(model.building); if (row?.model) continue; // 전용 모형이 대신 선다.
    const { type } = (row ? retype(model, row) : model).ops[0].args, why = wrongFaith(type, model.name, {});
    // 이름이 다른 건물에 붙은 곳은 손으로 정하고 간판을 뗀다.
    if (why && !(row && type !== 'church' && row.args?.name === '')) wrong.push(`${model.name}(${type}): ${why}`);
  }
  assert.deepEqual(wrong, []);
});

test('고칠 목록은 종류와 근거가 있고 같은 건물을 두 번 적지 않는다', () => {
  assert.equal(new Set(links.map(row => row.key)).size, links.length);
  for (const row of links) {
    assert.ok(row.type ? Object.hasOwn(classes, row.type) : row.model, row.name); assert.ok(row.why && row.sources?.length && /^-?\d+_-?\d+$/u.test(row.tile), row.name);
    if (row.type === 'church') assert.equal(faithOf(row.name, '종교시설'), 'church', row.name);
  }
});

test('절과 상징 없는 종교 건물에는 종탑이 없다', () => {
  const lib = buildLibrary({ size: 16 }), ring = [[0, 0], [24, 0], [24, 16], [0, 16], [0, 0]], top = type => {
    const made = partsModel({ v: 1, ops: [{ op: 'module', id: 'landmark', at: [0, 0, 0], turn: 0, args: { type, name: '', facing: 180, seed: 1 } }] }, { outlines: [ring], heightM: 14, floors: 4, lib });
    let high = 0; for (const g of [made.wall, made.parts]) for (let i = 1; i < g.attributes.position.array.length; i += 3) high = Math.max(high, g.attributes.position.array[i]);
    return high;
  };
  assert.ok(top('church') > 24, '교회의 종탑');
  assert.ok(top('faith') < 18 && top('temple') < 15);
});

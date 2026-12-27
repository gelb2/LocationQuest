// 정본: [그리는 조건](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 조건을 하나씩 빼 넣고, 그때마다 빌드가 멈추는지 본다.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { drawRules } from '../../game-map/src/shared/draw-rules.js';
import { missing, told } from './check.mjs';
import { sceneCode } from './graph.mjs';
import { kindOfFile, kindOfName, kinds } from './scene.mjs';
import { cheatStops } from './stage.mjs';

const map = 'game-map/src/world-real/map.js', battle = 'game-map/src/battle/index.js', shared = 'game-map/src/shared/';
/** 네 조건을 모두 갖춘 가로등 하나. */
const whole = `import * as THREE from 'three';
import { drawRules, stageOf } from '../shared/draw-rules.js';
import { coveredByBuildings } from '../shared/building-cover.js';
const rules = drawRules({ battle: true });
export function lamps(scene, camera, box, scale) {
  const near = new THREE.InstancedMesh(), far = new THREE.InstancedMesh();
  near.name = 'Street lamps'; far.name = 'Impostor lamp';
  scene.add(near, far);
  return metres => {
    const stage = stageOf(rules.lamp, undefined, metres, scale);
    near.visible = stage < rules.lamp.picture && !coveredByBuildings(camera, ...box);
    far.visible = stage === rules.lamp.picture;
  };
}
`;
const cut = (text, from, to = '') => { assert.ok(text.includes(from), from); return text.replaceAll(from, to); };
function look(t, text = whole, { views = tables(), more = {}, bans } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'lq-rules-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [path, body] of Object.entries({ [map]: text, [battle]: '', [shared + 'draw-rules.js']: '', [shared + 'building-cover.js']: '', ...more })) { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), body); }
  return missing({ root, code: sceneCode(root), kinds: { lamp: kinds.lamp }, views, bans });
}
const tables = change => [true, false].map(battle => { const { lamp } = drawRules({ battle }); return { lamp: { ...lamp, ...change } }; });
const slots = found => [...new Set(found.map(({ slot }) => slot))].sort();

test('넷을 모두 갖추면 통과한다', t => assert.deepEqual(look(t), []));

test('표의 칸이 비면 에러다', t => {
  for (const [slot, name] of [['lod', 'LOD'], ['impostor', '임포스터'], ['end', '끝']]) assert.deepEqual(slots(look(t, whole, { views: tables({ [slot]: undefined }) })), [name]);
});

test('표에 이름만 있고 값을 읽는 코드가 없으면 에러다', t => {
  const apart = "stageOf(rules.lamp, undefined, metres, scale)";
  assert.deepEqual(slots(look(t, cut(cut(whole, apart, '0'), 'rules.lamp.picture', '3'))), ['LOD', '끝', '오클루전', '임포스터']);
  // 하나만 읽으면 나머지가 남는다.
  assert.deepEqual(slots(look(t, cut(cut(whole, apart, 'metres < rules.lamp.end.m ? 0 : 1'), 'rules.lamp.picture', '3'))), ['LOD', '임포스터']);
  assert.deepEqual(slots(look(t, cut(cut(whole, apart, 'metres < rules.lamp.end.m || metres < rules.lamp.lod.m[0] ? 0 : 1'), 'rules.lamp.picture', '3'))), ['임포스터']);
});

test('임포스터 메시가 없으면 에러다', t => assert.deepEqual(slots(look(t, cut(whole, "'Impostor lamp'", "'Street posts'"))), ['임포스터']));

test('건물에 가렸는지 묻지 않으면 에러다', t => {
  assert.deepEqual(slots(look(t, cut(whole, ' && !coveredByBuildings(camera, ...box)'))), ['오클루전']);
  // 이름만 같은 다른 함수는 연결이 아니다.
  assert.deepEqual(slots(look(t, cut(whole, "import { coveredByBuildings } from '../shared/building-cover.js';", 'const coveredByBuildings = () => false;'))), ['오클루전']);
});

test('화면 밖 컬링을 끄면 에러다', t => {
  assert.deepEqual(slots(look(t, whole + '\nexport const show = mesh => { mesh.frustumCulled = false; };')), ['화면 밖 컬링']);
  for (const wide of ['Infinity', '1e9', '60_000']) assert.deepEqual(slots(look(t, whole + `\nexport const show = mesh => { mesh.boundingSphere = new THREE.Sphere(undefined, ${wide}); };`)), ['표 밖의 값'], wide);
  assert.deepEqual(look(t, whole + '\nexport const show = mesh => { mesh.boundingSphere = new THREE.Sphere(undefined, 800); };'), []);
});

test('표에 없는 새 메시는 에러다', t => {
  const fresh = body => look(t, whole + `\nexport function extra(scene) { ${body} }`);
  assert.deepEqual(slots(fresh('scene.add(new THREE.Mesh());')), ['종류']);
  assert.deepEqual(slots(fresh("const fountain = new THREE.Mesh(); fountain.name = 'Fountain'; scene.add(fountain);")), ['종류']);
  assert.deepEqual(slots(fresh('for (const Kind of [THREE.Points]) scene.add(new THREE.Points());')), ['종류']);
  // 다른 파일에서 만들어도 import 로 이어지면 본다.
  assert.deepEqual(slots(look(t, whole + "\nimport './fountain.js';", { more: { 'game-map/src/world-real/fountain.js': "import { Mesh } from 'three';\nexport const show = scene => scene.add(new Mesh());" } })), ['종류']);
  // 표에 줄만 있고 장면의 이름이 없어도 에러다.
  assert.deepEqual(slots(look(t, whole, { views: tables().map(view => ({ ...view, fountain: view.lamp })) })), ['장면']);
});

test('자기 장면과 자기 카메라로만 그리는 판은 구조로 가린다', t => {
  const board = body => look(t, whole + `\nexport function board(renderer, world) { const own = new THREE.Scene(), eye = new THREE.OrthographicCamera(), plate = new THREE.Mesh(); own.add(plate); ${body} return () => renderer.render(own, eye); }`);
  assert.deepEqual(board(''), []);
  // 같은 판을 월드 장면에 넣으면 네 조건을 요구한다.
  assert.deepEqual(slots(board('world.scene.add(plate);')), ['종류']);
});

test('거리와 화소를 다른 파일에 숫자로 적으면 에러다', t => {
  for (const line of ['mesh.userData.range = [0, 190];', 'place({ range: [40, 400] });', 'mesh.visible = Math.hypot(camera.position.x, camera.position.z) < 240;'])
    assert.deepEqual(slots(look(t, whole + `\nexport const show = (mesh, camera, place) => { ${line} };`)), ['표 밖의 값'], line);
});

test('종류를 변수로 골라 읽으면 어느 값인지 알 수 없어 에러다', t => assert.deepEqual(slots(look(t, whole + '\nexport const pick = kind => rules[kind].end;')), ['종류']));

test('값을 넘겨받아 고르는 파일이 따로 있어도 읽은 것으로 센다', t => {
  const owner = cut(cut(whole, "import { coveredByBuildings } from '../shared/building-cover.js';", "import { pick } from './batch.js';\nconst lampRules = { post: rules.lamp };"), `    const stage = stageOf(rules.lamp, undefined, metres, scale);
    near.visible = stage < rules.lamp.picture && !coveredByBuildings(camera, ...box);
    far.visible = stage === rules.lamp.picture;`, '    pick(lampRules, near, far, camera, box, metres);');
  const batch = body => look(t, owner, { more: { 'game-map/src/world-real/batch.js': `import { coveredByBuildings } from '../shared/building-cover.js';\nexport function pick(rules, near, far, camera, box, metres) { const rule = rules['po' + 'st']; ${body} }` } });
  const all = 'near.visible = metres < rule.lod.m[0]; far.visible = metres > rule.impostor.m && metres < rule.end.m';
  assert.deepEqual(batch(all + ' && !coveredByBuildings(camera, ...box);'), []);
  assert.deepEqual(slots(batch(all + ';')), ['오클루전']);
  // 넘기기만 하고 읽지 않는 칸은 남는다.
  assert.deepEqual(slots(batch('near.visible = metres < rule.end.m && !coveredByBuildings(camera, ...box);')), ['LOD', '임포스터']);
});

test('모형에서 바로 임포스터로 가는 종류는 두 칸의 값이 같아 하나만 읽어도 된다', t => {
  const only = cut(cut(whole, 'stageOf(rules.lamp, undefined, metres, scale)', 'metres < rules.lamp.impostor.m ? 0 : metres < rules.lamp.end.m ? 1 : 2'), 'rules.lamp.picture', '1');
  assert.deepEqual(slots(look(t, only)), ['LOD']);
  assert.deepEqual(look(t, only, { views: tables({ lod: { m: [130] } }) }), []);
});

test('이름으로 종류를 가리고, 모르는 이름에는 답하지 않는다', () => {
  assert.equal(kindOfName('Street lamps').kind, 'lamp');
  assert.deepEqual(kindOfName('Impostor lamp near'), { kind: 'lamp', stand: true });
  // 먼 남산에 서는 타워의 윤곽은 능선과 끝(20km)이 같고, 가까운 모형은 명소다.
  const { kind, stand } = kindOfName('Far N Seoul Tower');
  assert.deepEqual([kind, stand], ['ridge', true]);
  assert.equal(kindOfName('N Seoul Tower').kind, 'landmark');
  assert.equal(kindOfName('Impostor fountain'), undefined);
  assert.equal(kindOfName('Fountain'), undefined);
  assert.equal(kindOfFile('game-map/src/world-real/fountain.js'), undefined);
  const { reach, ...rows } = drawRules({ battle: true });
  assert.deepEqual(Object.keys(kinds).sort(), Object.keys(rows).sort());
});

test('목록은 종류마다 한 줄이고, 지금 저장소를 읽을 수 있다', () => {
  const found = missing(), rows = told(found).split('\n');
  assert.equal(new Set(rows.filter(row => /^\[\w+\]/.test(row)).map(row => row.split(' ')[0])).size, new Set(found.map(({ kind }) => kind).filter(Boolean)).size);
  assert.ok(told(found, ['없는 글자']) === '');
  // 다 채워지기 전에는 치트빌드가 이어 가고, 다 채워지면 이 값을 true 로 바꾼다.
  assert.equal(typeof cheatStops.rules, 'boolean');
});

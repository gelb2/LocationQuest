// AS-03 의 부품을 사용자가 준 원본 HTML 과 정점마다 견준다. 브라우저와 네트워크를 쓰지 않고 파일도 쓰지 않는다.
// 저장소의 첫 폴더에서 node game-map/tools/as03-compare.mjs 로 확인한다.
// 해시가 맞을 때만, 원본의 3절과 4절(도형 함수와 기체 조립)만 잘라 읽는다. 장면, 화면 단추, 외부 스크립트 주소는 읽지 않는다.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as T from 'three';
import '../src/battle-unit-stock.fixture.mjs';

const path = new URL('../../references/Gemini/argos_as_03_standalone_unit_design_reference.html', import.meta.url);
const expected = '6172b13163b6001660096a2f613ba0459debc569ecb86d99517543b48a72f4f7';
const file = readFileSync(path), hash = createHash('sha256').update(file).digest('hex');
if (hash !== expected.toLowerCase()) { console.error(`원본의 해시가 다릅니다. 읽은 파일은 ${hash} 입니다.`); process.exit(2); }

const text = file.toString('utf8'), from = text.indexOf('// 3. GEOMETRY HELPERS'), to = text.indexOf('// 5. SCENE ASSEMBLY');
if (from < 0 || to < from) throw new Error('원본에서 도형 구간을 찾지 못했습니다');
const code = text.slice(from, to), outside = /https?:|\b(?:document|window|globalThis|process|fetch|import|require|eval|Function|XMLHttpRequest|WebSocket)\b/.exec(code);
if (outside) throw new Error('도형 구간에 도형이 아닌 것이 있습니다: ' + outside[0]);

/** 원본의 재질 이름과 as03-appearance.js 의 이름. 조립 속에서 바로 만드는 재질은 로켓 앞머리 하나뿐이다. */
const names = {
  armorMat: 'armor', appliqueMat: 'applique', darkSteelMat: 'dark', trussMat: 'truss', hydraulicMat: 'hydraulic', gunMetalMat: 'gun', cautionMat: 'caution',
  glowRedMat: 'red', glowAmberMat: 'amber', glowTealMat: 'teal', shtoraLensMat: 'lens', intakeBlackMat: 'black',
};
const stands = Object.fromEntries(Object.entries(names).map(([name, paint]) => [name, new T.MeshBasicMaterial({ name: paint })]));
const source = runInNewContext(code + '\nbuildArgosAS03();', {
  THREE: T, TAU: Math.PI * 2, redHaloTex: new T.Texture(), ...stands,
}, { timeout: 5000, contextCodeGeneration: { strings: false, wasm: false } });

const { as03Parts } = await import('../src/battle/as03-geometry.js'), { as03Paints } = await import('../src/battle/as03-appearance.js'), { makeAS03 } = await import('../src/battle/as03-model.js');
const { paints } = as03Paints(), paintNames = new Map(Object.entries(paints).map(([name, paint]) => [paint, name]));

/** 보이는 불투명한 부품마다 { 재질, 삼각형의 수, 세운 자리의 정점, 무늬의 자리 }. 처음에 꺼 둔 전시 효과와 더하는 빛은 뺀다. */
function partsOf(root, paintOf) {
  const list = [];
  root.updateMatrixWorld(true);
  root.traverseVisible(mesh => {
    if (!mesh.isMesh || mesh.material.transparent) return;
    const shape = (mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()).applyMatrix4(mesh.matrixWorld), { position, uv } = shape.attributes;
    list.push({ paint: paintOf(mesh.material), triangles: position.count / 3, position: position.array, uv: uv.array });
  });
  return list;
}
const apart = (a, b) => a.reduce((most, value, i) => Math.max(most, Math.abs(value - b[i])), 0), sum = list => list.reduce((all, { triangles }) => all + triangles, 0);
const theirs = partsOf(source, ({ name }) => name || 'rocket'), ours = partsOf(as03Parts(paints), paint => paintNames.get(paint)), left = [...ours], missing = [];
let furthest = 0;
for (const part of theirs) {
  const at = left.findIndex(each => each.paint === part.paint && each.triangles === part.triangles && apart(each.position, part.position) < 1e-4 && apart(each.uv, part.uv) < 1e-4);
  if (at < 0) missing.push([part.paint, part.triangles, Array.from(part.position.slice(0, 3), value => +value.toFixed(3))]);
  else furthest = Math.max(furthest, apart(left.splice(at, 1)[0].position, part.position));
}
const model = makeAS03(), { tiers } = model.userData.as03;
console.log(JSON.stringify({
  hash, parts: [theirs.length, ours.length], triangles: [sum(theirs), sum(ours)], furthest, missing, extra: left.map(({ paint, triangles, position }) => [paint, triangles, Array.from(position.slice(0, 3), value => +value.toFixed(3))]),
  tiers: tiers.map(({ index, attributes }) => ({ triangles: index.count / 3, vertices: attributes.position.count, bytes: [index, ...Object.values(attributes)].reduce((all, { array }) => all + array.byteLength, 0) })),
}, null, 1));
model.userData.as03.dispose();
process.exit(missing.length || left.length ? 1 : 0);

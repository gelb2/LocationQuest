// 남산 전용 검사를 서울 전체 검증으로 옮기는 시험(설계 18절 V1, 14.4·14.5).
//   node --test legacy.test.mjs
// 옛 검사 파일은 건드리지 않는다. 같은 입력에서 같은 값이 서울 전체용 검증에서 나오는지, 옮길 목록(legacy-map.json)이 옛 파일을 빠짐없이 덮는지 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { HERE, REPO, FACTS } from './paths.mjs';
import { verifyBuilding } from './engine.mjs';
import { loadScene, loadTileInputs } from './source.mjs';
import { readJson } from './io.mjs';

const map = JSON.parse(readFileSync(join(HERE, 'legacy-map.json'), 'utf8'));
const namsanDir = join(REPO, 'verification/namsan');

test('옮길 목록이 남산 검사 파일을 모두 덮고 파일마다 대신하는 확인이 적혀 있다', () => {
  const listed = new Set(map.files.map(f => f.file));
  const present = readdirSync(namsanDir).filter(n => !n.startsWith('.') && !n.startsWith('__') && n !== 'README.md');
  assert.deepEqual(present.filter(n => !listed.has(n)), [], '목록에 없는 남산 검사 파일');
  for (const f of map.files) {
    assert.ok(f.replacedBy?.length >= 4 && f.test?.length >= 4 && f.condition?.length >= 4, f.file + ' 항목이 비어 있다');
    assert.ok(['facts', 'verify', 'sources', 'baseline', 'agents', 'run', 'store', 'landmarks', 'audit', '지움', 'materials', 'mapuse', 'revive'].includes(f.owner), f.file + ' 담당');
  }
});

test('옛 height-proof: 사람이 교정한 브이월드 값 64채를 서울 전체 검증이 그대로 낸다', async () => {
  const targets = JSON.parse(readFileSync(join(REPO, 'game-map/src/world-real/namsan-vworld.json'), 'utf8'));   // 건물 번호 → [필지, 층수, 높이]
  const tiles = new Map();
  for (const name of readdirSync(FACTS).filter(n => /^-1[0-4]_/.test(n))) {
    const tile = name.slice(0, -8), facts = readJson(join(FACTS, name)).buildings;
    for (const key of Object.keys(facts)) tiles.set(key, tile);
  }
  const out = { total: 0, heightSame: 0, floorsSame: 0, noTile: 0, conflicts: [] };
  for (const [id, [, floors, height]] of Object.entries(targets)) {
    const key = 'gis_buildings/' + id, tile = tiles.get(key);
    if (!tile) { out.noTile++; continue; }
    const loaded = loadScene(tile);
    if (loaded.error) { out.noTile++; continue; }
    const { facts, shape } = loadTileInputs(tile), entry = facts.buildings[key];
    out.total++;
    // 교정값과 대조표의 채택값이 같다(브이월드 우선 규칙).
    assert.equal(entry.floors.use, floors, key + ' 층수');
    assert.ok(Math.abs(entry.height.use - height) < .02, key + ' 높이');
    const items = loaded.scene.structures.buildings.filter(b => b.sourceId === key);
    const r = await verifyBuilding({ key, tile, entry, items, settings: shape?.buildings?.[key] ?? null, override: false, landmark: null, use: null, registered: null, modelsOut: join(HERE, '.legacy-models') });
    const v1 = r.checks.V1, v2 = r.checks.V2;
    if (v1?.ok) out.heightSame++;
    if (v2?.ok) out.floorsSame++;
    if (!v1?.ok || !v2?.ok) out.conflicts.push({ key, V1: v1, V2: v2 });
  }
  console.log(JSON.stringify({ ...out, conflicts: out.conflicts.map(c => c.key) }));
  assert.equal(out.noTile, 0);
  // 높이는 교정값과 같은 메시가 나와야 한다. 층수와 높이가 서로 맞지 않는 건물(층당 2m 이하)만 둘 중 하나가 어긋난다.
  assert.ok(out.heightSame >= out.total - 3, `높이가 같은 건물 ${out.heightSame}/${out.total}`);
});

test('옛 wallSample: 교정한 윤곽의 벽이 그려진 메시와 겹침 0.98 이상(V3)', async () => {
  const file = process.env.NAMSAN_REPORT ?? join(readJsonDir(), 'namsan-golden-report.json');
  if (!existsSync(file)) return;   // namsan.mjs가 만든 보고서가 있을 때만
  const report = JSON.parse(readFileSync(file, 'utf8'));
  assert.ok(report.V3.ok / (report.V3.ok + report.V3.fail) >= 0.99, `윤곽 ${report.V3.ok}/${report.V3.ok + report.V3.fail}`);
});

function readJsonDir() { return join(process.env.FACTORY_CACHE ?? (process.env.HOME + '/Git/ProjectGameDev-Hub/LocationQuest/game-map/.terrain-cache'), 'seoul/factory/verify'); }

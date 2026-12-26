"""서울 건물 제작기의 저장소(065): 일회용 PostgreSQL에 마이그레이션을 적용하고, 함수가 거절해야 하는 경우와 웹 역할의 권한,
발행의 동시 실행과 되돌리기를 확인한다. 운영 DB에는 접속하지 않는다."""
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("check_postgres", ROOT / "verification/check-postgres.py")
cp = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cp)
from check_runtime_roles import WEB_ROLE, provision_runtime_roles  # noqa: E402

KEY = "gis_buildings/11110000000001"
KEY2 = "gis_buildings/11110000000002"
KEY3 = "osm/way/777"
NGII = ("ngii/B0010000000LTF5R1", "ngii/row965028")
IDENT = "'{\"pnu\":\"1\"}'::jsonb"

PUBLISH = """
import pg from 'pg';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { localStore } from './src/shared/server/evidence-store.mjs';
import { publishBuildings, rollbackBuildings, writeAutoTile } from './src/shared/buildings/publish.mjs';
const dir = mkdtempSync(join(tmpdir(), 'lq-buildings-'));
const store = localStore(dir);
const pool = new pg.Pool({ connectionString: `postgres:///postgres?host=${process.env.SOCKET}`, max: 6 });
const actor = process.env.ACTOR;
const auto = { v: 1, facade: { preset: 'brick-red', tone: 3 }, roof: { shape: 'flat' } };
const a = await writeAutoTile({ store, city: 'seoul', tile: '-13_-2', buildings: { [process.env.KEY]: auto, [process.env.KEY2]: auto, 'osm/way/888': auto } });
const b = await writeAutoTile({ store, city: 'seoul', tile: '5_7', buildings: { [process.env.KEY3]: auto } });
const out = {};
const results = await Promise.all([
  publishBuildings({ db: pool, store, city: 'seoul', actor, origin: 'pipeline', tiles: { '-13_-2': a } }),
  publishBuildings({ db: pool, store, city: 'seoul', actor, origin: 'pipeline', tiles: { '5_7': b } }),
]);
out.revisions = results.map((r) => r.revision).sort();
out.attempts = results.map((r) => r.attempt).sort();
const read = (path) => JSON.parse(readFileSync(join(dir, path), 'utf8'));
const current = read('buildings/seoul/current.json');
out.current = { revision: current.revision, tiles: Object.keys(current.tiles).sort() };
out.releases = [1, 2].map((n) => read(`buildings/seoul/releases/${n}.json`).revision);
const tile = JSON.parse(gunzipSync(readFileSync(join(dir, `buildings/seoul/tiles/-13_-2-${current.tiles['-13_-2']}.json.gz`))).toString());
out.overrideMark = tile.buildings[process.env.KEY].o === 1 && tile.buildings[process.env.KEY].facade.tone === 9 && tile.buildings[process.env.KEY].facade.preset === 'brick-red';
out.plain = tile.buildings['osm/way/888'].o === undefined && tile.buildings[process.env.KEY2].o === 1;
out.edits = Object.keys(current.edits);
const edited = JSON.parse(gunzipSync(readFileSync(join(dir, `buildings/seoul/edits/-13_-2-${current.edits['-13_-2']}.json.gz`))).toString());
out.editedOnly = Object.keys(edited.buildings).sort().join() === [process.env.KEY, process.env.KEY2].sort().join() && edited.buildings[process.env.KEY].facade.preset === undefined;
const again = await publishBuildings({ db: pool, store, city: 'seoul', actor, origin: 'operator', tiles: ['-13_-2'] });
out.republish = again.revision;
const back = await rollbackBuildings({ db: pool, store, city: 'seoul', actor, revision: 1 });
const after = read('buildings/seoul/current.json');
out.rollback = { revision: back.revision, revisionInFile: after.revision, tiles: Object.keys(after.tiles).length };
await pool.end();
console.log(JSON.stringify(out));
"""

AUDIT_PROBE = """
import pg from 'pg';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { localStore } from './src/shared/server/evidence-store.mjs';
import { publishBuildings, writeAuditTile } from './src/shared/buildings/publish.mjs';
const dir = process.env.LOCATIONQUEST_LOCAL_FILES;
const store = localStore(dir);
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
const hash = await writeAuditTile({ store, city: 'seoul', tile: '9_9', buildings: { 'osm/way/999': { floors: { use: 3, from: 'v', seen: [['v', 3, 'row1']] } } } });
const done = await publishBuildings({ db: pool, store, city: 'seoul', actor: process.env.FACTORY_ACTOR, origin: 'pipeline', tiles: ['9_9'], audit: { '9_9': hash } });
const file = JSON.parse(gunzipSync(readFileSync(join(dir, `buildings/seoul/audit/9_9-${hash}.json.gz`))).toString());
const later = await publishBuildings({ db: pool, store, city: 'seoul', actor: process.env.FACTORY_ACTOR, origin: 'operator', tiles: ['9_9'] });
const { rows } = await pool.query('SELECT manifest FROM building_releases WHERE revision = $1', [later.revision]);
await pool.end();
console.log(JSON.stringify({ revision: done.revision, audit: { '9_9': file.buildings['osm/way/999'].floors.use === 3 }, carried: rows[0].manifest.audit['9_9'] === hash }));
"""


def main():
    with cp.disposable_database() as socket:
        psql = ["psql", "-XqAt", "-h", str(socket), "-d", "postgres", "-v", "ON_ERROR_STOP=1"]

        def query(sql, role=None, expect_error=False):
            result = subprocess.run([*psql, *(["-U", role] if role else [])], input=sql, env=cp.ENV, text=True, capture_output=True, timeout=30)
            if expect_error:
                assert result.returncode != 0, f"거절되어야 하는 문장이 통과함: {sql[:80]}"
                return result.stderr
            assert result.returncode == 0, result.stderr
            return result.stdout.strip()

        for path in sorted((ROOT / "db/migrations").glob("[0-9][0-9][0-9]_*.sql")):
            query(path.read_text())
        provision_runtime_roles(psql, cp.ENV, quiet=True)
        admin = query("INSERT INTO accounts DEFAULT VALUES RETURNING account_id;").splitlines()[0]
        other = query("INSERT INTO accounts DEFAULT VALUES RETURNING account_id;").splitlines()[0]
        query(f"INSERT INTO account_roles VALUES ('{admin}', 'place_admin')")
        A, O = f"'{admin}'::uuid", f"'{other}'::uuid"

        def web(sql, expect_error=False):
            return query(sql, role=WEB_ROLE, expect_error=expect_error)

        good = '{"v":1,"facade":{"tone":9}}'

        def save(actor, key, base, settings=good, origin="operator", landmark="NULL", call="NULL", note="NULL", ident=IDENT, run=web):
            return run(f"SELECT outcome || ':' || coalesce(saved_version::text, '') FROM save_building_settings({actor}, '{key}', {base}, "
                       f"'{settings}'::jsonb, '{origin}', {landmark}, {call}, {note}, {ident})")

        # 역할이 없으면 거절
        assert save(O, KEY, 0) == "forbidden:"
        # 정의 밖 항목, 16KB 초과, 잘못된 키와 원천은 거절. 첫 저장은 identity가 있어야 한다.
        assert save(A, KEY, 0, '{"v":1,"extra":1}') == "invalid:"
        assert save(A, KEY, 0, '{"v":2}') == "invalid:"
        assert save(A, KEY, 0, '{"v":1,"signs":[' + '"' + "가" * 6000 + '"]}') == "invalid:"
        for refused in ("bad/key", "gis_buildings/123", "osm/node/1", "ngii/866", "ngii/B0010000000ltf5r1"):
            assert save(A, refused, 0) == "invalid:", refused
        assert save(A, KEY, 0, origin="restore") == "invalid:"
        assert save(A, KEY, 0, origin="agent") == "invalid:"
        assert save(A, KEY, 0, ident="NULL") == "invalid:"
        # 저장, 충돌, 되돌리기
        assert save(A, KEY, 0) == "saved:1"
        assert save(A, KEY, 0) == "conflict:1"
        assert save(A, KEY, 1, '{"v":1,"facade":{"tone":2}}', ident="NULL") == "saved:2"
        assert web(f"SELECT outcome || ':' || coalesce(saved_version::text, '') FROM restore_building_settings({A}, '{KEY}', 1)") == "saved:3"
        assert query(f"SELECT origin || ':' || (settings->'facade'->>'tone') FROM building_settings WHERE building_key = '{KEY}' AND version = 3") == "restore:9"
        assert web(f"SELECT outcome FROM restore_building_settings({A}, '{KEY}', 99)") == "not_found"
        assert web(f"SELECT outcome FROM restore_building_settings({O}, '{KEY}', 1)") == "forbidden"
        # 수치지도에만 있는 건물(071): 저장하고 되돌리고 명소에 잇는다
        for key in NGII:
            assert save(A, key, 0) == "saved:1", key
            assert web(f"SELECT outcome || ':' || saved_version FROM restore_building_settings({A}, '{key}', 1)") == "saved:2", key
        assert web(f"SELECT upsert_building_landmark({A}, 'ngii-only', 'seoul', 'jongno', '수치지도 건물', 'building', 'major', 37.57, 126.98, "
                   f"ARRAY['{NGII[0]}'], {IDENT}, ARRAY['ngii'], 'waiting', NULL)") == "saved"
        assert web(f"SELECT upsert_building_landmark({A}, 'ngii-road', 'seoul', 'jongno', '도로 도형', 'building', 'major', 37.57, 126.98, "
                   f"ARRAY['ngii/866'], {IDENT}, ARRAY['ngii'], 'waiting', NULL)") == "invalid"
        # 동시에 같은 판에서 저장하면 하나만 남는다
        with __import__("concurrent.futures").futures.ThreadPoolExecutor(2) as pool:
            both = list(pool.map(lambda n: save(A, KEY2, 0, f'{{"v":1,"facade":{{"tone":{n}}}}}'), (4, 5)))
        assert sorted(both) == ["conflict:1", "saved:1"], both

        # 명소: 1단계 자료에 pending이 남으면 저장 거절, 이유와 함께 안 쓴 것으로 돌리면 통과
        assert web(f"SELECT upsert_building_landmark({A}, 'jongno-tower', 'seoul', 'jongno', '종로타워', 'building', 'landmark', 37.57, 126.98, "
                   f"ARRAY['{KEY3}'], {IDENT}, ARRAY['osm'], 'waiting', NULL)") == "saved"
        assert web(f"SELECT upsert_building_landmark({A}, 'late-one', 'seoul', 'jongno', '미룬 곳', 'site', 'major', 37.5, 126.9, "
                   f"ARRAY[]::text[], {IDENT}, ARRAY['osm'], 'deferred', '')") == "reason_required"
        added = web(f"SELECT outcome || ' ' || reference_id FROM add_building_reference({A}, 'jongno-tower', 1, ARRAY['front'], 'https://example.org/p.jpg', NULL, "
                    f"'정면 사진', '출처', '2020', DATE '2026-12-19', '종로타워', false, NULL, NULL, NULL)")
        assert added.startswith("added "), added
        ref = added.split()[1]
        assert web(f"SELECT outcome FROM add_building_reference({A}, 'jongno-tower', 1, ARRAY['top'], 'https://example.org/p.jpg', NULL, 't', NULL, NULL, DATE '2026-12-19', NULL, false, NULL, NULL, NULL)") == "invalid_face"
        assert web(f"SELECT outcome FROM add_building_reference({A}, 'jongno-tower', 1, ARRAY['front'], 'ftp://x', NULL, 't', NULL, NULL, DATE '2026-12-19', NULL, false, NULL, NULL, NULL)") == "invalid"
        assert save(A, KEY3, 0, landmark="'jongno-tower'") == "unused_reason_required:"
        assert save(A, KEY3, 0) == "unused_reason_required:", "명소의 건물키로도 찾아야 한다"
        assert web(f"SELECT mark_reference_unused({A}, '{ref}', '')") == "reason_required"
        assert web(f"SELECT mark_reference_unused({A}, '{ref}', '네')") == "reason_required"
        assert web(f"SELECT mark_reference_unused({O}, '{ref}', '다른 건물 사진')") == "forbidden"
        assert web(f"SELECT mark_reference_unused({A}, '{ref}', '다른 건물 사진')") == "changed"
        assert save(A, KEY3, 0, '{"v":1,"model":{"id":"parts:0123456789ab"}}', landmark="'jongno-tower'") == "model_missing:"
        assert save(A, KEY3, 0, landmark="'jongno-tower'") == "saved:1"
        query(f"UPDATE building_references SET state = 'pending', unused_reason = NULL WHERE reference_id = '{ref}'", expect_error=False)
        assert save(A, KEY3, 1, '{"v":1,"facade":{"tone":1}}') == "unused_reason_required:"

        # 단계 건너뛰기 거절
        def search(step, face="front", round_=1, result="found", queries="ARRAY['q']"):
            return web(f"SELECT record_building_search({A}, 'jongno-tower', '{face}', {round_}, {step}, {queries}, '{result}', NULL)")
        assert search(2) == "step_skipped"
        assert search(1) == "recorded" and search(1) == "unchanged" and search(2) == "recorded"
        assert search(4) == "step_skipped"
        assert search(1, face="top") == "invalid"
        assert search(1, queries="ARRAY[]::text[]") == "invalid"
        assert web(f"SELECT record_building_search({O}, 'jongno-tower', 'front', 1, 3, ARRAY['q'], 'none', NULL)") == "forbidden"

        # 만든 호출과 같은 호출의 판정은 거절
        maker, judge = "'11111111-1111-1111-1111-111111111111'", "'22222222-2222-2222-2222-222222222222'"
        made = web(f"SELECT outcome || ' ' || comparison_id FROM record_building_comparison({A}, 'jongno-tower', 'jongno', 'floor', NULL, "
                   f"'33333333-3333-3333-3333-333333333333', '{{\"yaw\":0}}', 'a1b2c3d4e5f6', {maker})")
        assert made.startswith("recorded "), made
        cmp_id = made.split()[1]
        items = "'[{\"item\":\"창 간격\",\"ok\":false}]'::jsonb"
        assert web(f"SELECT judge_building_comparison({A}, '{cmp_id}', {maker}, 'fail', {items})") == "same_call"
        assert web(f"SELECT judge_building_comparison({A}, '{cmp_id}', {judge}, 'maybe', {items})") == "invalid"
        assert web(f"SELECT judge_building_comparison({A}, '{cmp_id}', {judge}, 'fail', {items})") == "judged"
        assert web(f"SELECT judge_building_comparison({A}, '{cmp_id}', '44444444-4444-4444-4444-444444444444', 'pass', {items})") == "already_judged"
        assert web(f"SELECT outcome FROM record_building_comparison({A}, 'jongno-tower', 'jongno', 'photo', NULL, "
                   f"'55555555-5555-5555-5555-555555555555', '{{}}', 'a1b2c3d4e5f6', {maker})") == "invalid"
        err = query(f"UPDATE building_comparisons SET judge_call = maker_call, verdict = 'pass' WHERE comparison_id = '{cmp_id}'", expect_error=True)
        assert "violates check constraint" in err

        # 웹 역할: 사용 기록과 구역 결과를 쓸 수 없고, 표를 직접 바꿀 수 없다
        assert "permission denied" in web("SELECT record_building_use('seoul', 1, 'osm/way/1', 'auto', NULL, NULL, '{}'::jsonb)", expect_error=True)
        assert "permission denied" in web("SELECT record_building_zone_result(gen_random_uuid(), 'jongno', 1, 'x', 'pass', '{}'::jsonb)", expect_error=True)
        for sql in ("INSERT INTO building_use VALUES ('seoul', 1, 'osm/way/1', 'auto', NULL, NULL, '{}', now())",
                    "INSERT INTO building_zone_results VALUES (gen_random_uuid(), 'jongno', 1, 'x', 'pass', '{}', now())",
                    "INSERT INTO building_settings (building_key, version, settings, origin, identity, actor) "
                    f"VALUES ('{KEY}', 9, '{{\"v\":1}}', 'operator', '{{}}', {A})",
                    "UPDATE building_settings SET version = version", "DELETE FROM building_landmarks", "UPDATE building_releases SET revision = 9"):
            assert "permission denied" in web(sql, expect_error=True), sql
        assert web("SELECT count(*) FROM building_settings") != ""
        query("SELECT record_building_use('seoul', 1, 'osm/way/1', 'auto', NULL, NULL, '{}'::jsonb)")
        query("SELECT record_building_zone_result(gen_random_uuid(), 'jongno', 1, 'x', 'pass', '{}'::jsonb)")
        assert query("SELECT count(*) FROM building_use") == "1"
        # 자료별 읽은 행(066): 웹 역할은 쓰지 못하고, 소유자가 쓰면 같은 키는 덮어쓴다
        assert "permission denied" in web("SELECT record_building_source_use(gen_random_uuid(), 'jongno', 'vworld', '건물', 1, 1, 1, 0)", expect_error=True)
        assert "permission denied" in web("INSERT INTO building_source_use VALUES (gen_random_uuid(), 'jongno', 'vworld', '건물', 1, 1, 1, 0, now())", expect_error=True)
        query("SELECT record_building_source_use('66666666-6666-4666-8666-666666666666', 'jongno', 'vworld', '건물', 10, 5, 3, 1)")
        query("SELECT record_building_source_use('66666666-6666-4666-8666-666666666666', 'jongno', 'vworld', '건물', 20, 6, 4, 2)")
        assert query("SELECT rows_read || ':' || fallbacks FROM building_source_use") == "20:2"
        assert web("SELECT count(*) FROM building_source_use") == "1"

        # 발행: 근거 없는 기준판은 충돌, 모양이 틀린 목록은 거절
        manifest = "'{\"v\":1,\"city\":\"seoul\",\"tiles\":{}}'::jsonb"
        assert web(f"SELECT outcome FROM publish_building_release({O}, 'seoul', {manifest}, NULL, 'operator')") == "forbidden"
        assert web(f"SELECT outcome FROM publish_building_release({A}, 'seoul', '{{\"v\":1}}'::jsonb, NULL, 'operator')") == "invalid"
        assert web(f"SELECT outcome FROM publish_building_release({A}, 'seoul', {manifest}, 3, 'operator')") == "conflict"
        assert web(f"SELECT outcome || ':' || release_revision FROM publish_building_release({A}, 'seoul', {manifest}, NULL, 'operator')") == "published:1"
        assert web(f"SELECT outcome FROM publish_building_release({A}, 'seoul', {manifest}, NULL, 'operator')") == "conflict"
        query("DELETE FROM building_releases")

        # 파일 발행: 동시 발행 둘이 모두 남고, 덮어쓰기가 합쳐지고, 되돌리기가 새 발행본이 된다
        query(f"SELECT save_building_settings({A}, '{KEY}', 3, '{{\"v\":1,\"facade\":{{\"tone\":9}}}}'::jsonb, 'operator', NULL, NULL, NULL, NULL)")
        env = {**os.environ, "SOCKET": str(socket), "ACTOR": admin, "KEY": KEY, "KEY2": KEY2, "KEY3": KEY3}
        env = {key: value for key, value in env.items() if not key.startswith("PG")}
        done = subprocess.run(["node", "--input-type=module", "-e", PUBLISH], cwd=ROOT, env=env, text=True, capture_output=True, timeout=60)
        assert done.returncode == 0, done.stderr
        out = json.loads(done.stdout.splitlines()[-1])
        assert out["revisions"] == [1, 2], out
        assert out["current"] == {"revision": 2, "tiles": ["-13_-2", "5_7"]}, out
        assert out["releases"] == [1, 2] and out["overrideMark"] and out["plain"], out
        assert out["edits"] == ["-13_-2", "5_7"] and out["editedOnly"], out  # 지도가 겹쳐 읽는 파일에는 운영자가 고친 건물만 저장한 값 그대로 든다
        assert out["republish"] == 3 and out["rollback"] == {"revision": 4, "revisionInFile": 4, "tiles": 1}, out
        assert query("SELECT string_agg(revision || origin, ',' ORDER BY revision) FROM building_releases") == "1pipeline,2pipeline,3operator,4rollback"
        # 명령(game-map/tools/factory/store/store.mjs)이 같은 함수를 부른다. 이 파일이 없는 작업 사본에서는 건너뛴다.
        cli = ROOT / "game-map/tools/factory/store/store.mjs"
        if cli.is_file():
            scratch = Path(tempfile.mkdtemp(prefix="lq-store-cli-"))
            (scratch / "auto.json").write_text(json.dumps({"buildings": {"osm/way/999": {"v": 1, "facade": {"tone": 1}}}}))
            cli_env = {**env, "DATABASE_URL": f"postgres:///postgres?host={socket}", "FACTORY_ACTOR": admin, "LOCATIONQUEST_LOCAL_FILES": str(scratch / "files")}

            def run_cli(*cli_args):
                done = subprocess.run(["node", str(cli), *cli_args], cwd=ROOT, env=cli_env, text=True, capture_output=True, timeout=30)
                assert done.returncode == 0, done.stderr
                return json.loads(done.stdout.splitlines()[-1])

            auto_hash = run_cli("put-auto", "--tile", "9_9", "--file", str(scratch / "auto.json"))["hash"]
            published = run_cli("publish", "--tiles", "9_9", "--auto", f"9_9={auto_hash}")
            assert published["revision"] == 5, published
            assert run_cli("status")["revision"] == 5
            # 조각의 대조표(1.15 audit)는 발행 목록에 해시로 남고, 파일은 저장소에 있다
            from_here = json.loads(subprocess.run(["node", "--input-type=module", "-e", AUDIT_PROBE], cwd=ROOT, env={**cli_env, "SOCKET": str(socket)}, text=True, capture_output=True, timeout=60).stdout.splitlines()[-1])
            assert from_here == {"revision": 6, "audit": {"9_9": True}, "carried": True}, from_here
            # 건물 하나의 설정, 부품 모형, 되돌리기도 같은 명령으로 적는다
            (scratch / "own.json").write_text(json.dumps({"v": 1, "facade": {"tone": 2}}))
            (scratch / "identity.json").write_text(json.dumps({"osm": "way/999"}))
            assert run_cli("save", "--key", "osm/way/999", "--base", "0", "--file", str(scratch / "own.json"), "--identity", str(scratch / "identity.json")) == {"outcome": "saved", "version": 1}
            assert run_cli("save", "--key", "osm/way/999", "--base", "0", "--file", str(scratch / "own.json"))["outcome"] == "conflict"
            (scratch / "model.json").write_text(json.dumps({"v": 1, "parts": []}))
            assert (scratch / "files/buildings/seoul/models" / (run_cli("put-model", "--file", str(scratch / "model.json"))["hash"] + ".json.gz")).is_file()
            newest = run_cli("status")["revision"]
            assert run_cli("rollback", "--revision", "5")["revision"] == newest + 1 == run_cli("status")["revision"]
            out["cli"] = "pass"
        print(json.dumps({"building_store": "pass", **out}))


if __name__ == "__main__":
    main()

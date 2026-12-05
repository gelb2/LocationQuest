"""Apply the migrations with drizzle from a blank database, from one the earlier tool brought to 036 plus the baseline, and
through the SQL editor steps. All three must end with the same schema, functions, rights and drizzle record.
정본: [운영 DB 마이그레이션](../INFRASTRUCTURE-MIGRATION-CANON.md#운영-db-마이그레이션)"""
import importlib.util
import json
import os
from pathlib import Path
import runpy
import shutil
import subprocess
from tempfile import TemporaryDirectory

from check_runtime_roles import WEB_ROLE, WORKER_ROLE

ROOT = Path(__file__).resolve().parent.parent
# develop just before drizzle: the earlier apply-migrations.mjs and the 36 files with their own BEGIN/COMMIT.
LEGACY = "07a07cb"
spec = importlib.util.spec_from_file_location("neon_sql", ROOT / ".agents/team/tools/neon_sql.py")
NEON = importlib.util.module_from_spec(spec)
spec.loader.exec_module(NEON)

NOTE = """-- Check migration: a table only the function below may write, and the version.
CREATE TABLE lq_check_notes (note_id integer PRIMARY KEY, body text NOT NULL);
CREATE FUNCTION lq_check_note(p_body text) RETURNS integer
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
  INSERT INTO lq_check_notes SELECT coalesce(max(note_id), 0) + 1, p_body FROM lq_check_notes RETURNING note_id
$$;
REVOKE EXECUTE ON FUNCTION lq_check_note(text) FROM PUBLIC;
INSERT INTO schema_migrations (version) VALUES ({number});
"""
BROKEN = """CREATE TABLE lq_check_broken (id integer);
SELECT 1 / 0;
INSERT INTO schema_migrations (version) VALUES ({number});
"""
CATALOG = """SELECT string_agg(line, E'\\n' ORDER BY line) FROM (
  SELECT 'rel ' || relname || ' ' || relkind::text || ' ' || coalesce(relacl::text, '') AS line FROM pg_class WHERE relnamespace = 'public'::regnamespace
  UNION ALL SELECT 'col ' || attrelid::regclass || '.' || attname || ' ' || format_type(atttypid, atttypmod) || ' ' || attnotnull || ' '
      || coalesce(pg_get_expr(adbin, adrelid), '') || ' ' || coalesce(attacl::text, '')
    FROM pg_attribute JOIN pg_class ON pg_class.oid = attrelid LEFT JOIN pg_attrdef ON adrelid = attrelid AND adnum = attnum
    WHERE relnamespace = 'public'::regnamespace AND attnum > 0 AND NOT attisdropped
  UNION ALL SELECT 'con ' || conrelid::regclass || ' ' || conname || ' ' || pg_get_constraintdef(oid) FROM pg_constraint WHERE connamespace = 'public'::regnamespace
  UNION ALL SELECT 'idx ' || indexdef FROM pg_indexes WHERE schemaname = 'public'
  UNION ALL SELECT 'fun ' || oid::regprocedure || ' ' || prosecdef || ' ' || coalesce(array_to_string(proconfig, ','), '') || ' '
      || coalesce(proacl::text, '') || ' ' || md5(pg_get_functiondef(oid))
    FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND prokind IN ('f', 'p')
  UNION ALL SELECT 'trg ' || pg_get_triggerdef(oid) FROM pg_trigger WHERE NOT tgisinternal
  UNION ALL SELECT 'pol ' || tablename || ' ' || policyname || ' ' || coalesce(qual, '') FROM pg_policies
  UNION ALL SELECT 'set ' || (SELECT rolname FROM pg_roles WHERE oid = setrole) || ' ' || setconfig::text FROM pg_db_role_setting
    WHERE setdatabase = (SELECT oid FROM pg_database WHERE datname = current_database())
  UNION ALL SELECT 'nsp ' || coalesce(nspacl::text, '') FROM pg_namespace WHERE nspname = 'public'
  UNION ALL SELECT 'ver ' || version FROM schema_migrations) lines"""
# The Neon editor's panel after running the 11 statements of the baseline on 2026-12-05. It holds no rows.
EDITOR_BASELINE = "9: SELECT 1\n10: COMMIT\n11: SELECT 1\nStatement executed successfully"
RECORD = "SELECT string_agg(id || ' ' || hash || ' ' || created_at, E'\\n' ORDER BY id) FROM drizzle.__drizzle_migrations"


def check_migration_tool():
    # The check migrations follow the newest real one, N. Production stood at 36 when drizzle came.
    latest = int(json.loads((ROOT / "db/migrations/meta/_journal.json").read_text())["entries"][-1]["tag"][:3])
    note, bad = latest + 1, latest + 2
    note_tag = f"{note:03d}_check_note"
    with PG_DATABASE() as socket, TemporaryDirectory(prefix="lq-migrate-") as folder:
        base = Path(folder)

        def psql(database, sql, ok=True):
            result = subprocess.run(["psql", "-XqAt", "-h", str(socket), "-d", database, "-v", "ON_ERROR_STOP=1"],
                                    input=sql, text=True, capture_output=True, timeout=30, env=PG_ENV)
            assert (result.returncode == 0) == ok, (sql[:300], result.stdout[-500:], result.stderr[-500:])
            return result.stdout.strip() if ok else result.stderr

        def url(database):
            return f"postgresql://{PG_ENV.get('USER', 'postgres')}@localhost/{database}?host={socket}"

        def repo(name, extra=(), grants_extra=""):
            """A copy of the migration tool with its folder, plus check migrations appended to the journal."""
            target = base / name
            (target / "scripts").mkdir(parents=True)
            shutil.copy2(ROOT / "scripts/apply-migrations.mjs", target / "scripts")
            shutil.copy2(ROOT / "drizzle.config.ts", target)
            shutil.copytree(ROOT / "db/migrations", target / "db/migrations")
            grants = (ROOT / "db/runtime-grants.sql").read_text()
            (target / "db/runtime-grants.sql").write_text(grants.replace("\nCOMMIT;", grants_extra + "\nCOMMIT;"))
            (target / "node_modules").symlink_to(ROOT / "node_modules")
            journal = json.loads((target / "db/migrations/meta/_journal.json").read_text())
            for tag, text in extra:
                last = journal["entries"][-1]
                journal["entries"].append({**last, "idx": last["idx"] + 1, "when": last["when"] + 1000, "tag": tag})
                (target / f"db/migrations/{tag}.sql").write_text(text)
            (target / "db/migrations/meta/_journal.json").write_text(json.dumps(journal, indent=2))
            return target

        def tool(where, *args, database=None, ok=True, environment=None):
            env = {**PG_ENV, **(environment or {"DATABASE_URL": url(database)} if database or environment else {})}
            result = subprocess.run(["node", "scripts/apply-migrations.mjs", *args], cwd=where, env=env, text=True,
                                    capture_output=True, timeout=60)
            assert (result.returncode == 0) == ok, (args, result.stdout[-800:], result.stderr[-800:])
            return result.stdout + result.stderr

        def version(database):
            return int(psql(database, "SELECT max(version) FROM schema_migrations"))

        grant_note = '\nGRANT EXECUTE ON FUNCTION lq_check_note(text) TO :"lq_web_role";'
        now = repo("now")
        with_note = repo("note", [(note_tag, NOTE.format(number=note))], grant_note)
        broken = repo("broken", [(note_tag, NOTE.format(number=note)), (f"{bad:03d}_check_broken", BROKEN.format(number=bad))], grant_note)
        legacy = base / "legacy"
        (legacy / "scripts").mkdir(parents=True)
        (legacy / "db/migrations").mkdir(parents=True)
        (legacy / "node_modules").symlink_to(ROOT / "node_modules")
        names = subprocess.check_output(["git", "ls-tree", "--name-only", LEGACY, "db/migrations/"], cwd=ROOT, text=True).split()
        for path in ["scripts/apply-migrations.mjs", "db/runtime-grants.sql", *[name for name in names if name.endswith(".sql")]]:
            (legacy / path).write_bytes(subprocess.check_output(["git", "show", f"{LEGACY}:{path}"], cwd=ROOT))
        psql("postgres", f"CREATE ROLE {WEB_ROLE} LOGIN; CREATE ROLE {WORKER_ROLE} LOGIN;")
        for database in ("fresh", "earlier", "editor", "session", "broken", "unmarked", "kit"):
            psql("postgres", f"CREATE DATABASE {database}")

        # 1. A blank database takes every file from drizzle, then the grants on the same connection.
        out = tool(with_note, "--apply", WEB_ROLE, WORKER_ROLE, database="fresh")
        assert f"{note_tag} 적용" in out and "실행 권한 적용" in out and f'"적용 후":{{"version":{note},"drizzle":{note}' in out, out
        assert psql("fresh", f"SET ROLE {WEB_ROLE}; SELECT lq_check_note('web')") == "1"
        assert "permission denied" in psql("fresh", f"SET ROLE {WEB_ROLE}; SELECT * FROM lq_check_notes", ok=False)
        psql("fresh", "DELETE FROM lq_check_notes")

        # 2. The earlier tool brought production to 036. The baseline records those files; drizzle then runs only the later ones.
        for database in ("earlier", "editor", "session", "unmarked", "kit"):
            assert "실행 권한 적용" in tool(legacy, "--apply", WEB_ROLE, WORKER_ROLE, database=database)
        out = tool(with_note, "--apply", WEB_ROLE, WORKER_ROLE, "36", database="unmarked", ok=False)
        assert "드리즐 기준선이 없습니다" in out and version("unmarked") == 36, out
        out = tool(with_note, "--check", WEB_ROLE, WORKER_ROLE, database="unmarked", ok=False)
        assert "드리즐 기준선이 없습니다(판본 36)" in out and '"version":36,"drizzle":0' in out, out
        made = tool(now, "--baseline", "36")
        [(_, baseline_expect, baseline_step, baseline_check)] = NEON.steps(made)
        assert baseline_expect == "LQ_DONE_BASELINE_V36" and NEON.whole(made)[3] == baseline_check
        # Before the baseline the check finds no record table: an error, so not done.
        assert "does not exist" in psql("unmarked", baseline_check, ok=False)
        for database in ("earlier", "editor", "session", "kit"):
            assert psql(database, baseline_step).splitlines()[-1] == "LQ_DONE_BASELINE_V36"
            # What the editor showed after this run on 2026-12-05: a line per statement, no rows. The check run alone decides.
            assert NEON.verdict(EDITOR_BASELINE, psql(database, baseline_check), baseline_expect) is None
        assert "드리즐 기록이 이미 있습니다" in psql("earlier", baseline_step, ok=False)
        baseline_rows = psql("earlier", RECORD)
        psql("earlier", """CREATE SCHEMA watch; CREATE TABLE watch.ddl (tag text, object text);
          CREATE FUNCTION watch.seen() RETURNS event_trigger LANGUAGE plpgsql AS $$ BEGIN
            INSERT INTO watch.ddl SELECT command_tag, object_identity FROM pg_event_trigger_ddl_commands(); END $$;
          CREATE EVENT TRIGGER watch_ddl ON ddl_command_end EXECUTE FUNCTION watch.seen();""")
        out = tool(with_note, "--apply", WEB_ROLE, WORKER_ROLE, "36", database="earlier")
        later = [entry["tag"] for entry in json.loads((with_note / "db/migrations/meta/_journal.json").read_text())["entries"][36:]]
        assert json.loads(out.splitlines()[0]) == {"applied": 36, "recorded": 36, "pending": later}, out
        # Drizzle records each file it runs in the same transaction: the 36 baseline rows stayed and one row came per later file.
        rows = psql("earlier", RECORD).splitlines()
        assert "\n".join(rows[:36]) == baseline_rows and len(rows) == note, rows[34:]
        ran = set(psql("earlier", "SELECT DISTINCT tag || ' ' || coalesce(object, '') FROM watch.ddl").splitlines())
        assert "CREATE TABLE public.lq_check_notes" in ran and "CREATE TABLE public.places" not in ran, ran
        psql("earlier", "DROP EVENT TRIGGER watch_ddl; DROP SCHEMA watch CASCADE;")

        # 3. The SQL editor: one transaction per step, each refusing to run out of order or twice, ending with its own row.
        sql = tool(with_note, "--sql", WEB_ROLE, WORKER_ROLE, "36")
        parts = NEON.steps(sql)
        expected = [(f"{number:03d}", f"LQ_DONE_{number:03d}_V{number}") for number in range(37, note + 1)] + [("GRANTS", f"LQ_DONE_GRANTS_V{note}")]
        assert [(name, expect) for name, expect, _, _ in parts] == expected, parts
        assert f"적용된 판본이 {note}이 아닙니다" in psql("editor", parts[-1][2], ok=False)
        cut = parts[0][2][:parts[0][2].index("INSERT INTO drizzle")]  # the editor once stopped partway through
        out = psql("editor", cut)
        assert NEON.judge(out, parts[0][1]) and version("editor") == 36
        assert NEON.verdict(EDITOR_BASELINE, psql("editor", parts[0][3]), parts[0][1]).startswith("확인 조회가 LQ_NOT_DONE_037_V36")
        for name, expect, text, check in parts:
            assert psql("editor", check).startswith("LQ_NOT_DONE_" + name), (name, psql("editor", check))
            out = psql("editor", text)
            assert NEON.judge(out, expect) is None, (name, out)
            assert NEON.verdict(EDITOR_BASELINE, psql("editor", check), expect) is None, name
        assert "적용된 판본이 36이 아닙니다" in psql("editor", parts[0][2], ok=False)
        # One session that goes on after a refused step, as an editor may: the refused step shows no row of its own and the rest commit.
        result = subprocess.run(["psql", "-XqAt", "-h", str(socket), "-d", "session"], input=parts[-1][2] + "".join(text for _, _, text, _ in parts),
                                text=True, capture_output=True, timeout=60, env=PG_ENV)
        done = [line for line in result.stdout.splitlines() if line.startswith("LQ_DONE_")]
        assert done == ["LQ_DONE__V36"] + [expect for _, expect in expected] and f"적용된 판본이 {note}이 아닙니다" in result.stderr, (done, result.stderr[-300:])

        # drizzle-kit's own command reads the same folder and record: after the baseline it runs only the later files, without the grants.
        kit = subprocess.run(["node", "node_modules/drizzle-kit/bin.cjs", "migrate", "--config", "drizzle.config.ts"], cwd=with_note,
                             env={**PG_ENV, "DATABASE_URL": url("kit")}, text=True, capture_output=True, timeout=120)
        assert kit.returncode == 0, kit.stdout[-500:] + kit.stderr[-500:]
        assert psql("kit", "SELECT (SELECT count(*) FROM drizzle.__drizzle_migrations) || '|' || (SELECT max(version) FROM schema_migrations)") == f"{note}|{note}"

        # The grants run by --apply leave the mark the editor's grants check reads.
        [(_, grants_expect, _, grants_check)] = NEON.steps(tool(with_note, "--sql", WEB_ROLE, WORKER_ROLE, str(note)))
        for database in ("fresh", "earlier", "editor", "session"):
            assert psql(database, grants_check) == grants_expect, database

        # The check mode reads and changes nothing, even what a write would touch first.
        before = (psql("fresh", CATALOG), psql("fresh", RECORD), psql("fresh", "SELECT obj_description('drizzle.__drizzle_migrations'::regclass)"))
        out = tool(with_note, "--check", WEB_ROLE, WORKER_ROLE, database="fresh")
        assert f"확인: 판본 {note}, 드리즐 기록 {note}개, 남은 파일 0개" in out and "db/runtime-grants.sql과 같음" in out and '"owner":true' in out, out
        assert (psql("fresh", CATALOG), psql("fresh", RECORD), psql("fresh", "SELECT obj_description('drizzle.__drizzle_migrations'::regclass)")) == before
        out = tool(now, "--check", WEB_ROLE, WORKER_ROLE, database="fresh", ok=False)
        assert "판본" in out and "다릅니다" in out, out
        out = tool(with_note, "--check", WEB_ROLE, "lq_missing_role", database="fresh", ok=False)
        assert "실행 역할 lq_missing_role이 없습니다" in out, out
        out = tool(with_note, "--check", WEB_ROLE, WORKER_ROLE, ok=False, environment={"DATABASE_URL": url("fresh").replace(PG_ENV.get("USER", "postgres") + "@", WEB_ROLE + "@")})
        assert "DB 소유자의 연결이 아닙니다" in out, out

        catalogs = {database: psql(database, CATALOG) for database in ("fresh", "earlier", "editor", "session")}
        records = {database: psql(database, RECORD) for database in ("fresh", "earlier", "editor", "session", "kit")}
        assert len(set(catalogs.values())) == 1 and len(catalogs["fresh"].splitlines()) > 1000, {d: len(c) for d, c in catalogs.items()}
        assert len(set(records.values())) == 1 and len(records["fresh"].splitlines()) == note, records
        assert "lq_check_note(text) true" in catalogs["fresh"] and f"{WEB_ROLE}=X/" in catalogs["fresh"]

        # 4. A failing file undoes every file of the run, and the grants do not run.
        tool(now, "--apply", WEB_ROLE, WORKER_ROLE, database="broken")
        psql("broken", f"ALTER ROLE {WEB_ROLE} IN DATABASE broken SET statement_timeout = '1s'")
        out = tool(broken, "--apply", WEB_ROLE, WORKER_ROLE, str(latest), database="broken", ok=False)
        assert "division by zero" in out and "실행 권한 적용" not in out, out
        assert psql("broken", "SELECT max(version), (SELECT count(*) FROM drizzle.__drizzle_migrations), to_regclass('lq_check_notes') IS NULL FROM schema_migrations") == f"{latest}|{latest}|t"
        assert "statement_timeout=1s" in psql("broken", f"SELECT setconfig::text FROM pg_db_role_setting WHERE setrole = '{WEB_ROLE}'::regrole AND setdatabase = (SELECT oid FROM pg_database WHERE datname = 'broken')")
        # A wrong expected version changes nothing. At the newest file already, the grants run again.
        out = tool(with_note, "--apply", WEB_ROLE, WORKER_ROLE, str(latest - 1), database="broken", ok=False)
        assert f"{latest - 1}이 아니라 {latest}" in out and version("broken") == latest, out
        tool(with_note, "--apply", WEB_ROLE, WORKER_ROLE, str(latest), database="broken")
        out = tool(with_note, "--apply", WEB_ROLE, WORKER_ROLE, str(latest), database="broken")
        assert "이미 적용돼 있습니다" in out and "실행 권한 적용" in out, out

        # 5. The pooler address is refused before connecting, and the address never reaches the output.
        secret = "postgresql://owner:very-secret-word@ep-check-pooler.example.invalid/neondb"
        out = tool(now, "--apply", WEB_ROLE, WORKER_ROLE, ok=False, environment={"DATABASE_URL": secret})
        assert "-pooler" in out and "very-secret-word" not in out and "ep-check" not in out, out
        out = tool(now, "--apply", WEB_ROLE, WORKER_ROLE, ok=False, environment={"DATABASE_URL": secret.replace("-pooler", "")})
        assert "DB에 연결하지 못했습니다" in out and "very-secret-word" not in out and "ep-check" not in out, out
        for address, problem in ((secret, "-pooler"), (secret.replace("-pooler", ""), "DB에 연결하지 못했습니다")):
            out = tool(now, "--check", WEB_ROLE, WORKER_ROLE, ok=False, environment={"DATABASE_URL": address})
            assert problem in out and "very-secret-word" not in out and "ep-check" not in out, out

        # 6. Rules for new files, checked before anything runs.
        for case, files, problem in (("transaction", [(note_tag, "BEGIN;\n" + NOTE.format(number=note) + "COMMIT;\n")], "BEGIN·COMMIT"),
                                     ("unrecorded", [(note_tag, NOTE.format(number=latest))], f"schema_migrations에 {note}"),
                                     ("numbered", [(f"{bad:03d}_check_note", NOTE.format(number=bad))], "다음 번호")):
            assert problem in tool(repo(case, files), "--sql", WEB_ROLE, WORKER_ROLE, str(latest), ok=False)
        early = repo("early", [(note_tag, NOTE.format(number=note))])
        journal = json.loads((early / "db/migrations/meta/_journal.json").read_text())
        journal["entries"][-1]["when"] = journal["entries"][-2]["when"]
        (early / "db/migrations/meta/_journal.json").write_text(json.dumps(journal))
        assert "when은 앞 파일보다" in tool(early, "--sql", WEB_ROLE, WORKER_ROLE, str(latest), ok=False)
        generated = repo("generated")
        shutil.copy2(ROOT / "scripts/new-migration.mjs", generated / "scripts")
        assert subprocess.check_output(["node", "scripts/new-migration.mjs", "check_new"], cwd=generated, text=True).strip() == f"db/migrations/{note:03d}_check_new.sql"
        assert f"-- lq:step {note:03d} expect LQ_DONE_{note:03d}_V{note}" in tool(generated, "--sql", WEB_ROLE, WORKER_ROLE, str(latest))
        (now / f"db/migrations/{note:03d}_stray.sql").write_text(NOTE.format(number=note))
        assert "저널에 없는 파일" in tool(now, "--sql", WEB_ROLE, WORKER_ROLE, str(latest), ok=False)

    # 7. What the editor's result panel looks like after a cut, an error, a refused step and a whole run.
    cut = "1\nStatement executed successfully\n2\n…\n3\n…\nStatement executed successfully"
    assert NEON.judge(cut, "LQ_DONE_037_V37") == "실행되지 않은 문장 2개"
    assert "끝 행" in NEON.judge("Statement executed successfully", "LQ_DONE_037_V37")
    assert "끝 행" in NEON.judge("lq_done\nLQ_DONE_037_V370", "LQ_DONE_037_V37")
    assert NEON.judge('ERROR: relation "places" already exists (SQLSTATE 42P07)', "LQ_DONE_037_V37").startswith("오류")
    assert NEON.judge("적용된 판본이 36이 아닙니다.", None).startswith("오류")
    assert NEON.judge("lq_done\nLQ_DONE_037_V37\nStatement executed successfully", "LQ_DONE_037_V37") is None
    assert NEON.judge("version\n36", None) is None and NEON.judge("version\n36\n4 …", None)
    assert [part[2].strip().splitlines()[-1] for part in NEON.steps("BEGIN;\nSELECT 1;\nCOMMIT;\nBEGIN;\nSELECT 2;\nCOMMIT;\nSELECT 3;\n")] == ["COMMIT;", "COMMIT;", "SELECT 3;"]
    # 2026-12-05 the baseline went in while the panel showed only this, and the earlier tool called it a failure.
    assert "끝 행" in NEON.judge(EDITOR_BASELINE, "LQ_DONE_BASELINE_V36")
    assert NEON.verdict(EDITOR_BASELINE, "lq_done\nLQ_DONE_BASELINE_V36", "LQ_DONE_BASELINE_V36") is None
    assert "LQ_NOT_DONE_BASELINE_V36" in NEON.verdict(EDITOR_BASELINE, "lq_done\nLQ_NOT_DONE_BASELINE_V36", "LQ_DONE_BASELINE_V36")
    assert "확인 조회에" in NEON.verdict(EDITOR_BASELINE, "lq_done\nLQ_DONE_BASELINE_V360", "LQ_DONE_BASELINE_V36")
    assert NEON.verdict(cut, "lq_done\nLQ_DONE_037_V37", "LQ_DONE_037_V37") == "실행되지 않은 문장 2개"
    assert NEON.verdict(EDITOR_BASELINE, 'ERROR: relation "drizzle.__drizzle_migrations" does not exist', "LQ_DONE_BASELINE_V36").startswith("오류")
    assert NEON.verdict("version\n36", None, None) is None and NEON.whole("SELECT 1;\n") == ("전체", None, "SELECT 1;\n", None)
    # 2026-12-05 038 with --split: `[038 확인] run: clicked`, then `[038] 실패: 확인 조회에 LQ_DONE_038_V38이 없습니다`. The same check
    # run alone printed `1 row`, `lq_done`, `LQ_DONE_038_V38`; the grants check failed the same way with the grants in place.
    # The check's row is now read from the whole page under its column name, and only this step's row ends the wait.
    alone = "1 row\nlq_done\nLQ_DONE_038_V38"
    assert NEON.check_row(alone, "038") == "LQ_DONE_038_V38"
    assert NEON.verdict(EDITOR_BASELINE, "lq_done\n" + NEON.check_row(alone, "038"), "LQ_DONE_038_V38") is None
    stale = f"-- lq:step 038 expect LQ_DONE_038_V38\n{EDITOR_BASELINE}\nlq_done\nLQ_DONE_037_V37"
    assert NEON.check_row(stale, "038") is None and NEON.check_row(stale + "\n1 row\nlq_done\nLQ_DONE_038_V38", "GRANTS") is None
    assert NEON.check_row(stale + "\n1 row\nlq_done\nLQ_DONE_GRANTS_V38", "GRANTS") == "LQ_DONE_GRANTS_V38"
    assert "LQ_NOT_DONE_GRANTS_V38" in NEON.verdict(EDITOR_BASELINE, "lq_done\n" + NEON.check_row("lq_done\nLQ_NOT_DONE_GRANTS_V38", "GRANTS"),
                                                     "LQ_DONE_GRANTS_V38")
    print(f"마이그레이션 도구: 빈 DB의 드리즐 적용, 이전 도구로 036까지 적용한 DB의 기준선 뒤 037~{note:03d}만 실행, SQL 편집기 단계가 같은 스키마·함수·권한·드리즐 기록을 남겼습니다. "
          "실패한 파일은 같은 실행의 파일을 모두 되돌리고 실행 권한을 건너뛰었으며, 읽기만 하는 확인, 풀 연결 거절, 주소 숨김, 새 파일 규칙, "
          "편집기 결과와 단계별 확인 조회의 판정을 확인했습니다.")


PG = runpy.run_path(str(ROOT / "verification/check-postgres.py"))
PG_DATABASE, PG_ENV = PG["disposable_database"], PG["ENV"]

if __name__ == "__main__":
    check_migration_tool()

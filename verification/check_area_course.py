"""Register the recorded area places and course through the product's publication functions."""
from collections import Counter
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from uuid import uuid4

ROOT = Path(__file__).resolve().parent.parent


STOP_LIST = "https://www.data.go.kr/data/15067528/fileData.do"


def check_source_urls(query, areas):
    """Each registered place points to its own record. Migration 033 puts back what an older registration left on the stop list."""
    wanted = {}
    for area in areas:
        for place in area["places"]:
            if "record" in place:
                wanted[place["record"]] = {**area["source"], **place.get("source", {})}["url"]
    listed = "\n".join(f"{kind}|{url}|{n}" for (kind, url), n in sorted(Counter((record.split("/")[0], url) for record, url in wanted.items()).items()))
    by_kind = ("SELECT split_part(external_id, '/', 1), url, count(DISTINCT external_id) FROM place_sources "
               "WHERE provider = '국토교통부·경기도 광주시' GROUP BY 1, 2 ORDER BY 1, 2")
    assert query(by_kind) == listed and f"bus|{STOP_LIST}|" in listed and STOP_LIST not in listed.replace(f"bus|{STOP_LIST}", ""), query(by_kind)
    rows = ("SELECT count(*), md5(string_agg(source_id || coalesce(url, ''), ',' ORDER BY source_id)), "
            "(SELECT md5(string_agg(place_id || ' ' || current_public_version_id, ',' ORDER BY place_id)) FROM places), "
            "(SELECT md5(string_agg(run_id || ' ' || course_version, ',' ORDER BY run_id)) FROM course_runs) FROM place_sources")
    saved = query(rows)
    moved = query(f"WITH moved AS (UPDATE place_sources SET url = '{STOP_LIST}' WHERE provider = '국토교통부·경기도 광주시' "
                  "AND external_id NOT LIKE 'bus/%' RETURNING 1) SELECT count(*) FROM moved")
    assert int(moved) == sum(not record.startswith("bus/") for record in wanted) and query(rows) != saved
    migration = (ROOT / "db/migrations/033_place_source_urls.sql").read_text()
    query(migration)
    assert query(rows) == saved
    query(migration)
    assert query(rows) == saved, "running the migration again changes nothing"


def check_area_course(query, guarded_node, owner_env, actor):
    source = ROOT / "db/places/gyeongan.json"
    area = json.loads(source.read_text())
    query(f"INSERT INTO account_roles SELECT '{actor}', role FROM unnest(ARRAY['place_admin', 'quest_publisher']) role ON CONFLICT DO NOTHING")

    def run_script(*arguments, who=actor):
        return subprocess.run([*guarded_node, "scripts/register-area-course.mjs", *map(str, arguments), who, *(["--publish"] if publish else [])],
                              cwd=ROOT, env=owner_env, text=True, capture_output=True, timeout=40)

    def register(*files, who=actor):
        result = run_script(*files, who=who)
        assert result.returncode == 0, result.stderr
        return [json.loads(line) for line in result.stdout.splitlines()]

    def script(*arguments):
        return subprocess.check_output([*guarded_node, "scripts/register-area-course.mjs", *map(str, arguments)], cwd=ROOT, env=owner_env, text=True,
                                       stderr=subprocess.DEVNULL, timeout=40)

    def paste(path):
        """What an operator does in an SQL console: read, save the page, preview, publish, until nothing is left."""
        with TemporaryDirectory() as temporary:
            page, transactions = Path(temporary) / "page.txt", 0
            while True:
                page.write_text("SQL Editor\n" + query(script(path, "--sql")) + "\n")
                preview = script(path, "--state", page)
                if not preview:
                    return transactions
                total = "SELECT count(*), (SELECT count(*) FROM course_runs), (SELECT count(*) FROM place_availability_audit) FROM place_versions"
                saved = query(total)
                assert "미리 보기를 마치고 되돌렸습니다" in refusal(preview) and query(total) == saved
                approved = script(path, "--state", page, "--publish")
                query(approved)
                assert "다시 조회하세요" in refusal(approved)
                transactions += 1

    def refusal(sql):
        return query("DO $outer$ BEGIN EXECUTE $inner$" + sql + "$inner$; EXCEPTION WHEN OTHERS THEN PERFORM set_config('check.refusal', SQLERRM, false);"
                     " END $outer$; SELECT current_setting('check.refusal', true)")

    count = "SELECT count(*) FROM places JOIN place_versions ON place_version_id = current_public_version_id WHERE area_code = 'gyeongan'"
    folder, publish = ROOT / "db/places", False
    areas = [json.loads(path.read_text()) for path in sorted(folder.glob("*.json"))]
    total = sum(len(item["places"]) for item in areas)
    preview = register(folder)
    assert len(preview) == len(areas) and sum(item["places"]["created"] for item in preview) == total and query(count) == "0"
    publish = True
    assert [item["outcome"] for item in register(source)] == ["published"] and query(count) == str(len(area["places"]))
    assert paste(folder) == 2 and query(count) == str(total)
    assert all(item["outcome"] == "existing" and item["places"]["kept"] == item["missions"] for item in register(folder))
    check_source_urls(query, areas)
    wording = "SELECT count(*) FROM quest_copy_variants WHERE body = "
    assert query(wording + "'대쌍령1호 소공원 안에서 정자가 보이게 찍으세요.'") == query(wording + "'금호리첸시아 정류장 38914번 승차장의 표지판 전체를 찍으세요.'") == "1"
    assert query(f"SELECT open_join FROM programs WHERE program_id = '{area['program']['id']}'") == "t"

    # A copy of the area under its own records, so the recorded course stays as published for the next checks.
    with TemporaryDirectory() as temporary:
        path = Path(temporary) / "edited.json"
        edited = json.loads(source.read_text())
        edited["program"], edited["course"] = {"id": str(uuid4()), "name": "수정 시험"}, {"runId": str(uuid4()), "version": 1}
        edited["source"]["provider"], edited["areaCode"] = "시험", "edited"

        def save(**options):
            path.write_text(json.dumps(edited))
            return register(path, **options)[0]

        first = save()
        assert first["outcome"] == "published"
        edited["places"][0]["latitude"] += 0.0002
        moved = save()
        assert moved["outcome"] == "updated" and moved["places"]["updated"] == 1 and moved["runPath"] != first["runPath"]
        edited["program"]["name"] = "바꾼 이름"
        assert save()["outcome"] == "existing" and query(f"SELECT name FROM programs WHERE program_id = '{edited['program']['id']}'") == "바꾼 이름"
        runs = f"SELECT string_agg((paused_at IS NULL)::text, ',' ORDER BY course_version) FROM course_runs WHERE program_id = '{edited['program']['id']}'"
        assert query(runs) == "false,true"
        identities = "SELECT count(*) FROM quest_identities JOIN places USING (place_id) JOIN place_versions ON place_version_id = current_public_version_id WHERE area_code = 'edited'"
        assert query(identities) == str(len(edited["places"])), "moving a photo point keeps the mission identity"
        edited["places"][1]["paused"] = "입구 공사"
        paused = save()
        assert paused["outcome"] == "existing" and paused["places"]["paused"] == 1 and paused["missions"] == len(edited["places"]) - 1
        edited["places"][1]["latitude"] += 0.0001
        del edited["places"][1]["paused"]
        path.write_text(json.dumps(edited))
        stopped = "SELECT count(*) FROM places JOIN place_versions ON place_version_id = current_public_version_id WHERE area_code = 'edited' AND status = 'paused'"
        assert paste(path) == 1 and query(stopped) == "1", "a corrected place stays paused"
        edited["places"][1]["paused"] = False
        path.write_text(json.dumps(edited))
        assert paste(path) == 2 and query(stopped) == "0"
        opened = save()
        assert opened["outcome"] == "existing" and query(runs) == "false,false,true"
        edited["course"]["paused"] = "행사 종료"
        assert save()["runPath"] == opened["runPath"] and query(runs) == "false,false,false"
        # An operator's correction outranks the file, whoever runs the command.
        query("UPDATE place_submissions SET request_key = 'operator' || request_key WHERE request_key LIKE 'area.%' AND published_version_id IN "
              "(SELECT current_public_version_id FROM places JOIN place_versions ON place_version_id = current_public_version_id WHERE area_code = 'edited')")
        edited["places"][2]["name"] = "다른 이름"
        assert save()["places"]["operatorEdited"] == 1
        query(f"INSERT INTO account_roles SELECT md5('outsider')::uuid, role FROM unnest(ARRAY['place_admin', 'quest_publisher']) role")
        assert save(who=query("SELECT md5('outsider')::uuid"))["places"]["created"] == 0
        query("DELETE FROM account_roles WHERE account_id = md5('outsider')::uuid")
        edited["places"][3]["latitude"] = 137
        path.write_text(json.dumps(edited))
        refused = run_script(folder, path)
        assert refused.returncode == 1 and not refused.stdout and "좌표를 확인하세요" in refused.stderr
        stopped_bridge = json.loads((folder / "walk-toechon.json").read_text())
        bridge = next(place for place in stopped_bridge["places"] if place["record"].startswith("bridge/"))
        del bridge["source"]
        path.write_text(json.dumps(stopped_bridge))
        refused = run_script(path)
        assert refused.returncode == 1 and not refused.stdout and bridge["name"] + "의 출처 주소가 전국 정류장 목록입니다" in refused.stderr
    run, program = area["course"]["runId"], area["program"]["id"]
    query(f"SELECT join_open_program('{actor}', '{program}')")

    def accept(key):
        return query(f"SELECT outcome, issue_id FROM issue_next_quest('{actor}', '{run}', '{key}', NULL)").split("|")

    offered = f"SELECT issue_id IS NOT NULL, offer_digest IS NOT NULL FROM quest_offer_for_run('{actor}', '{run}')"
    outcome, first = accept("area-1")
    assert outcome == "issued" and accept("area-2") == ["open", first] and query(offered) == "t|f"
    query(f"UPDATE quest_issues SET state = 'in_review' WHERE issue_id = '{first}'")
    assert query(offered) == "f|t"
    outcome, second = accept("area-3")
    assert outcome == "issued" and second != first
    query(f"UPDATE quest_issues SET state = 'needs_resubmission' WHERE issue_id = '{first}'")
    assert accept("area-4") == ["open", second]
    query(f"DELETE FROM account_roles WHERE account_id = '{actor}' AND role IN ('place_admin', 'quest_publisher')")
    print(f"경안천 공개 장소 {total}곳과 코스 {len(areas)}개를 한 번에 등록했고 다시 실행해도 늘지 않았습니다. 좌표 변경·일시 중지·재개·운영자 수정 보존, SQL 편집기 등록과 심사 중 다음 미션을 확인했습니다.")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")

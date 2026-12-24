"""Operator lists that do not drop rows as they grow, as OPERATOR-SECURITY-CANON.md#운영-목록 describes them: the place list by name,
a hundred at a time, with the true count; the report queue oldest first with its count; published courses fifty at a time newest
edition first, and the number of drafts being edited. The participant's place picker on /places/report searches and pages the same
way without the paused places. Called from check_cms_acceptance."""
import html
import re
from urllib.parse import quote


def check_operator_lists(call, query, place, publisher, player):
    # 150 public places that share a name, and 51 waiting reports, made directly: the list is what is checked here.
    query("""INSERT INTO places (place_id) SELECT md5('list check ' || n)::uuid FROM generate_series(1, 150) n;
             INSERT INTO place_versions (place_version_id, place_id, version_no, name, kind, area_code, address, published_at)
             SELECT md5('list check v ' || n)::uuid, md5('list check ' || n)::uuid, 1, '목록 시험 장소 ' || lpad(n::text, 3, '0'),
                    'fixture', 'list-check', 'fixture', clock_timestamp() FROM generate_series(1, 150) n;
             UPDATE places SET status = CASE WHEN places.place_id = md5('list check 7')::uuid THEN 'paused' ELSE 'active' END,
                    current_public_version_id = v.place_version_id
             FROM place_versions v WHERE v.place_id = places.place_id AND v.area_code = 'list-check';""")
    query(f"""INSERT INTO place_submissions (submitted_by, request_key, request_digest, proposal, submitted_at)
              SELECT '{player['account']}', 'list-check-' || n, sha256(convert_to('list-check-' || n, 'UTF8')),
                     jsonb_build_object('operation', 'create', 'details', jsonb_build_object('name', '목록 시험 제보 ' || lpad(n::text, 2, '0'))),
                     clock_timestamp() - (100 - n) * interval '1 minute'
              FROM generate_series(1, 51) n""")
    try:
        def page(arguments=""):
            status, text, _ = call("GET", "/admin/places" + arguments, place["cookie"])
            assert status == 200, status
            return text.replace("<!-- -->", "")

        everything = int(query("SELECT count(*) FROM places WHERE status IN ('active', 'paused')"))
        first = page()
        assert f"공개 장소 {everything}곳" in first, re.findall(r"공개 장소 \d+곳", first)

        # By name: 150 matches, a hundred, then fifty after the last one shown, in name order, the paused one marked.
        seen, cursor = [], ""
        for expected in (100, 50):
            shown = page("?q=" + quote("목록 시험") + cursor)
            assert "‘목록 시험’ 장소 150곳" in shown, re.findall(r"장소 \d+곳", shown)
            names = re.findall(r">(목록 시험 장소 \d{3})</a>", shown)
            assert len(names) == expected, (expected, len(names))
            assert f"{len(seen) + 1}–{len(seen) + expected}번째" in shown
            seen += names
            following = re.search(r'href="(/admin/places\?[^"]+)">다음 장소</a>', shown)
            assert bool(following) == (expected == 100)
            if following:
                cursor = "&after=" + re.search(r"after=([0-9a-f-]{36})", html.unescape(following.group(1))).group(1)
        assert seen == [f"목록 시험 장소 {n:03d}" for n in range(1, 151)]
        assert "처음부터" in shown and "새 발급 중지" in page("?q=" + quote("목록 시험 장소 007"))
        assert "이름에 이 글자가 든 장소가 없습니다." in page("?q=" + quote("100%_없는"))  # LIKE characters are matched as written
        assert page("?after=not-a-place").count("목록 시험 장소") == page().count("목록 시험 장소")

        # The participant picks a place to correct from the same list, 149 without the paused one, a hundred at a time.
        def report(arguments=""):
            status, text, _ = call("GET", "/places/report" + arguments, player["cookie"])
            assert status == 200, status
            return text.replace("<!-- -->", "")

        active = int(query("SELECT count(*) FROM places WHERE status = 'active' AND current_public_version_id IS NOT NULL"))
        assert f"전체 {active}곳" in report(), re.findall(r"전체 \d+곳", report())
        picked, cursor = [], ""
        for expected in (100, 49):
            shown = report("?q=" + quote("목록 시험") + cursor)
            assert "‘목록 시험’ 장소 149곳" in shown, re.findall(r"장소 \d+곳", shown)
            names = re.findall(r'href="/places/report\?place=[0-9a-f-]{36}">(목록 시험 장소 \d{3})</a>', shown)
            assert len(names) == expected, (expected, len(names))
            assert f"{len(picked) + 1}–{len(picked) + expected}번째" in shown
            picked += names
            following = re.search(r'href="(/places/report\?[^"]+)">다음 장소</a>', shown)
            assert bool(following) == (expected == 100)
            if following:
                cursor = "&after=" + re.search(r"after=([0-9a-f-]{36})", html.unescape(following.group(1))).group(1)
        assert picked == [f"목록 시험 장소 {n:03d}" for n in range(1, 151) if n != 7]
        assert "처음부터" in shown and "찾는 이름이 없습니다." in report("?q=" + quote("100%_없는"))

        # The queue: every waiting report counted, the oldest fifty shown first.
        waiting = int(query("SELECT count(*) FROM place_submissions WHERE state = 'submitted'"))
        assert f"검수할 제보 {waiting}건" in first and "먼저 들어온 50건을 보여 줍니다." in first
        listed = re.findall(r'href="/admin/place-submissions/([0-9a-f-]{36})"', first)
        oldest = query("SELECT submission_id FROM place_submissions WHERE state = 'submitted' ORDER BY submitted_at, submission_id LIMIT 50").split()
        assert listed == oldest, (listed[:3], oldest[:3])

        # Published courses: every one reachable, newest edition first, fifty a page.
        program = query("INSERT INTO programs (program_id) VALUES (md5('list check program')::uuid) RETURNING program_id")
        query(f"INSERT INTO course_runs (run_id, program_id, course_version) SELECT md5('list check run ' || n)::uuid, '{program}', n "
              "FROM generate_series(1, 60) n")
        expected = query("SELECT run_id FROM course_runs ORDER BY course_version DESC, run_id").split()
        drafts = int(query("SELECT count(*) FROM quest_course_drafts WHERE state = 'draft'"))
        listed, cursor = [], ""
        while True:
            status, shown, _ = call("GET", "/admin/quests" + cursor, publisher["cookie"])
            assert status == 200, status
            shown = shown.replace("<!-- -->", "")
            assert f"게시한 코스 {len(expected)}개" in shown and (drafts == 0 or f"편집 중인 코스 {drafts}개" in shown)
            ids = re.findall(r'href="/runs/([0-9a-f-]{36})"', shown)
            assert f"{len(listed) + 1}–{len(listed) + len(ids)}번째" in shown and len(ids) <= 50
            listed += ids
            following = re.search(r'href="/admin/quests\?after=([0-9a-f-]{36})">다음 코스</a>', shown)
            if not following:
                break
            cursor = "?after=" + following.group(1)
        assert listed == expected, (len(listed), len(expected))
    finally:
        query("""DELETE FROM course_runs WHERE program_id = md5('list check program')::uuid;
                 DELETE FROM programs WHERE program_id = md5('list check program')::uuid;""")
        query("""DELETE FROM place_submissions WHERE request_key LIKE 'list-check-%';
                 UPDATE places SET current_public_version_id = NULL, status = 'draft' WHERE place_id IN (SELECT place_id FROM place_versions WHERE area_code = 'list-check');
                 DELETE FROM place_versions WHERE area_code = 'list-check';
                 DELETE FROM places WHERE place_id IN (SELECT md5('list check ' || n)::uuid FROM generate_series(1, 150) n);""")
    return (f"장소 목록 150곳의 이름 찾기·100곳씩 넘기기·전체 수, 참가자 장소 고르기 149곳의 같은 찾기·넘기기, 제보 51건의 먼저 들어온 순서, "
            f"게시한 코스 {len(expected)}개의 50개씩 넘기기")


if __name__ == "__main__":
    # Alone it checks nothing: the server and the database it reads come from check-web.py.
    raise SystemExit("혼자 돌지 않습니다. npm run check:web 안에서 돕니다.")
